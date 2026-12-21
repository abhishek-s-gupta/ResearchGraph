import { useState } from "react";
import type { ExperimentRecord, FailureMemoryRecord, Workspace } from "../types";

interface LeftSidebarProps {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  onSelectWorkspace: (workspaceId: string) => void;
  onCreateWorkspace: (name: string, description: string) => Promise<void>;
  activeTag: string | null;
  onToggleTag: (tag: string) => void;
  failureMemory: FailureMemoryRecord[];
  experiments: ExperimentRecord[];
  availableTags: string[];
  saveStatus: "saved" | "saving";
  readOnly?: boolean;
}

const NODE_TYPE_LEGEND = [
  { label: "Paper", dotClass: "bg-warning" },
  { label: "Dataset", dotClass: "bg-tertiary" },
  { label: "Code", dotClass: "bg-secondary" },
  { label: "Question", dotClass: "bg-primary" },
  { label: "Result", dotClass: "bg-success" },
  { label: "Failure / fix", dotClass: "bg-error" },
];

function getTagClass(tag: string): string {
  if (tag === "must-read") {
    return "bg-warning-container text-on-warning-container border-warning/40";
  }
  if (tag === "failed") {
    return "bg-error-container text-on-error-container border-error/40";
  }
  return "bg-primary-container text-on-primary-container border-primary/40";
}

export function LeftSidebar({
  workspaces,
  activeWorkspaceId,
  onSelectWorkspace,
  onCreateWorkspace,
  activeTag,
  onToggleTag,
  failureMemory,
  experiments,
  availableTags,
  saveStatus,
  readOnly = false,
}: LeftSidebarProps) {
  const [creatingWs, setCreatingWs] = useState(false);
  const [newWsName, setNewWsName] = useState("");
  const [newWsDesc, setNewWsDesc] = useState("");

  const failedRunsCount = experiments.filter((e) => e.status === "failed").length;
  const failuresRecorded = Math.max(failureMemory.length, failedRunsCount);
  const fixesReused = failureMemory.reduce((acc, item) => acc + item.reuse_count, 0);
  const completedRuns = experiments.filter((e) => e.status === "completed");
  const latestBleu =
    typeof completedRuns[0]?.metrics?.bleu === "number"
      ? (completedRuns[0].metrics.bleu as number)
      : null;

  const handleSubmitWs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    await onCreateWorkspace(newWsName.trim(), newWsDesc.trim());
    setNewWsName("");
    setNewWsDesc("");
    setCreatingWs(false);
  };

  return (
    <aside className="w-[240px] shrink-0 border-r border-outline-variant bg-surface p-gutter-md flex flex-col justify-between gap-gutter-lg overflow-y-auto">
      <div className="flex flex-col gap-gutter-lg">
        {/* Workspaces */}
        <section className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between px-gutter-xs">
            <h2 className="font-label text-label-md text-on-surface-variant">
              Workspaces
            </h2>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-mono text-on-surface-variant">
                {saveStatus === "saving" ? "Saving..." : "Saved"}
              </span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setCreatingWs((prev) => !prev)}
                  title="New workspace"
                  className="text-[11px] font-label px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant hover:text-on-surface border border-outline-variant"
                >
                  +
                </button>
              )}
            </div>
          </div>

          {creatingWs && !readOnly && (
            <form
              onSubmit={handleSubmitWs}
              className="rounded bg-surface-container-low border border-outline-variant p-2 flex flex-col gap-1.5"
            >
              <input
                type="text"
                autoFocus
                value={newWsName}
                onChange={(e) => setNewWsName(e.target.value)}
                placeholder="Workspace name"
                className="h-7 px-2 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
              />
              <input
                type="text"
                value={newWsDesc}
                onChange={(e) => setNewWsDesc(e.target.value)}
                placeholder="Goal (optional)"
                className="h-7 px-2 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
              />
              <div className="flex gap-1">
                <button
                  type="submit"
                  className="flex-1 h-7 rounded bg-primary-container text-on-primary-container border border-primary/40 font-label text-label-md"
                >
                  Create
                </button>
                <button
                  type="button"
                  onClick={() => setCreatingWs(false)}
                  className="px-2 h-7 rounded bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-md"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <ul className="flex flex-col gap-gutter-xs">
            {workspaces.map((ws) => {
              const isActive = ws.id === activeWorkspaceId;
              return (
                <li key={ws.id}>
                  <button
                    type="button"
                    disabled={readOnly && !isActive}
                    onClick={() => onSelectWorkspace(ws.id)}
                    className={
                      isActive
                        ? "w-full text-left flex items-center px-gutter-sm py-gutter-xs rounded bg-primary-container/60 border border-primary/60 text-on-surface"
                        : "w-full text-left flex items-center px-gutter-sm py-gutter-xs rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors duration-state-change ease-state-change disabled:opacity-40"
                    }
                  >
                    <span
                      className={
                        isActive
                          ? "font-title text-title-sm truncate"
                          : "font-body text-body-md truncate"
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

        {/* Single Node Types Legend */}
        <section className="flex flex-col gap-gutter-sm">
          <h2 className="font-label text-label-md text-on-surface-variant px-gutter-xs">
            Node types
          </h2>
          <ul className="flex flex-col gap-gutter-xs px-gutter-xs">
            {NODE_TYPE_LEGEND.map((item) => (
              <li key={item.label} className="flex items-center gap-gutter-sm">
                <span
                  className={`w-2.5 h-2.5 rounded-sm ${item.dotClass} shrink-0`}
                  aria-hidden="true"
                />
                <span className="font-body text-body-sm text-on-surface">
                  {item.label}
                </span>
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
            {availableTags.map((tag) => {
              const selected = activeTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onToggleTag(tag)}
                  className={`inline-flex items-center px-gutter-sm py-0.5 rounded-full border transition-all duration-state-change ${getTagClass(
                    tag
                  )} ${
                    selected ? "ring-2 ring-on-surface/50" : "hover:opacity-90"
                  }`}
                >
                  <span className="font-label text-label-md">{tag}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Research Memory Summary */}
      <section className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
        <h2 className="font-label text-label-lg text-on-surface">
          Research memory
        </h2>
        <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
          {failuresRecorded} failures recorded
        </p>
        <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
          {fixesReused} fixes reused
        </p>
        <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
          {experiments.length} experiment runs
        </p>
        <div className="pt-gutter-xs border-t border-outline-variant mt-gutter-xs">
          <p className="font-label text-label-md text-on-surface-variant">
            {latestBleu !== null ? `Latest BLEU: ${latestBleu}` : "Next best experiment:"}
          </p>
          <p className="font-label text-label-lg text-success">
            Try 6 layers vs 4
          </p>
        </div>
      </section>
    </aside>
  );
}
