from functools import lru_cache
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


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
    log_level: str = Field(default="INFO")
    request_max_body_bytes: int = Field(default=1_048_576, ge=1024, le=10_485_760)

    # Mandatory for full persistence
    database_url: str = Field(default="")

    # Mandatory for Supabase Auth
    supabase_url: str = Field(default="")
    supabase_anon_key: str = Field(default="")
    supabase_service_role_key: str = Field(default="")
    supabase_jwt_secret: str = Field(default="")
    supabase_jwt_audience: str = Field(default="authenticated")

    # Optional Redis (caching, rate limits, multi-worker WS Pub/Sub)
    redis_url: str = Field(default="")

    # Optional LLM provider (Ask the Match AI)
    llm_provider: str = Field(default="")
    llm_api_key: str = Field(default="")
    llm_model: str = Field(default="")
    llm_base_url: str = Field(default="")
    llm_timeout_seconds: float = Field(default=20.0, ge=1.0, le=120.0)

    # Optional external cricket data feed
    cricket_api_provider: str = Field(default="")
    cricket_api_key: str = Field(default="")
    cricket_api_base_url: str = Field(default="")

    # Rate limits (requests per minute)
    rate_limit_default_rpm: int = Field(default=120, ge=10, le=5000)
    rate_limit_ai_rpm: int = Field(default=20, ge=2, le=500)
    rate_limit_auth_rpm: int = Field(default=30, ge=5, le=500)

    @property
    def parsed_cors_origins(self) -> List[str]:
        raw = [o.strip() for o in self.cors_origins.split(",") if o.strip()]
        if self.frontend_url and self.frontend_url not in raw:
            raw.append(self.frontend_url)
        # Never allow wildcard CORS when credentials/auth are enabled
        return [o for o in raw if o != "*"]

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"

    @property
    def db_configured(self) -> bool:
        return bool(self.database_url.strip())

    @property
    def supabase_configured(self) -> bool:
        return bool(self.supabase_url.strip() and self.supabase_anon_key.strip())

    @property
    def redis_configured(self) -> bool:
        return bool(self.redis_url.strip())

    @property
    def llm_configured(self) -> bool:
        return bool(self.llm_api_key.strip() and self.llm_provider.strip())

    @property
    def cricket_api_configured(self) -> bool:
        return bool(self.cricket_api_key.strip() and self.cricket_api_base_url.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()
