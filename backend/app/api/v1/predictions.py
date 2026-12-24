"""Fan over prediction endpoints."""

from __future__ import annotations

import uuid
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser, get_current_user
from app.database.connection import get_db
from app.schemas.engagement import SubmitPredictionRequest
from app.services import prediction_service

router = APIRouter(prefix="/predictions", tags=["Predictions"])


@router.get("/me")
def list_my_predictions(
    match_id: Optional[uuid.UUID] = Query(default=None),
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return prediction_service.list_user_predictions(db, user.id, match_id=match_id)


@router.post("", status_code=201)
def submit_prediction(
    payload: SubmitPredictionRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return prediction_service.submit_prediction(db, payload, user)
