"""Matches CRUD, detail, scorecard, and status endpoints."""

from __future__ import annotations

import uuid
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser, require_role
from app.core.security import Role
from app.database.connection import get_db
from app.schemas.match import CreateMatchRequest, UpdateMatchRequest
from app.services import match_service

router = APIRouter(prefix="/matches", tags=["Matches"])


@router.get("")
def list_matches(
    status: Optional[str] = Query(default=None),
    format: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    return match_service.list_matches(db, status=status, fmt=format)


@router.get("/{match_id}")
def get_match(match_id: uuid.UUID, db: Session = Depends(get_db)):
    return match_service.get_match_detail(db, match_id)


@router.get("/{match_id}/scorecard")
def get_scorecard(match_id: uuid.UUID, db: Session = Depends(get_db)):
    return match_service.get_match_scorecard(db, match_id)


@router.post("", status_code=201)
def create_match(
    payload: CreateMatchRequest,
    actor: AuthenticatedUser = Depends(require_role(Role.ADMIN)),
    db: Session = Depends(get_db),
):
    return match_service.create_match(db, payload, actor)


@router.patch("/{match_id}")
async def update_match(
    match_id: uuid.UUID,
    payload: UpdateMatchRequest,
    actor: AuthenticatedUser = Depends(require_role(Role.ADMIN)),
    db: Session = Depends(get_db),
):
    return await match_service.update_match(db, match_id, payload, actor)
