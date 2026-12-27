"""Authentication & profile sync service backed by Supabase Auth + PostgreSQL."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import ConflictError, ForbiddenError, UnauthorizedError
from app.core.security import Role, verify_supabase_jwt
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
        created_at=profile.created_at.isoformat() if profile.created_at else None,
    )


def _initials(name: str) -> str:
    parts = [p for p in name.strip().split() if p]
    if not parts:
        return "KB"
    if len(parts) == 1:
        return parts[0][:2].upper()
    return (parts[0][0] + parts[-1][0]).upper()


def _resolve_auth_redirect() -> str:
    settings = get_settings()
    base = settings.frontend_url.strip().rstrip("/") or (
        settings.parsed_cors_origins[0].rstrip("/") if settings.parsed_cors_origins else "http://localhost:3000"
    )
    return f"{base}/auth"


def _sync_profile_from_supabase_user(
    db: Session,
    user_id: uuid.UUID,
    email: str,
    user_obj: dict[str, Any],
) -> Profile:
    profile = db.get(Profile, user_id)
    verified = bool(user_obj.get("email_confirmed_at") or user_obj.get("confirmed_at") or user_obj.get("email_verified"))
    if profile is None:
        meta = user_obj.get("user_metadata") or {}
        display_name = str(
            meta.get("display_name") or meta.get("full_name") or email.split("@")[0] or "Cricket Fan"
        ).strip()[:80]
        raw_username = str(meta.get("username") or email.split("@")[0] or "fan").lower()[:34]
        username = "".join(ch if ch.isalnum() or ch == "_" else "_" for ch in raw_username) or "fan"
        if db.scalar(select(Profile.id).where(Profile.username == username)) is not None:
            username = f"{username[:30]}_{str(user_id)[:4]}"
        profile = Profile(
            id=user_id,
            email=email.lower(),
            username=username,
            display_name=display_name,
            avatar_initials=_initials(display_name),
            verified_email=verified,
        )
        db.add(profile)
        db.add(UserRole(user_id=user_id, role=Role.USER.value))
        db.add(UserPreference(user_id=user_id))
        db.commit()
        db.refresh(profile)
    else:
        changed = False
        if verified and not profile.verified_email:
            profile.verified_email = True
            changed = True
        if email and profile.email != email.lower():
            profile.email = email.lower()
            changed = True
        if changed:
            db.commit()
            db.refresh(profile)

    if profile.status == "suspended":
        raise ForbiddenError("Your account has been suspended")
    return profile


async def register_user(db: Session, payload: RegisterRequest) -> dict[str, Any]:
    clean_email = payload.email.lower().strip()
    clean_username = payload.username.lower().strip()
    existing_email = db.scalar(select(Profile.id).where(Profile.email == clean_email))
    if existing_email is not None:
        raise ConflictError("An account with this email already exists")
    existing_username = db.scalar(select(Profile.id).where(Profile.username == clean_username))
    if existing_username is not None:
        raise ConflictError("Username is already taken")

    auth_res = await supabase_auth.sign_up(
        clean_email,
        payload.password,
        metadata={"username": clean_username, "display_name": payload.display_name.strip()},
        redirect_to=_resolve_auth_redirect(),
    )
    user_obj = auth_res.get("user") or auth_res
    raw_id = user_obj.get("id")
    if not raw_id:
        raise UnauthorizedError("Supabase did not return a user ID")
    user_id = uuid.UUID(str(raw_id))

    try:
        profile = db.get(Profile, user_id)
        if profile is None:
            profile = Profile(
                id=user_id,
                email=clean_email,
                username=clean_username,
                display_name=payload.display_name.strip(),
                avatar_initials=_initials(payload.display_name),
                verified_email=bool(user_obj.get("email_confirmed_at")),
            )
            db.add(profile)
            db.add(UserRole(user_id=user_id, role=Role.USER.value))
            db.add(UserPreference(user_id=user_id))
            db.commit()
            db.refresh(profile)
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("An account with this email or username already exists") from exc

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
    clean_email = payload.email.lower().strip()
    auth_res = await supabase_auth.sign_in(clean_email, payload.password)
    access_token = auth_res.get("access_token")
    user_obj = auth_res.get("user") or {}
    if not access_token or not user_obj.get("id"):
        raise UnauthorizedError("Invalid authentication response")

    user_id = uuid.UUID(str(user_obj["id"]))
    profile = _sync_profile_from_supabase_user(db, user_id, clean_email, user_obj)

    return AuthSessionResponse(
        access_token=access_token,
        refresh_token=auth_res.get("refresh_token"),
        expires_in=auth_res.get("expires_in"),
        user=_to_user_response(db, profile),
    )


async def refresh_user_session(db: Session, refresh_token: str) -> AuthSessionResponse:
    auth_res = await supabase_auth.refresh_session(refresh_token)
    access_token = auth_res.get("access_token")
    user_obj = auth_res.get("user") or {}
    if not access_token:
        raise UnauthorizedError("Session refresh failed")

    if not user_obj.get("id"):
        user_obj = await supabase_auth.get_user(access_token)

    raw_id = user_obj.get("id")
    if not raw_id:
        raise UnauthorizedError("Unable to identify authenticated user")

    user_id = uuid.UUID(str(raw_id))
    email = str(user_obj.get("email") or "").lower().strip()
    profile = _sync_profile_from_supabase_user(db, user_id, email, user_obj)
    return AuthSessionResponse(
        access_token=access_token,
        refresh_token=auth_res.get("refresh_token") or refresh_token,
        expires_in=auth_res.get("expires_in"),
        user=_to_user_response(db, profile),
    )


def verify_callback_session(
    db: Session,
    access_token: str,
    refresh_token: str | None = None,
) -> AuthSessionResponse:
    settings = get_settings()
    try:
        claims = verify_supabase_jwt(
            access_token,
            settings.supabase_jwt_secret,
            audience=settings.supabase_jwt_audience,
            supabase_url=settings.supabase_url or None,
        )
        user_id = uuid.UUID(str(claims["sub"]))
    except Exception as exc:
        raise UnauthorizedError("Invalid or expired verification token") from exc

    email = str(claims.get("email") or "").lower().strip()
    profile = _sync_profile_from_supabase_user(
        db,
        user_id,
        email,
        {
            "email": email,
            "email_confirmed_at": True,
            "user_metadata": claims.get("user_metadata") if isinstance(claims.get("user_metadata"), dict) else {},
        },
    )
    return AuthSessionResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=_to_user_response(db, profile),
    )


async def request_password_reset(email: str) -> None:
    await supabase_auth.send_password_reset(email.lower().strip(), redirect_to=_resolve_auth_redirect())


def get_profile_response(db: Session, user_id: uuid.UUID) -> AuthUserResponse:
    profile = db.get(Profile, user_id)
    if profile is None:
        raise UnauthorizedError("Profile not found")
    return _to_user_response(db, profile)
