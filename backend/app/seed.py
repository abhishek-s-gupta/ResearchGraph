from sqlalchemy.orm import Session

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


def seed_demo_data(db: Session) -> None:
    """Populate initial demo workspaces and graph data if database is empty."""
    if db.query(Workspace).first() is not None:
        return

    ws_transformer = Workspace(
        id="ws-transformer-repro",
        name="Transformer repro",
        description="Reproduce: Attention Is All You Need (small scale)",
        compute_profile="CPU only: OK",
    )
    ws_protein = Workspace(
        id="ws-protein-folding",
        name="Protein folding survey",
        description="Compare AlphaFold2 & ESMFold inference memory on 16GB RAM",
        compute_profile="CPU only: OK",
    )
    ws_rag = Workspace(
        id="ws-rag-eval",
        name="RAG evaluation",
        description="Benchmark hybrid dense + BM25 retrieval on technical papers",
        compute_profile="CPU only: OK",
    )
    db.add_all([ws_transformer, ws_protein, ws_rag])
    db.flush()

    # Groups (relative node coordinates inside each group container)
    grp_basics = Group(
        id="grp-transformer-basics",
        workspace_id=ws_transformer.id,
        title="Topic: Transformer basics",
        color="#475569",
        position_x=20,
        position_y=20,
        width=312,
        height=370,
    )
    grp_repro = Group(
        id="grp-reproduction-run",
        workspace_id=ws_transformer.id,
        title="Topic: Reproduction run",
        color="#475569",
        position_x=368,
        position_y=20,
        width=500,
        height=525,
    )
    db.add_all([grp_basics, grp_repro])
    db.flush()

    # Nodes inside Topic: Transformer basics
    n_question = Node(
        id="node-question-bleu",
        workspace_id=ws_transformer.id,
        group_id=grp_basics.id,
        node_type="question",
        title="Can I reproduce BLEU on a laptop CPU?",
        subtitle="Question",
        summary="Target a small-scale German-English translation baseline under 8 GB RAM.",
        status="active",
        tags=["baseline"],
        position_x=18,
        position_y=52,
        step_index=1,
    )
    n_paper_attention = Node(
        id="node-paper-attention",
        workspace_id=ws_transformer.id,
        group_id=grp_basics.id,
        node_type="paper",
        title="Attention Is All You Need",
        subtitle="Paper, 2017, must-read",
        summary="Vaswani et al. Scaled dot-product attention & multi-head Transformer architecture.",
        status="active",
        tags=["must-read", "baseline"],
        metadata_json={
            "category": "Core Architecture",
            "category_color": "amber",
            "highlights": [
                "Scaled dot-product attention divides QK^T by sqrt(d_k) to prevent softmax saturation.",
                "Sinusoidal positional encodings allow extrapolation to unseen sequence lengths.",
            ],
            "comments": [
                {
                    "id": "c-1",
                    "author": "Reader",
                    "text": "Section 3.2.2 multi-head projection sizes match train_small.py.",
                    "created_at": "2026-12-07T12:04:00Z",
                }
            ],
        },
        position_x=18,
        position_y=158,
        step_index=1,
    )
    n_paper_annotated = Node(
        id="node-paper-annotated",
        workspace_id=ws_transformer.id,
        group_id=grp_basics.id,
        node_type="paper",
        title="The Annotated Transformer",
        subtitle="Paper, code walkthrough",
        summary="Line-by-line PyTorch implementation mirroring Vaswani et al.",
        status="active",
        tags=["must-read"],
        position_x=18,
        position_y=264,
        step_index=2,
    )

    # Nodes inside Topic: Reproduction run
    n_dataset = Node(
        id="node-dataset-multi30k",
        workspace_id=ws_transformer.id,
        group_id=grp_repro.id,
        node_type="dataset",
        title="Multi30k subset (5k pairs)",
        subtitle="Dataset, 1.2 MB",
        summary="5,000 parallel EN-DE sentence pairs prepared for CPU training.",
        status="active",
        tags=["baseline"],
        position_x=22,
        position_y=48,
        step_index=2,
    )
    n_code = Node(
        id="node-code-train-small",
        workspace_id=ws_transformer.id,
        group_id=grp_repro.id,
        node_type="code",
        title="train_small.py",
        subtitle="Code, 4 layers, CPU",
        summary="4-layer encoder-decoder PyTorch script tuned for 4 CPU threads.",
        status="active",
        tags=["baseline"],
        metadata_json={
            "category": "Runnable Script",
            "category_color": "cyan",
            "highlights": [
                "torch.set_num_threads(4) keeps laptop thermals stable during 5-epoch runs."
            ],
            "comments": [],
        },
        position_x=22,
        position_y=148,
        step_index=3,
    )
    n_failure = Node(
        id="node-failure-sacrebleu",
        workspace_id=ws_transformer.id,
        group_id=grp_repro.id,
        node_type="failure",
        title="ModuleNotFoundError: sacrebleu",
        subtitle="Failure, run #1",
        summary="Run #1 aborted during validation BLEU scoring because sacrebleu was not installed.",
        status="failed",
        tags=["failed"],
        position_x=115,
        position_y=244,
        step_index=4,
    )
    n_fix = Node(
        id="node-fix-sacrebleu",
        workspace_id=ws_transformer.id,
        group_id=grp_repro.id,
        node_type="fix",
        title="Fix: pin sacrebleu==2.4.0",
        subtitle="Fix, saved to memory",
        summary="Pinned sacrebleu==2.4.0 in requirements and saved pattern to failure memory.",
        status="resolved",
        tags=["failed"],
        position_x=205,
        position_y=338,
        step_index=5,
    )
    n_result = Node(
        id="node-result-bleu",
        workspace_id=ws_transformer.id,
        group_id=grp_repro.id,
        node_type="result",
        title="BLEU 21.3 (paper: 27.3)",
        subtitle="Result, run #2, 38 min",
        summary="Reached 78% of paper reference BLEU in 38 minutes on CPU.",
        status="completed",
        tags=["baseline"],
        metadata_json={"reproduced_pct": 78, "bleu": 21.3, "paper_bleu": 27.3},
        position_x=205,
        position_y=432,
        step_index=6,
    )

    db.add_all(
        [
            n_question,
            n_paper_attention,
            n_paper_annotated,
            n_dataset,
            n_code,
            n_failure,
            n_fix,
            n_result,
        ]
    )
    db.flush()

    # Accepted edges
    edges = [
        Edge(
            id="edge-q-dataset",
            workspace_id=ws_transformer.id,
            source_id=n_question.id,
            target_id=n_dataset.id,
            edge_type="uses",
            status="accepted",
            step_index=2,
        ),
        Edge(
            id="edge-paper1-dataset",
            workspace_id=ws_transformer.id,
            source_id=n_paper_attention.id,
            target_id=n_dataset.id,
            edge_type="references",
            status="accepted",
            step_index=2,
        ),
        Edge(
            id="edge-paper1-code",
            workspace_id=ws_transformer.id,
            source_id=n_paper_attention.id,
            target_id=n_code.id,
            edge_type="implements",
            status="accepted",
            step_index=3,
        ),
        Edge(
            id="edge-dataset-code",
            workspace_id=ws_transformer.id,
            source_id=n_dataset.id,
            target_id=n_code.id,
            edge_type="feeds",
            status="accepted",
            step_index=3,
        ),
        Edge(
            id="edge-code-failure",
            workspace_id=ws_transformer.id,
            source_id=n_code.id,
            target_id=n_failure.id,
            edge_type="failed_with",
            status="accepted",
            step_index=4,
        ),
        Edge(
            id="edge-failure-fix",
            workspace_id=ws_transformer.id,
            source_id=n_failure.id,
            target_id=n_fix.id,
            edge_type="fixed_by",
            status="accepted",
            step_index=5,
        ),
        Edge(
            id="edge-fix-result",
            workspace_id=ws_transformer.id,
            source_id=n_fix.id,
            target_id=n_result.id,
            edge_type="produced",
            status="accepted",
            step_index=6,
        ),
        # Suggested edge shown in the Suggested link card
        Edge(
            id="edge-suggested-annotated-code",
            workspace_id=ws_transformer.id,
            source_id=n_paper_annotated.id,
            target_id=n_code.id,
            edge_type="mirrors",
            label="Annotated Transformer -> train_small.py",
            status="suggested",
            reason="code mirrors the paper's model",
            step_index=6,
        ),
    ]
    db.add_all(edges)
    db.flush()

    # Seeded Notes
    db.add_all(
        [
            Note(
                id="note-attention-warmup",
                workspace_id=ws_transformer.id,
                node_id=n_paper_attention.id,
                title="LR Warmup Scaling Note",
                content="Original paper uses 4000 warmup steps on 8x P100s; scale down to 400 steps for 5k Multi30k pairs.",
                tags=["must-read", "baseline"],
            ),
            Note(
                id="note-train-small-cpu",
                workspace_id=ws_transformer.id,
                node_id=n_code.id,
                title="CPU Thread Budget",
                content="Keep d_model=256 and n_layers=4 for sub-40min runs; 6 layers projected to hit ~24.8 BLEU in 54m.",
                tags=["baseline"],
            ),
        ]
    )

    # Agents
    agent_reader = Agent(
        id="agent-reader",
        workspace_id=ws_transformer.id,
        name="Reader",
        role="Literature & code indexer",
        avatar_label="R",
        color_token="warning",
        status="idle",
        current_task="Idle",
        score=80,
        score_history=[74, 76, 77, 78, 79, 80],
    )
    agent_env_fixer = Agent(
        id="agent-env-fixer",
        workspace_id=ws_transformer.id,
        name="Env Fixer",
        role="Dependency & environment recovery",
        avatar_label="E",
        color_token="secondary",
        status="waiting_approval",
        current_task="Resolving dependencies",
        score=88,
        score_history=[74, 76, 82, 81, 86, 88],
    )
    agent_runner = Agent(
        id="agent-runner",
        workspace_id=ws_transformer.id,
        name="Runner",
        role="CPU experiment executor",
        avatar_label="R",
        color_token="success",
        status="active",
        current_task="Training run #2, epoch 3/5",
        score=81,
        score_history=[72, 70, 75, 77, 79, 81],
    )
    db.add_all([agent_reader, agent_env_fixer, agent_runner])
    db.flush()

    # Pending approval action + pending_approvals queue entry
    action_pip = AgentAction(
        id="action-pip-sacrebleu",
        workspace_id=ws_transformer.id,
        agent_id=agent_env_fixer.id,
        agent_name=agent_env_fixer.name,
        action_type="install_package",
        command_or_detail="Blocked awaiting approval: pip install sacrebleu==2.4.0",
        reason="Why: run #1 failed with ModuleNotFoundError",
        status="pending_approval",
        simulated=False,
    )
    approval_pip = PendingApproval(
        id="approval-pip-sacrebleu",
        workspace_id=ws_transformer.id,
        agent_id=agent_env_fixer.id,
        agent_name=agent_env_fixer.name,
        action_type="install_package",
        command="pip install sacrebleu==2.4.0",
        reason="Why: run #1 failed with ModuleNotFoundError",
        status="pending",
    )
    db.add_all([action_pip, approval_pip])

    # Failure memory entries (3 failures recorded, 3 fixes reused)
    fm1 = FailureMemory(
        id="fm-sacrebleu",
        workspace_id=ws_transformer.id,
        error_signature="ModuleNotFoundError: sacrebleu",
        root_cause="Missing evaluation dependency in fresh venv",
        saved_fix="Pin sacrebleu==2.4.0",
        reuse_count=1,
        source_node_id=n_failure.id,
        fix_node_id=n_fix.id,
    )
    fm2 = FailureMemory(
        id="fm-cuda-oom",
        workspace_id=ws_transformer.id,
        error_signature="RuntimeError: CUDA OOM",
        root_cause="GPU unavailable on laptop CPU profile",
        saved_fix="Force CPU 4-thread fallback",
        reuse_count=1,
    )
    fm3 = FailureMemory(
        id="fm-utf8-multi30k",
        workspace_id=ws_transformer.id,
        error_signature="UnicodeDecodeError: multi30k",
        root_cause="Windows cp1252 default encoding on corpus stream",
        saved_fix="Enforce UTF-8 stream reader",
        reuse_count=1,
    )
    db.add_all([fm1, fm2, fm3])

    # Baseline experiment + projected next best
    exp_baseline = Experiment(
        id="exp-run-2",
        workspace_id=ws_transformer.id,
        node_id=n_result.id,
        name="4 layers · Fixed LR",
        run_number=2,
        branch_name="baseline-4L",
        is_baseline=True,
        is_projected=False,
        status="completed",
        parameters={"layers": 4, "lr_schedule": "fixed", "threads": 4},
        metrics={"bleu": 21.3, "paper_bleu": 27.3, "reproduced_pct": 78},
        wall_clock_minutes=38.0,
        peak_ram_gb=2.8,
        confidence=1.0,
        explanation="Verified 4-layer baseline on Multi30k 5k subset.",
    )
    exp_projected = Experiment(
        id="exp-run-3",
        workspace_id=ws_transformer.id,
        name="Try 6 layers vs 4",
        run_number=3,
        branch_name="6L-cos",
        is_baseline=False,
        is_projected=True,
        status="projected",
        parameters={"layers": 6, "lr_schedule": "cosine", "warmup_steps": 400},
        metrics={"bleu": 24.8, "paper_bleu": 27.3, "reproduced_pct": 91},
        wall_clock_minutes=54.0,
        peak_ram_gb=3.9,
        confidence=0.89,
        explanation="Two extra encoder-decoder layers improve long-clause attention.",
    )
    db.add_all([exp_baseline, exp_projected])

    # Timeline events (Live feed & Replay milestones)
    timeline = [
        TimelineEvent(
            id="tl-1",
            workspace_id=ws_transformer.id,
            step_index=1,
            label="Added",
            actor="Reader",
            event_type="link",
            summary="Linked 2 papers to question",
            node_id=n_paper_attention.id,
            payload={"time": "12:04"},
        ),
        TimelineEvent(
            id="tl-2",
            workspace_id=ws_transformer.id,
            step_index=2,
            label="Clustered",
            actor="Runner",
            event_type="run_start",
            summary="Run #1 started, CPU 4 threads",
            node_id=n_code.id,
            payload={"time": "12:06"},
        ),
        TimelineEvent(
            id="tl-3",
            workspace_id=ws_transformer.id,
            step_index=3,
            label="Run 1",
            actor="Runner",
            event_type="run_failed",
            summary="Failed: sacrebleu missing",
            node_id=n_failure.id,
            payload={"time": "12:09"},
        ),
        TimelineEvent(
            id="tl-4",
            workspace_id=ws_transformer.id,
            step_index=4,
            label="Fail",
            actor="Memory",
            event_type="memory_saved",
            summary="Saved failure + candidate fix",
            node_id=n_fix.id,
            payload={"time": "12:10"},
        ),
        TimelineEvent(
            id="tl-5",
            workspace_id=ws_transformer.id,
            step_index=5,
            label="Fix",
            actor="Env Fixer",
            event_type="approval_requested",
            summary="Waiting for approval",
            node_id=n_fix.id,
            payload={"time": "12:11"},
        ),
        TimelineEvent(
            id="tl-6",
            workspace_id=ws_transformer.id,
            step_index=6,
            label="Run 2",
            actor="Runner",
            event_type="run_completed",
            summary="Run #2 completed: BLEU 21.3",
            node_id=n_result.id,
            payload={"time": "12:49"},
        ),
    ]
    db.add_all(timeline)

    # Light starter nodes for the other two workspaces so switching workspaces works nicely
    db.add_all(
        [
            Node(
                id="node-protein-q1",
                workspace_id=ws_protein.id,
                node_type="question",
                title="Can ESMFold run 300aa sequences on CPU?",
                subtitle="Question",
                tags=["baseline"],
                position_x=120,
                position_y=120,
                step_index=1,
            ),
            Node(
                id="node-protein-p1",
                workspace_id=ws_protein.id,
                node_type="paper",
                title="Language models of protein sequences",
                subtitle="Paper, 2023, must-read",
                tags=["must-read"],
                position_x=440,
                position_y=120,
                step_index=1,
            ),
            Node(
                id="node-rag-q1",
                workspace_id=ws_rag.id,
                node_type="question",
                title="Does BM25 + dense reranking beat dense alone?",
                subtitle="Question",
                tags=["baseline"],
                position_x=120,
                position_y=120,
                step_index=1,
            ),
        ]
    )
    db.commit()
