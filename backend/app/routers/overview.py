from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    Agent,
    AgentAction,
    Edge,
    Experiment,
    FailureMemory,
    Group,
    Node,
    Note,
    PendingApproval,
    TimelineEvent,
    Workspace,
)
from app.schemas import WorkspaceOverview

router = APIRouter(prefix="/api/workspaces", tags=["workspace-overview"])


def build_workspace_overview(workspace: Workspace, db: Session) -> WorkspaceOverview:
    workspace_id = workspace.id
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
    notes = (
        db.query(Note)
        .filter(Note.workspace_id == workspace_id)
        .order_by(Note.created_at.desc())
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
    pending_approvals = (
        db.query(PendingApproval)
        .filter(PendingApproval.workspace_id == workspace_id)
        .order_by(PendingApproval.created_at.desc())
        .all()
    )
    experiments = (
        db.query(Experiment)
        .filter(Experiment.workspace_id == workspace_id)
        .order_by(Experiment.run_number.desc(), Experiment.created_at.desc())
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
        notes=notes,
        agents=agents,
        agent_actions=agent_actions,
        pending_approvals=pending_approvals,
        experiments=experiments,
        failure_memory=failure_memory,
        timeline_events=timeline_events,
    )


@router.get("/{workspace_id}/overview", response_model=WorkspaceOverview)
def get_workspace_overview(workspace_id: str, db: Session = Depends(get_db)) -> WorkspaceOverview:
    workspace = db.get(Workspace, workspace_id)
    if not workspace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    return build_workspace_overview(workspace, db)
