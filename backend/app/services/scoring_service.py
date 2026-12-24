"""Transactional live scoring, idempotency, auto-settlement, and event replay reconciliation."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser
from app.core.exceptions import ConflictError, NotFoundError
from app.database.models import (
    BattingScorecard,
    BowlingScorecard,
    Commentary,
    Delivery,
    FallOfWicket,
    Innings,
    Match,
    MatchEvent,
    PointsTransaction,
    Prediction,
    Profile,
)
from app.realtime.connection_manager import connection_manager
from app.realtime.match_events import ball_recorded_event, prediction_settled_event
from app.schemas.match import SubmitDeliveryRequest
from app.services.audit_service import record_audit_log
from app.services.cricket_engine import (
    InningsState,
    build_default_commentary,
    calculate_economy,
    calculate_strike_rate,
    format_overs,
    get_delivery_outcome,
    is_legal_delivery,
    reconstruct_innings_from_deliveries,
    score_prediction,
)


def _get_or_create_innings(db: Session, match: Match) -> Innings:
    innings = db.scalar(
        select(Innings)
        .where(Innings.match_id == match.id)
        .order_by(Innings.innings_number.desc())
        .limit(1)
    )
    if innings is not None:
        return innings

    innings = Innings(
        match_id=match.id,
        innings_number=1,
        batting_team_id=match.home_team_id,
        bowling_team_id=match.away_team_id,
        striker_name="Opener 1",
        non_striker_name="Opener 2",
        current_bowler_name="Opening Bowler",
    )
    db.add(innings)
    db.flush()
    return innings


def _ensure_bat_card(db: Session, innings_id: uuid.UUID, batter_name: str) -> BattingScorecard:
    card = db.scalar(
        select(BattingScorecard).where(
            BattingScorecard.innings_id == innings_id,
            BattingScorecard.batter_name == batter_name,
        )
    )
    if card is not None:
        return card
    count = db.scalar(select(func.count(BattingScorecard.id)).where(BattingScorecard.innings_id == innings_id)) or 0
    card = BattingScorecard(
        innings_id=innings_id,
        batter_name=batter_name,
        batting_order=int(count) + 1,
    )
    db.add(card)
    db.flush()
    return card


def _ensure_bowl_card(db: Session, innings_id: uuid.UUID, bowler_name: str) -> BowlingScorecard:
    card = db.scalar(
        select(BowlingScorecard).where(
            BowlingScorecard.innings_id == innings_id,
            BowlingScorecard.bowler_name == bowler_name,
        )
    )
    if card is not None:
        return card
    card = BowlingScorecard(innings_id=innings_id, bowler_name=bowler_name)
    db.add(card)
    db.flush()
    return card


def _settle_predictions_for_over(
    db: Session,
    match_id: uuid.UUID,
    innings_id: uuid.UUID,
    over_number: int,
) -> int:
    """Settle locked predictions for a completed over atomically using exact bucket rules."""
    actual_runs = db.scalar(
        select(func.coalesce(func.sum(Delivery.runs_off_bat + Delivery.extras), 0)).where(
            Delivery.innings_id == innings_id,
            Delivery.over_number == over_number - 1,
        )
    )
    over_runs = int(actual_runs or 0)

    preds = db.scalars(
        select(Prediction).where(
            Prediction.match_id == match_id,
            Prediction.over_number == over_number,
            Prediction.status == "LOCKED",
        )
    ).all()

    settled = 0
    now = datetime.now(timezone.utc)
    for pred in preds:
        result = score_prediction(pred.predicted_bucket, over_runs)
        pred.actual_runs = over_runs
        pred.actual_bucket = result["actual_bucket"]
        pred.points_awarded = result["points"]
        pred.status = result["status"]
        pred.settled_at = now
        settled += 1

        if result["points"] > 0:
            profile = db.get(Profile, pred.user_id)
            if profile is not None:
                profile.points_balance += result["points"]
                profile.total_earned += result["points"]
                if result["status"] == "CORRECT":
                    profile.winning_streak += 1
                else:
                    profile.winning_streak = 0
                idemp_key = f"pred-settle:{pred.id}"
                existing_tx = db.scalar(
                    select(PointsTransaction.id).where(PointsTransaction.idempotency_key == idemp_key)
                )
                if existing_tx is None:
                    db.add(
                        PointsTransaction(
                            user_id=pred.user_id,
                            tx_type="earn",
                            points=result["points"],
                            reason=f"Over {over_number} prediction ({result['status'].lower()})",
                            verification_status="verified",
                            idempotency_key=idemp_key,
                        )
                    )
    return settled


async def submit_delivery(
    db: Session,
    match_id: uuid.UUID,
    payload: SubmitDeliveryRequest,
    actor: AuthenticatedUser,
) -> dict[str, Any]:
    match = db.get(Match, match_id)
    if match is None:
        raise NotFoundError("Match not found")

    # Idempotency guard for retrying admin/scorer clients.
    if payload.client_idempotency_key:
        dup = db.scalar(
            select(Delivery).where(
                Delivery.match_id == match_id,
                Delivery.client_idempotency_key == payload.client_idempotency_key,
            )
        )
        if dup is not None:
            return {
                "duplicate": True,
                "delivery_id": str(dup.id),
                "sequence": dup.sequence_number,
                "over_label": dup.over_label,
                "outcome": dup.outcome,
            }

    innings = _get_or_create_innings(db, match)
    if innings.is_completed:
        raise ConflictError("Current innings is already completed")

    legal = is_legal_delivery(payload.extra_type)
    clean_runs = payload.runs_off_bat
    default_extra = 1 if payload.extra_type in ("wide", "no-ball") else 0
    clean_extras = default_extra if payload.extras is None else payload.extras
    total_runs = clean_runs + clean_extras

    over_number = innings.legal_balls // 6
    ball_in_over = (innings.legal_balls % 6) + (1 if legal else 0)
    over_label = f"{over_number}.{min(6, max(1, ball_in_over))}"

    match.last_sequence += 1
    seq = match.last_sequence
    outcome = get_delivery_outcome(clean_runs, payload.extra_type, payload.is_wicket)

    striker = innings.striker_name or "Opener 1"
    non_striker = innings.non_striker_name or "Opener 2"
    bowler_name = innings.current_bowler_name or "Opening Bowler"

    # Update batting scorecard
    bat_card = _ensure_bat_card(db, innings.id, striker)
    if payload.extra_type != "wide":
        bat_card.balls += 1
    bat_card.runs += clean_runs
    if clean_runs == 4:
        bat_card.fours += 1
    if clean_runs == 6:
        bat_card.sixes += 1
    bat_card.strike_rate = calculate_strike_rate(bat_card.runs, bat_card.balls)

    # Update bowling scorecard
    bowl_card = _ensure_bowl_card(db, innings.id, bowler_name)
    if legal:
        bowl_card.legal_balls += 1
    if payload.extra_type not in ("bye", "leg-bye", "penalty"):
        bowl_card.runs += total_runs
    if payload.extra_type == "wide":
        bowl_card.wides += 1
    if payload.extra_type == "no-ball":
        bowl_card.no_balls += 1
    if payload.is_wicket and payload.dismissal_type != "run-out":
        bowl_card.wickets += 1
    bowl_card.overs_label = format_overs(bowl_card.legal_balls)
    bowl_card.economy = calculate_economy(bowl_card.runs, bowl_card.legal_balls)

    # Update innings totals
    innings.total_runs += total_runs
    innings.extras_total += clean_extras
    if legal:
        innings.legal_balls += 1
    if payload.extra_type == "wide":
        innings.extras_wides += clean_extras
    elif payload.extra_type == "no-ball":
        innings.extras_no_balls += clean_extras
    elif payload.extra_type == "bye":
        innings.extras_byes += clean_extras
    elif payload.extra_type == "leg-bye":
        innings.extras_leg_byes += clean_extras
    elif payload.extra_type == "penalty":
        innings.extras_penalty += clean_extras

    delivery = Delivery(
        match_id=match.id,
        innings_id=innings.id,
        sequence_number=seq,
        client_idempotency_key=payload.client_idempotency_key,
        over_number=over_number,
        ball_in_over=max(1, ball_in_over),
        over_label=over_label,
        batter_name=striker,
        non_striker_name=non_striker,
        bowler_name=bowler_name,
        runs_off_bat=clean_runs,
        extras=clean_extras,
        extra_type=payload.extra_type,
        is_legal=legal,
        is_wicket=payload.is_wicket,
        dismissal_type=payload.dismissal_type,
        dismissed_batter=payload.dismissed_batter,
        outcome=outcome,
        speed_kmh=payload.speed_kmh,
        line=payload.line,
        length=payload.length,
        shot_zone=payload.shot_zone,
        shot_distance=payload.shot_distance,
        shot_type=payload.shot_type,
        variation=payload.variation,
        recorded_by=actor.id,
    )
    db.add(delivery)
    db.flush()

    if payload.is_wicket:
        innings.wickets = min(10, innings.wickets + 1)
        out_name = payload.dismissed_batter or striker
        out_card = _ensure_bat_card(db, innings.id, out_name)
        out_card.is_out = True
        out_card.on_strike = False
        out_card.dismissal = f"{payload.dismissal_type or 'caught'} b {bowler_name}"
        db.add(
            FallOfWicket(
                innings_id=innings.id,
                wicket_number=innings.wickets,
                team_score=innings.total_runs,
                over_label=over_label,
                batter_name=out_name,
                dismissal=out_card.dismissal,
            )
        )
        if innings.wickets < 10:
            incoming = payload.next_batter or f"Batter {innings.wickets + 2}"
            _ensure_bat_card(db, innings.id, incoming)
            if out_name == innings.striker_name:
                innings.striker_name = incoming
            else:
                innings.non_striker_name = incoming

    running_runs = clean_extras if payload.extra_type in ("bye", "leg-bye") else clean_runs
    if not payload.is_wicket and running_runs % 2 == 1:
        innings.striker_name, innings.non_striker_name = innings.non_striker_name, innings.striker_name

    over_completed = legal and innings.legal_balls % 6 == 0
    if over_completed:
        innings.striker_name, innings.non_striker_name = innings.non_striker_name, innings.striker_name

    if match.target is not None and innings.total_runs >= match.target:
        innings.is_completed = True
        match.status = "COMPLETED"
        match.result_summary = f"Target {match.target} chased in {format_overs(innings.legal_balls)} overs."
    elif innings.wickets >= 10 or innings.legal_balls >= match.max_overs * 6:
        innings.is_completed = True
        match.status = "INNINGS_BREAK" if innings.innings_number == 1 else "COMPLETED"
    elif match.status == "UPCOMING":
        match.status = "LIVE"

    comm_text = payload.commentary or build_default_commentary(
        bowler_name,
        striker,
        clean_runs,
        payload.extra_type,
        clean_extras,
        payload.is_wicket,
        payload.dismissal_type,
    )
    comm = Commentary(
        match_id=match.id,
        innings_number=innings.innings_number,
        delivery_id=delivery.id,
        sequence_number=seq,
        over_label=over_label,
        body=comm_text,
        tactical_note=payload.tactical_note,
        source="admin" if payload.commentary else "template",
        author_id=actor.id,
    )
    db.add(comm)

    event_payload: dict[str, Any] = {
        "delivery_id": str(delivery.id),
        "sequence": seq,
        "over_label": over_label,
        "batter": striker,
        "bowler": bowler_name,
        "runs_off_bat": clean_runs,
        "extras": clean_extras,
        "extra_type": payload.extra_type,
        "is_legal": legal,
        "is_wicket": payload.is_wicket,
        "outcome": outcome,
        "commentary": comm_text,
        "score": f"{innings.total_runs}/{innings.wickets}",
        "overs": format_overs(innings.legal_balls),
        "status": match.status,
    }
    db.add(MatchEvent(match_id=match.id, sequence_number=seq, event_type="BALL_RECORDED", payload=event_payload))

    settled_count = 0
    if over_completed:
        settled_count = _settle_predictions_for_over(db, match.id, innings.id, over_number + 1)

    record_audit_log(
        db,
        actor_id=actor.id,
        actor_label=actor.display_name,
        action="scoring.delivery",
        resource=f"match:{match.id}",
        new_state={"seq": seq, "over": over_label, "outcome": outcome},
    )

    db.commit()

    await connection_manager.broadcast_match(str(match.id), ball_recorded_event(str(match.id), seq, event_payload))
    if over_completed and settled_count > 0:
        await connection_manager.broadcast_match(
            str(match.id),
            prediction_settled_event(str(match.id), seq, over_number + 1, settled_count),
        )

    return {**event_payload, "duplicate": False, "predictions_settled": settled_count}


def reconcile_match_score(db: Session, match_id: uuid.UUID, innings_number: Optional[int] = None) -> dict[str, Any]:
    """Recompute innings state strictly from ordered delivery history and report any drift."""
    match = db.get(Match, match_id)
    if match is None:
        raise NotFoundError("Match not found")

    stmt = select(Innings).where(Innings.match_id == match_id)
    if innings_number is not None:
        stmt = stmt.where(Innings.innings_number == innings_number)
    else:
        stmt = stmt.order_by(Innings.innings_number.desc()).limit(1)
    innings = db.scalar(stmt)
    if innings is None:
        raise NotFoundError("Innings not found")

    deliveries = db.scalars(
        select(Delivery)
        .where(Delivery.innings_id == innings.id)
        .order_by(Delivery.sequence_number.asc())
    ).all()

    first_bat = deliveries[0].batter_name if deliveries else innings.striker_name
    first_non = deliveries[0].non_striker_name if deliveries else innings.non_striker_name
    first_bowl = deliveries[0].bowler_name if deliveries else innings.current_bowler_name

    initial = InningsState(
        match_id=str(match_id),
        innings=innings.innings_number,
        max_overs=match.max_overs,
        target=innings.target,
        striker=first_bat,
        non_striker=first_non,
        current_bowler=first_bowl,
    )
    replay = reconstruct_innings_from_deliveries(
        initial,
        [
            {
                "sequence": d.sequence_number,
                "runs_off_bat": d.runs_off_bat,
                "extras": d.extras,
                "extra_type": d.extra_type,
                "is_wicket": d.is_wicket,
                "dismissal_type": d.dismissal_type,
                "dismissed_batter": d.dismissed_batter,
            }
            for d in deliveries
        ],
    )

    drift = (
        replay.total_runs != innings.total_runs
        or replay.wickets != innings.wickets
        or replay.legal_balls != innings.legal_balls
    )
    return {
        "match_id": str(match_id),
        "innings_number": innings.innings_number,
        "deliveries_replayed": len(deliveries),
        "stored": {
            "runs": innings.total_runs,
            "wickets": innings.wickets,
            "overs": format_overs(innings.legal_balls),
        },
        "recomputed": {
            "runs": replay.total_runs,
            "wickets": replay.wickets,
            "overs": format_overs(replay.legal_balls),
        },
        "drift_detected": drift,
    }
