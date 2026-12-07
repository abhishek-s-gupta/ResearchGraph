from __future__ import annotations

import math
import re
from collections import Counter
from dataclasses import dataclass
from threading import Lock

from sqlalchemy.orm import Session

from app.models import Edge, Group, Node

_MODEL_LOCK = Lock()
_EMBEDDER = None
_EMBEDDER_FAILED = False


def _get_embedder():
    global _EMBEDDER, _EMBEDDER_FAILED
    if _EMBEDDER is not None:
        return _EMBEDDER
    if _EMBEDDER_FAILED:
        return None
    with _MODEL_LOCK:
        if _EMBEDDER is not None:
            return _EMBEDDER
        try:
            from sentence_transformers import SentenceTransformer

            try:
                _EMBEDDER = SentenceTransformer(
                    "all-MiniLM-L6-v2", device="cpu", local_files_only=True
                )
            except Exception:
                _EMBEDDER = SentenceTransformer("all-MiniLM-L6-v2", device="cpu")
            return _EMBEDDER
        except Exception:
            _EMBEDDER_FAILED = True
            return None


def _token_cosine(a: str, b: str) -> float:
    tokens_a = Counter(re.findall(r"[a-z0-9]+", a.lower()))
    tokens_b = Counter(re.findall(r"[a-z0-9]+", b.lower()))
    if not tokens_a or not tokens_b:
        return 0.0
    common = set(tokens_a) & set(tokens_b)
    dot = sum(tokens_a[t] * tokens_b[t] for t in common)
    norm_a = math.sqrt(sum(v * v for v in tokens_a.values()))
    norm_b = math.sqrt(sum(v * v for v in tokens_b.values()))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return dot / (norm_a * norm_b)


def compute_similarities(query_text: str, candidates: list[str]) -> tuple[list[float], bool]:
    """Return cosine similarities using all-MiniLM-L6-v2 (CPU), with token fallback if offline."""
    if not candidates:
        return [], False
    embedder = _get_embedder()
    if embedder is not None:
        try:
            vectors = embedder.encode(
                [query_text, *candidates],
                normalize_embeddings=True,
                show_progress_bar=False,
            )
            q_vec = vectors[0]
            sims = [float((q_vec * vectors[i + 1]).sum()) for i in range(len(candidates))]
            return sims, True
        except Exception:
            pass
    return [_token_cosine(query_text, c) for c in candidates], False


@dataclass
class ClusteringOutcome:
    assigned_group: Group | None
    created_new_group: bool
    suggested_edges: list[Edge]
    used_minilm: bool


def cluster_node_and_propose_links(
    db: Session,
    node: Node,
    group_threshold: float = 0.28,
    link_threshold: float = 0.25,
    max_links: int = 2,
) -> ClusteringOutcome:
    """Assign a newly ingested node to the best matching group (or create one) and propose links."""
    node_text = f"{node.title}. {node.summary or ''}".strip()
    groups = (
        db.query(Group)
        .filter(Group.workspace_id == node.workspace_id)
        .order_by(Group.created_at.asc())
        .all()
    )
    other_nodes = (
        db.query(Node)
        .filter(Node.workspace_id == node.workspace_id, Node.id != node.id)
        .order_by(Node.created_at.asc())
        .all()
    )

    used_minilm = False
    assigned_group: Group | None = None
    created_new_group = False

    # 1. Match or create topic group
    if groups:
        group_texts = []
        for g in groups:
            member_titles = [
                f"{m.title} {m.summary or ''}" for m in other_nodes if m.group_id == g.id
            ]
            group_texts.append(f"{g.title}. " + " ".join(member_titles[:4]))

        sims, used_minilm = compute_similarities(node_text, group_texts)
        best_idx = max(range(len(sims)), key=lambda idx: sims[idx])
        if sims[best_idx] >= group_threshold:
            assigned_group = groups[best_idx]

    if assigned_group is None:
        # Propose / create a new topic cluster when no existing topic matches closely
        short_label = node.title[:28].rstrip()
        max_right = max((g.position_x + g.width for g in groups), default=20.0)
        assigned_group = Group(
            workspace_id=node.workspace_id,
            title=f"Topic: {short_label}",
            color="#475569",
            position_x=round(max_right + 36) if groups else 24.0,
            position_y=20.0,
            width=312.0,
            height=210.0,
        )
        db.add(assigned_group)
        db.flush()
        created_new_group = True
        node.group_id = assigned_group.id
        node.position_x = 18.0
        node.position_y = 52.0
    else:
        members = [m for m in other_nodes if m.group_id == assigned_group.id]
        next_y = max((m.position_y + 98.0 for m in members), default=52.0)
        node.group_id = assigned_group.id
        node.position_x = 18.0
        node.position_y = round(next_y)
        if next_y + 100.0 > assigned_group.height:
            assigned_group.height = round(next_y + 108.0)

    # 2. Propose links to most semantically related existing nodes
    suggested_edges: list[Edge] = []
    if other_nodes:
        candidate_texts = [f"{n.title}. {n.summary or ''}".strip() for n in other_nodes]
        node_sims, used_minilm_links = compute_similarities(node_text, candidate_texts)
        used_minilm = used_minilm or used_minilm_links

        ranked = sorted(
            zip(other_nodes, node_sims),
            key=lambda pair: pair[1],
            reverse=True,
        )
        for target, sim in ranked[:max_links]:
            if sim < link_threshold:
                continue
            edge = Edge(
                workspace_id=node.workspace_id,
                source_id=node.id,
                target_id=target.id,
                edge_type="related",
                label=f"{node.title[:22]} -> {target.title[:22]}",
                status="suggested",
                reason=(
                    f"Similarity {sim:.2f} via all-MiniLM-L6-v2"
                    if used_minilm
                    else f"Similarity {sim:.2f} (lexical fallback)"
                ),
                step_index=node.step_index,
            )
            db.add(edge)
            suggested_edges.append(edge)

    db.flush()
    return ClusteringOutcome(
        assigned_group=assigned_group,
        created_new_group=created_new_group,
        suggested_edges=suggested_edges,
        used_minilm=used_minilm,
    )
