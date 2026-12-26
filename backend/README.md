# KRIKBUZZ LIVE — FastAPI + Supabase Backend

Production REST and WebSocket backend for the **KRIKBUZZ LIVE** cricket experience platform.

## Architecture

- **FastAPI** (`app/main.py`) with strict origin-scoped CORS, security headers, request size guard, and sliding-window rate limiting
- **Supabase PostgreSQL + SQLAlchemy 2.x** (`app/database/`) with normalized schema, RLS policies, and append-only audit logs
- **Supabase Auth + DB-backed RBAC** (`app/core/security.py`, `app/core/dependencies.py`) — roles (`USER`, `MODERATOR`, `ADMIN`, `SUPER_ADMIN`) are resolved strictly from `user_roles`, never trusted from client payloads
- **Deterministic Cricket Engine** (`app/services/cricket_engine.py`) — zero-dependency Python port of `src/lib/cricket-engine.ts` for live scoring, extras/strike rotation, prediction bucket settlement (`10`/`3`/`0`), pressure breakdowns, and event replay reconciliation
- **Real-time WebSockets** (`app/realtime/`) — `/api/v1/ws/matches/{match_id}` with `?since_seq=N` reconnect catch-up, ping/pong heartbeat, and optional Redis Pub/Sub fan-out
- **Optional Integrations** (`app/integrations/`):
  - Redis (caching & multi-worker Pub/Sub)
  - LLM Provider (OpenAI-compatible or Gemini) for grounded **Ask the Match AI**, falling back honestly to verified DB summary when unconfigured
  - External Cricket Data Provider adapter

## Quick Start (Local)

```bash
cd backend
cp .env.example .env
# Fill in DATABASE_URL, SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_JWT_SECRET

python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# Apply SQL migrations in Supabase SQL Editor (in order):
#   app/database/migrations/001_initial_schema.sql
#   app/database/migrations/002_rls_policies.sql
#   app/database/migrations/003_seed_demo.sql (optional dev fixtures)

uvicorn app.main:app --reload --port 8000
```

Interactive OpenAPI docs: `http://localhost:8000/docs`  
Health endpoint: `http://localhost:8000/health`

## Quick Start (Docker Compose)

```bash
cd backend
docker compose up --build
# Include optional local PostgreSQL container:
docker compose --profile local-db up --build
```

## Frontend Connection

Set in root `.env`:

```env
VITE_API_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8000
```

When `VITE_API_URL` is unset, the frontend stays in clearly labelled **Demo Mode**. When set, all API requests target `/api/v1/*` and access tokens are held strictly in memory (never `localStorage`).

## Running Tests

```bash
# Pure-stdlib core verification (no pip required)
PYTHONPATH=. python3 -m unittest tests/test_core_stdlib.py -v

# Full pytest suite (after pip install -r requirements.txt)
pytest -v
```

## Required External Credentials (Never Commit `.env`)

- **Mandatory for live auth & DB:** `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_JWT_SECRET`
- **Optional:** `SUPABASE_SERVICE_ROLE_KEY`, `REDIS_URL`, `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`, `CRICKET_API_URL`, `CRICKET_API_KEY`
- **Multi-Camera:** Configure approved HLS/WebRTC URLs via `POST /api/v1/multicam/feeds` as an `ADMIN`.
