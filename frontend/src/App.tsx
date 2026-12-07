import { useCallback, useEffect, useState } from "react";
import { ReactFlowProvider } from "@xyflow/react";

import { api } from "./api";
import { GraphCanvas } from "./components/GraphCanvas";
import { LeftSidebar } from "./components/LeftSidebar";
import { ReplayTimeline } from "./components/ReplayTimeline";
import { RightAgentPanel } from "./components/RightAgentPanel";
import { TopBar } from "./components/TopBar";
import type { NodeType, ViewMode, Workspace, WorkspaceOverview } from "./types";

export default function App() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>("");
  const [overview, setOverview] = useState<WorkspaceOverview | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ViewMode>("Graph");
  const [quickAddType, setQuickAddType] = useState<NodeType | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadWorkspaces = useCallback(async () => {
    try {
      const list = await api.listWorkspaces();
      setWorkspaces(list);
      if (list.length > 0) {
        setActiveWorkspaceId((prev) => prev || list[0].id);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to connect to backend API"
      );
    }
  }, []);

  const loadOverview = useCallback(async (wsId: string) => {
    if (!wsId) return;
    try {
      const data = await api.getWorkspaceOverview(wsId);
      setOverview(data);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to load workspace"
      );
    }
  }, []);

  useEffect(() => {
    void loadWorkspaces();
  }, [loadWorkspaces]);

  useEffect(() => {
    if (activeWorkspaceId) {
      void loadOverview(activeWorkspaceId);
    }
  }, [activeWorkspaceId, loadOverview]);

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

  const pendingAction =
    overview?.agent_actions.find((a) => a.status === "pending_approval") ?? null;

  return (
    <div className="h-screen w-screen flex flex-col bg-background text-on-background overflow-hidden">
      <TopBar
        workspace={overview?.workspace ?? null}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        activeView={activeView}
        onViewChange={setActiveView}
        onExport={handleExport}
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
          activeTag={activeTag}
          onToggleTag={handleToggleTag}
          onQuickAddNode={setQuickAddType}
          failureMemory={overview?.failure_memory ?? []}
        />

        <main className="flex-1 min-w-0 bg-background p-gutter-md flex flex-col justify-between gap-gutter-md overflow-hidden">
          {overview ? (
            <ReactFlowProvider>
              <GraphCanvas
                workspaceId={overview.workspace.id}
                groups={overview.groups}
                nodeRecords={overview.nodes}
                edgeRecords={overview.edges}
                searchQuery={searchQuery}
                activeTag={activeTag}
                onDataMutated={() => loadOverview(overview.workspace.id)}
                quickAddType={quickAddType}
                onQuickAddHandled={() => setQuickAddType(null)}
              />
            </ReactFlowProvider>
          ) : (
            <div className="flex-1 flex items-center justify-center text-body-md text-on-surface-variant">
              Loading workspace graph...
            </div>
          )}

          <ReplayTimeline />
        </main>

        <RightAgentPanel
          agents={overview?.agents ?? []}
          pendingAction={pendingAction}
          timelineEvents={overview?.timeline_events ?? []}
        />
      </div>
    </div>
  );
}
