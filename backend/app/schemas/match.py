"""Match, scoring, delivery, and commentary Pydantic schemas."""

from __future__ import annotations

from typing import List, Literal, Optional

from pydantic import BaseModel, Field

MatchStatus = Literal[
    "UPCOMING",
    "LIVE",
    "INNINGS_BREAK",
    "RAIN_DELAY",
    "SUSPENDED",
    "COMPLETED",
    "ABANDONED",
    "OFFLINE",
]
MatchFormat = Literal["T20", "ODI", "TEST"]
ExtraType = Literal["none", "wide", "no-ball", "bye", "leg-bye", "penalty"]
DismissalType = Literal["bowled", "caught", "lbw", "run-out", "stumped", "hit-wicket"]


class CreateMatchRequest(BaseModel):
    series_label: str = Field(min_length=2, max_length=160)
    format: MatchFormat = "T20"
    max_overs: int = Field(default=20, ge=1, le=90)
    home_team_code: str = Field(min_length=2, max_length=8)
    away_team_code: str = Field(min_length=2, max_length=8)
    venue_id: Optional[str] = None
    toss_note: str = ""
    pitch_report: str = ""
    weather: str = ""
    is_simulation: bool = False


class UpdateMatchRequest(BaseModel):
    status: Optional[MatchStatus] = None
    status_note: Optional[str] = Field(default=None, max_length=240)
    toss_note: Optional[str] = Field(default=None, max_length=240)
    pitch_report: Optional[str] = Field(default=None, max_length=400)
    weather: Optional[str] = Field(default=None, max_length=160)
    result_summary: Optional[str] = Field(default=None, max_length=240)


class SubmitDeliveryRequest(BaseModel):
    runs_off_bat: int = Field(default=0, ge=0, le=6)
    extras: Optional[int] = Field(default=None, ge=0, le=10)
    extra_type: ExtraType = "none"
    is_wicket: bool = False
    dismissal_type: Optional[DismissalType] = None
    dismissed_batter: Optional[str] = Field(default=None, max_length=120)
    next_batter: Optional[str] = Field(default=None, max_length=120)
    commentary: Optional[str] = Field(default=None, max_length=600)
    tactical_note: Optional[str] = Field(default=None, max_length=400)
    speed_kmh: Optional[float] = Field(default=None, ge=40, le=175)
    line: Optional[str] = Field(default=None, max_length=20)
    length: Optional[str] = Field(default=None, max_length=20)
    shot_zone: Optional[float] = Field(default=None, ge=0, le=359.9)
    shot_distance: Optional[float] = Field(default=None, ge=0, le=1.5)
    shot_type: Optional[str] = Field(default=None, max_length=60)
    variation: Optional[str] = Field(default=None, max_length=60)
    client_idempotency_key: Optional[str] = Field(default=None, max_length=120)


class ManualCommentaryRequest(BaseModel):
    innings_number: int = Field(default=1, ge=1, le=4)
    over_label: str = Field(default="", max_length=10)
    body: str = Field(min_length=1, max_length=800)
    tactical_note: Optional[str] = Field(default=None, max_length=400)
    style: str = "expert"
    language: str = "en"


class AIAskRequest(BaseModel):
    question: str = Field(min_length=2, max_length=500)
    match_id: Optional[str] = None
    level: Literal["beginner", "intermediate", "expert"] = "beginner"
    language: str = Field(default="en", max_length=8)
    action_type: Optional[str] = Field(default="ask", max_length=32)


class AIAskResponse(BaseModel):
    id: str
    answer: str
    verified_facts: List[str]
    tactical_interpretation: str
    follow_ups: List[str]
    grounded: bool
    provider: str
    model: str
    latency_ms: int
    tokens_used: int = 0
