import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Calendar,
  Clock,
  ExternalLink,
  Layers,
  MapPin,
  Radio,
  Search,
  Server,
  Shield,
  Trophy,
  Tv,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { AnimatedNumber } from "@/components/site/primitives";
import { TeamCrest } from "@/components/site/TeamCrest";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import {
  SUPPLIED_SCHEDULE,
  getScheduleSeriesSummaries,
  type ScheduleEntry,
} from "@/data/cricket-schedule";
import { getMatchResultText } from "@/data/demo-match-sequence";
import { hackathonApi, type LiveCricketResponse } from "@/lib/api";
import { formatOvers } from "@/lib/cricket-engine";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/live-matches")({
  head: () => ({
    meta: [
      { title: "Live Scores & Match Schedule | KRIKBUZZ LIVE" },
      {
        name: "description",
        content:
          "Follow Demo Premier League live scores, browse the Dec 2026 – Jan 2027 cricket schedule, view series, and watch authorized historical replays.",
      },
    ],
  }),
  component: LiveMatchesPage,
});

type HubTab = "live" | "schedule" | "results" | "series" | "replays";
type ScheduleFilter =
  "ALL" | "International" | "T20 Leagues" | "Domestic" | "Women" | "Test" | "ODI" | "T20";

const HUB_TABS: { id: HubTab; label: string; icon: typeof Radio }[] = [
  { id: "live", label: "Live Scores", icon: Radio },
  { id: "schedule", label: "Match Schedule", icon: Calendar },
  { id: "results", label: "Results", icon: Trophy },
  { id: "series", label: "Series", icon: Layers },
  { id: "replays", label: "Historical Replays", icon: Tv },
];

const SCHEDULE_FILTERS: { key: ScheduleFilter; label: string }[] = [
  { key: "ALL", label: "All Matches" },
  { key: "International", label: "International" },
  { key: "T20 Leagues", label: "T20 Leagues" },
  { key: "Domestic", label: "Domestic" },
  { key: "Women", label: "Women's Cricket" },
  { key: "Test", label: "Test" },
  { key: "ODI", label: "ODI" },
  { key: "T20", label: "T20" },
];

function groupByDate(entries: ScheduleEntry[]) {
  const groups: Array<{ dateIso: string; dateLabel: string; items: ScheduleEntry[] }> = [];
  for (const e of entries) {
    const existing = groups.find((g) => g.dateIso === e.dateIso);
    if (existing) existing.items.push(e);
    else groups.push({ dateIso: e.dateIso, dateLabel: e.dateLabel, items: [e] });
  }
  return groups;
}

function LiveMatchesPage() {
  const { matchState, innings1State, preferences, manualRevealedIds, revealMatch } = useKrikbuzz();
  const [activeTab, setActiveTab] = useState<HubTab>("live");
  const [scheduleFilter, setScheduleFilter] = useState<ScheduleFilter>("ALL");
  const [groupTests, setGroupTests] = useState(true);
  const [query, setQuery] = useState("");
  const [liveFeed, setLiveFeed] = useState<LiveCricketResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      hackathonApi
        .liveCricket()
        .then((res) => {
          if (!cancelled) setLiveFeed(res);
        })
        .catch(() => {
          if (!cancelled) setLiveFeed((prev) => prev ?? null);
        });
    };
    load();
    const timer = window.setInterval(load, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const isMasked =
    preferences.spoiler.enabled &&
    preferences.spoiler.hideLiveScores &&
    !manualRevealedIds.has("demo");

  const hbhScore =
    matchState.battingTeam === "HBH"
      ? `${matchState.totalRuns}/${matchState.wickets}`
      : innings1State
        ? `${innings1State.totalRuns}/${innings1State.wickets}`
        : "0/0";
  const hbhOvers =
    matchState.battingTeam === "HBH"
      ? formatOvers(matchState.legalBalls)
      : innings1State
        ? formatOvers(innings1State.legalBalls)
        : "0.0";
  const cpcScore =
    matchState.battingTeam === "CPC" ? `${matchState.totalRuns}/${matchState.wickets}` : "—";
  const cpcOvers =
    matchState.battingTeam === "CPC" ? formatOvers(matchState.legalBalls) : "Yet to bat";

  const finalResult = getMatchResultText(
    innings1State,
    matchState.innings === 2 ? matchState : null,
  );

  const filteredSchedule = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SUPPLIED_SCHEDULE.filter((item) => {
      if (scheduleFilter !== "ALL") {
        if (
          scheduleFilter === "International" ||
          scheduleFilter === "T20 Leagues" ||
          scheduleFilter === "Domestic" ||
          scheduleFilter === "Women"
        ) {
          if (item.category !== scheduleFilter) return false;
        } else if (item.format !== scheduleFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        item.series.toLowerCase().includes(q) ||
        item.matchTitle.toLowerCase().includes(q) ||
        item.venue.toLowerCase().includes(q) ||
        item.city.toLowerCase().includes(q) ||
        item.team1.toLowerCase().includes(q) ||
        item.team2.toLowerCase().includes(q)
      );
    });
  }, [query, scheduleFilter]);

  const dateGroupedSchedule = useMemo(() => groupByDate(filteredSchedule), [filteredSchedule]);

  const groupedTestsList = useMemo(() => {
    const byGroup = new Map<string, ScheduleEntry[]>();
    for (const entry of filteredSchedule) {
      const arr = byGroup.get(entry.matchGroupId) ?? [];
      arr.push(entry);
      byGroup.set(entry.matchGroupId, arr);
    }
    return Array.from(byGroup.values());
  }, [filteredSchedule]);

  const seriesSummaries = useMemo(() => getScheduleSeriesSummaries(), []);

  return (
    <div className="shell py-8 sm:py-10 space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E1E7E3] pb-5">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#18231F] sm:text-4xl">
            Live Scores & Schedule
          </h1>
          <p className="mt-1 text-sm text-[#68756F]">
            Follow the live Demo Premier League fixture, inspect the Dec 2026 – Jan 2027 schedule,
            and explore series.
          </p>
        </div>
        <span className="rounded-full border border-[#E1E7E3] bg-[#F4F7F5] px-3 py-1 text-xs font-semibold text-[#173D32]">
          Zero fabricated upcoming scores
        </span>
      </div>

      {/* Horizontal Tab Bar */}
      <div className="rounded-xl border border-[#E1E7E3] bg-white px-2 shadow-[var(--shadow-card)]">
        <div
          role="tablist"
          aria-label="Scores and schedule sections"
          className="no-scrollbar flex items-center gap-1 overflow-x-auto"
        >
          {HUB_TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className={cn(
                  "relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap px-4 py-3 text-sm font-semibold transition-colors",
                  active ? "text-[#087F5B]" : "text-[#18231F]/80 hover:text-[#087F5B]",
                )}
              >
                <t.icon className="size-4" />
                {t.label}
                {active ? (
                  <span
                    className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-[#087F5B]"
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB: LIVE SCORES */}
      {activeTab === "live" && (
        <div className="space-y-6">
          {/* Primary Demo Live Match Card */}
          <div className="overflow-hidden rounded-2xl border border-[#E1E7E3] bg-white shadow-[var(--shadow-card)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E1E7E3] bg-[#F4F7F5] px-5 py-2.5 text-xs">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#087F5B]/12 px-2.5 py-0.5 font-bold text-[#087F5B]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#C83C49] animate-pulse" />
                  {matchState.status === "COMPLETED" ? "Completed · Restarting" : "Simulated Live"}
                </span>
                <span className="font-medium text-[#68756F]">
                  Demo Premier League · Match 24 · T20
                </span>
              </div>
              <span className="text-[#68756F]">Skyline Oval (Demo Venue)</span>
            </div>

            <div className="grid gap-6 p-6 md:grid-cols-[1fr_auto] md:items-center">
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <TeamCrest code="HBH" size={40} />
                    <div>
                      <div className="text-base font-bold text-[#18231F]">Harbour Hurricanes</div>
                      <div className="text-xs text-[#68756F]">
                        {matchState.battingTeam === "HBH" ? "Batting" : "1st Innings complete"}
                      </div>
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="font-display text-3xl font-extrabold text-[#18231F]">
                      {isMasked ? (
                        "—"
                      ) : matchState.battingTeam === "HBH" ? (
                        <>
                          <AnimatedNumber value={matchState.totalRuns} />/{matchState.wickets}
                        </>
                      ) : (
                        hbhScore
                      )}
                    </span>
                    <span className="ml-2 text-xs font-medium text-[#68756F]">
                      {isMasked ? "" : `(${hbhOvers} ov)`}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <TeamCrest code="CPC" size={40} />
                    <div>
                      <div className="text-base font-bold text-[#18231F]">Capital Chargers</div>
                      <div className="text-xs text-[#68756F]">
                        {matchState.battingTeam === "CPC" ? "Chasing" : "Yet to bat"}
                      </div>
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="font-display text-3xl font-extrabold text-[#18231F]">
                      {isMasked ? (
                        "—"
                      ) : matchState.battingTeam === "CPC" ? (
                        <>
                          <AnimatedNumber value={matchState.totalRuns} />/{matchState.wickets}
                        </>
                      ) : (
                        cpcScore
                      )}
                    </span>
                    <span className="ml-2 text-xs font-medium text-[#68756F]">
                      {isMasked
                        ? ""
                        : matchState.battingTeam === "CPC"
                          ? `(${cpcOvers} ov)`
                          : "Yet to bat"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-start gap-2.5 md:items-end">
                {isMasked ? (
                  <button
                    type="button"
                    onClick={() => revealMatch("demo")}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#A57E12] hover:underline"
                  >
                    <Shield className="size-3.5" />
                    Reveal protected score
                  </button>
                ) : (
                  <p className="text-xs font-semibold text-[#087F5B]">
                    {finalResult ??
                      (matchState.target !== null
                        ? `Target ${matchState.target} · Need ${Math.max(0, matchState.target - matchState.totalRuns)} off ${Math.max(0, matchState.maxOvers * 6 - matchState.legalBalls)} balls`
                        : matchState.events.length === 0
                          ? "HBH won the toss and elected to bat first"
                          : `Auto-progressing every 3s · Innings ${matchState.innings}`)}
                  </p>
                )}
                <Button asChild className="bg-[#087F5B] text-white hover:bg-[#173D32]">
                  <Link to="/match-centre/$matchId" params={{ matchId: "demo" }}>
                    Open Match Centre <ArrowRight className="size-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>

          {/* External Live Cricket Provider Status */}
          <div className="rounded-2xl border border-[#E1E7E3] bg-white p-6 shadow-[var(--shadow-card)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-[#18231F]">
                  <Server className="size-4 text-[#087F5B]" /> Real-World Live Scores
                </h2>
                <p className="mt-1 text-xs text-[#68756F]">
                  {liveFeed?.available && liveFeed.matches.length > 0
                    ? `${liveFeed.freshness_label ?? "Connected"} — showing ${liveFeed.matches.length} normalized live and recent matches.`
                    : liveFeed?.status === "rate_limited"
                      ? "Live scores quota reached temporarily. Please check back soon."
                      : liveFeed?.status === "no_live_matches"
                        ? "No live international matches are currently in progress."
                        : "Live scores are temporarily unavailable. Real international scores are never fabricated."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={liveFeed?.attribution_url ?? "https://sportscore.com"}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1 rounded-full border border-[#E1E7E3] bg-[#F4F7F5] px-2.5 py-1 text-[11px] font-bold text-[#173D32] hover:border-[#087F5B] hover:text-[#087F5B]"
                >
                  {liveFeed?.attribution ?? "Powered by SportScore"}{" "}
                  <ExternalLink className="size-3" />
                </a>
                <Button variant="outline" size="sm" onClick={() => setActiveTab("schedule")}>
                  View Upcoming Schedule
                </Button>
              </div>
            </div>
            {liveFeed?.available && liveFeed.matches.length > 0 && (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {liveFeed.matches.slice(0, 20).map((lm) => (
                  <Link
                    key={lm.id}
                    to="/match-centre/$matchId"
                    params={{ matchId: lm.id }}
                    search={{
                      tab:
                        lm.normalized_status === "Completed"
                          ? "scorecard"
                          : lm.normalized_status === "Upcoming"
                            ? "overview"
                            : "live",
                    }}
                    className="block rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] p-4 transition-colors hover:border-[#087F5B]/60 hover:bg-white"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-[#087F5B]/10 px-2 py-0.5 text-[11px] font-bold text-[#087F5B]">
                          {lm.format_label ?? (lm.match_type || "MATCH")}
                        </span>
                        {lm.has_super_over ? (
                          <span className="rounded bg-[#D4A72C]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#7A5B0B]">
                            SUPER OVER
                          </span>
                        ) : null}
                      </div>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold",
                          lm.normalized_status === "Live"
                            ? "bg-[#C83C49]/12 text-[#C83C49]"
                            : lm.normalized_status === "Completed"
                              ? "bg-[#087F5B]/12 text-[#087F5B]"
                              : "bg-white text-[#68756F] border border-[#E1E7E3]",
                        )}
                      >
                        {lm.normalized_status ??
                          (lm.match_ended ? "Completed" : lm.match_started ? "Live" : "Upcoming")}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      {lm.home_logo ? (
                        <img
                          src={lm.home_logo}
                          alt={lm.home ?? ""}
                          className="size-5 object-contain"
                        />
                      ) : null}
                      <span className="text-sm font-bold text-[#18231F]">
                        {lm.short_title ?? lm.name}
                      </span>
                      {lm.away_logo ? (
                        <img
                          src={lm.away_logo}
                          alt={lm.away ?? ""}
                          className="size-5 object-contain"
                        />
                      ) : null}
                    </div>
                    <div className="text-[11px] text-[#68756F]">{lm.series ?? lm.venue}</div>
                    {Array.isArray(lm.scores) && lm.scores.length > 0 ? (
                      <div className="mt-2 space-y-0.5 text-xs font-semibold tabular-nums text-[#18231F]">
                        {lm.scores.slice(0, 4).map((sc, idx) => (
                          <div key={idx} className="flex items-center justify-between gap-2">
                            <span className="truncate text-[#68756F]">{sc.inningLabel}</span>
                            <span className="shrink-0 font-bold text-[#18231F]">
                              {sc.runs}/{sc.wickets} ({sc.overs} ov)
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#173D32]">{lm.status}</span>
                      <span className="shrink-0 font-bold text-[#087F5B]">Details →</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: MATCH SCHEDULE */}
      {activeTab === "schedule" && (
        <div className="space-y-5">
          {/* Filter & Search Bar */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] p-1">
              {SCHEDULE_FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setScheduleFilter(f.key)}
                  className={cn(
                    "shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                    scheduleFilter === f.key
                      ? "bg-[#087F5B] text-white"
                      : "text-[#68756F] hover:text-[#18231F]",
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setGroupTests((v) => !v)}
                className={cn(
                  "h-9 rounded-lg border px-3 text-xs font-semibold transition-colors",
                  groupTests
                    ? "border-[#087F5B] bg-[#087F5B]/10 text-[#087F5B]"
                    : "border-[#E1E7E3] bg-white text-[#68756F]",
                )}
              >
                {groupTests ? "Grouped multi-day Tests" : "By calendar date"}
              </button>
              <div className="relative w-full sm:w-56">
                <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#68756F]" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search team, series, venue..."
                  className="h-9 border-[#E1E7E3] bg-white pl-8 text-xs"
                  aria-label="Search schedule"
                />
              </div>
            </div>
          </div>

          {filteredSchedule.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E1E7E3] bg-white p-12 text-center">
              <p className="text-sm font-bold text-[#18231F]">
                No scheduled fixtures match this filter
              </p>
              <p className="mt-1 text-xs text-[#68756F]">
                The imported schedule covers International fixtures from Dec 26, 2026 to Jan 6,
                2027.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => {
                  setScheduleFilter("ALL");
                  setQuery("");
                }}
              >
                Show All Fixtures
              </Button>
            </div>
          ) : groupTests ? (
            <div className="grid gap-4 md:grid-cols-2">
              {groupedTestsList.map((group) => {
                const first = group[0]!;
                const isMultiDay = group.length > 1;
                return (
                  <article
                    key={first.matchGroupId}
                    className="rounded-2xl border border-[#E1E7E3] bg-white p-5 shadow-[var(--shadow-card)] flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="rounded-full bg-[#087F5B]/10 px-2.5 py-0.5 font-bold text-[#087F5B]">
                          {first.format}
                        </span>
                        <span className="font-medium text-[#68756F]">{first.category}</span>
                      </div>
                      <p className="mt-2 text-xs font-semibold text-[#68756F]">{first.series}</p>
                      <h3 className="mt-1 text-base font-bold text-[#18231F]">
                        {first.team1} vs {first.team2}, {first.matchNumberLabel}
                      </h3>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#68756F]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3.5 text-[#087F5B]" /> {first.venue}, {first.city}
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-[#F4F7F5] px-3 py-2 text-xs">
                        <Clock className="size-3.5 text-[#087F5B]" />
                        <span className="font-bold text-[#18231F]">{first.istTime} IST</span>
                        <span className="text-[#68756F]">{first.gmtTime}</span>
                        <span className="text-[#68756F]">{first.localTime}</span>
                      </div>
                      {isMultiDay && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {group.map((d) => (
                            <span
                              key={d.id}
                              className="rounded-md border border-[#E1E7E3] bg-white px-2 py-0.5 text-[11px] font-medium text-[#173D32]"
                            >
                              Day {d.dayNumber}:{" "}
                              {d.dateLabel.replace(" 2026", "").replace(" 2027", "")}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-[#E1E7E3] pt-3 text-xs">
                      <span className="font-semibold text-[#7A5B0B]">
                        {isMultiDay ? `${group.length} scheduled days` : first.dateLabel}
                      </span>
                      <span className="text-[#68756F]">Scheduled</span>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="space-y-5">
              {dateGroupedSchedule.map((day) => (
                <div
                  key={day.dateIso}
                  className="overflow-hidden rounded-2xl border border-[#E1E7E3] bg-white shadow-[var(--shadow-card)]"
                >
                  <div className="flex items-center justify-between border-b border-[#E1E7E3] bg-[#F4F7F5] px-5 py-2.5">
                    <span className="text-xs font-extrabold tracking-wider text-[#173D32]">
                      {day.dateLabel}
                    </span>
                    <span className="text-[11px] font-medium text-[#68756F]">
                      {day.items[0]?.relativeLabel}
                    </span>
                  </div>
                  <div className="divide-y divide-[#E1E7E3]">
                    {day.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="rounded bg-[#087F5B]/10 px-1.5 py-0.5 font-bold text-[#087F5B]">
                              {item.format}
                            </span>
                            <span className="text-[#68756F]">{item.series}</span>
                          </div>
                          <div className="mt-1 text-sm font-bold text-[#18231F]">
                            {item.matchTitle}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1 text-xs text-[#68756F]">
                            <MapPin className="size-3 text-[#087F5B]" />
                            {item.venue}, {item.city}
                          </div>
                        </div>
                        <div className="text-right text-xs tabular-nums">
                          <div className="font-bold text-[#18231F]">{item.istTime} IST</div>
                          <div className="text-[#68756F]">{item.gmtTime}</div>
                          <div className="text-[#68756F]">{item.localTime}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: RESULTS */}
      {activeTab === "results" && (
        <div className="space-y-4">
          {finalResult ? (
            <div className="rounded-2xl border border-[#087F5B]/30 bg-white p-6 shadow-[var(--shadow-card)]">
              <div className="text-xs font-bold uppercase tracking-wider text-[#087F5B]">
                Completed Demo Result
              </div>
              <h3 className="mt-1 text-lg font-extrabold text-[#18231F]">
                Harbour Hurricanes vs Capital Chargers · Match 24
              </h3>
              <p className="mt-1 text-sm font-semibold text-[#173D32]">{finalResult}</p>
              <Button asChild size="sm" className="mt-4 bg-[#087F5B] text-white hover:bg-[#173D32]">
                <Link to="/match-centre/$matchId" params={{ matchId: "demo" }}>
                  View Full Scorecard
                </Link>
              </Button>
            </div>
          ) : null}

          {(liveFeed?.matches ?? []).some((m) => m.normalized_status === "Completed") ? (
            <div className="grid gap-4 md:grid-cols-2">
              {(liveFeed?.matches ?? [])
                .filter((m) => m.normalized_status === "Completed")
                .map((m) => (
                  <Link
                    key={m.id}
                    to="/match-centre/$matchId"
                    params={{ matchId: m.id }}
                    search={{ tab: "scorecard" }}
                    className="block rounded-2xl border border-[#E1E7E3] bg-white p-5 shadow-[var(--shadow-card)] transition-colors hover:border-[#087F5B]/60"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="rounded bg-[#087F5B]/10 px-2 py-0.5 font-bold text-[#087F5B]">
                        {m.format_label ?? m.match_type}
                      </span>
                      <span className="font-bold text-[#087F5B]">Completed</span>
                    </div>
                    <h3 className="mt-2 text-base font-bold text-[#18231F]">
                      {m.short_title ?? m.name}
                    </h3>
                    <p className="text-xs text-[#68756F]">{m.series ?? m.venue}</p>
                    {Array.isArray(m.scores) && m.scores.length > 0 ? (
                      <div className="mt-3 space-y-1 rounded-lg bg-[#F4F7F5] p-3 text-xs font-semibold tabular-nums">
                        {m.scores.map((sc, idx) => (
                          <div key={idx} className="flex justify-between gap-2">
                            <span className="text-[#68756F]">{sc.inningLabel}</span>
                            <span className="font-bold text-[#18231F]">
                              {sc.runs}/{sc.wickets} ({sc.overs} ov)
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#173D32]">{m.status}</span>
                      <span className="font-bold text-[#087F5B]">Scorecard →</span>
                    </div>
                  </Link>
                ))}
            </div>
          ) : !finalResult ? (
            <div className="rounded-2xl border border-[#E1E7E3] bg-white p-10 text-center shadow-[var(--shadow-card)]">
              <Trophy className="mx-auto size-8 text-[#D4A72C]" />
              <h3 className="mt-3 text-base font-bold text-[#18231F]">No completed results yet</h3>
              <p className="mt-1 max-w-md mx-auto text-xs text-[#68756F]">
                Completed fixtures appear here as soon as verified match results arrive.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => setActiveTab("live")}
              >
                Watch Simulated Live
              </Button>
            </div>
          ) : null}
        </div>
      )}

      {/* TAB: SERIES */}
      {activeTab === "series" && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-[#087F5B]/30 bg-white p-5 shadow-[var(--shadow-card)]">
            <span className="rounded-full bg-[#087F5B]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#087F5B]">
              Demo Series · T20
            </span>
            <h3 className="mt-2.5 text-base font-bold text-[#18231F]">Demo Premier League</h3>
            <p className="mt-1 text-xs text-[#68756F]">
              Live simulated Match 24 (HBH vs CPC) at Skyline Oval.
            </p>
            <Button asChild size="sm" className="mt-4 bg-[#087F5B] text-white hover:bg-[#173D32]">
              <Link to="/match-centre/$matchId" params={{ matchId: "demo" }}>
                Open Live Match
              </Link>
            </Button>
          </div>
          {seriesSummaries.map((s) => (
            <div
              key={s.series}
              className="rounded-2xl border border-[#E1E7E3] bg-white p-5 shadow-[var(--shadow-card)]"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                <span className="rounded-full bg-[#F4F7F5] px-2.5 py-0.5 text-[#173D32] border border-[#E1E7E3]">
                  {s.formats.join(" · ")}
                </span>
                <span className="text-[#68756F]">{s.category}</span>
              </div>
              <h3 className="mt-2.5 text-base font-bold text-[#18231F]">{s.series}</h3>
              <p className="mt-1 text-xs text-[#68756F]">
                {s.uniqueMatchesCount} match{s.uniqueMatchesCount === 1 ? "" : "es"} · {s.firstDate}{" "}
                to {s.lastDate}
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery(s.series);
                  setActiveTab("schedule");
                }}
                className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#087F5B] hover:underline"
              >
                View Fixtures <ArrowRight className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* TAB: HISTORICAL REPLAYS */}
      {activeTab === "replays" && (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-[#E1E7E3] bg-white p-6 shadow-[var(--shadow-card)] flex flex-col justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#087F5B]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#087F5B]">
                <Tv className="size-3.5" /> Authorized YouTube Stream
              </span>
              <h3 className="mt-3 text-lg font-extrabold text-[#18231F]">
                ECN Continental Cup T20I 2024 — Finals Day
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#68756F]">
                Streamed exclusively in the Historical Replay tab via authorized YouTube embed.
                Intentionally separated from Demo Premier League scoring.
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <Button asChild size="sm" className="bg-[#087F5B] text-white hover:bg-[#173D32]">
                <Link to="/match-centre" search={{ mode: "replay", tab: "live" }}>
                  Watch Replay
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline" className="border-[#E1E7E3]">
                <a
                  href="https://www.youtube.com/watch?v=Ov7tofbFSi8"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  <ExternalLink className="size-3.5" /> Open on YouTube
                </a>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
