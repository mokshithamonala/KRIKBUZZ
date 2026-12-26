"""Server-authoritative Historical Replay Engine (pure stdlib core).

Features:
- Loads real imported Cricsheet / Hugging Face JSON matches from `backend/app/data/historical_matches/`
  when present; falls back to clearly labeled demo-sample replay fixtures ONLY when no dataset
  files have been imported yet (never claims sample data is a real international fixture).
- Starts every replay strictly at 0 runs, 0 wickets, 0.0 overs (`current_seq = 0`).
- Emits one recorded delivery every 3 seconds via the backend asyncio clock.
- STRICTLY hides future deliveries: callers only ever receive `seq <= current_seq`.
- Computes striker, non-striker, bowler, partnership, last wicket, recent overs, CRR, RRR,
  target, runs required, balls remaining, and final result progressively from emitted balls.
- Supports pause, resume, restart, optional looping, and gap-free `since=<seq>` catch-up.
"""

from __future__ import annotations

import asyncio
import json
import pathlib
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Optional

from app.services.cricket_engine import (
    InningsState,
    apply_delivery,
    calculate_economy,
    calculate_required_run_rate,
    calculate_run_rate,
    calculate_strike_rate,
    format_overs,
)

DATA_DIR = pathlib.Path(__file__).resolve().parent.parent / "data" / "historical_matches"


@dataclass
class RecordedDelivery:
    innings: int
    batter: str
    bowler: str
    runs_off_bat: int = 0
    extras: int = 0
    extra_type: str = "none"  # none | wide | no-ball | bye | leg-bye | penalty
    is_wicket: bool = False
    dismissal_type: Optional[str] = None
    next_batter: Optional[str] = None
    commentary: Optional[str] = None


@dataclass
class HistoricalMatchFixture:
    replay_id: str
    title: str
    series: str
    venue: str
    toss: str
    date: str
    format_label: str
    home_code: str
    home_name: str
    away_code: str
    away_name: str
    max_overs: int
    is_real_dataset: bool
    dataset_source: str
    final_result: str
    innings_1_openers: tuple[str, str]
    innings_1_bowler: str
    innings_2_openers: tuple[str, str]
    innings_2_bowler: str
    deliveries: list[RecordedDelivery] = field(default_factory=list)


def _sample_fixtures() -> list[HistoricalMatchFixture]:
    """Clearly labeled built-in sample replay fixtures used ONLY when no Cricsheet/HF JSON files exist."""
    return [
        HistoricalMatchFixture(
            replay_id="replay-sample-t20-1",
            title="Sample T20 Replay — Final 2-Over Thriller",
            series="Demo Historical Replay Sample (Import HF/Cricsheet for real matches)",
            venue="KRIKBUZZ Demo Stadium",
            toss="IND-X elected to field",
            date="Sample Replay",
            format_label="T20 Sample",
            home_code="IND-X",
            home_name="India XI (Sample)",
            away_code="AUS-X",
            away_name="Australia XI (Sample)",
            max_overs=2,
            is_real_dataset=False,
            dataset_source="built-in-sample-replay",
            final_result="IND-X won by 4 wickets (Sample replay)",
            innings_1_openers=("R. Sharma*", "V. Gill"),
            innings_1_bowler="P. Cummins*",
            innings_2_openers=("S. Yadav*", "H. Pandya"),
            innings_2_bowler="M. Starc*",
            deliveries=[
                # Innings 1 (2 overs = 12 legal balls + extras)
                RecordedDelivery(1, "R. Sharma*", "P. Cummins*", 0, 0, "none", commentary="Good length outside off, left alone."),
                RecordedDelivery(1, "R. Sharma*", "P. Cummins*", 4, 0, "none", commentary="FOUR! Driven through extra cover."),
                RecordedDelivery(1, "R. Sharma*", "P. Cummins*", 1, 0, "none", commentary="Quick single to mid-on."),
                RecordedDelivery(1, "V. Gill", "P. Cummins*", 0, 1, "wide", commentary="Wide down the leg side."),
                RecordedDelivery(1, "V. Gill", "P. Cummins*", 2, 0, "none", commentary="Clipped past square leg for two."),
                RecordedDelivery(1, "V. Gill", "P. Cummins*", 6, 0, "none", commentary="SIX! Lofted over long-on!"),
                RecordedDelivery(1, "V. Gill", "P. Cummins*", 0, 0, "none", True, "caught", "S. Iyer", commentary="WICKET! Caught at deep midwicket."),
                RecordedDelivery(1, "S. Iyer", "A. Zampa*", 1, 0, "none", commentary="Worked away for a single."),
                RecordedDelivery(1, "R. Sharma*", "A. Zampa*", 4, 0, "none", commentary="FOUR! Swept crisply behind square."),
                RecordedDelivery(1, "R. Sharma*", "A. Zampa*", 0, 1, "no-ball", commentary="No-ball! Overstepping the crease."),
                RecordedDelivery(1, "R. Sharma*", "A. Zampa*", 6, 0, "none", commentary="SIX! Launched straight back over the bowler."),
                RecordedDelivery(1, "R. Sharma*", "A. Zampa*", 1, 0, "none", commentary="Single keeps strike rotating."),
                RecordedDelivery(1, "S. Iyer", "A. Zampa*", 2, 0, "none", commentary="Hard running back for a brace."),
                RecordedDelivery(1, "S. Iyer", "A. Zampa*", 0, 0, "none", commentary="Dot ball closes the first innings."),
                # Innings 2 chase (target = 29)
                RecordedDelivery(2, "S. Yadav*", "M. Starc*", 4, 0, "none", commentary="FOUR! Flicked off the pads!"),
                RecordedDelivery(2, "S. Yadav*", "M. Starc*", 0, 0, "none", commentary="Sharp yorker, dug out safely."),
                RecordedDelivery(2, "S. Yadav*", "M. Starc*", 6, 0, "none", commentary="SIX! Picked up over fine leg!"),
                RecordedDelivery(2, "S. Yadav*", "M. Starc*", 1, 0, "none", commentary="Single to deep point."),
                RecordedDelivery(2, "H. Pandya", "M. Starc*", 0, 0, "none", True, "bowled", "R. Jadeja", commentary="WICKET! Clean bowled off a full toss."),
                RecordedDelivery(2, "R. Jadeja", "M. Starc*", 2, 0, "none", commentary="Driven into the gap for two."),
                RecordedDelivery(2, "R. Jadeja", "J. Hazlewood*", 4, 0, "none", commentary="FOUR! Cut past backward point."),
                RecordedDelivery(2, "R. Jadeja", "J. Hazlewood*", 1, 0, "none", commentary="Rotated strike to long-off."),
                RecordedDelivery(2, "S. Yadav*", "J. Hazlewood*", 6, 0, "none", commentary="SIX! Huge hit into the stands!"),
                RecordedDelivery(2, "S. Yadav*", "J. Hazlewood*", 0, 1, "wide", commentary="Wide — pressure telling now."),
                RecordedDelivery(2, "S. Yadav*", "J. Hazlewood*", 4, 0, "none", commentary="FOUR! Seals the sample chase in style!"),
            ],
        )
    ]


def _load_fixture_from_json(path: pathlib.Path) -> Optional[HistoricalMatchFixture]:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        deliveries = [
            RecordedDelivery(
                innings=int(d.get("innings", 1)),
                batter=str(d.get("batter", "Batter")),
                bowler=str(d.get("bowler", "Bowler")),
                runs_off_bat=int(d.get("runs_off_bat", 0)),
                extras=int(d.get("extras", 0)),
                extra_type=str(d.get("extra_type", "none")),
                is_wicket=bool(d.get("is_wicket", False)),
                dismissal_type=d.get("dismissal_type"),
                next_batter=d.get("next_batter"),
                commentary=d.get("commentary"),
            )
            for d in raw.get("deliveries", [])
        ]
        if not deliveries:
            return None
        inn1 = raw.get("innings_1_openers") or [deliveries[0].batter, "Non-Striker"]
        inn2_first = next((d for d in deliveries if d.innings == 2), deliveries[0])
        inn2 = raw.get("innings_2_openers") or [inn2_first.batter, "Non-Striker"]
        return HistoricalMatchFixture(
            replay_id=str(raw["replay_id"]),
            title=str(raw.get("title") or raw["replay_id"]),
            series=str(raw.get("series") or "Historical Cricket Replay"),
            venue=str(raw.get("venue") or "Recorded Venue"),
            toss=str(raw.get("toss") or "Toss recorded in dataset"),
            date=str(raw.get("date") or ""),
            format_label=str(raw.get("format") or "T20"),
            home_code=str(raw.get("home_code") or "TM1"),
            home_name=str(raw.get("home_name") or "Team 1"),
            away_code=str(raw.get("away_code") or "TM2"),
            away_name=str(raw.get("away_name") or "Team 2"),
            max_overs=int(raw.get("max_overs") or 20),
            is_real_dataset=True,
            dataset_source=str(raw.get("dataset_source") or "cricsheet-hf"),
            final_result=str(raw.get("final_result") or "Match Completed"),
            innings_1_openers=(str(inn1[0]), str(inn1[1])),
            innings_1_bowler=str(raw.get("innings_1_bowler") or deliveries[0].bowler),
            innings_2_openers=(str(inn2[0]), str(inn2[1])),
            innings_2_bowler=str(raw.get("innings_2_bowler") or inn2_first.bowler),
            deliveries=deliveries,
        )
    except Exception:
        return None


class ReplaySession:
    """Progressive single-match replay clock. NEVER leaks deliveries beyond `current_seq`."""

    def __init__(self, fixture: HistoricalMatchFixture, *, loop: bool = True, interval_seconds: float = 3.0) -> None:
        self.fixture = fixture
        self.loop = loop
        self.interval_seconds = interval_seconds
        self.paused = False
        self.current_seq = 0
        self.cursor = 0  # index into fixture.deliveries of next delivery to emit
        self.emitted_balls: list[dict[str, Any]] = []
        self.last_wicket: Optional[dict[str, Any]] = None
        self.partnership_runs = 0
        self.partnership_balls = 0
        self.innings_1_summary: Optional[dict[str, Any]] = None
        self.completed = False
        self.state = self._make_innings(1, target=None)
        self._recent_overs_map: dict[int, list[dict[str, Any]]] = {}

    def _make_innings(self, innings: int, *, target: Optional[int]) -> InningsState:
        openers = self.fixture.innings_1_openers if innings == 1 else self.fixture.innings_2_openers
        bowler = self.fixture.innings_1_bowler if innings == 1 else self.fixture.innings_2_bowler
        return InningsState(
            match_id=self.fixture.replay_id,
            innings=innings,
            max_overs=self.fixture.max_overs,
            target=target,
            status="LIVE",
            striker=openers[0],
            non_striker=openers[1],
            current_bowler=bowler,
        )

    def restart(self) -> None:
        self.current_seq = 0
        self.cursor = 0
        self.emitted_balls = []
        self.last_wicket = None
        self.partnership_runs = 0
        self.partnership_balls = 0
        self.innings_1_summary = None
        self.completed = False
        self.paused = False
        self.state = self._make_innings(1, target=None)
        self._recent_overs_map = {}

    def step(self) -> Optional[dict[str, Any]]:
        """Emit exactly ONE next recorded delivery; returns None when paused or finished (no-loop)."""
        if self.paused:
            return None

        if self.cursor >= len(self.fixture.deliveries):
            if self.loop:
                self.restart()
            else:
                self.completed = True
                self.state.status = "COMPLETED"
                return None

        rec = self.fixture.deliveries[self.cursor]
        self.cursor += 1

        # Automatic innings transition
        if rec.innings == 2 and self.state.innings == 1:
            self.innings_1_summary = {
                "team": self.fixture.away_code,
                "runs": self.state.total_runs,
                "wickets": self.state.wickets,
                "overs": format_overs(self.state.legal_balls),
            }
            target = self.state.total_runs + 1
            self.state = self._make_innings(2, target=target)
            self.partnership_runs = 0
            self.partnership_balls = 0
            self._recent_overs_map = {}

        # Align active batter/bowler strictly to recorded delivery metadata
        self.state.striker = rec.batter
        self.state.current_bowler = rec.bowler

        ev = apply_delivery(
            self.state,
            runs_off_bat=rec.runs_off_bat,
            extras=rec.extras,
            extra_type=rec.extra_type,
            is_wicket=rec.is_wicket,
            dismissal_type=rec.dismissal_type,
            next_batter=rec.next_batter,
            commentary=rec.commentary,
        )

        # Update partnership & last wicket progressively
        ball_total_runs = int(ev.get("runs_off_bat", 0)) + int(ev.get("extras", 0))
        is_legal = bool(ev.get("is_legal", True))
        if rec.is_wicket:
            self.last_wicket = {
                "batter": rec.batter,
                "bowler": rec.bowler,
                "dismissal": rec.dismissal_type or "out",
                "score": f"{self.state.total_runs}/{self.state.wickets}",
                "over": str(ev["over_label"]),
            }
            self.partnership_runs = 0
            self.partnership_balls = 0
        else:
            self.partnership_runs += ball_total_runs
            if is_legal:
                self.partnership_balls += 1

        self.current_seq += 1
        over_num = int(str(ev["over_label"]).split(".")[0])
        self._recent_overs_map.setdefault(over_num, []).append(
            {
                "outcome": str(ev["outcome"]),
                "runs": ball_total_runs,
                "isLegal": is_legal,
                "overLabel": str(ev["over_label"]),
            }
        )

        is_final = self.cursor >= len(self.fixture.deliveries)
        if is_final:
            self.completed = True
            self.state.status = "COMPLETED"

        payload: dict[str, Any] = {
            "type": "ball",
            "seq": self.current_seq,
            "matchId": self.fixture.replay_id,
            "isHistoricalReplay": True,
            "isRealDataset": self.fixture.is_real_dataset,
            "datasetSource": self.fixture.dataset_source,
            "innings": self.state.innings,
            "over": over_num + 1,
            "overLabel": str(ev["over_label"]),
            "batter": rec.batter,
            "bowler": rec.bowler,
            "runsOffBat": rec.runs_off_bat,
            "extras": int(ev.get("extras", 0)),
            "extraType": rec.extra_type,
            "isLegal": is_legal,
            "isWicket": rec.is_wicket,
            "dismissalType": rec.dismissal_type,
            "outcome": str(ev["outcome"]),
            "commentary": str(ev["commentary"]),
            "score": self.state.total_runs,
            "wickets": self.state.wickets,
            "overs": format_overs(self.state.legal_balls),
            "target": self.state.target,
            "status": "COMPLETED" if is_final else "LIVE",
            "finalResult": self.fixture.final_result if is_final else None,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        self.emitted_balls.append(payload)
        return payload

    def get_balls_since(self, since_seq: int) -> list[dict[str, Any]]:
        """Return ONLY already-emitted deliveries strictly after `since_seq` (never future balls!)."""
        return [b for b in self.emitted_balls if int(b["seq"]) > since_seq]

    def get_state(self) -> dict[str, Any]:
        bat = self.state.batters.get(self.state.striker)
        non_bat = self.state.batters.get(self.state.non_striker)
        bwl = self.state.bowlers.get(self.state.current_bowler)
        crr = calculate_run_rate(self.state.total_runs, self.state.legal_balls)
        rrr = (
            calculate_required_run_rate(
                self.state.target,
                self.state.total_runs,
                self.state.legal_balls,
                self.fixture.max_overs,
            )
            if self.state.target
            else None
        )
        max_balls = self.fixture.max_overs * 6
        balls_rem = max(0, max_balls - self.state.legal_balls) if self.state.target else None
        runs_req = max(0, self.state.target - self.state.total_runs) if self.state.target else None

        recent_overs = [
            {
                "over": ov + 1,
                "runs": sum(int(x["runs"]) for x in items),
                "balls": items,
            }
            for ov, items in sorted(self._recent_overs_map.items())[-4:]
        ]

        return {
            "replayId": self.fixture.replay_id,
            "title": self.fixture.title,
            "series": self.fixture.series,
            "venue": self.fixture.venue,
            "toss": self.fixture.toss,
            "date": self.fixture.date,
            "format": self.fixture.format_label,
            "homeTeam": {"code": self.fixture.home_code, "name": self.fixture.home_name},
            "awayTeam": {"code": self.fixture.away_code, "name": self.fixture.away_name},
            "battingTeam": self.fixture.away_code if self.state.innings == 1 else self.fixture.home_code,
            "bowlingTeam": self.fixture.home_code if self.state.innings == 1 else self.fixture.away_code,
            "isHistoricalReplay": True,
            "isRealDataset": self.fixture.is_real_dataset,
            "datasetSource": self.fixture.dataset_source,
            "paused": self.paused,
            "loop": self.loop,
            "completed": self.completed,
            "status": "COMPLETED" if self.completed else ("PAUSED" if self.paused else "REPLAY_LIVE"),
            "finalResult": self.fixture.final_result if self.completed else None,
            "innings": self.state.innings,
            "innings1Summary": self.innings_1_summary,
            "score": self.state.total_runs,
            "wickets": self.state.wickets,
            "legalBalls": self.state.legal_balls,
            "overs": format_overs(self.state.legal_balls),
            "target": self.state.target,
            "runRate": crr,
            "requiredRunRate": rrr,
            "runsRequired": runs_req,
            "ballsRemaining": balls_rem,
            "seq": self.current_seq,
            "totalDeliveries": len(self.fixture.deliveries),
            "striker": (
                {
                    "name": str(bat["name"]),
                    "runs": int(bat["runs"]),
                    "balls": int(bat["balls"]),
                    "fours": int(bat["fours"]),
                    "sixes": int(bat["sixes"]),
                    "strikeRate": calculate_strike_rate(int(bat["runs"]), int(bat["balls"])),
                }
                if bat
                else {"name": self.state.striker, "runs": 0, "balls": 0, "fours": 0, "sixes": 0, "strikeRate": 0.0}
            ),
            "nonStriker": (
                {
                    "name": str(non_bat["name"]),
                    "runs": int(non_bat["runs"]),
                    "balls": int(non_bat["balls"]),
                    "fours": int(non_bat["fours"]),
                    "sixes": int(non_bat["sixes"]),
                    "strikeRate": calculate_strike_rate(int(non_bat["runs"]), int(non_bat["balls"])),
                }
                if non_bat
                else {"name": self.state.non_striker, "runs": 0, "balls": 0, "fours": 0, "sixes": 0, "strikeRate": 0.0}
            ),
            "currentBowler": (
                {
                    "name": str(bwl["name"]),
                    "overs": format_overs(int(bwl["legal_balls"])),
                    "runs": int(bwl["runs"]),
                    "wickets": int(bwl["wickets"]),
                    "economy": calculate_economy(int(bwl["runs"]), int(bwl["legal_balls"])),
                }
                if bwl
                else {"name": self.state.current_bowler, "overs": "0.0", "runs": 0, "wickets": 0, "economy": 0.0}
            ),
            "partnership": {"runs": self.partnership_runs, "balls": self.partnership_balls},
            "lastWicket": self.last_wicket,
            "recentOvers": recent_overs,
            "latestBall": self.emitted_balls[-1] if self.emitted_balls else None,
        }


class HistoricalReplayManager:
    """Manages active server-side historical replay sessions with one shared 3s clock."""

    def __init__(self, data_dir: pathlib.Path = DATA_DIR) -> None:
        self._sessions: dict[str, ReplaySession] = {}
        self._lock = asyncio.Lock()
        self._load_all(data_dir)

    def _load_all(self, data_dir: pathlib.Path) -> None:
        loaded: list[HistoricalMatchFixture] = []
        if data_dir.exists():
            for path in sorted(data_dir.glob("*.json")):
                fx = _load_fixture_from_json(path)
                if fx is not None:
                    loaded.append(fx)
        for fx in loaded or _sample_fixtures():
            self._sessions[fx.replay_id] = ReplaySession(fx, loop=True, interval_seconds=3.0)

    def list_replays(self) -> list[dict[str, Any]]:
        return [
            {
                "replayId": s.fixture.replay_id,
                "title": s.fixture.title,
                "series": s.fixture.series,
                "venue": s.fixture.venue,
                "format": s.fixture.format_label,
                "isRealDataset": s.fixture.is_real_dataset,
                "datasetSource": s.fixture.dataset_source,
                "status": "COMPLETED" if s.completed else ("PAUSED" if s.paused else "REPLAY_LIVE"),
                "seq": s.current_seq,
                "totalDeliveries": len(s.fixture.deliveries),
                "score": s.state.total_runs,
                "wickets": s.state.wickets,
                "overs": format_overs(s.state.legal_balls),
            }
            for s in self._sessions.values()
        ]

    def get_session(self, replay_id: str) -> Optional[ReplaySession]:
        return self._sessions.get(replay_id)

    async def tick_all(self) -> list[tuple[str, dict[str, Any]]]:
        emitted: list[tuple[str, dict[str, Any]]] = []
        async with self._lock:
            for rid, session in self._sessions.items():
                ball = session.step()
                if ball is not None:
                    emitted.append((rid, ball))
        return emitted

    async def control(self, replay_id: str, action: str, *, loop: Optional[bool] = None) -> Optional[dict[str, Any]]:
        async with self._lock:
            session = self._sessions.get(replay_id)
            if session is None:
                return None
            if action == "pause":
                session.paused = True
            elif action == "resume":
                session.paused = False
            elif action == "restart":
                session.restart()
            elif action == "set_loop" and loop is not None:
                session.loop = bool(loop)
            else:
                raise ValueError(f"Unsupported replay control action: {action}")
            return session.get_state()


historical_replay_manager = HistoricalReplayManager()
