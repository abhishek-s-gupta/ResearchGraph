from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Agent, AgentAction, Edge, Node, Workspace
from app.routers.ws import manager
from app.schemas import (
    AgentActionRead,
    EdgeCreate,
    EdgeDecisionRequest,
    EdgeDecisionResponse,
    EdgeRead,
    EdgeUpdate,
)

router = APIRouter(prefix="/api/edges", tags=["edges"])


@router.get("", response_model=list[EdgeRead])
def list_edges(
    workspace_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[Edge]:
    query = db.query(Edge)
    if workspace_id is not None:
        query = query.filter(Edge.workspace_id == workspace_id)
    return query.order_by(Edge.step_index.asc(), Edge.created_at.asc()).all()


@router.post("", response_model=EdgeRead, status_code=status.HTTP_201_CREATED)
def create_edge(payload: EdgeCreate, db: Session = Depends(get_db)) -> Edge:
    if not db.get(Workspace, payload.workspace_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    source_node = db.get(Node, payload.source_id)
    target_node = db.get(Node, payload.target_id)
    if not source_node or not target_node:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Source or target node not found"
        )
    edge = Edge(**payload.model_dump())
    db.add(edge)
    db.commit()
    db.refresh(edge)
    return edge


@router.get("/{edge_id}", response_model=EdgeRead)
def get_edge(edge_id: str, db: Session = Depends(get_db)) -> Edge:
    edge = db.get(Edge, edge_id)
    if not edge:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Edge not found")
    return edge


@router.patch("/{edge_id}", response_model=EdgeRead)
def update_edge(edge_id: str, payload: EdgeUpdate, db: Session = Depends(get_db)) -> Edge:
    edge = db.get(Edge, edge_id)
    if not edge:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Edge not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(edge, field, value)
    db.commit()
    db.refresh(edge)
    return edge


@router.post("/{edge_id}/decision", response_model=EdgeDecisionResponse)
async def decide_suggested_edge(
    edge_id: str,
    payload: EdgeDecisionRequest,
    db: Session = Depends(get_db),
) -> EdgeDecisionResponse:
    edge = db.get(Edge, edge_id)
    if not edge:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Edge not found")

    if payload.decision == "ignore":
        edge.status = "ignored"
        action_detail = f"Ignored suggested link: {edge.label or edge.id}"
        action_status = "ignored"
    elif payload.decision == "edit":
        edited_label = (payload.label or "").strip()
        if not edited_label:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="label is required for 'edit' decision",
            )
        edge.label = edited_label
        edge.status = "accepted"
        action_detail = f"Edited & accepted link: {edited_label}"
        action_status = "completed"
    else:
        edge.status = "accepted"
        action_detail = f"Accepted suggested link: {edge.label or edge.edge_type}"
        action_status = "completed"

    reader = (
        db.query(Agent)
        .filter(Agent.workspace_id == edge.workspace_id, Agent.name == "Reader")
        .first()
    )
    if not reader:
        reader = (
            db.query(Agent).filter(Agent.workspace_id == edge.workspace_id).first()
        )
    if not reader:
        reader = Agent(
            workspace_id=edge.workspace_id,
            name="Reader",
            role="Literature & clustering agent",
            avatar_label="R",
            color_token="warning",
            status="idle",
            current_task="Idle",
            score=80,
            score_history=[80],
        )
        db.add(reader)
        db.flush()

    action = AgentAction(
        workspace_id=edge.workspace_id,
        agent_id=reader.id,
        agent_name="Clusterer",
        action_type=f"link_{payload.decision}",
        command_or_detail=action_detail,
        reason=edge.reason or "User decision on suggested link",
        status=action_status,
        simulated=False,
        resolved_at=datetime.now(timezone.utc),
    )
    db.add(action)
    db.commit()
    db.refresh(edge)
    db.refresh(action)

    await manager.broadcast(
        edge.workspace_id,
        {
            "type": "edge_decision",
            "workspace_id": edge.workspace_id,
            "edge": EdgeRead.model_validate(edge).model_dump(mode="json"),
            "action": AgentActionRead.model_validate(action).model_dump(mode="json"),
        },
    )

    return EdgeDecisionResponse(
        edge=EdgeRead.model_validate(edge),
        action=AgentActionRead.model_validate(action),
    )


@router.delete("/{edge_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_edge(edge_id: str, db: Session = Depends(get_db)) -> Response:
    edge = db.get(Edge, edge_id)
    if not edge:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Edge not found")
    db.delete(edge)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
