import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ReactFlowProvider } from "@xyflow/react";

import { api } from "./api";
import { GraphCanvas, type FocusRequest } from "./components/GraphCanvas";
import { LeftSidebar } from "./components/LeftSidebar";
import { ListView } from "./components/ListView";
import { ReplayTimeline } from "./components/ReplayTimeline";
import { RightPanel } from "./components/RightPanel";
import { TopBar } from "./components/TopBar";
import { TopicView } from "./components/TopicView";
import { WhatIfComparisonView } from "./components/WhatIfComparisonView";
import type {
  AgentActionRecord,
  AgentRecord,
  EdgeRecord,
  ExperimentRecord,
  FailureMemoryRecord,
  GroupRecord,
  NodeRecord,
  PendingApprovalRecord,
  SearchResultItem,
  ViewMode,
  Workspace,
  WorkspaceOverview,
} from "./types";

const ACTIVE_WS_STORAGE_KEY = "researchgraph.activeWorkspaceId";

export default function App() {
  const shareToken = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("share");
  }, []);
  const isReadOnly = Boolean(shareToken);

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(
    () => localStorage.getItem(ACTIVE_WS_STORAGE_KEY) ?? ""
  );
  const [overview, setOverview] = useState<WorkspaceOverview | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ViewMode>("Graph");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [highlightedNodeId, setHighlightedNodeId] = useState<string | null>(null);
  const [highlightedGroupId, setHighlightedGroupId] = useState<string | null>(null);
  const [rightMode, setRightMode] = useState<"agents" | "inspector">("agents");
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving">("saved");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const preserveSelectionOnSwitchRef = useRef(false);

  const loadShared = useCallback(async (token: string) => {
    try {
      const data = await api.getSharedWorkspace(token);
      setOverview(data);
      setWorkspaces([data.workspace]);
      setActiveWorkspaceId(data.workspace.id);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Shared workspace not found"
      );
    }
  }, []);

  const loadWorkspaces = useCallback(async () => {
    try {
      const list = await api.listWorkspaces();
      setWorkspaces(list);
      if (list.length > 0) {
        setActiveWorkspaceId((prev) => {
          const validPrev = prev && list.some((w) => w.id === prev);
          const nextId = validPrev ? prev : list[0].id;
          localStorage.setItem(ACTIVE_WS_STORAGE_KEY, nextId);
          return nextId;
        });
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to connect to backend API"
      );
    }
  }, []);

  const loadOverview = useCallback(
    async (wsId: string) => {
      if (!wsId) return;
      try {
        const data = shareToken
          ? await api.getSharedWorkspace(shareToken)
          : await api.getWorkspaceOverview(wsId);
        setOverview(data);
        setErrorMsg(null);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to load workspace"
        );
      }
    },
    [shareToken]
  );

  useEffect(() => {
    if (shareToken) {
      void loadShared(shareToken);
    } else {
      void loadWorkspaces();
    }
  }, [shareToken, loadShared, loadWorkspaces]);

  useEffect(() => {
    if (!shareToken && activeWorkspaceId) {
      localStorage.setItem(ACTIVE_WS_STORAGE_KEY, activeWorkspaceId);
      if (preserveSelectionOnSwitchRef.current) {
        preserveSelectionOnSwitchRef.current = false;
      } else {
        const savedView = localStorage.getItem(
          `researchgraph.view.${activeWorkspaceId}`
        ) as ViewMode | null;
        if (savedView && ["Graph", "What-If", "Topic", "List"].includes(savedView)) {
          setActiveView(savedView);
        }
        setSelectedNodeId(null);
        setRightMode("agents");
      }
      void loadOverview(activeWorkspaceId);
    }
  }, [shareToken, activeWorkspaceId, loadOverview]);

  useEffect(() => {
    const wsId = overview?.workspace.id;
    if (!wsId) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(`${protocol}//${window.location.host}/ws/${wsId}`);

    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as {
          type?: string;
          agent?: AgentRecord;
          action?: AgentActionRecord;
          node?: NodeRecord;
          nodes?: NodeRecord[];
          group?: GroupRecord | null;
          suggested_edges?: EdgeRecord[];
          edge?: EdgeRecord;
          edges?: EdgeRecord[];
          approval?: PendingApprovalRecord;
          experiment?: ExperimentRecord | null;
          failure_memory?: FailureMemoryRecord | null;
        };

        setOverview((prev) => {
          if (!prev) return prev;

          let nextAgents = prev.agents;
          if (msg.agent) {
            const ag = msg.agent;
            nextAgents = prev.agents.some((a) => a.id === ag.id)
              ? prev.agents.map((a) => (a.id === ag.id ? ag : a))
              : [...prev.agents, ag];
          }

          let nextActions = prev.agent_actions;
          if (msg.action && !prev.agent_actions.some((x) => x.id === msg.action!.id)) {
            nextActions = [msg.action, ...prev.agent_actions];
          }

          let nextNodes = prev.nodes;
          if (msg.node) {
            const nd = msg.node;
            nextNodes = prev.nodes.some((n) => n.id === nd.id)
              ? prev.nodes.map((n) => (n.id === nd.id ? nd : n))
              : [...prev.nodes, nd];
          }
          if (Array.isArray(msg.nodes) && msg.nodes.length > 0) {
            for (const nd of msg.nodes) {
              nextNodes = nextNodes.some((n) => n.id === nd.id)
                ? nextNodes.map((n) => (n.id === nd.id ? nd : n))
                : [...nextNodes, nd];
            }
          }

          let nextGroups = prev.groups;
          if (msg.group) {
            const grp = msg.group;
            nextGroups = prev.groups.some((g) => g.id === grp.id)
              ? prev.groups.map((g) => (g.id === grp.id ? grp : g))
              : [...prev.groups, grp];
          }

          let nextEdges = prev.edges;
          if (msg.edge) {
            const ed = msg.edge;
            nextEdges = prev.edges.some((e) => e.id === ed.id)
              ? prev.edges.map((e) => (e.id === ed.id ? ed : e))
              : [...prev.edges, ed];
          }
          if (Array.isArray(msg.edges) && msg.edges.length > 0) {
            for (const ed of msg.edges) {
              nextEdges = nextEdges.some((e) => e.id === ed.id)
                ? nextEdges.map((e) => (e.id === ed.id ? ed : e))
                : [...nextEdges, ed];
            }
          }
          if (Array.isArray(msg.suggested_edges) && msg.suggested_edges.length > 0) {
            const existingIds = new Set(nextEdges.map((e) => e.id));
            const additions = msg.suggested_edges.filter((e) => !existingIds.has(e.id));
            if (additions.length > 0) {
              nextEdges = [...nextEdges, ...additions];
            }
          }

          let nextApprovals = prev.pending_approvals;
          if (msg.approval) {
            const ap = msg.approval;
            nextApprovals = prev.pending_approvals.some((p) => p.id === ap.id)
              ? prev.pending_approvals.map((p) => (p.id === ap.id ? ap : p))
              : [ap, ...prev.pending_approvals];
          }

          let nextExperiments = prev.experiments;
          if (msg.experiment) {
            const ex = msg.experiment;
            nextExperiments = prev.experiments.some((e) => e.id === ex.id)
              ? prev.experiments.map((e) => (e.id === ex.id ? ex : e))
              : [ex, ...prev.experiments];
          }

          let nextFailureMemory = prev.failure_memory;
          if (msg.failure_memory) {
            const fm = msg.failure_memory;
            nextFailureMemory = prev.failure_memory.some((m) => m.id === fm.id)
              ? prev.failure_memory.map((m) => (m.id === fm.id ? fm : m))
              : [fm, ...prev.failure_memory];
          }

          return {
            ...prev,
            agents: nextAgents,
            agent_actions: nextActions,
            nodes: nextNodes,
            groups: nextGroups,
            edges: nextEdges,
            pending_approvals: nextApprovals,
            experiments: nextExperiments,
            failure_memory: nextFailureMemory,
          };
        });
      } catch {
        // ignore non-JSON frames
      }
    };

    return () => {
      socket.close();
    };
  }, [overview?.workspace.id]);

  const handleViewChange = (view: ViewMode) => {
    setActiveView(view);
    if (!isReadOnly && activeWorkspaceId) {
      localStorage.setItem(`researchgraph.view.${activeWorkspaceId}`, view);
    }
  };

  const handleDataMutated = useCallback(async () => {
    if (!overview) return;
    setSaveStatus("saving");
    try {
      await loadOverview(overview.workspace.id);
    } finally {
      setSaveStatus("saved");
    }
  }, [overview, loadOverview]);

  const handleCreateWorkspace = async (name: string, description: string) => {
    setSaveStatus("saving");
    try {
      const created = await api.createWorkspace({
        name,
        description: description || null,
      });
      await loadWorkspaces();
      setActiveWorkspaceId(created.id);
    } finally {
      setSaveStatus("saved");
    }
  };

  const handleSelectNode = (nodeId: string | null) => {
    setSelectedNodeId(nodeId);
    if (nodeId) {
      setRightMode("inspector");
    } else {
      setRightMode("agents");
      setHighlightedNodeId(null);
    }
  };

  const focusNodeInGraph = (nodeId: string | null, groupId?: string | null) => {
    handleViewChange("Graph");
    if (nodeId) {
      setSelectedNodeId(nodeId);
      setHighlightedNodeId(nodeId);
      setHighlightedGroupId(null);
      setRightMode("inspector");
      window.setTimeout(() => {
        setHighlightedNodeId((curr) => (curr === nodeId ? null : curr));
      }, 2600);
    } else if (groupId) {
      setSelectedNodeId(null);
      setHighlightedGroupId(groupId);
      setHighlightedNodeId(null);
      window.setTimeout(() => {
        setHighlightedGroupId((curr) => (curr === groupId ? null : curr));
      }, 2600);
    }
    setFocusRequest({ nodeId, groupId, nonce: Date.now() });
  };

  const handleSelectSearchResult = (item: SearchResultItem) => {
    if (item.workspace_id !== activeWorkspaceId && !isReadOnly) {
      preserveSelectionOnSwitchRef.current = true;
      setActiveWorkspaceId(item.workspace_id);
    }
    focusNodeInGraph(item.node_id, item.group_id);
  };

  const handleToggleTag = (tag: string) => {
    setActiveTag((prev) => (prev === tag ? null : tag));
  };

  const handleTogglePauseAgents = async () => {
    if (!overview || isReadOnly) return;
    const nextPaused = !overview.workspace.agents_paused;
    const updated = await api.updateWorkspace(overview.workspace.id, {
      agents_paused: nextPaused,
    });
    setOverview((prev) => (prev ? { ...prev, workspace: updated } : prev));
    setWorkspaces((prev) =>
      prev.map((w) => (w.id === updated.id ? updated : w))
    );
  };

  const handleExport = () => {
    if (!overview) return;
    const blob = new Blob([JSON.stringify(overview, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${overview.workspace.name.toLowerCase().replace(/\s+/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const availableTags = useMemo(() => {
    const base = new Set(["must-read", "baseline", "failed"]);
    for (const n of overview?.nodes ?? []) {
      for (const t of n.tags) base.add(t);
    }
    return Array.from(base);
  }, [overview]);

  const selectedNode = useMemo(
    () => overview?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [overview, selectedNodeId]
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-background text-on-background overflow-hidden">
      <TopBar
        workspace={overview?.workspace ?? null}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSelectSearchResult={handleSelectSearchResult}
        activeView={activeView}
        onViewChange={handleViewChange}
        onExport={handleExport}
        readOnly={isReadOnly}
      />

      {errorMsg && (
        <div className="bg-error-container border-b border-error/50 px-4 py-1.5 text-body-sm text-on-error-container">
          Backend notice: {errorMsg}
        </div>
      )}

      <div className="flex-1 flex min-h-0">
        <LeftSidebar
          workspaces={workspaces}
          activeWorkspaceId={activeWorkspaceId}
          onSelectWorkspace={setActiveWorkspaceId}
          onCreateWorkspace={handleCreateWorkspace}
          activeTag={activeTag}
          onToggleTag={handleToggleTag}
          failureMemory={overview?.failure_memory ?? []}
          experiments={overview?.experiments ?? []}
          availableTags={availableTags}
          saveStatus={saveStatus}
          readOnly={isReadOnly}
        />

        <main className="flex-1 min-w-0 bg-background p-gutter-md flex flex-col justify-between gap-gutter-md overflow-hidden">
          {!overview ? (
            <div className="flex-1 flex items-center justify-center text-body-md text-on-surface-variant">
              Loading workspace graph...
            </div>
          ) : activeView === "Graph" ? (
            <>
              <ReactFlowProvider>
                <GraphCanvas
                  workspaceId={overview.workspace.id}
                  groups={overview.groups}
                  nodeRecords={overview.nodes}
                  edgeRecords={overview.edges}
                  notes={overview.notes}
                  searchQuery={searchQuery}
                  activeTag={activeTag}
                  selectedNodeId={selectedNodeId}
                  highlightedNodeId={highlightedNodeId}
                  highlightedGroupId={highlightedGroupId}
                  focusRequest={focusRequest}
                  readOnly={isReadOnly}
                  agentsPaused={overview.workspace.agents_paused}
                  onSelectNode={handleSelectNode}
                  onDataMutated={handleDataMutated}
                />
              </ReactFlowProvider>
              <ReplayTimeline />
            </>
          ) : activeView === "Topic" ? (
            <TopicView
              key={overview.workspace.id}
              groups={overview.groups}
              nodes={overview.nodes}
              edges={overview.edges}
              notes={overview.notes}
              selectedNodeId={selectedNodeId}
              onSelectNode={handleSelectNode}
              onFocusInGraph={(nodeId) => focusNodeInGraph(nodeId)}
            />
          ) : activeView === "List" ? (
            <ListView
              key={overview.workspace.id}
              nodes={overview.nodes}
              groups={overview.groups}
              notes={overview.notes}
              selectedNodeId={selectedNodeId}
              onSelectNode={handleSelectNode}
              onFocusInGraph={(nodeId) => focusNodeInGraph(nodeId)}
            />
          ) : (
            <WhatIfComparisonView
              workspaceId={overview.workspace.id}
              experiments={overview.experiments}
              failureMemory={overview.failure_memory}
              agentActions={overview.agent_actions}
              agents={overview.agents}
              agentsPaused={overview.workspace.agents_paused}
              readOnly={isReadOnly}
              onSwitchToGraph={() => handleViewChange("Graph")}
            />
          )}
        </main>

        {activeView !== "What-If" && overview && (
          <RightPanel
            workspaceId={overview.workspace.id}
            mode={rightMode}
            onModeChange={setRightMode}
            selectedNode={selectedNode}
            notes={overview.notes}
            groups={overview.groups}
            agents={overview.agents}
            pendingApprovals={overview.pending_approvals}
            agentActions={overview.agent_actions}
            failureMemory={overview.failure_memory}
            agentsPaused={overview.workspace.agents_paused}
            readOnly={isReadOnly}
            onTogglePauseAgents={handleTogglePauseAgents}
            onUpdated={handleDataMutated}
            onFocusInGraph={
              activeView !== "Graph"
                ? (nodeId) => focusNodeInGraph(nodeId)
                : undefined
            }
          />
        )}
      </div>
    </div>
  );
}
