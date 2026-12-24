"""Match commentary endpoints."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser, require_role
from app.core.security import Role
from app.database.connection import get_db
from app.schemas.match import ManualCommentaryRequest
from app.services import match_service

router = APIRouter(prefix="/commentary", tags=["Commentary"])


@router.get("/matches/{match_id}")
def list_commentary(
    match_id: uuid.UUID,
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return match_service.list_commentary(db, match_id, limit=limit)


@router.post("/matches/{match_id}", status_code=201)
async def add_commentary(
    match_id: uuid.UUID,
    payload: ManualCommentaryRequest,
    actor: AuthenticatedUser = Depends(require_role(Role.ADMIN)),
    db: Session = Depends(get_db),
):
    return await match_service.add_manual_commentary(db, match_id, payload, actor)
