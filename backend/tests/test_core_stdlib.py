"""Zero-dependency stdlib unittest suite runnable in environments without pip/pytest."""

from __future__ import annotations

import pathlib
import sys
import time
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.security import Role, has_required_role, sanitize_url, sign_hs256_jwt, verify_hs256_jwt
from app.services.cricket_engine import (
    InningsState,
    apply_delivery,
    calculate_economy,
    calculate_required_run_rate,
    calculate_strike_rate,
    compute_pressure_breakdown,
    format_overs,
    merge_ordered_events,
    reconstruct_innings_from_deliveries,
    score_prediction,
)


class TestCricketEngineCore(unittest.TestCase):
    def test_overs_and_rates(self) -> None:
        self.assertEqual(format_overs(0), "0.0")
        self.assertEqual(format_overs(6), "1.0")
        self.assertEqual(format_overs(15), "2.3")
        self.assertEqual(calculate_strike_rate(60, 30), 200.0)
        self.assertEqual(calculate_strike_rate(10, 0), 0.0)
        self.assertEqual(calculate_economy(36, 24), 9.0)
        self.assertEqual(calculate_required_run_rate(180, 120, 90, 20), 12.0)

    def test_prediction_scoring(self) -> None:
        self.assertEqual(score_prediction("0-5", 5)["points"], 10)
        self.assertEqual(score_prediction("6-10", 8)["status"], "CORRECT")
        self.assertEqual(score_prediction("0-5", 6)["points"], 3)
        self.assertEqual(score_prediction("6-10", 12)["status"], "ADJACENT")
        self.assertEqual(score_prediction("0-5", 14)["points"], 0)
        self.assertEqual(score_prediction("11+", 2)["status"], "INCORRECT")

    def test_extras_rotation_and_wicket_replay(self) -> None:
        state = InningsState(match_id="match-1", striker="Sharma", non_striker="Gill", current_bowler="Starc")
        apply_delivery(state, extra_type="wide")
        apply_delivery(state, extra_type="no-ball", runs_off_bat=2)
        apply_delivery(state, runs_off_bat=1)
        # Single rotated strike -> Gill now on strike
        self.assertEqual(state.striker, "Gill")
        apply_delivery(state, runs_off_bat=6)
        apply_delivery(state, is_wicket=True, dismissal_type="caught", next_batter="Kohli")
        self.assertEqual(state.total_runs, 11)
        self.assertEqual(state.extras_total, 2)
        self.assertEqual(state.legal_balls, 3)
        self.assertEqual(state.wickets, 1)
        self.assertEqual(state.striker, "Kohli")

        replay = reconstruct_innings_from_deliveries(
            InningsState(match_id="match-1", striker="Sharma", non_striker="Gill", current_bowler="Starc"),
            state.events,
        )
        self.assertEqual(replay.total_runs, state.total_runs)
        self.assertEqual(replay.wickets, state.wickets)
        self.assertEqual(replay.legal_balls, state.legal_balls)
        self.assertEqual(replay.extras_wides, 1)
        self.assertEqual(replay.extras_no_balls, 1)

    def test_merge_ordered_events_deduplicates(self) -> None:
        merged = merge_ordered_events(
            [{"sequence": 1}, {"sequence": 3}],
            [{"sequence": 3}, {"sequence": 2}, {"sequence": 4}],
        )
        self.assertEqual([e["sequence"] for e in merged["events"]], [1, 2, 3, 4])
        self.assertEqual(merged["added_count"], 2)
        self.assertEqual(merged["last_sequence"], 4)

    def test_pressure_breakdown_bounds(self) -> None:
        res = compute_pressure_breakdown(190, 120, 4, 84, 20, 10, 35)
        self.assertGreaterEqual(res["batting_pressure"], 10)
        self.assertLessEqual(res["batting_pressure"], 98)
        self.assertEqual(len(res["factors"]), 4)


class TestSecurityCore(unittest.TestCase):
    def test_rbac_hierarchy(self) -> None:
        self.assertTrue(has_required_role(["USER"], Role.USER))
        self.assertFalse(has_required_role(["USER"], Role.ADMIN))
        self.assertFalse(has_required_role(["MODERATOR"], Role.ADMIN))
        self.assertTrue(has_required_role(["ADMIN"], Role.MODERATOR))
        self.assertTrue(has_required_role(["SUPER_ADMIN"], Role.SUPER_ADMIN))

    def test_hs256_jwt_verification(self) -> None:
        secret = "unit-test-secret-key"
        now = int(time.time())
        token = sign_hs256_jwt({"sub": "00000000-0000-0000-0000-000000000001", "aud": "authenticated", "exp": now + 60}, secret)
        claims = verify_hs256_jwt(token, secret, audience="authenticated")
        self.assertEqual(claims["sub"], "00000000-0000-0000-0000-000000000001")

        # Tampered signature fails
        parts = token.split(".")
        tampered = f"{parts[0]}.{parts[1]}.{'A' * len(parts[2])}"
        with self.assertRaises(ValueError):
            verify_hs256_jwt(tampered, secret, audience="authenticated")

        # Expired token fails
        expired = sign_hs256_jwt({"sub": "x", "exp": now - 5}, secret)
        with self.assertRaises(ValueError):
            verify_hs256_jwt(expired, secret)

    def test_url_sanitization(self) -> None:
        self.assertEqual(sanitize_url("https://cdn.example.com/feed.m3u8"), "https://cdn.example.com/feed.m3u8")
        for unsafe in ("javascript:alert(1)", "vbscript:msgbox(1)", "data:text/html;base64,PHNjcmlwdD4="):
            with self.assertRaises(ValueError):
                sanitize_url(unsafe)


if __name__ == "__main__":
    unittest.main()
