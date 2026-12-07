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


class WorkspaceRead(WorkspaceBase):
    model_config = ConfigDict(from_attributes=True)

    id: str
    created_at: datetime
    updated_at: datetime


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
