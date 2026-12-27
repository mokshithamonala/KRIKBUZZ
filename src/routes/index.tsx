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
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { MatchScoreboardAnimation } from "@/components/match/MatchScoreboardAnimation";
import { PlayerPortrait } from "@/components/match/PlayerPortrait";
import { WinProbabilityCard } from "@/components/match/WinProbabilityCard";
import { CollectibleArt, inferCollectibleKind } from "@/components/rewards/CollectibleArt";
import { AnimatedNumber } from "@/components/site/primitives";
import { TeamCrest } from "@/components/site/TeamCrest";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { SUPPLIED_SCHEDULE } from "@/data/cricket-schedule";
import { getMatchResultText } from "@/data/demo-match-sequence";
import { achievementBadges } from "@/data/platform-data";
import {
  hackathonApi,
  replayApi,
  type HackathonLeaderboardEntry,
  type HistoricalReplaySummary,
  type LiveCricketMatch,
  type LiveCricketResponse,
} from "@/lib/api/hackathon";
import { formatOvers, getRemainingInfo } from "@/lib/cricket-engine";
import { cn } from "@/lib/utils";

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
  if (status === "Live") return "bg-[#C83C49]/12 text-[#C83C49]";
  if (status === "Innings Break" || status === "Delayed") return "bg-[#D4A72C]/15 text-[#7A5B0B]";
  if (status === "Completed") return "bg-[#087F5B]/12 text-[#087F5B]";
  return "bg-[#F4F7F5] text-[#68756F]";
}

export function HomeDashboardContent() {
  const {
    matchState,
    innings1State,
    winProbHistory,
    preferences,
    manualRevealedIds,
    revealMatch,
    rewardBalance,
    rewards,
    quizzes,
  } = useKrikbuzz();

  const [liveFeed, setLiveFeed] = useState<LiveCricketResponse | null>(null);
  const [replays, setReplays] = useState<HistoricalReplaySummary[]>([]);
  const [leaderboard, setLeaderboard] = useState<HackathonLeaderboardEntry[]>([]);
  const [selectedMatch, setSelectedMatch] = useState<LiveCricketMatch | null>(null);

  useEffect(() => {
    let cancelled = false;
    hackathonApi
      .liveCricket()
      .then((res) => {
        if (!cancelled) setLiveFeed(res);
      })
      .catch(() => {
        if (!cancelled) setLiveFeed(null);
      });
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
    };
  }, []);

  const realOngoingMatches = useMemo(
    () =>
      (liveFeed?.matches ?? []).filter(
        (m) =>
          m.normalized_status === "Live" ||
          m.normalized_status === "Innings Break" ||
          m.normalized_status === "Delayed",
      ),
    [liveFeed],
  );

  const realCompletedMatches = useMemo(
    () => (liveFeed?.matches ?? []).filter((m) => m.normalized_status === "Completed"),
    [liveFeed],
  );

  const heroMasked =
    preferences.spoiler.enabled &&
    preferences.spoiler.hideLiveScores &&
    !manualRevealedIds.has("demo");

  const finalResult = getMatchResultText(
    innings1State,
    matchState.innings === 2 ? matchState : null,
  );
  const isDemoCompleted = matchState.status === "COMPLETED" || Boolean(finalResult);

  const rem = isDemoCompleted
    ? null
    : getRemainingInfo(
        matchState.target,
        matchState.totalRuns,
        matchState.legalBalls,
        matchState.maxOvers,
      );

  const isFresh =
    matchState.innings === 1 &&
    matchState.legalBalls === 0 &&
    matchState.totalRuns === 0 &&
    matchState.events.length === 0;

  const hbhScore =
    matchState.battingTeam === "HBH"
      ? `${matchState.totalRuns}/${matchState.wickets}`
      : innings1State
        ? `${innings1State.totalRuns}/${innings1State.wickets}`
        : "0/0";
  const hbhOvers =
    matchState.battingTeam === "HBH"
      ? `${formatOvers(matchState.legalBalls)} overs`
      : innings1State
        ? `${formatOvers(innings1State.legalBalls)} overs`
        : "0.0 overs";
  const cpcScore =
    matchState.battingTeam === "CPC" ? `${matchState.totalRuns}/${matchState.wickets}` : "—";
  const cpcOvers =
    matchState.battingTeam === "CPC" ? `${formatOvers(matchState.legalBalls)} overs` : "Yet to bat";

  const latestEvent = matchState.events[0];
  const latestBall = latestEvent?.outcome ?? null;

  const sortedBatters = Object.values(matchState.batters).sort((a, b) => b.runs - a.runs);
  const sortedBowlers = Object.values(matchState.bowlers).sort((a, b) => b.wickets - a.wickets);
  const topBatter = sortedBatters[0];
  const topBowler = sortedBowlers[0];
  const liveQuiz = quizzes.find((q) => q.status === "live") ?? quizzes[0];
  const topThree = leaderboard.slice(0, 3);
  const unlockedCount = achievementBadges.filter((b) => b.unlocked).length;

  return (
    <div className="pb-16">
      {/* HERO: Always-Live Simulated Demo Match Centre Card + Result/Win Probability */}
      <section className="border-b border-[#E1E7E3] bg-[#F4F7F5] py-8 sm:py-10">
        <div className="shell space-y-5">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(19rem,1fr)] lg:items-stretch">
            <div className="flex flex-col justify-between rounded-2xl border border-[#E1E7E3] bg-white p-6 shadow-[var(--shadow-card)] sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#087F5B]/12 px-3 py-1 text-xs font-bold text-[#087F5B]">
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        isDemoCompleted ? "bg-[#A57E12]" : "bg-[#C83C49] animate-pulse",
                      )}
                      aria-hidden="true"
                    />
                    {isDemoCompleted ? "Completed · Auto-Restarting" : "Simulated Live"}
                  </span>
                  <MatchScoreboardAnimation
                    latestEvent={heroMasked ? undefined : latestEvent}
                    matchStatus={matchState.status}
                  />
                </div>
                <span className="text-xs font-semibold text-[#68756F]">
                  Demo Premier League · Match 24 · T20
                </span>
              </div>

              {heroMasked ? (
                <div className="my-10 flex flex-col items-center justify-center text-center">
                  <Shield className="size-8 text-[#A57E12]" />
                  <p className="mt-2 text-base font-bold text-[#18231F]">
                    Score hidden by Spoiler Shield
                  </p>
                  <Button
                    size="sm"
                    className="mt-4 bg-[#087F5B] text-white hover:bg-[#173D32]"
                    onClick={() => revealMatch("demo")}
                  >
                    <Eye className="size-3.5" /> Reveal Score
                  </Button>
                </div>
              ) : (
                <div className="my-7 grid gap-6 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                  <div className="flex flex-col items-center text-center">
                    <TeamCrest code="HBH" size={58} />
                    <h1 className="mt-3 text-base font-bold text-[#18231F]">Harbour Hurricanes</h1>
                    <div className="mt-1 font-display text-4xl font-extrabold tabular-nums text-[#18231F] sm:text-5xl">
                      {matchState.battingTeam === "HBH" ? (
                        <>
                          <AnimatedNumber value={matchState.totalRuns} />/{matchState.wickets}
                        </>
                      ) : (
                        hbhScore
                      )}
                    </div>
                    <span className="mt-1 text-xs font-medium text-[#68756F]">{hbhOvers}</span>
                  </div>

                  <div className="flex flex-col items-center text-center">
                    <span className="text-xs font-medium text-[#68756F]">Latest ball</span>
                    <div
                      className={cn(
                        "mt-1.5 flex h-12 min-w-14 items-center justify-center rounded-xl border-2 px-3 font-display text-2xl font-extrabold transition-colors",
                        latestBall === "W"
                          ? "border-[#C83C49] bg-[#C83C49] text-white"
                          : latestBall === "6"
                            ? "border-[#173D32] bg-[#173D32] text-[#F5D67B]"
                            : latestBall === "4"
                              ? "border-[#087F5B] bg-[#087F5B] text-white"
                              : "border-[#E1E7E3] bg-[#F4F7F5] text-[#087F5B]",
                      )}
                    >
                      {latestBall === null ? "—" : latestBall === "dot" ? "0" : latestBall}
                    </div>
                    <span className="mt-1.5 text-xs font-medium text-[#68756F]">
                      {isDemoCompleted
                        ? "Final"
                        : isFresh
                          ? "Match starting"
                          : `Inn ${matchState.innings}`}
                    </span>
                  </div>

                  <div className="flex flex-col items-center text-center">
                    <TeamCrest code="CPC" size={58} />
                    <h2 className="mt-3 text-base font-bold text-[#18231F]">Capital Chargers</h2>
                    <div className="mt-1 font-display text-4xl font-extrabold tabular-nums text-[#18231F] sm:text-5xl">
                      {matchState.battingTeam === "CPC" ? (
                        <>
                          <AnimatedNumber value={matchState.totalRuns} />/{matchState.wickets}
                        </>
                      ) : (
                        cpcScore
                      )}
                    </div>
                    <span className="mt-1 text-xs font-medium text-[#68756F]">{cpcOvers}</span>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E1E7E3] pt-4">
                <div className="text-xs text-[#68756F]">
                  <span className="font-semibold text-[#18231F]">Skyline Oval (Simulated)</span> ·{" "}
                  {finalResult ? (
                    <span className="font-bold text-[#7A5B0B]">{finalResult}</span>
                  ) : rem ? (
                    <span>
                      Target {matchState.target} · Need {rem.runsNeeded} off {rem.ballsRemaining}{" "}
                      balls
                    </span>
                  ) : (
                    <span>HBH won the toss and elected to bat first</span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button asChild className="bg-[#087F5B] text-white hover:bg-[#173D32]">
                    <Link to="/match-centre" search={{ mode: "demo", tab: "live" }}>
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

            <WinProbabilityCard
              state={matchState}
              history={winProbHistory}
              finalResult={finalResult}
              compact
            />
          </div>
        </div>
      </section>

      <div className="shell space-y-12 pt-10">
        {/* 1. REAL-WORLD LIVE CRICKET MATCHES */}
        <section>
          <SectionBar
            title="Real-World Live Cricket"
            subtitle={
              liveFeed?.freshness_label
                ? `${liveFeed.freshness_label} · External match snapshots (not mixed with Simulated Live demo).`
                : "External live match snapshots kept strictly separate from Simulated Live demo."
            }
            actionLabel="All Live Scores"
            to="/live-matches"
          />
          {realOngoingMatches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E1E7E3] bg-white p-6 text-center text-sm text-[#68756F]">
              {liveFeed?.status === "rate_limited"
                ? "External cricket data quota is temporarily reached. Please check back soon."
                : "No real-world live matches are currently in progress. Real international scores are never fabricated."}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {realOngoingMatches.slice(0, 6).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMatch(m)}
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
                        <Radio className="size-2.5" />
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
                </button>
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
              No recently completed external matches returned yet.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {realCompletedMatches.slice(0, 4).map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col justify-between rounded-xl border border-[#E1E7E3] bg-white p-4 shadow-[var(--shadow-card)]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                      <span className="rounded bg-[#F4F7F5] px-2 py-0.5 text-[#173D32] border border-[#E1E7E3]">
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
                    <button
                      type="button"
                      onClick={() => setSelectedMatch(m)}
                      className="text-[11px] font-bold text-[#087F5B] hover:underline"
                    >
                      Match Overview &amp; Scores →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 3. HISTORICAL BALL-BY-BALL REPLAY & AUTHORIZED STREAM */}
        <section>
          <SectionBar
            title="Historical Replay & Match Tools"
            subtitle="Replay collections kept strictly separate from live and simulated matches."
            actionLabel="Open MultiCam"
            to="/multicam"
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
              <h3 className="text-base font-bold text-[#18231F]">Match Intelligence Tools</h3>
              <div className="mt-3 divide-y divide-[#E1E7E3]">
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

        {/* 5. PLAYER SPOTLIGHT (Simulated Live Demo) */}
        <section>
          <SectionBar
            title="Simulated Demo Player Spotlight"
            subtitle="Current leaders in Demo Premier League · Match 24"
            actionLabel="Full Scorecard"
            to="/match-centre"
          />
          <div className="rounded-2xl border border-[#173D32] bg-[#173D32] p-6 text-white shadow-[var(--shadow-card)] sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <PlayerPortrait
                  name={topBatter?.name ?? matchState.striker}
                  team={matchState.battingTeam === "CPC" ? "CPC" : "HBH"}
                  size={68}
                />
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[#F5D67B]">
                    Leading Batter · {matchState.battingTeam}
                  </p>
                  <h3 className="font-display text-3xl font-extrabold">
                    {topBatter?.name ?? matchState.striker}
                  </h3>
                  <p className="mt-0.5 text-xs text-white/75">
                    {topBatter
                      ? `${topBatter.runs} (${topBatter.balls}) · ${topBatter.fours}×4 · ${topBatter.sixes}×6 · SR ${topBatter.balls > 0 ? ((topBatter.runs / topBatter.balls) * 100).toFixed(1) : "0.0"}`
                      : "Waiting for first ball"}
                  </p>
                </div>
              </div>

              {topBowler && (
                <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/10 px-4 py-3">
                  <PlayerPortrait
                    name={topBowler.name}
                    team={matchState.bowlingTeam === "HBH" ? "HBH" : "CPC"}
                    size={46}
                  />
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-white/70">
                      Leading Bowler
                    </div>
                    <div className="text-sm font-bold text-white">{topBowler.name}</div>
                    <div className="text-xs font-semibold tabular-nums text-[#F5D67B]">
                      {topBowler.wickets}-{topBowler.runs} ({formatOvers(topBowler.legalBalls)} ov)
                    </div>
                  </div>
                </div>
              )}
            </div>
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
                {isDemoCompleted
                  ? "Next Demo Cycle Starting Soon"
                  : `Over ${Math.floor(matchState.legalBalls / 6) + 2} Window Open`}
              </h3>
              <p className="mt-1.5 text-xs text-[#68756F]">
                Pick the run range before the over begins. Exact match awards 10 points; adjacent
                bucket awards 3 points.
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

      {/* Real Match Overview Modal (only verified snapshot data — zero fabricated ball-by-ball) */}
      {selectedMatch ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Match Overview"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#E1E7E3] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-[#087F5B]/10 px-2 py-0.5 text-[11px] font-bold text-[#087F5B]">
                    {selectedMatch.format_label ?? selectedMatch.match_type}
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-bold",
                      statusPillClass(selectedMatch.normalized_status),
                    )}
                  >
                    {selectedMatch.normalized_status}
                  </span>
                </div>
                <h3 className="mt-2 text-lg font-extrabold text-[#18231F]">
                  {selectedMatch.short_title ?? selectedMatch.name}
                </h3>
                <p className="text-xs text-[#68756F]">{selectedMatch.series}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMatch(null)}
                aria-label="Close match overview"
                className="inline-flex size-8 items-center justify-center rounded-lg border border-[#E1E7E3] text-[#68756F] hover:text-[#18231F]"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2 rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] p-4">
              {Array.isArray(selectedMatch.scores) && selectedMatch.scores.length > 0 ? (
                selectedMatch.scores.map((sc, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-sm font-semibold tabular-nums"
                  >
                    <span className="text-[#18231F]">{sc.inningLabel}</span>
                    <span className="font-extrabold text-[#173D32]">
                      {sc.runs}/{sc.wickets} ({sc.overs} ov)
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-[#68756F]">No innings scores posted yet.</p>
              )}
              <div className="border-t border-[#E1E7E3] pt-2 text-xs font-bold text-[#087F5B]">
                {selectedMatch.status}
              </div>
            </div>

            <div className="mt-4 space-y-1 text-xs text-[#68756F]">
              <div>
                <strong className="text-[#18231F]">Venue:</strong> {selectedMatch.venue}
              </div>
              {selectedMatch.date ? (
                <div>
                  <strong className="text-[#18231F]">Date:</strong>{" "}
                  {selectedMatch.date.slice(0, 10)}
                </div>
              ) : null}
              <p className="pt-2 text-[11px] italic">
                Ball-by-ball delivery replay is not included on the current external snapshot feed.
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Index() {
  return <HomeDashboardContent />;
}
