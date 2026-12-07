import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import type { SearchResultItem, ViewMode, Workspace } from "../types";

interface TopBarProps {
  workspace: Workspace | null;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSelectSearchResult: (item: SearchResultItem) => void;
  activeView: ViewMode;
  onViewChange: (view: ViewMode) => void;
  onExport: () => void;
  readOnly?: boolean;
}

const VIEWS: ViewMode[] = ["Graph", "What-If", "Topic", "List"];

export function TopBar({
  workspace,
  searchQuery,
  onSearchChange,
  onSelectSearchResult,
  activeView,
  onViewChange,
  onExport,
  readOnly = false,
}: TopBarProps) {
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      api
        .search(trimmed, readOnly && workspace ? workspace.id : undefined)
        .then((items) => {
          setResults(items);
          setSearchOpen(true);
        })
        .catch(() => setResults([]));
    }, 150);
    return () => window.clearTimeout(timer);
  }, [searchQuery, readOnly, workspace]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(e.target as Node)
      ) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const handleShareClick = async () => {
    if (!workspace) return;
    try {
      const link = await api.createShareLink(workspace.id);
      const url = `${window.location.origin}/?share=${link.share_token}`;
      setShareUrl(url);
      setCopied(false);
    } catch (err) {
      console.error("Failed to create share link:", err);
    }
  };

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <header className="h-14 border-b border-outline-variant bg-surface px-gutter-md flex items-center justify-between gap-gutter-md shrink-0 relative z-30">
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
        {readOnly && (
          <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container border border-warning/40 font-label text-label-md shrink-0">
            Read-only shared view
          </span>
        )}
      </div>

      {/* Global Search */}
      <div ref={searchBoxRef} className="flex-1 max-w-md relative">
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
            onFocus={() => {
              if (results.length > 0) setSearchOpen(true);
            }}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search nodes, notes, tags..."
            aria-label="Search nodes, notes, tags"
            className="w-full h-8 pl-9 pr-3 rounded-full bg-surface-container-low border border-outline-variant text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary"
          />
        </label>

        {searchOpen && searchQuery.trim() && (
          <div className="absolute left-0 right-0 top-10 rounded-md bg-surface-container border border-outline-variant shadow-2xl overflow-hidden z-40 max-h-80 overflow-y-auto">
            {results.length === 0 ? (
              <div className="px-3 py-2.5 text-body-sm text-on-surface-variant">
                No matches across titles, notes, tags, or topics.
              </div>
            ) : (
              <ul className="divide-y divide-outline-variant">
                {results.map((item) => (
                  <li key={`${item.kind}-${item.id}`}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSearchResult(item);
                        setSearchOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-surface-container-high flex items-start justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded-sm bg-primary-container text-on-primary-container text-[10px] font-label uppercase">
                            {item.kind}
                          </span>
                          <span className="font-title text-title-sm text-on-surface truncate">
                            {item.title}
                          </span>
                        </div>
                        {item.subtitle && (
                          <p className="font-body text-body-sm text-on-surface-variant truncate mt-0.5">
                            {item.subtitle}
                          </p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <span className="block font-label text-label-md text-primary">
                          {item.match_context ?? item.kind}
                        </span>
                        <span className="block font-mono text-[10px] text-on-surface-variant">
                          {item.workspace_name}
                        </span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Right Actions & View Switcher */}
      <div className="flex items-center gap-gutter-sm shrink-0 relative">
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
                    : "px-gutter-sm py-1 rounded-sm text-on-surface-variant hover:text-on-surface font-label text-label-md transition-colors duration-state-change ease-state-change"
                }
              >
                {view}
              </button>
            );
          })}
        </nav>

        {!readOnly && (
          <button
            type="button"
            onClick={handleShareClick}
            className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md h-8 rounded bg-primary-container text-on-primary-container border border-primary/40 hover:bg-primary/25 transition-colors duration-state-change ease-state-change"
          >
            <span className="font-label text-label-lg">Share</span>
          </button>
        )}

        <button
          type="button"
          onClick={onExport}
          className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md h-8 rounded bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high transition-colors duration-state-change ease-state-change"
        >
          <span className="font-label text-label-lg">Export</span>
        </button>

        <div className="inline-flex items-center gap-gutter-xs px-gutter-sm h-8 rounded-full bg-success-container text-on-success-container border border-success/40">
          <span className="w-2 h-2 rounded-full bg-success" aria-hidden="true" />
          <span className="font-label text-label-md">
            {workspace?.compute_profile ?? "CPU only: OK"}
          </span>
        </div>

        {/* Read-only Share Link Popover */}
        {shareUrl && (
          <div className="absolute right-0 top-12 w-80 rounded-md bg-surface-container border border-outline-variant p-3 shadow-2xl z-50 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-title text-title-sm text-on-surface">
                Read-only share link
              </span>
              <button
                type="button"
                onClick={() => setShareUrl(null)}
                className="text-on-surface-variant hover:text-on-surface text-xs"
              >
                Close
              </button>
            </div>
            <input
              type="text"
              readOnly
              value={shareUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface"
            />
            <div className="flex items-center justify-between gap-2">
              <a
                href={shareUrl}
                target="_blank"
                rel="noreferrer"
                className="font-label text-label-md text-primary hover:underline"
              >
                Open read-only view
              </a>
              <button
                type="button"
                onClick={handleCopyShareUrl}
                className="px-3 h-7 rounded bg-primary-container text-on-primary-container border border-primary/40 font-label text-label-md"
              >
                {copied ? "Copied!" : "Copy link"}
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
