"""Predictions service with duplicate locking and exact settlement integration."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser
from app.core.exceptions import ConflictError, NotFoundError
from app.database.models import Innings, Match, Prediction
from app.schemas.engagement import SubmitPredictionRequest


def list_user_predictions(db: Session, user_id: uuid.UUID, match_id: uuid.UUID | None = None) -> list[dict[str, Any]]:
    stmt = select(Prediction).where(Prediction.user_id == user_id).order_by(Prediction.submitted_at.desc())
    if match_id is not None:
        stmt = stmt.where(Prediction.match_id == match_id)
    rows = db.scalars(stmt.limit(100)).all()
    return [
        {
            "id": str(p.id),
            "match_id": str(p.match_id),
            "over_number": p.over_number,
            "predicted_bucket": p.predicted_bucket,
            "locked": p.locked,
            "status": p.status,
            "actual_runs": p.actual_runs,
            "actual_bucket": p.actual_bucket,
            "points_awarded": p.points_awarded,
            "submitted_at": p.submitted_at.isoformat() if p.submitted_at else None,
            "settled_at": p.settled_at.isoformat() if p.settled_at else None,
        }
        for p in rows
    ]


def submit_prediction(
    db: Session,
    payload: SubmitPredictionRequest,
    user: AuthenticatedUser,
) -> dict[str, Any]:
    match_id = uuid.UUID(payload.match_id)
    match = db.get(Match, match_id)
    if match is None:
        raise NotFoundError("Match not found")

    if payload.over_number > match.max_overs:
        raise ConflictError(f"Over {payload.over_number} exceeds max overs ({match.max_overs})")

    latest_inn = db.scalar(
        select(Innings).where(Innings.match_id == match_id).order_by(Innings.innings_number.desc()).limit(1)
    )
    if latest_inn is not None and (latest_inn.legal_balls // 6) >= payload.over_number:
        raise ConflictError(f"Over {payload.over_number} is already closed for predictions")

    existing = db.scalar(
        select(Prediction.id).where(
            Prediction.user_id == user.id,
            Prediction.match_id == match_id,
            Prediction.over_number == payload.over_number,
        )
    )
    if existing is not None:
        raise ConflictError("You already submitted a locked prediction for this over")

    pred = Prediction(
        user_id=user.id,
        match_id=match_id,
        over_number=payload.over_number,
        predicted_bucket=payload.bucket,
        locked=True,
        status="LOCKED",
    )
    db.add(pred)
    db.commit()
    db.refresh(pred)
    return {
        "id": str(pred.id),
        "match_id": str(pred.match_id),
        "over_number": pred.over_number,
        "predicted_bucket": pred.predicted_bucket,
        "locked": pred.locked,
        "status": pred.status,
    }
