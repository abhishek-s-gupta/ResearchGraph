import type {
  AgentActionRecord,
  AgentRecord,
  GroupRecord,
  NodeRecord,
  NoteRecord,
  TimelineEventRecord,
} from "../types";
import { NodeInspector } from "./NodeInspector";
import { RightAgentPanel } from "./RightAgentPanel";

interface RightPanelProps {
  mode: "agents" | "inspector";
  onModeChange: (mode: "agents" | "inspector") => void;
  selectedNode: NodeRecord | null;
  notes: NoteRecord[];
  groups: GroupRecord[];
  agents: AgentRecord[];
  pendingAction: AgentActionRecord | null;
  timelineEvents: TimelineEventRecord[];
  readOnly?: boolean;
  onUpdated: () => Promise<void>;
  onFocusInGraph?: (nodeId: string) => void;
}

export function RightPanel({
  mode,
  onModeChange,
  selectedNode,
  notes,
  groups,
  agents,
  pendingAction,
  timelineEvents,
  readOnly = false,
  onUpdated,
  onFocusInGraph,
}: RightPanelProps) {
  const showInspector = mode === "inspector" && selectedNode !== null;

  if (!showInspector && selectedNode === null) {
    return (
      <RightAgentPanel
        agents={agents}
        pendingAction={pendingAction}
        timelineEvents={timelineEvents}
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
            agents={agents}
            pendingAction={pendingAction}
            timelineEvents={timelineEvents}
          />
        </div>
      )}
    </aside>
  );
}
