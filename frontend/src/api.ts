import type {
  ApprovalDecisionResponse,
  EdgeDecisionResponse,
  EdgeRecord,
  GroupRecord,
  NodeRecord,
  NodeType,
  NoteRecord,
  PendingApprovalRecord,
  ReaderIngestResponse,
  SearchResultItem,
  ShareLinkRead,
  WhatIfRunStartResponse,
  Workspace,
  WorkspaceOverview,
} from "./types";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(detail || `HTTP ${res.status}`);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export const api = {
  listWorkspaces: () => request<Workspace[]>("/api/workspaces"),
  createWorkspace: (payload: {
    name: string;
    description?: string | null;
    compute_profile?: string;
  }) =>
    request<Workspace>("/api/workspaces", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateWorkspace: (
    workspaceId: string,
    payload: Partial<{
      name: string;
      description: string | null;
      compute_profile: string;
      agents_paused: boolean;
    }>
  ) =>
    request<Workspace>(`/api/workspaces/${workspaceId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getWorkspaceOverview: (workspaceId: string) =>
    request<WorkspaceOverview>(`/api/workspaces/${workspaceId}/overview`),
  createShareLink: (workspaceId: string) =>
    request<ShareLinkRead>(`/api/workspaces/${workspaceId}/share`, {
      method: "POST",
    }),
  getSharedWorkspace: (shareToken: string) =>
    request<WorkspaceOverview>(`/api/share/${encodeURIComponent(shareToken)}`),

  search: (q: string, workspaceId?: string) => {
    const params = new URLSearchParams({ q });
    if (workspaceId) params.set("workspace_id", workspaceId);
    return request<SearchResultItem[]>(`/api/search?${params.toString()}`);
  },

  createNode: (payload: {
    workspace_id: string;
    group_id?: string | null;
    node_type: NodeType;
    title: string;
    subtitle?: string | null;
    summary?: string | null;
    tags?: string[];
    metadata_json?: Record<string, unknown>;
    position_x: number;
    position_y: number;
    step_index?: number;
  }) =>
    request<NodeRecord>("/api/nodes", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateNode: (
    nodeId: string,
    payload: Partial<{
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
    }>
  ) =>
    request<NodeRecord>(`/api/nodes/${nodeId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteNode: (nodeId: string) =>
    request<void>(`/api/nodes/${nodeId}`, { method: "DELETE" }),

  createEdge: (payload: {
    workspace_id: string;
    source_id: string;
    target_id: string;
    edge_type?: string;
    label?: string | null;
    status?: string;
    reason?: string | null;
  }) =>
    request<EdgeRecord>("/api/edges", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateEdge: (
    edgeId: string,
    payload: Partial<{
      edge_type: string;
      label: string | null;
      status: string;
      reason: string | null;
    }>
  ) =>
    request<EdgeRecord>(`/api/edges/${edgeId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteEdge: (edgeId: string) =>
    request<void>(`/api/edges/${edgeId}`, { method: "DELETE" }),

  createGroup: (payload: {
    workspace_id: string;
    title: string;
    color?: string;
    position_x: number;
    position_y: number;
    width?: number;
    height?: number;
  }) =>
    request<GroupRecord>("/api/groups", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateGroup: (
    groupId: string,
    payload: Partial<{
      title: string;
      color: string;
      position_x: number;
      position_y: number;
      width: number;
      height: number;
    }>
  ) =>
    request<GroupRecord>(`/api/groups/${groupId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteGroup: (groupId: string) =>
    request<void>(`/api/groups/${groupId}`, { method: "DELETE" }),

  createNote: (payload: {
    workspace_id: string;
    node_id?: string | null;
    title: string;
    content: string;
    tags?: string[];
  }) =>
    request<NoteRecord>("/api/notes", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateNote: (
    noteId: string,
    payload: Partial<{
      title: string;
      content: string;
      tags: string[];
    }>
  ) =>
    request<NoteRecord>(`/api/notes/${noteId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteNote: (noteId: string) =>
    request<void>(`/api/notes/${noteId}`, { method: "DELETE" }),

  runReaderIngest: (payload: {
    workspace_id: string;
    node_type: "paper" | "question";
    title: string;
    source_input: string;
    group_id?: string | null;
    position_x?: number;
    position_y?: number;
  }) =>
    request<ReaderIngestResponse>("/api/agents/reader/ingest", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  decideSuggestedEdge: (
    edgeId: string,
    payload: { decision: "accept" | "edit" | "ignore"; label?: string }
  ) =>
    request<EdgeDecisionResponse>(`/api/edges/${edgeId}/decision`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  requestApproval: (payload: {
    workspace_id: string;
    agent_name: string;
    action_type: "install_package" | "run_code";
    command: string;
    reason?: string;
  }) =>
    request<PendingApprovalRecord>("/api/approvals/request", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  decideApproval: (
    approvalId: string,
    payload: {
      decision: "approve" | "reject" | "redirect";
      redirect_instruction?: string;
    }
  ) =>
    request<ApprovalDecisionResponse>(`/api/approvals/${approvalId}/decide`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  runReproduction: (payload: {
    workspace_id: string;
    layers?: number;
    epochs?: number;
    samples?: number;
    force_failure?: boolean;
  }) =>
    request<{ status: string; workspace_id: string }>("/api/experiments/run", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  runWhatIf: (payload: {
    workspace_id: string;
    prompt: string;
    baseline_experiment_id?: string | null;
  }) =>
    request<WhatIfRunStartResponse>("/api/experiments/what-if", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
