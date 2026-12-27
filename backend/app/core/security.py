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
from typing import Any, Mapping, Optional, Sequence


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


def peek_jwt_header(token: str) -> dict[str, Any]:
    """Decode JWT header without trusting claims (used strictly to pick verification algorithm)."""
    parts = token.split(".")
    if len(parts) != 3:
        raise ValueError("Malformed JWT structure")
    header = json.loads(_b64url_decode(parts[0]))
    if not isinstance(header, dict):
        raise ValueError("Malformed JWT header")
    return header


def sign_hs256_jwt(payload: Mapping[str, Any], secret: str) -> str:
    """Create an HS256 JWT (used strictly in automated tests & internal helpers)."""
    header = {"alg": "HS256", "typ": "JWT"}
    header_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    sig = hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header_b64}.{payload_b64}.{_b64url_encode(sig)}"


def verify_hs256_jwt(
    token: str,
    secret: str,
    audience: str = "authenticated",
    issuer: Optional[str] = None,
) -> dict[str, Any]:
    """Verify an HS256 Supabase access token using constant-time HMAC comparison."""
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

    if issuer:
        iss = payload.get("iss")
        if str(iss or "").rstrip("/") != issuer.rstrip("/"):
            raise ValueError("Invalid token issuer")

    sub = payload.get("sub")
    if not sub or not isinstance(sub, str):
        raise ValueError("Token missing subject claim")

    return payload


_jwks_clients: dict[str, Any] = {}


def verify_supabase_jwt(
    token: str,
    jwt_secret: str,
    audience: str = "authenticated",
    supabase_url: Optional[str] = None,
) -> dict[str, Any]:
    """Verify Supabase JWTs supporting both legacy HS256 and modern asymmetric JWKS (ES256/RS256)."""
    header = peek_jwt_header(token)
    alg = str(header.get("alg") or "").upper()
    expected_issuer = f"{supabase_url.rstrip('/')}/auth/v1" if supabase_url else None

    if alg in ("ES256", "RS256"):
        if not supabase_url:
            raise ValueError("SUPABASE_URL is required to verify asymmetric JWTs via JWKS")
        try:
            import jwt  # type: ignore[import-not-found]
            from jwt import PyJWKClient  # type: ignore[import-not-found]
        except ImportError as exc:
            raise ValueError("PyJWT[crypto] is required to verify ES256/RS256 tokens") from exc

        jwks_url = f"{supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
        client = _jwks_clients.get(jwks_url)
        if client is None:
            client = PyJWKClient(jwks_url, cache_keys=True, lifespan=300)
            _jwks_clients[jwks_url] = client
        signing_key = client.get_signing_key_from_jwt(token)
        return jwt.decode(
            token,
            signing_key.key,
            algorithms=[alg],
            audience=audience if audience else None,
            issuer=expected_issuer,
            options={"require": ["sub", "exp"]},
        )

    if alg != "HS256":
        raise ValueError(f"Unsupported JWT algorithm: {alg or 'none'}")

    if not jwt_secret:
        raise ValueError("SUPABASE_JWT_SECRET is not configured")

    try:
        import jwt  # type: ignore[import-not-found]

        return jwt.decode(
            token,
            jwt_secret,
            algorithms=["HS256"],
            audience=audience if audience else None,
            issuer=expected_issuer,
            options={"require": ["sub", "exp"]},
        )
    except ImportError:
        return verify_hs256_jwt(token, jwt_secret, audience=audience, issuer=expected_issuer)


def sanitize_url(url: str) -> str:
    """Allow only http/https URLs to prevent javascript:/data: injection."""
    cleaned = url.strip()
    if not cleaned:
        return ""
    lowered = cleaned.lower()
    if not (lowered.startswith("https://") or lowered.startswith("http://")):
        raise ValueError("Only http:// and https:// URLs are allowed")
    return cleaned
