import { NodeResizer, type Node, type NodeProps } from "@xyflow/react";

export interface TopicGroupData extends Record<string, unknown> {
  title: string;
  reproducedPct?: number | null;
  searchHighlighted?: boolean;
  onResizeCommit?: (groupId: string, width: number, height: number) => void;
}

export type TopicGroupFlowNode = Node<TopicGroupData, "topicGroup">;

export function TopicGroupNode({ id, data, selected }: NodeProps<TopicGroupFlowNode>) {
  return (
    <section
      aria-label={data.title}
      className={`w-full h-full rounded-lg border border-dashed ${
        data.searchHighlighted
          ? "border-warning bg-warning-container/10 ring-2 ring-warning/60"
          : selected
            ? "border-primary bg-primary-container/10"
            : "border-outline bg-surface-container-lowest/40"
      } p-gutter-md flex flex-col justify-between relative transition-all duration-150`}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={260}
        minHeight={180}
        lineClassName="!border-primary"
        handleClassName="!w-2.5 !h-2.5 !bg-primary !border-surface"
        onResizeEnd={(_event, params) => {
          data.onResizeCommit?.(id, Math.round(params.width), Math.round(params.height));
        }}
      />

      <h2 className="font-label text-label-lg text-on-surface-variant select-none">
        {data.title}
      </h2>

      {typeof data.reproducedPct === "number" && (
        <div className="flex justify-end pointer-events-none">
          <span className="inline-flex items-center px-gutter-md py-gutter-xs rounded-full bg-success-container text-on-success-container border border-success/50">
            <span className="font-label text-label-lg tabular-nums">
              reproduced {data.reproducedPct}%
            </span>
          </span>
        </div>
      )}
    </section>
  );
}
