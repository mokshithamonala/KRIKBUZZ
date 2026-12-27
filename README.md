# KRIKBUZZ LIVE 2.0

Intelligent cricket experience platform built for real-world live scores, sequenced ball-by-ball replay, grounded AI match analysis, predictions, and moderated fan engagement.

- **Frontend:** React 19, TypeScript, TanStack Start, Vite, Tailwind CSS v4
- **Backend:** FastAPI (Python), WebSocket rooms, Redis/Upstash pub/sub, Supabase Auth & PostgreSQL
- **Live Cricket Providers (Zero-Cost Tier):** Sportmonks Free API, SportScore, CricketData (CricAPI fallback), Cricsheet (historical replay only)
- **AI:** Google Gemini (server-side only via `GEMINI_API_KEY` / `LLM_API_KEY`) with deterministic factual fallback
- **Repository:** `https://github.com/mokshithamonala/KRIKBUZZ`
- **Configured Upstream Backend:** `https://krikbuzz-d8nc.onrender.com`

---

## Accessing the Always-Live Demo Match (`matchId: demo`)

The **homepage hero** automatically prioritizes verified **real-world** cricket fixtures (active India international → major international → major league/domestic → other live → break/delay → nearest upcoming → recently completed). It never substitutes simulated matches for missing real-world scores.

To inspect the **mandatory always-live simulator (`matchId: demo`)**:
- Open **Experiences → Open Demo Live**, or navigate directly to `/match-centre?mode=demo&tab=live`.
- Or call `GET /api/matches` (always includes `demo`) and `WS /ws?matchId=demo&since=0`.

---

## Architecture Overview

```
Browser (React / TanStack Start)
  ├── /api/*        ──► src/server/api-handler.ts (server-side proxy, key isolation, real cricket cache)
  │                         └──► FastAPI Backend (backend/app/main.py)
  └── wss://.../ws  ──► MatchConnectionManager (race-free replay buffer + slow-client isolation)
                              ├── HackathonRuntime (authoritative `demo` simulator, 3s cadence)
                              ├── HistoricalReplayManager (Cricsheet / sample progressive replay)
                              └── Redis / Upstash Pub/Sub (optional multi-instance fan-out)
```

---

## Mandatory API & WebSocket Contract

| Method | Path | Notes |
|---|---|---|
| `GET` | `/api/health` | Returns `{"status":"ok"}` |
| `POST` | `/api/auth/signup` | Creates a `fan` role account (ignores client-supplied roles), returns `{"token","user"}` |
| `POST` | `/api/auth/login` | Returns `{"token","user"}` for valid credentials |
| `GET` | `/api/matches` | Lists available matches including `demo` |
| `GET` | `/api/matches/:id/balls?since=SEQ` | Returns `{"balls":[...]}` ordered strictly ascending where `seq > SEQ` |
| `WS` | `/ws?matchId=demo&since=SEQ` | Replays missed balls in order without dropping live balls, then streams `{"type":"ball","seq":INT,...}` |
| `POST` | `/api/matches/:id/predictions` | Auth required; buckets `0-5`, `6-10`, `11+`; locks on the **first delivery** of the over (including wides/no-balls); 10/3/0 virtual points |
| `GET` | `/api/matches/:id/leaderboard` | Ranked virtual points leaderboard |
| `POST` | `/api/matches/:id/chat` | Auth required; 5 msgs / 10s rolling window (`429`); moderation blocks abusive/PII content (`422`) |
| `POST` | `/api/matches/:id/ask` | Grounded match Q&A backed by deterministic calculations |
| `POST` | `/api/matches/:id/simulate` | Admin-only manual delivery trigger (returns `403` for non-admin or `real:*` matches) |

---

## Judges' Walkthrough Questions

### 1. How does a reconnecting fan receive missed balls?
- Every delivery has a monotonically increasing integer `seq` per match (preserved across `demo` cycle rollovers in `backend/app/services/hackathon_runtime.py`).
- On `WS /ws?matchId=demo&since=SEQ`, `MatchConnectionManager.begin_replay()` (`backend/app/realtime/connection_manager.py`) accepts the socket into a bounded replay buffer **before** reading historical events.
- The server captures a consistent high-water mark (`hwm_seq`), streams all events with `since < seq <= hwm_seq` in ascending order, then `finish_replay()` drains any live events buffered during replay with `seq > hwm_seq` (deduplicating by `seq`) before switching the socket to direct live broadcasts.
- Each direct send uses a 0.5s timeout so a slow client cannot stall other clients.

### 2. How do you stop AI from inventing statistics?
- Match statistics (runs, wickets, legal balls, overs, CRR, RRR, top batter, top bowler, chase requirement, boundary counts) are computed **deterministically** from verified match state before calling Gemini.
- Only verified JSON/facts for the requested `matchId` are passed to the model; cross-match data is never mixed.
- Out-of-scope questions (salary, contracts, tomorrow's weather, ticket prices, etc.) are explicitly refused.
- Deterministic analytical Win Probability (`src/lib/win-probability.ts`) supports T20, ODI, T10, and 3-way Test (Home / Draw / Away) outcomes using zero randomness and zero LLM calls.

### 3. What breaks first at 100,000 concurrent fans?
- First bottlenecks: single-process WebSocket memory & file descriptors, outbound fan-out CPU/bandwidth on a single instance, slow-client backpressure, reconnect replay bursts hitting memory/DB simultaneously, and free-tier external cricket/Gemini API quotas.
- Scaling path: horizontally scaled stateless WebSocket gateways behind a load balancer, Redis/Upstash pub/sub (or Kafka/NATS) for cross-instance fan-out, read replicas for historical `balls?since=` catch-up queries, single-leader distributed lock for the `demo` simulator, centralized quota-aware upstream polling cache, and bounded async queues for AI commentary.

---

## Local Development

```bash
npm install
cp .env.example .env   # populate keys locally; never commit secrets
npm run dev            # starts on http://0.0.0.0:3000
```

### Verification Commands

```bash
npm run lint
npm run build
npm run test
python3 -m unittest discover -s backend/tests
```

For production WebSocket load testing against a deployed backend:

```bash
python3 backend/scripts/ws_load_test.py
```

---

## Environment Variables

See `.env.example` for the complete list of variable names (no secret values are stored in the repository). Store real credentials in your platform's Secrets / Environment Variables manager. Never place private API keys in `VITE_*` or `NEXT_PUBLIC_*` variables.

---

## Known Limitations (Free Tier)

- Free Render instances sleep after inactivity; upstream background polling pauses while suspended and refreshes upon wake-up.
- Outbound raw TCP connections to external Postgres/Redis are restricted in some preview sandboxes; HTTPS Supabase APIs and in-memory fallback remain active.
- Multi-instance Redis scaling and 50-client production WSS load tests require running against the deployed Render backend with live credentials.
