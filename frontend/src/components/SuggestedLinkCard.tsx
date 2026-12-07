import { useState } from "react";
import type { EdgeRecord } from "../types";

interface SuggestedLinkCardProps {
  suggestedEdge: EdgeRecord;
  onAccept: (edgeId: string) => Promise<void>;
  onEdit: (edgeId: string, label: string) => Promise<void>;
  onIgnore: (edgeId: string) => Promise<void>;
}

export function SuggestedLinkCard({
  suggestedEdge,
  onAccept,
  onEdit,
  onIgnore,
}: SuggestedLinkCardProps) {
  const [editing, setEditing] = useState(false);
  const [labelInput, setLabelInput] = useState(
    suggestedEdge.label ?? suggestedEdge.edge_type ?? ""
  );
  const [busy, setBusy] = useState(false);

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = labelInput.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      await onEdit(suggestedEdge.id, trimmed);
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="w-[290px] rounded-md bg-surface-container-low/95 backdrop-blur border border-dashed border-primary/60 p-gutter-md flex flex-col gap-gutter-sm shadow-lg">
      <header className="flex flex-col gap-gutter-xs">
        <h3 className="font-title text-title-sm text-primary">Suggested link</h3>
        <p className="font-mono text-mono-sm text-on-surface truncate">
          {suggestedEdge.label ?? "Annotated Transformer -> train_small.py"}
        </p>
        {suggestedEdge.reason && (
          <p className="font-body text-body-sm text-on-surface-variant">
            Reason: {suggestedEdge.reason}
          </p>
        )}
      </header>

      {editing ? (
        <form onSubmit={handleEditSubmit} className="flex flex-col gap-1.5 pt-1">
          <input
            type="text"
            autoFocus
            disabled={busy}
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            placeholder="Edge label..."
            className="h-7 px-2 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
          />
          <div className="flex items-center gap-1.5">
            <button
              type="submit"
              disabled={busy}
              className="px-gutter-sm py-gutter-xs rounded bg-primary-container text-on-primary-container border border-primary/40 font-label text-label-md hover:bg-primary/25"
            >
              Save & Accept
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setEditing(false)}
              className="px-gutter-sm py-gutter-xs rounded bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-md"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <footer className="flex items-center gap-gutter-sm pt-gutter-xs">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onAccept(suggestedEdge.id);
              } finally {
                setBusy(false);
              }
            }}
            className="px-gutter-sm py-gutter-xs rounded bg-primary-container text-on-primary-container border border-primary/40 hover:bg-primary/25 transition-colors duration-state-change"
          >
            <span className="font-label text-label-md">Accept</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setLabelInput(suggestedEdge.label ?? suggestedEdge.edge_type ?? "");
              setEditing(true);
            }}
            className="px-gutter-sm py-gutter-xs rounded bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high transition-colors duration-state-change"
          >
            <span className="font-label text-label-md">Edit</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onIgnore(suggestedEdge.id);
              } finally {
                setBusy(false);
              }
            }}
            className="px-gutter-sm py-gutter-xs rounded bg-surface-container text-on-surface-variant border border-outline-variant hover:text-on-surface transition-colors duration-state-change"
          >
            <span className="font-label text-label-md">Ignore</span>
          </button>
        </footer>
      )}
    </article>
  );
}
