import type {
  AgentActionRecord,
  AgentRecord,
  FailureMemoryRecord,
  GroupRecord,
  NodeRecord,
  NoteRecord,
  PendingApprovalRecord,
} from "../types";
import { NodeInspector } from "./NodeInspector";
import { RightAgentPanel } from "./RightAgentPanel";

interface RightPanelProps {
  workspaceId: string;
  mode: "agents" | "inspector";
  onModeChange: (mode: "agents" | "inspector") => void;
  selectedNode: NodeRecord | null;
  notes: NoteRecord[];
  groups: GroupRecord[];
  agents: AgentRecord[];
  pendingApprovals: PendingApprovalRecord[];
  agentActions: AgentActionRecord[];
  failureMemory: FailureMemoryRecord[];
  agentsPaused: boolean;
  readOnly?: boolean;
  onTogglePauseAgents: () => Promise<void>;
  onUpdated: () => Promise<void>;
  onFocusInGraph?: (nodeId: string) => void;
}

export function RightPanel({
  workspaceId,
  mode,
  onModeChange,
  selectedNode,
  notes,
  groups,
  agents,
  pendingApprovals,
  agentActions,
  failureMemory,
  agentsPaused,
  readOnly = false,
  onTogglePauseAgents,
  onUpdated,
  onFocusInGraph,
}: RightPanelProps) {
  const showInspector = mode === "inspector" && selectedNode !== null;

  if (!showInspector && selectedNode === null) {
    return (
      <RightAgentPanel
        workspaceId={workspaceId}
        agents={agents}
        pendingApprovals={pendingApprovals}
        agentActions={agentActions}
        failureMemory={failureMemory}
        agentsPaused={agentsPaused}
        readOnly={readOnly}
        onTogglePauseAgents={onTogglePauseAgents}
        onDataMutated={onUpdated}
      />
    );
  }

  return (
    <aside className="w-[340px] shrink-0 border-l border-outline-variant bg-surface flex flex-col overflow-hidden">
      <div className="px-gutter-md pt-3 pb-2 border-b border-outline-variant flex items-center gap-1 bg-surface shrink-0">
        <button
          type="button"
          onClick={() => onModeChange("agents")}
          className={`flex-1 py-1.5 rounded-sm font-label text-label-md transition-colors ${
            !showInspector
              ? "bg-primary-container text-on-primary-container border border-primary/40"
              : "text-on-surface-variant hover:text-on-surface"
          }`}
        >
          Agent team
        </button>
        <button
          type="button"
          onClick={() => onModeChange("inspector")}
          className={`flex-1 py-1.5 rounded-sm font-label text-label-md transition-colors ${
            showInspector
              ? "bg-primary-container text-on-primary-container border border-primary/40"
              : "text-on-surface-variant hover:text-on-surface"
          }`}
        >
          Inspector
        </button>
      </div>

      {showInspector && selectedNode ? (
        <div className="flex-1 overflow-y-auto p-gutter-md">
          <NodeInspector
            node={selectedNode}
            notes={notes}
            groups={groups}
            readOnly={readOnly}
            onUpdated={onUpdated}
            onFocusInGraph={onFocusInGraph}
          />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto [&>aside]:w-full [&>aside]:border-l-0 [&>aside]:min-h-full">
          <RightAgentPanel
            workspaceId={workspaceId}
            agents={agents}
            pendingApprovals={pendingApprovals}
            agentActions={agentActions}
            failureMemory={failureMemory}
            agentsPaused={agentsPaused}
            readOnly={readOnly}
            onTogglePauseAgents={onTogglePauseAgents}
            onDataMutated={onUpdated}
          />
        </div>
      )}
    </aside>
  );
}
