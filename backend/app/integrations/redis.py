"""Optional Redis adapter for caching, rate limiting, and multi-worker WebSocket Pub/Sub."""

from __future__ import annotations

import json
from typing import Any, Optional

from app.core.config import get_settings


class RedisManager:
    def __init__(self) -> None:
        self._client: Any = None

    async def connect(self) -> None:
        settings = get_settings()
        if not settings.redis_configured:
            return
        try:
            import redis.asyncio as aioredis  # type: ignore[import-not-found]

            self._client = aioredis.from_url(settings.redis_url, decode_responses=True)
            await self._client.ping()
        except Exception:
            self._client = None

    async def close(self) -> None:
        if self._client is not None:
            await self._client.close()
            self._client = None

    async def health(self) -> tuple[bool, str]:
        settings = get_settings()
        if not settings.redis_configured:
            return False, "not_configured"
        if self._client is None:
            return False, "unreachable"
        try:
            await self._client.ping()
            return True, "connected"
        except Exception:
            return False, "unreachable"

    async def get_json(self, key: str) -> Optional[Any]:
        if self._client is None:
            return None
        raw = await self._client.get(key)
        return json.loads(raw) if raw else None

    async def set_json(self, key: str, value: Any, ttl_seconds: int = 30) -> None:
        if self._client is None:
            return
        await self._client.set(key, json.dumps(value), ex=ttl_seconds)

    async def publish(self, channel: str, message: dict[str, Any]) -> None:
        if self._client is None:
            return
        await self._client.publish(channel, json.dumps(message))


redis_manager = RedisManager()
