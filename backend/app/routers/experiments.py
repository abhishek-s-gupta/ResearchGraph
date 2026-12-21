import asyncio

import anyio
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.experiments import _get_or_create_agent, execute_reproduction_run
from app.llm import parse_what_if_with_llm
from app.models import (
    AgentAction,
    Experiment,
    FailureMemory,
    Node,
    PendingApproval,
    Workspace,
)
from app.routers.ws import manager
from app.schemas import (
    AgentActionRead,
    AgentRead,
    ExperimentRead,
    FailureMemoryRead,
    PendingApprovalRead,
    RunExperimentRequest,
    WhatIfRunRequest,
    WhatIfRunStartResponse,
)

router = APIRouter(prefix="/api/experiments", tags=["experiments"])


@router.get("", response_model=list[ExperimentRead])
def list_experiments(
    workspace_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[Experiment]:
    query = db.query(Experiment)
    if workspace_id is not None:
        query = query.filter(Experiment.workspace_id == workspace_id)
    return query.order_by(Experiment.run_number.desc(), Experiment.created_at.desc()).all()


@router.get("/failure-memory", response_model=list[FailureMemoryRead])
def list_failure_memory(
    workspace_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[FailureMemory]:
    query = db.query(FailureMemory)
    if workspace_id is not None:
        query = query.filter(FailureMemory.workspace_id == workspace_id)
    return query.order_by(FailureMemory.reuse_count.desc(), FailureMemory.created_at.desc()).all()


@router.post("/run", status_code=status.HTTP_202_ACCEPTED)
async def trigger_reproduction_run(
    payload: RunExperimentRequest,
    db: Session = Depends(get_db),
) -> dict:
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

    asyncio.create_task(
        execute_reproduction_run(
            workspace_id=payload.workspace_id,
            layers=payload.layers,
            epochs=payload.epochs,
            samples=payload.samples,
            force_failure=payload.force_failure,
        )
    )
    return {"status": "started", "workspace_id": payload.workspace_id}


@router.post(
    "/what-if",
    response_model=WhatIfRunStartResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def run_what_if_experiment(
    payload: WhatIfRunRequest,
    db: Session = Depends(get_db),
) -> WhatIfRunStartResponse:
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

    # Locate baseline experiment & baseline Result node
    baseline_exp = (
        db.get(Experiment, payload.baseline_experiment_id)
        if payload.baseline_experiment_id
        else None
    )
    if not baseline_exp:
        baseline_exp = (
            db.query(Experiment)
            .filter(
                Experiment.workspace_id == payload.workspace_id,
                Experiment.is_baseline.is_(True),
            )
            .first()
        )
    if not baseline_exp:
        baseline_exp = (
            db.query(Experiment)
            .filter(
                Experiment.workspace_id == payload.workspace_id,
                Experiment.status == "completed",
            )
            .order_by(Experiment.run_number.desc())
            .first()
        )

    base_params = (
        dict(baseline_exp.parameters)
        if baseline_exp and baseline_exp.parameters
        else {
            "layers": 4,
            "epochs": 5,
            "samples": 5000,
            "lr": 0.005,
            "batch_size": 500,
            "lr_schedule": "fixed",
        }
    )

    baseline_result_node_id = baseline_exp.node_id if baseline_exp else None
    if not baseline_result_node_id:
        res_node = (
            db.query(Node)
            .filter(
                Node.workspace_id == payload.workspace_id,
                Node.node_type == "result",
            )
            .order_by(Node.created_at.desc())
            .first()
        )
        baseline_result_node_id = res_node.id if res_node else None

    # Parse prompt into parameter overrides via LLM adapter (with rule-based fallback)
    parsed = await anyio.to_thread.run_sync(
        parse_what_if_with_llm,
        payload.prompt,
        base_params,
    )

    # Log parse action in live feed
    runner = _get_or_create_agent(db, payload.workspace_id, "Runner")
    parse_action = AgentAction(
        workspace_id=payload.workspace_id,
        agent_id=runner.id,
        agent_name=runner.name,
        action_type="what_if_parsed",
        command_or_detail=f"What-If parsed '{payload.prompt}': {parsed.branch_name}",
        reason=f"Parsed via {parsed.provider}",
        status="completed",
        simulated=parsed.simulated,
    )
    db.add(parse_action)
    db.commit()
    db.refresh(parse_action)
    await manager.broadcast(
        payload.workspace_id,
        {
            "type": "agent_action",
            "workspace_id": payload.workspace_id,
            "action": AgentActionRead.model_validate(parse_action).model_dump(mode="json"),
        },
    )

    # Gate risky action if the what-if prompt requested a package install
    if parsed.needs_risky_package:
        env_fixer = _get_or_create_agent(db, payload.workspace_id, "Env Fixer")
        env_fixer.status = "waiting_approval"
        env_fixer.current_task = "Waiting for approval"
        approval = PendingApproval(
            workspace_id=payload.workspace_id,
            agent_id=env_fixer.id,
            agent_name=env_fixer.name,
            action_type="install_package",
            command=parsed.needs_risky_package,
            reason=f"What-If '{payload.prompt}' requires package installation",
            status="pending",
        )
        db.add(approval)
        gate_action = AgentAction(
            workspace_id=payload.workspace_id,
            agent_id=env_fixer.id,
            agent_name=env_fixer.name,
            action_type="install_package",
            command_or_detail=f"Blocked awaiting approval: {parsed.needs_risky_package}",
            reason=f"What-If prompt requested risky dependency",
            status="pending_approval",
            simulated=False,
        )
        db.add(gate_action)
        db.commit()
        db.refresh(env_fixer)
        db.refresh(approval)
        db.refresh(gate_action)
        await manager.broadcast(
            payload.workspace_id,
            {
                "type": "approval_requested",
                "workspace_id": payload.workspace_id,
                "approval": PendingApprovalRead.model_validate(approval).model_dump(mode="json"),
                "agent": AgentRead.model_validate(env_fixer).model_dump(mode="json"),
                "action": AgentActionRead.model_validate(gate_action).model_dump(mode="json"),
            },
        )
        return WhatIfRunStartResponse(
            status="awaiting_approval",
            workspace_id=payload.workspace_id,
            parsed_parameters=parsed.parameters,
            parser_simulated=parsed.simulated,
            requires_approval=True,
            approval_id=approval.id,
        )

    # No risky action needed -> run directly with parsed parameters
    asyncio.create_task(
        execute_reproduction_run(
            workspace_id=payload.workspace_id,
            layers=int(parsed.parameters["layers"]),
            epochs=int(parsed.parameters["epochs"]),
            samples=int(parsed.parameters["samples"]),
            lr=float(parsed.parameters["lr"]),
            batch_size=int(parsed.parameters["batch_size"]),
            lr_schedule=str(parsed.parameters["lr_schedule"]),
            force_failure=False,
            fix_applied=True,
            parent_experiment_id=baseline_exp.id if baseline_exp else None,
            what_if_prompt=payload.prompt,
            baseline_result_node_id=baseline_result_node_id,
            branch_name=parsed.branch_name,
        )
    )
    return WhatIfRunStartResponse(
        status="started",
        workspace_id=payload.workspace_id,
        parsed_parameters=parsed.parameters,
        parser_simulated=parsed.simulated,
        requires_approval=False,
    )
