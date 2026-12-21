import asyncio
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.experiments import apply_package_fix, execute_reproduction_run
from app.models import Agent, AgentAction, Experiment, PendingApproval, Workspace
from app.routers.ws import manager
from app.schemas import (
    AgentActionRead,
    AgentRead,
    ApprovalDecisionRequest,
    ApprovalDecisionResponse,
    ApprovalRequestCreate,
    PendingApprovalRead,
)

router = APIRouter(prefix="/api/approvals", tags=["approvals"])


def _get_or_create_agent(db: Session, workspace_id: str, agent_name: str) -> Agent:
    agent = (
        db.query(Agent)
        .filter(Agent.workspace_id == workspace_id, Agent.name == agent_name)
        .first()
    )
    if agent:
        return agent
    color = "secondary" if agent_name == "Env Fixer" else "success"
    agent = Agent(
        workspace_id=workspace_id,
        name=agent_name,
        role="Environment & execution agent",
        avatar_label=agent_name[0].upper(),
        color_token=color,
        status="idle",
        current_task="Idle",
        score=80,
        score_history=[80],
    )
    db.add(agent)
    db.commit()
    db.refresh(agent)
    return agent


@router.get("", response_model=list[PendingApprovalRead])
def list_approvals(
    workspace_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[PendingApproval]:
    query = db.query(PendingApproval)
    if workspace_id is not None:
        query = query.filter(PendingApproval.workspace_id == workspace_id)
    return query.order_by(PendingApproval.created_at.desc()).all()


@router.post(
    "/request",
    response_model=PendingApprovalRead,
    status_code=status.HTTP_201_CREATED,
)
async def request_approval(
    payload: ApprovalRequestCreate,
    db: Session = Depends(get_db),
) -> PendingApproval:
    workspace = db.get(Workspace, payload.workspace_id)
    if not workspace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    if workspace.agents_paused:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Agents are paused for this workspace",
        )

    agent = _get_or_create_agent(db, payload.workspace_id, payload.agent_name)
    agent.status = "waiting_approval"
    agent.current_task = "Waiting for approval"

    approval = PendingApproval(
        workspace_id=payload.workspace_id,
        agent_id=agent.id,
        agent_name=agent.name,
        action_type=payload.action_type,
        command=payload.command.strip(),
        reason=payload.reason,
        status="pending",
    )
    db.add(approval)

    action = AgentAction(
        workspace_id=payload.workspace_id,
        agent_id=agent.id,
        agent_name=agent.name,
        action_type=payload.action_type,
        command_or_detail=f"Blocked awaiting approval: {payload.command.strip()}",
        reason=payload.reason or f"Risky action ({payload.action_type}) halted at approval gate",
        status="pending_approval",
        simulated=False,
    )
    db.add(action)
    db.commit()
    db.refresh(approval)
    db.refresh(agent)
    db.refresh(action)

    await manager.broadcast(
        payload.workspace_id,
        {
            "type": "approval_requested",
            "workspace_id": payload.workspace_id,
            "approval": PendingApprovalRead.model_validate(approval).model_dump(mode="json"),
            "agent": AgentRead.model_validate(agent).model_dump(mode="json"),
            "action": AgentActionRead.model_validate(action).model_dump(mode="json"),
        },
    )
    return approval


@router.post("/{approval_id}/decide", response_model=ApprovalDecisionResponse)
async def decide_approval(
    approval_id: str,
    payload: ApprovalDecisionRequest,
    db: Session = Depends(get_db),
) -> ApprovalDecisionResponse:
    approval = db.get(PendingApproval, approval_id)
    if not approval:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Approval not found")
    if approval.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Approval already decided ({approval.status})",
        )

    workspace = db.get(Workspace, approval.workspace_id)
    if workspace and workspace.agents_paused and payload.decision in ("approve", "redirect"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Agents are paused. Resume agents before approving execution.",
        )

    agent = db.get(Agent, approval.agent_id)
    if not agent:
        agent = _get_or_create_agent(db, approval.workspace_id, approval.agent_name)

    now = datetime.now(timezone.utc)
    approval.decided_at = now

    rerun_experiment_id: str | None = None
    if payload.decision == "approve":
        approval.status = "approved"
        fix_output = apply_package_fix(approval.command)
        approval.execution_output = fix_output
        agent.status = "idle"
        agent.current_task = "Idle"
        agent.score = min(100, agent.score + 2)
        history = list(agent.score_history or [])
        history.append(agent.score)
        agent.score_history = history[-12:]
        action_detail = f"Approved & applied: {approval.command}"
        action_reason = f"{fix_output}"
        action_status = "completed"

        if approval.experiment_id:
            failed_exp = db.get(Experiment, approval.experiment_id)
            params = failed_exp.parameters if failed_exp else {}
            rerun_experiment_id = approval.experiment_id
            asyncio.create_task(
                execute_reproduction_run(
                    workspace_id=approval.workspace_id,
                    layers=int(params.get("layers", 4)),
                    epochs=int(params.get("epochs", 5)),
                    samples=int(params.get("samples", 5000)),
                    lr=float(params.get("lr", 0.005)),
                    batch_size=int(params.get("batch_size", 500)),
                    lr_schedule=str(params.get("lr_schedule", "fixed")),
                    force_failure=bool(params.get("force_failure", False)),
                    fix_applied=True,
                    pending_fix_text=approval.command,
                    failure_node_id=approval.failure_node_id,
                    parent_experiment_id=failed_exp.parent_experiment_id if failed_exp else None,
                    what_if_prompt=failed_exp.what_if_prompt if failed_exp else None,
                    branch_name=failed_exp.branch_name if failed_exp else None,
                )
            )
    elif payload.decision == "reject":
        approval.status = "rejected"
        agent.status = "idle"
        agent.current_task = "Idle"
        action_detail = f"Rejected: {approval.command}"
        action_reason = "User rejected risky action at approval gate"
        action_status = "rejected"
    else:
        instruction = (payload.redirect_instruction or "").strip()
        if not instruction:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="redirect_instruction is required when decision is 'redirect'",
            )
        approval.status = "redirected"
        approval.redirect_instruction = instruction
        approval.execution_output = f"Redirected to: {instruction}"
        agent.status = "idle"
        agent.current_task = f"Redirected: {instruction[:28]}"
        action_detail = f"Redirected to: {instruction}"
        action_reason = f"Replaced '{approval.command}' per user redirect"
        action_status = "redirected"

    # Also mark any older pending_approval log row for this command as resolved
    for pending_log in (
        db.query(AgentAction)
        .filter(
            AgentAction.workspace_id == approval.workspace_id,
            AgentAction.agent_id == agent.id,
            AgentAction.status == "pending_approval",
        )
        .all()
    ):
        pending_log.resolved_at = now

    action = AgentAction(
        workspace_id=approval.workspace_id,
        agent_id=agent.id,
        agent_name=agent.name,
        action_type=f"approval_{payload.decision}",
        command_or_detail=action_detail,
        reason=action_reason,
        status=action_status,
        simulated=False,
        result_summary=approval.execution_output,
        resolved_at=now,
    )
    db.add(action)
    db.commit()
    db.refresh(approval)
    db.refresh(agent)
    db.refresh(action)

    await manager.broadcast(
        approval.workspace_id,
        {
            "type": "approval_decided",
            "workspace_id": approval.workspace_id,
            "approval": PendingApprovalRead.model_validate(approval).model_dump(mode="json"),
            "agent": AgentRead.model_validate(agent).model_dump(mode="json"),
            "action": AgentActionRead.model_validate(action).model_dump(mode="json"),
        },
    )

    return ApprovalDecisionResponse(
        approval=PendingApprovalRead.model_validate(approval),
        agent=AgentRead.model_validate(agent),
        action=AgentActionRead.model_validate(action),
        rerun_experiment_id=rerun_experiment_id,
    )
