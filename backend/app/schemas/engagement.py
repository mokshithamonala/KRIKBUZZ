"""Engagement, rewards, multicam, and admin Pydantic v2 schemas."""

from __future__ import annotations

from typing import List, Literal, Optional

from pydantic import BaseModel, Field, field_validator

from app.core.security import sanitize_url

PredictionBucket = Literal["0-5", "6-10", "11+"]


class SubmitPredictionRequest(BaseModel):
    match_id: str
    over_number: int = Field(ge=1, le=90)
    bucket: PredictionBucket


class CreatePollRequest(BaseModel):
    match_id: Optional[str] = None
    question: str = Field(min_length=4, max_length=300)
    options: List[str] = Field(min_length=2, max_length=6)


class VotePollRequest(BaseModel):
    option_id: str


class QuizQuestionInput(BaseModel):
    prompt: str = Field(min_length=4, max_length=400)
    options: List[str] = Field(min_length=2, max_length=6)
    correct_index: int = Field(ge=0)
    time_limit_sec: int = Field(default=15, ge=5, le=120)
    points: int = Field(default=20, ge=1, le=200)
    explanation: str = ""


class CreateQuizRequest(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    category: Literal["match", "general", "daily"] = "match"
    match_id: Optional[str] = None
    questions: List[QuizQuestionInput] = Field(min_length=1, max_length=25)


class SubmitQuizAttemptRequest(BaseModel):
    answers: List[int] = Field(min_length=1, max_length=50)


class CreateCommunityPostRequest(BaseModel):
    room_id: str = Field(min_length=1, max_length=64)
    match_id: Optional[str] = None
    parent_id: Optional[str] = None
    body: str = Field(min_length=1, max_length=600)


class ReactionRequest(BaseModel):
    reaction: Literal["fire", "clap", "love", "wow"]


class ReportPostRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=300)


class CreateRewardRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str = ""
    category: str = Field(min_length=2, max_length=24)
    points_cost: int = Field(ge=1)
    stock: int = Field(ge=0)
    rarity: Literal["common", "rare", "epic", "legendary"] = "common"
    image_url: Optional[str] = None

    @field_validator("image_url")
    @classmethod
    def check_image_url(cls, v: Optional[str]) -> Optional[str]:
        return sanitize_url(v) if v else None


class RedeemRewardRequest(BaseModel):
    reward_id: str
    idempotency_key: Optional[str] = Field(default=None, max_length=120)


class VerifyRewardRequest(BaseModel):
    status: Literal["approved", "rejected"]
    notes: Optional[str] = Field(default=None, max_length=300)


class CameraFeedRequest(BaseModel):
    match_id: Optional[str] = None
    name: str = Field(min_length=2, max_length=100)
    short_label: str = Field(min_length=2, max_length=40)
    description: str = ""
    protocol: Literal["external-hls", "webrtc", "still-preview"] = "external-hls"
    stream_url: Optional[str] = None
    preview_image_url: Optional[str] = None
    is_active: bool = True

    @field_validator("stream_url", "preview_image_url")
    @classmethod
    def check_urls(cls, v: Optional[str]) -> Optional[str]:
        return sanitize_url(v) if v else None


class UpdateUserRoleRequest(BaseModel):
    role: Literal["USER", "MODERATOR", "ADMIN", "SUPER_ADMIN"]


class UpdateUserStatusRequest(BaseModel):
    status: Literal["active", "warned", "suspended"]


class ModerationDecisionRequest(BaseModel):
    status: Literal["dismissed", "removed", "warned", "suspended", "escalated"]
    note: Optional[str] = Field(default=None, max_length=300)


class AnomalyStatusRequest(BaseModel):
    status: Literal["open", "investigating", "resolved"]


class SystemSettingRequest(BaseModel):
    value: dict
