from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter(tags=["websocket"])


class ConnectionManager:
    """In-memory WebSocket connection registry stub scoped by workspace."""

    def __init__(self) -> None:
        self.active_connections: dict[str, set[WebSocket]] = {}

    async def connect(self, workspace_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections.setdefault(workspace_id, set()).add(websocket)

    def disconnect(self, workspace_id: str, websocket: WebSocket) -> None:
        connections = self.active_connections.get(workspace_id)
        if not connections:
            return
        connections.discard(websocket)
        if not connections:
            self.active_connections.pop(workspace_id, None)

    async def broadcast(self, workspace_id: str, message: dict) -> None:
        for connection in list(self.active_connections.get(workspace_id, set())):
            try:
                await connection.send_json(message)
            except Exception:
                self.disconnect(workspace_id, connection)


manager = ConnectionManager()


async def _handle_ws_session(websocket: WebSocket, workspace_id: str) -> None:
    await manager.connect(workspace_id, websocket)
    await websocket.send_json(
        {
            "type": "connected",
            "workspace_id": workspace_id,
            "message": "ResearchGraph WebSocket stub connected",
        }
    )
    try:
        while True:
            payload = await websocket.receive_text()
            await websocket.send_json(
                {
                    "type": "ack",
                    "workspace_id": workspace_id,
                    "echo": payload,
                }
            )
    except WebSocketDisconnect:
        manager.disconnect(workspace_id, websocket)


@router.websocket("/ws")
async def websocket_default(websocket: WebSocket) -> None:
    await _handle_ws_session(websocket, workspace_id="default")


@router.websocket("/ws/{workspace_id}")
async def websocket_workspace(websocket: WebSocket, workspace_id: str) -> None:
    await _handle_ws_session(websocket, workspace_id=workspace_id)
