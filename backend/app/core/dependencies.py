"""Reusable FastAPI authentication & server-side RBAC dependencies."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Callable, Optional

from fastapi import Depends, Header, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import ForbiddenError, UnauthorizedError
from app.core.security import Role, has_required_role, verify_supabase_jwt
from app.database.connection import get_db
from app.database.models import Profile, UserRole


@dataclass
class AuthenticatedUser:
    id: uuid.UUID
    email: str
    username: str
    display_name: str
    roles: list[str]
    status: str


def _extract_bearer(authorization: Optional[str], cookie_token: Optional[str] = None) -> str:
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        if token:
            return token
    if cookie_token and cookie_token.strip():
        return cookie_token.strip()
    raise UnauthorizedError("Missing Bearer access token")


def resolve_user_from_token(db: Session, token: str) -> AuthenticatedUser:
    """Verify Supabase JWT and resolve authoritative roles directly from `user_roles`."""
    settings = get_settings()
    try:
        claims = verify_supabase_jwt(
            token,
            settings.supabase_jwt_secret,
            audience=settings.supabase_jwt_audience,
            supabase_url=settings.supabase_url or None,
        )
        user_id = uuid.UUID(str(claims["sub"]))
    except Exception as exc:
        raise UnauthorizedError("Invalid or expired access token") from exc

    profile = db.get(Profile, user_id)
    if profile is None:
        raw_email = str(claims.get("email") or "").strip().lower()
        if not raw_email:
            raise UnauthorizedError("Authenticated profile does not exist")
        meta = claims.get("user_metadata") if isinstance(claims.get("user_metadata"), dict) else {}
        display_name = str(
            meta.get("display_name") or meta.get("full_name") or raw_email.split("@")[0] or "Cricket Fan"
        ).strip()[:80]
        base_username = str(meta.get("username") or raw_email.split("@")[0] or "fan").lower()[:32]
        clean_username = "".join(ch if ch.isalnum() or ch == "_" else "_" for ch in base_username) or "fan"
        if db.scalar(select(Profile.id).where(Profile.username == clean_username)) is not None:
            clean_username = f"{clean_username[:30]}_{str(user_id)[:4]}"
        parts = [p for p in display_name.split() if p]
        initials = ((parts[0][0] + parts[-1][0]) if len(parts) > 1 else (parts[0][:2] if parts else "KB")).upper()
        profile = Profile(
            id=user_id,
            email=raw_email,
            username=clean_username,
            display_name=display_name,
            avatar_initials=initials,
            verified_email=bool(claims.get("email_verified") or meta.get("email_verified")),
        )
        db.add(profile)
        db.add(UserRole(user_id=user_id, role=Role.USER.value))
        from app.database.models import UserPreference

        db.add(UserPreference(user_id=user_id))
        db.commit()
        db.refresh(profile)

    if profile.status == "suspended":
        raise ForbiddenError("Your account has been suspended")

    role_rows = db.scalars(select(UserRole.role).where(UserRole.user_id == user_id)).all()
    roles = list(role_rows) if role_rows else [Role.USER.value]
    return AuthenticatedUser(
        id=profile.id,
        email=profile.email,
        username=profile.username,
        display_name=profile.display_name,
        roles=roles,
        status=profile.status,
    )


def get_current_user(
    request: Request,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> AuthenticatedUser:
    """FastAPI dependency injecting non-optional Request and verifying Bearer or session cookie."""
    cookie_token = request.cookies.get("krikbuzz_sb_session")
    token = _extract_bearer(authorization, cookie_token=cookie_token)
    return resolve_user_from_token(db, token)


def get_optional_user(
    request: Request,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> Optional[AuthenticatedUser]:
    cookie_token = request.cookies.get("krikbuzz_sb_session")
    if not authorization and not cookie_token:
        return None
    try:
        token = _extract_bearer(authorization, cookie_token=cookie_token)
        return resolve_user_from_token(db, token)
    except (UnauthorizedError, ForbiddenError):
        return None


def require_role(required: Role) -> Callable[..., AuthenticatedUser]:
    """Dependency factory enforcing minimum RBAC role strictly on the backend."""

    def _checker(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
        if not has_required_role(user.roles, required):
            raise ForbiddenError(f"Requires {required.value} permissions")
        return user

    return _checker
