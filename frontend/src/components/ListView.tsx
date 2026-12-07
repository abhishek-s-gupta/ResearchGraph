import { useMemo, useState } from "react";
import type { GroupRecord, NodeRecord, NodeType, NoteRecord } from "../types";

interface ListViewProps {
  nodes: NodeRecord[];
  groups: GroupRecord[];
  notes: NoteRecord[];
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  onFocusInGraph: (nodeId: string) => void;
}

const DOT_COLORS: Record<NodeType, string> = {
  paper: "bg-warning",
  dataset: "bg-tertiary",
  code: "bg-secondary",
  question: "bg-primary",
  result: "bg-success",
  failure: "bg-error",
  fix: "bg-error/80",
};

export function ListView({
  nodes,
  groups,
  notes,
  selectedNodeId,
  onSelectNode,
  onFocusInGraph,
}: ListViewProps) {
  const [layout, setLayout] = useState<"list" | "grid">("list");
  const [typeFilter, setTypeFilter] = useState<string>("all");

  const groupMap = useMemo(
    () => new Map(groups.map((g) => [g.id, g.title])),
    [groups]
  );

  const filteredNodes = useMemo(
    () =>
      typeFilter === "all"
        ? nodes
        : nodes.filter((n) => n.node_type === typeFilter),
    [nodes, typeFilter]
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-4 overflow-y-auto p-2">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Nodes ({filteredNodes.length})
          </h1>
          <p className="font-body text-body-sm text-on-surface-variant">
            Browse, filter, and inspect nodes in list or grid mode.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by node type"
            className="h-8 px-2.5 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
          >
            <option value="all">All types</option>
            <option value="paper">Paper</option>
            <option value="dataset">Dataset</option>
            <option value="code">Code</option>
            <option value="question">Question</option>
            <option value="result">Result</option>
            <option value="failure">Failure</option>
            <option value="fix">Fix</option>
          </select>

          <div className="flex items-center bg-surface-container-lowest p-0.5 rounded border border-outline-variant">
            <button
              type="button"
              onClick={() => setLayout("list")}
              className={`px-2.5 py-1 rounded-sm font-label text-label-md ${
                layout === "list"
                  ? "bg-primary-container text-on-primary-container border border-primary/40"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              List
            </button>
            <button
              type="button"
              onClick={() => setLayout("grid")}
              className={`px-2.5 py-1 rounded-sm font-label text-label-md ${
                layout === "grid"
                  ? "bg-primary-container text-on-primary-container border border-primary/40"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              Grid
            </button>
          </div>
        </div>
      </div>

      {layout === "list" ? (
        <div className="rounded-md bg-surface-container-low border border-outline-variant overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-container border-b border-outline-variant">
              <tr>
                <th className="px-4 py-2.5 font-label text-label-md text-on-surface-variant">
                  Node
                </th>
                <th className="px-4 py-2.5 font-label text-label-md text-on-surface-variant">
                  Type / Category
                </th>
                <th className="px-4 py-2.5 font-label text-label-md text-on-surface-variant">
                  Topic
                </th>
                <th className="px-4 py-2.5 font-label text-label-md text-on-surface-variant">
                  Tags
                </th>
                <th className="px-4 py-2.5 font-label text-label-md text-on-surface-variant text-right">
                  Notes
                </th>
                <th className="px-4 py-2.5 font-label text-label-md text-on-surface-variant text-right">
                  Graph
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filteredNodes.map((node) => {
                const noteCount = notes.filter((n) => n.node_id === node.id).length;
                const category =
                  typeof node.metadata_json?.category === "string"
                    ? node.metadata_json.category
                    : null;
                return (
                  <tr
                    key={node.id}
                    onClick={() => onSelectNode(node.id)}
                    className={`cursor-pointer transition-colors ${
                      selectedNodeId === node.id
                        ? "bg-primary-container/30"
                        : "hover:bg-surface-container/60"
                    }`}
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-2.5 h-2.5 rounded-sm shrink-0 ${
                            DOT_COLORS[node.node_type] ?? "bg-primary"
                          }`}
                        />
                        <div>
                          <p className="font-title text-title-sm text-on-surface">
                            {node.title}
                          </p>
                          {node.subtitle && (
                            <p className="font-body text-body-sm text-on-surface-variant">
                              {node.subtitle}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="font-label text-label-md text-on-surface">
                        {node.node_type}
                      </span>
                      {category && (
                        <span className="ml-2 px-1.5 py-0.5 rounded-sm bg-secondary-container text-on-secondary-container text-[10px] font-label">
                          {category}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-body text-body-sm text-on-surface-variant">
                      {node.group_id ? groupMap.get(node.group_id) ?? "Topic" : "Ungrouped"}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex gap-1 flex-wrap">
                        {node.tags.map((t) => (
                          <span
                            key={t}
                            className="px-1.5 py-0.5 rounded-full bg-surface-container border border-outline-variant text-[10px] font-label text-on-surface-variant"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      {noteCount}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onFocusInGraph(node.id);
                        }}
                        className="px-2 py-1 rounded bg-surface-container border border-outline-variant text-label-md font-label text-on-surface-variant hover:text-on-surface"
                      >
                        Locate
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredNodes.map((node) => {
            const noteCount = notes.filter((n) => n.node_id === node.id).length;
            const category =
              typeof node.metadata_json?.category === "string"
                ? node.metadata_json.category
                : null;
            return (
              <article
                key={node.id}
                onClick={() => onSelectNode(node.id)}
                className={`rounded-md bg-surface-container border p-3.5 cursor-pointer flex flex-col justify-between gap-2.5 transition-all ${
                  selectedNodeId === node.id
                    ? "border-primary ring-2 ring-primary/40"
                    : "border-outline-variant hover:border-outline"
                }`}
              >
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-label text-on-surface-variant">
                      <span
                        className={`w-2 h-2 rounded-sm ${
                          DOT_COLORS[node.node_type] ?? "bg-primary"
                        }`}
                      />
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

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/60">
                  <span className="font-mono text-mono-sm text-on-surface-variant">
                    {noteCount} notes
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onFocusInGraph(node.id);
                    }}
                    className="px-2 py-0.5 rounded bg-surface-container-low border border-outline-variant text-label-md font-label text-on-surface-variant hover:text-on-surface"
                  >
                    Locate
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
