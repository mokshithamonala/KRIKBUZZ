"""User profile and preference endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser, get_current_user
from app.core.exceptions import ConflictError, NotFoundError
from app.database.connection import get_db
from app.database.models import Profile, UserPreference
from app.schemas.auth import AuthUserResponse
from app.schemas.common import PreferencesUpdateRequest, ProfileUpdateRequest
from app.services.auth_service import get_profile_response

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/me", response_model=AuthUserResponse)
def read_me(user: AuthenticatedUser = Depends(get_current_user), db: Session = Depends(get_db)):
    return get_profile_response(db, user.id)


@router.patch("/me", response_model=AuthUserResponse)
def update_me(
    payload: ProfileUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = db.get(Profile, user.id)
    if profile is None:
        raise NotFoundError("Profile not found")
    if payload.username is not None and payload.username.lower() != profile.username:
        taken = db.scalar(select(Profile.id).where(Profile.username == payload.username.lower()))
        if taken is not None:
            raise ConflictError("Username is already taken")
        profile.username = payload.username.lower()
    if payload.display_name is not None:
        profile.display_name = payload.display_name.strip()
    if payload.bio is not None:
        profile.bio = payload.bio.strip()
    if payload.favourite_teams is not None:
        profile.favourite_teams = payload.favourite_teams[:12]
    if payload.favourite_players is not None:
        profile.favourite_players = payload.favourite_players[:20]
    db.commit()
    return get_profile_response(db, user.id)


@router.get("/me/preferences")
def get_preferences(user: AuthenticatedUser = Depends(get_current_user), db: Session = Depends(get_db)):
    pref = db.get(UserPreference, user.id)
    if pref is None:
        pref = UserPreference(user_id=user.id)
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return {
        "spoiler_enabled": pref.spoiler_enabled,
        "hide_live_scores": pref.hide_live_scores,
        "hide_wickets": pref.hide_wickets,
        "hide_results": pref.hide_results,
        "hide_boundaries": pref.hide_boundaries,
        "hide_summaries": pref.hide_summaries,
        "spoiler_delay_minutes": pref.spoiler_delay_minutes,
        "commentary_style": pref.commentary_style,
        "commentary_language": pref.commentary_language,
        "explanation_level": pref.explanation_level,
        "connectivity_mode": pref.connectivity_mode,
        "timeline_delay_seconds": pref.timeline_delay_seconds,
        "quiet_mode": pref.quiet_mode,
    }


@router.patch("/me/preferences")
def update_preferences(
    payload: PreferencesUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = db.get(UserPreference, user.id)
    if pref is None:
        pref = UserPreference(user_id=user.id)
        db.add(pref)
    for k, v in payload.model_dump(exclude_none=True).items():
        setattr(pref, k, v)
    db.commit()
    return get_preferences(user=user, db=db)
