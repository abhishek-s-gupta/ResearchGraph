import type { EdgeRecord } from "../types";

interface SuggestedLinkCardProps {
  suggestedEdge: EdgeRecord;
  onAccept: (edgeId: string) => void;
  onIgnore: (edgeId: string) => void;
}

export function SuggestedLinkCard({
  suggestedEdge,
  onAccept,
  onIgnore,
}: SuggestedLinkCardProps) {
  return (
    <article className="w-[290px] rounded-md bg-surface-container-low border border-dashed border-primary/60 p-gutter-md flex flex-col gap-gutter-sm shadow-lg">
      <header className="flex flex-col gap-gutter-xs">
        <h3 className="font-title text-title-sm text-primary">Suggested link</h3>
        <p className="font-mono text-mono-sm text-on-surface">
          {suggestedEdge.label ?? "Annotated Transformer -> train_small.py"}
        </p>
        {suggestedEdge.reason && (
          <p className="font-body text-body-sm text-on-surface-variant">
            Reason: {suggestedEdge.reason}
          </p>
        )}
      </header>
      <footer className="flex items-center gap-gutter-sm pt-gutter-xs">
        <button
          type="button"
          onClick={() => onAccept(suggestedEdge.id)}
          className="px-gutter-sm py-gutter-xs rounded bg-primary-container text-on-primary-container border border-primary/40 hover:bg-primary/25 transition-colors duration-150"
        >
          <span className="font-label text-label-md">Accept</span>
        </button>
        <button
          type="button"
          className="px-gutter-sm py-gutter-xs rounded bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high transition-colors duration-150"
        >
          <span className="font-label text-label-md">Edit</span>
        </button>
        <button
          type="button"
          onClick={() => onIgnore(suggestedEdge.id)}
          className="px-gutter-sm py-gutter-xs rounded bg-surface-container text-on-surface-variant border border-outline-variant hover:text-on-surface transition-colors duration-150"
        >
          <span className="font-label text-label-md">Ignore</span>
        </button>
      </footer>
    </article>
  );
}
