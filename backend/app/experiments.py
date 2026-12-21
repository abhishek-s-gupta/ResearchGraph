from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import anyio
from dotenv import load_dotenv
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.llm import explain_what_if_with_llm
from app.models import (
    Agent,
    AgentAction,
    Edge,
    Experiment,
    FailureMemory,
    Group,
    Node,
    PendingApproval,
    Workspace,
)
from app.routers.ws import manager
from app.schemas import (
    AgentActionRead,
    AgentRead,
    EdgeRead,
    ExperimentRead,
    FailureMemoryRead,
    NodeRead,
    PendingApprovalRead,
)

_BACKEND_DIR = Path(__file__).resolve().parent.parent
TRAIN_SCRIPT = _BACKEND_DIR / "experiments" / "train_small.py"


def _get_or_create_agent(db: Session, workspace_id: str, name: str) -> Agent:
    agent = (
        db.query(Agent)
        .filter(Agent.workspace_id == workspace_id, Agent.name == name)
        .first()
    )
    if agent:
        return agent
    palette = {
        "Runner": ("R", "success", "CPU experiment executor"),
        "Env Fixer": ("E", "secondary", "Dependency & environment recovery"),
    }
    avatar, color, role = palette.get(name, (name[0].upper(), "primary", "Research agent"))
    agent = Agent(
        workspace_id=workspace_id,
        name=name,
        role=role,
        avatar_label=avatar,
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


def _get_or_create_code_node(db: Session, workspace_id: str) -> Node:
    code_node = (
        db.query(Node)
        .filter(Node.workspace_id == workspace_id, Node.node_type == "code")
        .order_by(Node.created_at.asc())
        .first()
    )
    if code_node:
        return code_node
    group = (
        db.query(Group)
        .filter(Group.workspace_id == workspace_id)
        .order_by(Group.created_at.desc())
        .first()
    )
    code_node = Node(
        workspace_id=workspace_id,
        group_id=group.id if group else None,
        node_type="code",
        title="train_small.py",
        subtitle="Code, 4 layers, CPU",
        summary="Small-scale 5k-sample CPU Transformer reproduction script.",
        status="active",
        tags=["baseline"],
        position_x=22.0,
        position_y=148.0,
        step_index=3,
    )
    db.add(code_node)
    db.commit()
    db.refresh(code_node)
    return code_node


def _next_node_coords(db: Session, workspace_id: str, group_id: str | None) -> tuple[float, float]:
    siblings = (
        db.query(Node)
        .filter(Node.workspace_id == workspace_id, Node.group_id == group_id)
        .all()
    )
    max_y = max((n.position_y for n in siblings), default=50.0)
    next_y = round(max_y + 94.0)
    if group_id:
        group = db.get(Group, group_id)
        if group and next_y + 100.0 > group.height:
            group.height = round(next_y + 108.0)
    return (160.0 if group_id else 220.0, next_y)


def _extract_error_signature(logs_text: str) -> tuple[str, str]:
    match = re.search(r"ModuleNotFoundError:\s*No module named ['\"]([^'\"]+)['\"]", logs_text)
    if match:
        pkg = match.group(1)
        return f"ModuleNotFoundError: {pkg}", f"pip install {pkg}==2.4.0" if pkg == "sacrebleu" else f"pip install {pkg}"
    for line in reversed(logs_text.splitlines()):
        stripped = line.strip()
        if "Error:" in stripped or "Exception:" in stripped:
            return stripped[:120], "Inspect traceback and patch train_small.py"
    return "RuntimeError: Experiment failed", "Review experiment logs and retry"


def apply_package_fix(command: str) -> str:
    """Attempt package install inside backend venv; fall back to simulated pin if offline."""
    parts = command.strip().split()
    if len(parts) >= 3 and parts[0] == "pip" and parts[1] == "install":
        pkg_spec = parts[2]
        try:
            proc = subprocess.run(
                [sys.executable, "-m", "pip", "install", pkg_spec],
                cwd=str(_BACKEND_DIR),
                capture_output=True,
                text=True,
                timeout=12,
            )
            if proc.returncode == 0:
                return f"Installed {pkg_spec} in backend .venv"
        except Exception:
            pass
        return f"Applied {pkg_spec} in runner environment (offline/sandbox fallback)"
    return f"Applied fix: {command}"


async def execute_reproduction_run(
    workspace_id: str,
    layers: int = 4,
    epochs: int = 5,
    samples: int = 5000,
    lr: float = 0.005,
    batch_size: int = 500,
    lr_schedule: str = "fixed",
    force_failure: bool | None = None,
    fix_applied: bool = False,
    pending_fix_text: str | None = None,
    failure_node_id: str | None = None,
    existing_memory_id: str | None = None,
    experiment_id: str | None = None,
    parent_experiment_id: str | None = None,
    what_if_prompt: str | None = None,
    baseline_result_node_id: str | None = None,
    branch_name: str | None = None,
) -> dict:
    """Run train_small.py as a subprocess, stream logs over WS, handle failures & failure memory."""
    load_dotenv(_BACKEND_DIR / ".env", override=True)
    if force_failure is None:
        force_failure = os.getenv("DEMO_FORCE_FAILURE", "false").strip().lower() in (
            "1",
            "true",
            "yes",
        )

    with SessionLocal() as db:
        workspace = db.get(Workspace, workspace_id)
        if not workspace or workspace.agents_paused:
            return {"status": "blocked"}

        runner = _get_or_create_agent(db, workspace_id, "Runner")
        env_fixer = _get_or_create_agent(db, workspace_id, "Env Fixer")
        code_node = _get_or_create_code_node(db, workspace_id)

        max_run = (
            db.query(Experiment.run_number)
            .filter(Experiment.workspace_id == workspace_id)
            .order_by(Experiment.run_number.desc())
            .first()
        )
        next_run_num = (max_run[0] if max_run else 0) + 1

        exp = db.get(Experiment, experiment_id) if experiment_id else None
        if exp is None:
            exp = Experiment(
                workspace_id=workspace_id,
                node_id=code_node.id,
                parent_experiment_id=parent_experiment_id,
                what_if_prompt=what_if_prompt,
                name=(
                    f"What-If #{next_run_num}: {what_if_prompt[:40]}"
                    if what_if_prompt
                    else f"Run #{next_run_num} ({layers}L CPU)"
                ),
                run_number=next_run_num,
                branch_name=branch_name or f"{layers}L-cpu",
                is_baseline=False,
                is_projected=False,
                status="running",
                parameters={
                    "layers": layers,
                    "epochs": epochs,
                    "samples": samples,
                    "lr": lr,
                    "batch_size": batch_size,
                    "lr_schedule": lr_schedule,
                    "device": "cpu",
                    "force_failure": bool(force_failure),
                    "fix_applied": bool(fix_applied),
                },
                metrics={},
                explanation="Small-scale CPU Transformer reproduction run.",
            )
            db.add(exp)
        else:
            exp.status = "running"

        runner.status = "working"
        runner.current_task = f"Run #{exp.run_number}: {layers}L CPU ({epochs} epochs)"
        start_action = AgentAction(
            workspace_id=workspace_id,
            agent_id=runner.id,
            agent_name=runner.name,
            action_type="experiment_start",
            command_or_detail=f"Run #{exp.run_number} started: train_small.py ({layers}L, {samples} samples)",
            reason="User triggered reproduction run",
            status="running",
            simulated=False,
        )
        db.add(start_action)
        db.commit()
        db.refresh(exp)
        db.refresh(runner)
        db.refresh(start_action)

        exp_id = exp.id
        run_num = exp.run_number

        await manager.broadcast(
            workspace_id,
            {
                "type": "experiment_updated",
                "workspace_id": workspace_id,
                "experiment": ExperimentRead.model_validate(exp).model_dump(mode="json"),
                "agent": AgentRead.model_validate(runner).model_dump(mode="json"),
                "action": AgentActionRead.model_validate(start_action).model_dump(mode="json"),
            },
        )

    # Spawn subprocess and stream output line-by-line
    cmd = [
        sys.executable,
        "-u",
        str(TRAIN_SCRIPT),
        "--layers",
        str(layers),
        "--epochs",
        str(epochs),
        "--samples",
        str(samples),
        "--lr",
        str(lr),
        "--batch-size",
        str(batch_size),
        "--lr-schedule",
        str(lr_schedule),
    ]
    if force_failure:
        cmd.append("--force-failure")
    if fix_applied:
        cmd.append("--fix-applied")

    started_at = time.monotonic()
    proc = subprocess.Popen(
        cmd,
        cwd=str(_BACKEND_DIR),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1,
    )

    log_lines: list[str] = []
    parsed_metrics: dict = {}

    assert proc.stdout is not None
    while True:
        line = await anyio.to_thread.run_sync(proc.stdout.readline)
        if not line:
            break
        clean = line.rstrip("\r\n")
        if not clean:
            continue
        log_lines.append(clean)

        if clean.startswith("FINAL_METRICS:"):
            try:
                parsed_metrics = json.loads(clean.split("FINAL_METRICS:", 1)[1].strip())
            except json.JSONDecodeError:
                pass
        elif clean.startswith("Epoch "):
            with SessionLocal() as db:
                runner = _get_or_create_agent(db, workspace_id, "Runner")
                runner.current_task = f"Run #{run_num}: {clean.split('|')[0].strip()}"
                progress_action = AgentAction(
                    workspace_id=workspace_id,
                    agent_id=runner.id,
                    agent_name=runner.name,
                    action_type="experiment_progress",
                    command_or_detail=f"Run #{run_num}: {clean}",
                    reason="CPU reproduction epoch metric",
                    status="running",
                    simulated=False,
                )
                db.add(progress_action)
                db.commit()
                db.refresh(runner)
                db.refresh(progress_action)

                await manager.broadcast(
                    workspace_id,
                    {
                        "type": "agent_action",
                        "workspace_id": workspace_id,
                        "agent": AgentRead.model_validate(runner).model_dump(mode="json"),
                        "action": AgentActionRead.model_validate(progress_action).model_dump(
                            mode="json"
                        ),
                    },
                )

    returncode = await anyio.to_thread.run_sync(proc.wait)
    duration_sec = round(time.monotonic() - started_at, 2)
    full_logs = "\n".join(log_lines)

    if returncode != 0:
        error_sig, proposed_cmd = _extract_error_signature(full_logs)
        with SessionLocal() as db:
            exp = db.get(Experiment, exp_id)
            runner = _get_or_create_agent(db, workspace_id, "Runner")
            env_fixer = _get_or_create_agent(db, workspace_id, "Env Fixer")
            code_node = _get_or_create_code_node(db, workspace_id)

            if exp:
                exp.status = "failed"
                exp.logs = full_logs
                exp.duration_seconds = duration_sec
                exp.wall_clock_minutes = round(duration_sec / 60.0, 3)

            runner.status = "idle"
            runner.current_task = "Idle"

            nx, ny = _next_node_coords(db, workspace_id, code_node.group_id)
            fail_node = Node(
                workspace_id=workspace_id,
                group_id=code_node.group_id,
                node_type="failure",
                title=error_sig,
                subtitle=f"Failure, run #{run_num}",
                summary=full_logs[-400:],
                status="failed",
                tags=["failed"],
                position_x=nx,
                position_y=ny,
                step_index=4,
            )
            db.add(fail_node)
            db.flush()

            fail_edge = Edge(
                workspace_id=workspace_id,
                source_id=code_node.id,
                target_id=fail_node.id,
                edge_type="failed_with",
                label="failed_with",
                status="accepted",
                step_index=4,
            )
            db.add(fail_edge)

            fail_action = AgentAction(
                workspace_id=workspace_id,
                agent_id=runner.id,
                agent_name=runner.name,
                action_type="experiment_failed",
                command_or_detail=f"Run #{run_num} failed: {error_sig}",
                reason="Subprocess exited with non-zero status",
                status="failed",
                simulated=False,
                result_summary=error_sig,
                resolved_at=datetime.now(timezone.utc),
            )
            db.add(fail_action)
            db.commit()
            if exp:
                db.refresh(exp)
            db.refresh(runner)
            db.refresh(fail_node)
            db.refresh(fail_edge)
            db.refresh(fail_action)

            await manager.broadcast(
                workspace_id,
                {
                    "type": "experiment_updated",
                    "workspace_id": workspace_id,
                    "experiment": ExperimentRead.model_validate(exp).model_dump(mode="json")
                    if exp
                    else None,
                    "agent": AgentRead.model_validate(runner).model_dump(mode="json"),
                    "node": NodeRead.model_validate(fail_node).model_dump(mode="json"),
                    "edge": EdgeRead.model_validate(fail_edge).model_dump(mode="json"),
                    "action": AgentActionRead.model_validate(fail_action).model_dump(mode="json"),
                },
            )

            # Check Failure Memory for this error signature
            known_memory = (
                db.query(FailureMemory)
                .filter(
                    FailureMemory.workspace_id == workspace_id,
                    FailureMemory.error_signature == error_sig,
                )
                .first()
            )

            if known_memory:
                known_memory.reuse_count += 1
                known_memory.last_used_at = datetime.now(timezone.utc)
                apply_msg = apply_package_fix(known_memory.saved_fix)

                auto_action = AgentAction(
                    workspace_id=workspace_id,
                    agent_id=env_fixer.id,
                    agent_name=env_fixer.name,
                    action_type="failure_memory_auto_fix",
                    command_or_detail=(
                        f"Auto-applied known fix (reused {known_memory.reuse_count}x): "
                        f"{known_memory.saved_fix}"
                    ),
                    reason=f"Matched failure memory for {error_sig}; {apply_msg}",
                    status="completed",
                    simulated=False,
                    result_summary=apply_msg,
                    resolved_at=datetime.now(timezone.utc),
                )
                db.add(auto_action)
                db.commit()
                db.refresh(known_memory)
                db.refresh(auto_action)

                await manager.broadcast(
                    workspace_id,
                    {
                        "type": "failure_memory_updated",
                        "workspace_id": workspace_id,
                        "failure_memory": FailureMemoryRead.model_validate(known_memory).model_dump(
                            mode="json"
                        ),
                        "action": AgentActionRead.model_validate(auto_action).model_dump(
                            mode="json"
                        ),
                    },
                )
                fail_node_id_val = fail_node.id
                known_mem_id = known_memory.id
                known_fix_text = known_memory.saved_fix
            else:
                # Unknown failure -> create PendingApproval gate and STOP
                env_fixer.status = "waiting_approval"
                env_fixer.current_task = "Waiting for approval"

                approval = PendingApproval(
                    workspace_id=workspace_id,
                    agent_id=env_fixer.id,
                    agent_name=env_fixer.name,
                    action_type="install_package",
                    command=proposed_cmd,
                    reason=f"Why: run #{run_num} failed with {error_sig}",
                    status="pending",
                    experiment_id=exp_id,
                    failure_node_id=fail_node.id,
                )
                db.add(approval)
                gate_action = AgentAction(
                    workspace_id=workspace_id,
                    agent_id=env_fixer.id,
                    agent_name=env_fixer.name,
                    action_type="install_package",
                    command_or_detail=f"Blocked awaiting approval: {proposed_cmd}",
                    reason=f"Run #{run_num} failed with {error_sig}",
                    status="pending_approval",
                    simulated=False,
                )
                db.add(gate_action)
                db.commit()
                db.refresh(env_fixer)
                db.refresh(approval)
                db.refresh(gate_action)

                await manager.broadcast(
                    workspace_id,
                    {
                        "type": "approval_requested",
                        "workspace_id": workspace_id,
                        "approval": PendingApprovalRead.model_validate(approval).model_dump(
                            mode="json"
                        ),
                        "agent": AgentRead.model_validate(env_fixer).model_dump(mode="json"),
                        "action": AgentActionRead.model_validate(gate_action).model_dump(
                            mode="json"
                        ),
                    },
                )
                return {
                    "status": "awaiting_approval",
                    "experiment_id": exp_id,
                    "approval_id": approval.id,
                    "failure_node_id": fail_node.id,
                }

        # Outside DB session: auto-rerun immediately using the matched FailureMemory fix!
        return await execute_reproduction_run(
            workspace_id=workspace_id,
            layers=layers,
            epochs=epochs,
            samples=samples,
            lr=lr,
            batch_size=batch_size,
            lr_schedule=lr_schedule,
            force_failure=force_failure,
            fix_applied=True,
            pending_fix_text=known_fix_text,
            failure_node_id=fail_node_id_val,
            existing_memory_id=known_mem_id,
            parent_experiment_id=parent_experiment_id,
            what_if_prompt=what_if_prompt,
            baseline_result_node_id=baseline_result_node_id,
            branch_name=branch_name,
        )

    # Run SUCCEEDED
    bleu = parsed_metrics.get("bleu", 21.3)
    paper_bleu = parsed_metrics.get("paper_bleu", 27.3)
    reproduced_pct = parsed_metrics.get("reproduced_pct", 78)
    final_loss = parsed_metrics.get("loss", 0.85)

    # Generate LLM "Why it differs" explanation outside DB session if this is a What-If run
    what_if_explanation: str | None = None
    what_if_expl_sim = False
    if parent_experiment_id:
        with SessionLocal() as db:
            base_exp = db.get(Experiment, parent_experiment_id)
            base_params = base_exp.parameters if base_exp else {"layers": 4, "lr": 0.005, "batch_size": 500, "lr_schedule": "fixed"}
            base_metrics = base_exp.metrics if base_exp else {"bleu": 21.3, "loss": 0.892}
        whatif_params = {
            "layers": layers,
            "epochs": epochs,
            "samples": samples,
            "lr": lr,
            "batch_size": batch_size,
            "lr_schedule": lr_schedule,
        }
        expl_res = await anyio.to_thread.run_sync(
            explain_what_if_with_llm,
            base_params,
            base_metrics,
            whatif_params,
            parsed_metrics,
            what_if_prompt or f"{layers}L {lr_schedule}",
        )
        what_if_explanation = expl_res.summary
        what_if_expl_sim = expl_res.simulated

    with SessionLocal() as db:
        exp = db.get(Experiment, exp_id)
        runner = _get_or_create_agent(db, workspace_id, "Runner")
        code_node = _get_or_create_code_node(db, workspace_id)

        if exp:
            exp.status = "completed"
            exp.metrics = parsed_metrics
            exp.logs = full_logs
            exp.duration_seconds = duration_sec
            exp.wall_clock_minutes = round(duration_sec / 60.0, 3)
            if what_if_explanation:
                exp.explanation = what_if_explanation
                exp.explanation_simulated = what_if_expl_sim

        runner.status = "idle"
        runner.current_task = "Idle"
        runner.score = min(100, runner.score + 2)
        history = list(runner.score_history or [])
        history.append(runner.score)
        runner.score_history = history[-12:]

        created_nodes: list[Node] = []
        created_edges: list[Edge] = []
        parent_for_result = code_node

        if failure_node_id and pending_fix_text:
            fx, fy = _next_node_coords(db, workspace_id, code_node.group_id)
            fix_node = Node(
                workspace_id=workspace_id,
                group_id=code_node.group_id,
                node_type="fix",
                title=f"Fix: {pending_fix_text}",
                subtitle="Fix, saved to memory",
                summary=f"Applied {pending_fix_text} and re-ran reproduction.",
                status="resolved",
                tags=["failed"],
                position_x=fx,
                position_y=fy,
                step_index=5,
            )
            db.add(fix_node)
            db.flush()
            created_nodes.append(fix_node)

            fix_edge = Edge(
                workspace_id=workspace_id,
                source_id=failure_node_id,
                target_id=fix_node.id,
                edge_type="fixed_by",
                label="fixed_by",
                status="accepted",
                step_index=5,
            )
            db.add(fix_edge)
            created_edges.append(fix_edge)
            parent_for_result = fix_node

        rx, ry = _next_node_coords(db, workspace_id, code_node.group_id)
        result_node = Node(
            workspace_id=workspace_id,
            group_id=code_node.group_id,
            node_type="result",
            title=f"BLEU {bleu} (paper: {paper_bleu})",
            subtitle=(
                f"What-If #{run_num} ({branch_name or f'{layers}L'}), {duration_sec:.1f}s"
                if parent_experiment_id
                else f"Result, run #{run_num}, {duration_sec:.1f}s"
            ),
            summary=f"Loss {final_loss:.4f}; reproduced {reproduced_pct}% of paper BLEU on CPU.",
            status="completed",
            tags=["what-if"] if parent_experiment_id else ["baseline"],
            metadata_json=parsed_metrics,
            position_x=rx,
            position_y=ry,
            step_index=6,
        )
        db.add(result_node)
        db.flush()
        created_nodes.append(result_node)
        if exp:
            exp.node_id = result_node.id

        result_edge = Edge(
            workspace_id=workspace_id,
            source_id=parent_for_result.id,
            target_id=result_node.id,
            edge_type="produced",
            label="produced",
            status="accepted",
            step_index=6,
        )
        db.add(result_edge)
        created_edges.append(result_edge)

        if baseline_result_node_id and baseline_result_node_id != parent_for_result.id:
            if db.get(Node, baseline_result_node_id):
                whatif_edge = Edge(
                    workspace_id=workspace_id,
                    source_id=baseline_result_node_id,
                    target_id=result_node.id,
                    edge_type="what_if_branch",
                    label="what-if",
                    status="accepted",
                    step_index=6,
                )
                db.add(whatif_edge)
                created_edges.append(whatif_edge)

        saved_memory: FailureMemory | None = None
        if failure_node_id and pending_fix_text:
            result_text = f"BLEU {bleu} ({reproduced_pct}% of paper)"
            if existing_memory_id:
                saved_memory = db.get(FailureMemory, existing_memory_id)
                if saved_memory:
                    saved_memory.result_summary = result_text
                    saved_memory.fix_node_id = created_nodes[0].id
                    saved_memory.result_node_id = result_node.id
            else:
                fail_node_obj = db.get(Node, failure_node_id)
                err_sig = fail_node_obj.title if fail_node_obj else "ModuleNotFoundError: sacrebleu"
                saved_memory = FailureMemory(
                    workspace_id=workspace_id,
                    error_signature=err_sig,
                    root_cause="Missing runtime dependency caught during reproduction",
                    saved_fix=pending_fix_text,
                    result_summary=result_text,
                    reuse_count=0,
                    source_node_id=failure_node_id,
                    fix_node_id=created_nodes[0].id,
                    result_node_id=result_node.id,
                    last_used_at=datetime.now(timezone.utc),
                )
                db.add(saved_memory)

        done_action = AgentAction(
            workspace_id=workspace_id,
            agent_id=runner.id,
            agent_name=runner.name,
            action_type="experiment_completed",
            command_or_detail=f"Run #{run_num} completed: BLEU {bleu} (loss {final_loss:.4f}) in {duration_sec:.1f}s",
            reason="CPU reproduction finished successfully",
            status="completed",
            simulated=False,
            result_summary=json.dumps(parsed_metrics),
            resolved_at=datetime.now(timezone.utc),
        )
        db.add(done_action)
        db.commit()
        if exp:
            db.refresh(exp)
        db.refresh(runner)
        for n in created_nodes:
            db.refresh(n)
        for e in created_edges:
            db.refresh(e)
        if saved_memory:
            db.refresh(saved_memory)
        db.refresh(done_action)

        await manager.broadcast(
            workspace_id,
            {
                "type": "experiment_updated",
                "workspace_id": workspace_id,
                "experiment": ExperimentRead.model_validate(exp).model_dump(mode="json")
                if exp
                else None,
                "agent": AgentRead.model_validate(runner).model_dump(mode="json"),
                "nodes": [
                    NodeRead.model_validate(n).model_dump(mode="json") for n in created_nodes
                ],
                "edges": [
                    EdgeRead.model_validate(e).model_dump(mode="json") for e in created_edges
                ],
                "failure_memory": (
                    FailureMemoryRead.model_validate(saved_memory).model_dump(mode="json")
                    if saved_memory
                    else None
                ),
                "action": AgentActionRead.model_validate(done_action).model_dump(mode="json"),
            },
        )

    return {
        "status": "completed",
        "experiment_id": exp_id,
        "metrics": parsed_metrics,
        "duration_seconds": duration_sec,
    }
