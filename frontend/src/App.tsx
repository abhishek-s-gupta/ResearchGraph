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
import type { SearchResultItem, ViewMode, Workspace, WorkspaceOverview } from "./types";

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

  const pendingAction =
    overview?.agent_actions.find((a) => a.status === "pending_approval") ?? null;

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
              nodes={overview.nodes}
              failureMemory={overview.failure_memory}
              timelineEvents={overview.timeline_events}
              agents={overview.agents}
              readOnly={isReadOnly}
            />
          )}
        </main>

        {activeView !== "What-If" && (
          <RightPanel
            mode={rightMode}
            onModeChange={setRightMode}
            selectedNode={selectedNode}
            notes={overview?.notes ?? []}
            groups={overview?.groups ?? []}
            agents={overview?.agents ?? []}
            pendingAction={pendingAction}
            timelineEvents={overview?.timeline_events ?? []}
            readOnly={isReadOnly}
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
