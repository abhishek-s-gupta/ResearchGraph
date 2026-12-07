from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    Agent,
    AgentAction,
    Edge,
    FailureMemory,
    Group,
    Node,
    TimelineEvent,
    Workspace,
)
from app.schemas import WorkspaceOverview

router = APIRouter(prefix="/api/workspaces", tags=["workspace-overview"])


@router.get("/{workspace_id}/overview", response_model=WorkspaceOverview)
def get_workspace_overview(workspace_id: str, db: Session = Depends(get_db)) -> WorkspaceOverview:
    workspace = db.get(Workspace, workspace_id)
    if not workspace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    groups = (
        db.query(Group)
        .filter(Group.workspace_id == workspace_id)
        .order_by(Group.created_at.asc())
        .all()
    )
    nodes = (
        db.query(Node)
        .filter(Node.workspace_id == workspace_id)
        .order_by(Node.step_index.asc(), Node.created_at.asc())
        .all()
    )
    edges = (
        db.query(Edge)
        .filter(Edge.workspace_id == workspace_id)
        .order_by(Edge.step_index.asc(), Edge.created_at.asc())
        .all()
    )
    agents = (
        db.query(Agent)
        .filter(Agent.workspace_id == workspace_id)
        .order_by(Agent.score.desc())
        .all()
    )
    agent_actions = (
        db.query(AgentAction)
        .filter(AgentAction.workspace_id == workspace_id)
        .order_by(AgentAction.created_at.desc())
        .all()
    )
    failure_memory = (
        db.query(FailureMemory)
        .filter(FailureMemory.workspace_id == workspace_id)
        .order_by(FailureMemory.reuse_count.desc())
        .all()
    )
    timeline_events = (
        db.query(TimelineEvent)
        .filter(TimelineEvent.workspace_id == workspace_id)
        .order_by(TimelineEvent.step_index.asc(), TimelineEvent.created_at.asc())
        .all()
    )

    return WorkspaceOverview(
        workspace=workspace,
        groups=groups,
        nodes=nodes,
        edges=edges,
        agents=agents,
        agent_actions=agent_actions,
        failure_memory=failure_memory,
        timeline_events=timeline_events,
    )
