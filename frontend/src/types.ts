export type NodeType =
  | "paper"
  | "dataset"
  | "code"
  | "question"
  | "result"
  | "failure"
  | "fix";

export type ViewMode = "Graph" | "What-If" | "Topic" | "List";

export type CategoryColor = "amber" | "cyan" | "pink" | "emerald" | "indigo";

export interface NodeComment {
  id: string;
  author: string;
  text: string;
  created_at: string;
}

export interface Workspace {
  id: string;
  name: string;
  description: string | null;
  compute_profile: string;
  share_token: string | null;
  agents_paused: boolean;
  created_at: string;
  updated_at: string;
}

export interface ShareLinkRead {
  workspace_id: string;
  share_token: string;
}

export interface GroupRecord {
  id: string;
  workspace_id: string;
  title: string;
  color: string;
  position_x: number;
  position_y: number;
  width: number;
  height: number;
  created_at: string;
}

export interface NodeRecord {
  id: string;
  workspace_id: string;
  group_id: string | null;
  node_type: NodeType;
  title: string;
  subtitle: string | null;
  summary: string | null;
  status: string;
  tags: string[];
  metadata_json: Record<string, unknown>;
  position_x: number;
  position_y: number;
  step_index: number;
  created_at: string;
  updated_at: string;
}

export interface EdgeRecord {
  id: string;
  workspace_id: string;
  source_id: string;
  target_id: string;
  edge_type: string;
  label: string | null;
  status: "accepted" | "suggested" | "ignored" | string;
  reason: string | null;
  step_index: number;
  created_at: string;
}

export interface NoteRecord {
  id: string;
  workspace_id: string;
  node_id: string | null;
  title: string;
  content: string;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface SearchResultItem {
  kind: "node" | "group" | "note" | string;
  id: string;
  workspace_id: string;
  workspace_name: string;
  node_id: string | null;
  group_id: string | null;
  title: string;
  subtitle: string | null;
  match_context: string | null;
}

export interface AgentRecord {
  id: string;
  workspace_id: string;
  name: string;
  role: string;
  avatar_label: string;
  color_token: string;
  status: string;
  current_task: string | null;
  score: number;
  score_history: number[];
  created_at: string;
}

export interface AgentActionRecord {
  id: string;
  workspace_id: string;
  agent_id: string;
  agent_name?: string | null;
  action_type: string;
  command_or_detail: string;
  reason: string | null;
  status: string;
  simulated?: boolean;
  result_summary: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface PendingApprovalRecord {
  id: string;
  workspace_id: string;
  agent_id: string;
  agent_name: string;
  action_type: "install_package" | "run_code" | string;
  command: string;
  reason: string | null;
  status: "pending" | "approved" | "rejected" | "redirected" | string;
  redirect_instruction: string | null;
  execution_output: string | null;
  created_at: string;
  decided_at: string | null;
}

export interface ReaderIngestResponse {
  node: NodeRecord;
  agent: AgentRecord;
  action: AgentActionRecord;
  assigned_group: GroupRecord | null;
  created_new_group: boolean;
  suggested_edges: EdgeRecord[];
}

export interface EdgeDecisionResponse {
  edge: EdgeRecord;
  action: AgentActionRecord;
}

export interface ApprovalDecisionResponse {
  approval: PendingApprovalRecord;
  agent: AgentRecord;
  action: AgentActionRecord;
}

export interface FailureMemoryRecord {
  id: string;
  workspace_id: string;
  error_signature: string;
  root_cause: string | null;
  saved_fix: string;
  result_summary?: string | null;
  reuse_count: number;
  source_node_id: string | null;
  fix_node_id: string | null;
  result_node_id?: string | null;
  last_used_at: string | null;
  created_at: string;
}

export interface ExperimentRecord {
  id: string;
  workspace_id: string;
  node_id: string | null;
  parent_experiment_id?: string | null;
  what_if_prompt?: string | null;
  name: string;
  run_number: number;
  branch_name: string | null;
  is_baseline: boolean;
  is_projected: boolean;
  status: string;
  parameters: Record<string, unknown>;
  metrics: Record<string, unknown>;
  wall_clock_minutes: number | null;
  duration_seconds?: number | null;
  peak_ram_gb: number | null;
  confidence: number | null;
  explanation: string | null;
  explanation_simulated?: boolean;
  logs?: string | null;
  created_at: string;
}

export interface WhatIfRunStartResponse {
  status: string;
  workspace_id: string;
  parsed_parameters: Record<string, unknown>;
  parser_simulated: boolean;
  requires_approval: boolean;
  approval_id?: string | null;
}

export interface TimelineEventRecord {
  id: string;
  workspace_id: string;
  step_index: number;
  label: string;
  actor: string;
  event_type: string;
  summary: string;
  node_id: string | null;
  edge_id: string | null;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface WorkspaceOverview {
  workspace: Workspace;
  groups: GroupRecord[];
  nodes: NodeRecord[];
  edges: EdgeRecord[];
  notes: NoteRecord[];
  agents: AgentRecord[];
  agent_actions: AgentActionRecord[];
  pending_approvals: PendingApprovalRecord[];
  experiments: ExperimentRecord[];
  failure_memory: FailureMemoryRecord[];
  timeline_events: TimelineEventRecord[];
}
