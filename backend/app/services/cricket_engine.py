"""Deterministic Python port of `src/lib/cricket-engine.ts`.

Shared across live scoring, match simulator, event replay reconciliation,
prediction bucket settlement, pressure breakdown, and commentary templates.
Zero external dependencies so this module runs identically in FastAPI and unit tests.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Literal, Optional

PREDICTION_BUCKETS: tuple[str, ...] = ("0-5", "6-10", "11+")
ExtraType = Literal["none", "wide", "no-ball", "bye", "leg-bye", "penalty"]


def format_overs(legal_balls: int) -> str:
    safe_balls = max(0, int(legal_balls))
    return f"{safe_balls // 6}.{safe_balls % 6}"


def overs_to_legal_balls(overs_label: str) -> int:
    parts = overs_label.split(".")
    ov = int(parts[0]) if parts and parts[0].isdigit() else 0
    ball = int(parts[1]) if len(parts) > 1 and parts[1].isdigit() else 0
    return ov * 6 + min(5, max(0, ball))


def is_legal_delivery(extra_type: str) -> bool:
    return extra_type not in ("wide", "no-ball")


def calculate_strike_rate(runs: int, balls: int) -> float:
    if balls <= 0:
        return 0.0
    return round((runs / balls) * 100.0, 2)


def calculate_economy(runs: int, legal_balls: int) -> float:
    if legal_balls <= 0:
        return 0.0
    return round((runs / legal_balls) * 6.0, 2)


def calculate_run_rate(runs: int, legal_balls: int) -> float:
    if legal_balls <= 0:
        return 0.0
    return round((runs / legal_balls) * 6.0, 2)


def calculate_required_run_rate(
    target: Optional[int], current_runs: int, legal_balls: int, max_overs: int
) -> Optional[float]:
    if target is None:
        return None
    remaining_runs = max(0, target - current_runs)
    remaining_balls = max(0, max_overs * 6 - legal_balls)
    if remaining_runs == 0:
        return 0.0
    if remaining_balls == 0:
        return None
    return round((remaining_runs / remaining_balls) * 6.0, 2)


def get_delivery_outcome(
    runs_off_bat: int, extra_type: str = "none", is_wicket: bool = False
) -> str:
    if is_wicket:
        return "W"
    if extra_type == "wide":
        return "WD"
    if extra_type == "no-ball":
        return "NB"
    if extra_type == "bye":
        return "B"
    if extra_type == "leg-bye":
        return "LB"
    if runs_off_bat in (1, 2, 3, 4, 6):
        return str(runs_off_bat)
    return "dot"


def runs_to_bucket(runs: int) -> str:
    if runs <= 5:
        return "0-5"
    if runs <= 10:
        return "6-10"
    return "11+"


def score_prediction(predicted_bucket: str, actual_runs: int) -> dict[str, Any]:
    """Exact rule engine: 10 pts exact, 3 pts adjacent, 0 pts non-adjacent."""
    actual_bucket = runs_to_bucket(actual_runs)
    if predicted_bucket == actual_bucket:
        return {"actual_bucket": actual_bucket, "points": 10, "status": "CORRECT"}
    p_idx = PREDICTION_BUCKETS.index(predicted_bucket)
    a_idx = PREDICTION_BUCKETS.index(actual_bucket)
    if abs(p_idx - a_idx) == 1:
        return {"actual_bucket": actual_bucket, "points": 3, "status": "ADJACENT"}
    return {"actual_bucket": actual_bucket, "points": 0, "status": "INCORRECT"}


def build_default_commentary(
    bowler: str,
    batter: str,
    runs_off_bat: int,
    extra_type: str,
    extras: int,
    is_wicket: bool,
    dismissal_type: Optional[str] = None,
) -> str:
    if is_wicket:
        return f"{bowler} to {batter}, OUT! ({dismissal_type or 'caught'}) Big breakthrough."
    if extra_type == "wide":
        return f"{bowler} to {batter}, wide ball (+{extras})."
    if extra_type == "no-ball":
        return f"{bowler} to {batter}, no-ball (+{extras + runs_off_bat}). Free hit next."
    if extra_type == "bye":
        return f"{bowler} to {batter}, {extras} bye(s)."
    if extra_type == "leg-bye":
        return f"{bowler} to {batter}, {extras} leg-bye(s)."
    if runs_off_bat == 6:
        return f"{bowler} to {batter}, SIX! Launched cleanly over the rope."
    if runs_off_bat == 4:
        return f"{bowler} to {batter}, FOUR! Pierces the field cleanly."
    if runs_off_bat == 0:
        return f"{bowler} to {batter}, dot ball. Tight line and length."
    suffix = "" if runs_off_bat == 1 else "s"
    return f"{bowler} to {batter}, {runs_off_bat} run{suffix}."


def merge_ordered_events(
    existing: list[dict[str, Any]], incoming: list[dict[str, Any]]
) -> dict[str, Any]:
    """Deduplicate by sequence number and return ascending ordered events."""
    by_seq: dict[int, dict[str, Any]] = {int(e["sequence"]): e for e in existing}
    added = 0
    for evt in incoming:
        seq = int(evt["sequence"])
        if seq not in by_seq:
            by_seq[seq] = evt
            added += 1
    ordered = [by_seq[k] for k in sorted(by_seq.keys())]
    last_seq = int(ordered[-1]["sequence"]) if ordered else 0
    return {"events": ordered, "added_count": added, "last_sequence": last_seq}


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def compute_pressure_breakdown(
    target: Optional[int],
    runs: int,
    wickets: int,
    legal_balls: int,
    max_overs: int,
    last_12_balls_runs: int,
    partnership_runs: int,
) -> dict[str, Any]:
    crr = calculate_run_rate(runs, legal_balls)
    rrr = calculate_required_run_rate(target, runs, legal_balls, max_overs)
    eff_rrr = crr if rrr is None else rrr
    rrr_delta = eff_rrr - crr
    rrr_pressure = int(_clamp(round(50 + rrr_delta * 11), 10, 96))
    wicket_pressure = int(_clamp(round(wickets * 11.5), 5, 95))
    scoring_pressure = int(_clamp(round(80 - last_12_balls_runs * 2.2), 12, 94))
    partnership_stability = int(_clamp(round(25 + partnership_runs * 1.15), 15, 95))
    batting_pressure = int(
        _clamp(round(rrr_pressure * 0.45 + wicket_pressure * 0.30 + scoring_pressure * 0.25), 10, 98)
    )
    bowling_pressure = int(
        _clamp(100 - batting_pressure + round((partnership_stability - 50) * 0.25), 8, 96)
    )
    return {
        "batting_pressure": batting_pressure,
        "bowling_pressure": bowling_pressure,
        "rrr_pressure": rrr_pressure,
        "scoring_pressure": scoring_pressure,
        "wicket_pressure": wicket_pressure,
        "partnership_stability": partnership_stability,
        "factors": [
            f"Required rate {eff_rrr:.2f} vs current rate {crr:.2f} (gap {rrr_delta:+.2f}).",
            f"{wickets} wicket(s) down with {max(0, max_overs * 6 - legal_balls)} legal balls remaining.",
            f"{last_12_balls_runs} runs scored in the last 12 legal deliveries.",
            f"Active partnership of {partnership_runs} runs offsets wicket pressure.",
        ],
    }


@dataclass
class InningsState:
    match_id: str
    innings: int = 1
    max_overs: int = 20
    target: Optional[int] = None
    status: str = "LIVE"
    total_runs: int = 0
    wickets: int = 0
    legal_balls: int = 0
    extras_total: int = 0
    extras_wides: int = 0
    extras_no_balls: int = 0
    extras_byes: int = 0
    extras_leg_byes: int = 0
    extras_penalty: int = 0
    striker: str = "Batter 1"
    non_striker: str = "Batter 2"
    current_bowler: str = "Bowler 1"
    sequence: int = 0
    current_over_balls: list[str] = field(default_factory=list)
    batters: dict[str, dict[str, Any]] = field(default_factory=dict)
    bowlers: dict[str, dict[str, Any]] = field(default_factory=dict)
    fall_of_wickets: list[dict[str, Any]] = field(default_factory=list)
    over_totals: list[int] = field(default_factory=list)
    events: list[dict[str, Any]] = field(default_factory=list)


def _ensure_batter(state: InningsState, name: str) -> dict[str, Any]:
    if name not in state.batters:
        state.batters[name] = {
            "name": name,
            "runs": 0,
            "balls": 0,
            "fours": 0,
            "sixes": 0,
            "strike_rate": 0.0,
            "dismissal": "not out",
            "is_out": False,
            "on_strike": False,
        }
    return state.batters[name]


def _ensure_bowler(state: InningsState, name: str) -> dict[str, Any]:
    if name not in state.bowlers:
        state.bowlers[name] = {
            "name": name,
            "legal_balls": 0,
            "overs": "0.0",
            "maidens": 0,
            "runs": 0,
            "wickets": 0,
            "economy": 0.0,
            "wides": 0,
            "no_balls": 0,
        }
    return state.bowlers[name]


def apply_delivery(
    state: InningsState,
    *,
    runs_off_bat: int = 0,
    extras: Optional[int] = None,
    extra_type: str = "none",
    is_wicket: bool = False,
    dismissal_type: Optional[str] = None,
    dismissed_batter: Optional[str] = None,
    next_batter: Optional[str] = None,
    commentary: Optional[str] = None,
    tactical_note: Optional[str] = None,
    timestamp: Optional[str] = None,
) -> dict[str, Any]:
    """Apply a single delivery deterministically, mutating `state` and returning the emitted event."""
    legal = is_legal_delivery(extra_type)
    clean_runs = max(0, int(runs_off_bat))
    default_extra = 1 if extra_type in ("wide", "no-ball") else 0
    clean_extras = max(0, int(default_extra if extras is None else extras))
    total_delivery_runs = clean_runs + clean_extras

    over = state.legal_balls // 6
    ball_in_over = (state.legal_balls % 6) + (1 if legal else 0)
    over_label = f"{over}.{min(6, 1 if ball_in_over == 0 else ball_in_over)}"
    state.legal_balls += 1 if legal else 0
    state.sequence += 1
    outcome = get_delivery_outcome(clean_runs, extra_type, is_wicket)

    batter = _ensure_batter(state, state.striker)
    if extra_type != "wide":
        batter["balls"] += 1
    batter["runs"] += clean_runs
    if clean_runs == 4:
        batter["fours"] += 1
    if clean_runs == 6:
        batter["sixes"] += 1
    batter["strike_rate"] = calculate_strike_rate(batter["runs"], batter["balls"])

    bowler = _ensure_bowler(state, state.current_bowler)
    if legal:
        bowler["legal_balls"] += 1
    if extra_type not in ("bye", "leg-bye", "penalty"):
        bowler["runs"] += total_delivery_runs
    if extra_type == "wide":
        bowler["wides"] += 1
    if extra_type == "no-ball":
        bowler["no_balls"] += 1
    if is_wicket and dismissal_type != "run-out":
        bowler["wickets"] += 1
    bowler["overs"] = format_overs(bowler["legal_balls"])
    bowler["economy"] = calculate_economy(bowler["runs"], bowler["legal_balls"])

    state.total_runs += total_delivery_runs
    state.extras_total += clean_extras
    if extra_type == "wide":
        state.extras_wides += clean_extras
    elif extra_type == "no-ball":
        state.extras_no_balls += clean_extras
    elif extra_type == "bye":
        state.extras_byes += clean_extras
    elif extra_type == "leg-bye":
        state.extras_leg_byes += clean_extras
    elif extra_type == "penalty":
        state.extras_penalty += clean_extras

    if is_wicket:
        state.wickets = min(10, state.wickets + 1)
        out_name = dismissed_batter or state.striker
        out_stat = _ensure_batter(state, out_name)
        out_stat["is_out"] = True
        out_stat["on_strike"] = False
        out_stat["dismissal"] = f"{dismissal_type or 'caught'} b {state.current_bowler}"
        state.fall_of_wickets.append(
            {
                "wicket_number": state.wickets,
                "score": state.total_runs,
                "over_label": over_label,
                "batter": out_name,
                "dismissal": out_stat["dismissal"],
            }
        )
        if state.wickets < 10:
            incoming = next_batter or f"Batter {state.wickets + 2}"
            _ensure_batter(state, incoming)
            if out_name == state.striker:
                state.striker = incoming
            else:
                state.non_striker = incoming

    running_runs = clean_extras if extra_type in ("bye", "leg-bye") else clean_runs
    if not is_wicket and running_runs % 2 == 1:
        state.striker, state.non_striker = state.non_striker, state.striker

    token = _format_ball_token(outcome, total_delivery_runs)
    state.current_over_balls.append(token)
    while len(state.over_totals) <= over:
        state.over_totals.append(0)
    state.over_totals[over] += total_delivery_runs

    over_completed = legal and state.legal_balls % 6 == 0
    if over_completed:
        state.striker, state.non_striker = state.non_striker, state.striker
        state.current_over_balls = []

    for name, bstat in state.batters.items():
        bstat["on_strike"] = name == state.striker

    if state.target is not None and state.total_runs >= state.target:
        state.status = "COMPLETED"
    elif state.wickets >= 10 or state.legal_balls >= state.max_overs * 6:
        state.status = "INNINGS_BREAK" if state.innings == 1 else "COMPLETED"

    text = commentary or build_default_commentary(
        bowler["name"],
        batter["name"],
        clean_runs,
        extra_type,
        clean_extras,
        is_wicket,
        dismissal_type,
    )
    event = {
        "event_id": f"{state.match_id}-seq-{state.sequence}",
        "match_id": state.match_id,
        "sequence": state.sequence,
        "innings": state.innings,
        "over": over,
        "ball_in_over": max(1, ball_in_over),
        "over_label": over_label,
        "batter": batter["name"],
        "bowler": bowler["name"],
        "runs_off_bat": clean_runs,
        "extras": clean_extras,
        "extra_type": extra_type,
        "is_legal": legal,
        "is_wicket": is_wicket,
        "dismissal_type": dismissal_type,
        "outcome": outcome,
        "commentary": text,
        "tactical_note": tactical_note,
        "timestamp": timestamp or datetime.now(timezone.utc).isoformat(),
    }
    state.events.append(event)
    return event


def _format_ball_token(outcome: str, total_runs: int) -> str:
    if outcome == "W":
        return "W"
    if outcome == "WD":
        return f"Wd+{total_runs - 1}" if total_runs > 1 else "Wd"
    if outcome == "NB":
        return f"Nb+{total_runs - 1}" if total_runs > 1 else "Nb"
    if outcome == "B":
        return f"B{total_runs}"
    if outcome == "LB":
        return f"Lb{total_runs}"
    if outcome == "dot":
        return "0"
    return outcome


def reconstruct_innings_from_deliveries(
    initial: InningsState, deliveries: list[dict[str, Any]]
) -> InningsState:
    """Reconcile an innings strictly from its ordered delivery event history."""
    ordered = sorted(deliveries, key=lambda d: int(d.get("sequence", 0)))
    state = InningsState(
        match_id=initial.match_id,
        innings=initial.innings,
        max_overs=initial.max_overs,
        target=initial.target,
        status="LIVE",
        striker=initial.striker,
        non_striker=initial.non_striker,
        current_bowler=initial.current_bowler,
    )
    for d in ordered:
        apply_delivery(
            state,
            runs_off_bat=int(d.get("runs_off_bat", 0)),
            extras=d.get("extras"),
            extra_type=str(d.get("extra_type", "none")),
            is_wicket=bool(d.get("is_wicket", False)),
            dismissal_type=d.get("dismissal_type"),
            dismissed_batter=d.get("dismissed_batter"),
            next_batter=d.get("next_batter"),
            commentary=d.get("commentary"),
            tactical_note=d.get("tactical_note"),
            timestamp=d.get("timestamp"),
        )
    return state
