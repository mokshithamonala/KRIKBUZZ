"""Pytest suite covering JWT verification, issuer/audience checks, RBAC, CORS, and auth endpoints."""

from __future__ import annotations

import re
import time

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.security import (
    Role,
    has_required_role,
    sanitize_url,
    sign_hs256_jwt,
    verify_hs256_jwt,
    verify_supabase_jwt,
)
from app.main import app


def test_role_hierarchy():
    assert has_required_role(["USER"], Role.USER)
    assert not has_required_role(["USER"], Role.MODERATOR)
    assert not has_required_role(["MODERATOR"], Role.ADMIN)
    assert has_required_role(["ADMIN"], Role.MODERATOR)
    assert has_required_role(["SUPER_ADMIN"], Role.ADMIN)


def test_hs256_jwt_roundtrip_and_issuer(jwt_secret: str):
    now = int(time.time())
    token = sign_hs256_jwt(
        {
            "sub": "user-123",
            "aud": "authenticated",
            "iss": "https://hkqvjyridifjdqquipkc.supabase.co/auth/v1",
            "exp": now + 300,
        },
        jwt_secret,
    )
    claims = verify_supabase_jwt(
        token,
        jwt_secret,
        audience="authenticated",
        supabase_url="https://hkqvjyridifjdqquipkc.supabase.co",
    )
    assert claims["sub"] == "user-123"


def test_hs256_jwt_rejects_expired_bad_sig_and_wrong_issuer(jwt_secret: str):
    now = int(time.time())
    expired = sign_hs256_jwt({"sub": "user-123", "exp": now - 10}, jwt_secret)
    with pytest.raises(ValueError):
        verify_hs256_jwt(expired, jwt_secret)

    wrong_iss = sign_hs256_jwt(
        {
            "sub": "user-123",
            "aud": "authenticated",
            "iss": "https://attacker.supabase.co/auth/v1",
            "exp": now + 300,
        },
        jwt_secret,
    )
    with pytest.raises(ValueError):
        verify_hs256_jwt(
            wrong_iss,
            jwt_secret,
            audience="authenticated",
            issuer="https://hkqvjyridifjdqquipkc.supabase.co/auth/v1",
        )

    with pytest.raises(ValueError):
        verify_hs256_jwt(wrong_iss, "wrong-secret")


def test_sanitize_url_blocks_unsafe_schemes():
    assert sanitize_url("https://example.com/stream.m3u8") == "https://example.com/stream.m3u8"
    with pytest.raises(ValueError):
        sanitize_url("javascript:alert(1)")
    with pytest.raises(ValueError):
        sanitize_url("data:text/html,<script>alert(1)</script>")


def test_settings_supabase_aliases_and_cors_regex():
    cfg = Settings(
        _env_file=None,
        next_public_supabase_url="https://hkqvjyridifjdqquipkc.supabase.co/",
        next_public_supabase_publishable_key="sb_publishable_fZC9MrBc0iWU1qYH5wbaYg_yNi6DpXJ",
    )
    assert cfg.supabase_url == "https://hkqvjyridifjdqquipkc.supabase.co"
    assert cfg.supabase_anon_key == "sb_publishable_fZC9MrBc0iWU1qYH5wbaYg_yNi6DpXJ"
    assert cfg.supabase_configured is True
    assert re.match(cfg.effective_cors_origin_regex, "https://krikbuzz-live.vercel.app")
    assert not re.match(cfg.effective_cors_origin_regex, "https://evil.com")


def test_auth_and_admin_endpoints_fail_closed_and_allow_vercel_cors():
    client = TestClient(app)

    me_res = client.get("/api/v1/auth/me")
    assert me_res.status_code == 401

    session_res = client.get("/api/v1/auth/session")
    assert session_res.status_code == 401

    admin_res = client.get("/api/v1/admin/users")
    assert admin_res.status_code == 401

    cors_res = client.options(
        "/api/v1/auth/login",
        headers={
            "Origin": "https://krikbuzz-live.vercel.app",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,authorization,x-requested-with",
        },
    )
    assert cors_res.status_code == 200
    assert cors_res.headers.get("access-control-allow-origin") == "https://krikbuzz-live.vercel.app"
    assert cors_res.headers.get("access-control-allow-credentials") == "true"

    csrf_block = client.post(
        "/api/v1/auth/logout",
        cookies={"krikbuzz_sb_session": "dummy"},
    )
    assert csrf_block.status_code == 403

    csrf_ok = client.post(
        "/api/v1/auth/logout",
        cookies={"krikbuzz_sb_session": "dummy"},
        headers={"X-Requested-With": "XMLHttpRequest"},
    )
    assert csrf_ok.status_code == 200
