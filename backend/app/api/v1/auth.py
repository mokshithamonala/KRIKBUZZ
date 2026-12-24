"""Authentication endpoints backed by Supabase Auth."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, Header
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser, get_current_user
from app.database.connection import get_db
from app.integrations.supabase import supabase_auth
from app.schemas.auth import AuthSessionResponse, AuthUserResponse, LoginRequest, PasswordResetRequest, RegisterRequest
from app.schemas.common import ApiMessage
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/register")
async def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    return await auth_service.register_user(db, payload)


@router.post("/login", response_model=AuthSessionResponse)
async def login(payload: LoginRequest, db: Session = Depends(get_db)):
    return await auth_service.login_user(db, payload)


@router.post("/logout", response_model=ApiMessage)
async def logout(authorization: Optional[str] = Header(default=None)):
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        if token:
            await supabase_auth.sign_out(token)
    return ApiMessage(message="Signed out")


@router.post("/password-reset", response_model=ApiMessage)
async def password_reset(payload: PasswordResetRequest):
    await auth_service.request_password_reset(payload.email)
    return ApiMessage(message="If the email is registered, a password reset link has been sent.")


@router.get("/me", response_model=AuthUserResponse)
def me(user: AuthenticatedUser = Depends(get_current_user), db: Session = Depends(get_db)):
    return auth_service.get_profile_response(db, user.id)
