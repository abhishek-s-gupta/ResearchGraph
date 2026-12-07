from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Edge, Node, Workspace
from app.schemas import EdgeCreate, EdgeRead, EdgeUpdate

router = APIRouter(prefix="/api/edges", tags=["edges"])


@router.get("", response_model=list[EdgeRead])
def list_edges(
    workspace_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[Edge]:
    query = db.query(Edge)
    if workspace_id is not None:
        query = query.filter(Edge.workspace_id == workspace_id)
    return query.order_by(Edge.step_index.asc(), Edge.created_at.asc()).all()


@router.post("", response_model=EdgeRead, status_code=status.HTTP_201_CREATED)
def create_edge(payload: EdgeCreate, db: Session = Depends(get_db)) -> Edge:
    if not db.get(Workspace, payload.workspace_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    source_node = db.get(Node, payload.source_id)
    target_node = db.get(Node, payload.target_id)
    if not source_node or not target_node:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Source or target node not found"
        )
    edge = Edge(**payload.model_dump())
    db.add(edge)
    db.commit()
    db.refresh(edge)
    return edge


@router.get("/{edge_id}", response_model=EdgeRead)
def get_edge(edge_id: str, db: Session = Depends(get_db)) -> Edge:
    edge = db.get(Edge, edge_id)
    if not edge:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Edge not found")
    return edge


@router.patch("/{edge_id}", response_model=EdgeRead)
def update_edge(edge_id: str, payload: EdgeUpdate, db: Session = Depends(get_db)) -> Edge:
    edge = db.get(Edge, edge_id)
    if not edge:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Edge not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(edge, field, value)
    db.commit()
    db.refresh(edge)
    return edge


@router.delete("/{edge_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_edge(edge_id: str, db: Session = Depends(get_db)) -> Response:
    edge = db.get(Edge, edge_id)
    if not edge:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Edge not found")
    db.delete(edge)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
