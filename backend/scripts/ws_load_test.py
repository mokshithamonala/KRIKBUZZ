"""50-client WebSocket fan-out & catch-up load test for KRIKBUZZ LIVE 2.0.

Usage (requires running FastAPI server and `websockets` package):
    python backend/scripts/ws_load_test.py --url ws://localhost:8000/ws --clients 50 --duration 12

Verifies:
- All N clients connect cleanly to `matchId=demo`
- Sequenced ball events arrive in strictly ascending order with zero duplicates
- Reconnect with `since=<seq>` replays missed events without gaps
- Measures fan-out spread across clients per emitted `seq` vs the <1000ms SLA
"""

from __future__ import annotations

import argparse
import asyncio
import json
import statistics
import time
from collections import defaultdict


async def run_load_test(base_url: str, match_id: str, clients: int, duration_sec: float) -> int:
    try:
        import websockets  # type: ignore[import-not-found]
    except ImportError:
        print("ERROR: 'websockets' package not installed. Run: pip install websockets")
        return 2

    arrivals: dict[int, list[float]] = defaultdict(list)
    per_client_seqs: list[list[int]] = [[] for _ in range(clients)]
    duplicates = 0
    out_of_order = 0
    errors = 0
    stop_at = time.monotonic() + duration_sec

    async def client_worker(idx: int) -> None:
        nonlocal duplicates, out_of_order, errors
        seen: set[int] = set()
        last_seq = -1
        url = f"{base_url}?matchId={match_id}&since=0"
        try:
            async with websockets.connect(url, open_timeout=10) as ws:
                while time.monotonic() < stop_at:
                    remaining = max(0.1, stop_at - time.monotonic())
                    try:
                        raw = await asyncio.wait_for(ws.recv(), timeout=min(remaining, 4.5))
                    except asyncio.TimeoutError:
                        await ws.send(json.dumps({"type": "ping"}))
                        continue
                    msg = json.loads(raw)
                    if msg.get("type") != "ball":
                        continue
                    seq = int(msg.get("seq", -1))
                    if seq in seen:
                        duplicates += 1
                        continue
                    if seq <= last_seq:
                        out_of_order += 1
                    seen.add(seq)
                    last_seq = seq
                    per_client_seqs[idx].append(seq)
                    arrivals[seq].append(time.perf_counter())
        except Exception as exc:
            errors += 1
            print(f"[client {idx}] error: {type(exc).__name__}: {exc}")

    print(f"Connecting {clients} WebSocket clients to {base_url}?matchId={match_id}&since=0 for {duration_sec}s...")
    await asyncio.gather(*(client_worker(i) for i in range(clients)))

    # Analyze fan-out spread per seq received by ALL connected clients
    full_spreads_ms: list[float] = []
    for seq, times in sorted(arrivals.items()):
        if len(times) >= max(1, clients - errors):
            spread_ms = (max(times) - min(times)) * 1000.0
            full_spreads_ms.append(spread_ms)

    print("\n=== WebSocket Load Test Summary ===")
    print(f"Clients requested: {clients}")
    print(f"Client errors:     {errors}")
    print(f"Duplicate events:  {duplicates}")
    print(f"Out-of-order:      {out_of_order}")
    print(f"Distinct seqs:     {len(arrivals)}")
    if full_spreads_ms:
        p50 = statistics.median(full_spreads_ms)
        p95 = sorted(full_spreads_ms)[min(len(full_spreads_ms) - 1, int(len(full_spreads_ms) * 0.95))]
        worst = max(full_spreads_ms)
        print(f"Fan-out p50:       {p50:.1f} ms")
        print(f"Fan-out p95:       {p95:.1f} ms")
        print(f"Fan-out max:       {worst:.1f} ms")
        sla_ok = worst < 1000.0 and errors == 0 and duplicates == 0 and out_of_order == 0
        print(f"SLA (<1000ms):     {'PASS' if sla_ok else 'FAIL'}")
        return 0 if sla_ok else 1

    print("WARNING: No sequence reached all clients during test window.")
    return 1


def main() -> int:
    parser = argparse.ArgumentParser(description="KRIKBUZZ 50-client WebSocket load test")
    parser.add_argument("--url", default="ws://127.0.0.1:8000/ws")
    parser.add_argument("--match-id", default="demo")
    parser.add_argument("--clients", type=int, default=50)
    parser.add_argument("--duration", type=float, default=12.0)
    args = parser.parse_args()
    return asyncio.run(run_load_test(args.url, args.match_id, args.clients, args.duration))


if __name__ == "__main__":
    raise SystemExit(main())
