"""Live fan polls endpoints."""

from __future__ import annotations

import uuid
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser, get_current_user, get_optional_user, require_role
from app.core.security import Role
from app.database.connection import get_db
from app.schemas.engagement import CreatePollRequest, VotePollRequest
from app.services import engagement_service

router = APIRouter(prefix="/polls", tags=["Polls"])


@router.get("")
def list_polls(
    match_id: Optional[uuid.UUID] = Query(default=None),
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    return engagement_service.list_polls(db, match_id=match_id, user_id=user.id if user else None)


@router.post("", status_code=201)
def create_poll(
    payload: CreatePollRequest,
    actor: AuthenticatedUser = Depends(require_role(Role.ADMIN)),
    db: Session = Depends(get_db),
):
    return engagement_service.create_poll(db, payload, actor)


@router.post("/{poll_id}/vote")
async def vote_poll(
    poll_id: uuid.UUID,
    payload: VotePollRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await engagement_service.vote_poll(db, poll_id, uuid.UUID(payload.option_id), user)
