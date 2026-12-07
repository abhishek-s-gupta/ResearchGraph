from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Group, Node, Note, Workspace
from app.schemas import SearchResultItem

router = APIRouter(prefix="/api/search", tags=["search"])


@router.get("", response_model=list[SearchResultItem])
def global_search(
    q: str = Query(..., min_length=1),
    workspace_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[SearchResultItem]:
    term = q.strip().lower()
    if not term:
        return []

    ws_map = {w.id: w.name for w in db.query(Workspace).all()}
    results: list[SearchResultItem] = []

    nodes_query = db.query(Node)
    groups_query = db.query(Group)
    notes_query = db.query(Note)
    if workspace_id:
        nodes_query = nodes_query.filter(Node.workspace_id == workspace_id)
        groups_query = groups_query.filter(Group.workspace_id == workspace_id)
        notes_query = notes_query.filter(Note.workspace_id == workspace_id)

    for node in nodes_query.all():
        ws_name = ws_map.get(node.workspace_id, "Workspace")
        title_hit = term in node.title.lower()
        subtitle_hit = term in (node.subtitle or "").lower()
        summary_hit = term in (node.summary or "").lower()
        tag_hits = [t for t in (node.tags or []) if term in t.lower()]
        highlights = (node.metadata_json or {}).get("highlights", [])
        comments = (node.metadata_json or {}).get("comments", [])
        category = str((node.metadata_json or {}).get("category", ""))

        highlight_hit = any(term in str(h).lower() for h in highlights)
        comment_hit = any(
            term in str(c.get("text", "")).lower()
            for c in comments
            if isinstance(c, dict)
        )
        category_hit = term in category.lower()

        if (
            title_hit
            or subtitle_hit
            or summary_hit
            or tag_hits
            or highlight_hit
            or comment_hit
            or category_hit
        ):
            context = node.subtitle or node.node_type
            if tag_hits:
                context = f"Tag: #{tag_hits[0]}"
            elif category_hit:
                context = f"Category: {category}"
            elif highlight_hit:
                context = "Matched highlight"
            elif comment_hit:
                context = "Matched comment"

            results.append(
                SearchResultItem(
                    kind="node",
                    id=node.id,
                    workspace_id=node.workspace_id,
                    workspace_name=ws_name,
                    node_id=node.id,
                    group_id=node.group_id,
                    title=node.title,
                    subtitle=node.subtitle,
                    match_context=context,
                )
            )

    for group in groups_query.all():
        if term in group.title.lower():
            results.append(
                SearchResultItem(
                    kind="group",
                    id=group.id,
                    workspace_id=group.workspace_id,
                    workspace_name=ws_map.get(group.workspace_id, "Workspace"),
                    group_id=group.id,
                    title=group.title,
                    subtitle="Topic cluster",
                    match_context="Topic",
                )
            )

    for note in notes_query.all():
        if (
            term in note.title.lower()
            or term in note.content.lower()
            or any(term in t.lower() for t in (note.tags or []))
        ):
            results.append(
                SearchResultItem(
                    kind="note",
                    id=note.id,
                    workspace_id=note.workspace_id,
                    workspace_name=ws_map.get(note.workspace_id, "Workspace"),
                    node_id=note.node_id,
                    title=note.title,
                    subtitle=note.content[:80] if note.content else "Note",
                    match_context="Note",
                )
            )

    return results[:25]
