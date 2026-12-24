"""Players directory endpoint."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.services import match_service

router = APIRouter(prefix="/players", tags=["Players"])


@router.get("")
def list_players(
    team_code: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    return match_service.list_players(db, team_code=team_code, search=q)
