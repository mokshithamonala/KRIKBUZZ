"""Centralized SportScore Cricket API adapter for the Krikbuzz Render backend.

Verified live against https://sportscore.com on 2026-12-27:
  - GET /api/v1/cricket/live/
  - GET /api/widget/matches/?sport=cricket&limit=100
  - GET /api/widget/match/?sport=cricket&slug=<slug> (or id=<id>)
  - GET /api/widget/team/?sport=cricket&slug=<team-slug>

Free-tier notes:
  - No API key required (optional SPORTSCORE_API_KEY header if registered).
  - Edge cache max-age=60s; default backend poll interval matches 60s.
  - Visible "Powered by SportScore" attribution link to https://sportscore.com required.
  - Ball-by-ball (`cricket_commentary`) provides over, ball, runs, and extra (WD/NB/B/LB),
    NOT per-ball batter/bowler names, wicket flags, commentary text, or timestamps.
"""

from __future__ import annotations

import asyncio
import re
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from app.core.config import get_settings

SPORTSCORE_BASE_URL = "https://sportscore.com"
SPORTSCORE_ATTRIBUTION = "Powered by SportScore"
SPORTSCORE_ATTRIBUTION_URL = "https://sportscore.com"
BASE_BACKOFF_SECONDS = 5.0
MAX_BACKOFF_SECONDS = 120.0


def _sanitize_slug(raw: str) -> str:
    value = raw[5:] if raw.startswith("real:") else raw
    value = value.strip().lower().strip("/")
    part = value.split("/")[-1] if value else ""
    return re.sub(r"[^a-z0-9-]", "", part)[:120]


def _extract_slug(raw: dict[str, Any]) -> str:
    url = str(raw.get("url") or "").strip()
    if url:
        slug = _sanitize_slug(url)
        if slug:
            return slug
    home = _sanitize_slug(str(raw.get("home_slug") or raw.get("home") or "home"))
    away = _sanitize_slug(str(raw.get("away_slug") or raw.get("away") or "away"))
    mid = re.sub(r"[^a-z0-9]", "", str(raw.get("id") or "").lower())[:8]
    return f"{away}-vs-{home}-{mid}" if mid else f"{away}-vs-{home}"


def _classify_status(raw_status: str, status_text: str) -> str:
    s = (raw_status or "").strip().lower()
    t = (status_text or "").strip().lower()
    if s in {"cancelled", "canceled"} or "cancel" in t:
        return "Cancelled"
    if s == "abandoned" or "abandoned" in t or "no result" in t or "washed out" in t:
        return "Abandoned"
    if s in {"finished", "ended", "completed"} or any(
        tok in t for tok in ("finished", "won by", "match tied", "match drawn", "result")
    ):
        return "Completed"
    if s in {"postponed", "delayed"} or any(
        tok in t for tok in ("delayed", "rain", "postponed", "bad light")
    ):
        return "Delayed"
    if any(tok in t for tok in ("end of day", "stumps", "innings break", "lunch", "tea", "drinks")):
        return "Innings Break"
    if s in {"live", "inprogress"} or any(tok in t for tok in ("in progress", "innings", "live")):
        return "Live"
    return "Upcoming"


def _normalize_summary(raw: dict[str, Any], fetched_at: str) -> dict[str, Any]:
    home = str(raw.get("home") or "Home Team").strip()
    away = str(raw.get("away") or "Away Team").strip()
    competition = str(raw.get("competition") or "Cricket").strip()
    slug = _extract_slug(raw)
    status_text = str(raw.get("status_text") or raw.get("status") or "Scheduled").strip()
    norm_status = _classify_status(str(raw.get("status") or ""), status_text)

    home_innings = [
        {
            "runs": int(i.get("runs") or 0),
            "wickets": int(i.get("wickets") or 0),
            "overs": str(i.get("overs") or "0"),
            "superOver": bool(i.get("super_over", False)),
            "teamName": home,
            "teamSide": "home",
        }
        for i in (raw.get("home_innings") or [])
        if isinstance(i, dict)
    ]
    away_innings = [
        {
            "runs": int(i.get("runs") or 0),
            "wickets": int(i.get("wickets") or 0),
            "overs": str(i.get("overs") or "0"),
            "superOver": bool(i.get("super_over", False)),
            "teamName": away,
            "teamSide": "away",
        }
        for i in (raw.get("away_innings") or [])
        if isinstance(i, dict)
    ]

    scores = [
        {
            "runs": inn["runs"],
            "wickets": inn["wickets"],
            "overs": inn["overs"],
            "inningLabel": f"{inn['teamName']} (Super Over)" if inn["superOver"] else inn["teamName"],
            "teamName": inn["teamName"],
            "superOver": inn["superOver"],
        }
        for inn in (home_innings + away_innings)
    ]

    return {
        "id": f"real:{slug}",
        "external_id": slug,
        "slug": slug,
        "match_source": "REAL_LIVE",
        "read_only": True,
        "name": f"{home} vs {away}, {competition}",
        "short_title": f"{home} vs {away}",
        "series": competition,
        "competition": competition,
        "competition_logo": raw.get("competition_logo") or None,
        "competition_popular": bool(raw.get("competition_popular", False)),
        "country": raw.get("country") or None,
        "match_type": "CRICKET",
        "status": str(raw.get("result_text") or status_text),
        "status_text": status_text,
        "normalized_status": norm_status,
        "result_text": raw.get("result_text") or None,
        "winner": raw.get("winner") or None,
        "venue": raw.get("venue") or "Venue not supplied",
        "venue_city": raw.get("venue_city") or None,
        "date": str(raw.get("time") or ""),
        "teams": [home, away],
        "home": home,
        "away": away,
        "home_logo": raw.get("home_logo") or None,
        "away_logo": raw.get("away_logo") or None,
        "home_score_text": str(raw.get("home_score_text") or raw.get("home_score") or "-"),
        "away_score_text": str(raw.get("away_score_text") or raw.get("away_score") or "-"),
        "home_innings": home_innings,
        "away_innings": away_innings,
        "has_super_over": any(i["superOver"] for i in home_innings + away_innings),
        "coverage_mlive": bool(raw.get("coverage_mlive", False)),
        "score": [
            {"r": s["runs"], "w": s["wickets"], "o": float(s["overs"] or 0), "inning": s["inningLabel"]}
            for s in scores
        ],
        "scores": scores,
        "match_started": norm_status in {"Live", "Innings Break", "Delayed", "Completed"},
        "match_ended": norm_status in {"Completed", "Abandoned", "Cancelled"},
        "has_ball_by_ball": bool((raw.get("cricket_commentary") or {}).get("innings")),
        "source": "sportscore",
        "attribution": SPORTSCORE_ATTRIBUTION,
        "attribution_url": SPORTSCORE_ATTRIBUTION_URL,
        "fetched_at": fetched_at,
    }


def _normalize_deliveries(raw: dict[str, Any], slug: str) -> list[dict[str, Any]]:
    cc = raw.get("cricket_commentary")
    if not isinstance(cc, dict) or not isinstance(cc.get("innings"), list):
        return []
    match_id = f"real:{slug}"
    home = str(raw.get("home") or "Home")
    away = str(raw.get("away") or "Away")
    seen: set[str] = set()
    deliveries: list[dict[str, Any]] = []
    seq = 0

    for inn in sorted(cc["innings"], key=lambda x: int(x.get("inning") or 0)):
        inn_num = int(inn.get("inning") or 1)
        side = str(inn.get("team") or "").strip().lower()
        team_name = home if side == "home" else away if side == "away" else None
        cumulative = 0
        for ov in sorted(inn.get("overs") or [], key=lambda x: int(x.get("over") or 0)):
            ov_num = int(ov.get("over") or 1)
            for idx, ball in enumerate(ov.get("balls") or [], start=1):
                delivery_id = f"{match_id}:inn{inn_num}:ov{ov_num}:idx{idx}"
                if delivery_id in seen:
                    continue
                seen.add(delivery_id)
                extra = str(ball.get("extra") or "").strip().upper()
                if extra == "W":
                    extra = "WD"
                runs = max(0, int(ball.get("runs") or 0))
                ball_num = int(ball.get("ball") or idx)
                is_legal = extra not in {"WD", "NB"}
                seq += 1
                cumulative += runs
                outcome = extra if extra in {"WD", "NB", "B", "LB"} else str(min(6, runs) if runs in {0, 1, 2, 3, 4, 6} else runs)
                deliveries.append(
                    {
                        "deliveryId": delivery_id,
                        "seq": seq,
                        "matchId": match_id,
                        "matchSource": "REAL_LIVE",
                        "innings": inn_num,
                        "teamSide": side if side in {"home", "away"} else None,
                        "teamName": team_name,
                        "over": ov_num,
                        "ballInOver": ball_num,
                        "deliveryIndexInOver": idx,
                        "overLabel": f"{max(0, ov_num - 1)}.{ball_num}",
                        "runs": runs,
                        "extraType": extra,
                        "isLegal": is_legal,
                        "outcome": outcome,
                        "scoreAfterInnings": cumulative,
                        "scoreAfterAvailable": True,
                        "batsman": None,
                        "bowler": None,
                        "nonStriker": None,
                        "isWicket": None,
                        "dismissalType": None,
                        "commentary": None,
                        "timestamp": None,
                    }
                )
    return deliveries


class SportScoreAdapter:
    """Centralized, quota-aware, single-flight SportScore adapter with exponential backoff."""

    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._list_cache: Optional[list[dict[str, Any]]] = None
        self._list_cached_mono: float = 0.0
        self._last_fetched_iso: Optional[str] = None
        self._next_refresh_iso: Optional[str] = None
        self._detail_cache: dict[str, tuple[float, dict[str, Any]]] = {}
        self._utc_day: str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        self._requests_today: int = 0
        self._consecutive_failures: int = 0
        self._backoff_until_mono: float = 0.0
        self._rate_limited_until_mono: float = 0.0
        self._last_error: Optional[str] = None
        self._stale: bool = False

    def _roll_day(self) -> None:
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        if today != self._utc_day:
            self._utc_day = today
            self._requests_today = 0

    def _poll_interval(self) -> int:
        return max(30, int(getattr(get_settings(), "sportscore_poll_interval_seconds", 60)))

    def _daily_budget(self) -> int:
        return max(10, int(getattr(get_settings(), "sportscore_daily_budget", 9500)))

    def _headers(self) -> dict[str, str]:
        headers = {
            "accept": "application/json",
            "user-agent": "KrikbuzzLive/2.0 (SportScore integration)",
        }
        api_key = str(getattr(get_settings(), "sportscore_api_key", "") or "").strip()
        if api_key and "YOUR_" not in api_key.upper():
            headers["x-api-key"] = api_key
        return headers

    @property
    def status_summary(self) -> dict[str, Any]:
        self._roll_day()
        budget = self._daily_budget()
        return {
            "configured": True,
            "provider": "sportscore",
            "poll_interval_seconds": self._poll_interval(),
            "budget_used": self._requests_today,
            "budget_limit": budget,
            "budget_remaining": max(0, budget - self._requests_today),
            "stale": self._stale,
            "last_fetched_at": self._last_fetched_iso,
            "next_refresh_at": self._next_refresh_iso,
            "cached_count": len(self._list_cache) if self._list_cache is not None else 0,
            "last_error": self._last_error,
            "attribution": SPORTSCORE_ATTRIBUTION,
            "attribution_url": SPORTSCORE_ATTRIBUTION_URL,
        }

    async def _get_json(self, path_with_query: str) -> Optional[dict[str, Any]]:
        self._roll_day()
        now = time.monotonic()
        if now < self._rate_limited_until_mono or now < self._backoff_until_mono:
            return None
        if self._requests_today >= self._daily_budget():
            self._last_error = "daily_budget_exhausted"
            return None

        import httpx

        self._requests_today += 1
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(f"{SPORTSCORE_BASE_URL}{path_with_query}", headers=self._headers())
            if resp.status_code == 429:
                retry_after = float(resp.headers.get("retry-after") or 60)
                self._rate_limited_until_mono = time.monotonic() + min(300.0, max(5.0, retry_after))
                self._last_error = "rate_limited"
                return None
            resp.raise_for_status()
            payload = resp.json()
            self._consecutive_failures = 0
            self._backoff_until_mono = 0.0
            self._last_error = None
            return payload if isinstance(payload, dict) else None
        except Exception as exc:
            self._consecutive_failures += 1
            delay = min(MAX_BACKOFF_SECONDS, BASE_BACKOFF_SECONDS * (2 ** (self._consecutive_failures - 1)))
            self._backoff_until_mono = time.monotonic() + delay
            self._last_error = type(exc).__name__
            return None

    async def fetch_matches(self, *, force_refresh: bool = False) -> list[dict[str, Any]]:
        ttl = float(self._poll_interval())
        if not force_refresh and self._list_cache is not None and (time.monotonic() - self._list_cached_mono) < ttl:
            return self._list_cache

        async with self._lock:
            if not force_refresh and self._list_cache is not None and (time.monotonic() - self._list_cached_mono) < ttl:
                return self._list_cache

            all_payload, live_payload = await asyncio.gather(
                self._get_json("/api/widget/matches/?sport=cricket&limit=100"),
                self._get_json("/api/v1/cricket/live/"),
            )
            now_dt = datetime.now(timezone.utc)
            fetched_at = now_dt.isoformat()
            by_slug: dict[str, dict[str, Any]] = {}

            for payload in (all_payload, live_payload):
                if not payload or not isinstance(payload.get("matches"), list):
                    continue
                for raw in payload["matches"]:
                    if not isinstance(raw, dict):
                        continue
                    norm = _normalize_summary(raw, fetched_at)
                    by_slug[norm["slug"]] = norm

            if by_slug:
                self._list_cache = list(by_slug.values())
                self._list_cached_mono = time.monotonic()
                self._last_fetched_iso = fetched_at
                self._next_refresh_iso = (now_dt + timedelta(seconds=ttl)).isoformat()
                self._stale = False
                return self._list_cache

            self._stale = self._list_cache is not None
            return self._list_cache or []

    async def fetch_match_detail(self, raw_slug_or_id: str) -> Optional[dict[str, Any]]:
        slug = _sanitize_slug(raw_slug_or_id)
        if not slug:
            return None

        ttl = float(self._poll_interval())
        cached = self._detail_cache.get(slug)
        if cached and (time.monotonic() - cached[0]) < ttl:
            return cached[1]

        async with self._lock:
            cached = self._detail_cache.get(slug)
            if cached and (time.monotonic() - cached[0]) < ttl:
                return cached[1]
            payload = await self._get_json(f"/api/widget/match/?sport=cricket&slug={slug}")
            if not payload or not isinstance(payload.get("match"), dict):
                return cached[1] if cached else None
            raw_match = payload["match"]
            fetched_at = datetime.now(timezone.utc).isoformat()
            summary = _normalize_summary(raw_match, fetched_at)
            deliveries = _normalize_deliveries(raw_match, slug)
            prev_detail = cached[1] if cached else None
            prev_deliveries = list((prev_detail or {}).get("deliveries") or [])
            if prev_deliveries:
                by_id: dict[str, dict[str, Any]] = {
                    d["deliveryId"]: d for d in prev_deliveries if isinstance(d, dict) and d.get("deliveryId")
                }
                for d in deliveries:
                    by_id[d["deliveryId"]] = d
                if len(by_id) > len(deliveries):
                    merged = sorted(
                        by_id.values(),
                        key=lambda d: (
                            int(d.get("innings") or 0),
                            int(d.get("over") or 0),
                            int(d.get("deliveryIndexInOver") or 0),
                            int(d.get("ballInOver") or 0),
                        ),
                    )
                    deliveries = [{**d, "seq": i + 1} for i, d in enumerate(merged)]
                    summary["has_ball_by_ball"] = True
            detail = {
                "match": summary,
                "scorecard": (raw_match.get("scorecard") or {}).get("innings") or (prev_detail or {}).get("scorecard") or [],
                "deliveries": deliveries,
                "worm": (raw_match.get("cricket_worm") or {}).get("innings") or (prev_detail or {}).get("worm") or [],
                "manhattan": (raw_match.get("cricket_manhattan") or {}).get("innings") or (prev_detail or {}).get("manhattan") or [],
                "odds": (raw_match.get("odds") or {}).get("markets") or [],
                "providerUpdatedAt": payload.get("updated"),
                "lastSeq": deliveries[-1]["seq"] if deliveries else 0,
                "attribution": SPORTSCORE_ATTRIBUTION,
                "attributionUrl": SPORTSCORE_ATTRIBUTION_URL,
            }
            self._detail_cache[slug] = (time.monotonic(), detail)
            return detail


sportscore_provider = SportScoreAdapter()
