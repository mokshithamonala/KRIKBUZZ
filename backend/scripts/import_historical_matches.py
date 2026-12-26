"""Stream 3 to 5 complete T20/IPL matches from Hugging Face into `backend/app/data/historical_matches/`.

Usage (run locally where `datasets` is installed — never downloads millions of rows!):
    pip install datasets
    python backend/scripts/import_historical_matches.py --max-matches 4

Source dataset requested:
    load_dataset("amarharolikar/ipl-international-cricket-ball-by-ball", "ball_by_ball", streaming=True)
"""

from __future__ import annotations

import argparse
import json
import pathlib
from collections import defaultdict
from typing import Any

OUT_DIR = pathlib.Path(__file__).resolve().parent.parent / "data" / "historical_matches"


def _code(name: str) -> str:
    words = [w for w in name.replace("-", " ").split() if w]
    if len(words) == 1:
        return words[0][:3].upper()
    return "".join(w[0].upper() for w in words[:3])


def _normalize_extra(row: dict[str, Any]) -> tuple[str, int]:
    wides = int(row.get("wides") or row.get("wide") or 0)
    noballs = int(row.get("noballs") or row.get("no_ball") or 0)
    byes = int(row.get("byes") or 0)
    legbyes = int(row.get("legbyes") or row.get("leg_bye") or 0)
    if wides > 0:
        return "wide", wides
    if noballs > 0:
        return "no-ball", noballs
    if byes > 0:
        return "bye", byes
    if legbyes > 0:
        return "leg-bye", legbyes
    extra_total = int(row.get("extras") or 0)
    return ("none", 0) if extra_total == 0 else ("bye", extra_total)


def import_matches(max_matches: int) -> int:
    try:
        from datasets import load_dataset  # type: ignore[import-not-found]
    except ImportError:
        print("ERROR: 'datasets' package is not installed. Run: pip install datasets")
        return 2

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    print(f"Streaming up to {max_matches} complete T20/IPL matches (stopping immediately once collected)...")

    ds = load_dataset(
        "amarharolikar/ipl-international-cricket-ball-by-ball",
        "ball_by_ball",
        streaming=True,
    )
    split = ds["train"] if isinstance(ds, dict) and "train" in ds else ds

    grouped: dict[str, list[dict[str, Any]]] = defaultdict(list)
    completed_ids: list[str] = []
    seen_order: list[str] = []

    for row in split:
        mid = str(row.get("match_id") or "")
        if not mid:
            continue
        if mid not in grouped:
            # When we move past a match that already has both innings, lock it in!
            for prev_id in list(seen_order):
                if prev_id != mid and prev_id not in completed_ids:
                    inns = {int(r.get("innings") or r.get("inning") or 1) for r in grouped[prev_id]}
                    if 1 in inns and 2 in inns and len(grouped[prev_id]) >= 120:
                        completed_ids.append(prev_id)
                        print(f"  [collected {len(completed_ids)}/{max_matches}] match_id={prev_id} ({len(grouped[prev_id])} balls)")
                        if len(completed_ids) >= max_matches:
                            break
            if len(completed_ids) >= max_matches:
                break
            seen_order.append(mid)
        grouped[mid].append(dict(row))

    if not completed_ids:
        print("No complete 2-innings matches collected. Check dataset field names.")
        return 1

    for mid in completed_ids[:max_matches]:
        rows = grouped[mid]
        first = rows[0]
        team1 = str(first.get("batting_team") or "Team A")
        team2 = str(first.get("bowling_team") or "Team B")
        inn2_rows = [r for r in rows if int(r.get("innings") or r.get("inning") or 1) == 2]
        deliveries = []
        for r in rows:
            extra_type, extras = _normalize_extra(r)
            wkt_raw = r.get("player_dismissed") or r.get("wicket_kind")
            is_wicket = bool(wkt_raw)
            deliveries.append(
                {
                    "innings": int(r.get("innings") or r.get("inning") or 1),
                    "batter": str(r.get("striker") or r.get("batter") or "Batter"),
                    "bowler": str(r.get("bowler") or "Bowler"),
                    "runs_off_bat": int(r.get("runs_off_bat") or r.get("runs_batter") or 0),
                    "extras": extras,
                    "extra_type": extra_type,
                    "is_wicket": is_wicket,
                    "dismissal_type": str(r.get("wicket_kind") or "out") if is_wicket else None,
                }
            )
        payload = {
            "replay_id": f"hf-{mid}",
            "title": f"{team1} vs {team2}",
            "series": str(first.get("event") or first.get("series") or "Historical T20 Replay"),
            "venue": str(first.get("venue") or "Recorded Venue"),
            "toss": str(first.get("toss_winner") or "Recorded in dataset"),
            "date": str(first.get("start_date") or first.get("date") or ""),
            "format": "T20",
            "home_code": _code(team2),
            "home_name": team2,
            "away_code": _code(team1),
            "away_name": team1,
            "max_overs": 20,
            "dataset_source": "amarharolikar/ipl-international-cricket-ball-by-ball",
            "final_result": str(first.get("result") or "Completed (dataset)"),
            "innings_1_openers": [deliveries[0]["batter"], str(first.get("non_striker") or "Non-Striker")],
            "innings_1_bowler": deliveries[0]["bowler"],
            "innings_2_openers": (
                [str(inn2_rows[0].get("striker") or "Batter"), str(inn2_rows[0].get("non_striker") or "Non-Striker")]
                if inn2_rows
                else [deliveries[0]["batter"], "Non-Striker"]
            ),
            "innings_2_bowler": str(inn2_rows[0].get("bowler") or "Bowler") if inn2_rows else deliveries[0]["bowler"],
            "deliveries": deliveries,
        }
        out_path = OUT_DIR / f"hf-{mid}.json"
        out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        print(f"  [saved] {out_path}")

    print(f"Done! Saved {len(completed_ids[:max_matches])} complete match replays to {OUT_DIR}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Import 3-5 complete T20/IPL matches from Hugging Face")
    parser.add_argument("--max-matches", type=int, default=4, choices=range(1, 6))
    args = parser.parse_args()
    return import_matches(args.max_matches)


if __name__ == "__main__":
    raise SystemExit(main())
