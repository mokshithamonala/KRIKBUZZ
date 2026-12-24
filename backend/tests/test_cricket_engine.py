"""Pytest suite covering deterministic cricket scoring, extras, predictions, and replay."""

from __future__ import annotations

from app.services.cricket_engine import (
    InningsState,
    apply_delivery,
    calculate_economy,
    calculate_strike_rate,
    format_overs,
    reconstruct_innings_from_deliveries,
    score_prediction,
)


def test_overs_and_rates():
    assert format_overs(0) == "0.0"
    assert format_overs(6) == "1.0"
    assert format_overs(14) == "2.2"
    assert calculate_strike_rate(50, 25) == 200.0
    assert calculate_economy(24, 24) == 6.0


def test_prediction_bucket_rules():
    assert score_prediction("0-5", 4) == {"actual_bucket": "0-5", "points": 10, "status": "CORRECT"}
    assert score_prediction("0-5", 7) == {"actual_bucket": "6-10", "points": 3, "status": "ADJACENT"}
    assert score_prediction("0-5", 15) == {"actual_bucket": "11+", "points": 0, "status": "INCORRECT"}


def test_wides_noballs_wicket_and_replay():
    state = InningsState(match_id="m1", striker="A", non_striker="B", current_bowler="Bowler X")
    apply_delivery(state, extra_type="wide")
    apply_delivery(state, runs_off_bat=4)
    apply_delivery(state, runs_off_bat=1)
    apply_delivery(state, is_wicket=True, dismissal_type="bowled", next_batter="C")
    assert state.total_runs == 6
    assert state.legal_balls == 3
    assert state.wickets == 1
    assert state.extras_wides == 1

    replayed = reconstruct_innings_from_deliveries(
        InningsState(match_id="m1", striker="A", non_striker="B", current_bowler="Bowler X"),
        state.events,
    )
    assert replayed.total_runs == state.total_runs
    assert replayed.wickets == state.wickets
    assert replayed.legal_balls == state.legal_balls
