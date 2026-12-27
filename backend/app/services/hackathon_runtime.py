"""Zero-dependency runtime engine for the mandatory hackathon `/api` & `/ws` contract.

Powers:
- Always-running `demo` match simulator (auto-rolls match cycles while keeping `seq` monotonic)
- Unique `match_cycle_id` isolating predictions/leaderboard across cycles
- PBKDF2 password hashing + HS256 JWT auth (normal signup always creates role `fan`)
- Server-authoritative prediction locking & settlement (10 exact / 3 adjacent / 0 otherwise)
- Chat sliding-window rate limiter (5 msgs / 10s -> HTTP 429) & content moderation (HTTP 422)
- Grounded deterministic `ask` answers calculated strictly from verified ball history
- Ordered event replay (`since=<seq>`) with gap-free catch-up

Used directly by `app/api/hackathon.py` for the `demo` match and local/CI contract runs
when Supabase PostgreSQL (`DATABASE_URL`) is not attached.
"""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import os
import re
import secrets
import time
import uuid
from collections import defaultdict, deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Optional

from app.core.security import sign_hs256_jwt, verify_hs256_jwt
from app.services.cricket_engine import (
    PREDICTION_BUCKETS,
    InningsState,
    apply_delivery,
    calculate_required_run_rate,
    calculate_run_rate,
    format_overs,
    score_prediction,
)

# Deterministic delivery script cycled across innings for the mandatory `demo` simulator.
_DEMO_SCRIPT: tuple[dict[str, Any], ...] = (
    {"runs_off_bat": 1, "extra_type": "none"},
    {"runs_off_bat": 4, "extra_type": "none"},
    {"runs_off_bat": 0, "extra_type": "none"},
    {"runs_off_bat": 0, "extra_type": "wide"},
    {"runs_off_bat": 2, "extra_type": "none"},
    {"runs_off_bat": 6, "extra_type": "none"},
    {"runs_off_bat": 0, "extra_type": "none", "is_wicket": True, "dismissal_type": "caught"},
    {"runs_off_bat": 1, "extra_type": "none"},
    {"runs_off_bat": 0, "extra_type": "no-ball", "extras": 1},
    {"runs_off_bat": 4, "extra_type": "none"},
    {"runs_off_bat": 0, "extra_type": "leg-bye", "extras": 1},
    {"runs_off_bat": 2, "extra_type": "none"},
)

_ABUSIVE_PATTERNS = (
    re.compile(r"\b(idiot|stupid|moron|hate|kill|slur|abuse|trash|scam|spam|cheat)\b", re.I),
    re.compile(r"\b\d{10,}\b"),  # block phone numbers / PII
    re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+"),  # block email leaks in public chat
)


def _hash_password(password: str, salt: Optional[str] = None) -> str:
    salt_hex = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), 120_000)
    return f"{salt_hex}${digest.hex()}"


def _verify_password(password: str, stored: str) -> bool:
    if "$" not in stored:
        return False
    salt_hex, expected_hex = stored.split("$", 1)
    candidate = _hash_password(password, salt_hex).split("$", 1)[1]
    return hmac.compare_digest(candidate, expected_hex)


def moderate_chat_message(text: str) -> tuple[bool, Optional[str]]:
    cleaned = text.strip()
    if not cleaned:
        return False, "Message cannot be empty."
    if len(cleaned) > 500:
        return False, "Message exceeds 500 character limit."
    for pat in _ABUSIVE_PATTERNS:
        if pat.search(cleaned):
            return False, "Message blocked by moderation policy (abusive content or personal info)."
    return True, None


@dataclass
class RuntimeUser:
    id: str
    email: str
    name: str
    role: str  # "fan" | "admin"
    password_hash: str
    created_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

    def to_public(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "email": self.email,
            "name": self.name,
            "role": self.role,
            "roles": ["ADMIN"] if self.role == "admin" else ["USER"],
        }


@dataclass
class PredictionEntry:
    user_id: str
    user_name: str
    match_id: str
    match_cycle_id: str
    innings: int
    over: int
    bucket: str
    submitted_at: str
    status: str = "LOCKED"
    actual_runs: Optional[int] = None
    actual_bucket: Optional[str] = None
    points: Optional[int] = None


@dataclass
class DemoSessionState:
    session_id: str
    created_at: str
    last_active: str
    display_name: str = "Demo Fan"
    username: str = "demo_fan"
    account_type: str = "Demo Account"
    bio: str = "Exploring KRIKBUZZ LIVE with an isolated Demo Fan session."
    avatar_initials: str = "DF"
    favourite_teams: list[str] = field(default_factory=lambda: ["HBH", "CPC"])
    favourite_players: list[str] = field(default_factory=lambda: ["Arjun Mehra", "Dev Sandhu"])
    xp_points: int = 1875
    reward_balance: int = 1875
    total_earned: int = 2225
    total_redeemed: int = 350
    leaderboard_rank: int = 4
    predictions: list[dict[str, Any]] = field(default_factory=list)
    quiz_attempts: list[dict[str, Any]] = field(default_factory=list)
    unlocked_rewards: list[str] = field(default_factory=lambda: ["First Prediction Badge", "Demo Opening Fan"])
    notifications: list[dict[str, Any]] = field(default_factory=list)
    recent_activity: list[dict[str, Any]] = field(default_factory=list)

    def to_public(self) -> dict[str, Any]:
        total_pred = len(self.predictions)
        correct_pred = sum(1 for p in self.predictions if p.get("status") == "CORRECT")
        accuracy = round((correct_pred / total_pred) * 100.0, 1) if total_pred > 0 else 66.7
        quiz_scores = {
            str(q.get("quiz_id")): int(q.get("score", 0))
            for q in self.quiz_attempts
            if q.get("quiz_id")
        }
        return {
            "sessionId": self.session_id,
            "isDemo": True,
            "accountType": self.account_type,
            "badge": self.account_type,
            "name": self.display_name,
            "username": self.username,
            "xpPoints": self.xp_points,
            "leaderboardPosition": self.leaderboard_rank,
            "createdAt": self.created_at,
            "lastActive": self.last_active,
            "lastActiveAt": self.last_active,
            "quizScores": quiz_scores,
            "rewards": self.unlocked_rewards,
            "user": {
                "id": f"demo-{self.session_id[:8]}",
                "displayName": self.display_name,
                "username": self.username,
                "email": f"demo+{self.session_id[:6]}@krikbuzz.live",
                "role": "FAN",
                "bio": self.bio,
                "avatarInitials": self.avatar_initials,
                "favouriteTeams": self.favourite_teams,
                "favouritePlayers": self.favourite_players,
                "joinedAt": self.created_at[:10],
            },
            "stats": {
                "xpPoints": self.xp_points,
                "rewardBalance": self.reward_balance,
                "totalEarned": self.total_earned,
                "totalRedeemed": self.total_redeemed,
                "leaderboardRank": self.leaderboard_rank,
                "totalPredictions": total_pred,
                "correctPredictions": correct_pred,
                "predictionAccuracy": accuracy,
                "quizAttempts": len(self.quiz_attempts),
                "unlockedRewards": self.unlocked_rewards,
            },
            "predictions": self.predictions,
            "quizAttempts": self.quiz_attempts,
            "notifications": self.notifications,
            "recentActivity": self.recent_activity,
        }


class HackathonRuntime:
    """Thread/async-safe runtime powering the official hackathon `/api` & `/ws` contract."""

    def __init__(self, jwt_secret: Optional[str] = None) -> None:
        self.jwt_secret = (
            jwt_secret
            or os.getenv("SUPABASE_JWT_SECRET")
            or os.getenv("LOCAL_DEV_JWT_SECRET")
            or secrets.token_urlsafe(32)
        )
        self.users_by_email: dict[str, RuntimeUser] = {}
        self.users_by_id: dict[str, RuntimeUser] = {}
        self.demo_sessions: dict[str, DemoSessionState] = {}
        self.match_cycle_id: str = str(uuid.uuid4())
        self.cycle_number: int = 1
        self.cycle_start_seq: int = 0
        self.archived_cycles: list[dict[str, Any]] = []
        self.global_seq: int = 0
        self.script_index: int = 0
        self.state: InningsState = self._new_innings_state(innings=1, target=None)
        self.all_balls: list[dict[str, Any]] = []
        self.predictions: dict[tuple[str, str, int, int], PredictionEntry] = {}
        self.prediction_points: dict[str, int] = defaultdict(int)
        self.prediction_correct: dict[str, int] = defaultdict(int)
        self.prediction_total: dict[str, int] = defaultdict(int)
        self.chat_messages: list[dict[str, Any]] = []
        self.chat_rate_windows: dict[str, deque[float]] = defaultdict(deque)
        self._lock = asyncio.Lock()

        # Bootstrap one configurable admin account ONLY when env vars are explicitly provided.
        # Never hardcode production admin passwords in source code.
        admin_email = os.getenv("DEMO_ADMIN_EMAIL")
        admin_pass = os.getenv("DEMO_ADMIN_PASSWORD")
        if admin_email and admin_pass:
            self._create_user_internal(admin_email.lower(), admin_pass, "Admin", role="admin")

        # Fresh demo match ALWAYS starts strictly at 0/0 (0.0 overs) after toss.
        # Deliveries are released automatically every 3 seconds once the runtime tick loop runs.

    def configure_from_env(
        self,
        *,
        jwt_secret: Optional[str] = None,
        admin_email: Optional[str] = None,
        admin_password: Optional[str] = None,
    ) -> None:
        """Apply settings loaded from `backend/.env` via Pydantic Settings at server startup."""
        if jwt_secret and jwt_secret.strip() and "YOUR_SUPABASE" not in jwt_secret:
            self.jwt_secret = jwt_secret.strip()
        if admin_email and admin_password:
            norm = admin_email.lower().strip()
            if norm not in self.users_by_email:
                self._create_user_internal(norm, admin_password, "Admin", role="admin")

    def _new_innings_state(self, *, innings: int, target: Optional[int]) -> InningsState:
        batters = ("Ravi Fernando", "Theo Blake") if innings == 1 else ("Daniel Brooks", "Kabir Verma")
        bowler = "Dev Sandhu" if innings == 1 else "Benji Cole"
        return InningsState(
            match_id="demo",
            innings=innings,
            max_overs=20,
            target=target,
            status="LIVE",
            striker=batters[0],
            non_striker=batters[1],
            current_bowler=bowler,
        )

    def _create_user_internal(self, email: str, password: str, name: str, role: str = "fan") -> RuntimeUser:
        uid = str(uuid.uuid4())
        user = RuntimeUser(
            id=uid,
            email=email.lower().strip(),
            name=name.strip() or "Fan",
            role=role,
            password_hash=_hash_password(password),
        )
        self.users_by_email[user.email] = user
        self.users_by_id[user.id] = user
        return user

    def signup(self, *, email: str, password: str, name: str) -> tuple[str, dict[str, Any]]:
        norm_email = email.lower().strip()
        if norm_email in self.users_by_email:
            raise ValueError("EMAIL_EXISTS")
        if len(password) < 6:
            raise ValueError("WEAK_PASSWORD")
        # Public signup ALWAYS assigns `fan` — never trust client-supplied roles!
        user = self._create_user_internal(norm_email, password, name, role="fan")
        return self._issue_token(user), user.to_public()

    def login(self, *, email: str, password: str) -> tuple[str, dict[str, Any]]:
        user = self.users_by_email.get(email.lower().strip())
        if user is None or not _verify_password(password, user.password_hash):
            raise PermissionError("INVALID_CREDENTIALS")
        return self._issue_token(user), user.to_public()

    def _issue_token(self, user: RuntimeUser) -> str:
        now = int(time.time())
        return sign_hs256_jwt(
            {
                "sub": user.id,
                "email": user.email,
                "role": user.role,
                "iat": now,
                "exp": now + 60 * 60 * 12,
                "aud": "authenticated",
            },
            self.jwt_secret,
        )

    def verify_bearer(self, authorization: Optional[str]) -> RuntimeUser:
        if not authorization or not authorization.lower().startswith("bearer "):
            raise PermissionError("MISSING_TOKEN")
        token = authorization.split(" ", 1)[1].strip()
        claims = verify_hs256_jwt(token, self.jwt_secret, audience="authenticated")
        uid = str(claims.get("sub", ""))
        user = self.users_by_id.get(uid)
        if user is None:
            raise PermissionError("UNKNOWN_USER")
        return user

    def _emit_next_delivery_sync(self, override: Optional[dict[str, Any]] = None) -> dict[str, Any]:
        # Roll innings or match cycle seamlessly while keeping global `seq` monotonically increasing!
        if self.state.status == "INNINGS_BREAK":
            target = self.state.total_runs + 1
            self.state = self._new_innings_state(innings=2, target=target)
        elif self.state.status == "COMPLETED":
            self.cycle_number += 1
            self.match_cycle_id = str(uuid.uuid4())
            self.state = self._new_innings_state(innings=1, target=None)

        spec = override or _DEMO_SCRIPT[self.script_index % len(_DEMO_SCRIPT)]
        if override is None:
            self.script_index += 1

        prev_completed_overs = self.state.legal_balls // 6
        innings_num = self.state.innings
        cycle_id = self.match_cycle_id

        event = apply_delivery(
            self.state,
            runs_off_bat=int(spec.get("runs_off_bat", 0)),
            extras=spec.get("extras"),
            extra_type=str(spec.get("extra_type", "none")),
            is_wicket=bool(spec.get("is_wicket", False)),
            dismissal_type=spec.get("dismissal_type"),
            next_batter=spec.get("next_batter"),
            commentary=spec.get("commentary"),
        )
        self.global_seq += 1
        seq = self.global_seq

        ball_record: dict[str, Any] = {
            "type": "ball",
            "seq": seq,
            "matchId": "demo",
            "matchCycleId": cycle_id,
            "innings": innings_num,
            "over": event["over"],
            "ballInOver": event["ball_in_over"],
            "overLabel": event["over_label"],
            "batter": event["batter"],
            "bowler": event["bowler"],
            "runsOffBat": event["runs_off_bat"],
            "extras": event["extras"],
            "extraType": event["extra_type"],
            "isLegal": event["is_legal"],
            "isWicket": event["is_wicket"],
            "dismissalType": event["dismissal_type"],
            "outcome": event["outcome"],
            "commentary": event["commentary"],
            "commentarySource": "deterministic-template",
            "score": self.state.total_runs,
            "wickets": self.state.wickets,
            "overs": format_overs(self.state.legal_balls),
            "target": self.state.target,
            "status": self.state.status,
            "timestamp": event["timestamp"],
            "isDemo": True,
        }
        self.all_balls.append(ball_record)
        # Keep bounded ring buffer (last 2,000 deliveries) for fast catch-up replays
        if len(self.all_balls) > 2_000:
            self.all_balls = self.all_balls[-2_000:]

        # Settle predictions automatically if an over just completed
        new_completed_overs = self.state.legal_balls // 6
        if new_completed_overs > prev_completed_overs:
            completed_over_1idx = new_completed_overs
            over_runs = self.state.over_totals[completed_over_1idx - 1] if completed_over_1idx - 1 < len(self.state.over_totals) else 0
            self._settle_over_sync(cycle_id, innings_num, completed_over_1idx, over_runs)

        return ball_record

    def _settle_over_sync(self, cycle_id: str, innings: int, over_1idx: int, actual_runs: int) -> int:
        settled = 0
        for key, pred in self.predictions.items():
            if pred.match_cycle_id != cycle_id or pred.innings != innings or pred.over != over_1idx:
                continue
            if pred.status != "LOCKED":
                continue
            res = score_prediction(pred.bucket, actual_runs)
            pred.status = res["status"]
            pred.actual_runs = actual_runs
            pred.actual_bucket = res["actual_bucket"]
            pred.points = res["points"]
            self.prediction_points[pred.user_id] += int(res["points"])
            self.prediction_total[pred.user_id] += 1
            if res["status"] == "CORRECT":
                self.prediction_correct[pred.user_id] += 1
            settled += 1
        return settled

    async def simulate_delivery(self, override: Optional[dict[str, Any]] = None) -> dict[str, Any]:
        async with self._lock:
            return self._emit_next_delivery_sync(override)

    async def restart_demo_match(self, *, requested_by: str = "admin") -> dict[str, Any]:
        """Archive the previous cycle and restart `demo` at 0/0 (0.0 ov, Innings 1, LIVE).

        Preserves accumulated user prediction points/totals, registered users, and monotonic `global_seq`.
        """
        async with self._lock:
            now_iso = datetime.now(timezone.utc).isoformat()
            self.archived_cycles.append(
                {
                    "matchCycleId": self.match_cycle_id,
                    "cycleNumber": self.cycle_number,
                    "innings": self.state.innings,
                    "score": self.state.total_runs,
                    "wickets": self.state.wickets,
                    "overs": format_overs(self.state.legal_balls),
                    "status": self.state.status,
                    "endedAt": now_iso,
                    "restartedBy": requested_by,
                }
            )
            if len(self.archived_cycles) > 50:
                self.archived_cycles = self.archived_cycles[-50:]
            self.cycle_number += 1
            self.match_cycle_id = str(uuid.uuid4())
            self.cycle_start_seq = self.global_seq
            self.script_index = 0
            self.state = self._new_innings_state(innings=1, target=None)
            summary = self.list_matches()[0]
            return {
                "ok": True,
                "mode": "global",
                "matchId": "demo",
                "matchCycleId": self.match_cycle_id,
                "cycleNumber": self.cycle_number,
                "status": "LIVE",
                "innings": 1,
                "score": 0,
                "wickets": 0,
                "overs": "0.0",
                "lastSeq": self.global_seq,
                "restartedAt": now_iso,
                "match": summary,
            }

    def get_balls_since(self, since_seq: int) -> list[dict[str, Any]]:
        return [b for b in self.all_balls if int(b["seq"]) > since_seq]

    def list_matches(self) -> list[dict[str, Any]]:
        crr = calculate_run_rate(self.state.total_runs, self.state.legal_balls)
        rrr = calculate_required_run_rate(self.state.target, self.state.total_runs, self.state.legal_balls, self.state.max_overs)
        return [
            {
                "id": "demo",
                "mode": "DEMO",
                "isDemo": True,
                "series": "Demo Premier League · Match 24",
                "venue": "Skyline Oval",
                "toss": "Harbour Hurricanes won the toss and elected to bat first",
                "matchCycleId": self.match_cycle_id,
                "cycleNumber": self.cycle_number,
                "status": self.state.status,
                "homeTeam": {"code": "HBH", "name": "Harbour Hurricanes"},
                "awayTeam": {"code": "CPC", "name": "Capital Chargers"},
                "innings": self.state.innings,
                "score": self.state.total_runs,
                "wickets": self.state.wickets,
                "overs": format_overs(self.state.legal_balls),
                "runRate": crr,
                "requiredRunRate": rrr,
                "target": self.state.target,
                "lastSeq": self.global_seq,
                "striker": self.state.striker,
                "nonStriker": self.state.non_striker,
                "currentBowler": self.state.current_bowler,
            }
        ]

    def submit_prediction(self, user: RuntimeUser, *, match_id: str, innings: int, over: int, bucket: str) -> dict[str, Any]:
        if bucket not in PREDICTION_BUCKETS:
            raise ValueError(f"Invalid bucket '{bucket}'. Must be one of {PREDICTION_BUCKETS}.")
        if over < 1 or over > 90:
            raise ValueError("Over must be between 1 and 90.")
        current_completed = self.state.legal_balls // 6
        if innings < self.state.innings:
            raise RuntimeError(f"Innings {innings} is already completed.")
        if innings == self.state.innings:
            if over <= current_completed:
                raise RuntimeError(f"Over {over} is already locked/completed.")
            # Lock on the very first delivery event of the over (including wides/no-balls)
            over_started = (
                (over == current_completed + 1 and (self.state.legal_balls % 6) > 0)
                or any(
                    b.get("matchCycleId") == self.match_cycle_id
                    and int(b.get("innings", 0)) == innings
                    and int(b.get("over", -1)) == over - 1
                    for b in reversed(self.all_balls[-24:])
                )
            )
            if over_started:
                raise RuntimeError(f"Over {over} is already locked because its first delivery has been bowled.")
        key = (user.id, self.match_cycle_id, innings, over)
        if key in self.predictions:
            raise FileExistsError("Duplicate prediction: already submitted for this over.")
        entry = PredictionEntry(
            user_id=user.id,
            user_name=user.name,
            match_id=match_id,
            match_cycle_id=self.match_cycle_id,
            innings=innings,
            over=over,
            bucket=bucket,
            submitted_at=datetime.now(timezone.utc).isoformat(),
        )
        self.predictions[key] = entry
        return {
            "ok": True,
            "matchId": match_id,
            "matchCycleId": self.match_cycle_id,
            "innings": innings,
            "over": over,
            "bucket": bucket,
            "status": entry.status,
            "submittedAt": entry.submitted_at,
        }

    def get_leaderboard(self, match_id: str) -> list[dict[str, Any]]:
        rows = []
        for uid, pts in self.prediction_points.items():
            user = self.users_by_id.get(uid)
            total = self.prediction_total.get(uid, 0)
            correct = self.prediction_correct.get(uid, 0)
            rows.append(
                {
                    "userId": uid,
                    "name": user.name if user else "Fan",
                    "points": pts,
                    "correctPredictions": correct,
                    "totalPredictions": total,
                    "accuracy": round((correct / total) * 100.0, 1) if total > 0 else 0.0,
                    "matchId": match_id,
                }
            )
        rows.sort(key=lambda r: (-r["points"], -r["correctPredictions"], r["name"]))
        for idx, row in enumerate(rows):
            row["rank"] = idx + 1
        return rows

    def post_chat(self, user: RuntimeUser, *, match_id: str, message: str) -> dict[str, Any]:
        # Strict rate limit: max 5 messages per user per 10 seconds -> 429
        now = time.monotonic()
        win = self.chat_rate_windows[user.id]
        while win and now - win[0] > 10.0:
            win.popleft()
        if len(win) >= 5:
            raise OverflowError("Rate limit exceeded: max 5 messages per 10 seconds.")

        ok, reason = moderate_chat_message(message)
        if not ok:
            raise ValueError(reason or "Message rejected by moderation.")

        win.append(now)
        msg = {
            "id": str(uuid.uuid4()),
            "matchId": match_id,
            "userId": user.id,
            "author": user.name,
            "message": message.strip(),
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        self.chat_messages.append(msg)
        if len(self.chat_messages) > 200:
            self.chat_messages = self.chat_messages[-200:]
        return msg

    def answer_question(self, question: str) -> dict[str, Any]:
        q = question.lower().strip()
        batters = list(self.state.batters.values())
        bowlers = list(self.state.bowlers.values())
        crr = calculate_run_rate(self.state.total_runs, self.state.legal_balls)
        rrr = calculate_required_run_rate(self.state.target, self.state.total_runs, self.state.legal_balls, self.state.max_overs)
        overs = format_overs(self.state.legal_balls)

        if "top scorer" in q or "highest scorer" in q or "most runs" in q:
            if not batters:
                return {"answer": "No batting records are available yet for this match.", "grounded": True, "source": "deterministic-facts"}
            top = max(batters, key=lambda b: b["runs"])
            return {
                "answer": f"[DEMO] Top scorer is {top['name']} with {top['runs']} runs off {top['balls']} balls (SR {top['strike_rate']:.1f}).",
                "grounded": True,
                "source": "deterministic-facts",
            }
        if "most wickets" in q or "top bowler" in q or "best bowler" in q:
            if not bowlers:
                return {"answer": "No bowling records are available yet for this match.", "grounded": True, "source": "deterministic-facts"}
            top_b = max(bowlers, key=lambda b: (b["wickets"], -b["economy"]))
            return {
                "answer": f"[DEMO] Leading bowler is {top_b['name']} with {top_b['wickets']} wicket(s) in {top_b['overs']} overs (Econ {top_b['economy']:.2f}).",
                "grounded": True,
                "source": "deterministic-facts",
            }
        if "run rate" in q or "crr" in q or "rrr" in q or "required" in q or "need" in q:
            extra = f" Target is {self.state.target} (RRR {rrr:.2f})." if (self.state.target is not None and rrr is not None) else ""
            return {
                "answer": f"[DEMO] Current score is {self.state.total_runs}/{self.state.wickets} in {overs} overs with a CRR of {crr:.2f}.{extra}",
                "grounded": True,
                "source": "deterministic-facts",
            }
        if "last over" in q or "previous over" in q or "happened" in q or "catch" in q:
            recent = self.all_balls[-6:]
            if not recent:
                return {"answer": "No deliveries recorded yet.", "grounded": True, "source": "deterministic-facts"}
            summary = ", ".join(f"{b['overLabel']} ({b['outcome']})" for b in recent)
            return {
                "answer": f"[DEMO] Last {len(recent)} deliveries: {summary}. Current score: {self.state.total_runs}/{self.state.wickets} ({overs}).",
                "grounded": True,
                "source": "deterministic-facts",
            }
        if any(tok in q for tok in ("salary", "contract", "weather tomorrow", "ticket price", "owner")):
            return {
                "answer": "The current match data cannot answer that question. I only report verified scoring facts for this match.",
                "grounded": True,
                "source": "deterministic-facts",
            }
        return {
            "answer": (
                f"[DEMO] Match is currently {self.state.total_runs}/{self.state.wickets} after {overs} overs "
                f"(CRR {crr:.2f}). {self.state.striker} and {self.state.non_striker} are batting against {self.state.current_bowler}."
            ),
            "grounded": True,
            "source": "deterministic-facts",
        }

    def create_demo_session(self, requested_id: Optional[str] = None) -> DemoSessionState:
        now_iso = datetime.now(timezone.utc).isoformat()
        if requested_id and re.match(r"^demo[-_][a-zA-Z0-9_-]{6,64}$", requested_id):
            existing = self.demo_sessions.get(requested_id)
            if existing is not None:
                existing.last_active = now_iso
                return existing
            sid = requested_id
        else:
            sid = f"demo-{secrets.token_urlsafe(18)}"
        sess = DemoSessionState(
            session_id=sid,
            created_at=now_iso,
            last_active=now_iso,
            recent_activity=[
                {
                    "id": f"act-{int(time.time())}",
                    "type": "session",
                    "title": "Demo Fan session initialized",
                    "detail": "Isolated Demo Account ready for HBH vs CPC Match 24.",
                    "timestamp": now_iso,
                }
            ],
        )
        # Bound memory for long-running processes
        if len(self.demo_sessions) > 2000:
            oldest_key = next(iter(self.demo_sessions))
            self.demo_sessions.pop(oldest_key, None)
        self.demo_sessions[sid] = sess
        return sess

    def get_demo_session(self, session_id: str) -> Optional[DemoSessionState]:
        sess = self.demo_sessions.get(session_id)
        if sess is not None:
            sess.last_active = datetime.now(timezone.utc).isoformat()
        return sess

    def update_demo_session(self, session_id: str, action: str, payload: dict[str, Any]) -> Optional[DemoSessionState]:
        sess = self.get_demo_session(session_id)
        if sess is None:
            return None
        now_iso = datetime.now(timezone.utc).isoformat()
        if action == "update_profile":
            if isinstance(payload.get("displayName"), str) and payload["displayName"].strip():
                sess.display_name = payload["displayName"].strip()[:60]
            if isinstance(payload.get("bio"), str):
                sess.bio = payload["bio"].strip()[:200]
            if isinstance(payload.get("favouriteTeams"), list):
                sess.favourite_teams = [str(t) for t in payload["favouriteTeams"][:12]]
            if isinstance(payload.get("favouritePlayers"), list):
                sess.favourite_players = [str(p) for p in payload["favouritePlayers"][:20]]
        elif action == "add_prediction":
            sess.predictions.insert(0, {**payload, "timestamp": now_iso})
            sess.recent_activity.insert(
                0,
                {
                    "id": f"act-pred-{int(time.time() * 1000)}",
                    "type": "prediction",
                    "title": f"Locked Over {payload.get('over')} prediction ({payload.get('bucket')})",
                    "timestamp": now_iso,
                },
            )
        elif action == "record_quiz":
            earned = int(payload.get("earned", 0))
            sess.quiz_attempts.insert(0, {**payload, "timestamp": now_iso})
            if earned > 0:
                sess.xp_points += earned
                sess.reward_balance += earned
                sess.total_earned += earned
            sess.recent_activity.insert(
                0,
                {
                    "id": f"act-quiz-{int(time.time() * 1000)}",
                    "type": "quiz",
                    "title": f"Completed quiz (+{earned} XP)",
                    "timestamp": now_iso,
                },
            )
        elif action == "redeem_reward":
            cost = int(payload.get("pointsCost", 0))
            name = str(payload.get("rewardName", "Virtual Goodie"))
            if cost <= sess.reward_balance:
                sess.reward_balance -= cost
                sess.total_redeemed += cost
                if name not in sess.unlocked_rewards:
                    sess.unlocked_rewards.append(name)
                sess.recent_activity.insert(
                    0,
                    {
                        "id": f"act-rw-{int(time.time() * 1000)}",
                        "type": "reward",
                        "title": f"Claimed {name} ({cost} pts)",
                        "timestamp": now_iso,
                    },
                )
        sess.recent_activity = sess.recent_activity[:30]
        return sess


hackathon_runtime = HackathonRuntime()
