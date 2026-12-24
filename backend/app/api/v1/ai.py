"""Grounded Ask-the-Match AI endpoint."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser, get_optional_user
from app.database.connection import get_db
from app.schemas.match import AIAskRequest, AIAskResponse
from app.services import ai_service

router = APIRouter(prefix="/ai", tags=["Ask AI"])


@router.post("/ask", response_model=AIAskResponse)
async def ask_ai(
    payload: AIAskRequest,
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    return await ai_service.ask_match_ai(db, payload, user)
