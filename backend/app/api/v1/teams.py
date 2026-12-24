"""Teams directory endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.services import match_service

router = APIRouter(prefix="/teams", tags=["Teams"])


@router.get("")
def list_teams(db: Session = Depends(get_db)):
    return match_service.list_teams(db)
