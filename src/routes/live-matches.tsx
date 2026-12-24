import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Filter, MapPin, Search, Shield } from "lucide-react";
import { useMemo, useState } from "react";

import { DemoBadge, LiveBadge, SectionHeading } from "@/components/site/primitives";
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
      { name: "description", content: "Browse live, upcoming, rain-delayed, and completed cricket matches (demo fixtures)." },
    ],
  }),
  component: LiveMatchesPage,
});

const STATUS_FILTERS: ("ALL" | DetailedMatchStatus)[] = [
  "ALL",
  "LIVE",
  "UPCOMING",
  "INNINGS_BREAK",
  "RAIN_DELAY",
  "SUSPENDED",
  "COMPLETED",
  "ABANDONED",
  "OFFLINE",
];

function LiveMatchesPage() {
  const { matches, preferences, manualRevealedIds, revealMatch } = useKrikbuzz();
  const [filter, setFilter] = useState<"ALL" | DetailedMatchStatus>("ALL");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    return matches.filter((m) => {
      if (filter !== "ALL" && m.status !== filter) return false;
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return (
        m.series.toLowerCase().includes(q) ||
        m.venue.toLowerCase().includes(q) ||
        teams[m.home].name.toLowerCase().includes(q) ||
        teams[m.away].name.toLowerCase().includes(q)
      );
    });
  }, [filter, matches, query]);

  return (
    <div className="shell py-10 sm:py-14">
      <SectionHeading
        eyebrow="Match Schedule"
        title="Live & Upcoming Matches"
        text="Filter by status across LIVE, UPCOMING, INNINGS BREAK, RAIN DELAY, COMPLETED, and OFFLINE states."
        action={<DemoBadge label="Fictional demo fixtures" />}
      />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search team, venue, or series..."
            className="pl-9"
            aria-label="Search matches"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <Filter className="mr-1 size-4 shrink-0 text-muted-foreground" />
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                filter === st ? "border-primary bg-primary/20 text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {st.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="glass rounded-2xl p-10 text-center text-sm text-muted-foreground">
          No matches found for this filter. Try selecting ALL.
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((m) => {
            const masked =
              preferences.spoiler.enabled &&
              !manualRevealedIds.has(m.id) &&
              ((m.status === "LIVE" && preferences.spoiler.hideLiveScores) ||
                (m.status === "COMPLETED" && preferences.spoiler.hideResults));
            return (
              <article key={m.id} className="glass flex flex-col rounded-2xl p-5">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <span className="truncate text-xs uppercase tracking-wider text-muted-foreground">{m.series}</span>
                  {m.status === "LIVE" ? (
                    <LiveBadge />
                  ) : (
                    <span className="rounded-full border border-border bg-secondary px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wider">
                      {m.status.replace("_", " ")}
                    </span>
                  )}
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-semibold">
                      <TeamCrest code={m.home} size="sm" />
                      {teams[m.home].name}
                    </span>
                    <span className="font-display text-2xl font-bold tabular-nums">
                      {masked ? "—" : (m.homeScore ?? "Yet to bat")}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-semibold">
                      <TeamCrest code={m.away} size="sm" />
                      {teams[m.away].name}
                    </span>
                    <span className="font-display text-2xl font-bold tabular-nums">
                      {masked ? "—" : (m.awayScore ?? "Yet to bat")}
                    </span>
                  </div>
                </div>
                {masked ? (
                  <Button variant="glass" size="sm" className="mt-4 w-full text-gold" onClick={() => revealMatch(m.id)}>
                    <Shield className="size-3.5" />
                    Reveal protected score
                  </Button>
                ) : (
                  <p className="mt-4 text-sm font-medium text-pitch">{m.statusNote}</p>
                )}
                <div className="mt-auto flex items-center justify-between pt-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1 truncate">
                    <MapPin className="size-3.5 shrink-0" />
                    {m.venue}
                  </span>
                  <Link
                    to="/match-centre/$matchId"
                    params={{ matchId: m.id }}
                    className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary hover:underline"
                  >
                    Open <ArrowUpRight className="size-3.5" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
