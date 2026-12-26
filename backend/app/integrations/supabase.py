"""Supabase Auth REST adapter (uses server-side httpx, zero secrets leaked to clients)."""

from __future__ import annotations

from typing import Any

import httpx

from app.core.config import get_settings
from app.core.exceptions import AppError, ServiceUnavailableError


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
                "Supabase Auth is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY in backend/.env."
            )
        headers = {"apikey": key, "Content-Type": "application/json"}
        # Legacy JWT keys (`eyJ...`) expect Bearer auth; modern `sb_publishable_`/`sb_secret_` keys use `apikey`.
        if key.startswith("eyJ"):
            headers["Authorization"] = f"Bearer {key}"
        return headers

    async def sign_up(self, email: str, password: str, metadata: dict[str, Any]) -> dict[str, Any]:
        settings = get_settings()
        url = f"{settings.supabase_url.rstrip('/')}/auth/v1/signup"
        async with httpx.AsyncClient(timeout=12.0) as client:
            res = await client.post(url, headers=self._headers(), json={"email": email, "password": password, "data": metadata})
        if res.status_code >= 400:
            raise AppError(res.json().get("msg") or "Registration failed", status_code=res.status_code, code="AUTH_ERROR")
        return res.json()

    async def sign_in(self, email: str, password: str) -> dict[str, Any]:
        settings = get_settings()
        url = f"{settings.supabase_url.rstrip('/')}/auth/v1/token?grant_type=password"
        async with httpx.AsyncClient(timeout=12.0) as client:
            res = await client.post(url, headers=self._headers(), json={"email": email, "password": password})
        if res.status_code >= 400:
            raise AppError("Invalid email or password", status_code=401, code="INVALID_CREDENTIALS")
        return res.json()

    async def sign_out(self, access_token: str) -> None:
        settings = get_settings()
        if not settings.supabase_configured:
            return
        url = f"{settings.supabase_url.rstrip('/')}/auth/v1/logout"
        headers = {"apikey": settings.supabase_anon_key, "Authorization": f"Bearer {access_token}"}
        async with httpx.AsyncClient(timeout=8.0) as client:
            await client.post(url, headers=headers)

    async def send_password_reset(self, email: str, redirect_to: str) -> None:
        settings = get_settings()
        url = f"{settings.supabase_url.rstrip('/')}/auth/v1/recover"
        async with httpx.AsyncClient(timeout=10.0) as client:
            await client.post(url, headers=self._headers(), json={"email": email, "redirect_to": redirect_to})


supabase_auth = SupabaseAuthClient()
