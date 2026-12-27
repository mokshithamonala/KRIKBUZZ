"""Authentication endpoints backed by Supabase Auth."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, Header, Request, Response
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.dependencies import (
    AuthenticatedUser,
    get_current_user,
    resolve_user_from_token,
)
from app.core.exceptions import ForbiddenError, UnauthorizedError
from app.database.connection import get_db
from app.integrations.supabase import supabase_auth
from app.schemas.auth import (
    AuthSessionResponse,
    AuthUserResponse,
    LoginRequest,
    PasswordResetRequest,
    RefreshTokenRequest,
    RegisterRequest,
    SessionCallbackRequest,
    UpdatePasswordRequest,
)
from app.schemas.common import ApiMessage
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Auth"])

SESSION_COOKIE_NAME = "krikbuzz_sb_session"
REFRESH_COOKIE_NAME = "krikbuzz_sb_refresh"


def _is_https_request(request: Optional[Request]) -> bool:
    if request is None:
        return True
    proto = (request.headers.get("x-forwarded-proto") or "").split(",")[0].strip().lower()
    if proto:
        return proto == "https"
    return request.url.scheme == "https"


def _cookie_attrs(max_age: int, request: Optional[Request] = None) -> str:
    if _is_https_request(request):
        return f"Path=/; Max-Age={max_age}; HttpOnly; Secure; SameSite=None; Partitioned"
    return f"Path=/; Max-Age={max_age}; HttpOnly; SameSite=Lax"


def _set_session_cookies(
    response: Response,
    access_token: str,
    refresh_token: Optional[str] = None,
    max_age: int = 3600,
    request: Optional[Request] = None,
) -> None:
    response.headers.append("Set-Cookie", f"{SESSION_COOKIE_NAME}={access_token}; {_cookie_attrs(max_age, request)}")
    if refresh_token:
        response.headers.append(
            "Set-Cookie",
            f"{REFRESH_COOKIE_NAME}={refresh_token}; {_cookie_attrs(60 * 60 * 24 * 30, request)}",
        )


def _clear_session_cookies(response: Response, request: Optional[Request] = None) -> None:
    response.headers.append("Set-Cookie", f"{SESSION_COOKIE_NAME}=; {_cookie_attrs(0, request)}")
    response.headers.append("Set-Cookie", f"{REFRESH_COOKIE_NAME}=; {_cookie_attrs(0, request)}")


def _require_csrf_for_cookie_mutation(request: Request, has_bearer: bool) -> None:
    if has_bearer:
        return
    if request.headers.get("x-requested-with"):
        return
    origin = (request.headers.get("origin") or "").rstrip("/")
    settings = get_settings()
    allowed = set(settings.parsed_cors_origins)
    if origin and origin in allowed:
        return
    host = request.headers.get("x-forwarded-host") or request.headers.get("host") or ""
    if origin and host and origin.endswith(f"://{host}"):
        return
    raise ForbiddenError("Cross-site cookie mutation requires a valid Origin or X-Requested-With header.")


@router.post("/register")
async def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    result = await auth_service.register_user(db, payload)
    access_token = result.get("access_token") if isinstance(result, dict) else None
    if isinstance(access_token, str) and access_token:
        refresh_tok = result.get("refresh_token") if isinstance(result.get("refresh_token"), str) else None
        expires_in = int(result.get("expires_in") or 3600)
        _set_session_cookies(response, access_token, refresh_tok, expires_in, request)
    return result


@router.post("/login", response_model=AuthSessionResponse)
async def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    session = await auth_service.login_user(db, payload)
    _set_session_cookies(
        response,
        session.access_token,
        session.refresh_token,
        int(session.expires_in or 3600),
        request,
    )
    return session


@router.post("/refresh", response_model=AuthSessionResponse)
async def refresh_session(
    request: Request,
    response: Response,
    payload: Optional[RefreshTokenRequest] = None,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    has_bearer = bool(authorization and authorization.lower().startswith("bearer "))
    token_from_body = payload.refresh_token if payload and payload.refresh_token else None
    token_from_cookie = request.cookies.get(REFRESH_COOKIE_NAME)
    if not token_from_body and token_from_cookie:
        _require_csrf_for_cookie_mutation(request, has_bearer)
    refresh_tok = token_from_body or token_from_cookie
    if not refresh_tok:
        raise UnauthorizedError("No refresh token available")
    session = await auth_service.refresh_user_session(db, refresh_tok)
    _set_session_cookies(
        response,
        session.access_token,
        session.refresh_token,
        int(session.expires_in or 3600),
        request,
    )
    return session


@router.post("/callback", response_model=AuthSessionResponse)
def session_callback(
    payload: SessionCallbackRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    session = auth_service.verify_callback_session(db, payload.access_token, payload.refresh_token)
    _set_session_cookies(response, session.access_token, session.refresh_token, 3600, request)
    return session


@router.get("/session", response_model=AuthSessionResponse)
async def get_session(
    request: Request,
    response: Response,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    bearer_tok: Optional[str] = None
    if authorization and authorization.lower().startswith("bearer "):
        bearer_tok = authorization.split(" ", 1)[1].strip() or None
    cookie_tok = request.cookies.get(SESSION_COOKIE_NAME)
    token = bearer_tok or cookie_tok
    if token:
        try:
            user = resolve_user_from_token(db, token)
            return AuthSessionResponse(
                access_token=token,
                token_type="bearer",
                user=auth_service.get_profile_response(db, user.id),
            )
        except UnauthorizedError:
            pass

    refresh_tok = request.cookies.get(REFRESH_COOKIE_NAME)
    if refresh_tok:
        session = await auth_service.refresh_user_session(db, refresh_tok)
        _set_session_cookies(
            response,
            session.access_token,
            session.refresh_token,
            int(session.expires_in or 3600),
            request,
        )
        return session

    _clear_session_cookies(response, request)
    raise UnauthorizedError("No active authenticated session")


@router.post("/logout", response_model=ApiMessage)
async def logout(
    request: Request,
    response: Response,
    authorization: Optional[str] = Header(default=None),
):
    has_bearer = bool(authorization and authorization.lower().startswith("bearer "))
    if request.cookies.get(SESSION_COOKIE_NAME) or request.cookies.get(REFRESH_COOKIE_NAME):
        _require_csrf_for_cookie_mutation(request, has_bearer)
    token = (
        authorization.split(" ", 1)[1].strip()
        if has_bearer and authorization
        else request.cookies.get(SESSION_COOKIE_NAME)
    )
    if token:
        await supabase_auth.sign_out(token)
    _clear_session_cookies(response, request)
    return ApiMessage(message="Signed out")


@router.post("/password-reset", response_model=ApiMessage)
async def password_reset(payload: PasswordResetRequest):
    await auth_service.request_password_reset(payload.email)
    return ApiMessage(message="If the email is registered, a password reset link has been sent.")


@router.post("/resend-verification", response_model=ApiMessage)
async def resend_verification(payload: PasswordResetRequest):
    await supabase_auth.resend_verification(
        payload.email.lower().strip(),
        redirect_to=auth_service._resolve_auth_redirect(),
    )
    return ApiMessage(message="If the email is pending verification, a confirmation link has been sent.")


@router.post("/update-password", response_model=ApiMessage)
async def update_password(
    payload: UpdatePasswordRequest,
    request: Request,
    authorization: Optional[str] = Header(default=None),
    user: AuthenticatedUser = Depends(get_current_user),
):
    _ = user
    has_bearer = bool(authorization and authorization.lower().startswith("bearer "))
    if not has_bearer:
        _require_csrf_for_cookie_mutation(request, False)
    token = (
        authorization.split(" ", 1)[1].strip()
        if has_bearer and authorization
        else (request.cookies.get(SESSION_COOKIE_NAME) or "")
    )
    if not token:
        raise UnauthorizedError("Missing access token for password update")
    await supabase_auth.update_password(token, payload.new_password)
    return ApiMessage(message="Password updated successfully.")


@router.get("/me", response_model=AuthUserResponse)
def me(user: AuthenticatedUser = Depends(get_current_user), db: Session = Depends(get_db)):
    return auth_service.get_profile_response(db, user.id)
