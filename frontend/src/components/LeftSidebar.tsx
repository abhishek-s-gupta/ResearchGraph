import type { FailureMemoryRecord, NodeType, Workspace } from "../types";

interface LeftSidebarProps {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  onSelectWorkspace: (workspaceId: string) => void;
  activeTag: string | null;
  onToggleTag: (tag: string) => void;
  onQuickAddNode: (nodeType: NodeType) => void;
  failureMemory: FailureMemoryRecord[];
}

const NODE_TYPE_LEGEND: Array<{
  type: NodeType;
  label: string;
  dotClass: string;
}> = [
  { type: "paper", label: "Paper", dotClass: "bg-warning" },
  { type: "dataset", label: "Dataset", dotClass: "bg-tertiary" },
  { type: "code", label: "Code", dotClass: "bg-secondary" },
  { type: "question", label: "Question", dotClass: "bg-primary" },
  { type: "result", label: "Result", dotClass: "bg-success" },
  { type: "failure", label: "Failure / fix", dotClass: "bg-error" },
];

const TAG_CHIPS = [
  {
    name: "must-read",
    classes: "bg-warning-container text-on-warning-container border-warning/40",
  },
  {
    name: "baseline",
    classes: "bg-primary-container text-on-primary-container border-primary/40",
  },
  {
    name: "failed",
    classes: "bg-error-container text-on-error-container border-error/40",
  },
];

export function LeftSidebar({
  workspaces,
  activeWorkspaceId,
  onSelectWorkspace,
  activeTag,
  onToggleTag,
  onQuickAddNode,
  failureMemory,
}: LeftSidebarProps) {
  const failuresRecorded = failureMemory.length;
  const fixesReused = failureMemory.reduce((acc, item) => acc + item.reuse_count, 0);

  return (
    <aside className="w-[240px] shrink-0 border-r border-outline-variant bg-surface p-gutter-md flex flex-col justify-between gap-gutter-lg overflow-y-auto">
      <div className="flex flex-col gap-gutter-lg">
        {/* Workspaces */}
        <section className="flex flex-col gap-gutter-sm">
          <h2 className="font-label text-label-md text-on-surface-variant px-gutter-xs">
            Workspaces
          </h2>
          <ul className="flex flex-col gap-gutter-xs">
            {workspaces.map((ws) => {
              const isActive = ws.id === activeWorkspaceId;
              return (
                <li key={ws.id}>
                  <button
                    type="button"
                    onClick={() => onSelectWorkspace(ws.id)}
                    className={
                      isActive
                        ? "w-full text-left flex items-center px-gutter-sm py-gutter-xs rounded bg-primary-container/60 border border-primary/60 text-on-surface"
                        : "w-full text-left flex items-center px-gutter-sm py-gutter-xs rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors duration-150"
                    }
                  >
                    <span
                      className={
                        isActive ? "font-title text-title-sm truncate" : "font-body text-body-md truncate"
                      }
                    >
                      {ws.name}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Node Types Legend */}
        <section className="flex flex-col gap-gutter-sm">
          <h2 className="font-label text-label-md text-on-surface-variant px-gutter-xs">
            Node types
          </h2>
          <ul className="flex flex-col gap-gutter-xs px-gutter-xs">
            {NODE_TYPE_LEGEND.map((item) => (
              <li key={item.type} className="group flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm">
                  <span
                    className={`w-2.5 h-2.5 rounded-sm ${item.dotClass} shrink-0`}
                    aria-hidden="true"
                  />
                  <span className="font-body text-body-sm text-on-surface">{item.label}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickAddNode(item.type)}
                  title={`Add ${item.label} node`}
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-[11px] px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant hover:text-on-surface border border-outline-variant transition-opacity"
                >
                  +
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Tags */}
        <section className="flex flex-col gap-gutter-sm">
          <h2 className="font-label text-label-md text-on-surface-variant px-gutter-xs">
            Tags
          </h2>
          <div className="flex flex-col items-start gap-gutter-xs px-gutter-xs">
            {TAG_CHIPS.map((tag) => {
              const selected = activeTag === tag.name;
              return (
                <button
                  key={tag.name}
                  type="button"
                  onClick={() => onToggleTag(tag.name)}
                  className={`inline-flex items-center px-gutter-sm py-0.5 rounded-full border transition-all ${tag.classes} ${
                    selected ? "ring-2 ring-on-surface/50" : "hover:opacity-90"
                  }`}
                >
                  <span className="font-label text-label-md">{tag.name}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Research Memory Summary */}
      <section className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
        <h2 className="font-label text-label-lg text-on-surface">Research memory</h2>
        <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
          {failuresRecorded} failures recorded
        </p>
        <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
          {fixesReused} fixes reused
        </p>
        <div className="pt-gutter-xs border-t border-outline-variant mt-gutter-xs">
          <p className="font-label text-label-md text-on-surface-variant">
            Next best experiment:
          </p>
          <p className="font-label text-label-lg text-success">Try 6 layers vs 4</p>
        </div>
      </section>
    </aside>
  );
}
