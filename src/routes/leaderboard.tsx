import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Crown, Flame, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Input } from "@/components/ui/input";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { leaderboardData } from "@/data/platform-data";
import { leaderboardApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { LeaderboardEntry } from "@/types/cricket";

export const Route = createFileRoute("/leaderboard")({
  head: () => ({
    meta: [
      { title: "Leaderboard | KRIKBUZZ LIVE" },
      { name: "description", content: "Prediction rankings, streaks, and fan standings." },
    ],
  }),
  component: LeaderboardPage,
});

const SCOPES: LeaderboardEntry["scope"][] = ["global", "match", "weekly", "monthly", "all-time"];

function LeaderboardPage() {
  const { user, isAuthenticated } = useKrikbuzz();
  const [scope, setScope] = useState<LeaderboardEntry["scope"]>("global");
  const [query, setQuery] = useState("");
  const [liveRows, setLiveRows] = useState<LeaderboardEntry[] | null>(null);
  const [sourceLabel, setSourceLabel] = useState<"backend" | "demo">("demo");

  useEffect(() => {
    let cancelled = false;
    leaderboardApi
      .list(50)
      .then((rows) => {
        if (cancelled || !Array.isArray(rows) || rows.length === 0) return;
        setLiveRows(
          rows.map((r, i) => {
            const name = String(r["display_name"] ?? r["username"] ?? "Fan");
            const uid = String(r["user_id"] ?? `lb-${i}`);
            return {
              rank: Number(r["rank"] ?? i + 1),
              userId: uid,
              username: name,
              initials: String(r["avatar_initials"] ?? name.slice(0, 2)).toUpperCase(),
              badge: String(r["level"] ?? "Rookie"),
              accuracy: Number(r["accuracy"] ?? 0),
              streak: Number(r["streak"] ?? 0),
              points: Number(r["points"] ?? 0),
              scope: "global" as const,
              isCurrentUser: isAuthenticated && uid === user.id,
            };
          }),
        );
        setSourceLabel("backend");
      })
      .catch(() => {
        // Stay on demo standings if RPC migration is not yet applied
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user.id]);

  const filtered = useMemo(() => {
    const base =
      sourceLabel === "backend" && liveRows !== null
        ? liveRows
        : scope === "global" || scope === "all-time"
          ? leaderboardData
          : leaderboardData.filter((l) => l.scope === scope || l.isCurrentUser || l.rank <= 3);
    const q = query.trim().toLowerCase();
    return q ? base.filter((l) => l.username.toLowerCase().includes(q)) : base;
  }, [liveRows, query, scope, sourceLabel]);

  const first = filtered[0];
  const second = filtered[1];
  const third = filtered[2];

  return (
    <div className="shell py-8 sm:py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-sans text-3xl font-extrabold tracking-tight sm:text-4xl">
            Leaderboard
          </h1>
          <p className="mt-1.5 text-base text-muted-foreground">
            {sourceLabel === "backend"
              ? "Live standings from backend match rankings."
              : "Demo prediction standings — connect backend for live multi-user rankings."}
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search player..."
            className="h-10 pl-10 text-sm"
            aria-label="Search leaderboard"
          />
        </div>
      </div>

      {/* Scope Tabs */}
      {sourceLabel !== "backend" ? (
        <div className="no-scrollbar flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-border bg-surface p-1">
          {SCOPES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setScope(s)}
              className={cn(
                "shrink-0 rounded-lg px-4 py-2 text-sm font-semibold capitalize transition-colors",
                scope === s
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {s}
            </button>
          ))}
        </div>
      ) : null}

      {/* Top 3 Animated Sports Podium (2nd | 1st | 3rd) */}
      {first ? (
        <div className="grid items-end gap-5 sm:grid-cols-3">
          {second ? (
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 }}
              className="ott-panel order-2 flex flex-col items-center rounded-2xl border-silver/40 p-6 text-center sm:order-1"
            >
              <span className="inline-flex size-16 items-center justify-center rounded-full border-2 border-silver/60 bg-silver/15 font-score text-2xl font-bold text-silver">
                {second.initials}
              </span>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-silver">
                2nd Place
              </p>
              <p className="mt-1 text-xl font-bold">{second.username}</p>
              <p className="mt-2 font-score text-4xl font-bold tabular-nums text-foreground">
                {second.points.toLocaleString("en-US")}
              </p>
              <p className="text-xs text-muted-foreground">{second.badge}</p>
            </motion.div>
          ) : (
            <div className="hidden sm:block sm:order-1" />
          )}

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="ott-panel order-1 flex flex-col items-center rounded-2xl border-gold/55 bg-gold/6 p-7 text-center sm:order-2 sm:py-9"
          >
            <Crown className="mb-2 size-7 text-gold" />
            <span className="inline-flex size-20 items-center justify-center rounded-full border-2 border-gold bg-gold/15 font-score text-3xl font-bold text-gold">
              {first.initials}
            </span>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-gold">
              Champion · #1
            </p>
            <p className="mt-1 text-2xl font-extrabold">{first.username}</p>
            <p className="mt-2 font-score text-5xl font-bold tabular-nums text-gold">
              {first.points.toLocaleString("en-US")}
            </p>
            <p className="text-sm text-muted-foreground">{first.badge}</p>
          </motion.div>

          {third ? (
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.14 }}
              className="ott-panel order-3 flex flex-col items-center rounded-2xl border-bronze/40 p-6 text-center"
            >
              <span className="inline-flex size-16 items-center justify-center rounded-full border-2 border-bronze/60 bg-bronze/15 font-score text-2xl font-bold text-bronze">
                {third.initials}
              </span>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-bronze">
                3rd Place
              </p>
              <p className="mt-1 text-xl font-bold">{third.username}</p>
              <p className="mt-2 font-score text-4xl font-bold tabular-nums text-foreground">
                {third.points.toLocaleString("en-US")}
              </p>
              <p className="text-xs text-muted-foreground">{third.badge}</p>
            </motion.div>
          ) : (
            <div className="hidden sm:block sm:order-3" />
          )}
        </div>
      ) : (
        <div className="ott-panel rounded-2xl p-10 text-center text-base text-muted-foreground">
          {sourceLabel === "backend"
            ? "No players have scored predictions in this match yet."
            : "No players match your search."}
        </div>
      )}

      {/* Full Rankings Table */}
      {filtered.length > 0 ? (
        <div className="ott-panel overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[34rem] text-[0.9375rem]">
            <thead>
              <tr className="border-b border-border/70 bg-surface-elevated text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="px-5 py-3.5">Rank</th>
                <th className="px-5 py-3.5">Player</th>
                <th className="px-5 py-3.5">Tier</th>
                <th className="px-5 py-3.5 text-right">Streak</th>
                <th className="px-5 py-3.5 text-right">Points</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr
                  key={row.userId}
                  className={cn(
                    "border-b border-border/45 last:border-b-0 transition-colors hover:bg-surface-elevated/50",
                    row.isCurrentUser && "bg-primary/10",
                  )}
                >
                  <td className="px-5 py-4 font-score text-2xl font-bold tabular-nums">
                    {row.rank}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex size-9 items-center justify-center rounded-full bg-surface-elevated text-xs font-bold">
                        {row.initials}
                      </span>
                      <span className="font-semibold">
                        {row.username}
                        {row.isCurrentUser ? (
                          <span className="ml-2 text-xs font-semibold text-primary">(You)</span>
                        ) : null}
                      </span>
                    </div>
                  </td>
                  <td className="px-5 py-4 text-sm text-muted-foreground">{row.badge}</td>
                  <td className="px-5 py-4 text-right tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-gold">
                      <Flame className="size-4" />
                      {row.streak}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right font-score text-2xl font-bold tabular-nums">
                    {row.points.toLocaleString("en-US")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
