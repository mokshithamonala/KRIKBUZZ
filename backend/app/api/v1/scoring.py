"""Admin live scoring & event replay reconciliation endpoints."""

from __future__ import annotations

import uuid
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser, require_role
from app.core.security import Role
from app.database.connection import get_db
from app.schemas.match import SubmitDeliveryRequest
from app.services import scoring_service

router = APIRouter(prefix="/scoring", tags=["Live Scoring"])


@router.post("/matches/{match_id}/deliveries", status_code=201)
async def submit_delivery(
    match_id: uuid.UUID,
    payload: SubmitDeliveryRequest,
    actor: AuthenticatedUser = Depends(require_role(Role.ADMIN)),
    db: Session = Depends(get_db),
):
    return await scoring_service.submit_delivery(db, match_id, payload, actor)


@router.post("/matches/{match_id}/reconcile")
def reconcile(
    match_id: uuid.UUID,
    innings_number: Optional[int] = Query(default=None, ge=1, le=4),
    _actor: AuthenticatedUser = Depends(require_role(Role.ADMIN)),
    db: Session = Depends(get_db),
):
    return scoring_service.reconcile_match_score(db, match_id, innings_number=innings_number)
