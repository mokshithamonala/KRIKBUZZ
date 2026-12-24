"""User profile, RBAC role assignments, and preference models."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import ARRAY, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.database.connection import Base


class Profile(Base):
    __tablename__ = "profiles"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    username: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(80), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    bio: Mapped[str] = mapped_column(Text, default="", nullable=False)
    avatar_initials: Mapped[str] = mapped_column(String(4), default="KB", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)
    favourite_teams: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list, nullable=False)
    favourite_players: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list, nullable=False)
    points_balance: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_earned: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_redeemed: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    prediction_accuracy: Mapped[float] = mapped_column(Numeric(5, 2), default=0, nullable=False)
    winning_streak: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    quizzes_completed: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    level: Mapped[str] = mapped_column(String(32), default="Rookie", nullable=False)
    verified_email: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class UserRole(Base):
    __tablename__ = "user_roles"
    __table_args__ = (UniqueConstraint("user_id", "role", name="uq_user_roles_user_role"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"))
    role: Mapped[str] = mapped_column(String(24), nullable=False)
    granted_by: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class UserPreference(Base):
    __tablename__ = "user_preferences"

    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True)
    spoiler_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    hide_live_scores: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    hide_wickets: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    hide_results: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    hide_boundaries: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    hide_summaries: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    spoiler_delay_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    commentary_style: Mapped[str] = mapped_column(String(24), default="expert", nullable=False)
    commentary_language: Mapped[str] = mapped_column(String(8), default="en", nullable=False)
    explanation_level: Mapped[str] = mapped_column(String(20), default="beginner", nullable=False)
    connectivity_mode: Mapped[str] = mapped_column(String(20), default="NORMAL", nullable=False)
    timeline_delay_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    quiet_mode: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
