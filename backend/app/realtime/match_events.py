"""Typed event builders for WebSocket live match broadcasting."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any


def build_ws_event(
    event_type: str,
    match_id: str,
    sequence: int,
    payload: dict[str, Any],
) -> dict[str, Any]:
    return {
        "type": event_type,
        "match_id": match_id,
        "sequence": int(sequence),
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "payload": payload,
    }


def ball_recorded_event(match_id: str, sequence: int, data: dict[str, Any]) -> dict[str, Any]:
    return build_ws_event("BALL_RECORDED", match_id, sequence, data)


def status_changed_event(match_id: str, sequence: int, status: str, status_note: str) -> dict[str, Any]:
    return build_ws_event(
        "STATUS_CHANGED",
        match_id,
        sequence,
        {"status": status, "status_note": status_note},
    )


def commentary_added_event(match_id: str, sequence: int, item: dict[str, Any]) -> dict[str, Any]:
    return build_ws_event("COMMENTARY_ADDED", match_id, sequence, item)


def prediction_settled_event(match_id: str, sequence: int, over_number: int, settled_count: int) -> dict[str, Any]:
    return build_ws_event(
        "PREDICTION_SETTLED",
        match_id,
        sequence,
        {"over_number": over_number, "settled_count": settled_count},
    )


def poll_updated_event(match_id: str, poll_id: str, options: list[dict[str, Any]]) -> dict[str, Any]:
    return build_ws_event(
        "POLL_UPDATED",
        match_id,
        0,
        {"poll_id": poll_id, "options": options},
    )
