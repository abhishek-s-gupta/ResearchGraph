from datetime import datetime, timezone

import anyio
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.clustering import cluster_node_and_propose_links
from app.database import get_db
from app.llm import summarize_with_llm
from app.models import Agent, AgentAction, Node, Workspace
from app.routers.ws import manager
from app.schemas import (
    AgentActionRead,
    AgentRead,
    EdgeRead,
    GroupRead,
    NodeRead,
    ReaderIngestRequest,
    ReaderIngestResponse,
)

router = APIRouter(prefix="/api/agents", tags=["agents"])


def _get_or_create_reader(db: Session, workspace_id: str) -> Agent:
    reader = (
        db.query(Agent)
        .filter(Agent.workspace_id == workspace_id, Agent.name == "Reader")
        .first()
    )
    if reader:
        return reader
    reader = Agent(
        workspace_id=workspace_id,
        name="Reader",
        role="Literature & question summarizer",
        avatar_label="R",
        color_token="warning",
        status="idle",
        current_task="Idle",
        score=80,
        score_history=[80],
    )
    db.add(reader)
    db.commit()
    db.refresh(reader)
    return reader


@router.get("/actions", response_model=list[AgentActionRead])
def list_agent_actions(
    workspace_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[AgentAction]:
    query = db.query(AgentAction)
    if workspace_id is not None:
        query = query.filter(AgentAction.workspace_id == workspace_id)
    return query.order_by(AgentAction.created_at.desc()).all()


@router.post(
    "/reader/ingest",
    response_model=ReaderIngestResponse,
    status_code=status.HTTP_201_CREATED,
)
async def run_reader_ingest(
    payload: ReaderIngestRequest,
    db: Session = Depends(get_db),
) -> ReaderIngestResponse:
    workspace = db.get(Workspace, payload.workspace_id)
    if not workspace:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found"
        )
    if workspace.agents_paused:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Agents are paused for this workspace",
        )

    reader = _get_or_create_reader(db, payload.workspace_id)

    # 1. Mark Reader as working and broadcast live state
    reader.status = "working"
    reader.current_task = f"Working on {payload.title[:36]}"
    db.commit()
    db.refresh(reader)
    await manager.broadcast(
        payload.workspace_id,
        {
            "type": "agent_status",
            "workspace_id": payload.workspace_id,
            "agent": AgentRead.model_validate(reader).model_dump(mode="json"),
        },
    )

    # 2. Summarize input via Gemini / Groq adapter (or simulated fallback)
    llm_result = await anyio.to_thread.run_sync(
        summarize_with_llm,
        payload.node_type,
        payload.title,
        payload.source_input,
    )

    # 3. Create summarized node
    subtitle_kind = "Paper" if payload.node_type == "paper" else "Question"
    subtitle = (
        f"{subtitle_kind} · simulated summary"
        if llm_result.simulated
        else f"{subtitle_kind} · {llm_result.provider}"
    )
    node = Node(
        workspace_id=payload.workspace_id,
        group_id=payload.group_id,
        node_type=payload.node_type,
        title=payload.title.strip(),
        subtitle=subtitle,
        summary=llm_result.summary,
        status="active",
        tags=[],
        metadata_json={
            "source_input": payload.source_input,
            "llm_provider": llm_result.provider,
            "simulated": llm_result.simulated,
        },
        position_x=payload.position_x,
        position_y=payload.position_y,
        step_index=1,
    )
    db.add(node)
    db.flush()

    # 4. Run sentence-transformers (all-MiniLM-L6-v2 CPU) clustering + suggested links
    clustering = await anyio.to_thread.run_sync(
        cluster_node_and_propose_links,
        db,
        node,
    )

    # 5. Update Reader state & score, and persist agent_actions
    reader.status = "idle"
    reader.current_task = "Idle"
    new_score = min(100, reader.score + 2)
    reader.score = new_score
    history = list(reader.score_history or [])
    history.append(new_score)
    reader.score_history = history[-12:]

    cluster_note = (
        f"Created group '{clustering.assigned_group.title}'"
        if clustering.created_new_group and clustering.assigned_group
        else f"Assigned to '{clustering.assigned_group.title}'"
        if clustering.assigned_group
        else "Unassigned"
    )
    link_count = len(clustering.suggested_edges)
    embed_backend = "all-MiniLM-L6-v2" if clustering.used_minilm else "lexical fallback"

    action = AgentAction(
        workspace_id=payload.workspace_id,
        agent_id=reader.id,
        agent_name=reader.name,
        action_type="reader_summarize",
        command_or_detail=f"Summarized {payload.node_type}: {payload.title.strip()}",
        reason=f"{llm_result.reason or llm_result.provider}; {cluster_note}; {link_count} link(s) proposed ({embed_backend})",
        status="completed",
        simulated=llm_result.simulated,
        result_summary=llm_result.summary,
        resolved_at=datetime.now(timezone.utc),
    )
    db.add(action)
    db.commit()
    db.refresh(node)
    db.refresh(reader)
    db.refresh(action)
    if clustering.assigned_group:
        db.refresh(clustering.assigned_group)
    for e in clustering.suggested_edges:
        db.refresh(e)

    # 6. Broadcast completed action, updated Reader, created Node, Group, and Suggested Edges
    await manager.broadcast(
        payload.workspace_id,
        {
            "type": "agent_action",
            "workspace_id": payload.workspace_id,
            "action": AgentActionRead.model_validate(action).model_dump(mode="json"),
            "agent": AgentRead.model_validate(reader).model_dump(mode="json"),
            "node": NodeRead.model_validate(node).model_dump(mode="json"),
            "group": (
                GroupRead.model_validate(clustering.assigned_group).model_dump(mode="json")
                if clustering.assigned_group
                else None
            ),
            "suggested_edges": [
                EdgeRead.model_validate(e).model_dump(mode="json")
                for e in clustering.suggested_edges
            ],
        },
    )

    return ReaderIngestResponse(
        node=NodeRead.model_validate(node),
        agent=AgentRead.model_validate(reader),
        action=AgentActionRead.model_validate(action),
        assigned_group=(
            GroupRead.model_validate(clustering.assigned_group)
            if clustering.assigned_group
            else None
        ),
        created_new_group=clustering.created_new_group,
        suggested_edges=[
            EdgeRead.model_validate(e) for e in clustering.suggested_edges
        ],
    )
