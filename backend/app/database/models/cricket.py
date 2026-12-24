"""Cricket domain models: tournaments, teams, players, matches, innings, deliveries, scorecards."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, Numeric, SmallInteger, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.database.connection import Base


class Tournament(Base):
    __tablename__ = "tournaments"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    season: Mapped[str] = mapped_column(String(40), nullable=False)
    format: Mapped[str] = mapped_column(String(10), nullable=False)
    is_simulation: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Venue(Base):
    __tablename__ = "venues"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    city: Mapped[str] = mapped_column(String(80), nullable=False)
    country: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    pitch_notes: Mapped[str] = mapped_column(Text, default="", nullable=False)


class Team(Base):
    __tablename__ = "teams"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(8), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    hue: Mapped[int] = mapped_column(Integer, default=220, nullable=False)
    logo_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class Player(Base):
    __tablename__ = "players"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    team_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), ForeignKey("teams.id", ondelete="SET NULL"), nullable=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[str] = mapped_column(String(30), nullable=False)
    batting_style: Mapped[str] = mapped_column(String(60), default="", nullable=False)
    bowling_style: Mapped[str] = mapped_column(String(60), default="", nullable=False)
    image_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    matches_played: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    runs: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    balls_faced: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    fours: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    sixes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    wickets: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    legal_balls_bowled: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    runs_conceded: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class Match(Base):
    __tablename__ = "matches"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    external_ref: Mapped[Optional[str]] = mapped_column(String(64), unique=True, nullable=True)
    tournament_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), ForeignKey("tournaments.id", ondelete="SET NULL"), nullable=True)
    venue_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), ForeignKey("venues.id", ondelete="SET NULL"), nullable=True)
    home_team_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("teams.id"), nullable=False)
    away_team_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("teams.id"), nullable=False)
    series_label: Mapped[str] = mapped_column(String(160), nullable=False)
    format: Mapped[str] = mapped_column(String(10), default="T20", nullable=False)
    max_overs: Mapped[int] = mapped_column(Integer, default=20, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="UPCOMING", nullable=False)
    status_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    toss_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    pitch_report: Mapped[str] = mapped_column(Text, default="", nullable=False)
    weather: Mapped[str] = mapped_column(Text, default="", nullable=False)
    umpires: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list, nullable=False)
    target: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    scheduled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    result_summary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_simulation: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    last_sequence: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class Innings(Base):
    __tablename__ = "innings"
    __table_args__ = (UniqueConstraint("match_id", "innings_number", name="uq_innings_match_num"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    match_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("matches.id", ondelete="CASCADE"))
    innings_number: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    batting_team_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("teams.id"))
    bowling_team_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("teams.id"))
    total_runs: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    wickets: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    legal_balls: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    extras_total: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    extras_wides: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    extras_no_balls: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    extras_byes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    extras_leg_byes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    extras_penalty: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    target: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    striker_name: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    non_striker_name: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    current_bowler_name: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    is_completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class Delivery(Base):
    __tablename__ = "deliveries"
    __table_args__ = (
        UniqueConstraint("match_id", "sequence_number", name="uq_deliveries_match_seq"),
        UniqueConstraint("match_id", "client_idempotency_key", name="uq_deliveries_idemp"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    match_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("matches.id", ondelete="CASCADE"))
    innings_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("innings.id", ondelete="CASCADE"))
    sequence_number: Mapped[int] = mapped_column(Integer, nullable=False)
    client_idempotency_key: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    over_number: Mapped[int] = mapped_column(Integer, nullable=False)
    ball_in_over: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    over_label: Mapped[str] = mapped_column(String(10), nullable=False)
    batter_name: Mapped[str] = mapped_column(String(120), nullable=False)
    non_striker_name: Mapped[str] = mapped_column(String(120), nullable=False)
    bowler_name: Mapped[str] = mapped_column(String(120), nullable=False)
    runs_off_bat: Mapped[int] = mapped_column(SmallInteger, default=0, nullable=False)
    extras: Mapped[int] = mapped_column(SmallInteger, default=0, nullable=False)
    extra_type: Mapped[str] = mapped_column(String(16), default="none", nullable=False)
    is_legal: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_wicket: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    dismissal_type: Mapped[Optional[str]] = mapped_column(String(24), nullable=True)
    dismissed_batter: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    outcome: Mapped[str] = mapped_column(String(10), nullable=False)
    speed_kmh: Mapped[Optional[float]] = mapped_column(Numeric(5, 1), nullable=True)
    line: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    length: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    shot_zone: Mapped[Optional[float]] = mapped_column(Numeric(5, 1), nullable=True)
    shot_distance: Mapped[Optional[float]] = mapped_column(Numeric(4, 2), nullable=True)
    shot_type: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    variation: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    recorded_by: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class BattingScorecard(Base):
    __tablename__ = "batting_scorecards"
    __table_args__ = (UniqueConstraint("innings_id", "batter_name", name="uq_bat_card_innings_name"),)
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    innings_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("innings.id", ondelete="CASCADE"))
    batter_name: Mapped[str] = mapped_column(String(120), nullable=False)
    batting_order: Mapped[int] = mapped_column(SmallInteger, default=1, nullable=False)
    runs: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    balls: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    fours: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    sixes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    strike_rate: Mapped[float] = mapped_column(Numeric(6, 2), default=0, nullable=False)
    dismissal: Mapped[str] = mapped_column(Text, default="not out", nullable=False)
    is_out: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    on_strike: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class BowlingScorecard(Base):
    __tablename__ = "bowling_scorecards"
    __table_args__ = (UniqueConstraint("innings_id", "bowler_name", name="uq_bowl_card_innings_name"),)
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    innings_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("innings.id", ondelete="CASCADE"))
    bowler_name: Mapped[str] = mapped_column(String(120), nullable=False)
    legal_balls: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    overs_label: Mapped[str] = mapped_column(String(10), default="0.0", nullable=False)
    maidens: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    runs: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    wickets: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    economy: Mapped[float] = mapped_column(Numeric(5, 2), default=0, nullable=False)
    wides: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    no_balls: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class Partnership(Base):
    __tablename__ = "partnerships"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    innings_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("innings.id", ondelete="CASCADE"))
    wickets_down: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    batter1_name: Mapped[str] = mapped_column(String(120), nullable=False)
    batter1_runs: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    batter1_balls: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    batter2_name: Mapped[str] = mapped_column(String(120), nullable=False)
    batter2_runs: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    batter2_balls: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    runs: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    balls: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    run_rate: Mapped[float] = mapped_column(Numeric(5, 2), default=0, nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class FallOfWicket(Base):
    __tablename__ = "fall_of_wickets"
    __table_args__ = (UniqueConstraint("innings_id", "wicket_number", name="uq_fow_innings_num"),)
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    innings_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("innings.id", ondelete="CASCADE"))
    wicket_number: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    team_score: Mapped[int] = mapped_column(Integer, nullable=False)
    over_label: Mapped[str] = mapped_column(String(10), nullable=False)
    batter_name: Mapped[str] = mapped_column(String(120), nullable=False)
    dismissal: Mapped[str] = mapped_column(Text, nullable=False)


class Commentary(Base):
    __tablename__ = "commentary"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    match_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("matches.id", ondelete="CASCADE"))
    innings_number: Mapped[int] = mapped_column(SmallInteger, default=1, nullable=False)
    delivery_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), ForeignKey("deliveries.id", ondelete="SET NULL"), nullable=True)
    sequence_number: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    over_label: Mapped[str] = mapped_column(String(10), default="", nullable=False)
    style: Mapped[str] = mapped_column(String(24), default="expert", nullable=False)
    language: Mapped[str] = mapped_column(String(8), default="en", nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    tactical_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(String(24), default="template", nullable=False)
    author_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class MatchEvent(Base):
    __tablename__ = "match_events"
    __table_args__ = (UniqueConstraint("match_id", "sequence_number", name="uq_match_events_seq"),)
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    match_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("matches.id", ondelete="CASCADE"))
    sequence_number: Mapped[int] = mapped_column(Integer, nullable=False)
    event_type: Mapped[str] = mapped_column(String(40), nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
