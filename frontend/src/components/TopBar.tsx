import type { ViewMode, Workspace } from "../types";

interface TopBarProps {
  workspace: Workspace | null;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  activeView: ViewMode;
  onViewChange: (view: ViewMode) => void;
  onExport: () => void;
}

const VIEWS: ViewMode[] = ["Graph", "What-If", "Topic", "List"];

export function TopBar({
  workspace,
  searchQuery,
  onSearchChange,
  activeView,
  onViewChange,
  onExport,
}: TopBarProps) {
  return (
    <header className="h-14 border-b border-outline-variant bg-surface px-gutter-md flex items-center justify-between gap-gutter-md shrink-0">
      <div className="flex items-center gap-gutter-md min-w-0">
        <div className="flex items-center gap-gutter-sm shrink-0">
          <div className="w-6 h-6 rounded-full border-2 border-warning flex items-center justify-center bg-surface-container">
            <span className="w-2 h-2 rounded-full bg-warning" aria-hidden="true" />
          </div>
          <span className="font-title text-title-md text-on-surface tracking-tight">
            ResearchGraph
          </span>
        </div>
        <span className="text-outline-variant select-none" aria-hidden="true">
          /
        </span>
        <p className="font-body text-body-sm text-on-surface-variant truncate">
          {workspace?.description ?? "Reproduce: Attention Is All You Need (small scale)"}
        </p>
      </div>

      <div className="flex-1 max-w-md">
        <label className="relative flex items-center">
          <span
            className="material-symbols-outlined text-[16px] text-on-surface-variant absolute left-3 pointer-events-none"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search nodes, notes, tags..."
            aria-label="Search nodes, notes, tags"
            className="w-full h-8 pl-9 pr-3 rounded-full bg-surface-container-low border border-outline-variant text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary"
          />
        </label>
      </div>

      <div className="flex items-center gap-gutter-sm shrink-0">
        <nav
          aria-label="View mode"
          className="flex items-center bg-surface-container-lowest p-0.5 rounded border border-outline-variant"
        >
          {VIEWS.map((view) => {
            const isActive = activeView === view;
            return (
              <button
                key={view}
                type="button"
                onClick={() => onViewChange(view)}
                aria-current={isActive ? "page" : undefined}
                className={
                  isActive
                    ? "px-gutter-sm py-1 rounded-sm bg-primary-container text-on-primary-container font-label text-label-md border border-primary/40"
                    : "px-gutter-sm py-1 rounded-sm text-on-surface-variant hover:text-on-surface font-label text-label-md transition-colors duration-150"
                }
              >
                {view}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md h-8 rounded bg-primary-container text-on-primary-container border border-primary/40 hover:bg-primary/25 transition-colors duration-150"
        >
          <span className="font-label text-label-lg">Share</span>
        </button>

        <button
          type="button"
          onClick={onExport}
          className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md h-8 rounded bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high transition-colors duration-150"
        >
          <span className="font-label text-label-lg">Export</span>
        </button>

        <div className="inline-flex items-center gap-gutter-xs px-gutter-sm h-8 rounded-full bg-success-container text-on-success-container border border-success/40">
          <span className="w-2 h-2 rounded-full bg-success" aria-hidden="true" />
          <span className="font-label text-label-md">
            {workspace?.compute_profile ?? "CPU only: OK"}
          </span>
        </div>
      </div>
    </header>
  );
}
