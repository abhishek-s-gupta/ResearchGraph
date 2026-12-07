import type {
  EdgeRecord,
  GroupRecord,
  NodeRecord,
  NodeType,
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
  getWorkspaceOverview: (workspaceId: string) =>
    request<WorkspaceOverview>(`/api/workspaces/${workspaceId}/overview`),

  createNode: (payload: {
    workspace_id: string;
    group_id?: string | null;
    node_type: NodeType;
    title: string;
    subtitle?: string | null;
    summary?: string | null;
    tags?: string[];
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
};
