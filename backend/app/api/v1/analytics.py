"""Analytics summary endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser, require_role
from app.core.security import Role
from app.database.connection import get_db
from app.services import admin_service

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/overview")
def overview(
    _actor: AuthenticatedUser = Depends(require_role(Role.ADMIN)),
    db: Session = Depends(get_db),
):
    return admin_service.get_analytics_overview(db)
