import { useMemo, useState } from "react";
import type { EdgeRecord, GroupRecord, NodeRecord, NoteRecord } from "../types";

interface TopicViewProps {
  groups: GroupRecord[];
  nodes: NodeRecord[];
  edges: EdgeRecord[];
  notes: NoteRecord[];
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  onFocusInGraph: (nodeId: string) => void;
}

const STRIPE_COLORS: Record<string, string> = {
  paper: "bg-warning",
  dataset: "bg-tertiary",
  code: "bg-secondary",
  question: "bg-primary",
  result: "bg-success",
  failure: "bg-error",
  fix: "bg-error/80",
};

export function TopicView({
  groups,
  nodes,
  edges,
  notes,
  selectedNodeId,
  onSelectNode,
  onFocusInGraph,
}: TopicViewProps) {
  const [selectedTopicId, setSelectedTopicId] = useState<string>(
    groups[0]?.id ?? "ungrouped"
  );

  const topicBuckets = useMemo(() => {
    const buckets = groups.map((g) => ({
      id: g.id,
      title: g.title,
      nodes: nodes.filter((n) => n.group_id === g.id),
    }));
    const ungrouped = nodes.filter((n) => !n.group_id);
    if (ungrouped.length > 0 || buckets.length === 0) {
      buckets.push({ id: "ungrouped", title: "Ungrouped", nodes: ungrouped });
    }
    return buckets;
  }, [groups, nodes]);

  const activeBucket =
    topicBuckets.find((b) => b.id === selectedTopicId) ?? topicBuckets[0];

  const activeNodeIds = new Set(activeBucket?.nodes.map((n) => n.id) ?? []);
  const topicEdges = edges.filter(
    (e) =>
      e.status === "accepted" &&
      (activeNodeIds.has(e.source_id) || activeNodeIds.has(e.target_id))
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-4 overflow-y-auto p-2">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Focused topic view
          </h1>
          <p className="font-body text-body-sm text-on-surface-variant">
            Inspect one research topic cluster at a time with its notes, highlights, and links.
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {topicBuckets.map((bucket) => {
            const isSelected = bucket.id === activeBucket?.id;
            return (
              <button
                key={bucket.id}
                type="button"
                onClick={() => setSelectedTopicId(bucket.id)}
                className={`px-3 py-1.5 rounded-md font-label text-label-md border transition-colors ${
                  isSelected
                    ? "bg-primary-container text-on-primary-container border-primary/50"
                    : "bg-surface-container text-on-surface-variant border-outline-variant hover:text-on-surface"
                }`}
              >
                {bucket.title} ({bucket.nodes.length})
              </button>
            );
          })}
        </div>
      </div>

      {activeBucket && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {activeBucket.nodes.map((node) => {
            const nodeNotes = notes.filter((n) => n.node_id === node.id);
            const highlights = Array.isArray(node.metadata_json?.highlights)
              ? (node.metadata_json.highlights as string[])
              : [];
            const category =
              typeof node.metadata_json?.category === "string"
                ? node.metadata_json.category
                : null;
            const connectedEdges = topicEdges.filter(
              (e) => e.source_id === node.id || e.target_id === node.id
            );

            return (
              <article
                key={node.id}
                onClick={() => onSelectNode(node.id)}
                className={`rounded-md bg-surface-container border p-4 cursor-pointer transition-all flex gap-3 ${
                  selectedNodeId === node.id
                    ? "border-primary ring-2 ring-primary/40"
                    : "border-outline-variant hover:border-outline"
                }`}
              >
                <span
                  className={`w-1 self-stretch rounded-full shrink-0 ${
                    STRIPE_COLORS[node.node_type] ?? "bg-primary"
                  }`}
                />
                <div className="flex-1 min-w-0 flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap mb-1">
                        <span className="text-[10px] font-label uppercase tracking-wide text-on-surface-variant">
                          {node.node_type}
                        </span>
                        {category && (
                          <span className="px-1.5 py-0.5 rounded-sm bg-secondary-container text-on-secondary-container text-[10px] font-label">
                            {category}
                          </span>
                        )}
                      </div>
                      <h3 className="font-title text-title-md text-on-surface">
                        {node.title}
                      </h3>
                      {node.subtitle && (
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {node.subtitle}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onFocusInGraph(node.id);
                      }}
                      className="px-2 py-1 rounded bg-surface-container-low border border-outline-variant text-label-md font-label text-on-surface-variant hover:text-on-surface shrink-0"
                    >
                      Open in Graph
                    </button>
                  </div>

                  {node.summary && (
                    <p className="font-body text-body-sm text-on-surface/90">
                      {node.summary}
                    </p>
                  )}

                  {highlights.length > 0 && (
                    <div className="rounded bg-warning-container/30 border-l-2 border-warning px-2.5 py-1 text-body-sm text-on-surface">
                      “{highlights[0]}”
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-outline-variant/60 text-[11px] text-on-surface-variant">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {node.tags.map((t) => (
                        <span
                          key={t}
                          className="px-1.5 py-0.5 rounded-full bg-surface-container-low border border-outline-variant font-label"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                    <span className="font-mono shrink-0">
                      {nodeNotes.length} notes · {connectedEdges.length} links
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
