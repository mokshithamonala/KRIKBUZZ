"""WebSocket connection manager with per-match rooms and optional Redis Pub/Sub publish."""

from __future__ import annotations

import asyncio
from collections import defaultdict
from typing import Any

from fastapi import WebSocket

from app.integrations.redis import redis_manager


class MatchConnectionManager:
    """Tracks live WebSocket subscribers per match_id and handles safe concurrent broadcasts."""

    def __init__(self) -> None:
        self._rooms: dict[str, set[WebSocket]] = defaultdict(set)
        self._lock = asyncio.Lock()

    async def connect(self, match_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._lock:
            self._rooms[match_id].add(websocket)

    async def disconnect(self, match_id: str, websocket: WebSocket) -> None:
        async with self._lock:
            room = self._rooms.get(match_id)
            if room is not None:
                room.discard(websocket)
                if not room:
                    del self._rooms[match_id]

    async def room_size(self, match_id: str) -> int:
        async with self._lock:
            return len(self._rooms.get(match_id, set()))

    async def broadcast_match(self, match_id: str, event: dict[str, Any]) -> None:
        async with self._lock:
            targets = list(self._rooms.get(match_id, set()))

        results = await asyncio.gather(
            *(ws.send_json(event) for ws in targets),
            return_exceptions=True,
        )
        stale: list[WebSocket] = [
            ws for ws, res in zip(targets, results) if isinstance(res, Exception)
        ]

        if stale:
            async with self._lock:
                room = self._rooms.get(match_id)
                if room is not None:
                    for ws in stale:
                        room.discard(ws)
                    if not room:
                        del self._rooms[match_id]

        # Best-effort fan-out for multi-worker deployments when Redis is configured.
        try:
            await redis_manager.publish(f"krikbuzz:match:{match_id}", event)
        except Exception:
            pass


connection_manager = MatchConnectionManager()
