"""Match, scorecard, innings, commentary, teams, and players query/mutation service."""

from __future__ import annotations

import uuid
from typing import Any, Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser
from app.core.exceptions import NotFoundError
from app.database.models import (
    BattingScorecard,
    BowlingScorecard,
    Commentary,
    Delivery,
    FallOfWicket,
    Innings,
    Match,
    MatchEvent,
    Partnership,
    Player,
    Team,
    Venue,
)
from app.realtime.connection_manager import connection_manager
from app.realtime.match_events import commentary_added_event, status_changed_event
from app.schemas.match import CreateMatchRequest, ManualCommentaryRequest, UpdateMatchRequest
from app.services.audit_service import record_audit_log
from app.services.cricket_engine import (
    calculate_required_run_rate,
    calculate_run_rate,
    compute_pressure_breakdown,
    format_overs,
)


def _serialize_team(team: Optional[Team]) -> Optional[dict[str, Any]]:
    if team is None:
        return None
    return {"id": str(team.id), "code": team.code, "name": team.name, "hue": team.hue, "logo_url": team.logo_url}


def _serialize_match(db: Session, match: Match) -> dict[str, Any]:
    home = db.get(Team, match.home_team_id)
    away = db.get(Team, match.away_team_id)
    venue = db.get(Venue, match.venue_id) if match.venue_id else None
    latest_inn = db.scalar(
        select(Innings).where(Innings.match_id == match.id).order_by(Innings.innings_number.desc()).limit(1)
    )
    score_summary = None
    if latest_inn is not None:
        score_summary = {
            "innings_number": latest_inn.innings_number,
            "runs": latest_inn.total_runs,
            "wickets": latest_inn.wickets,
            "overs": format_overs(latest_inn.legal_balls),
            "run_rate": calculate_run_rate(latest_inn.total_runs, latest_inn.legal_balls),
            "required_run_rate": calculate_required_run_rate(
                match.target, latest_inn.total_runs, latest_inn.legal_balls, match.max_overs
            ),
            "striker": latest_inn.striker_name,
            "non_striker": latest_inn.non_striker_name,
            "current_bowler": latest_inn.current_bowler_name,
        }
    return {
        "id": str(match.id),
        "external_ref": match.external_ref,
        "series_label": match.series_label,
        "format": match.format,
        "max_overs": match.max_overs,
        "status": match.status,
        "status_note": match.status_note,
        "toss_note": match.toss_note,
        "pitch_report": match.pitch_report,
        "weather": match.weather,
        "umpires": list(match.umpires or []),
        "target": match.target,
        "scheduled_at": match.scheduled_at.isoformat() if match.scheduled_at else None,
        "result_summary": match.result_summary,
        "is_simulation": match.is_simulation,
        "last_sequence": match.last_sequence,
        "home_team": _serialize_team(home),
        "away_team": _serialize_team(away),
        "venue": {"id": str(venue.id), "name": venue.name, "city": venue.city, "country": venue.country} if venue else None,
        "score": score_summary,
    }


def list_matches(db: Session, *, status: Optional[str] = None, fmt: Optional[str] = None) -> list[dict[str, Any]]:
    stmt = select(Match).order_by(Match.created_at.desc())
    if status:
        stmt = stmt.where(Match.status == status.upper())
    if fmt:
        stmt = stmt.where(Match.format == fmt.upper())
    return [_serialize_match(db, m) for m in db.scalars(stmt).all()]


def get_match_detail(db: Session, match_id: uuid.UUID) -> dict[str, Any]:
    match = db.get(Match, match_id)
    if match is None:
        raise NotFoundError("Match not found")
    data = _serialize_match(db, match)
    innings = db.scalars(select(Innings).where(Innings.match_id == match.id).order_by(Innings.innings_number.asc())).all()
    if innings:
        active = innings[-1]
        last_12 = db.scalars(
            select(Delivery.runs_off_bat + Delivery.extras)
            .where(Delivery.innings_id == active.id, Delivery.is_legal.is_(True))
            .order_by(Delivery.sequence_number.desc())
            .limit(12)
        ).all()
        active_part = db.scalar(
            select(Partnership).where(Partnership.innings_id == active.id, Partnership.active.is_(True)).limit(1)
        )
        data["pressure"] = compute_pressure_breakdown(
            match.target,
            active.total_runs,
            active.wickets,
            active.legal_balls,
            match.max_overs,
            sum(int(x) for x in last_12),
            active_part.runs if active_part else 0,
        )
    return data


def get_match_scorecard(db: Session, match_id: uuid.UUID) -> dict[str, Any]:
    match = db.get(Match, match_id)
    if match is None:
        raise NotFoundError("Match not found")
    innings_rows = db.scalars(select(Innings).where(Innings.match_id == match_id).order_by(Innings.innings_number.asc())).all()
    result_innings = []
    for inn in innings_rows:
        bat = db.scalars(select(BattingScorecard).where(BattingScorecard.innings_id == inn.id).order_by(BattingScorecard.batting_order.asc())).all()
        bowl = db.scalars(select(BowlingScorecard).where(BowlingScorecard.innings_id == inn.id)).all()
        fow = db.scalars(select(FallOfWicket).where(FallOfWicket.innings_id == inn.id).order_by(FallOfWicket.wicket_number.asc())).all()
        parts = db.scalars(select(Partnership).where(Partnership.innings_id == inn.id).order_by(Partnership.wickets_down.asc())).all()
        result_innings.append(
            {
                "innings_number": inn.innings_number,
                "runs": inn.total_runs,
                "wickets": inn.wickets,
                "overs": format_overs(inn.legal_balls),
                "extras": {
                    "total": inn.extras_total,
                    "wides": inn.extras_wides,
                    "no_balls": inn.extras_no_balls,
                    "byes": inn.extras_byes,
                    "leg_byes": inn.extras_leg_byes,
                    "penalty": inn.extras_penalty,
                },
                "batting": [
                    {
                        "name": b.batter_name,
                        "runs": b.runs,
                        "balls": b.balls,
                        "fours": b.fours,
                        "sixes": b.sixes,
                        "strike_rate": float(b.strike_rate),
                        "dismissal": b.dismissal,
                        "is_out": b.is_out,
                        "on_strike": b.on_strike,
                    }
                    for b in bat
                ],
                "bowling": [
                    {
                        "name": bw.bowler_name,
                        "overs": bw.overs_label,
                        "maidens": bw.maidens,
                        "runs": bw.runs,
                        "wickets": bw.wickets,
                        "economy": float(bw.economy),
                        "wides": bw.wides,
                        "no_balls": bw.no_balls,
                    }
                    for bw in bowl
                ],
                "fall_of_wickets": [
                    {
                        "wicket_number": f.wicket_number,
                        "score": f.team_score,
                        "over_label": f.over_label,
                        "batter": f.batter_name,
                        "dismissal": f.dismissal,
                    }
                    for f in fow
                ],
                "partnerships": [
                    {
                        "wickets_down": p.wickets_down,
                        "batter1": p.batter1_name,
                        "batter2": p.batter2_name,
                        "runs": p.runs,
                        "balls": p.balls,
                        "run_rate": float(p.run_rate),
                        "active": p.active,
                    }
                    for p in parts
                ],
            }
        )
    return {"match_id": str(match_id), "status": match.status, "innings": result_innings}


def create_match(db: Session, payload: CreateMatchRequest, actor: AuthenticatedUser) -> dict[str, Any]:
    home = db.scalar(select(Team).where(Team.code == payload.home_team_code.upper()))
    away = db.scalar(select(Team).where(Team.code == payload.away_team_code.upper()))
    if home is None or away is None:
        raise NotFoundError("One or both team codes were not found")
    match = Match(
        series_label=payload.series_label,
        format=payload.format,
        max_overs=payload.max_overs,
        home_team_id=home.id,
        away_team_id=away.id,
        venue_id=uuid.UUID(payload.venue_id) if payload.venue_id else None,
        toss_note=payload.toss_note,
        pitch_report=payload.pitch_report,
        weather=payload.weather,
        is_simulation=payload.is_simulation,
    )
    db.add(match)
    db.flush()
    db.add(
        Innings(
            match_id=match.id,
            innings_number=1,
            batting_team_id=home.id,
            bowling_team_id=away.id,
            striker_name="Opener 1",
            non_striker_name="Opener 2",
            current_bowler_name="Opening Bowler",
        )
    )
    record_audit_log(
        db,
        actor_id=actor.id,
        actor_label=actor.display_name,
        action="match.create",
        resource=f"match:{match.id}",
        new_state={"series_label": match.series_label, "format": match.format},
    )
    db.commit()
    db.refresh(match)
    return _serialize_match(db, match)


async def update_match(
    db: Session, match_id: uuid.UUID, payload: UpdateMatchRequest, actor: AuthenticatedUser
) -> dict[str, Any]:
    match = db.get(Match, match_id)
    if match is None:
        raise NotFoundError("Match not found")
    prev_status = match.status
    for field_name in ("status", "status_note", "toss_note", "pitch_report", "weather", "result_summary"):
        val = getattr(payload, field_name)
        if val is not None:
            setattr(match, field_name, val)

    broadcast_status = payload.status is not None and payload.status != prev_status
    if broadcast_status:
        match.last_sequence += 1
        db.add(
            MatchEvent(
                match_id=match.id,
                sequence_number=match.last_sequence,
                event_type="STATUS_CHANGED",
                payload={"status": match.status, "status_note": match.status_note},
            )
        )
    record_audit_log(
        db,
        actor_id=actor.id,
        actor_label=actor.display_name,
        action="match.update",
        resource=f"match:{match.id}",
        previous_state={"status": prev_status},
        new_state={"status": match.status},
    )
    db.commit()
    db.refresh(match)
    if broadcast_status:
        await connection_manager.broadcast_match(
            str(match.id),
            status_changed_event(str(match.id), match.last_sequence, match.status, match.status_note),
        )
    return _serialize_match(db, match)


def list_commentary(db: Session, match_id: uuid.UUID, limit: int = 50) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(Commentary)
        .where(Commentary.match_id == match_id)
        .order_by(Commentary.sequence_number.desc(), Commentary.created_at.desc())
        .limit(min(200, max(1, limit)))
    ).all()
    return [
        {
            "id": str(c.id),
            "innings_number": c.innings_number,
            "sequence": c.sequence_number,
            "over_label": c.over_label,
            "style": c.style,
            "language": c.language,
            "body": c.body,
            "tactical_note": c.tactical_note,
            "source": c.source,
            "created_at": c.created_at.isoformat() if c.created_at else None,
        }
        for c in rows
    ]


async def add_manual_commentary(
    db: Session, match_id: uuid.UUID, payload: ManualCommentaryRequest, actor: AuthenticatedUser
) -> dict[str, Any]:
    match = db.get(Match, match_id)
    if match is None:
        raise NotFoundError("Match not found")
    match.last_sequence += 1
    entry = Commentary(
        match_id=match.id,
        innings_number=payload.innings_number,
        sequence_number=match.last_sequence,
        over_label=payload.over_label,
        style=payload.style,
        language=payload.language,
        body=payload.body,
        tactical_note=payload.tactical_note,
        source="admin",
        author_id=actor.id,
    )
    db.add(entry)
    db.flush()
    item = {
        "id": str(entry.id),
        "innings_number": entry.innings_number,
        "sequence": entry.sequence_number,
        "over_label": entry.over_label,
        "style": entry.style,
        "language": entry.language,
        "body": entry.body,
        "tactical_note": entry.tactical_note,
        "source": entry.source,
        "created_at": entry.created_at.isoformat() if entry.created_at else None,
    }
    db.add(MatchEvent(match_id=match.id, sequence_number=match.last_sequence, event_type="COMMENTARY_ADDED", payload=item))
    db.commit()
    await connection_manager.broadcast_match(str(match.id), commentary_added_event(str(match.id), match.last_sequence, item))
    return item


def list_teams(db: Session) -> list[dict[str, Any]]:
    return [_serialize_team(t) for t in db.scalars(select(Team).order_by(Team.name.asc())).all() if t is not None]


def list_players(db: Session, team_code: Optional[str] = None, search: Optional[str] = None) -> list[dict[str, Any]]:
    stmt = select(Player).order_by(Player.runs.desc())
    if team_code:
        team = db.scalar(select(Team).where(Team.code == team_code.upper()))
        if team is not None:
            stmt = stmt.where(Player.team_id == team.id)
    if search:
        stmt = stmt.where(func.lower(Player.name).contains(search.strip().lower()))
    rows = db.scalars(stmt.limit(200)).all()
    return [
        {
            "id": str(p.id),
            "team_id": str(p.team_id) if p.team_id else None,
            "name": p.name,
            "role": p.role,
            "batting_style": p.batting_style,
            "bowling_style": p.bowling_style,
            "image_url": p.image_url,
            "matches_played": p.matches_played,
            "runs": p.runs,
            "balls_faced": p.balls_faced,
            "fours": p.fours,
            "sixes": p.sixes,
            "wickets": p.wickets,
            "legal_balls_bowled": p.legal_balls_bowled,
            "runs_conceded": p.runs_conceded,
        }
        for p in rows
    ]
