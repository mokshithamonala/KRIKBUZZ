"""Shared schema primitives and pagination wrappers."""

from __future__ import annotations

from typing import Generic, List, Literal, Optional, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")


class ApiMessage(BaseModel):
    ok: bool = True
    message: str


class PaginatedResponse(BaseModel, Generic[T]):
    items: List[T]
    total: int
    page: int = 1
    page_size: int = 20


class HealthDependency(BaseModel):
    configured: bool
    status: str


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    environment: str
    database: HealthDependency
    supabase_auth: HealthDependency
    redis: HealthDependency
    llm_provider: HealthDependency
    cricket_provider: HealthDependency


class ProfileUpdateRequest(BaseModel):
    display_name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    username: Optional[str] = Field(default=None, min_length=2, max_length=40)
    bio: Optional[str] = Field(default=None, max_length=300)
    favourite_teams: Optional[List[str]] = None
    favourite_players: Optional[List[str]] = None


class PreferencesUpdateRequest(BaseModel):
    spoiler_enabled: Optional[bool] = None
    hide_live_scores: Optional[bool] = None
    hide_wickets: Optional[bool] = None
    hide_results: Optional[bool] = None
    hide_boundaries: Optional[bool] = None
    hide_summaries: Optional[bool] = None
    spoiler_delay_minutes: Optional[int] = Field(default=None, ge=0, le=120)
    commentary_style: Optional[str] = None
    commentary_language: Optional[str] = None
    explanation_level: Optional[str] = None
    connectivity_mode: Optional[Literal["NORMAL", "DATA_SAVER", "EMERGENCY"]] = None
    timeline_delay_seconds: Optional[int] = Field(default=None, ge=0, le=180)
    quiet_mode: Optional[bool] = None
