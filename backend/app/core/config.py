from __future__ import annotations

import re
from functools import lru_cache
from typing import List

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


def normalize_database_url(raw: str) -> str:
    """Strip accidental leading `=` typos (e.g. `DATABASE_URL==postgresql://...`)."""
    cleaned = raw.strip()
    while cleaned.startswith("="):
        cleaned = cleaned[1:].strip()
    return cleaned


def normalize_redis_url(raw: str) -> str:
    """Extract pure redis:// or rediss:// URI even if user pasted a `redis-cli --tls -u ...` snippet."""
    cleaned = raw.strip()
    if not cleaned:
        return ""
    if cleaned.startswith(("redis://", "rediss://")):
        return cleaned
    m = re.search(r"(rediss?://\S+)", cleaned)
    if m:
        uri = m.group(1)
        if "--tls" in cleaned and uri.startswith("redis://"):
            uri = "rediss://" + uri[len("redis://") :]
        return uri
    return cleaned


class Settings(BaseSettings):
    """Typed environment settings. Secrets come strictly from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    environment: str = Field(default="development")
    app_name: str = Field(default="KRIKBUZZ LIVE API")
    api_v1_prefix: str = Field(default="/api/v1")
    frontend_url: str = Field(default="http://localhost:3000")
    cors_origins: str = Field(default="http://localhost:3000,http://127.0.0.1:3000")
    cors_origin_regex: str = Field(default="")
    log_level: str = Field(default="INFO")
    request_max_body_bytes: int = Field(default=1_048_576, ge=1024, le=10_485_760)

    # Optional local hackathon demo admin bootstrap
    demo_admin_email: str = Field(default="")
    demo_admin_password: str = Field(default="")

    # Mandatory for full persistence
    database_url: str = Field(default="")

    # Mandatory for Supabase Auth
    supabase_url: str = Field(default="")
    supabase_anon_key: str = Field(default="")
    supabase_publishable_key: str = Field(default="")
    next_public_supabase_url: str = Field(default="")
    next_public_supabase_publishable_key: str = Field(default="")
    vite_supabase_url: str = Field(default="")
    vite_supabase_publishable_key: str = Field(default="")
    supabase_service_role_key: str = Field(default="")
    supabase_jwt_secret: str = Field(default="")
    supabase_jwt_audience: str = Field(default="authenticated")

    def model_post_init(self, __context: object) -> None:
        self.supabase_url = self.supabase_url.strip().rstrip("/")
        self.supabase_anon_key = self.supabase_anon_key.strip()
        self.supabase_publishable_key = self.supabase_publishable_key.strip()
        self.next_public_supabase_url = self.next_public_supabase_url.strip().rstrip("/")
        self.next_public_supabase_publishable_key = self.next_public_supabase_publishable_key.strip()
        self.vite_supabase_url = self.vite_supabase_url.strip().rstrip("/")
        self.vite_supabase_publishable_key = self.vite_supabase_publishable_key.strip()
        self.supabase_service_role_key = self.supabase_service_role_key.strip()
        self.supabase_jwt_secret = self.supabase_jwt_secret.strip()
        self.supabase_jwt_audience = self.supabase_jwt_audience.strip() or "authenticated"

        if not self.supabase_url:
            self.supabase_url = self.next_public_supabase_url or self.vite_supabase_url

        if not self.supabase_anon_key or self.supabase_anon_key.startswith("sb_secret_"):
            fallback_key = next(
                (
                    cand
                    for cand in (
                        self.supabase_publishable_key,
                        self.next_public_supabase_publishable_key,
                        self.vite_supabase_publishable_key,
                    )
                    if cand and not cand.startswith("sb_secret_")
                ),
                "",
            )
            if fallback_key:
                self.supabase_anon_key = fallback_key

    # Optional Redis (caching, rate limits, multi-worker WS Pub/Sub)
    redis_url: str = Field(default="")

    # Optional LLM provider (Ask the Match AI & Voice Assistant)
    llm_provider: str = Field(default="")
    llm_api_key: str = Field(default="")
    gemini_api_key: str = Field(default="")
    llm_model: str = Field(default="")
    llm_base_url: str = Field(default="")
    llm_timeout_seconds: float = Field(default=20.0, ge=1.0, le=120.0)

    # Optional external cricket data feed (supports both CRICKET_DATA_PROVIDER & CRICKET_API_PROVIDER)
    cricket_api_provider: str = Field(default="")
    cricket_data_provider: str = Field(default="")
    cricket_api_key: str = Field(default="")
    cricket_api_base_url: str = Field(default="")
    cricket_poll_interval_seconds: int = Field(default=900, ge=60, le=86_400)
    cricket_daily_budget: int = Field(default=80, ge=1, le=100_000)

    # SportScore Cricket API (free tier requires no API key; edge cache max-age=60s)
    sportscore_api_key: str = Field(default="")
    sportscore_poll_interval_seconds: int = Field(default=60, ge=30, le=3600)
    sportscore_daily_budget: int = Field(default=9500, ge=10, le=100_000)

    # Sportmonks Cricket API 2.0 (preferred primary provider when configured)
    sportmonks_api_key: str = Field(default="")
    sportmonks_api_url: str = Field(default="https://cricket.sportmonks.com/api/v2.0")
    sportmonks_enabled: bool = Field(default=True)
    sportmonks_poll_interval_seconds: int = Field(default=15, ge=10, le=3600)
    sportmonks_hourly_budget: int = Field(default=1000, ge=10, le=50_000)
    cricket_primary_provider: str = Field(default="sportmonks")
    cricket_fallback_providers: str = Field(default="sportscore,cricapi")

    # Match-specific authorized video configuration
    video_provider: str = Field(default="none")
    authorized_stream_url: str = Field(default="")
    authorized_video_match_id: str = Field(default="ecn-2024-finals")
    authorized_video_title: str = Field(default="ECN Continental Cup T20I 2024 Finals Day")
    authorized_video_attribution: str = Field(
        default="Authorized external YouTube broadcast (independent of Demo scoring)"
    )

    # Rate limits (requests per minute)
    rate_limit_default_rpm: int = Field(default=120, ge=10, le=5000)
    rate_limit_ai_rpm: int = Field(default=20, ge=2, le=500)
    rate_limit_auth_rpm: int = Field(default=30, ge=5, le=500)

    @field_validator("database_url", mode="before")
    @classmethod
    def _clean_db_url(cls, value: object) -> str:
        return normalize_database_url(str(value or ""))

    @field_validator("redis_url", mode="before")
    @classmethod
    def _clean_redis_url(cls, value: object) -> str:
        return normalize_redis_url(str(value or ""))

    @property
    def effective_cricket_provider(self) -> str:
        return (self.cricket_data_provider or self.cricket_api_provider or "cricapi").strip().lower()

    @property
    def parsed_cors_origins(self) -> List[str]:
        raw = [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]
        if self.frontend_url:
            clean_fe = self.frontend_url.strip().rstrip("/")
            if clean_fe and clean_fe not in raw:
                raw.append(clean_fe)
        # Never allow wildcard CORS when credentials/auth are enabled
        return [o for o in raw if o != "*"]

    @property
    def effective_cors_origin_regex(self) -> str:
        custom = self.cors_origin_regex.strip()
        if custom and custom != ".*":
            return custom
        return r"^https://krikbuzz[a-z0-9-]*\.vercel\.app$"

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"

    @property
    def db_configured(self) -> bool:
        u = self.database_url.strip()
        return bool(u and "YOUR_DB_PASSWORD" not in u and u.startswith(("postgresql://", "postgres://", "postgresql+")))

    @property
    def supabase_configured(self) -> bool:
        u = self.supabase_url.strip()
        k = self.supabase_anon_key.strip()
        return bool(
            u
            and k
            and not self.supabase_keys_misconfigured
            and "YOUR_PROJECT_REF" not in u
            and "YOUR_SUPABASE" not in k
        )

    @property
    def supabase_keys_misconfigured(self) -> bool:
        """Detect accidentally swapped anon/publishable and service_role/secret keys without logging values."""
        return (
            self.supabase_anon_key.startswith("sb_secret_")
            or self.supabase_service_role_key.startswith("sb_publishable_")
        )

    @property
    def redis_configured(self) -> bool:
        u = self.redis_url.strip()
        return bool(u and "YOUR_REDIS_" not in u and u.startswith(("redis://", "rediss://")))

    @property
    def effective_llm_api_key(self) -> str:
        k = (self.llm_api_key or self.gemini_api_key).strip()
        return "" if "YOUR_" in k else k

    @property
    def effective_llm_provider(self) -> str:
        if self.llm_provider.strip():
            return self.llm_provider.strip().lower()
        return "gemini" if self.effective_llm_api_key else ""

    @property
    def llm_configured(self) -> bool:
        return bool(self.effective_llm_api_key and self.effective_llm_provider)

    @property
    def cricket_api_configured(self) -> bool:
        k = self.cricket_api_key.strip()
        b = self.cricket_api_base_url.strip()
        return bool(k and b and "YOUR_" not in k)

    @property
    def video_configured(self) -> bool:
        return bool(self.video_provider.strip().lower() != "none" and self.authorized_stream_url.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()
