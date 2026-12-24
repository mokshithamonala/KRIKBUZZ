"""Multi-camera feed directory and admin configuration endpoints."""

from __future__ import annotations

import uuid
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser, require_role
from app.core.security import Role
from app.database.connection import get_db
from app.schemas.engagement import CameraFeedRequest
from app.services import admin_service

router = APIRouter(prefix="/multicam", tags=["Multi-Camera"])


@router.get("/feeds")
def list_feeds(
    match_id: Optional[uuid.UUID] = Query(default=None),
    db: Session = Depends(get_db),
):
    return admin_service.list_camera_feeds(db, match_id=match_id)


@router.post("/feeds", status_code=201)
def create_feed(
    payload: CameraFeedRequest,
    actor: AuthenticatedUser = Depends(require_role(Role.ADMIN)),
    db: Session = Depends(get_db),
):
    return admin_service.create_camera_feed(db, payload, actor)
