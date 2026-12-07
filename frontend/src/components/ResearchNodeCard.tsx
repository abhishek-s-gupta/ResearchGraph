import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import type { NodeType } from "../types";

export interface ResearchNodeData extends Record<string, unknown> {
  nodeType: NodeType;
  title: string;
  subtitle: string | null;
  tags: string[];
  dimmed?: boolean;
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

const HANDLE_CLASS =
  "!w-2.5 !h-2.5 !bg-surface-container-highest !border !border-outline opacity-0 group-hover:opacity-100 transition-opacity";

export function ResearchNodeCard({ data, selected }: NodeProps<ResearchFlowNode>) {
  const styleCfg = TYPE_STYLES[data.nodeType] ?? TYPE_STYLES.question;

  return (
    <article
      className={`group relative rounded-md bg-surface-container border ${styleCfg.border} ${
        styleCfg.glow ?? ""
      } ${selected ? "ring-2 ring-primary/70" : ""} ${
        data.dimmed ? "opacity-35" : "opacity-100"
      } px-gutter-md py-gutter-sm min-w-[238px] max-w-[276px] transition-opacity duration-150`}
    >
      <Handle id="left" type="target" position={Position.Left} className={HANDLE_CLASS} />
      <Handle id="top" type="target" position={Position.Top} className={HANDLE_CLASS} />

      <div className="flex items-start gap-gutter-sm">
        <span
          className={`w-1 self-stretch rounded-full ${styleCfg.stripe} shrink-0`}
          aria-hidden="true"
        />
        <div className="flex flex-col gap-gutter-xs min-w-0">
          <h3
            className={
              styleCfg.monoTitle
                ? "font-mono text-mono-md text-on-surface truncate"
                : "font-title text-title-md text-on-surface leading-5"
            }
          >
            {data.title}
          </h3>
          {data.subtitle && (
            <p className="font-body text-body-sm text-on-surface-variant truncate tabular-nums">
              {data.subtitle}
            </p>
          )}
        </div>
      </div>

      <Handle id="right" type="source" position={Position.Right} className={HANDLE_CLASS} />
      <Handle id="bottom" type="source" position={Position.Bottom} className={HANDLE_CLASS} />
    </article>
  );
}
