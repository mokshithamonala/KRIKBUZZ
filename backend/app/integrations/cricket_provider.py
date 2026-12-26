"""Quota-safe external official cricket data feed adapter (CricketData.org / CricAPI).

Free-tier protections:
- Configurable polling/TTL interval (`CRICKET_POLL_INTERVAL_SECONDS`, default 900s = 15 min)
- Daily request-budget cap (`CRICKET_DAILY_BUDGET`, default 80/day, resets at UTC midnight)
- In-flight request deduplication via asyncio.Lock so concurrent fans share one upstream call
- Match deduplication by external match ID
- Stale-data indicators and honest unavailability reporting (never fabricates live scores)
"""

from __future__ import annotations

import asyncio
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from app.core.config import get_settings


class DailyRequestBudget:
    """UTC-day rolling request budget guard (pure stdlib, independently testable)."""

    def __init__(self, daily_limit: int) -> None:
        self.daily_limit = max(1, daily_limit)
        self._utc_day: str = self._today()
        self._used: int = 0

    @staticmethod
    def _today() -> str:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d")

    def _roll_if_needed(self) -> None:
        today = self._today()
        if today != self._utc_day:
            self._utc_day = today
            self._used = 0

    @property
    def used(self) -> int:
        self._roll_if_needed()
        return self._used

    @property
    def remaining(self) -> int:
        return max(0, self.daily_limit - self.used)

    def can_consume(self, limit_override: Optional[int] = None) -> bool:
        if limit_override is not None:
            self.daily_limit = max(1, limit_override)
        return self.used < self.daily_limit

    def consume(self) -> bool:
        self._roll_if_needed()
        if self._used >= self.daily_limit:
            return False
        self._used += 1
        return True


class CricketProviderAdapter:
    """Centralized, quota-protected adapter for CricketData.org (`api.cricapi.com/v1`)."""

    def __init__(self, cache_ttl_seconds: Optional[float] = None) -> None:
        self._override_ttl = cache_ttl_seconds
        self._cached_matches: Optional[list[dict[str, Any]]] = None
        self._cached_at_mono: float = 0.0
        self._last_fetched_iso: Optional[str] = None
        self._next_refresh_iso: Optional[str] = None
        self._last_error: Optional[str] = None
        self._stale: bool = False
        self._match_info_cache: dict[str, tuple[float, dict[str, Any]]] = {}
        self._budget = DailyRequestBudget(daily_limit=80)
        self._inflight_lock = asyncio.Lock()

    def _ttl_seconds(self) -> float:
        if self._override_ttl is not None:
            return self._override_ttl
        return float(get_settings().cricket_poll_interval_seconds)

    @property
    def is_configured(self) -> bool:
        return get_settings().cricket_api_configured

    @property
    def status_summary(self) -> dict[str, Any]:
        settings = get_settings()
        self._budget.daily_limit = max(1, settings.cricket_daily_budget)
        return {
            "configured": settings.cricket_api_configured,
            "provider": settings.effective_cricket_provider,
            "poll_interval_seconds": settings.cricket_poll_interval_seconds,
            "budget_used": self._budget.used,
            "budget_limit": self._budget.daily_limit,
            "budget_remaining": self._budget.remaining,
            "stale": self._stale,
            "last_fetched_at": self._last_fetched_iso,
            "next_refresh_at": self._next_refresh_iso,
            "cached_count": len(self._cached_matches) if self._cached_matches is not None else 0,
            "last_error": self._last_error,
        }

    def _normalize_cricapi_match(self, raw: dict[str, Any]) -> dict[str, Any]:
        match_id = str(raw.get("id") or "")
        scores = raw.get("score") if isinstance(raw.get("score"), list) else []
        teams = raw.get("teams") if isinstance(raw.get("teams"), list) else []
        return {
            "id": match_id,
            "external_id": match_id,
            "name": str(raw.get("name") or "Live Match"),
            "match_type": str(raw.get("matchType") or "t20").upper(),
            "status": str(raw.get("status") or ""),
            "venue": str(raw.get("venue") or ""),
            "date": str(raw.get("dateTimeGMT") or raw.get("date") or ""),
            "teams": [str(t) for t in teams],
            "score": scores,
            "match_started": bool(raw.get("matchStarted", False)),
            "match_ended": bool(raw.get("matchEnded", False)),
            "source": "cricketdata",
            "fetched_at": self._last_fetched_iso,
        }

    def _is_cache_fresh(self, now_mono: float) -> bool:
        return (
            self._cached_matches is not None
            and (now_mono - self._cached_at_mono) < self._ttl_seconds()
        )

    async def fetch_live_matches(self, *, force_refresh: bool = False) -> Optional[list[dict[str, Any]]]:
        settings = get_settings()
        if not settings.cricket_api_configured:
            self._last_error = "not_configured"
            self._stale = False
            return None

        now_mono = time.monotonic()
        if not force_refresh and self._is_cache_fresh(now_mono):
            return self._cached_matches

        # Single-flight lock deduplicates concurrent fan requests into one upstream API call.
        async with self._inflight_lock:
            now_mono = time.monotonic()
            if not force_refresh and self._is_cache_fresh(now_mono):
                return self._cached_matches

            if not self._budget.can_consume(settings.cricket_daily_budget):
                self._last_error = "daily_budget_exhausted"
                self._stale = self._cached_matches is not None
                return self._cached_matches

            import httpx

            provider = settings.effective_cricket_provider
            base = settings.cricket_api_base_url.rstrip("/")
            ttl = self._ttl_seconds()

            try:
                self._budget.consume()
                async with httpx.AsyncClient(timeout=10.0) as client:
                    if provider in ("cricapi", "cricketdata", "cricketdata.org"):
                        resp = await client.get(
                            f"{base}/currentMatches",
                            params={"apikey": settings.cricket_api_key, "offset": 0},
                        )
                        if resp.status_code == 429:
                            self._last_error = "rate_limited"
                            self._stale = self._cached_matches is not None
                            return self._cached_matches
                        resp.raise_for_status()
                        payload = resp.json()
                        if isinstance(payload, dict) and payload.get("status") == "failure":
                            self._last_error = str(payload.get("reason") or "provider_error")
                            self._stale = self._cached_matches is not None
                            return self._cached_matches
                        raw_items = payload.get("data", []) if isinstance(payload, dict) else []
                        seen: set[str] = set()
                        normalized: list[dict[str, Any]] = []
                        now_dt = datetime.now(timezone.utc)
                        self._last_fetched_iso = now_dt.isoformat()
                        self._next_refresh_iso = (now_dt + timedelta(seconds=ttl)).isoformat()
                        for item in raw_items:
                            if not isinstance(item, dict):
                                continue
                            norm = self._normalize_cricapi_match(item)
                            if norm["id"] and norm["id"] in seen:
                                continue
                            seen.add(norm["id"])
                            normalized.append(norm)
                    else:
                        resp = await client.get(
                            f"{base}/matches/live",
                            headers={"Authorization": f"Bearer {settings.cricket_api_key}"},
                        )
                        if resp.status_code == 429:
                            self._last_error = "rate_limited"
                            self._stale = self._cached_matches is not None
                            return self._cached_matches
                        resp.raise_for_status()
                        payload = resp.json()
                        raw_items = payload if isinstance(payload, list) else payload.get("data", [])
                        now_dt = datetime.now(timezone.utc)
                        self._last_fetched_iso = now_dt.isoformat()
                        self._next_refresh_iso = (now_dt + timedelta(seconds=ttl)).isoformat()
                        normalized = [x for x in raw_items if isinstance(x, dict)]

                self._cached_matches = normalized
                self._cached_at_mono = time.monotonic()
                self._last_error = None
                self._stale = False
                return normalized
            except Exception as exc:
                self._last_error = type(exc).__name__
                self._stale = self._cached_matches is not None
                return self._cached_matches

    async def fetch_match_info(self, external_match_id: str) -> Optional[dict[str, Any]]:
        """Fetch detailed match metadata/scorecard while respecting shared TTL and daily budget."""
        settings = get_settings()
        if not settings.cricket_api_configured or not external_match_id.strip():
            return None

        clean_id = external_match_id.strip()
        now_mono = time.monotonic()
        cached = self._match_info_cache.get(clean_id)
        if cached and (now_mono - cached[0]) < self._ttl_seconds():
            return cached[1]

        async with self._inflight_lock:
            now_mono = time.monotonic()
            cached = self._match_info_cache.get(clean_id)
            if cached and (now_mono - cached[0]) < self._ttl_seconds():
                return cached[1]

            if not self._budget.can_consume(settings.cricket_daily_budget):
                self._last_error = "daily_budget_exhausted"
                return cached[1] if cached else None

            import httpx

            base = settings.cricket_api_base_url.rstrip("/")
            try:
                self._budget.consume()
                async with httpx.AsyncClient(timeout=10.0) as client:
                    resp = await client.get(
                        f"{base}/match_info",
                        params={"apikey": settings.cricket_api_key, "id": clean_id},
                    )
                    if resp.status_code == 429:
                        self._last_error = "rate_limited"
                        return cached[1] if cached else None
                    resp.raise_for_status()
                    payload = resp.json()
                    if isinstance(payload, dict) and payload.get("status") == "success" and isinstance(payload.get("data"), dict):
                        data = payload["data"]
                        self._match_info_cache[clean_id] = (time.monotonic(), data)
                        return data
                    return cached[1] if cached else None
            except Exception as exc:
                self._last_error = type(exc).__name__
                return cached[1] if cached else None


cricket_provider = CricketProviderAdapter()
