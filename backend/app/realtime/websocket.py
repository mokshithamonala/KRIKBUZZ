"""FastAPI WebSocket endpoint for live match updates and reconnect event catch-up."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import select

from app.database.connection import get_session_factory
from app.database.models import Match, MatchEvent
from app.realtime.connection_manager import connection_manager

ws_router = APIRouter()


@ws_router.websocket("/ws/matches/{match_id}")
async def match_websocket(websocket: WebSocket, match_id: str) -> None:
    """Subscribe to live ball-by-ball updates for a match.

    Supports query param `?since_seq=N` for reconnect catch-up and JSON `{"type": "ping"}`
    or `{"type": "sync", "since_seq": N}` client messages.
    """
    await connection_manager.connect(match_id, websocket)
    try:
        try:
            parsed_id = uuid.UUID(match_id)
        except ValueError:
            await websocket.send_json(
                {
                    "type": "ERROR",
                    "match_id": match_id,
                    "sequence": 0,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "payload": {"message": "Invalid match_id UUID format."},
                }
            )
            await websocket.close(code=1008)
            return

        since_raw = websocket.query_params.get("since_seq", "0")
        since_seq = int(since_raw) if since_raw.isdigit() else 0

        await websocket.send_json(
            {
                "type": "CONNECTED",
                "match_id": match_id,
                "sequence": since_seq,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "payload": {"subscribed": True},
            }
        )

        # Replay missed events if database is configured and client asked for catch-up
        try:
            factory = get_session_factory()
            with factory() as db:
                match = db.get(Match, parsed_id)
                if match is not None and since_seq < match.last_sequence:
                    missed = db.scalars(
                        select(MatchEvent)
                        .where(MatchEvent.match_id == parsed_id, MatchEvent.sequence_number > since_seq)
                        .order_by(MatchEvent.sequence_number.asc())
                        .limit(100)
                    ).all()
                    for ev in missed:
                        await websocket.send_json(
                            {
                                "type": ev.event_type,
                                "match_id": match_id,
                                "sequence": ev.sequence_number,
                                "timestamp": ev.created_at.isoformat() if ev.created_at else datetime.now(timezone.utc).isoformat(),
                                "payload": ev.payload,
                            }
                        )
        except Exception:
            # Do not crash socket when DB isn't reachable in offline smoke tests.
            pass

        while True:
            msg = await websocket.receive_json()
            msg_type = str(msg.get("type", "")).lower() if isinstance(msg, dict) else ""
            if msg_type == "ping":
                await websocket.send_json(
                    {
                        "type": "PONG",
                        "match_id": match_id,
                        "sequence": 0,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                        "payload": {},
                    }
                )
            elif msg_type == "sync":
                req_seq = int(msg.get("since_seq", 0)) if isinstance(msg.get("since_seq"), int) else 0
                try:
                    factory = get_session_factory()
                    with factory() as db:
                        missed = db.scalars(
                            select(MatchEvent)
                            .where(MatchEvent.match_id == parsed_id, MatchEvent.sequence_number > req_seq)
                            .order_by(MatchEvent.sequence_number.asc())
                            .limit(100)
                        ).all()
                        for ev in missed:
                            await websocket.send_json(
                                {
                                    "type": ev.event_type,
                                    "match_id": match_id,
                                    "sequence": ev.sequence_number,
                                    "timestamp": ev.created_at.isoformat() if ev.created_at else datetime.now(timezone.utc).isoformat(),
                                    "payload": ev.payload,
                                }
                            )
                except Exception:
                    pass
    except WebSocketDisconnect:
        pass
    finally:
        await connection_manager.disconnect(match_id, websocket)
