import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
  type NodeTypes,
  type OnNodeDrag,
  useReactFlow,
} from "@xyflow/react";

import { api } from "../api";
import type { EdgeRecord, GroupRecord, NodeRecord, NodeType } from "../types";
import { ResearchNodeCard, type ResearchFlowNode } from "./ResearchNodeCard";
import { SuggestedLinkCard } from "./SuggestedLinkCard";
import { TopicGroupNode, type TopicGroupFlowNode } from "./TopicGroupNode";

type AppFlowNode = TopicGroupFlowNode | ResearchFlowNode;

const nodeTypes: NodeTypes = {
  topicGroup: TopicGroupNode,
  researchNode: ResearchNodeCard,
};

interface GraphCanvasProps {
  workspaceId: string;
  groups: GroupRecord[];
  nodeRecords: NodeRecord[];
  edgeRecords: EdgeRecord[];
  searchQuery: string;
  activeTag: string | null;
  onDataMutated: () => Promise<void>;
  quickAddType: NodeType | null;
  onQuickAddHandled: () => void;
}

function getEdgeStroke(
  edge: EdgeRecord,
  nodeMap: Map<string, NodeRecord>
): string {
  const source = nodeMap.get(edge.source_id);
  const target = nodeMap.get(edge.target_id);
  if (
    source?.node_type === "failure" ||
    source?.node_type === "fix" ||
    target?.node_type === "fix"
  ) {
    return "#EF4444";
  }
  if (edge.edge_type === "mirrors") {
    return "#14B8A6";
  }
  return "#475569";
}

function buildFlowNodes(
  groups: GroupRecord[],
  nodeRecords: NodeRecord[],
  searchQuery: string,
  activeTag: string | null,
  onResizeCommit: (groupId: string, width: number, height: number) => void
): AppFlowNode[] {
  const query = searchQuery.trim().toLowerCase();

  const groupNodes: TopicGroupFlowNode[] = groups.map((g) => {
    const childResult = nodeRecords.find(
      (n) =>
        n.group_id === g.id &&
        typeof n.metadata_json?.reproduced_pct === "number"
    );
    const reproducedPct =
      typeof childResult?.metadata_json?.reproduced_pct === "number"
        ? (childResult.metadata_json.reproduced_pct as number)
        : null;

    return {
      id: g.id,
      type: "topicGroup",
      position: { x: g.position_x, y: g.position_y },
      style: { width: g.width, height: g.height },
      data: {
        title: g.title,
        reproducedPct,
        onResizeCommit,
      },
      zIndex: -1,
    };
  });

  const researchNodes: ResearchFlowNode[] = nodeRecords.map((n) => {
    const matchesSearch =
      !query ||
      n.title.toLowerCase().includes(query) ||
      (n.subtitle ?? "").toLowerCase().includes(query) ||
      n.tags.some((t) => t.toLowerCase().includes(query));
    const matchesTag = !activeTag || n.tags.includes(activeTag);

    return {
      id: n.id,
      type: "researchNode",
      position: { x: n.position_x, y: n.position_y },
      ...(n.group_id ? { parentId: n.group_id } : {}),
      data: {
        nodeType: n.node_type,
        title: n.title,
        subtitle: n.subtitle,
        tags: n.tags,
        dimmed: !(matchesSearch && matchesTag),
      },
      zIndex: 1,
    };
  });

  return [...groupNodes, ...researchNodes];
}

function buildFlowEdges(
  edgeRecords: EdgeRecord[],
  nodeRecords: NodeRecord[]
): Edge[] {
  const nodeMap = new Map(nodeRecords.map((n) => [n.id, n]));
  return edgeRecords
    .filter((e) => e.status === "accepted")
    .map((e) => ({
      id: e.id,
      source: e.source_id,
      target: e.target_id,
      sourceHandle: "right",
      targetHandle: "left",
      type: "default",
      label: e.label ?? undefined,
      style: { stroke: getEdgeStroke(e, nodeMap), strokeWidth: 1.6 },
      labelStyle: { fill: "#94A3B8", fontSize: 11 },
    }));
}

export function GraphCanvas({
  workspaceId,
  groups,
  nodeRecords,
  edgeRecords,
  searchQuery,
  activeTag,
  onDataMutated,
  quickAddType,
  onQuickAddHandled,
}: GraphCanvasProps) {
  const { fitView } = useReactFlow();
  const [flowNodes, setFlowNodes] = useState<AppFlowNode[]>([]);
  const [flowEdges, setFlowEdges] = useState<Edge[]>([]);
  const [addingNode, setAddingNode] = useState(false);
  const [newNodeTitle, setNewNodeTitle] = useState("");
  const [newNodeType, setNewNodeType] = useState<NodeType>("question");

  const handleResizeCommit = useCallback(
    async (groupId: string, width: number, height: number) => {
      try {
        await api.updateGroup(groupId, { width, height });
        await onDataMutated();
      } catch (err) {
        console.error("Failed to resize group:", err);
      }
    },
    [onDataMutated]
  );

  useEffect(() => {
    setFlowNodes(
      buildFlowNodes(
        groups,
        nodeRecords,
        searchQuery,
        activeTag,
        handleResizeCommit
      )
    );
  }, [groups, nodeRecords, searchQuery, activeTag, handleResizeCommit]);

  useEffect(() => {
    setFlowEdges(buildFlowEdges(edgeRecords, nodeRecords));
  }, [edgeRecords, nodeRecords]);

  useEffect(() => {
    if (quickAddType) {
      setNewNodeType(quickAddType);
      setAddingNode(true);
      onQuickAddHandled();
    }
  }, [quickAddType, onQuickAddHandled]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fitView({ padding: 0.14, duration: 250 });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [workspaceId, fitView]);

  const suggestedEdge = useMemo(
    () => edgeRecords.find((e) => e.status === "suggested") ?? null,
    [edgeRecords]
  );

  const selectedResearchNodes = useMemo(
    () =>
      flowNodes.filter(
        (n): n is ResearchFlowNode => n.selected === true && n.type === "researchNode"
      ),
    [flowNodes]
  );

  const onNodesChange = useCallback(
    (changes: NodeChange<AppFlowNode>[]) => {
      setFlowNodes((nds) => applyNodeChanges(changes, nds));
    },
    []
  );

  const onEdgesChange = useCallback((changes: EdgeChange<Edge>[]) => {
    setFlowEdges((eds) => applyEdgeChanges(changes, eds));
  }, []);

  const onConnect = useCallback(
    async (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      try {
        const created = await api.createEdge({
          workspace_id: workspaceId,
          source_id: connection.source,
          target_id: connection.target,
          edge_type: "related",
          status: "accepted",
        });
        setFlowEdges((eds) => [
          ...eds,
          {
            id: created.id,
            source: created.source_id,
            target: created.target_id,
            sourceHandle: connection.sourceHandle ?? "right",
            targetHandle: connection.targetHandle ?? "left",
            style: { stroke: "#475569", strokeWidth: 1.6 },
          },
        ]);
        await onDataMutated();
      } catch (err) {
        console.error("Failed to create edge:", err);
      }
    },
    [workspaceId, onDataMutated]
  );

  const onNodeDragStop: OnNodeDrag<AppFlowNode> = useCallback(
    async (_event, draggedNode) => {
      if (draggedNode.type === "topicGroup") {
        try {
          await api.updateGroup(draggedNode.id, {
            position_x: Math.round(draggedNode.position.x),
            position_y: Math.round(draggedNode.position.y),
          });
        } catch (err) {
          console.error("Failed to persist group position:", err);
        }
        return;
      }

      if (draggedNode.type !== "researchNode") return;

      const currentParent = draggedNode.parentId
        ? flowNodes.find((n) => n.id === draggedNode.parentId)
        : undefined;

      const absX =
        draggedNode.position.x + (currentParent ? currentParent.position.x : 0);
      const absY =
        draggedNode.position.y + (currentParent ? currentParent.position.y : 0);

      const nodeW = draggedNode.measured?.width ?? 250;
      const nodeH = draggedNode.measured?.height ?? 68;
      const centerX = absX + nodeW / 2;
      const centerY = absY + nodeH / 2;

      const groupNodes = flowNodes.filter(
        (n): n is TopicGroupFlowNode => n.type === "topicGroup"
      );
      const targetGroup = groupNodes.find((g) => {
        const gw =
          typeof g.style?.width === "number"
            ? g.style.width
            : g.measured?.width ?? 320;
        const gh =
          typeof g.style?.height === "number"
            ? g.style.height
            : g.measured?.height ?? 360;
        return (
          centerX >= g.position.x &&
          centerX <= g.position.x + gw &&
          centerY >= g.position.y &&
          centerY <= g.position.y + gh
        );
      });

      const nextGroupId = targetGroup ? targetGroup.id : null;
      const nextX = targetGroup
        ? Math.round(absX - targetGroup.position.x)
        : Math.round(absX);
      const nextY = targetGroup
        ? Math.round(absY - targetGroup.position.y)
        : Math.round(absY);

      setFlowNodes((prev) => {
        const updated = prev.map((n) => {
          if (n.id !== draggedNode.id) return n;
          const clone = { ...n, position: { x: nextX, y: nextY } };
          if (nextGroupId) {
            clone.parentId = nextGroupId;
          } else {
            delete clone.parentId;
          }
          return clone;
        });
        // Keep parent groups before child nodes
        const parents = updated.filter((n) => n.type === "topicGroup");
        const children = updated.filter((n) => n.type !== "topicGroup");
        return [...parents, ...children];
      });

      try {
        await api.updateNode(draggedNode.id, {
          group_id: nextGroupId,
          position_x: nextX,
          position_y: nextY,
        });
      } catch (err) {
        console.error("Failed to persist node drag:", err);
      }
    },
    [flowNodes]
  );

  const onEdgesDelete = useCallback(
    async (deleted: Edge[]) => {
      try {
        await Promise.all(deleted.map((e) => api.deleteEdge(e.id)));
        await onDataMutated();
      } catch (err) {
        console.error("Failed to delete edges:", err);
      }
    },
    [onDataMutated]
  );

  const onNodesDelete = useCallback(
    async (deleted: Node[]) => {
      try {
        await Promise.all(
          deleted.map((n) =>
            n.type === "topicGroup"
              ? api.deleteGroup(n.id)
              : api.deleteNode(n.id)
          )
        );
        await onDataMutated();
      } catch (err) {
        console.error("Failed to delete nodes:", err);
      }
    },
    [onDataMutated]
  );

  const handleCreateNode = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newNodeTitle.trim();
    if (!title) return;
    try {
      await api.createNode({
        workspace_id: workspaceId,
        node_type: newNodeType,
        title,
        subtitle: newNodeType.charAt(0).toUpperCase() + newNodeType.slice(1),
        position_x: 120 + Math.round(Math.random() * 80),
        position_y: 440 + Math.round(Math.random() * 60),
      });
      setNewNodeTitle("");
      setAddingNode(false);
      await onDataMutated();
    } catch (err) {
      console.error("Failed to create node:", err);
    }
  };

  const handleCreateEmptyGroup = async () => {
    try {
      await api.createGroup({
        workspace_id: workspaceId,
        title: `Topic: Cluster ${groups.length + 1}`,
        position_x: 60 + groups.length * 40,
        position_y: 420,
        width: 320,
        height: 220,
      });
      await onDataMutated();
    } catch (err) {
      console.error("Failed to create group:", err);
    }
  };

  const handleGroupSelected = async () => {
    if (selectedResearchNodes.length === 0) return;
    const absPositions = selectedResearchNodes.map((n) => {
      const parent = n.parentId
        ? flowNodes.find((g) => g.id === n.parentId)
        : undefined;
      return {
        node: n,
        x: n.position.x + (parent ? parent.position.x : 0),
        y: n.position.y + (parent ? parent.position.y : 0),
        w: n.measured?.width ?? 255,
        h: n.measured?.height ?? 68,
      };
    });

    const minX = Math.min(...absPositions.map((p) => p.x)) - 20;
    const minY = Math.min(...absPositions.map((p) => p.y)) - 48;
    const maxX = Math.max(...absPositions.map((p) => p.x + p.w)) + 20;
    const maxY = Math.max(...absPositions.map((p) => p.y + p.h)) + 20;

    try {
      const grp = await api.createGroup({
        workspace_id: workspaceId,
        title: `Topic: Group ${groups.length + 1}`,
        position_x: Math.round(minX),
        position_y: Math.round(minY),
        width: Math.max(300, Math.round(maxX - minX)),
        height: Math.max(180, Math.round(maxY - minY)),
      });
      await Promise.all(
        absPositions.map((p) =>
          api.updateNode(p.node.id, {
            group_id: grp.id,
            position_x: Math.round(p.x - minX),
            position_y: Math.round(p.y - minY),
          })
        )
      );
      await onDataMutated();
    } catch (err) {
      console.error("Failed to group selected nodes:", err);
    }
  };

  const handleUngroupSelected = async () => {
    const grouped = selectedResearchNodes.filter((n) => n.parentId);
    if (grouped.length === 0) return;
    try {
      await Promise.all(
        grouped.map((n) => {
          const parent = flowNodes.find((g) => g.id === n.parentId);
          const absX = n.position.x + (parent ? parent.position.x : 0);
          const absY = n.position.y + (parent ? parent.position.y : 0);
          return api.updateNode(n.id, {
            group_id: null,
            position_x: Math.round(absX),
            position_y: Math.round(absY),
          });
        })
      );
      await onDataMutated();
    } catch (err) {
      console.error("Failed to ungroup nodes:", err);
    }
  };

  const handleAcceptSuggested = async (edgeId: string) => {
    try {
      await api.updateEdge(edgeId, { status: "accepted", label: null });
      await onDataMutated();
    } catch (err) {
      console.error("Failed to accept suggested link:", err);
    }
  };

  const handleIgnoreSuggested = async (edgeId: string) => {
    try {
      await api.updateEdge(edgeId, { status: "ignored" });
      await onDataMutated();
    } catch (err) {
      console.error("Failed to ignore suggested link:", err);
    }
  };

  return (
    <div className="flex-1 min-h-0 relative rounded-md">
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeDragStop={onNodeDragStop}
        onNodesDelete={onNodesDelete}
        onEdgesDelete={onEdgesDelete}
        fitView
        colorMode="dark"
        minZoom={0.3}
        maxZoom={2}
        deleteKeyCode={["Backspace", "Delete"]}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1}
          color="#1E293B"
        />
        <Controls position="bottom-right" showInteractive={false} />
      </ReactFlow>

      {/* Compact Canvas Action Bar (Add / Group) */}
      <div className="absolute top-2 right-2 z-10 flex items-center gap-1.5 bg-surface-container-low/90 backdrop-blur border border-outline-variant rounded-md p-1">
        <button
          type="button"
          onClick={() => setAddingNode((prev) => !prev)}
          className="px-2.5 py-1 rounded-sm text-label-md font-label text-on-surface hover:bg-surface-container-high transition-colors"
        >
          + Node
        </button>
        <button
          type="button"
          onClick={handleCreateEmptyGroup}
          className="px-2.5 py-1 rounded-sm text-label-md font-label text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors"
        >
          + Group
        </button>
        {selectedResearchNodes.length > 0 && (
          <>
            <span className="w-px h-4 bg-outline-variant" aria-hidden="true" />
            <button
              type="button"
              onClick={handleGroupSelected}
              className="px-2.5 py-1 rounded-sm text-label-md font-label bg-primary-container text-on-primary-container border border-primary/40 hover:bg-primary/25 transition-colors"
            >
              Group ({selectedResearchNodes.length})
            </button>
            {selectedResearchNodes.some((n) => Boolean(n.parentId)) && (
              <button
                type="button"
                onClick={handleUngroupSelected}
                className="px-2.5 py-1 rounded-sm text-label-md font-label text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors"
              >
                Ungroup
              </button>
            )}
          </>
        )}
      </div>

      {/* Inline Quick-Add Node Popover */}
      {addingNode && (
        <form
          onSubmit={handleCreateNode}
          className="absolute top-12 right-2 z-20 w-72 rounded-md bg-surface-container border border-outline-variant p-3 shadow-xl flex flex-col gap-2"
        >
          <div className="flex items-center justify-between">
            <span className="font-label text-label-lg text-on-surface">
              Add graph node
            </span>
            <button
              type="button"
              onClick={() => setAddingNode(false)}
              className="text-on-surface-variant hover:text-on-surface text-xs"
            >
              Esc
            </button>
          </div>
          <select
            value={newNodeType}
            onChange={(e) => setNewNodeType(e.target.value as NodeType)}
            className="h-8 px-2 rounded bg-surface-container-low border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
          >
            <option value="question">Question (blue)</option>
            <option value="paper">Paper (amber)</option>
            <option value="dataset">Dataset (teal)</option>
            <option value="code">Code (violet)</option>
            <option value="result">Result (green)</option>
            <option value="failure">Failure (coral)</option>
            <option value="fix">Fix (coral)</option>
          </select>
          <input
            type="text"
            autoFocus
            value={newNodeTitle}
            onChange={(e) => setNewNodeTitle(e.target.value)}
            placeholder="Node title..."
            className="h-8 px-2.5 rounded bg-surface-container-low border border-outline-variant text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
          />
          <button
            type="submit"
            className="h-8 rounded bg-primary-container text-on-primary-container border border-primary/40 font-label text-label-lg hover:bg-primary/25 transition-colors"
          >
            Add to canvas
          </button>
        </form>
      )}

      {/* Floating Suggested Link Card (Bottom Left of Canvas) */}
      {suggestedEdge && (
        <div className="absolute bottom-3 left-3 z-10">
          <SuggestedLinkCard
            suggestedEdge={suggestedEdge}
            onAccept={handleAcceptSuggested}
            onIgnore={handleIgnoreSuggested}
          />
        </div>
      )}
    </div>
  );
}
