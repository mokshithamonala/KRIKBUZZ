import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Award,
  Calendar,
  ChevronRight,
  ExternalLink,
  Eye,
  HelpCircle,
  MapPin,
  Play,
  Radio,
  Shield,
  Target,
  Trophy,
  Tv,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { PlayerPortrait } from "@/components/match/PlayerPortrait";
import { RealMatchWinProbabilityCard } from "@/components/match/WinProbabilityCard";
import { CollectibleArt, inferCollectibleKind } from "@/components/rewards/CollectibleArt";
import { LiveBatSwingIndicator } from "@/components/site/Logo";
import { TeamCrest } from "@/components/site/TeamCrest";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { SUPPLIED_SCHEDULE } from "@/data/cricket-schedule";
import { achievementBadges } from "@/data/platform-data";
import {
  hackathonApi,
  replayApi,
  type HackathonLeaderboardEntry,
  type HistoricalReplaySummary,
  type LiveCricketMatch,
  type LiveCricketResponse,
} from "@/lib/api/hackathon";
import { formatOvers } from "@/lib/cricket-engine";
import { deriveTeamShortCode } from "@/lib/real-match-adapter";
import { oversToBalls } from "@/lib/sportscore";
import { cn } from "@/lib/utils";
import type { RealMatchProbabilityInput } from "@/lib/win-probability";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "KRIKBUZZ LIVE | Live Cricket Scores, Match Centre & Schedule" },
      {
        name: "description",
        content:
          "Follow live cricket scores, ball-by-ball commentary, win probability analytics, match schedules, quizzes, and fan predictions in a crisp emerald-and-white platform.",
      },
      { property: "og:title", content: "KRIKBUZZ LIVE" },
      {
        property: "og:description",
        content: "Live Cricket Match Centre, Schedule, Win Probability, Play Along & Replays.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function SectionBar({
  title,
  subtitle,
  actionLabel,
  to,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  to?: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#18231F]">
          {title}
        </h2>
        {subtitle ? <p className="mt-0.5 text-xs text-[#68756F]">{subtitle}</p> : null}
      </div>
      {actionLabel && to ? (
        <Link
          to={to}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#087F5B] transition-colors hover:text-[#173D32]"
        >
          {actionLabel}
          <ChevronRight className="size-3.5" />
        </Link>
      ) : null}
    </div>
  );
}

function statusPillClass(status: string | undefined): string {
  if (status === "Live") return "bg-[#087F5B]/12 text-[#087F5B]";
  if (status === "Innings Break" || status === "Delayed") return "bg-[#D4A72C]/15 text-[#7A5B0B]";
  if (status === "Completed") return "bg-[#173D32]/10 text-[#173D32]";
  return "bg-[#F4F7F5] text-[#68756F]";
}

const MAJOR_LEAGUE_RE =
  /\b(ipl|bbl|big bash|psl|cpl|sa20|ilt20|the hundred|ranji|sheffield|wpl|mlc|super smash|asia cup|world cup|champions trophy)\b/i;

/**
 * Deterministic priority ranker for the homepage featured real-world cricket match (§6):
 * 1. Active India international matches
 * 2. Other active major international matches
 * 3. Active major domestic and franchise matches
 * 4. Other verified ongoing matches
 * 5. Interrupted / Innings Break / Lunch / Tea / Stumps / Rain Delay
 * 6. Nearest upcoming real fixture
 * 7. Most recently completed real fixture
 */
function featuredMatchPriority(m: LiveCricketMatch): number {
  const status = m.normalized_status ?? "";
  const haystack =
    `${m.name} ${m.short_title ?? ""} ${m.series ?? ""} ${m.competition ?? ""} ${(m.teams ?? []).join(" ")}`.toLowerCase();
  const isIndia = /\bindia\b/.test(haystack) && !/\bindia\s+(a|u19|under|women)/i.test(haystack);
  const isMajorIntl = Boolean(m.is_international);
  const isMajorLeague = Boolean(m.competition_popular) || MAJOR_LEAGUE_RE.test(haystack);

  if (status === "Live") {
    if (isIndia && isMajorIntl) return 10;
    if (isMajorIntl) return 20;
    if (isMajorLeague) return 30;
    return 40;
  }
  if (status === "Innings Break" || status === "Delayed") {
    if (isIndia && isMajorIntl) return 50;
    if (isMajorIntl) return 55;
    return 60;
  }
  if (status === "Upcoming") {
    if (isIndia && isMajorIntl) return 70;
    if (isMajorIntl) return 75;
    return 80;
  }
  if (status === "Completed") {
    if (isIndia && isMajorIntl) return 90;
    if (isMajorIntl) return 95;
    return 100;
  }
  return 200;
}

function formatLocalFixtureTime(rawDate: string | undefined): string | null {
  if (!rawDate) return null;
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return rawDate;
  try {
    const ist = parsed.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
    return `${ist} IST`;
  } catch {
    return rawDate;
  }
}

function buildRealProbInput(m: LiveCricketMatch): RealMatchProbabilityInput {
  const homeName = m.home || m.teams?.[0] || "Home";
  const awayName = m.away || m.teams?.[1] || "Away";
  const homeLow = homeName.toLowerCase();
  const awayLow = awayName.toLowerCase();

  const inningsScores = (m.scores ?? []).map((sc) => {
    const teamLow = (sc.teamName || sc.inningLabel || "").toLowerCase();
    const teamSide: "home" | "away" | "unknown" = teamLow.includes(homeLow)
      ? "home"
      : teamLow.includes(awayLow)
        ? "away"
        : "unknown";
    return {
      teamSide,
      teamName: sc.teamName || sc.inningLabel,
      runs: sc.runs,
      wickets: sc.wickets,
      legalBalls: oversToBalls(sc.overs),
      ...(sc.superOver ? { superOver: true } : {}),
    };
  });

  const fmt = (m.format_label ?? m.match_type ?? "").toUpperCase();
  const maxOvers =
    fmt.includes("ODI") || fmt.includes("LIST A") ? 50 : fmt.includes("T10") ? 10 : 20;

  return {
    formatLabel: m.format_label ?? m.match_type,
    status: m.normalized_status ?? m.status,
    resultText: m.result_text ?? (m.normalized_status === "Completed" ? m.status : null),
    homeName,
    awayName,
    inningsScores,
    maxOvers,
    statusText: m.status_text ?? m.status,
  };
}

export function HomeDashboardContent() {
  const {
    matchState,
    preferences,
    manualRevealedIds,
    revealMatch,
    rewardBalance,
    rewards,
    quizzes,
  } = useKrikbuzz();

  const [liveFeed, setLiveFeed] = useState<LiveCricketResponse | null>(null);
  const [liveFeedLoading, setLiveFeedLoading] = useState(true);
  const [liveFeedError, setLiveFeedError] = useState<string | null>(null);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [replays, setReplays] = useState<HistoricalReplaySummary[]>([]);
  const [leaderboard, setLeaderboard] = useState<HackathonLeaderboardEntry[]>([]);

  useEffect(() => {
    let cancelled = false;
    const loadLiveFeed = () => {
      hackathonApi
        .liveCricket()
        .then((res) => {
          if (cancelled) return;
          if (!res.available && res.matches.length === 0) {
            setLiveFeedError(res.reason ?? "Live cricket API is temporarily unavailable.");
            setLiveFeed((prev) =>
              prev && prev.matches.length > 0
                ? { ...prev, stale: true, freshness_label: "Cached data (updates delayed)" }
                : res,
            );
          } else {
            setLiveFeedError(null);
            setLiveFeed((prev) => {
              if (
                res.matches.length === 0 &&
                res.status !== "no_live_matches" &&
                prev &&
                prev.matches.length > 0
              ) {
                return { ...prev, stale: true, freshness_label: "Cached data (updates delayed)" };
              }
              return res;
            });
          }
          setLiveFeedLoading(false);
        })
        .catch((err) => {
          if (cancelled) return;
          setLiveFeedError(
            err instanceof Error ? err.message : "Unable to reach the live cricket API right now.",
          );
          setLiveFeed((prev) =>
            prev && prev.matches.length > 0
              ? { ...prev, stale: true, freshness_label: "Cached data (updates delayed)" }
              : prev,
          );
          setLiveFeedLoading(false);
        });
    };

    loadLiveFeed();
    const timer = window.setInterval(loadLiveFeed, 60_000);
    const onFocus = () => loadLiveFeed();
    const onVis = () => {
      if (document.visibilityState === "visible") loadLiveFeed();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);

    replayApi
      .list()
      .then((list) => {
        if (!cancelled && Array.isArray(list)) setReplays(list);
      })
      .catch(() => {
        if (!cancelled) setReplays([]);
      });
    hackathonApi
      .leaderboard("demo")
      .then((rows) => {
        if (!cancelled && Array.isArray(rows)) setLeaderboard(rows);
      })
      .catch(() => {
        if (!cancelled) setLeaderboard([]);
      });

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const rankedMatches = useMemo(() => {
    const all = liveFeed?.matches ?? [];
    return [...all].sort((a, b) => {
      const pa = featuredMatchPriority(a);
      const pb = featuredMatchPriority(b);
      if (pa !== pb) return pa - pb;
      const ta = new Date(a.date || 0).getTime() || 0;
      const tb = new Date(b.date || 0).getTime() || 0;
      if (a.normalized_status === "Upcoming") return ta - tb; // nearest upcoming first
      return tb - ta; // most recently active/completed first
    });
  }, [liveFeed]);

  const realOngoingMatches = useMemo(
    () =>
      rankedMatches.filter(
        (m) =>
          m.normalized_status === "Live" ||
          m.normalized_status === "Innings Break" ||
          m.normalized_status === "Delayed",
      ),
    [rankedMatches],
  );

  const realCompletedMatches = useMemo(
    () => rankedMatches.filter((m) => m.normalized_status === "Completed"),
    [rankedMatches],
  );

  const featuredMatch = useMemo(() => {
    if (selectedMatchId) {
      const found = rankedMatches.find((m) => m.id === selectedMatchId);
      if (found) return found;
    }
    return rankedMatches[0] ?? null;
  }, [rankedMatches, selectedMatchId]);

  const switcherMatches = useMemo(() => {
    if (realOngoingMatches.length > 1) return realOngoingMatches.slice(0, 6);
    return rankedMatches.slice(0, 5);
  }, [realOngoingMatches, rankedMatches]);

  const featuredMasked = Boolean(
    featuredMatch &&
    preferences.spoiler.enabled &&
    preferences.spoiler.hideLiveScores &&
    !manualRevealedIds.has(featuredMatch.id),
  );

  const featuredHomeName = featuredMatch?.home || featuredMatch?.teams?.[0] || "Home";
  const featuredAwayName = featuredMatch?.away || featuredMatch?.teams?.[1] || "Away";
  const featuredHomeShort = deriveTeamShortCode(featuredHomeName);
  const featuredAwayShort = deriveTeamShortCode(featuredAwayName);
  const featuredIsLive = featuredMatch?.normalized_status === "Live";
  const featuredIsCompleted = featuredMatch?.normalized_status === "Completed";

  const featuredScoresBySide = useMemo(() => {
    if (!featuredMatch) return { home: null, away: null };
    const homeLow = featuredHomeName.toLowerCase();
    const awayLow = featuredAwayName.toLowerCase();
    const scores = featuredMatch.scores ?? [];
    const homeScores = scores.filter((s) =>
      (s.teamName || s.inningLabel || "").toLowerCase().includes(homeLow),
    );
    const awayScores = scores.filter((s) =>
      (s.teamName || s.inningLabel || "").toLowerCase().includes(awayLow),
    );
    const fmt = (arr: typeof scores, fallback?: string) => {
      if (arr.length === 0) return fallback ? { score: fallback, overs: "" } : null;
      const latest = arr[arr.length - 1]!;
      const scoreStr = arr
        .filter((x) => !x.superOver)
        .map((x) => (x.wickets >= 10 && arr.length > 1 ? `${x.runs}` : `${x.runs}/${x.wickets}`))
        .join(" & ");
      return {
        score: scoreStr || `${latest.runs}/${latest.wickets}`,
        overs: latest.overs ? `${latest.overs} overs` : "",
      };
    };
    return {
      home: fmt(homeScores, featuredMatch.home_score_text),
      away: fmt(awayScores, featuredMatch.away_score_text),
    };
  }, [featuredMatch, featuredHomeName, featuredAwayName]);

  const sortedBatters = Object.values(matchState.batters).sort((a, b) => b.runs - a.runs);
  const sortedBowlers = Object.values(matchState.bowlers).sort((a, b) => b.wickets - a.wickets);
  const topBatter = sortedBatters[0];
  const topBowler = sortedBowlers[0];
  const liveQuiz = quizzes.find((q) => q.status === "live") ?? quizzes[0];
  const topThree = leaderboard.slice(0, 3);
  const unlockedCount = achievementBadges.filter((b) => b.unlocked).length;

  return (
    <div className="pb-16">
      {/* HERO: Automatically Discovered Real-World Featured Match + Deterministic Win Probability */}
      <section className="border-b border-[#E1E7E3] bg-[#F4F7F5] py-8 sm:py-10">
        <div className="shell space-y-4">
          {/* Switcher strip when multiple verified matches are available */}
          {switcherMatches.length > 1 ? (
            <div
              className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1"
              aria-label="Switch featured real-world match"
            >
              <span className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-[#68756F]">
                {realOngoingMatches.length > 1 ? "Active Matches:" : "Featured Matches:"}
              </span>
              {switcherMatches.map((m) => {
                const selected = featuredMatch?.id === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMatchId(m.id)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                      selected
                        ? "border-[#087F5B] bg-[#087F5B] text-white"
                        : "border-[#E1E7E3] bg-white text-[#18231F] hover:border-[#087F5B]/50",
                    )}
                  >
                    {m.normalized_status === "Live" ? (
                      <span
                        className={cn(
                          "size-1.5 rounded-full",
                          selected ? "bg-white" : "bg-[#087F5B]",
                        )}
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="whitespace-nowrap">{m.short_title ?? m.name}</span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {featuredMatch ? (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(19rem,1fr)] lg:items-stretch">
              <div className="flex flex-col justify-between rounded-2xl border border-[#E1E7E3] bg-white p-6 shadow-[var(--shadow-card)] sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold",
                        statusPillClass(featuredMatch.normalized_status),
                      )}
                    >
                      {featuredIsLive ? (
                        <LiveBatSwingIndicator size={22} label="Live match in progress" />
                      ) : null}
                      {featuredMatch.normalized_status ?? "Featured"}
                    </span>
                    <span className="rounded-full border border-[#E1E7E3] bg-[#F4F7F5] px-2.5 py-0.5 text-[11px] font-bold text-[#173D32]">
                      {featuredMatch.format_label ?? featuredMatch.match_type}
                    </span>
                  </div>
                  <span className="truncate text-xs font-semibold text-[#68756F]">
                    {featuredMatch.competition ?? featuredMatch.series ?? "Verified Match"}
                  </span>
                </div>

                {featuredMasked ? (
                  <div className="my-10 flex flex-col items-center justify-center text-center">
                    <Shield className="size-8 text-[#A57E12]" />
                    <p className="mt-2 text-base font-bold text-[#18231F]">
                      Score hidden by Spoiler Shield
                    </p>
                    <Button
                      size="sm"
                      className="mt-4 bg-[#087F5B] text-white hover:bg-[#173D32]"
                      onClick={() => revealMatch(featuredMatch.id)}
                    >
                      <Eye className="size-3.5" /> Reveal Score
                    </Button>
                  </div>
                ) : (
                  <div className="my-7 grid gap-6 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                    <div className="flex flex-col items-center text-center">
                      <TeamCrest
                        code={featuredHomeShort}
                        label={featuredHomeShort}
                        logoUrl={featuredMatch.home_logo}
                        teamName={featuredHomeName}
                        size={58}
                      />
                      <h1 className="mt-3 text-base font-bold text-[#18231F]">
                        {featuredHomeName}
                      </h1>
                      <div className="mt-1 font-display text-3xl font-extrabold tabular-nums text-[#18231F] sm:text-4xl">
                        {featuredScoresBySide.home?.score ?? "—"}
                      </div>
                      <span className="mt-1 text-xs font-medium text-[#68756F]">
                        {featuredScoresBySide.home?.overs ||
                          (featuredMatch.normalized_status === "Upcoming"
                            ? "Scheduled"
                            : "Yet to bat")}
                      </span>
                    </div>

                    <div className="flex flex-col items-center text-center">
                      <span className="text-xs font-medium text-[#68756F]">
                        {featuredIsLive
                          ? "Match Live"
                          : featuredIsCompleted
                            ? "Final Result"
                            : (featuredMatch.normalized_status ?? "Match")}
                      </span>
                      <div
                        className={cn(
                          "mt-2 flex h-14 min-w-16 items-center justify-center rounded-xl border-2 px-3 font-display text-xl font-extrabold",
                          featuredIsLive
                            ? "border-[#087F5B]/40 bg-[#E8F3EE] text-[#087F5B]"
                            : featuredIsCompleted
                              ? "border-[#D4A72C]/50 bg-[#D4A72C]/12 text-[#7A5B0B]"
                              : "border-[#E1E7E3] bg-[#F4F7F5] text-[#173D32]",
                        )}
                      >
                        {featuredIsLive ? (
                          <LiveBatSwingIndicator size={40} label="Match live" />
                        ) : featuredIsCompleted ? (
                          "FT"
                        ) : featuredMatch.normalized_status === "Upcoming" ? (
                          "VS"
                        ) : (
                          (featuredMatch.normalized_status ?? "LIVE").toUpperCase().slice(0, 6)
                        )}
                      </div>
                      <span className="mt-1.5 max-w-[10rem] text-center text-[11px] font-semibold text-[#173D32]">
                        {featuredMatch.result_text ??
                          featuredMatch.status_text ??
                          featuredMatch.status}
                      </span>
                    </div>

                    <div className="flex flex-col items-center text-center">
                      <TeamCrest
                        code={featuredAwayShort}
                        label={featuredAwayShort}
                        logoUrl={featuredMatch.away_logo}
                        teamName={featuredAwayName}
                        size={58}
                      />
                      <h2 className="mt-3 text-base font-bold text-[#18231F]">
                        {featuredAwayName}
                      </h2>
                      <div className="mt-1 font-display text-3xl font-extrabold tabular-nums text-[#18231F] sm:text-4xl">
                        {featuredScoresBySide.away?.score ?? "—"}
                      </div>
                      <span className="mt-1 text-xs font-medium text-[#68756F]">
                        {featuredScoresBySide.away?.overs ||
                          (featuredMatch.normalized_status === "Upcoming"
                            ? "Scheduled"
                            : "Yet to bat")}
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E1E7E3] pt-4">
                  <div className="text-xs text-[#68756F]">
                    <span className="font-semibold text-[#18231F]">
                      {featuredMatch.venue || "Venue TBC"}
                      {featuredMatch.venue_city ? `, ${featuredMatch.venue_city}` : ""}
                    </span>
                    {featuredMatch.date ? (
                      <> · {formatLocalFixtureTime(featuredMatch.date)}</>
                    ) : null}
                    {liveFeed?.freshness_label ? (
                      <span className="ml-2 text-[#087F5B]">· {liveFeed.freshness_label}</span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button asChild className="bg-[#087F5B] text-white hover:bg-[#173D32]">
                      <Link
                        to="/match-centre/$matchId"
                        params={{ matchId: featuredMatch.id }}
                        search={{ tab: "live" }}
                      >
                        <Play className="size-3.5 fill-current" /> Open Match Centre
                      </Link>
                    </Button>
                    <Button
                      asChild
                      variant="outline"
                      className="border-[#E1E7E3] bg-white text-[#18231F]"
                    >
                      <Link to="/live-matches">All Matches</Link>
                    </Button>
                  </div>
                </div>
              </div>

              <RealMatchWinProbabilityCard
                input={buildRealProbInput(featuredMatch)}
                subtitle={`${featuredHomeShort} ${featuredScoresBySide.home?.score ?? "—"} · ${featuredAwayShort} ${featuredScoresBySide.away?.score ?? "—"}`}
                providerLabel={
                  liveFeed?.provider === "sportmonks"
                    ? "Sportmonks"
                    : (liveFeed?.attribution ?? "SportScore")
                }
              />
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(19rem,1fr)] lg:items-stretch">
              <div className="flex flex-col justify-between rounded-2xl border border-dashed border-[#E1E7E3] bg-white p-6 shadow-[var(--shadow-card)] sm:p-8">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F7F5] px-3 py-1 text-xs font-bold text-[#173D32]">
                    <Radio className="size-3.5 text-[#087F5B]" /> Real-World Match Discovery
                  </span>
                  <h1 className="mt-4 font-display text-3xl font-extrabold text-[#18231F]">
                    {liveFeedLoading
                      ? "Checking active real-world cricket matches…"
                      : "No verified real-world matches available right now"}
                  </h1>
                  <p className="mt-2 max-w-xl text-sm text-[#68756F]">
                    {liveFeedLoading
                      ? "Querying configured cricket providers (Sportmonks, SportScore, CricketData) with shared caching."
                      : "We never substitute simulated matches or fabricated scores as real-world cricket. Browse the verified upcoming schedule or open the always-live Demo Simulator in Experiences."}
                  </p>
                </div>
                <div className="mt-6 flex flex-wrap items-center gap-2.5">
                  <Button asChild className="bg-[#087F5B] text-white hover:bg-[#173D32]">
                    <Link to="/live-matches">Browse Schedule</Link>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    className="border-[#E1E7E3] bg-white text-[#18231F]"
                  >
                    <Link to="/match-centre" search={{ mode: "demo", tab: "live" }}>
                      Open Judge Simulator (demo)
                    </Link>
                  </Button>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-[#E1E7E3] bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
                <div>
                  <div className="text-sm font-bold text-[#18231F]">Win probability</div>
                  <p className="mt-0.5 text-xs text-[#68756F]">Analytical estimator ready</p>
                </div>
                <div className="my-5 rounded-xl border border-dashed border-[#E1E7E3] bg-[#F4F7F5] p-4 text-center">
                  <div className="text-sm font-bold text-[#18231F]">Insufficient data</div>
                  <p className="mt-1 text-xs text-[#68756F]">
                    Waiting for verified real-world match telemetry.
                  </p>
                </div>
                <p className="text-[11px] text-[#68756F]">
                  Deterministic analytical estimator — never invents percentages or substitutes demo
                  data.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="shell space-y-12 pt-10">
        {/* 1. REAL-WORLD LIVE CRICKET MATCHES */}
        <section>
          <SectionBar
            title="Real-World Live Cricket"
            subtitle={
              liveFeed?.freshness_label
                ? `${liveFeed.freshness_label} · ${liveFeed.attribution ?? "Powered by SportScore"} (REAL_LIVE, strictly separate from Demo Live).`
                : "Powered by Sportmonks / SportScore · Kept strictly separate from Simulated Live demo."
            }
            actionLabel="All Live Scores"
            to="/live-matches"
          />
          {realOngoingMatches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E1E7E3] bg-white p-6 text-center text-sm text-[#68756F]">
              {liveFeedLoading
                ? "Loading live cricket matches…"
                : liveFeed?.status === "rate_limited"
                  ? "External cricket data quota is temporarily reached. Please check back soon."
                  : liveFeedError || liveFeed?.available === false
                    ? `Unable to load live cricket matches right now (${liveFeedError ?? liveFeed?.reason ?? "API temporarily unavailable"}). Real scores are never fabricated.`
                    : "No real-world live matches are currently in progress. Real international scores are never fabricated."}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {realOngoingMatches.slice(0, 6).map((m) => (
                <Link
                  key={m.id}
                  to="/match-centre/$matchId"
                  params={{ matchId: m.id }}
                  className="flex flex-col justify-between rounded-xl border border-[#E1E7E3] bg-white p-4 text-left shadow-[var(--shadow-card)] transition-colors hover:border-[#087F5B]/50"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                      <span className="rounded bg-[#087F5B]/10 px-2 py-0.5 text-[#087F5B]">
                        {m.format_label ?? m.match_type}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold",
                          statusPillClass(m.normalized_status),
                        )}
                      >
                        {m.normalized_status === "Live" ? (
                          <LiveBatSwingIndicator size={16} label="Live" />
                        ) : (
                          <Radio className="size-2.5" />
                        )}
                        {m.normalized_status ?? "Live"}
                      </span>
                    </div>
                    <p className="mt-2 truncate text-[11px] font-medium text-[#68756F]">
                      {m.series ?? m.venue}
                    </p>
                    <h3 className="mt-0.5 text-sm font-bold text-[#18231F]">
                      {m.short_title ?? m.name}
                    </h3>
                    {Array.isArray(m.scores) && m.scores.length > 0 ? (
                      <div className="mt-2.5 space-y-1 text-xs font-semibold tabular-nums text-[#18231F]">
                        {m.scores.slice(0, 2).map((sc, idx) => (
                          <div key={idx} className="flex items-center justify-between gap-2">
                            <span className="truncate text-[#68756F]">{sc.inningLabel}</span>
                            <span className="shrink-0 font-bold text-[#18231F]">
                              {sc.runs}/{sc.wickets} ({sc.overs} ov)
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <div className="mt-3 border-t border-[#E1E7E3] pt-2 text-[11px] font-semibold text-[#087F5B]">
                    {m.status}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* 2. RECENTLY COMPLETED MATCHES (Real Completed Fixtures Only) */}
        <section>
          <SectionBar
            title="Recently Completed Matches"
            subtitle="Verified completed fixtures with final outcomes (no invented ball-by-ball or player stats)."
            actionLabel="View Results"
            to="/live-matches"
          />
          {realCompletedMatches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E1E7E3] bg-white p-6 text-center text-sm text-[#68756F]">
              {liveFeedLoading
                ? "Loading recently completed matches…"
                : liveFeedError || liveFeed?.available === false
                  ? `Unable to load recently completed matches right now (${liveFeedError ?? liveFeed?.reason ?? "API temporarily unavailable"}).`
                  : "No recently completed external matches returned yet."}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {realCompletedMatches.slice(0, 4).map((m) => (
                <Link
                  key={m.id}
                  to="/match-centre/$matchId"
                  params={{ matchId: m.id }}
                  search={{ tab: "scorecard" }}
                  className="flex flex-col justify-between rounded-xl border border-[#E1E7E3] bg-white p-4 shadow-[var(--shadow-card)] transition-colors hover:border-[#087F5B]/50"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                      <span className="rounded border border-[#E1E7E3] bg-[#F4F7F5] px-2 py-0.5 text-[#173D32]">
                        {m.format_label ?? m.match_type}
                      </span>
                      <span className="rounded-full bg-[#087F5B]/12 px-2 py-0.5 text-[10px] font-bold text-[#087F5B]">
                        Completed
                      </span>
                    </div>
                    <p className="mt-2 truncate text-[11px] text-[#68756F]">
                      {m.series ?? m.venue}
                    </p>
                    <h3 className="mt-0.5 text-sm font-bold text-[#18231F]">
                      {m.short_title ?? m.name}
                    </h3>
                    {Array.isArray(m.scores) && m.scores.length > 0 ? (
                      <div className="mt-2 space-y-0.5 text-xs tabular-nums">
                        {m.scores.slice(0, 2).map((sc, idx) => (
                          <div key={idx} className="flex items-center justify-between gap-2">
                            <span className="truncate text-[#68756F]">{sc.inningLabel}</span>
                            <span className="shrink-0 font-bold text-[#18231F]">
                              {sc.runs}/{sc.wickets} ({sc.overs})
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <div className="mt-3 space-y-2 border-t border-[#E1E7E3] pt-2.5">
                    <div className="text-[11px] font-bold text-[#173D32]">{m.status}</div>
                    <span className="block text-[11px] font-bold text-[#087F5B]">
                      Open Match Centre →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* 3. HISTORICAL BALL-BY-BALL REPLAY & ALWAYS-LIVE DEMO ACCESS */}
        <section>
          <SectionBar
            title="Historical Replay & Match Tools"
            subtitle="Replay collections and the always-live Demo Simulator kept strictly separate from real-world live matches."
            actionLabel="Open Experiences"
            to="/experiences"
          />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <div className="flex flex-col justify-between rounded-2xl border border-[#173D32] bg-[#173D32] p-6 text-white shadow-[var(--shadow-card)] sm:p-8">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#F5D67B]">
                  <Tv className="size-3.5" /> Historical Replay Collection
                </span>
                <h3 className="mt-3 font-display text-2xl font-extrabold sm:text-3xl">
                  {replays[0]?.title ?? "ECN Continental Cup T20I 2024 Finals Day"}
                </h3>
                <p className="mt-2 max-w-xl text-sm text-white/80">
                  {replays[0]
                    ? `${replays[0].totalDeliveries} sequential deliveries available (${replays[0].isRealDataset ? "Verified dataset" : "Built-in sample replay"}). Independent from live and demo scoring.`
                    : "Streamed exclusively inside our Historical Replay tab with Watch on YouTube fallback."}
                </p>
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  to="/match-centre"
                  search={{ mode: "replay", tab: "live" }}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#087F5B] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#099268]"
                >
                  <Play className="size-3.5 fill-current" /> Open Historical Replay
                </Link>
                <a
                  href="https://www.youtube.com/watch?v=Ov7tofbFSi8"
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20"
                >
                  ECN Stream <ExternalLink className="size-3.5" />
                </a>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E1E7E3] bg-white p-6 shadow-[var(--shadow-card)]">
              <h3 className="text-base font-bold text-[#18231F]">Match Intelligence & Demo</h3>
              <div className="mt-3 divide-y divide-[#E1E7E3]">
                <Link
                  to="/match-centre"
                  search={{ mode: "demo", tab: "live" }}
                  className="flex items-center justify-between py-3 text-sm font-bold text-[#087F5B] hover:text-[#173D32]"
                >
                  <span>Always-Live Demo Simulator (id: demo)</span>
                  <ArrowRight className="size-4" />
                </Link>
                <Link
                  to="/match-centre"
                  search={{ mode: "demo", tab: "moments" }}
                  className="flex items-center justify-between py-3 text-sm font-medium text-[#18231F] hover:text-[#087F5B]"
                >
                  <span>Key Moments &amp; Match Journey</span>
                  <ArrowRight className="size-4 text-[#68756F]" />
                </Link>
                <Link
                  to="/match-centre"
                  search={{ mode: "demo", tab: "analytics" }}
                  className="flex items-center justify-between py-3 text-sm font-medium text-[#18231F] hover:text-[#087F5B]"
                >
                  <span>Ball Vision &amp; Win Probability Graphs</span>
                  <ArrowRight className="size-4 text-[#68756F]" />
                </Link>
                <Link
                  to="/ask-ai"
                  className="flex items-center justify-between py-3 text-sm font-medium text-[#18231F] hover:text-[#087F5B]"
                >
                  <span>Ask the Match</span>
                  <ArrowRight className="size-4 text-[#68756F]" />
                </Link>
                <Link
                  to="/fan-pulse"
                  className="flex items-center justify-between py-3 text-sm font-medium text-[#18231F] hover:text-[#087F5B]"
                >
                  <span>Full Fan Pulse &amp; Reactions</span>
                  <ArrowRight className="size-4 text-[#68756F]" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 4. UPCOMING SCHEDULE (Real User-Supplied Dec 26 2026 - Jan 6 2027) */}
        <section>
          <SectionBar
            title="Upcoming Cricket Schedule"
            subtitle="Verified schedule fixtures from Dec 26, 2026 – Jan 6, 2027 (no fabricated upcoming scores)."
            actionLabel="Full Schedule"
            to="/live-matches"
          />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {SUPPLIED_SCHEDULE.slice(0, 4).map((item) => (
              <Link
                key={item.id}
                to="/live-matches"
                className="flex flex-col justify-between rounded-xl border border-[#E1E7E3] bg-white p-4 shadow-[var(--shadow-card)] transition-colors hover:border-[#087F5B]/50"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span className="rounded bg-[#087F5B]/10 px-2 py-0.5 text-[#087F5B]">
                      {item.format}
                    </span>
                    <span className="text-[#68756F]">{item.relativeLabel}</span>
                  </div>
                  <p className="mt-2 truncate text-[11px] font-medium text-[#68756F]">
                    {item.series}
                  </p>
                  <h3 className="mt-1 text-sm font-bold text-[#18231F]">{item.matchTitle}</h3>
                </div>
                <div className="mt-3 space-y-1 border-t border-[#E1E7E3] pt-2.5 text-[11px] text-[#68756F]">
                  <div className="flex items-center gap-1">
                    <MapPin className="size-3 shrink-0 text-[#087F5B]" />
                    <span className="truncate">{item.venue}</span>
                  </div>
                  <div className="flex items-center gap-1 font-semibold text-[#173D32]">
                    <Calendar className="size-3 shrink-0 text-[#087F5B]" />
                    <span>
                      {item.istTime} IST · {item.gmtTime}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* 5. ISOLATED JUDGE SIMULATOR ACCESS (Zero Fictional Players on Homepage) */}
        <section>
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#173D32] bg-[#173D32] p-6 text-white shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:p-8">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#F5D67B]">
                Isolated Judge Sandbox · Match ID: demo
              </p>
              <h3 className="mt-1 font-display text-2xl font-extrabold">
                Always-Live Simulated Match Engine
              </h3>
              <p className="mt-1 max-w-2xl text-xs text-white/80">
                Public listings show verified real-world cricket exclusively. For automated grading,
                reconnect replay, and 3-second delivery cadence testing, open the dedicated
                simulator sandbox.
              </p>
            </div>
            <Button asChild className="shrink-0 bg-[#087F5B] text-white hover:bg-[#099268]">
              <Link to="/match-centre" search={{ mode: "demo", tab: "live" }}>
                Open Judge Simulator <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </section>

        {/* 6. PLAY ALONG & QUIZ ARENA */}
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="flex flex-col justify-between rounded-2xl border border-[#E1E7E3] bg-white p-6 shadow-[var(--shadow-card)]">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#087F5B]">
                <Target className="size-4" /> Over Predictions
              </p>
              <h3 className="mt-2 font-display text-2xl font-extrabold text-[#18231F]">
                Predict Runs Per Over
              </h3>
              <p className="mt-1.5 text-xs text-[#68756F]">
                Pick the run range before the first delivery begins. Exact match awards 10 virtual
                points; adjacent bucket awards 3 virtual points. Active when verified over timing is
                published.
              </p>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-3 text-center font-display text-2xl font-extrabold tabular-nums text-[#173D32]">
              <div className="rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] py-3">0–5</div>
              <div className="rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] py-3">6–10</div>
              <div className="rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] py-3">11+</div>
            </div>
            <Button asChild className="mt-5 w-full bg-[#087F5B] text-white hover:bg-[#173D32]">
              <Link to="/predictions">Make Your Pick</Link>
            </Button>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-[#E1E7E3] bg-white p-6 shadow-[var(--shadow-card)]">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#A57E12]">
                <HelpCircle className="size-4" /> Quiz Arena
              </p>
              <h3 className="mt-2 font-display text-2xl font-extrabold text-[#18231F]">
                {liveQuiz?.title ?? "Daily Cricket Trivia"}
              </h3>
              <p className="mt-1.5 text-xs text-[#68756F]">
                {liveQuiz
                  ? `${liveQuiz.questions.length} timed questions · Earn XP toward virtual cricket collectibles.`
                  : "Test your knowledge on timed cricket challenges."}
              </p>
            </div>
            <div className="mt-5 rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] p-4 text-sm font-medium text-[#18231F]">
              {liveQuiz?.questions[0]?.prompt ?? "Join the live quiz challenge."}
            </div>
            <Button
              asChild
              variant="outline"
              className="mt-5 w-full border-[#E1E7E3] text-[#18231F]"
            >
              <Link to="/quiz-arena">Enter Quiz Arena</Link>
            </Button>
          </div>
        </section>

        {/* 7. VIRTUAL GOODIES & LIVE LEADERBOARD */}
        <section className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
          <div className="rounded-2xl border border-[#E1E7E3] bg-white p-6 shadow-[var(--shadow-card)]">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#A57E12]">
                  <Award className="size-4" /> Virtual Goodies
                </p>
                <h2 className="mt-0.5 font-display text-2xl font-extrabold text-[#18231F]">
                  Collectibles &amp; Badges
                </h2>
              </div>
              <div className="text-right tabular-nums">
                <p className="font-display text-2xl font-extrabold text-[#A57E12]">
                  {rewardBalance.toLocaleString("en-US")}
                </p>
                <p className="text-[11px] text-[#68756F]">{unlockedCount} badges unlocked</p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              {rewards.slice(0, 3).map((r) => (
                <Link
                  key={r.id}
                  to="/rewards"
                  className="flex flex-col gap-2.5 rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] p-3 transition-colors hover:border-[#D4A72C]"
                >
                  <CollectibleArt
                    kind={inferCollectibleKind(r.name, r.category)}
                    className="h-24"
                  />
                  <div>
                    <p className="truncate text-xs font-bold text-[#18231F]">{r.name}</p>
                    <p className="mt-0.5 text-[11px] font-semibold tabular-nums text-[#7A5B0B]">
                      {r.pointsCost.toLocaleString("en-US")} pts · Virtual
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div className="flex flex-col rounded-2xl border border-[#E1E7E3] bg-white p-6 shadow-[var(--shadow-card)]">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#087F5B]">
                  <Trophy className="size-4" /> Standings
                </p>
                <h2 className="mt-0.5 font-display text-2xl font-extrabold text-[#18231F]">
                  Live Leaderboard
                </h2>
              </div>
              <Link to="/leaderboard" className="text-xs font-bold text-[#087F5B] hover:underline">
                Full Table
              </Link>
            </div>

            {topThree.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#E1E7E3] bg-[#F4F7F5] p-6 text-center text-xs text-[#68756F]">
                No prediction leaderboard entries yet. Submit your first over prediction to claim
                rank #1.
              </div>
            ) : (
              <div className="flex-1 divide-y divide-[#E1E7E3]">
                {topThree.map((entry, idx) => (
                  <div key={entry.userId} className="flex items-center justify-between py-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          "inline-flex size-8 items-center justify-center rounded-full text-xs font-extrabold",
                          idx === 0
                            ? "bg-[#D4A72C]/20 text-[#7A5B0B]"
                            : idx === 1
                              ? "border border-[#E1E7E3] bg-[#F4F7F5] text-[#173D32]"
                              : "bg-[#9A5B2F]/15 text-[#7A4420]",
                        )}
                      >
                        {entry.rank || idx + 1}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-[#18231F]">{entry.name}</p>
                        <p className="text-[11px] text-[#68756F]">
                          {entry.correctPredictions ?? 0}/{entry.totalPredictions ?? 0} accurate
                        </p>
                      </div>
                    </div>
                    <span className="font-display text-xl font-extrabold tabular-nums text-[#173D32]">
                      {entry.points.toLocaleString("en-US")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function Index() {
  return <HomeDashboardContent />;
}
