"""Aggregate router mounting all v1 REST routes and WebSocket endpoint."""

from __future__ import annotations

from fastapi import APIRouter

from app.api.v1 import (
    admin,
    ai,
    analytics,
    auth,
    commentary,
    community,
    leaderboard,
    matches,
    multicam,
    notifications,
    players,
    polls,
    predictions,
    quizzes,
    rewards,
    scoring,
    teams,
    users,
)
from app.realtime.websocket import ws_router

api_v1_router = APIRouter(prefix="/api/v1")

for sub in (
    auth.router,
    users.router,
    matches.router,
    teams.router,
    players.router,
    scoring.router,
    commentary.router,
    predictions.router,
    polls.router,
    quizzes.router,
    community.router,
    rewards.router,
    leaderboard.router,
    notifications.router,
    analytics.router,
    ai.router,
    multicam.router,
    admin.router,
):
    api_v1_router.include_router(sub)

api_v1_router.include_router(ws_router)
