"""Pytest suite covering JWT verification, RBAC rank checks, and URL sanitization."""

from __future__ import annotations

import time

import pytest

from app.core.security import Role, has_required_role, sanitize_url, sign_hs256_jwt, verify_hs256_jwt


def test_role_hierarchy():
    assert has_required_role(["USER"], Role.USER)
    assert not has_required_role(["USER"], Role.MODERATOR)
    assert not has_required_role(["MODERATOR"], Role.ADMIN)
    assert has_required_role(["ADMIN"], Role.MODERATOR)
    assert has_required_role(["SUPER_ADMIN"], Role.ADMIN)


def test_hs256_jwt_roundtrip(jwt_secret: str):
    now = int(time.time())
    token = sign_hs256_jwt({"sub": "user-123", "aud": "authenticated", "exp": now + 300}, jwt_secret)
    claims = verify_hs256_jwt(token, jwt_secret, audience="authenticated")
    assert claims["sub"] == "user-123"


def test_hs256_jwt_expired(jwt_secret: str):
    now = int(time.time())
    token = sign_hs256_jwt({"sub": "user-123", "exp": now - 10}, jwt_secret)
    with pytest.raises(ValueError):
        verify_hs256_jwt(token, jwt_secret)


def test_sanitize_url_blocks_unsafe_schemes():
    assert sanitize_url("https://example.com/stream.m3u8") == "https://example.com/stream.m3u8"
    with pytest.raises(ValueError):
        sanitize_url("javascript:alert(1)")
    with pytest.raises(ValueError):
        sanitize_url("data:text/html,<script>alert(1)</script>")
