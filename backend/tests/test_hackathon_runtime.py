"""End-to-end stdlib unit tests for the mandatory hackathon `/api` & `/ws` runtime contract."""

from __future__ import annotations

import asyncio
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.services.hackathon_runtime import HackathonRuntime


class TestHackathonContract(unittest.TestCase):
    def setUp(self) -> None:
        self.rt = HackathonRuntime(jwt_secret="hackathon-test-secret-do-not-use-in-prod")

    def test_auth_signup_login_and_roles(self) -> None:
        token, user = self.rt.signup(email="fan1@example.com", password="password123", name="Fan One")
        self.assertEqual(user["role"], "fan")
        self.assertEqual(self.rt.verify_bearer(f"Bearer {token}").email, "fan1@example.com")

        # Duplicate email blocked
        with self.assertRaises(ValueError):
            self.rt.signup(email="fan1@example.com", password="password123", name="Fan Dup")

        # Valid login works, wrong password fails
        login_tok, login_user = self.rt.login(email="fan1@example.com", password="password123")
        self.assertTrue(login_tok)
        self.assertEqual(login_user["id"], user["id"])
        with self.assertRaises(PermissionError):
            self.rt.login(email="fan1@example.com", password="wrongpassword")

    def test_prediction_lifecycle_scoring_and_leaderboard(self) -> None:
        tok_a, _ = self.rt.signup(email="a@example.com", password="password123", name="Alice")
        tok_b, _ = self.rt.signup(email="b@example.com", password="password123", name="Bob")
        user_a = self.rt.verify_bearer(f"Bearer {tok_a}")
        user_b = self.rt.verify_bearer(f"Bearer {tok_b}")

        # Fresh runtime starts strictly at 0/0 (0.0 overs, completed_overs == 0)
        # Predict over 2 (always open)
        self.rt.submit_prediction(user_a, match_id="demo", innings=1, over=2, bucket="6-10")
        self.rt.submit_prediction(user_b, match_id="demo", innings=1, over=2, bucket="0-5")

        # Duplicate prediction blocked
        with self.assertRaises(FileExistsError):
            self.rt.submit_prediction(user_a, match_id="demo", innings=1, over=2, bucket="11+")

        # Complete over 1 (6 legal balls) and over 2 (6 runs = "6-10")
        for _ in range(6):
            asyncio.run(self.rt.simulate_delivery({"runs_off_bat": 0, "extra_type": "none"}))  # completes over 1
        for _ in range(6):
            asyncio.run(self.rt.simulate_delivery({"runs_off_bat": 1, "extra_type": "none"}))

        board = self.rt.get_leaderboard("demo")
        self.assertEqual(len(board), 2)
        self.assertEqual(board[0]["name"], "Alice")
        self.assertEqual(board[0]["points"], 10)  # exact match: 6-10
        self.assertEqual(board[1]["name"], "Bob")
        self.assertEqual(board[1]["points"], 3)  # adjacent: 0-5 vs 6-10

    def test_chat_moderation_and_rate_limit(self) -> None:
        tok, _ = self.rt.signup(email="chat@example.com", password="password123", name="Chatter")
        user = self.rt.verify_bearer(f"Bearer {tok}")

        # Moderation blocks abuse and email PII (maps to HTTP 422)
        with self.assertRaises(ValueError):
            self.rt.post_chat(user, match_id="demo", message="You are an idiot")
        with self.assertRaises(ValueError):
            self.rt.post_chat(user, match_id="demo", message="Contact me at leak@example.com")

        # Rate limit: 5 accepted, 6th rejected (maps to HTTP 429)
        for i in range(5):
            msg = self.rt.post_chat(user, match_id="demo", message=f"Great shot #{i}!")
            self.assertEqual(msg["author"], "Chatter")
        with self.assertRaises(OverflowError):
            self.rt.post_chat(user, match_id="demo", message="Message 6")

    def test_grounded_ask_and_ball_replay(self) -> None:
        # Starts cleanly at 0/0 with zero balls
        self.assertEqual(self.rt.state.total_runs, 0)
        self.assertEqual(self.rt.state.legal_balls, 0)

        for _ in range(6):
            asyncio.run(self.rt.simulate_delivery())

        ans_top = self.rt.answer_question("Who is the top scorer?")
        self.assertIn("runs", ans_top["answer"])
        self.assertTrue(ans_top["grounded"])

        refusal = self.rt.answer_question("What is the umpire salary?")
        self.assertIn("cannot answer", refusal["answer"].lower())

        missed = self.rt.get_balls_since(3)
        seqs = [b["seq"] for b in missed]
        self.assertEqual(seqs, sorted(seqs))
        self.assertTrue(all(s > 3 for s in seqs))

    def test_prediction_locks_on_first_ball_and_wide(self) -> None:
        tok, _ = self.rt.signup(email="lock@example.com", password="password123", name="Lock Tester")
        user = self.rt.verify_bearer(f"Bearer {tok}")

        # Before ball 1, over 1 is open
        asyncio.run(self.rt.simulate_delivery({"runs_off_bat": 0, "extra_type": "wide"}))
        # Even after a wide (0.0 legal balls), over 1 MUST be locked
        with self.assertRaises(RuntimeError):
            self.rt.submit_prediction(user, match_id="demo", innings=1, over=1, bucket="6-10")

        # Over 2 is still open until its first delivery
        self.rt.submit_prediction(user, match_id="demo", innings=1, over=2, bucket="0-5")

    def test_cycle_rollover_keeps_seq_monotonic(self) -> None:
        for _ in range(4):
            asyncio.run(self.rt.simulate_delivery())
        prev_seq = self.rt.global_seq
        prev_cycle = self.rt.match_cycle_id
        payload = asyncio.run(self.rt.restart_demo_match(requested_by="admin@test"))
        self.assertNotEqual(payload["matchCycleId"], prev_cycle)
        self.assertEqual(payload["score"], 0)
        self.assertEqual(payload["overs"], "0.0")
        next_ball = asyncio.run(self.rt.simulate_delivery())
        self.assertEqual(next_ball["seq"], prev_seq + 1)
        self.assertEqual(len(self.rt.get_balls_since(0)), prev_seq + 1)


if __name__ == "__main__":
    unittest.main()
