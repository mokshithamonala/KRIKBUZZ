"""User notification inbox and category preferences endpoints."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser, get_current_user
from app.database.connection import get_db
from app.schemas.common import ApiMessage
from app.services import reward_service

router = APIRouter(prefix="/notifications", tags=["Notifications"])


class NotificationPrefRequest(BaseModel):
    enabled: bool


@router.get("")
def list_notifications(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return reward_service.list_notifications(db, user.id)


@router.post("/{notif_id}/read", response_model=ApiMessage)
def mark_read(
    notif_id: uuid.UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reward_service.mark_notification_read(db, notif_id, user.id)
    return ApiMessage(message="Marked as read")


@router.patch("/preferences/{category}")
def update_pref(
    category: str,
    payload: NotificationPrefRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return reward_service.update_notification_pref(db, user.id, category, payload.enabled)
