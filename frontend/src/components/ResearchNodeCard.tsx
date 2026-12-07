import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import type { CategoryColor, NodeType } from "../types";

export interface ResearchNodeData extends Record<string, unknown> {
  nodeType: NodeType;
  title: string;
  subtitle: string | null;
  tags: string[];
  category?: string | null;
  categoryColor?: CategoryColor | null;
  noteCount?: number;
  highlightCount?: number;
  commentCount?: number;
  dimmed?: boolean;
  searchHighlighted?: boolean;
}

export type ResearchFlowNode = Node<ResearchNodeData, "researchNode">;

const TYPE_STYLES: Record<
  NodeType,
  { border: string; stripe: string; glow?: string; monoTitle?: boolean }
> = {
  paper: {
    border: "border-warning/50",
    stripe: "bg-warning",
  },
  dataset: {
    border: "border-tertiary/50",
    stripe: "bg-tertiary",
  },
  code: {
    border: "border-secondary/50",
    stripe: "bg-secondary",
    monoTitle: true,
  },
  question: {
    border: "border-primary/50",
    stripe: "bg-primary",
    glow: "glow-active-node",
  },
  result: {
    border: "border-success/60",
    stripe: "bg-success",
  },
  failure: {
    border: "border-error/60",
    stripe: "bg-error",
    monoTitle: true,
  },
  fix: {
    border: "border-error/45",
    stripe: "bg-error/80",
    monoTitle: true,
  },
};

const CATEGORY_BADGE_STYLES: Record<
  CategoryColor,
  { badge: string; cardAccent: string; dot: string }
> = {
  amber: {
    badge: "bg-warning-container text-on-warning-container border-warning/50",
    cardAccent: "border-dashed border-2 border-warning/70 bg-gradient-to-br from-warning-container/25 to-surface-container rounded-lg",
    dot: "bg-warning",
  },
  cyan: {
    badge: "bg-tertiary-container text-on-tertiary-container border-tertiary/50",
    cardAccent: "border-dashed border-2 border-tertiary/70 bg-gradient-to-br from-tertiary-container/25 to-surface-container rounded-lg",
    dot: "bg-tertiary",
  },
  pink: {
    badge: "bg-error-container text-on-error-container border-error/50",
    cardAccent: "border-dashed border-2 border-error/70 bg-gradient-to-br from-error-container/25 to-surface-container rounded-lg",
    dot: "bg-error",
  },
  emerald: {
    badge: "bg-success-container text-on-success-container border-success/50",
    cardAccent: "border-dashed border-2 border-success/70 bg-gradient-to-br from-success-container/25 to-surface-container rounded-lg",
    dot: "bg-success",
  },
  indigo: {
    badge: "bg-secondary-container text-on-secondary-container border-secondary/50",
    cardAccent: "border-dashed border-2 border-secondary/70 bg-gradient-to-br from-secondary-container/25 to-surface-container rounded-lg",
    dot: "bg-secondary",
  },
};

const HANDLE_CLASS =
  "!w-2.5 !h-2.5 !bg-surface-container-highest !border !border-outline opacity-0 group-hover:opacity-100 transition-opacity";

export function ResearchNodeCard({ data, selected }: NodeProps<ResearchFlowNode>) {
  const styleCfg = TYPE_STYLES[data.nodeType] ?? TYPE_STYLES.question;
  const hasCategory = Boolean(data.category?.trim());
  const catStyle =
    hasCategory && data.categoryColor
      ? CATEGORY_BADGE_STYLES[data.categoryColor] ?? CATEGORY_BADGE_STYLES.indigo
      : hasCategory
        ? CATEGORY_BADGE_STYLES.indigo
        : null;

  const annotationCount =
    (data.noteCount ?? 0) + (data.highlightCount ?? 0) + (data.commentCount ?? 0);

  return (
    <article
      className={`group relative ${
        catStyle ? catStyle.cardAccent : `rounded-md bg-surface-container border ${styleCfg.border}`
      } ${styleCfg.glow ?? ""} ${
        selected ? "ring-2 ring-primary/80" : ""
      } ${
        data.searchHighlighted
          ? "ring-2 ring-warning shadow-[0_0_24px_rgba(245,158,11,0.35)]"
          : ""
      } ${
        data.dimmed ? "opacity-30" : "opacity-100"
      } px-gutter-md py-gutter-sm min-w-[238px] max-w-[276px] transition-all duration-150`}
    >
      <Handle id="left" type="target" position={Position.Left} className={HANDLE_CLASS} />
      <Handle id="top" type="target" position={Position.Top} className={HANDLE_CLASS} />

      <div className="flex items-start gap-gutter-sm">
        <span
          className={`w-1 self-stretch rounded-full ${styleCfg.stripe} shrink-0`}
          aria-hidden="true"
        />
        <div className="flex flex-col gap-1 min-w-0 flex-1">
          {hasCategory && catStyle && (
            <div className="flex items-center justify-between gap-1">
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[10px] font-label font-semibold tracking-wide ${catStyle.badge}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${catStyle.dot}`} />
                {data.category}
              </span>
            </div>
          )}

          <h3
            className={
              styleCfg.monoTitle
                ? "font-mono text-mono-md text-on-surface truncate"
                : "font-title text-title-md text-on-surface leading-5"
            }
          >
            {data.title}
          </h3>

          <div className="flex items-center justify-between gap-2">
            {data.subtitle ? (
              <p className="font-body text-body-sm text-on-surface-variant truncate tabular-nums">
                {data.subtitle}
              </p>
            ) : (
              <span />
            )}
            {annotationCount > 0 && (
              <span
                title={`${data.noteCount ?? 0} notes, ${data.highlightCount ?? 0} highlights, ${data.commentCount ?? 0} comments`}
                className="inline-flex items-center gap-0.5 text-[10px] font-mono text-on-surface-variant shrink-0"
              >
                <span className="material-symbols-outlined text-[12px]">sticky_note_2</span>
                {annotationCount}
              </span>
            )}
          </div>
        </div>
      </div>

      <Handle id="right" type="source" position={Position.Right} className={HANDLE_CLASS} />
      <Handle id="bottom" type="source" position={Position.Bottom} className={HANDLE_CLASS} />
    </article>
  );
}
