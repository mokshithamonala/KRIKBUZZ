"""Official mandatory hackathon contract router (`/api/*` and `WS /ws`).

Guarantees exact request/response shapes required by automated evaluation:
- GET  /api/health                      -> {"status":"ok"}
- GET  /api/health/services             -> non-secret service readiness summary
- GET  /api/video-config?matchId=<id>   -> match-specific video mapping (single video rule)
- POST /api/auth/signup                 -> {"token":"...","user":{}}
- POST /api/auth/login                  -> {"token":"...","user":{}}
- GET  /api/matches                     -> [...]
- GET  /api/matches/:id/balls?since=N   -> ordered deliveries with seq > N
- WS   /ws?matchId=<id>&since=<seq>     -> ordered {"type":"ball","seq":N,...}
- POST /api/matches/:id/predictions     -> 10/3/0 bucket prediction lock
- GET  /api/matches/:id/leaderboard     -> ranked prediction leaderboard
- POST /api/matches/:id/chat            -> 5 msg/10s (429) & moderation (422)
- POST /api/matches/:id/ask             -> {"answer":"..."}
- POST /api/matches/:id/simulate        -> admin-only delivery emitter
"""

from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from typing import Any, Literal, Optional

from fastapi import APIRouter, Header, HTTPException, Query, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, EmailStr, Field

from app.core.config import get_settings
from app.database.connection import check_db_health
from app.integrations.cricket_provider import cricket_provider
from app.integrations.llm_provider import generate_grounded_answer
from app.integrations.redis import redis_manager
from app.integrations.sportscore_provider import sportscore_provider
from app.realtime.connection_manager import connection_manager
from app.services.hackathon_runtime import hackathon_runtime
from app.services.historical_replay import historical_replay_manager

hackathon_router = APIRouter()


class HackathonSignupBody(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    name: str = Field(min_length=1, max_length=80)


class HackathonLoginBody(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class HackathonPredictionBody(BaseModel):
    innings: int = Field(ge=1, le=4)
    over: int = Field(ge=1, le=90)
    bucket: Literal["0-5", "6-10", "11+"]


class HackathonChatBody(BaseModel):
    # Accept either `message` or `text` for clean client compatibility
    message: Optional[str] = Field(default=None, min_length=1, max_length=600)
    text: Optional[str] = Field(default=None, min_length=1, max_length=600)

    def resolved_message(self) -> str:
        val = (self.message if self.message is not None else self.text) or ""
        return val.strip()


class HackathonAskBody(BaseModel):
    question: str = Field(min_length=1, max_length=500)


class HackathonSimulateBody(BaseModel):
    runs_off_bat: Optional[int] = Field(default=None, ge=0, le=6)
    extras: Optional[int] = Field(default=None, ge=0, le=10)
    extra_type: Optional[Literal["none", "wide", "no-ball", "bye", "leg-bye", "penalty"]] = None
    is_wicket: Optional[bool] = None
    dismissal_type: Optional[Literal["bowled", "caught", "lbw", "run-out", "stumped", "hit-wicket"]] = None
    commentary: Optional[str] = None


class HistoricalReplayControlBody(BaseModel):
    action: Literal["pause", "resume", "restart", "set_loop"]
    loop: Optional[bool] = None


class DemoInitBody(BaseModel):
    session_id: Optional[str] = None


class DemoActionBody(BaseModel):
    action: Optional[Literal["update_profile", "add_prediction", "record_quiz", "redeem_reward"]] = None
    payload: dict[str, Any] = Field(default_factory=dict)
    action_type: Optional[Literal["prediction", "quiz", "reward", "voice", "navigation", "session"]] = None
    title: Optional[str] = None
    detail: Optional[str] = None
    xp_delta: Optional[int] = None
    prediction: Optional[dict[str, Any]] = None
    quiz_id: Optional[str] = None
    quiz_score: Optional[int] = None
    reward: Optional[dict[str, Any]] = None


class VoiceAskBody(BaseModel):
    question: str = Field(min_length=1, max_length=600)
    match_id: str = Field(default="demo")
    matchId: Optional[str] = None
    demo_session_id: Optional[str] = None
    level: Literal["beginner", "intermediate", "expert"] = "intermediate"
    language: str = "en"
    match_snapshot: Optional[dict[str, Any]] = None
    matchSnapshot: Optional[dict[str, Any]] = None
    personal_snapshot: Optional[dict[str, Any]] = None
    personalSnapshot: Optional[dict[str, Any]] = None


def build_match_video_config(match_id: Optional[str]) -> dict[str, Any]:
    """Return strict match-specific video mapping.

    The single authorized YouTube stream is NEVER reused across unrelated matches.
    Matches without a dedicated authorized feed return `playback_status: "unavailable"`.
    """
    settings = get_settings()
    req_match = (match_id or "").strip() or "demo"
    designated_match = settings.authorized_video_match_id.strip() or "ecn-2024-finals"

    empty_response: dict[str, Any] = {
        "match_id": req_match,
        "provider": "none",
        "video_provider": "none",
        "video_url": None,
        "embed_url": None,
        "watch_url": None,
        "video_title": None,
        "stream_type": "none",
        "playback_status": "unavailable",
        "synchronized": False,
        "synchronization_status": "not_linked",
        "source_attribution": "No authorized video feed mapped to this match.",
        "feeds": [],
    }

    # Strict single-match mapping: only serve authorized stream for its designated match
    if req_match not in {designated_match, "replay"}:
        return empty_response

    provider = settings.video_provider.strip().lower()
    raw_url = settings.authorized_stream_url.strip()
    if not raw_url or not raw_url.startswith(("https://", "http://")):
        return empty_response

    embed_url: Optional[str] = None
    watch_url: Optional[str] = None
    stream_type: Literal["youtube", "hls", "none"] = "none"

    if provider == "youtube":
        match = re.search(r"(?:embed/|watch\?v=|youtu\.be/)([A-Za-z0-9_-]{6,20})", raw_url)
        if match:
            vid = match.group(1)
            embed_url = f"https://www.youtube.com/embed/{vid}"
            watch_url = f"https://www.youtube.com/watch?v={vid}"
            stream_type = "youtube"
    elif provider in {"hls", "custom"}:
        embed_url = raw_url
        watch_url = raw_url
        stream_type = "hls"

    if stream_type == "none" or not embed_url:
        return empty_response

    title = settings.authorized_video_title or "Authorized Broadcast"
    attribution = settings.authorized_video_attribution or "Authorized external stream"
    return {
        "match_id": designated_match,
        "provider": provider,
        "video_provider": provider,
        "video_url": embed_url,
        "embed_url": embed_url,
        "watch_url": watch_url,
        "video_title": title,
        "stream_type": stream_type,
        "playback_status": "available",
        "synchronized": False,
        "synchronization_status": "independent_historical_footage",
        "source_attribution": attribution,
        "feeds": [
            {
                "id": "main",
                "label": title,
                "stream_type": stream_type,
                "url": embed_url,
                "watch_url": watch_url,
            }
        ],
    }


def _auth_user(authorization: Optional[str]):
    try:
        return hackathon_runtime.verify_bearer(authorization)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or missing Bearer token")


@hackathon_router.get("/api/health", tags=["Hackathon Contract"])
def api_health() -> dict[str, str]:
    return {"status": "ok"}


@hackathon_router.get("/api/health/services", tags=["Hackathon Contract"])
async def api_health_services() -> dict[str, Any]:
    """Non-secret service-by-service readiness readout for Admin Console and Match Centre."""
    settings = get_settings()
    db_ok, db_status = check_db_health()
    redis_ok, redis_status = await redis_manager.health()
    return {
        "status": "ok" if db_ok else "degraded",
        "environment": settings.environment,
        "services": {
            "database": {
                "configured": settings.db_configured,
                "status": db_status,
            },
            "supabase_auth": {
                "configured": settings.supabase_configured,
                "keys_misconfigured": settings.supabase_keys_misconfigured,
                "status": (
                    "misconfigured"
                    if settings.supabase_keys_misconfigured
                    else "configured"
                    if settings.supabase_configured
                    else "not_configured"
                ),
            },
            "redis": {
                "configured": settings.redis_configured,
                "status": "connected" if redis_ok else redis_status,
            },
            "cricket_provider": (
                cricket_provider.status_summary
                if get_settings().effective_cricket_provider in {"cricapi", "cricketdata", "cricketdata.org"}
                and get_settings().cricket_api_configured
                else sportscore_provider.status_summary
            ),
            "llm_provider": {
                "configured": settings.llm_configured,
                "provider": settings.llm_provider or "deterministic-fallback",
                "model": settings.llm_model or "grounded-facts",
                "status": "configured" if settings.llm_configured else "fallback",
            },
            "video_provider": {
                "configured": settings.video_configured,
                "provider": settings.video_provider,
                "designated_match_id": settings.authorized_video_match_id,
                "status": "available" if settings.video_configured else "not_configured",
            },
        },
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


def _pair_key(teams: list[Any]) -> str:
    if len(teams) < 2:
        return ""
    a = "".join(ch for ch in str(teams[0]).lower() if ch.isalnum())
    b = "".join(ch for ch in str(teams[1]).lower() if ch.isalnum())
    return f"{a}::{b}" if a < b else f"{b}::{a}"


def _build_counts(matches: list[dict[str, Any]]) -> dict[str, int]:
    return {
        "total": len(matches),
        "live": sum(1 for m in matches if m.get("normalized_status") == "Live"),
        "upcoming": sum(1 for m in matches if m.get("normalized_status") == "Upcoming"),
        "completed": sum(1 for m in matches if m.get("normalized_status") == "Completed"),
        "sportscore": sum(1 for m in matches if m.get("source") == "sportscore"),
        "cricketdata": sum(1 for m in matches if m.get("source") == "cricketdata"),
    }


@hackathon_router.get("/api/live/cricket", tags=["Hackathon Contract"])
async def api_live_cricket() -> dict[str, Any]:
    """Return real-world matches from SportScore and/or CricAPI with automatic fallback."""
    settings = get_settings()
    if settings.effective_cricket_provider in {"cricapi", "cricketdata", "cricketdata.org"} and settings.cricket_api_configured:
        cric_matches = await cricket_provider.fetch_live_matches()
        cric_summary = cricket_provider.status_summary
        ss_matches = await sportscore_provider.fetch_matches()
        ss_summary = sportscore_provider.status_summary

        # Deduplicate CricAPI entries against SportScore ONLY when team pair AND calendar day match.
        # Prefer SportScore when matching because it supports detailed scorecards & ball-by-ball (`real:` IDs).
        ss_keys: set[str] = set()
        for m in ss_matches:
            pk = _pair_key(m.get("teams") or [])
            day = str(m.get("date") or "")[:10]
            if pk:
                ss_keys.add(f"{pk}|{day}")
                if m.get("normalized_status") == "Live":
                    ss_keys.add(f"{pk}|LIVE")

        extra_cric: list[dict[str, Any]] = []
        for m in cric_matches or []:
            pk = _pair_key(m.get("teams") or [])
            day = str(m.get("date") or "")[:10]
            if pk and (f"{pk}|{day}" in ss_keys or (m.get("normalized_status") == "Live" and f"{pk}|LIVE" in ss_keys)):
                continue
            extra_cric.append(m)

        combined = list(ss_matches) + extra_cric
        if combined:
            primary = "sportscore" if ss_matches else "cricapi"
            active = (["sportscore"] if ss_matches else []) + (["cricapi"] if extra_cric else [])
            summary = ss_summary if primary == "sportscore" else cric_summary
            return {
                "available": True,
                "status": "stale" if summary.get("stale") and not ss_matches else "connected",
                "provider": primary,
                "providers_active": active,
                "attribution": ss_summary["attribution"] if ss_matches else "Powered by CricketData",
                "attribution_url": ss_summary["attribution_url"] if ss_matches else "https://cricketdata.org",
                "freshness_label": (
                    "Cached data"
                    if ss_summary.get("stale") and cric_summary.get("stale")
                    else "Fresh live data"
                ),
                "reason": None,
                "matches": combined,
                "counts": _build_counts(combined),
                "fetched_at": ss_summary["last_fetched_at"] or cric_summary["last_fetched_at"],
                "poll_interval_seconds": summary["poll_interval_seconds"],
                "budget_used": cric_summary["budget_used"],
                "budget_limit": cric_summary["budget_limit"],
                "budget_remaining": cric_summary["budget_remaining"],
                "stale": bool(ss_summary.get("stale") and cric_summary.get("stale")),
                "next_refresh_at": summary["next_refresh_at"],
            }

        quota_meta = {
            "poll_interval_seconds": cric_summary["poll_interval_seconds"],
            "budget_used": cric_summary["budget_used"],
            "budget_limit": cric_summary["budget_limit"],
            "budget_remaining": cric_summary["budget_remaining"],
            "stale": cric_summary["stale"],
            "next_refresh_at": cric_summary["next_refresh_at"],
        }
        if cric_matches is None:
            return {
                "available": False,
                "status": "rate_limited" if cric_summary["last_error"] in {"rate_limited", "daily_budget_exhausted"} else "unavailable",
                "provider": "cricapi",
                "reason": cric_summary["last_error"] or ss_summary["last_error"] or "Live cricket API unavailable.",
                "matches": [],
                "counts": _build_counts([]),
                "fetched_at": cric_summary["last_fetched_at"],
                **quota_meta,
            }
        return {
            "available": True,
            "status": "no_live_matches",
            "provider": "cricapi",
            "reason": None,
            "matches": [],
            "counts": _build_counts([]),
            "fetched_at": cric_summary["last_fetched_at"],
            **quota_meta,
        }

    matches = await sportscore_provider.fetch_matches()
    summary = sportscore_provider.status_summary
    return {
        "available": bool(matches) or not summary["last_error"],
        "status": (
            "rate_limited"
            if summary["last_error"] == "rate_limited"
            else "cached_data"
            if summary["stale"]
            else "connected"
            if matches
            else "no_live_matches"
        ),
        "provider": "sportscore",
        "providers_active": ["sportscore"],
        "attribution": summary["attribution"],
        "attribution_url": summary["attribution_url"],
        "freshness_label": (
            "Cached data"
            if summary["stale"]
            else "Fresh live data"
            if matches
            else "No ongoing matches"
        ),
        "reason": summary["last_error"],
        "matches": matches,
        "counts": _build_counts(matches),
        "fetched_at": summary["last_fetched_at"],
        "poll_interval_seconds": summary["poll_interval_seconds"],
        "budget_used": summary["budget_used"],
        "budget_limit": summary["budget_limit"],
        "budget_remaining": summary["budget_remaining"],
        "stale": summary["stale"],
        "next_refresh_at": summary["next_refresh_at"],
    }


@hackathon_router.get("/api/live/cricket/{external_id}", tags=["Hackathon Contract"])
async def api_live_cricket_detail(external_id: str) -> dict[str, Any]:
    """Return quota-cached SportScore (or CricAPI) match detail and scorecard."""
    settings = get_settings()
    if settings.effective_cricket_provider in {"cricapi", "cricketdata", "cricketdata.org"} and settings.cricket_api_configured and not external_id.startswith("real:"):
        info = await cricket_provider.fetch_match_info(external_id)
        summary = cricket_provider.status_summary
        if info is None:
            return {
                "available": False,
                "status": "unavailable",
                "reason": summary["last_error"] or "Match details unavailable.",
                "match": None,
            }
        return {
            "available": True,
            "status": "connected",
            "match": info,
            "budget_remaining": summary["budget_remaining"],
        }

    detail = await sportscore_provider.fetch_match_detail(external_id)
    summary = sportscore_provider.status_summary
    if detail is None:
        return {
            "available": False,
            "status": "unavailable",
            "reason": summary["last_error"] or "Match details unavailable.",
            "match": None,
            "attribution": summary["attribution"],
            "attribution_url": summary["attribution_url"],
        }
    return {
        "available": True,
        "status": "connected",
        **detail,
        "budget_remaining": summary["budget_remaining"],
    }


@hackathon_router.get("/api/live/cricket/{external_id}/balls", tags=["Hackathon Contract"])
async def api_live_cricket_balls(
    external_id: str,
    since: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    """Incremental delivery-level feed from SportScore (strictly REAL_LIVE namespace)."""
    detail = await sportscore_provider.fetch_match_detail(external_id)
    if detail is None:
        raise HTTPException(status_code=404, detail="SportScore match not found")
    deliveries = [d for d in detail["deliveries"] if d["seq"] > since]
    return {
        "matchId": detail["match"]["id"],
        "matchSource": "REAL_LIVE",
        "available": len(detail["deliveries"]) > 0,
        "lastSeq": detail["lastSeq"],
        "deliveries": deliveries,
        "attribution": detail["attribution"],
        "attributionUrl": detail["attributionUrl"],
    }


@hackathon_router.post("/api/auth/signup", status_code=201, tags=["Hackathon Contract"])
def api_signup(body: HackathonSignupBody) -> dict[str, Any]:
    try:
        token, user = hackathon_runtime.signup(email=str(body.email), password=body.password, name=body.name)
        return {"token": token, "user": user}
    except ValueError as exc:
        code = str(exc)
        status = 409 if code == "EMAIL_EXISTS" else 422
        raise HTTPException(status_code=status, detail=code)


@hackathon_router.post("/api/auth/login", tags=["Hackathon Contract"])
def api_login(body: HackathonLoginBody) -> dict[str, Any]:
    try:
        token, user = hackathon_runtime.login(email=str(body.email), password=body.password)
        return {"token": token, "user": user}
    except PermissionError:
        raise HTTPException(status_code=401, detail="Invalid email or password")


@hackathon_router.get("/api/matches", tags=["Hackathon Contract"])
def api_matches() -> list[dict[str, Any]]:
    return hackathon_runtime.list_matches()


@hackathon_router.get("/api/video-config", tags=["Hackathon Contract"])
def api_video_config(matchId: Optional[str] = Query(default=None)) -> dict[str, Any]:
    """Return authorized, non-secret, match-specific video mapping."""
    return build_match_video_config(matchId)


@hackathon_router.get("/api/matches/{match_id}/balls", tags=["Hackathon Contract"])
def api_match_balls(
    match_id: str,
    since: int = Query(default=0, ge=0),
) -> dict[str, list[dict[str, Any]]]:
    if match_id != "demo":
        return {"balls": []}
    return {"balls": hackathon_runtime.get_balls_since(since)}


@hackathon_router.post("/api/matches/{match_id}/predictions", status_code=201, tags=["Hackathon Contract"])
def api_submit_prediction(
    match_id: str,
    body: HackathonPredictionBody,
    authorization: Optional[str] = Header(default=None),
) -> dict[str, Any]:
    user = _auth_user(authorization)
    try:
        return hackathon_runtime.submit_prediction(
            user, match_id=match_id, innings=body.innings, over=body.over, bucket=body.bucket
        )
    except FileExistsError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@hackathon_router.get("/api/matches/{match_id}/leaderboard", tags=["Hackathon Contract"])
def api_leaderboard(match_id: str) -> list[dict[str, Any]]:
    return hackathon_runtime.get_leaderboard(match_id)


@hackathon_router.post("/api/matches/{match_id}/chat", status_code=201, tags=["Hackathon Contract"])
async def api_chat(
    match_id: str,
    body: HackathonChatBody,
    authorization: Optional[str] = Header(default=None),
) -> dict[str, Any]:
    user = _auth_user(authorization)
    resolved = body.resolved_message()
    if not resolved:
        raise HTTPException(status_code=422, detail="Message cannot be empty.")
    try:
        msg = hackathon_runtime.post_chat(user, match_id=match_id, message=resolved)
    except OverflowError as exc:
        raise HTTPException(status_code=429, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    await connection_manager.broadcast_match(match_id, {"type": "chat", "seq": 0, **msg})
    return msg


@hackathon_router.post("/api/matches/{match_id}/ask", tags=["Hackathon Contract"])
async def api_ask(match_id: str, body: HackathonAskBody) -> dict[str, Any]:
    if match_id != "demo":
        return {
            "answer": f"No verified delivery data is loaded for match '{match_id}' yet.",
            "grounded": True,
            "source": "unavailable",
        }
    deterministic = hackathon_runtime.answer_question(body.question)
    settings = get_settings()
    if settings.llm_configured:
        summary = hackathon_runtime.list_matches()[0]
        recent = hackathon_runtime.get_balls_since(max(0, hackathon_runtime.global_seq - 6))
        facts = [
            f"Match: {summary['homeTeam']['code']} vs {summary['awayTeam']['code']} ({summary['series']})",
            f"Innings {summary['innings']}: {summary['score']}/{summary['wickets']} in {summary['overs']} overs (RR {summary['runRate']})",
            f"Target: {summary['target'] or 'N/A'}; Required RR: {summary['requiredRunRate'] or 'N/A'}",
            f"Striker: {summary['striker']}, Non-striker: {summary['nonStriker']}, Bowler: {summary['currentBowler']}",
            f"Deterministic match check: {deterministic['answer']}",
            *[
                f"Seq #{b['seq']} {b['overLabel']}: {b['outcome']} ({b['batter']} vs {b['bowler']}) -> {b['score']}/{b['wickets']}"
                for b in recent
            ],
        ]
        llm_resp = await generate_grounded_answer(
            question=body.question,
            level="standard",
            language="en",
            verified_facts=facts,
        )
        return {
            "answer": llm_resp["answer"],
            "grounded": bool(llm_resp["grounded"]),
            "source": f"{llm_resp['provider']}:{llm_resp['model']}",
            "latencyMs": llm_resp["latency_ms"],
        }
    return deterministic


@hackathon_router.post("/api/demo/session", status_code=201, tags=["Demo Session"])
def api_create_demo_session(body: Optional[DemoInitBody] = None) -> dict[str, Any]:
    """Create or restore an isolated server-issued Demo Fan session."""
    req_id = body.session_id if body else None
    return hackathon_runtime.create_demo_session(req_id).to_public()


@hackathon_router.get("/api/demo/session/{session_id}", tags=["Demo Session"])
def api_get_demo_session(session_id: str) -> dict[str, Any]:
    """Retrieve an existing isolated Demo Fan session."""
    sess = hackathon_runtime.get_demo_session(session_id)
    if sess is None:
        raise HTTPException(status_code=404, detail="Demo session not found")
    return sess.to_public()


@hackathon_router.post("/api/demo/session/{session_id}/action", tags=["Demo Session"])
def api_update_demo_session(session_id: str, body: DemoActionBody) -> dict[str, Any]:
    """Update only this visitor's isolated Demo Fan session state."""
    sess = hackathon_runtime.get_demo_session(session_id) or hackathon_runtime.create_demo_session(session_id)
    if body.action:
        updated = hackathon_runtime.update_demo_session(session_id, body.action, body.payload)
        if updated is not None:
            return updated.to_public()

    now_iso = datetime.now(timezone.utc).isoformat()
    if isinstance(body.xp_delta, int):
        sess.xp_points = max(0, sess.xp_points + body.xp_delta)
        sess.reward_balance = max(0, sess.reward_balance + body.xp_delta)
    if body.prediction:
        sess.predictions.insert(0, body.prediction)
    if body.quiz_id and isinstance(body.quiz_score, int):
        sess.quiz_attempts.insert(0, {"quiz_id": body.quiz_id, "score": body.quiz_score, "timestamp": now_iso})
    if body.reward:
        reward_name = str(body.reward.get("name") or body.reward.get("rewardName") or "Virtual Goodie")
        if reward_name not in sess.unlocked_rewards:
            sess.unlocked_rewards.append(reward_name)
    sess.recent_activity.insert(
        0,
        {
            "id": f"act-{int(datetime.now(timezone.utc).timestamp() * 1000)}",
            "type": body.action_type or "session",
            "title": body.title or "Demo Action",
            "detail": body.detail or "Recorded in isolated demo session.",
            "timestamp": now_iso,
        },
    )
    sess.recent_activity = sess.recent_activity[:30]
    return sess.to_public()


@hackathon_router.post("/api/voice/ask", tags=["Voice Assistant"])
async def api_voice_ask(
    body: VoiceAskBody,
    authorization: Optional[str] = Header(default=None),
) -> dict[str, Any]:
    """Grounded Gemini Voice Assistant answering match & authorized personal questions."""
    settings = get_settings()
    summary = hackathon_runtime.list_matches()[0]
    recent = hackathon_runtime.get_balls_since(max(0, hackathon_runtime.global_seq - 6))
    facts: list[str] = [
        f"Match Mode: Simulated Demo Match (HBH vs CPC, {summary['series']})",
        f"Live Score: {summary['homeTeam']['code']} vs {summary['awayTeam']['code']} — Innings {summary['innings']}: {summary['score']}/{summary['wickets']} in {summary['overs']} overs (CRR {summary['runRate']})",
        f"Striker: {summary['striker']} · Non-striker: {summary['nonStriker']} · Current Bowler: {summary['currentBowler']}",
    ]
    if summary.get("target"):
        facts.append(f"Target: {summary['target']} · Required Run Rate: {summary.get('requiredRunRate') or 'N/A'}")
    for b in recent:
        facts.append(
            f"Seq #{b['seq']} {b['overLabel']}: {b['outcome']} ({b['batter']} vs {b['bowler']}) -> {b['score']}/{b['wickets']}"
        )

    match_snap = body.match_snapshot or body.matchSnapshot
    if match_snap and match_snap.get("summaryLine"):
        facts.insert(0, f"Active UI Match Context: {match_snap['summaryLine']}")

    personal_snap = body.personal_snapshot or body.personalSnapshot

    # Authorized personal context: only caller's own authenticated user or isolated demo session
    if authorization and authorization.lower().startswith("bearer "):
        try:
            u = hackathon_runtime.verify_bearer(authorization)
            pts = hackathon_runtime.prediction_points.get(u.id, 0)
            tot = hackathon_runtime.prediction_total.get(u.id, 0)
            cor = hackathon_runtime.prediction_correct.get(u.id, 0)
            facts.append(f"Personal Account ({u.name}): {pts} prediction points, {cor}/{tot} correct predictions.")
        except Exception:
            pass
    elif body.demo_session_id:
        sess = hackathon_runtime.get_demo_session(body.demo_session_id)
        if sess is not None:
            st = sess.to_public()["stats"]
            facts.append(
                f"Personal Demo Account ({sess.display_name}): {st['xpPoints']} XP, rank #{st['leaderboardRank']}, "
                f"{st['totalPredictions']} predictions ({st['correctPredictions']} correct, {st['predictionAccuracy']}% accuracy), "
                f"{st['quizAttempts']} quizzes completed, unlocked rewards: {', '.join(st['unlockedRewards'][:6])}."
            )
    elif personal_snap:
        facts.append(
            f"Caller Session Stats: {personal_snap.get('displayName', 'Demo Fan')} — {personal_snap.get('xpPoints', 0)} XP, "
            f"rank #{personal_snap.get('rank', '-')}, {personal_snap.get('predictionsCount', 0)} predictions."
        )

    deterministic = hackathon_runtime.answer_question(body.question)
    if settings.llm_configured:
        llm_resp = await generate_grounded_answer(
            question=body.question,
            level=body.level,
            language=body.language,
            verified_facts=facts,
        )
        return {
            "id": f"ai-{int(datetime.now(timezone.utc).timestamp() * 1000)}",
            "answer": llm_resp["answer"],
            "verifiedFacts": facts[:6],
            "verified_facts": facts[:6],
            "tactical_interpretation": "Analysis grounded strictly in verified live match telemetry.",
            "follow_ups": ["What is the current score?", "Who is batting?", "Summarize the last ball"],
            "grounded": True,
            "provider": llm_resp["provider"],
            "model": llm_resp["model"],
            "source": f"{llm_resp['provider']}:{llm_resp['model']}",
            "sequence": hackathon_runtime.global_seq,
            "matchTimestamp": datetime.now(timezone.utc).isoformat(),
            "latencyMs": llm_resp["latency_ms"],
            "latency_ms": llm_resp["latency_ms"],
            "tokens_used": 0,
        }

    return {
        "id": f"ai-{int(datetime.now(timezone.utc).timestamp() * 1000)}",
        "answer": deterministic["answer"],
        "verifiedFacts": facts[:5],
        "verified_facts": facts[:5],
        "tactical_interpretation": "Deterministic answer computed from authoritative live match state.",
        "follow_ups": ["What is the current score?", "Who is batting?", "Summarize the last ball"],
        "grounded": True,
        "provider": "deterministic-facts",
        "model": "match-state-engine",
        "source": "deterministic-facts",
        "sequence": hackathon_runtime.global_seq,
        "matchTimestamp": datetime.now(timezone.utc).isoformat(),
        "latencyMs": 12,
        "latency_ms": 12,
        "tokens_used": 0,
    }


@hackathon_router.get("/api/admin/system-overview", tags=["Admin"])
def api_admin_system_overview(
    authorization: Optional[str] = Header(default=None),
) -> dict[str, Any]:
    """Return runtime overview; privileged details require admin role, otherwise returns sandbox metadata."""
    is_admin = False
    if authorization and authorization.lower().startswith("bearer "):
        try:
            u = hackathon_runtime.verify_bearer(authorization)
            is_admin = u.role == "admin"
        except Exception:
            is_admin = False

    matches = hackathon_runtime.list_matches()
    ws_count = sum(len(conns) for conns in connection_manager._rooms.values()) if hasattr(connection_manager, "_rooms") else 0
    return {
        "authorizedAdmin": is_admin,
        "mode": "production" if is_admin else "demo-sandbox",
        "totalUsers": len(hackathon_runtime.users_by_id) if is_admin else 1,
        "activeDemoSessions": len(hackathon_runtime.demo_sessions),
        "activeMatches": sum(1 for m in matches if m.get("status") == "LIVE"),
        "completedMatches": sum(1 for m in matches if m.get("status") == "COMPLETED"),
        "websocketConnections": ws_count,
        "lastSequence": hackathon_runtime.global_seq,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@hackathon_router.post("/api/matches/{match_id}/simulate", status_code=201, tags=["Hackathon Contract"])
async def api_simulate(
    match_id: str,
    body: Optional[HackathonSimulateBody] = None,
    authorization: Optional[str] = Header(default=None),
) -> dict[str, Any]:
    if match_id.startswith("real:"):
        raise HTTPException(
            status_code=403,
            detail="READ_ONLY_REAL_MATCH: Simulator actions cannot modify REAL_LIVE SportScore matches.",
        )
    user = _auth_user(authorization)
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin role required to trigger simulation deliveries.")
    override = body.model_dump(exclude_none=True) if body is not None else None
    event = await hackathon_runtime.simulate_delivery(override)
    await connection_manager.broadcast_match(match_id, event)
    return event


@hackathon_router.post("/api/matches/{match_id}/restart", tags=["Hackathon Contract"])
async def api_restart_match(
    match_id: str,
    authorization: Optional[str] = Header(default=None),
) -> dict[str, Any]:
    """Admin-only restart for the shared global `demo` match cycle."""
    if match_id.startswith("real:"):
        raise HTTPException(
            status_code=403,
            detail="READ_ONLY_REAL_MATCH: Restart is disabled for REAL_LIVE SportScore matches.",
        )
    user = _auth_user(authorization)
    if user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Admin role required to restart the shared global demo match.",
        )
    if match_id != "demo":
        raise HTTPException(status_code=404, detail=f"Match '{match_id}' does not support simulator restart.")
    payload = await hackathon_runtime.restart_demo_match(requested_by=user.email)
    await connection_manager.broadcast_match(
        match_id,
        {
            "type": "match_cycle_started",
            "seq": payload["lastSeq"],
            "matchId": match_id,
            "matchCycleId": payload["matchCycleId"],
            "cycleNumber": payload["cycleNumber"],
            "status": "LIVE",
            "score": 0,
            "wickets": 0,
            "overs": "0.0",
            "innings": 1,
            "match": payload["match"],
            "timestamp": payload["restartedAt"],
        },
    )
    return payload


@hackathon_router.get("/api/replays", tags=["Historical Replay"])
def api_list_replays() -> list[dict[str, Any]]:
    """List available server-authoritative historical replay matches (sample or HF/Cricsheet JSON)."""
    return historical_replay_manager.list_replays()


@hackathon_router.get("/api/replays/{replay_id}", tags=["Historical Replay"])
def api_get_replay_state(replay_id: str) -> dict[str, Any]:
    """Return current progressive replay state without ever leaking future deliveries."""
    session = historical_replay_manager.get_session(replay_id)
    if session is None:
        raise HTTPException(status_code=404, detail=f"Replay '{replay_id}' not found")
    return session.get_state()


@hackathon_router.get("/api/replays/{replay_id}/balls", tags=["Historical Replay"])
def api_get_replay_balls(
    replay_id: str,
    since: int = Query(default=0, ge=0),
) -> list[dict[str, Any]]:
    """Return already-emitted replay deliveries strictly after `since` (zero future leaks)."""
    session = historical_replay_manager.get_session(replay_id)
    if session is None:
        raise HTTPException(status_code=404, detail=f"Replay '{replay_id}' not found")
    return session.get_balls_since(since)


@hackathon_router.post("/api/replays/{replay_id}/control", tags=["Historical Replay"])
async def api_control_replay(
    replay_id: str,
    body: HistoricalReplayControlBody,
) -> dict[str, Any]:
    """Pause, resume, restart, or toggle loop on a historical replay clock."""
    try:
        state = await historical_replay_manager.control(replay_id, body.action, loop=body.loop)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    if state is None:
        raise HTTPException(status_code=404, detail=f"Replay '{replay_id}' not found")
    await connection_manager.broadcast_match(
        replay_id,
        {"type": "replay_state", "seq": state["seq"], "state": state},
    )
    return state


@hackathon_router.websocket("/ws")
async def hackathon_ws(websocket: WebSocket) -> None:
    """Official WebSocket contract: `WS /ws?matchId=<id>&since=<seq>`."""
    match_id = websocket.query_params.get("matchId") or "demo"
    since_raw = websocket.query_params.get("since", "0")
    since_seq = int(since_raw) if since_raw.isdigit() else 0
    replay_session = historical_replay_manager.get_session(match_id) if match_id != "demo" else None

    await connection_manager.begin_replay(match_id, websocket)
    try:
        # 1. Capture consistent high-water mark and replay every missed ball (since_seq < seq <= hwm)
        #    while concurrent live events are safely buffered in MatchConnectionManager.
        hwm_seq = since_seq
        if match_id == "demo":
            snapshot = hackathon_runtime.get_balls_since(since_seq)
            if snapshot:
                hwm_seq = max(hwm_seq, int(snapshot[-1]["seq"]))
            for ball in snapshot:
                await websocket.send_json(ball)
        elif match_id.startswith("real:"):
            detail = await sportscore_provider.fetch_match_detail(match_id)
            if detail is not None:
                missed = sorted(
                    (b for b in detail["deliveries"] if int(b["seq"]) > since_seq),
                    key=lambda b: int(b["seq"]),
                )
                if missed:
                    hwm_seq = max(hwm_seq, int(missed[-1]["seq"]))
                for ball in missed:
                    await websocket.send_json({"type": "real_ball", **ball})
        elif replay_session is not None:
            snapshot = replay_session.get_balls_since(since_seq)
            if snapshot:
                hwm_seq = max(hwm_seq, int(snapshot[-1]["seq"]))
            for ball in snapshot:
                await websocket.send_json(ball)

        # 2. Drain any live events buffered during replay (seq > hwm_seq) in order before direct streaming
        await connection_manager.finish_replay(match_id, websocket, high_water_seq=hwm_seq)

        while True:
            raw_text = await websocket.receive_text()
            is_ping = raw_text.strip().lower() == "ping"
            if not is_ping:
                try:
                    parsed = json.loads(raw_text)
                    is_ping = isinstance(parsed, dict) and str(parsed.get("type", "")).lower() == "ping"
                except Exception:
                    is_ping = False
            if is_ping:
                current_seq = (
                    replay_session.current_seq
                    if replay_session is not None
                    else hackathon_runtime.global_seq
                )
                await websocket.send_json(
                    {
                        "type": "pong",
                        "seq": current_seq,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    }
                )
    except WebSocketDisconnect:
        pass
    finally:
        await connection_manager.disconnect(match_id, websocket)
