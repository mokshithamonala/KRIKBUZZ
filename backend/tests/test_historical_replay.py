"""Stdlib unit tests for server-authoritative Historical Replay Engine."""

from __future__ import annotations

import asyncio
import unittest

from app.services.historical_replay import (
    HistoricalMatchFixture,
    HistoricalReplayManager,
    RecordedDelivery,
    ReplaySession,
    _sample_fixtures,
)


def _mini_fixture() -> HistoricalMatchFixture:
    return HistoricalMatchFixture(
        replay_id="test-mini-t20",
        title="Test Mini T20",
        series="Unit Test Series",
        venue="Test Oval",
        toss="TM1 won toss and chose to bowl",
        date="2026-01-01",
        format_label="T20 Test",
        home_code="TM1",
        home_name="Team One",
        away_code="TM2",
        away_name="Team Two",
        max_overs=1,
        is_real_dataset=True,
        dataset_source="unit-test",
        final_result="TM1 won by 9 wickets",
        innings_1_openers=("A1", "A2"),
        innings_1_bowler="B1",
        innings_2_openers=("H1", "H2"),
        innings_2_bowler="BW1",
        deliveries=[
            RecordedDelivery(1, "A1", "B1", 4, 0, "none", commentary="Four off the first ball"),
            RecordedDelivery(1, "A1", "B1", 0, 1, "wide", commentary="Wide ball"),
            RecordedDelivery(1, "A1", "B1", 0, 0, "none", True, "caught", "A3", commentary="Wicket!"),
            RecordedDelivery(1, "A3", "B1", 1, 0, "none", commentary="Single"),
            RecordedDelivery(2, "H1", "BW1", 6, 0, "none", commentary="Six to start chase"),
            RecordedDelivery(2, "H1", "BW1", 1, 0, "none", commentary="Winning run"),
        ],
    )


class HistoricalReplayTests(unittest.TestCase):
    def test_starts_at_zero_and_never_leaks_future_deliveries(self) -> None:
        session = ReplaySession(_sample_fixtures()[0], loop=False)
        state = session.get_state()
        self.assertEqual(state["score"], 0)
        self.assertEqual(state["wickets"], 0)
        self.assertEqual(state["overs"], "0.0")
        self.assertEqual(state["seq"], 0)
        self.assertIsNone(state["latestBall"])
        self.assertEqual(state["recentOvers"], [])
        self.assertEqual(state["isRealDataset"], False)
        self.assertEqual(state["datasetSource"], "built-in-sample-replay")
        self.assertEqual(session.get_balls_since(0), [])

    def test_progressive_step_updates_stats_and_no_future_leak(self) -> None:
        fx = _mini_fixture()
        session = ReplaySession(fx, loop=False)

        b1 = session.step()
        self.assertIsNotNone(b1)
        assert b1 is not None
        self.assertEqual(b1["seq"], 1)
        self.assertEqual(b1["score"], 4)
        self.assertEqual(b1["overs"], "0.1")
        # Only ball 1 is visible
        self.assertEqual([b["seq"] for b in session.get_balls_since(0)], [1])
        self.assertEqual(session.get_balls_since(1), [])

        # Wide adds extra run without incrementing legal ball count
        b2 = session.step()
        assert b2 is not None
        self.assertEqual(b2["score"], 5)
        self.assertEqual(b2["overs"], "0.1")
        self.assertFalse(b2["isLegal"])

        # Wicket updates lastWicket and resets partnership
        b3 = session.step()
        assert b3 is not None
        state = session.get_state()
        self.assertEqual(state["wickets"], 1)
        self.assertIsNotNone(state["lastWicket"])
        self.assertEqual(state["lastWicket"]["batter"], "A1")
        self.assertEqual(state["partnership"], {"runs": 0, "balls": 0})
        self.assertEqual(len(state["recentOvers"]), 1)
        self.assertEqual(state["recentOvers"][0]["runs"], 5)

    def test_innings_transition_target_chase_and_result(self) -> None:
        session = ReplaySession(_mini_fixture(), loop=False)
        for _ in range(4):
            session.step()
        end_inn1 = session.get_state()
        self.assertEqual(end_inn1["innings"], 1)
        self.assertEqual(end_inn1["score"], 6)

        # Innings 2 ball 1 sets target = 7 and computes RRR/required/remaining
        chase_ball_1 = session.step()
        assert chase_ball_1 is not None
        mid_chase = session.get_state()
        self.assertEqual(mid_chase["innings"], 2)
        self.assertEqual(mid_chase["target"], 7)
        self.assertEqual(mid_chase["runsRequired"], 1)
        self.assertEqual(mid_chase["ballsRemaining"], 5)
        self.assertIsNotNone(mid_chase["requiredRunRate"])
        self.assertEqual(mid_chase["innings1Summary"]["runs"], 6)
        self.assertFalse(mid_chase["completed"])
        self.assertIsNone(mid_chase["finalResult"])

        # Final ball completes match and reveals final result
        final_ball = session.step()
        assert final_ball is not None
        self.assertEqual(final_ball["status"], "COMPLETED")
        done_state = session.get_state()
        self.assertTrue(done_state["completed"])
        self.assertEqual(done_state["finalResult"], "TM1 won by 9 wickets")

        # Non-looping replay stops emitting further balls
        self.assertIsNone(session.step())

    def test_pause_resume_restart_and_loop(self) -> None:
        session = ReplaySession(_mini_fixture(), loop=True)
        session.step()
        session.paused = True
        self.assertIsNone(session.step())
        self.assertEqual(session.get_state()["status"], "PAUSED")

        session.paused = False
        b2 = session.step()
        assert b2 is not None
        self.assertEqual(b2["seq"], 2)

        # Gap-free catch-up returns only emitted balls after `since`
        self.assertEqual([b["seq"] for b in session.get_balls_since(1)], [2])

        # Finish all remaining deliveries then loop restarts from ball 1
        while session.cursor < len(session.fixture.deliveries):
            session.step()
        looped = session.step()
        assert looped is not None
        self.assertEqual(looped["seq"], 1)
        self.assertEqual(looped["innings"], 1)

        session.restart()
        self.assertEqual(session.get_state()["seq"], 0)
        self.assertEqual(session.get_state()["score"], 0)

    def test_manager_controls_and_tick_all(self) -> None:
        mgr = HistoricalReplayManager()
        replays = mgr.list_replays()
        self.assertGreaterEqual(len(replays), 1)
        rid = replays[0]["replayId"]

        emitted = asyncio.run(mgr.tick_all())
        self.assertTrue(any(r == rid and b["seq"] == 1 for r, b in emitted))

        paused_state = asyncio.run(mgr.control(rid, "pause"))
        self.assertIsNotNone(paused_state)
        assert paused_state is not None
        self.assertTrue(paused_state["paused"])
        self.assertEqual(asyncio.run(mgr.tick_all()), [])

        resumed = asyncio.run(mgr.control(rid, "resume"))
        assert resumed is not None
        self.assertFalse(resumed["paused"])

        restarted = asyncio.run(mgr.control(rid, "restart"))
        assert restarted is not None
        self.assertEqual(restarted["seq"], 0)
        self.assertEqual(restarted["score"], 0)

        loop_off = asyncio.run(mgr.control(rid, "set_loop", loop=False))
        assert loop_off is not None
        self.assertFalse(loop_off["loop"])

        with self.assertRaises(ValueError):
            asyncio.run(mgr.control(rid, "invalid-action"))


if __name__ == "__main__":
    unittest.main()
