import { createFileRoute } from "@tanstack/react-router";
import { Flame, Search, Trophy } from "lucide-react";
import { useMemo, useState } from "react";

import { DemoBadge, SectionHeading } from "@/components/site/primitives";
import { Input } from "@/components/ui/input";
import { leaderboardData } from "@/data/platform-data";
import { cn } from "@/lib/utils";
import type { LeaderboardEntry } from "@/types/cricket";

export const Route = createFileRoute("/leaderboard")({
  head: () => ({
    meta: [
      { title: "Leaderboard | KRIKBUZZ LIVE" },
      { name: "description", content: "Global, friends, match, weekly, monthly, and all-time prediction rankings." },
    ],
  }),
  component: LeaderboardPage,
});

const SCOPES: LeaderboardEntry["scope"][] = ["global", "friends", "match", "weekly", "monthly", "all-time"];

function LeaderboardPage() {
  const [scope, setScope] = useState<LeaderboardEntry["scope"]>("global");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const perPage = 6;

  const filtered = useMemo(() => {
    const base = scope === "global" || scope === "all-time"
      ? leaderboardData
      : leaderboardData.filter((l) => l.scope === scope || l.isCurrentUser || l.rank <= 3);
    const q = query.trim().toLowerCase();
    return q ? base.filter((l) => l.username.toLowerCase().includes(q)) : base;
  }, [query, scope]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const slice = filtered.slice((page - 1) * perPage, page * perPage);
  const podium = filtered.slice(0, 3);

  return (
    <div className="shell py-10 sm:py-14 space-y-6">
      <SectionHeading
        eyebrow="Fan Rankings"
        title="Prediction Leaderboard"
        text="Compare points, accuracy, and streaks across Global, Friends, Match, Weekly, Monthly, and All-Time boards."
        action={<DemoBadge label="Sample standings" />}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {SCOPES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => { setScope(s); setPage(1); }}
              className={cn(
                "shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors",
                scope === s ? "border-primary bg-primary/20 text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {s}
            </button>
          ))}
        </div>
        <div className="relative max-w-xs">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder="Search fan..." className="pl-9" />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {podium.map((p, idx) => (
          <div
            key={p.userId}
            className={cn(
              "glass flex flex-col items-center rounded-3xl p-5 text-center",
              idx === 0 && "border-gold/50 bg-gold/10",
            )}
          >
            <span className="inline-flex size-12 items-center justify-center rounded-full bg-brand font-display text-xl font-bold text-primary-foreground">
              {p.initials}
            </span>
            <p className="mt-3 flex items-center gap-1.5 font-display text-2xl font-bold">
              {idx === 0 ? <Trophy className="size-5 text-gold" /> : null}
              #{idx + 1} {p.username}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{p.badge} · {p.accuracy}% accuracy</p>
            <p className="mt-2 font-display text-4xl font-bold tabular-nums text-primary-glow">{p.points.toLocaleString("en-US")}</p>
          </div>
        ))}
      </div>

      <div className="glass overflow-x-auto rounded-3xl p-5">
        <table className="w-full min-w-[32rem] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="pb-2">Rank</th>
              <th className="pb-2">Fan</th>
              <th className="pb-2">Badge</th>
              <th className="pb-2 text-right">Accuracy</th>
              <th className="pb-2 text-right">Streak</th>
              <th className="pb-2 text-right">Points</th>
            </tr>
          </thead>
          <tbody>
            {slice.map((row) => (
              <tr key={row.userId} className={cn("border-t", row.isCurrentUser && "bg-primary/10")}>
                <td className="py-3 font-display text-xl font-bold">{row.rank}</td>
                <td className="py-3 font-semibold">{row.username}</td>
                <td className="py-3"><span className="rounded-full bg-secondary px-2 py-0.5 text-xs">{row.badge}</span></td>
                <td className="py-3 text-right tabular-nums">{row.accuracy}%</td>
                <td className="py-3 text-right tabular-nums"><span className="inline-flex items-center gap-1 text-gold"><Flame className="size-3.5" />{row.streak}</span></td>
                <td className="py-3 text-right font-display text-xl font-bold tabular-nums">{row.points.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
          <span>Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">Prev</button>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">Next</button>
          </div>
        </div>
      </div>
    </div>
  );
}
