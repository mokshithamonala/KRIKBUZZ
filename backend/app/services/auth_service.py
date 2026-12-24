"""Authentication & profile sync service backed by Supabase Auth + PostgreSQL."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import ConflictError, UnauthorizedError
from app.core.security import Role
from app.database.models import Profile, UserPreference, UserRole
from app.integrations.supabase import supabase_auth
from app.schemas.auth import AuthSessionResponse, AuthUserResponse, LoginRequest, RegisterRequest


def _to_user_response(db: Session, profile: Profile) -> AuthUserResponse:
    roles = list(db.scalars(select(UserRole.role).where(UserRole.user_id == profile.id)).all())
    if not roles:
        roles = [Role.USER.value]
    return AuthUserResponse(
        id=str(profile.id),
        email=profile.email,
        username=profile.username,
        display_name=profile.display_name,
        bio=profile.bio,
        avatar_initials=profile.avatar_initials,
        status=profile.status,
        roles=roles,
        points_balance=profile.points_balance,
        level=profile.level,
        favourite_teams=list(profile.favourite_teams or []),
        favourite_players=list(profile.favourite_players or []),
        verified_email=profile.verified_email,
    )


def _initials(name: str) -> str:
    parts = [p for p in name.strip().split() if p]
    if not parts:
        return "KB"
    if len(parts) == 1:
        return parts[0][:2].upper()
    return (parts[0][0] + parts[-1][0]).upper()


async def register_user(db: Session, payload: RegisterRequest) -> dict[str, Any]:
    existing_email = db.scalar(select(Profile.id).where(Profile.email == payload.email.lower()))
    if existing_email is not None:
        raise ConflictError("An account with this email already exists")
    existing_username = db.scalar(select(Profile.id).where(Profile.username == payload.username.lower()))
    if existing_username is not None:
        raise ConflictError("Username is already taken")

    auth_res = await supabase_auth.sign_up(
        payload.email.lower(),
        payload.password,
        metadata={"username": payload.username.lower(), "display_name": payload.display_name.strip()},
    )
    user_obj = auth_res.get("user") or auth_res
    raw_id = user_obj.get("id")
    if not raw_id:
        raise UnauthorizedError("Supabase did not return a user ID")
    user_id = uuid.UUID(str(raw_id))

    profile = db.get(Profile, user_id)
    if profile is None:
        profile = Profile(
            id=user_id,
            email=payload.email.lower(),
            username=payload.username.lower(),
            display_name=payload.display_name.strip(),
            avatar_initials=_initials(payload.display_name),
            verified_email=bool(user_obj.get("email_confirmed_at")),
        )
        db.add(profile)
        db.add(UserRole(user_id=user_id, role=Role.USER.value))
        db.add(UserPreference(user_id=user_id))
        db.commit()
        db.refresh(profile)

    access_token = auth_res.get("access_token")
    if access_token:
        return AuthSessionResponse(
            access_token=access_token,
            refresh_token=auth_res.get("refresh_token"),
            expires_in=auth_res.get("expires_in"),
            user=_to_user_response(db, profile),
        ).model_dump()

    return {
        "ok": True,
        "verification_required": True,
        "message": "Account created. Please check your email to verify before signing in.",
        "user": _to_user_response(db, profile).model_dump(),
    }


async def login_user(db: Session, payload: LoginRequest) -> AuthSessionResponse:
    auth_res = await supabase_auth.sign_in(payload.email.lower(), payload.password)
    access_token = auth_res.get("access_token")
    user_obj = auth_res.get("user") or {}
    if not access_token or not user_obj.get("id"):
        raise UnauthorizedError("Invalid authentication response")

    user_id = uuid.UUID(str(user_obj["id"]))
    profile = db.get(Profile, user_id)
    if profile is None:
        meta = user_obj.get("user_metadata") or {}
        display_name = str(meta.get("display_name") or payload.email.split("@")[0])
        username = str(meta.get("username") or payload.email.split("@")[0]).lower()[:40]
        profile = Profile(
            id=user_id,
            email=payload.email.lower(),
            username=f"{username}_{str(user_id)[:4]}" if db.scalar(select(Profile.id).where(Profile.username == username)) else username,
            display_name=display_name,
            avatar_initials=_initials(display_name),
            verified_email=bool(user_obj.get("email_confirmed_at")),
        )
        db.add(profile)
        db.add(UserRole(user_id=user_id, role=Role.USER.value))
        db.add(UserPreference(user_id=user_id))
        db.commit()
        db.refresh(profile)

    return AuthSessionResponse(
        access_token=access_token,
        refresh_token=auth_res.get("refresh_token"),
        expires_in=auth_res.get("expires_in"),
        user=_to_user_response(db, profile),
    )


async def request_password_reset(email: str) -> None:
    settings = get_settings()
    redirect_to = f"{settings.parsed_cors_origins[0].rstrip('/')}/auth" if settings.parsed_cors_origins else "http://localhost:3000/auth"
    await supabase_auth.send_password_reset(email.lower(), redirect_to=redirect_to)


def get_profile_response(db: Session, user_id: uuid.UUID) -> AuthUserResponse:
    profile = db.get(Profile, user_id)
    if profile is None:
        raise UnauthorizedError("Profile not found")
    return _to_user_response(db, profile)
