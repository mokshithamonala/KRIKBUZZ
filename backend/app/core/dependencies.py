"""Reusable FastAPI authentication & server-side RBAC dependencies."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Callable, Optional

from fastapi import Depends, Header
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


def _extract_bearer(authorization: Optional[str]) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise UnauthorizedError("Missing Bearer access token")
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise UnauthorizedError("Empty Bearer access token")
    return token


def get_current_user(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> AuthenticatedUser:
    """Verify Supabase JWT and resolve authoritative roles directly from `user_roles`."""
    settings = get_settings()
    token = _extract_bearer(authorization)
    try:
        claims = verify_supabase_jwt(
            token,
            settings.supabase_jwt_secret,
            audience=settings.supabase_jwt_audience,
            supabase_url=settings.supabase_url or None,
        )
        user_id = uuid.UUID(str(claims["sub"]))
    except Exception as exc:
        raise UnauthorizedError(f"Invalid or expired access token") from exc

    profile = db.get(Profile, user_id)
    if profile is None:
        raise UnauthorizedError("Authenticated profile does not exist")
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


def get_optional_user(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> Optional[AuthenticatedUser]:
    if not authorization:
        return None
    try:
        return get_current_user(authorization=authorization, db=db)
    except (UnauthorizedError, ForbiddenError):
        return None


def require_role(required: Role) -> Callable[..., AuthenticatedUser]:
    """Dependency factory enforcing minimum RBAC role strictly on the backend."""

    def _checker(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
        if not has_required_role(user.roles, required):
            raise ForbiddenError(f"Requires {required.value} permissions")
        return user

    return _checker
