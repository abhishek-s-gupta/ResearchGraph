from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class WorkspaceBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    description: str | None = None
    compute_profile: str = Field(default="CPU only: OK", max_length=120)


class WorkspaceCreate(WorkspaceBase):
    pass


class WorkspaceUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    compute_profile: str | None = Field(default=None, max_length=120)
    agents_paused: bool | None = None


class WorkspaceRead(WorkspaceBase):
    model_config = ConfigDict(from_attributes=True)

    id: str
    share_token: str | None = None
    agents_paused: bool = False
    created_at: datetime
    updated_at: datetime


class ShareLinkRead(BaseModel):
    workspace_id: str
    share_token: str


class GroupBase(BaseModel):
    workspace_id: str
    title: str = Field(..., min_length=1, max_length=200)
    color: str = Field(default="#475569", max_length=32)
    position_x: float = 0.0
    position_y: float = 0.0
    width: float = 320.0
    height: float = 360.0


class GroupCreate(GroupBase):
    pass


class GroupUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    color: str | None = Field(default=None, max_length=32)
    position_x: float | None = None
    position_y: float | None = None
    width: float | None = None
    height: float | None = None


class GroupRead(GroupBase):
    model_config = ConfigDict(from_attributes=True)

    id: str
    created_at: datetime


class NodeBase(BaseModel):
    workspace_id: str
    group_id: str | None = None
    node_type: str = Field(default="question", max_length=32)
    title: str = Field(..., min_length=1, max_length=255)
    subtitle: str | None = Field(default=None, max_length=255)
    summary: str | None = None
    status: str = Field(default="active", max_length=32)
    tags: list[str] = Field(default_factory=list)
    metadata_json: dict[str, Any] = Field(default_factory=dict)
    position_x: float = 0.0
    position_y: float = 0.0
    step_index: int = 1


class NodeCreate(NodeBase):
    pass


class NodeUpdate(BaseModel):
    group_id: str | None = None
    node_type: str | None = Field(default=None, max_length=32)
    title: str | None = Field(default=None, min_length=1, max_length=255)
    subtitle: str | None = Field(default=None, max_length=255)
    summary: str | None = None
    status: str | None = Field(default=None, max_length=32)
    tags: list[str] | None = None
    metadata_json: dict[str, Any] | None = None
    position_x: float | None = None
    position_y: float | None = None
    step_index: int | None = None


class NodeRead(NodeBase):
    model_config = ConfigDict(from_attributes=True)

    id: str
    created_at: datetime
    updated_at: datetime


class EdgeBase(BaseModel):
    workspace_id: str
    source_id: str
    target_id: str
    edge_type: str = Field(default="related", max_length=64)
    label: str | None = Field(default=None, max_length=120)
    status: str = Field(default="accepted", max_length=32)
    reason: str | None = None
    step_index: int = 1


class EdgeCreate(EdgeBase):
    pass


class EdgeUpdate(BaseModel):
    edge_type: str | None = Field(default=None, max_length=64)
    label: str | None = Field(default=None, max_length=120)
    status: str | None = Field(default=None, max_length=32)
    reason: str | None = None
    step_index: int | None = None


class EdgeRead(EdgeBase):
    model_config = ConfigDict(from_attributes=True)

    id: str
    created_at: datetime


class AgentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    workspace_id: str
    name: str
    role: str
    avatar_label: str
    color_token: str
    status: str
    current_task: str | None
    score: int
    score_history: list[int]
    created_at: datetime


class AgentActionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    workspace_id: str
    agent_id: str
    agent_name: str | None = None
    action_type: str
    command_or_detail: str
    reason: str | None
    status: str
    simulated: bool = False
    result_summary: str | None
    created_at: datetime
    resolved_at: datetime | None


class ReaderIngestRequest(BaseModel):
    workspace_id: str
    node_type: str = Field(default="paper", pattern="^(paper|question)$")
    title: str = Field(..., min_length=1, max_length=255)
    source_input: str = Field(default="", max_length=12000)
    group_id: str | None = None
    position_x: float = 110.0
    position_y: float = 410.0


class ReaderIngestResponse(BaseModel):
    node: NodeRead
    agent: AgentRead
    action: AgentActionRead
    assigned_group: GroupRead | None = None
    created_new_group: bool = False
    suggested_edges: list[EdgeRead] = Field(default_factory=list)


class EdgeDecisionRequest(BaseModel):
    decision: str = Field(..., pattern="^(accept|edit|ignore)$")
    label: str | None = Field(default=None, max_length=120)


class EdgeDecisionResponse(BaseModel):
    edge: EdgeRead
    action: AgentActionRead


class PendingApprovalRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    workspace_id: str
    agent_id: str
    agent_name: str
    action_type: str
    command: str
    reason: str | None
    status: str
    redirect_instruction: str | None
    execution_output: str | None
    experiment_id: str | None = None
    failure_node_id: str | None = None
    created_at: datetime
    decided_at: datetime | None


class ApprovalRequestCreate(BaseModel):
    workspace_id: str
    agent_name: str = Field(default="Env Fixer", max_length=120)
    action_type: str = Field(default="install_package", pattern="^(install_package|run_code)$")
    command: str = Field(..., min_length=1, max_length=500)
    reason: str | None = None


class ApprovalDecisionRequest(BaseModel):
    decision: str = Field(..., pattern="^(approve|reject|redirect)$")
    redirect_instruction: str | None = Field(default=None, max_length=500)


class ApprovalDecisionResponse(BaseModel):
    approval: PendingApprovalRead
    agent: AgentRead
    action: AgentActionRead
    rerun_experiment_id: str | None = None


class FailureMemoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    workspace_id: str
    error_signature: str
    root_cause: str | None
    saved_fix: str
    result_summary: str | None = None
    reuse_count: int
    source_node_id: str | None
    fix_node_id: str | None
    result_node_id: str | None = None
    last_used_at: datetime | None
    created_at: datetime


class ExperimentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    workspace_id: str
    node_id: str | None
    parent_experiment_id: str | None = None
    what_if_prompt: str | None = None
    name: str
    run_number: int
    branch_name: str | None
    is_baseline: bool
    is_projected: bool
    status: str
    parameters: dict[str, Any]
    metrics: dict[str, Any]
    wall_clock_minutes: float | None
    duration_seconds: float | None = None
    peak_ram_gb: float | None
    confidence: float | None
    explanation: str | None
    explanation_simulated: bool = False
    logs: str | None = None
    created_at: datetime


class RunExperimentRequest(BaseModel):
    workspace_id: str
    layers: int = Field(default=4, ge=2, le=12)
    epochs: int = Field(default=5, ge=1, le=20)
    samples: int = Field(default=5000, ge=500, le=20000)
    force_failure: bool | None = None


class WhatIfRunRequest(BaseModel):
    workspace_id: str
    prompt: str = Field(..., min_length=1, max_length=500)
    baseline_experiment_id: str | None = None


class WhatIfRunStartResponse(BaseModel):
    status: str
    workspace_id: str
    parsed_parameters: dict[str, Any]
    parser_simulated: bool
    requires_approval: bool = False
    approval_id: str | None = None


class TimelineEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    workspace_id: str
    step_index: int
    label: str
    actor: str
    event_type: str
    summary: str
    node_id: str | None
    edge_id: str | None
    payload: dict[str, Any]
    created_at: datetime


class NoteBase(BaseModel):
    workspace_id: str
    node_id: str | None = None
    title: str = Field(..., min_length=1, max_length=255)
    content: str = ""
    tags: list[str] = Field(default_factory=list)


class NoteCreate(NoteBase):
    pass


class NoteUpdate(BaseModel):
    node_id: str | None = None
    title: str | None = Field(default=None, min_length=1, max_length=255)
    content: str | None = None
    tags: list[str] | None = None


class NoteRead(NoteBase):
    model_config = ConfigDict(from_attributes=True)

    id: str
    created_at: datetime
    updated_at: datetime


class SearchResultItem(BaseModel):
    kind: str  # node | group | note | tag
    id: str
    workspace_id: str
    workspace_name: str
    node_id: str | None = None
    group_id: str | None = None
    title: str
    subtitle: str | None = None
    match_context: str | None = None


class WorkspaceOverview(BaseModel):
    workspace: WorkspaceRead
    groups: list[GroupRead]
    nodes: list[NodeRead]
    edges: list[EdgeRead]
    notes: list[NoteRead]
    agents: list[AgentRead]
    agent_actions: list[AgentActionRead]
    pending_approvals: list[PendingApprovalRead]
    experiments: list[ExperimentRead] = Field(default_factory=list)
    failure_memory: list[FailureMemoryRead]
    timeline_events: list[TimelineEventRead]
