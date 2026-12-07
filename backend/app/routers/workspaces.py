import secrets

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Workspace
from app.routers.overview import build_workspace_overview
from app.schemas import (
    ShareLinkRead,
    WorkspaceCreate,
    WorkspaceOverview,
    WorkspaceRead,
    WorkspaceUpdate,
)

router = APIRouter(tags=["workspaces"])


@router.get("/api/workspaces", response_model=list[WorkspaceRead])
def list_workspaces(db: Session = Depends(get_db)) -> list[Workspace]:
    return db.query(Workspace).order_by(Workspace.created_at.asc()).all()


@router.post("/api/workspaces", response_model=WorkspaceRead, status_code=status.HTTP_201_CREATED)
def create_workspace(payload: WorkspaceCreate, db: Session = Depends(get_db)) -> Workspace:
    workspace = Workspace(**payload.model_dump())
    db.add(workspace)
    db.commit()
    db.refresh(workspace)
    return workspace


@router.get("/api/workspaces/{workspace_id}", response_model=WorkspaceRead)
def get_workspace(workspace_id: str, db: Session = Depends(get_db)) -> Workspace:
    workspace = db.get(Workspace, workspace_id)
    if not workspace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    return workspace


@router.patch("/api/workspaces/{workspace_id}", response_model=WorkspaceRead)
def update_workspace(
    workspace_id: str, payload: WorkspaceUpdate, db: Session = Depends(get_db)
) -> Workspace:
    workspace = db.get(Workspace, workspace_id)
    if not workspace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(workspace, field, value)
    db.commit()
    db.refresh(workspace)
    return workspace


@router.delete("/api/workspaces/{workspace_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workspace(workspace_id: str, db: Session = Depends(get_db)) -> Response:
    workspace = db.get(Workspace, workspace_id)
    if not workspace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    db.delete(workspace)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/api/workspaces/{workspace_id}/share", response_model=ShareLinkRead)
def create_or_get_share_link(
    workspace_id: str, db: Session = Depends(get_db)
) -> ShareLinkRead:
    workspace = db.get(Workspace, workspace_id)
    if not workspace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    if not workspace.share_token:
        workspace.share_token = secrets.token_urlsafe(12)
        db.commit()
        db.refresh(workspace)
    return ShareLinkRead(workspace_id=workspace.id, share_token=workspace.share_token)


@router.get("/api/share/{share_token}", response_model=WorkspaceOverview)
def get_shared_workspace(share_token: str, db: Session = Depends(get_db)) -> WorkspaceOverview:
    workspace = db.query(Workspace).filter(Workspace.share_token == share_token).first()
    if not workspace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shared workspace not found")
    return build_workspace_overview(workspace, db)
