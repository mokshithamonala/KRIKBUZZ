import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { ArrowRight, MapPin, Search, Shield } from "lucide-react";
import { useMemo, useState } from "react";

import { TeamCrest } from "@/components/site/TeamCrest";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { teams } from "@/lib/demo-data";
import { cn } from "@/lib/utils";
import type { DetailedMatchStatus } from "@/types/cricket";

export const Route = createFileRoute("/live-matches")({
  head: () => ({
    meta: [
      { title: "Live Matches | KRIKBUZZ LIVE" },
      {
        name: "description",
        content: "Browse live demo, upcoming, rain-delayed, and completed cricket matches.",
      },
    ],
  }),
  component: LiveMatchesPage,
});

const STATUS_FILTERS: { key: "ALL" | DetailedMatchStatus; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "LIVE", label: "Live Demo" },
  { key: "UPCOMING", label: "Upcoming" },
  { key: "COMPLETED", label: "Completed" },
  { key: "INNINGS_BREAK", label: "Innings Break" },
  { key: "RAIN_DELAY", label: "Rain Delay" },
];

function LiveMatchesPage() {
  const { matches, preferences, manualRevealedIds, revealMatch } = useKrikbuzz();
  const [filter, setFilter] = useState<"ALL" | DetailedMatchStatus>("ALL");
  const [query, setQuery] = useState("");
  const [seriesFilter, setSeriesFilter] = useState("ALL");

  const seriesList = useMemo(
    () => ["ALL", ...Array.from(new Set(matches.map((m) => m.series)))],
    [matches],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return matches.filter((m) => {
      if (filter !== "ALL" && m.status !== filter) return false;
      if (seriesFilter !== "ALL" && m.series !== seriesFilter) return false;
      if (!q) return true;
      return (
        m.series.toLowerCase().includes(q) ||
        m.venue.toLowerCase().includes(q) ||
        teams[m.home].name.toLowerCase().includes(q) ||
        teams[m.away].name.toLowerCase().includes(q) ||
        m.home.toLowerCase().includes(q) ||
        m.away.toLowerCase().includes(q)
      );
    });
  }, [filter, matches, query, seriesFilter]);

  return (
    <div className="shell py-8 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-sans text-3xl font-extrabold tracking-tight sm:text-4xl">
            Matches
          </h1>
          <p className="mt-1.5 text-base text-muted-foreground">
            Filter live demo fixtures, upcoming schedules, and completed results.
          </p>
        </div>
        <span className="text-sm text-muted-foreground tabular-nums">
          {filtered.length} of {matches.length} fixtures · Demo dataset
        </span>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-lg border border-border bg-background/55 p-1">
          {STATUS_FILTERS.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setFilter(s.key)}
              className={cn(
                "shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                filter === s.key
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={seriesFilter}
            onChange={(e) => setSeriesFilter(e.target.value)}
            aria-label="Filter by tournament"
            className="h-9 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground"
          >
            {seriesList.map((s) => (
              <option key={s} value={s}>
                {s === "ALL" ? "All Tournaments" : s}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search team or venue..."
              className="h-9 pl-9 text-xs"
              aria-label="Search matches"
            />
          </div>
        </div>
      </div>

      {/* Results Grid */}
      {filtered.length === 0 ? (
        <div className="ott-panel rounded-xl p-12 text-center">
          <p className="text-sm text-muted-foreground">No matches match the current filters.</p>
          <Button
            variant="glass"
            size="sm"
            className="mt-4"
            onClick={() => {
              setFilter("ALL");
              setSeriesFilter("ALL");
              setQuery("");
            }}
          >
            Reset Filters
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((m, idx) => {
            const masked =
              preferences.spoiler.enabled &&
              !manualRevealedIds.has(m.id) &&
              ((m.status === "LIVE" && preferences.spoiler.hideLiveScores) ||
                (m.status === "COMPLETED" && preferences.spoiler.hideResults));

            return (
              <motion.article
                key={m.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(idx * 0.04, 0.2) }}
                className="ott-panel group flex flex-col rounded-xl p-5 transition-colors hover:border-primary/50"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate text-muted-foreground">
                    {m.series} · {m.format}
                  </span>
                  {m.status === "LIVE" ? (
                    <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-live">
                      <span className="live-dot" aria-hidden="true" />
                      Demo Live
                    </span>
                  ) : (
                    <span className="shrink-0 font-medium text-muted-foreground">
                      {m.status.replace("_", " ")}
                    </span>
                  )}
                </div>

                <div className="mt-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2.5 font-semibold">
                      <TeamCrest code={m.home} size="sm" />
                      {teams[m.home].name}
                    </span>
                    <span className="font-display text-2xl font-bold tabular-nums">
                      {masked ? "—" : (m.homeScore ?? "—")}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2.5 font-semibold">
                      <TeamCrest code={m.away} size="sm" />
                      {teams[m.away].name}
                    </span>
                    <span className="font-display text-2xl font-bold tabular-nums">
                      {masked ? "—" : (m.awayScore ?? "—")}
                    </span>
                  </div>
                </div>

                <div className="mt-4 pt-1">
                  {masked ? (
                    <button
                      type="button"
                      onClick={() => revealMatch(m.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-gold hover:underline"
                    >
                      <Shield className="size-3.5" />
                      Reveal protected score
                    </button>
                  ) : (
                    <p className="text-xs font-medium text-pitch">{m.statusNote}</p>
                  )}
                </div>

                <div className="mt-auto flex items-center justify-between border-t border-border/60 pt-3.5 mt-4 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1 truncate">
                    <MapPin className="size-3.5 shrink-0" />
                    {m.venue}
                  </span>
                  <Link
                    to="/match-centre/$matchId"
                    params={{ matchId: m.id }}
                    className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary group-hover:translate-x-0.5 transition-transform"
                  >
                    {m.status === "LIVE" ? "Watch" : "Open"}
                    <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
