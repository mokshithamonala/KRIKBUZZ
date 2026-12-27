"""Supabase Auth REST adapter (uses server-side httpx, zero secrets leaked to clients)."""

from __future__ import annotations

from typing import Any

import httpx

from app.core.config import get_settings
from app.core.exceptions import AppError, ConflictError, ServiceUnavailableError, UnauthorizedError


def _parse_json_safe(res: httpx.Response) -> dict[str, Any]:
    try:
        parsed = res.json()
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return {}


def _extract_error_message(data: dict[str, Any], default: str) -> str:
    return str(
        data.get("msg")
        or data.get("error_description")
        or data.get("message")
        or data.get("error")
        or default
    )


class SupabaseAuthClient:
    """Thin wrapper around Supabase GoTrue Auth REST endpoints."""

    def _headers(self, use_service_role: bool = False) -> dict[str, str]:
        settings = get_settings()
        if settings.supabase_keys_misconfigured:
            raise ServiceUnavailableError(
                "Supabase keys appear swapped: put the publishable/anon key in SUPABASE_ANON_KEY "
                "and the secret/service_role key in SUPABASE_SERVICE_ROLE_KEY."
            )
        key = settings.supabase_service_role_key if use_service_role else settings.supabase_anon_key
        if not settings.supabase_url or not key:
            raise ServiceUnavailableError(
                "Supabase Auth is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY on the server."
            )
        headers = {"apikey": key, "Content-Type": "application/json"}
        # Legacy JWT keys (`eyJ...`) expect Bearer auth; modern `sb_publishable_`/`sb_secret_` keys use `apikey`.
        if key.startswith("eyJ"):
            headers["Authorization"] = f"Bearer {key}"
        return headers

    async def sign_up(
        self,
        email: str,
        password: str,
        metadata: dict[str, Any],
        redirect_to: str | None = None,
    ) -> dict[str, Any]:
        settings = get_settings()
        url = f"{settings.supabase_url.rstrip('/')}/auth/v1/signup"
        payload: dict[str, Any] = {"email": email, "password": password, "data": metadata}
        if redirect_to:
            payload["redirect_to"] = redirect_to
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                res = await client.post(url, headers=self._headers(), json=payload)
        except httpx.HTTPError as exc:
            raise ServiceUnavailableError("Unable to reach Supabase Auth service.") from exc

        data = _parse_json_safe(res)
        if res.status_code >= 400:
            msg = _extract_error_message(data, "Registration failed")
            if res.status_code == 422 or "already registered" in msg.lower():
                raise ConflictError("An account with this email already exists.")
            raise AppError(msg, status_code=res.status_code, code="AUTH_ERROR")

        # Supabase anti-enumeration returns empty identities list when email already exists
        user_obj = data.get("user") if isinstance(data.get("user"), dict) else data
        identities = user_obj.get("identities") if isinstance(user_obj, dict) else None
        if isinstance(identities, list) and len(identities) == 0:
            raise ConflictError("An account with this email already exists. Please sign in instead.")

        return data

    async def sign_in(self, email: str, password: str) -> dict[str, Any]:
        settings = get_settings()
        url = f"{settings.supabase_url.rstrip('/')}/auth/v1/token?grant_type=password"
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                res = await client.post(url, headers=self._headers(), json={"email": email, "password": password})
        except httpx.HTTPError as exc:
            raise ServiceUnavailableError("Unable to reach Supabase Auth service.") from exc

        data = _parse_json_safe(res)
        if res.status_code >= 400:
            err_code = str(data.get("error_code") or "").lower()
            msg = _extract_error_message(data, "Invalid email or password")
            if err_code == "email_not_confirmed" or "email not confirmed" in msg.lower():
                raise AppError(
                    "Please verify your email address using the confirmation link sent to your inbox before signing in.",
                    status_code=403,
                    code="EMAIL_NOT_CONFIRMED",
                )
            if res.status_code == 429:
                raise AppError("Too many sign-in attempts. Please wait a moment and try again.", status_code=429, code="RATE_LIMITED")
            raise AppError("Invalid email or password", status_code=401, code="INVALID_CREDENTIALS")
        return data

    async def refresh_session(self, refresh_token: str) -> dict[str, Any]:
        settings = get_settings()
        url = f"{settings.supabase_url.rstrip('/')}/auth/v1/token?grant_type=refresh_token"
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                res = await client.post(url, headers=self._headers(), json={"refresh_token": refresh_token})
        except httpx.HTTPError as exc:
            raise ServiceUnavailableError("Unable to reach Supabase Auth service.") from exc

        data = _parse_json_safe(res)
        if res.status_code >= 400 or not isinstance(data.get("access_token"), str):
            raise UnauthorizedError("Session refresh failed or expired. Please sign in again.")
        return data

    async def get_user(self, access_token: str) -> dict[str, Any]:
        settings = get_settings()
        if not settings.supabase_configured:
            raise ServiceUnavailableError("Supabase Auth is not configured.")
        url = f"{settings.supabase_url.rstrip('/')}/auth/v1/user"
        headers = {"apikey": settings.supabase_anon_key, "Authorization": f"Bearer {access_token}"}
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                res = await client.get(url, headers=headers)
        except httpx.HTTPError as exc:
            raise ServiceUnavailableError("Unable to reach Supabase Auth service.") from exc
        if res.status_code >= 400:
            raise UnauthorizedError("Invalid or expired Supabase session.")
        return _parse_json_safe(res)

    async def update_password(self, access_token: str, new_password: str) -> dict[str, Any]:
        settings = get_settings()
        if not settings.supabase_configured:
            raise ServiceUnavailableError("Supabase Auth is not configured.")
        url = f"{settings.supabase_url.rstrip('/')}/auth/v1/user"
        headers = {
            "apikey": settings.supabase_anon_key,
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json",
        }
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                res = await client.put(url, headers=headers, json={"password": new_password})
        except httpx.HTTPError as exc:
            raise ServiceUnavailableError("Unable to reach Supabase Auth service.") from exc
        data = _parse_json_safe(res)
        if res.status_code >= 400:
            raise AppError(_extract_error_message(data, "Unable to update password."), status_code=res.status_code, code="AUTH_ERROR")
        return data

    async def sign_out(self, access_token: str) -> None:
        settings = get_settings()
        if not settings.supabase_configured:
            return
        url = f"{settings.supabase_url.rstrip('/')}/auth/v1/logout"
        headers = {"apikey": settings.supabase_anon_key, "Authorization": f"Bearer {access_token}"}
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                await client.post(url, headers=headers)
        except httpx.HTTPError:
            return

    async def send_password_reset(self, email: str, redirect_to: str) -> None:
        settings = get_settings()
        url = f"{settings.supabase_url.rstrip('/')}/auth/v1/recover"
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                res = await client.post(url, headers=self._headers(), json={"email": email, "redirect_to": redirect_to})
        except httpx.HTTPError as exc:
            raise ServiceUnavailableError("Unable to reach Supabase Auth service.") from exc
        if res.status_code == 429:
            raise AppError("Too many reset requests. Please wait a minute before trying again.", status_code=429, code="RATE_LIMITED")
        if res.status_code >= 500:
            raise ServiceUnavailableError("Supabase password reset temporarily unavailable.")

    async def resend_verification(self, email: str, redirect_to: str | None = None) -> None:
        settings = get_settings()
        url = f"{settings.supabase_url.rstrip('/')}/auth/v1/resend"
        payload: dict[str, Any] = {"type": "signup", "email": email}
        if redirect_to:
            payload["options"] = {"email_redirect_to": redirect_to}
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                res = await client.post(url, headers=self._headers(), json=payload)
        except httpx.HTTPError as exc:
            raise ServiceUnavailableError("Unable to reach Supabase Auth service.") from exc
        if res.status_code == 429:
            raise AppError("Too many verification email requests. Please wait a minute before trying again.", status_code=429, code="RATE_LIMITED")
        if res.status_code >= 500:
            raise ServiceUnavailableError("Supabase verification resend temporarily unavailable.")


supabase_auth = SupabaseAuthClient()
