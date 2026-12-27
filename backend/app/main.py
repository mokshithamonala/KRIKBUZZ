"""KRIKBUZZ LIVE FastAPI application entrypoint."""

from __future__ import annotations

import asyncio
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.hackathon import hackathon_router
from app.api.v1.router import api_v1_router
from app.core.config import get_settings
from app.core.exceptions import AppError
from app.database.connection import check_db_health
from app.integrations.redis import redis_manager
from app.realtime.connection_manager import connection_manager
from app.schemas.common import HealthDependency, HealthResponse
from app.services.hackathon_runtime import hackathon_runtime
from app.services.historical_replay import historical_replay_manager


async def _demo_simulator_loop(stop_event: asyncio.Event) -> None:
    """Always-running mandatory `demo` simulator emitting >= 1 delivery every 3 seconds."""
    while not stop_event.is_set():
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=3.0)
            break
        except asyncio.TimeoutError:
            event = await hackathon_runtime.simulate_delivery()
            await connection_manager.broadcast_match("demo", event)
            for replay_id, replay_ball in await historical_replay_manager.tick_all():
                await connection_manager.broadcast_match(replay_id, replay_ball)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
    cfg = get_settings()
    hackathon_runtime.configure_from_env(
        jwt_secret=cfg.supabase_jwt_secret or None,
        admin_email=cfg.demo_admin_email or None,
        admin_password=cfg.demo_admin_password or None,
    )
    await redis_manager.connect()
    stop_event = asyncio.Event()
    sim_task = asyncio.create_task(_demo_simulator_loop(stop_event))
    try:
        yield
    finally:
        stop_event.set()
        sim_task.cancel()
        try:
            await sim_task
        except asyncio.CancelledError:
            pass
        await redis_manager.close()


settings = get_settings()

app = FastAPI(
    title="KRIKBUZZ LIVE API",
    version="1.0.0",
    description=(
        "Production REST + WebSocket backend for KRIKBUZZ LIVE cricket experience platform. "
        "Secured by Supabase Auth JWT verification, database-backed RBAC, parameterized SQLAlchemy ORM, "
        "and deterministic scoring/prediction reconciliation."
    ),
    lifespan=lifespan,
)

# Strict origin-scoped CORS (never wildcard with credentials).
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.parsed_cors_origins,
    allow_origin_regex=settings.effective_cors_origin_regex,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Idempotency-Key", "X-Requested-With"],
)

# Lightweight per-IP sliding-window rate limiter fallback when Redis isn't attached.
_rate_buckets: dict[str, deque[float]] = defaultdict(deque)
RATE_LIMIT_PER_MIN = 180
MAX_BODY_BYTES = 1_048_576  # 1 MiB


@app.middleware("http")
async def security_and_rate_limit_middleware(request: Request, call_next):
    # Basic request size guard
    cl = request.headers.get("content-length")
    if cl and cl.isdigit() and int(cl) > MAX_BODY_BYTES:
        return JSONResponse(status_code=413, content={"error": {"code": "PAYLOAD_TOO_LARGE", "message": "Request body too large"}})

    if request.url.path not in ("/health", "/api/health", "/api/health/services"):
        ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        bucket = _rate_buckets[ip]
        while bucket and now - bucket[0] > 60.0:
            bucket.popleft()
        if len(bucket) >= RATE_LIMIT_PER_MIN:
            return JSONResponse(
                status_code=429,
                content={"error": {"code": "RATE_LIMITED", "message": "Too many requests. Please slow down."}},
            )
        bucket.append(now)

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


@app.exception_handler(AppError)
async def app_error_handler(_request: Request, exc: AppError):
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": exc.code, "message": exc.message}},
    )


@app.exception_handler(Exception)
async def unhandled_error_handler(_request: Request, _exc: Exception):
    # Never expose internal tracebacks or DB details to callers.
    return JSONResponse(
        status_code=500,
        content={"error": {"code": "INTERNAL_ERROR", "message": "An unexpected server error occurred."}},
    )


@app.get("/health", response_model=HealthResponse, tags=["Health"])
async def health():
    db_ok, db_status = check_db_health()
    redis_ok, redis_status = await redis_manager.health()
    overall = "ok" if db_ok else "degraded"
    return HealthResponse(
        status=overall,
        environment=settings.environment,
        database=HealthDependency(configured=settings.db_configured, status=db_status),
        supabase_auth=HealthDependency(
            configured=settings.supabase_configured,
            status="configured" if settings.supabase_configured else "not_configured",
        ),
        redis=HealthDependency(configured=settings.redis_configured, status="connected" if redis_ok else redis_status),
        llm_provider=HealthDependency(
            configured=settings.llm_configured,
            status="configured" if settings.llm_configured else "deterministic-fallback",
        ),
        cricket_provider=HealthDependency(
            configured=settings.cricket_api_configured,
            status="configured" if settings.cricket_api_configured else "not_configured",
        ),
    )


app.include_router(hackathon_router)
app.include_router(api_v1_router)
