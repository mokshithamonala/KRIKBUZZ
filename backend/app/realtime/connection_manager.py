"""WebSocket connection manager with per-match rooms, race-free replay buffering, and slow-client isolation."""

from __future__ import annotations

import asyncio
from collections import defaultdict, deque
from typing import Any

from fastapi import WebSocket

from app.integrations.redis import redis_manager

MAX_REPLAY_BUFFER = 500
SEND_TIMEOUT_SECONDS = 0.5


class MatchConnectionManager:
    """Tracks live WebSocket subscribers per match_id and handles non-blocking concurrent broadcasts."""

    def __init__(self) -> None:
        self._rooms: dict[str, set[WebSocket]] = defaultdict(set)
        self._replay_buffers: dict[WebSocket, deque[dict[str, Any]]] = {}
        self._lock = asyncio.Lock()

    async def connect(self, match_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._lock:
            self._rooms[match_id].add(websocket)

    async def begin_replay(self, match_id: str, websocket: WebSocket) -> None:
        """Accept socket and buffer incoming live events until historical replay completes."""
        await websocket.accept()
        async with self._lock:
            self._replay_buffers[websocket] = deque(maxlen=MAX_REPLAY_BUFFER)
            self._rooms[match_id].add(websocket)

    async def finish_replay(
        self,
        match_id: str,
        websocket: WebSocket,
        *,
        high_water_seq: int,
    ) -> None:
        """Drain buffered live events with seq > high_water_seq in order, then switch to direct live delivery."""
        while True:
            async with self._lock:
                buf = self._replay_buffers.get(websocket)
                if not buf:
                    self._replay_buffers.pop(websocket, None)
                    return
                pending = list(buf)
                buf.clear()

            pending.sort(key=lambda ev: int(ev.get("seq", 0)) if isinstance(ev, dict) else 0)
            for ev in pending:
                seq = ev.get("seq") if isinstance(ev, dict) else None
                if isinstance(seq, int) and seq > 0 and seq <= high_water_seq:
                    continue
                if isinstance(seq, int) and seq > high_water_seq:
                    high_water_seq = seq
                try:
                    await asyncio.wait_for(websocket.send_json(ev), timeout=SEND_TIMEOUT_SECONDS)
                except Exception:
                    await self.disconnect(match_id, websocket)
                    return

    async def disconnect(self, match_id: str, websocket: WebSocket) -> None:
        async with self._lock:
            self._replay_buffers.pop(websocket, None)
            room = self._rooms.get(match_id)
            if room is not None:
                room.discard(websocket)
                if not room:
                    del self._rooms[match_id]

    async def room_size(self, match_id: str) -> int:
        async with self._lock:
            return len(self._rooms.get(match_id, set()))

    async def _send_safe(self, websocket: WebSocket, event: dict[str, Any]) -> bool:
        try:
            await asyncio.wait_for(websocket.send_json(event), timeout=SEND_TIMEOUT_SECONDS)
            return True
        except Exception:
            return False

    async def broadcast_match(self, match_id: str, event: dict[str, Any]) -> None:
        direct_targets: list[WebSocket] = []
        async with self._lock:
            for ws in self._rooms.get(match_id, set()):
                buf = self._replay_buffers.get(ws)
                if buf is not None:
                    buf.append(event)
                else:
                    direct_targets.append(ws)

        if direct_targets:
            results = await asyncio.gather(
                *(self._send_safe(ws, event) for ws in direct_targets),
                return_exceptions=True,
            )
            stale: list[WebSocket] = [
                ws for ws, ok in zip(direct_targets, results) if ok is not True
            ]

            if stale:
                async with self._lock:
                    room = self._rooms.get(match_id)
                    if room is not None:
                        for ws in stale:
                            self._replay_buffers.pop(ws, None)
                            room.discard(ws)
                        if not room:
                            del self._rooms[match_id]

        # Best-effort fan-out for multi-worker deployments when Redis is configured.
        try:
            await redis_manager.publish(f"krikbuzz:match:{match_id}", event)
        except Exception:
            pass


connection_manager = MatchConnectionManager()
