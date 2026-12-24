"""Quiz Arena endpoints."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser, get_current_user, require_role
from app.core.security import Role
from app.database.connection import get_db
from app.schemas.engagement import CreateQuizRequest, SubmitQuizAttemptRequest
from app.services import engagement_service

router = APIRouter(prefix="/quizzes", tags=["Quizzes"])


@router.get("")
def list_quizzes(db: Session = Depends(get_db)):
    return engagement_service.list_quizzes(db)


@router.get("/{quiz_id}")
def get_quiz(quiz_id: uuid.UUID, db: Session = Depends(get_db)):
    return engagement_service.get_quiz_detail(db, quiz_id)


@router.post("", status_code=201)
def create_quiz(
    payload: CreateQuizRequest,
    actor: AuthenticatedUser = Depends(require_role(Role.ADMIN)),
    db: Session = Depends(get_db),
):
    return engagement_service.create_quiz(db, payload, actor)


@router.post("/{quiz_id}/attempt")
def submit_attempt(
    quiz_id: uuid.UUID,
    payload: SubmitQuizAttemptRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return engagement_service.submit_quiz_attempt(db, quiz_id, payload, user)
