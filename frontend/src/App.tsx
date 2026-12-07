import { useCallback, useEffect, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  addEdge,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
} from "@xyflow/react";

const INITIAL_NODES: Node[] = [
  {
    id: "starter-question",
    position: { x: 180, y: 140 },
    data: { label: "ResearchGraph Canvas Ready" },
    style: {
      background: "#182235",
      color: "#F1F5F9",
      border: "1px solid rgba(59, 130, 246, 0.55)",
      borderRadius: "12px",
      padding: "10px 14px",
      fontSize: "13px",
      fontWeight: 600,
    },
  },
  {
    id: "starter-paper",
    position: { x: 480, y: 140 },
    data: { label: "React Flow + FastAPI + SQLite" },
    style: {
      background: "#182235",
      color: "#F1F5F9",
      border: "1px solid rgba(245, 158, 11, 0.55)",
      borderRadius: "12px",
      padding: "10px 14px",
      fontSize: "13px",
      fontWeight: 600,
    },
  },
];

const INITIAL_EDGES: Edge[] = [
  {
    id: "starter-edge",
    source: "starter-question",
    target: "starter-paper",
    style: { stroke: "#475569", strokeWidth: 1.5 },
  },
];

export default function App() {
  const [nodes, , onNodesChange] = useNodesState(INITIAL_NODES);
  const [edges, setEdges, onEdgesChange] = useEdgesState(INITIAL_EDGES);
  const [apiStatus, setApiStatus] = useState<"checking" | "online" | "offline">("checking");
  const [wsStatus, setWsStatus] = useState<"connecting" | "connected" | "disconnected">(
    "connecting"
  );

  const onConnect = useCallback(
    (connection: Connection) => setEdges((eds) => addEdge(connection, eds)),
    [setEdges]
  );

  useEffect(() => {
    let cancelled = false;
    fetch("/health")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("API unavailable"))))
      .then(() => {
        if (!cancelled) setApiStatus("online");
      })
      .catch(() => {
        if (!cancelled) setApiStatus("offline");
      });

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(`${protocol}//${window.location.host}/ws/default`);
    socket.onopen = () => {
      if (!cancelled) setWsStatus("connected");
    };
    socket.onclose = () => {
      if (!cancelled) setWsStatus("disconnected");
    };
    socket.onerror = () => {
      if (!cancelled) setWsStatus("disconnected");
    };

    return () => {
      cancelled = true;
      socket.close();
    };
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col bg-background text-on-background">
      <header className="h-14 border-b border-outline-variant bg-surface px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded-full border-2 border-warning flex items-center justify-center bg-surface-container">
            <span className="w-2 h-2 rounded-full bg-warning" aria-hidden="true" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-on-surface">
            ResearchGraph
          </span>
          <span className="text-outline-variant">/</span>
          <span className="text-xs text-on-surface-variant">Scaffold Ready</span>
        </div>

        <div className="flex items-center gap-2 text-xs font-medium">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${
              apiStatus === "online"
                ? "bg-success-container text-on-success-container border-success/40"
                : apiStatus === "offline"
                  ? "bg-error-container text-on-error-container border-error/40"
                  : "bg-surface-container text-on-surface-variant border-outline-variant"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                apiStatus === "online"
                  ? "bg-success"
                  : apiStatus === "offline"
                    ? "bg-error"
                    : "bg-on-surface-variant"
              }`}
            />
            API: {apiStatus}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${
              wsStatus === "connected"
                ? "bg-primary-container text-on-primary-container border-primary/40"
                : "bg-surface-container text-on-surface-variant border-outline-variant"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                wsStatus === "connected" ? "bg-primary" : "bg-on-surface-variant"
              }`}
            />
            WS: {wsStatus}
          </span>
        </div>
      </header>

      <main className="flex-1 min-h-0">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          fitView
          colorMode="dark"
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#232F46" />
          <Controls />
          <MiniMap
            bgColor="#0F1623"
            maskColor="rgba(11, 16, 27, 0.7)"
            nodeColor="#3B82F6"
            style={{ border: "1px solid #232F46", borderRadius: "8px" }}
          />
        </ReactFlow>
      </main>
    </div>
  );
}
