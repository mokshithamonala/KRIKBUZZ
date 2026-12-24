"""Community rooms, posts, reactions, and moderation reports endpoints."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser, get_current_user
from app.database.connection import get_db
from app.schemas.common import ApiMessage
from app.schemas.engagement import CreateCommunityPostRequest, ReactionRequest, ReportPostRequest
from app.services import engagement_service

router = APIRouter(prefix="/community", tags=["Community"])


@router.get("/rooms/{room_id}/posts")
def list_posts(
    room_id: str,
    limit: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return engagement_service.list_posts(db, room_id, limit=limit)


@router.post("/posts", status_code=201)
def create_post(
    payload: CreateCommunityPostRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return engagement_service.create_post(db, payload, user)


@router.delete("/posts/{post_id}", response_model=ApiMessage)
def delete_post(
    post_id: uuid.UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    engagement_service.delete_post(db, post_id, user)
    return ApiMessage(message="Post removed")


@router.post("/posts/{post_id}/reactions")
def toggle_reaction(
    post_id: uuid.UUID,
    payload: ReactionRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return engagement_service.toggle_reaction(db, post_id, payload, user)


@router.post("/posts/{post_id}/report", status_code=201)
def report_post(
    post_id: uuid.UUID,
    payload: ReportPostRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return engagement_service.report_post(db, post_id, payload, user)
