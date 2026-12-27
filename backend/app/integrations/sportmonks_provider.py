"""Sportmonks Cricket API 2.0 server-side adapter for the FastAPI Render backend.

Provides centralized caching, hourly request budget protection, dynamic daily
fixture discovery, and normalized live scores/scorecards/lineups/ball-by-ball
feeds. Reads SPORTMONKS_API_KEY strictly from backend environment variables.
"""

from __future__ import annotations

import asyncio
import logging
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)

SPORTMONKS_ATTRIBUTION = "Powered by Sportmonks"
SPORTMONKS_ATTRIBUTION_URL = "https://www.sportmonks.com/cricket-api/"


class SportmonksProvider:
    """Async cached Sportmonks Cricket API 2.0 client shared across all users."""

    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._list_cache: Optional[Dict[str, Any]] = None
        self._list_fetched_at: float = 0.0
        self._detail_cache: Dict[int, Dict[str, Any]] = {}
        self._hour_bucket: str = self._current_hour()
        self._requests_this_hour: int = 0
        self._rate_remaining: Optional[int] = None
        self._last_error: Optional[str] = None
        self._auth_rejected_until: float = 0.0

    @staticmethod
    def _current_hour() -> str:
        return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H")

    def _roll_hour(self) -> None:
        cur = self._current_hour()
        if cur != self._hour_bucket:
            self._hour_bucket = cur
            self._requests_this_hour = 0

    def is_configured(self) -> bool:
        settings = get_settings()
        key = settings.sportmonks_api_key.strip()
        return bool(
            settings.sportmonks_enabled
            and key
            and "placeholder" not in key.lower()
            and not key.lower().startswith("your")
        )

    async def _fetch(self, path: str, params: Optional[Dict[str, Any]] = None) -> Optional[Dict[str, Any]]:
        self._roll_hour()
        settings = get_settings()
        if not self.is_configured():
            return None
        if time.time() < self._auth_rejected_until:
            return None
        if self._requests_this_hour >= settings.sportmonks_hourly_budget:
            self._last_error = "hourly_budget_exhausted"
            return None

        base = settings.sportmonks_api_url.rstrip("/")
        query = dict(params or {})
        query["api_token"] = settings.sportmonks_api_key.strip()
        self._requests_this_hour += 1

        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(
                    f"{base}{path}",
                    params=query,
                    headers={"accept": "application/json", "user-agent": "KrikbuzzLive/2.0"},
                )
            rem = resp.headers.get("x-ratelimit-remaining")
            if rem and rem.isdigit():
                self._rate_remaining = int(rem)
            if resp.status_code in (401, 403):
                self._auth_rejected_until = time.time() + 300.0
                self._last_error = f"http_{resp.status_code}"
                logger.warning("Sportmonks auth error: HTTP %s", resp.status_code)
                return None
            if resp.status_code != 200:
                self._last_error = f"http_{resp.status_code}"
                return None
            self._last_error = None
            return resp.json()
        except Exception as exc:  # noqa: BLE001
            self._last_error = type(exc).__name__
            return None

    async def get_leagues(self) -> List[Dict[str, Any]]:
        data = await self._fetch("/leagues")
        return list(data.get("data") or []) if data else []

    async def get_matches(self, force_refresh: bool = False) -> Dict[str, Any]:
        settings = get_settings()
        now = time.time()
        if not force_refresh and self._list_cache and (now - self._list_fetched_at) < 60.0:
            return self._list_cache

        async with self._lock:
            now = time.time()
            if not force_refresh and self._list_cache and (now - self._list_fetched_at) < 60.0:
                return self._list_cache

            today = datetime.now(timezone.utc)
            start = (today - timedelta(days=3)).strftime("%Y-%m-%d")
            end = (today + timedelta(days=7)).strftime("%Y-%m-%d")

            live_res, fx_res = await asyncio.gather(
                self._fetch("/livescores", {"include": "localteam,visitorteam,league,venue,runs,tosswon"}),
                self._fetch(
                    "/fixtures",
                    {
                        "filter[starts_between]": f"{start},{end}",
                        "include": "localteam,visitorteam,league,venue,runs,tosswon,winnerteam,manofmatch",
                    },
                ),
            )

            by_id: Dict[int, Dict[str, Any]] = {}
            for payload in (fx_res, live_res):
                if not payload:
                    continue
                for row in payload.get("data") or []:
                    fid = row.get("id")
                    if isinstance(fid, int):
                        by_id[fid] = row

            result = {
                "available": bool(by_id),
                "provider": "sportmonks",
                "attribution": SPORTMONKS_ATTRIBUTION,
                "attribution_url": SPORTMONKS_ATTRIBUTION_URL,
                "matches": list(by_id.values()),
                "fetched_at": datetime.now(timezone.utc).isoformat(),
                "error": self._last_error,
            }
            if by_id or self._list_cache is None:
                self._list_cache = result
                self._list_fetched_at = now
            return self._list_cache

    async def get_fixture_detail(self, fixture_id: int, force_refresh: bool = False) -> Optional[Dict[str, Any]]:
        settings = get_settings()
        now = time.time()
        cached = self._detail_cache.get(fixture_id)
        if cached and not force_refresh:
            ttl = 300.0 if str((cached["data"] or {}).get("status", "")).lower() == "finished" else float(settings.sportmonks_poll_interval_seconds)
            if (now - cached["ts"]) < ttl:
                return cached["data"]

        include = "localteam,visitorteam,league,venue,runs,batting.batsman,batting.wicket,bowling.bowler,lineup,balls.batsman,balls.bowler,balls.score,tosswon,winnerteam,manofmatch"
        res = await self._fetch(f"/fixtures/{fixture_id}", {"include": include})
        if not res or not isinstance(res.get("data"), dict):
            return cached["data"] if cached else None
        payload = res["data"]
        self._detail_cache[fixture_id] = {"ts": now, "data": payload}
        return payload

    def health_summary(self) -> Dict[str, Any]:
        self._roll_hour()
        settings = get_settings()
        return {
            "configured": self.is_configured(),
            "provider": "sportmonks",
            "status": "ready" if self.is_configured() and not self._last_error else ("error" if self._last_error else "not_configured"),
            "poll_interval_seconds": settings.sportmonks_poll_interval_seconds,
            "hourly_budget_used": self._requests_this_hour,
            "hourly_budget_limit": settings.sportmonks_hourly_budget,
            "provider_rate_remaining": self._rate_remaining,
            "last_error": self._last_error,
        }


sportmonks_provider = SportmonksProvider()
