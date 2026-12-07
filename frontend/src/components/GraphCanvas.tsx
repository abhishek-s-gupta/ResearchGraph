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
  type EdgeTypes,
  type Node,
  type NodeChange,
  type NodeTypes,
  type OnNodeDrag,
  type Viewport,
  useNodesInitialized,
  useReactFlow,
} from "@xyflow/react";

import { api } from "../api";
import type {
  CategoryColor,
  EdgeRecord,
  GroupRecord,
  NodeRecord,
  NodeType,
  NoteRecord,
} from "../types";
import { CustomResearchEdge } from "./CustomResearchEdge";
import { ResearchNodeCard, type ResearchFlowNode } from "./ResearchNodeCard";
import { SuggestedLinkCard } from "./SuggestedLinkCard";
import { TopicGroupNode, type TopicGroupFlowNode } from "./TopicGroupNode";

type AppFlowNode = TopicGroupFlowNode | ResearchFlowNode;

const nodeTypes: NodeTypes = {
  topicGroup: TopicGroupNode,
  researchNode: ResearchNodeCard,
};

const edgeTypes: EdgeTypes = {
  researchEdge: CustomResearchEdge,
};

const ADD_MENU_ITEMS: Array<{
  type: NodeType;
  label: string;
  dotClass: string;
}> = [
  { type: "paper", label: "Paper", dotClass: "bg-warning" },
  { type: "dataset", label: "Dataset", dotClass: "bg-tertiary" },
  { type: "code", label: "Code", dotClass: "bg-secondary" },
  { type: "question", label: "Question", dotClass: "bg-primary" },
  { type: "result", label: "Result", dotClass: "bg-success" },
  { type: "failure", label: "Failure", dotClass: "bg-error" },
  { type: "fix", label: "Fix", dotClass: "bg-error/80" },
];

export interface FocusRequest {
  nodeId?: string | null;
  groupId?: string | null;
  nonce: number;
}

interface GraphCanvasProps {
  workspaceId: string;
  groups: GroupRecord[];
  nodeRecords: NodeRecord[];
  edgeRecords: EdgeRecord[];
  notes: NoteRecord[];
  searchQuery: string;
  activeTag: string | null;
  selectedNodeId: string | null;
  highlightedNodeId: string | null;
  highlightedGroupId: string | null;
  focusRequest: FocusRequest | null;
  readOnly?: boolean;
  agentsPaused?: boolean;
  onSelectNode: (nodeId: string | null) => void;
  onDataMutated: () => Promise<void>;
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
  notes: NoteRecord[],
  searchQuery: string,
  activeTag: string | null,
  selectedNodeId: string | null,
  highlightedNodeId: string | null,
  highlightedGroupId: string | null,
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
        searchHighlighted: g.id === highlightedGroupId,
        onResizeCommit,
      },
      zIndex: -1,
    };
  });

  const researchNodes: ResearchFlowNode[] = nodeRecords.map((n) => {
    const nodeNotes = notes.filter((note) => note.node_id === n.id);
    const highlights = Array.isArray(n.metadata_json?.highlights)
      ? (n.metadata_json.highlights as string[])
      : [];
    const comments = Array.isArray(n.metadata_json?.comments)
      ? (n.metadata_json.comments as unknown[])
      : [];
    const category =
      typeof n.metadata_json?.category === "string"
        ? n.metadata_json.category
        : null;
    const categoryColor =
      typeof n.metadata_json?.category_color === "string"
        ? (n.metadata_json.category_color as CategoryColor)
        : null;

    const matchesSearch =
      !query ||
      n.title.toLowerCase().includes(query) ||
      (n.subtitle ?? "").toLowerCase().includes(query) ||
      (n.summary ?? "").toLowerCase().includes(query) ||
      n.tags.some((t) => t.toLowerCase().includes(query)) ||
      (category ?? "").toLowerCase().includes(query) ||
      nodeNotes.some(
        (note) =>
          note.title.toLowerCase().includes(query) ||
          note.content.toLowerCase().includes(query)
      );
    const matchesTag = !activeTag || n.tags.includes(activeTag);

    return {
      id: n.id,
      type: "researchNode",
      position: { x: n.position_x, y: n.position_y },
      selected: n.id === selectedNodeId,
      ...(n.group_id ? { parentId: n.group_id } : {}),
      data: {
        nodeType: n.node_type,
        title: n.title,
        subtitle: n.subtitle,
        tags: n.tags,
        category,
        categoryColor,
        noteCount: nodeNotes.length,
        highlightCount: highlights.length,
        commentCount: comments.length,
        dimmed: !(matchesSearch && matchesTag),
        searchHighlighted: n.id === highlightedNodeId,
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
      type: "researchEdge",
      source: e.source_id,
      target: e.target_id,
      sourceHandle: "right",
      targetHandle: "left",
      label: e.label ?? e.edge_type,
      data: { labelText: e.label ?? e.edge_type },
      style: { stroke: getEdgeStroke(e, nodeMap), strokeWidth: 1.6 },
    }));
}

export function GraphCanvas({
  workspaceId,
  groups,
  nodeRecords,
  edgeRecords,
  notes,
  searchQuery,
  activeTag,
  selectedNodeId,
  highlightedNodeId,
  highlightedGroupId,
  focusRequest,
  readOnly = false,
  agentsPaused = false,
  onSelectNode,
  onDataMutated,
}: GraphCanvasProps) {
  const { fitView, setViewport } = useReactFlow();
  const nodesInitialized = useNodesInitialized();
  const [flowNodes, setFlowNodes] = useState<AppFlowNode[]>([]);
  const [flowEdges, setFlowEdges] = useState<Edge[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pendingType, setPendingType] = useState<NodeType | null>(null);
  const [quickTitle, setQuickTitle] = useState("");
  const [quickSourceInput, setQuickSourceInput] = useState("");
  const [submittingReader, setSubmittingReader] = useState(false);
  const [handledFocusNonce, setHandledFocusNonce] = useState<number>(0);
  const [fittedWorkspaceId, setFittedWorkspaceId] = useState<string>("");

  const handleResizeCommit = useCallback(
    async (groupId: string, width: number, height: number) => {
      if (readOnly) return;
      try {
        await api.updateGroup(groupId, { width, height });
        await onDataMutated();
      } catch (err) {
        console.error("Failed to resize group:", err);
      }
    },
    [readOnly, onDataMutated]
  );

  useEffect(() => {
    setFlowNodes(
      buildFlowNodes(
        groups,
        nodeRecords,
        notes,
        searchQuery,
        activeTag,
        selectedNodeId,
        highlightedNodeId,
        highlightedGroupId,
        handleResizeCommit
      )
    );
  }, [
    groups,
    nodeRecords,
    notes,
    searchQuery,
    activeTag,
    selectedNodeId,
    highlightedNodeId,
    highlightedGroupId,
    handleResizeCommit,
  ]);

  useEffect(() => {
    setFlowEdges(buildFlowEdges(edgeRecords, nodeRecords));
  }, [edgeRecords, nodeRecords]);

  useEffect(() => {
    if (!nodesInitialized || fittedWorkspaceId === workspaceId) return;
    setFittedWorkspaceId(workspaceId);

    const savedRaw = localStorage.getItem(`researchgraph.viewport.v2.${workspaceId}`);
    if (savedRaw) {
      try {
        const vp = JSON.parse(savedRaw) as Viewport;
        if (
          typeof vp.x === "number" &&
          typeof vp.y === "number" &&
          typeof vp.zoom === "number"
        ) {
          void setViewport(vp, { duration: 200 });
          return;
        }
      } catch {
        // fallback to fitView
      }
    }
    void fitView({ padding: 0.15, minZoom: 0.8, maxZoom: 1.4, duration: 250 });
  }, [nodesInitialized, workspaceId, fittedWorkspaceId, fitView, setViewport]);

  useEffect(() => {
    if (!focusRequest || focusRequest.nonce === handledFocusNonce) return;
    const targetId = focusRequest.nodeId ?? focusRequest.groupId;
    if (!targetId) return;
    const existsInCanvas = flowNodes.some((n) => n.id === targetId);
    if (!existsInCanvas) return;

    setHandledFocusNonce(focusRequest.nonce);
    const timer = window.setTimeout(() => {
      void fitView({
        nodes: [{ id: targetId }],
        padding: 0.45,
        maxZoom: 1.25,
        duration: 450,
      });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [focusRequest, handledFocusNonce, flowNodes, fitView]);

  const suggestedEdges = useMemo(
    () => edgeRecords.filter((e) => e.status === "suggested"),
    [edgeRecords]
  );

  const selectedResearchNodes = useMemo(
    () =>
      flowNodes.filter(
        (n): n is ResearchFlowNode =>
          n.selected === true && n.type === "researchNode"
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
      if (readOnly || !connection.source || !connection.target) return;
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
            type: "researchEdge",
            source: created.source_id,
            target: created.target_id,
            sourceHandle: connection.sourceHandle ?? "right",
            targetHandle: connection.targetHandle ?? "left",
            label: created.edge_type,
            data: { labelText: created.edge_type },
            style: { stroke: "#475569", strokeWidth: 1.6 },
          },
        ]);
        await onDataMutated();
      } catch (err) {
        console.error("Failed to create edge:", err);
      }
    },
    [readOnly, workspaceId, onDataMutated]
  );

  const onNodeDragStop: OnNodeDrag<AppFlowNode> = useCallback(
    async (_event, draggedNode) => {
      if (readOnly) return;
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
    [readOnly, flowNodes]
  );

  const onEdgesDelete = useCallback(
    async (deleted: Edge[]) => {
      if (readOnly) return;
      try {
        await Promise.all(deleted.map((e) => api.deleteEdge(e.id)));
        await onDataMutated();
      } catch (err) {
        console.error("Failed to delete edges:", err);
      }
    },
    [readOnly, onDataMutated]
  );

  const onNodesDelete = useCallback(
    async (deleted: Node[]) => {
      if (readOnly) return;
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
    [readOnly, onDataMutated]
  );

  const handleQuickCreateNode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !pendingType) return;
    const title = quickTitle.trim();
    if (!title) return;

    const posX = 100 + Math.round(Math.random() * 80);
    const posY = 410 + Math.round(Math.random() * 60);

    try {
      if (pendingType === "paper" || pendingType === "question") {
        setSubmittingReader(true);
        const res = await api.runReaderIngest({
          workspace_id: workspaceId,
          node_type: pendingType,
          title,
          source_input: quickSourceInput.trim(),
          position_x: posX,
          position_y: posY,
        });
        setQuickTitle("");
        setQuickSourceInput("");
        setPendingType(null);
        setMenuOpen(false);
        await onDataMutated();
        onSelectNode(res.node.id);
      } else {
        const created = await api.createNode({
          workspace_id: workspaceId,
          node_type: pendingType,
          title,
          subtitle: pendingType.charAt(0).toUpperCase() + pendingType.slice(1),
          position_x: posX,
          position_y: posY,
        });
        setQuickTitle("");
        setPendingType(null);
        setMenuOpen(false);
        await onDataMutated();
        onSelectNode(created.id);
      }
    } catch (err) {
      console.error("Failed to create node:", err);
    } finally {
      setSubmittingReader(false);
    }
  };

  const handleCreateEmptyGroup = async () => {
    if (readOnly) return;
    try {
      await api.createGroup({
        workspace_id: workspaceId,
        title: `Topic: Cluster ${groups.length + 1}`,
        position_x: 60 + groups.length * 40,
        position_y: 410,
        width: 312,
        height: 200,
      });
      setMenuOpen(false);
      await onDataMutated();
    } catch (err) {
      console.error("Failed to create group:", err);
    }
  };

  const handleGroupSelected = async () => {
    if (readOnly || selectedResearchNodes.length === 0) return;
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
    if (readOnly) return;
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
    if (readOnly) return;
    try {
      await api.decideSuggestedEdge(edgeId, { decision: "accept" });
      await onDataMutated();
    } catch (err) {
      console.error("Failed to accept suggested link:", err);
    }
  };

  const handleEditSuggested = async (edgeId: string, label: string) => {
    if (readOnly) return;
    try {
      await api.decideSuggestedEdge(edgeId, { decision: "edit", label });
      await onDataMutated();
    } catch (err) {
      console.error("Failed to edit suggested link:", err);
    }
  };

  const handleIgnoreSuggested = async (edgeId: string) => {
    if (readOnly) return;
    try {
      await api.decideSuggestedEdge(edgeId, { decision: "ignore" });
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
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeDragStop={onNodeDragStop}
        onNodesDelete={onNodesDelete}
        onEdgesDelete={onEdgesDelete}
        onNodeClick={(_e, node) => {
          if (node.type === "researchNode") {
            onSelectNode(node.id);
          }
        }}
        onPaneClick={() => onSelectNode(null)}
        onMoveEnd={(_event, viewport) => {
          if (!readOnly && fittedWorkspaceId === workspaceId) {
            localStorage.setItem(
              `researchgraph.viewport.v2.${workspaceId}`,
              JSON.stringify(viewport)
            );
          }
        }}
        nodesDraggable={!readOnly}
        nodesConnectable={!readOnly}
        elementsSelectable
        fitView
        fitViewOptions={{ padding: 0.15, minZoom: 0.8, maxZoom: 1.4 }}
        colorMode="dark"
        minZoom={0.5}
        maxZoom={2.2}
        deleteKeyCode={readOnly ? null : ["Backspace", "Delete"]}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1}
          color="#1E293B"
        />
        <Controls position="bottom-right" showInteractive={false} />
      </ReactFlow>

      {/* Compact Floating Toolbar (+ dropdown + selection grouping) */}
      {!readOnly && (
        <div className="absolute top-2 right-2 z-20 flex items-center gap-1.5">
          {selectedResearchNodes.length > 0 && (
            <div className="flex items-center gap-1 bg-surface-container-low/95 backdrop-blur border border-outline-variant rounded-md p-1 shadow-md">
              <button
                type="button"
                onClick={handleGroupSelected}
                className="px-2 py-1 rounded-sm text-label-md font-label bg-primary-container text-on-primary-container border border-primary/40 hover:bg-primary/25 transition-colors"
              >
                Group ({selectedResearchNodes.length})
              </button>
              {selectedResearchNodes.some((n) => Boolean(n.parentId)) && (
                <button
                  type="button"
                  onClick={handleUngroupSelected}
                  className="px-2 py-1 rounded-sm text-label-md font-label text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors"
                >
                  Ungroup
                </button>
              )}
            </div>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setMenuOpen((prev) => !prev);
                setPendingType(null);
              }}
              aria-label="Add node or topic group"
              className="w-8 h-8 rounded-md bg-surface-container-low/95 backdrop-blur border border-outline-variant text-on-surface hover:bg-surface-container-high flex items-center justify-center shadow-md font-title text-headline-md"
            >
              +
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-10 w-64 rounded-md bg-surface-container border border-outline-variant p-1.5 shadow-2xl flex flex-col gap-0.5">
                {!pendingType ? (
                  <>
                    {ADD_MENU_ITEMS.map((item) => (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => {
                          setPendingType(item.type);
                          setQuickTitle("");
                          setQuickSourceInput("");
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-sm hover:bg-surface-container-high flex items-center justify-between gap-2 text-body-sm text-on-surface transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-sm ${item.dotClass} shrink-0`}
                          />
                          <span>{item.label}</span>
                        </span>
                        {(item.type === "paper" || item.type === "question") && (
                          <span className="text-[10px] font-mono text-primary">
                            Reader
                          </span>
                        )}
                      </button>
                    ))}
                    <div className="my-1 border-t border-outline-variant" />
                    <button
                      type="button"
                      onClick={handleCreateEmptyGroup}
                      className="w-full text-left px-2.5 py-1.5 rounded-sm hover:bg-surface-container-high text-body-sm text-on-surface-variant hover:text-on-surface transition-colors"
                    >
                      + Topic group
                    </button>
                  </>
                ) : (
                  <form
                    onSubmit={handleQuickCreateNode}
                    className="p-1.5 flex flex-col gap-1.5"
                  >
                    <span className="font-label text-label-md text-on-surface-variant capitalize">
                      New {pendingType} node
                    </span>
                    <input
                      type="text"
                      autoFocus
                      disabled={submittingReader}
                      value={quickTitle}
                      onChange={(e) => setQuickTitle(e.target.value)}
                      placeholder="Title..."
                      className="h-7 px-2 rounded bg-surface-container-low border border-outline-variant text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary disabled:opacity-60"
                    />
                    {(pendingType === "paper" || pendingType === "question") && (
                      <textarea
                        rows={3}
                        disabled={submittingReader}
                        value={quickSourceInput}
                        onChange={(e) => setQuickSourceInput(e.target.value)}
                        placeholder={
                          pendingType === "paper"
                            ? "Paste paper URL or abstract..."
                            : "Paste context or hypothesis..."
                        }
                        className="p-2 rounded bg-surface-container-low border border-outline-variant text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary resize-none disabled:opacity-60"
                      />
                    )}
                    {(pendingType === "paper" || pendingType === "question") && agentsPaused && (
                      <p className="text-[11px] font-body text-on-warning-container bg-warning-container/60 border border-warning/40 rounded px-2 py-1">
                        Agents are paused. Resume agents to run Reader.
                      </p>
                    )}
                    <div className="flex gap-1">
                      <button
                        type="submit"
                        disabled={
                          submittingReader ||
                          ((pendingType === "paper" || pendingType === "question") &&
                            agentsPaused)
                        }
                        className="flex-1 h-7 rounded bg-primary-container text-on-primary-container border border-primary/40 font-label text-label-md disabled:opacity-50"
                      >
                        {submittingReader
                          ? "Reader summarizing..."
                          : pendingType === "paper" || pendingType === "question"
                            ? "Summarize & add"
                            : "Add"}
                      </button>
                      <button
                        type="button"
                        disabled={submittingReader}
                        onClick={() => setPendingType(null)}
                        className="px-2 h-7 rounded bg-surface-container-low text-on-surface-variant border border-outline-variant font-label text-label-md disabled:opacity-60"
                      >
                        Back
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Floating Suggested Link Cards (Bottom Left of Canvas) */}
      {suggestedEdges.length > 0 && !readOnly && (
        <div className="absolute bottom-3 left-3 z-10 flex flex-col gap-2 max-h-[260px] overflow-y-auto pr-1">
          {suggestedEdges.map((edge) => (
            <SuggestedLinkCard
              key={edge.id}
              suggestedEdge={edge}
              onAccept={handleAcceptSuggested}
              onEdit={handleEditSuggested}
              onIgnore={handleIgnoreSuggested}
            />
          ))}
        </div>
      )}
    </div>
  );
}
