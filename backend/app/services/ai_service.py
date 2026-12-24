"""Grounded Ask-the-Match AI service built strictly on verified database facts."""

from __future__ import annotations

import uuid
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser
from app.database.models import AIUsageLog, Commentary, Innings, Match, Team
from app.integrations.llm_provider import generate_grounded_answer
from app.schemas.match import AIAskRequest, AIAskResponse
from app.services.cricket_engine import calculate_required_run_rate, calculate_run_rate, format_overs


def _gather_verified_facts(db: Session, match_id: Optional[str]) -> tuple[list[str], Optional[uuid.UUID]]:
    if not match_id:
        return [], None
    try:
        parsed_id = uuid.UUID(match_id)
    except ValueError:
        return [], None
    match = db.get(Match, parsed_id)
    if match is None:
        return [], None

    home = db.get(Team, match.home_team_id)
    away = db.get(Team, match.away_team_id)
    facts = [
        f"Match: {home.code if home else 'HOME'} vs {away.code if away else 'AWAY'} ({match.series_label}, {match.format}).",
        f"Status: {match.status}" + (f" — {match.status_note}" if match.status_note else "."),
    ]
    if match.toss_note:
        facts.append(f"Toss: {match.toss_note}")
    latest_inn = db.scalar(
        select(Innings).where(Innings.match_id == parsed_id).order_by(Innings.innings_number.desc()).limit(1)
    )
    if latest_inn is not None:
        crr = calculate_run_rate(latest_inn.total_runs, latest_inn.legal_balls)
        rrr = calculate_required_run_rate(match.target, latest_inn.total_runs, latest_inn.legal_balls, match.max_overs)
        facts.append(
            f"Current score: {latest_inn.total_runs}/{latest_inn.wickets} in {format_overs(latest_inn.legal_balls)} overs (CRR {crr:.2f})."
        )
        if match.target is not None:
            facts.append(f"Target: {match.target}" + (f" (RRR {rrr:.2f})." if rrr is not None else "."))
        if latest_inn.striker_name or latest_inn.current_bowler_name:
            facts.append(f"Active duel: {latest_inn.striker_name} facing {latest_inn.current_bowler_name}.")
    recent_comm = db.scalars(
        select(Commentary.body)
        .where(Commentary.match_id == parsed_id)
        .order_by(Commentary.sequence_number.desc())
        .limit(2)
    ).all()
    for line in recent_comm:
        facts.append(f"Recent event: {line}")
    return facts, parsed_id


async def ask_match_ai(
    db: Session,
    payload: AIAskRequest,
    user: Optional[AuthenticatedUser],
) -> AIAskResponse:
    verified_facts, parsed_match_id = _gather_verified_facts(db, payload.match_id)
    llm_res = await generate_grounded_answer(
        question=payload.question,
        level=payload.level,
        language=payload.language,
        verified_facts=verified_facts,
    )
    log = AIUsageLog(
        user_id=user.id if user else None,
        match_id=parsed_match_id,
        question=payload.question,
        provider=llm_res["provider"],
        model=llm_res["model"],
        status="ok" if llm_res["grounded"] else "fallback",
        grounded=llm_res["grounded"],
        latency_ms=llm_res["latency_ms"],
        tokens_used=llm_res["tokens_used"],
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    return AIAskResponse(
        id=str(log.id),
        answer=llm_res["answer"],
        verified_facts=verified_facts,
        tactical_interpretation=llm_res["tactical_interpretation"],
        follow_ups=[
            "Summarize the last over",
            "Explain the current run-rate pressure",
            "What happened at the toss?",
        ],
        grounded=llm_res["grounded"],
        provider=llm_res["provider"],
        model=llm_res["model"],
        latency_ms=llm_res["latency_ms"],
        tokens_used=llm_res["tokens_used"],
    )
