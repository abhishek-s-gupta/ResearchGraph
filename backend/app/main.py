from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import SessionLocal, init_db
from app.routers import (
    agents,
    approvals,
    edges,
    experiments,
    groups,
    nodes,
    notes,
    overview,
    search,
    workspaces,
    ws,
)
from app.seed import seed_demo_data


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    with SessionLocal() as db:
        seed_demo_data(db)
    yield


app = FastAPI(
    title="ResearchGraph API",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(workspaces.router)
app.include_router(overview.router)
app.include_router(groups.router)
app.include_router(nodes.router)
app.include_router(edges.router)
app.include_router(notes.router)
app.include_router(search.router)
app.include_router(agents.router)
app.include_router(approvals.router)
app.include_router(experiments.router)
app.include_router(ws.router)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
