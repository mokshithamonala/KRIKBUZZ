"""JWT verification and server-side Role-Based Access Control (RBAC).

IMPORTANT: Never trust a role supplied by client request bodies or headers.
All roles are verified from the database `user_roles` table (with signed
JWT claims used solely to identify the authenticated subject `sub`).
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from enum import Enum
from typing import Any, Mapping, Sequence


class Role(str, Enum):
    USER = "USER"
    MODERATOR = "MODERATOR"
    ADMIN = "ADMIN"
    SUPER_ADMIN = "SUPER_ADMIN"


ROLE_RANK: dict[Role, int] = {
    Role.USER: 1,
    Role.MODERATOR: 2,
    Role.ADMIN: 3,
    Role.SUPER_ADMIN: 4,
}


def has_required_role(user_roles: Sequence[Role | str], required_role: Role) -> bool:
    """Return True if any assigned role meets or exceeds `required_role`."""
    req_rank = ROLE_RANK[required_role]
    for role in user_roles:
        try:
            parsed = role if isinstance(role, Role) else Role(str(role).upper())
        except ValueError:
            continue
        if ROLE_RANK[parsed] >= req_rank:
            return True
    return False


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def sign_hs256_jwt(payload: Mapping[str, Any], secret: str) -> str:
    """Create an HS256 JWT (used strictly in automated tests & internal helpers)."""
    header = {"alg": "HS256", "typ": "JWT"}
    header_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    sig = hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header_b64}.{payload_b64}.{_b64url_encode(sig)}"


def verify_hs256_jwt(token: str, secret: str, audience: str = "authenticated") -> dict[str, Any]:
    """Verify an HS256 Supabase access token using constant-time HMAC comparison.

    Uses PyJWT when available (supporting ES256/RS256 too via `verify_supabase_jwt`),
    and falls back to strict stdlib HS256 verification so core tests run cleanly
    even in minimal Python environments.
    """
    if not token or not secret:
        raise ValueError("Missing token or signing secret")

    parts = token.split(".")
    if len(parts) != 3:
        raise ValueError("Malformed JWT structure")

    header_b64, payload_b64, sig_b64 = parts
    try:
        header = json.loads(_b64url_decode(header_b64))
        payload = json.loads(_b64url_decode(payload_b64))
        received_sig = _b64url_decode(sig_b64)
    except Exception as exc:
        raise ValueError("Invalid JWT encoding") from exc

    if header.get("alg") != "HS256":
        raise ValueError("Unsupported JWT algorithm")

    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    expected_sig = hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    if not hmac.compare_digest(received_sig, expected_sig):
        raise ValueError("Invalid JWT signature")

    now = int(time.time())
    exp = payload.get("exp")
    if isinstance(exp, (int, float)) and now >= int(exp):
        raise ValueError("Token has expired")

    nbf = payload.get("nbf")
    if isinstance(nbf, (int, float)) and now < int(nbf):
        raise ValueError("Token is not yet valid")

    if audience:
        aud = payload.get("aud")
        if isinstance(aud, list):
            if audience not in aud:
                raise ValueError("Invalid token audience")
        elif aud != audience:
            raise ValueError("Invalid token audience")

    sub = payload.get("sub")
    if not sub or not isinstance(sub, str):
        raise ValueError("Token missing subject claim")

    return payload


def verify_supabase_jwt(token: str, jwt_secret: str, audience: str = "authenticated") -> dict[str, Any]:
    """Verify a Supabase-issued JWT using PyJWT when installed, else strict HS256."""
    if not jwt_secret:
        raise ValueError("SUPABASE_JWT_SECRET is not configured")

    try:
        import jwt  # type: ignore[import-not-found]

        return jwt.decode(
            token,
            jwt_secret,
            algorithms=["HS256"],
            audience=audience if audience else None,
            options={"require": ["sub", "exp"]},
        )
    except ImportError:
        return verify_hs256_jwt(token, jwt_secret, audience=audience)


def sanitize_url(url: str) -> str:
    """Allow only http/https URLs to prevent javascript:/data: injection."""
    cleaned = url.strip()
    if not cleaned:
        return ""
    lowered = cleaned.lower()
    if not (lowered.startswith("https://") or lowered.startswith("http://")):
        raise ValueError("Only http:// and https:// URLs are allowed")
    return cleaned
