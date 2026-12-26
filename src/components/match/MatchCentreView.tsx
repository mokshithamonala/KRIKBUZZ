import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ExternalLink,
  History,
  Info,
  MapPin,
  Radio,
  Server,
  Shield,
  Sparkles,
  Tv,
  Wifi,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { BroadcastVideoPlayer } from "@/components/video/BroadcastVideoPlayer";
import { TeamCrest } from "@/components/site/TeamCrest";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import {
  adaptCommentaryText,
  commentaryLanguageLabels,
  commentaryStyleLabels,
} from "@/data/platform-data";
import { hackathonApi, isBackendConfigured, type LiveCricketResponse } from "@/lib/api";
import { formatOvers, getRemainingInfo } from "@/lib/cricket-engine";
import { teams } from "@/lib/demo-data";
import { cn } from "@/lib/utils";
import type { CommentaryLanguage, CommentaryStyle, DeliveryEvent, DeliveryOutcome } from "@/types/cricket";
import { AnimatedPitchStage } from "./AnimatedPitchStage";
import { AskMatchAI } from "./AskMatchAI";
import { BallVisionAnalytics } from "./BallVisionAnalytics";
import { BroadcastScoreboard } from "./BroadcastScoreboard";
import { MatchJourneyTimeline } from "./MatchJourneyTimeline";
import { PlayAlongPanel } from "./PlayAlongPanel";
import { ProScorecard } from "./ProScorecard";

export type MatchExperienceMode = "demo" | "replay" | "live";

export const MATCH_CENTRE_TABS = [
  { id: "scorecard", label: "Scorecard" },
  { id: "commentary", label: "Commentary" },
  { id: "journey", label: "Match Journey" },
  { id: "ball-vision", label: "Ball Vision" },
  { id: "statistics", label: "Statistics" },
  { id: "ai", label: "Ask AI" },
] as const;

const MODE_META: {
  id: MatchExperienceMode;
  label: string;
  desc: string;
  icon: typeof Activity;
}[] = [
  { id: "demo", label: "DEMO LIVE", desc: "Interactive simulated match engine", icon: Radio },
  { id: "replay", label: "HISTORICAL REPLAY", desc: "Authorized YouTube stream (ECN T20I 2024)", icon: Tv },
  { id: "live", label: "LIVE CRICKET", desc: "Provider-backed external live feeds", icon: Server },
];

const outcomeTone: Record<DeliveryOutcome, string> = {
  dot: "bg-surface-elevated text-muted-foreground border border-border",
  "1": "bg-surface-elevated text-foreground border border-border",
  "2": "bg-surface-elevated text-foreground border border-border",
  "3": "bg-surface-elevated text-foreground border border-border",
  "4": "bg-primary text-primary-foreground",
  "6": "bg-pitch text-pitch-foreground",
  W: "bg-live text-white",
  WD: "bg-gold/20 text-gold border border-gold/40",
  NB: "bg-purple/20 text-purple border border-purple/40",
  B: "bg-surface-elevated text-primary-glow border border-border",
  LB: "bg-surface-elevated text-primary-glow border border-border",
};

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function MatchCentreView({
  matchId = "m1",
  mode: controlledMode,
  onModeChange,
  activeTab,
  onTabChange,
}: {
  matchId?: string;
  mode?: MatchExperienceMode;
  onModeChange?: (mode: MatchExperienceMode) => void;
  activeTab: string;
  onTabChange: (tab: string) => void;
}) {
  const {
    matchState,
    matches,
    preferences,
    updatePreferences,
    manualRevealedIds,
    revealMatch,
    simulateAwayAndMissBalls,
    connectionStatus,
    lastUpdatedAt,
    setCatchUpOpen,
    missedDeliveries,
  } = useKrikbuzz();

  const [localMode, setLocalMode] = useState<MatchExperienceMode>(controlledMode ?? "demo");
  const mode = controlledMode ?? localMode;
  const [liveFeed, setLiveFeed] = useState<LiveCricketResponse | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);

  useEffect(() => {
    if (mode !== "live" || !isBackendConfigured()) return;
    let cancelled = false;
    setLiveLoading(true);
    hackathonApi
      .liveCricket()
      .then((res) => {
        if (!cancelled) setLiveFeed(res);
      })
      .catch(() => {
        if (!cancelled) {
          setLiveFeed({
            available: false,
            status: "unreachable",
            reason: "Unable to reach backend live cricket endpoint.",
            matches: [],
            fetched_at: null,
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLiveLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode]);

  function selectMode(next: MatchExperienceMode) {
    if (onModeChange) onModeChange(next);
    else setLocalMode(next);
  }

  const matchMeta = matches.find((m) => m.id === matchId) ?? matches[0]!;
  const bat = teams[matchState.battingTeam];
  const bowl = teams[matchState.bowlingTeam];
  const striker = matchState.batters[matchState.striker];
  const nonStriker = matchState.batters[matchState.nonStriker];
  const bowler = matchState.bowlers[matchState.currentBowler];
  const rem = getRemainingInfo(
    matchState.target,
    matchState.totalRuns,
    matchState.legalBalls,
    matchState.maxOvers,
  );

  const isMasked =
    preferences.spoiler.enabled &&
    preferences.spoiler.hideLiveScores &&
    !manualRevealedIds.has(matchId);

  const normalizedTab = MATCH_CENTRE_TABS.some((t) => t.id === activeTab)
    ? activeTab
    : "scorecard";

  const delaySteps = Math.min(
    matchState.events.length - 1,
    Math.floor(preferences.timelineDelaySeconds / 30),
  );
  const visibleEvents = matchState.events.slice(Math.max(0, delaySteps));

  // Group commentary events by over number for clear over separators
  const commentaryGroups = useMemo(() => {
    const groups: { over: number; events: DeliveryEvent[] }[] = [];
    for (const ev of visibleEvents) {
      const ov = Number(ev.overLabel.split(".")[0] ?? 0);
      const existing = groups[groups.length - 1];
      if (existing && existing.over === ov) {
        existing.events.push(ev);
      } else {
        groups.push({ over: ov, events: [ev] });
      }
    }
    return groups;
  }, [visibleEvents]);

  const backendReady = isBackendConfigured();
  const isEmergency = preferences.connectivityMode === "EMERGENCY";

  if (isEmergency) {
    return (
      <div className="shell py-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/40 bg-gold/10 px-5 py-3 text-sm text-gold">
          <span>Low-Internet Text Scoreboard Mode Active</span>
          <Button
            size="sm"
            variant="glass"
            onClick={() => updatePreferences({ connectivityMode: "NORMAL" })}
          >
            Restore Full Mode
          </Button>
        </div>
        <BroadcastScoreboard
          matchMeta={matchMeta}
          matchState={matchState}
          isMasked={isMasked}
          onReveal={() => revealMatch(matchId)}
          connectionLabel={`${connectionStatus} · ${lastUpdatedAt}`}
        />
      </div>
    );
  }

  return (
    <div className="shell py-6 sm:py-8 space-y-6">
      {/* Experience Mode Switcher — Strictly separates Demo, Replay, and Live Cricket */}
      <div className="flex flex-col gap-4 border-b border-border/70 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="font-sans text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {mode === "replay"
              ? "ECN Continental Cup T20I 2024 — Finals Day"
              : mode === "live"
                ? "Live Cricket Feeds"
                : matchMeta.series}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            {mode === "demo" ? (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-4" />
                  {matchMeta.venue}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Wifi className="size-4 text-pitch" />
                  {connectionStatus}
                </span>
                <span aria-hidden="true">·</span>
                <span>Updated {lastUpdatedAt}</span>
              </>
            ) : mode === "replay" ? (
              <span>Authorized External YouTube Stream · Independent from Demo Match scoring</span>
            ) : (
              <span>External cricket data provider status</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Match experience mode"
            className="inline-flex flex-wrap rounded-xl border border-border bg-surface p-1"
          >
            {MODE_META.map((m) => {
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectMode(m.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold tracking-wide transition-colors sm:text-[0.8125rem]",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <m.icon className="size-3.5" />
                  {m.label}
                </button>
              );
            })}
          </div>

          {mode === "demo" ? (
            <Button
              variant="glass"
              size="sm"
              className="h-10"
              onClick={() =>
                missedDeliveries.length > 0 ? setCatchUpOpen(true) : simulateAwayAndMissBalls()
              }
            >
              <History className="size-4" />
              Catch-Up
            </Button>
          ) : null}
        </div>
      </div>

      {/* MODE: HISTORICAL REPLAY (Independent Authorized YouTube/HLS Stream) */}
      {mode === "replay" ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,2.3fr)_minmax(20rem,1fr)] lg:items-start">
          <div className="space-y-4">
            <BroadcastVideoPlayer
              matchId="ecn-2024-finals"
              title="ECN Continental Cup T20I 2024 Finals Day — Authorized YouTube Stream"
              matchStatus="HISTORICAL REPLAY"
            />
            <div className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/5 px-5 py-4 text-sm text-foreground/90">
              <Info className="mt-0.5 size-4 shrink-0 text-primary" />
              <div>
                <p className="font-semibold">Independent Video Stream</p>
                <p className="mt-0.5 text-muted-foreground">
                  This authorized YouTube stream shows historical ECN Continental Cup T20I 2024 Finals Day coverage. It is intentionally separated from the fictional Demo Premier League scoreboard so match data is never misrepresented as synchronized.
                </p>
              </div>
            </div>
          </div>

          <aside className="ott-panel space-y-5 rounded-2xl p-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Stream Details
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-tight">
                ECN Continental Cup 2024
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Finals Day replay delivered via YouTube embed with direct external watch fallback.
              </p>
            </div>
            <dl className="divide-y divide-border/60 text-sm">
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">Source</dt>
                <dd className="font-semibold">Authorized YouTube</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">Score Sync</dt>
                <dd className="font-semibold text-gold">Not linked</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">Mode</dt>
                <dd className="font-semibold">Historical Replay</dd>
              </div>
            </dl>
            <div className="space-y-2.5 pt-2">
              <Button asChild className="w-full">
                <a
                  href="https://www.youtube.com/watch?v=Ov7tofbFSi8"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  <ExternalLink className="size-4" />
                  Watch on YouTube
                </a>
              </Button>
              <Button variant="glass" className="w-full" onClick={() => selectMode("demo")}>
                Switch to Demo Live Match
              </Button>
            </div>
          </aside>
        </div>
      ) : null}

      {/* MODE: LIVE CRICKET (Real CricketData Provider State) */}
      {mode === "live" ? (
        liveLoading ? (
          <div className="ott-panel rounded-2xl p-8 text-sm text-muted-foreground">
            Checking backend live cricket feed...
          </div>
        ) : liveFeed?.available && liveFeed.matches.length > 0 ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-surface px-4 py-2.5 text-xs text-muted-foreground">
              <span className={liveFeed.stale ? "font-semibold text-gold" : "font-semibold text-pitch"}>
                {liveFeed.stale ? "Stale Cache · " : "Connected · "}
                CricketData ({liveFeed.matches.length} matches)
              </span>
              <div className="flex flex-wrap items-center gap-3 tabular-nums">
                {typeof liveFeed.budget_used === "number" && typeof liveFeed.budget_limit === "number" ? (
                  <span>
                    Quota: {liveFeed.budget_used}/{liveFeed.budget_limit} today
                  </span>
                ) : null}
                {typeof liveFeed.poll_interval_seconds === "number" ? (
                  <span>Poll: {Math.round(liveFeed.poll_interval_seconds / 60)}m cache</span>
                ) : null}
                {liveFeed.fetched_at ? <span>Updated {liveFeed.fetched_at}</span> : null}
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {liveFeed.matches.map((lm) => (
                <article key={lm.id} className="ott-panel space-y-2 rounded-2xl p-5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold uppercase text-primary-glow">{lm.match_type}</span>
                    <span className="text-muted-foreground">{lm.match_started ? "In Progress" : "Scheduled"}</span>
                  </div>
                  <h3 className="text-lg font-bold">{lm.name}</h3>
                  <p className="text-xs text-muted-foreground">{lm.venue}</p>
                  {lm.score.length > 0 ? (
                    <div className="space-y-1 pt-2 text-sm tabular-nums">
                      {lm.score.map((s, idx) => (
                        <div key={idx} className="flex justify-between">
                          <span className="text-muted-foreground">{s.inning ?? `Innings ${idx + 1}`}</span>
                          <span className="font-score text-lg font-bold">
                            {s.r ?? 0}/{s.w ?? 0} ({s.o ?? 0})
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  <p className="pt-1 text-xs font-medium text-gold">{lm.status}</p>
                </article>
              ))}
            </div>
          </div>
        ) : (
          <div className="ott-panel flex flex-col items-start justify-between gap-6 rounded-2xl p-8 lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-3">
              <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gold">
                <Server className="size-4" /> Live Cricket Data Integration
              </p>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {backendReady
                  ? liveFeed?.status === "unreachable"
                    ? "Backend Unreachable"
                    : "Connect a Live Cricket Provider Key"
                  : "Backend Live Feed Not Connected"}
              </h2>
              <p className="text-base leading-relaxed text-muted-foreground">
                KRIKBUZZ LIVE never fabricates real-world live matches or fake scores. To stream live international/league scorecards in this tab, run the FastAPI backend with{" "}
                <code className="rounded bg-surface-elevated px-1.5 py-0.5 text-sm text-foreground">
                  CRICKET_API_KEY
                </code>{" "}
                configured and{" "}
                <code className="rounded bg-surface-elevated px-1.5 py-0.5 text-sm text-foreground">
                  VITE_API_BASE_URL
                </code>{" "}
                pointing to your backend server.
              </p>
              {liveFeed?.reason ? (
                <p className="text-xs text-muted-foreground">Provider status: {liveFeed.reason}</p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-3">
              <Button size="lg" onClick={() => selectMode("demo")}>
                Open Demo Live
              </Button>
              <Button size="lg" variant="glass" onClick={() => selectMode("replay")}>
                Watch Historical Replay
              </Button>
            </div>
          </div>
        )
      ) : null}

      {/* MODE: DEMO LIVE (Cohesive Simulated Match Experience — No Mismatched Video!) */}
      {mode === "demo" ? (
        <>
          <BroadcastScoreboard
            matchMeta={matchMeta}
            matchState={matchState}
            isMasked={isMasked}
            onReveal={() => revealMatch(matchId)}
            connectionLabel={`Seq #${matchState.sequence}`}
          />

          <div className="grid gap-6 lg:grid-cols-[minmax(0,2.2fr)_minmax(21rem,1fr)] lg:items-start">
            {/* Interactive Broadcast Match Stage (Active Crease & Matchup Cards inspired by OTT reference) */}
            <div className="space-y-5">
              <section className="ott-panel overflow-hidden rounded-2xl">
                <div className="relative overflow-hidden bg-gradient-to-br from-surface-elevated via-surface to-background p-6 sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/60 pb-5">
                    <div className="flex items-center gap-3">
                      <TeamCrest code={bat.code} size="md" />
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-live">
                          Demo Live Match Engine
                        </p>
                        <p className="text-lg font-bold">
                          {bat.name} vs {bowl.name}
                        </p>
                      </div>
                    </div>
                    <Button variant="glass" size="sm" onClick={() => selectMode("replay")}>
                      <Tv className="size-4" />
                      Switch to Historical Replay
                    </Button>
                  </div>

                  {/* Event-Driven Animated Pitch Stage (No Unrelated Video Reused) */}
                  <div className="mt-5">
                    <AnimatedPitchStage
                      battingCode={bat.code}
                      bowlingCode={bowl.code}
                      strikerName={matchState.striker}
                      nonStrikerName={matchState.nonStriker}
                      bowlerName={matchState.currentBowler}
                      latestEvent={visibleEvents[0]}
                      isMasked={isMasked}
                    />
                  </div>

                  {/* Active Batter Cards */}
                  <div className="mt-6">
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Batters at the Crease
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {[
                        { player: striker, onStrike: true },
                        { player: nonStriker, onStrike: false },
                      ].map(({ player, onStrike }) =>
                        player ? (
                          <div
                            key={player.name}
                            className={cn(
                              "flex items-center justify-between gap-4 rounded-xl border p-4",
                              onStrike
                                ? "border-primary/50 bg-primary/10"
                                : "border-border/70 bg-background/50",
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-3.5">
                              <span
                                className={cn(
                                  "inline-flex size-12 shrink-0 items-center justify-center rounded-xl text-sm font-bold",
                                  onStrike
                                    ? "bg-primary text-primary-foreground"
                                    : "bg-surface-elevated text-foreground",
                                )}
                              >
                                {getInitials(player.name)}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-base font-bold text-foreground">
                                  {player.name}
                                  {onStrike ? <span className="ml-1 text-primary-glow">*</span> : null}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {onStrike ? "On Strike" : "Non-Striker"} · {player.fours}×4 · {player.sixes}×6
                                </p>
                              </div>
                            </div>
                            <div className="shrink-0 text-right tabular-nums">
                              <p className="font-score text-3xl font-bold leading-none text-foreground">
                                {isMasked ? "—" : player.runs}
                              </p>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {isMasked ? "" : `(${player.balls}b) SR ${player.balls > 0 ? Math.round((player.runs / player.balls) * 100) : 0}`}
                              </p>
                            </div>
                          </div>
                        ) : null,
                      )}
                    </div>
                  </div>

                  {/* Current Bowler Card */}
                  {bowler ? (
                    <div className="mt-5">
                      <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Current Bowler
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border/70 bg-background/50 p-4">
                        <div className="flex items-center gap-3.5">
                          <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-purple/20 text-sm font-bold text-purple">
                            {getInitials(bowler.name)}
                          </span>
                          <div>
                            <p className="text-base font-bold text-foreground">{bowler.name}</p>
                            <p className="text-xs text-muted-foreground">{bowl.name} · Bowling</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-4 gap-5 text-center tabular-nums">
                          <div>
                            <p className="text-[0.7rem] uppercase text-muted-foreground">Wkts</p>
                            <p className="font-score text-2xl font-bold">{isMasked ? "—" : bowler.wickets}</p>
                          </div>
                          <div>
                            <p className="text-[0.7rem] uppercase text-muted-foreground">Overs</p>
                            <p className="font-score text-2xl font-bold">{isMasked ? "—" : formatOvers(bowler.legalBalls)}</p>
                          </div>
                          <div>
                            <p className="text-[0.7rem] uppercase text-muted-foreground">Runs</p>
                            <p className="font-score text-2xl font-bold">{isMasked ? "—" : bowler.runs}</p>
                          </div>
                          <div>
                            <p className="text-[0.7rem] uppercase text-muted-foreground">Econ</p>
                            <p className="font-score text-2xl font-bold text-primary-glow">
                              {isMasked
                                ? "—"
                                : bowler.legalBalls > 0
                                  ? ((bowler.runs / bowler.legalBalls) * 6).toFixed(2)
                                  : "0.00"}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {/* Latest Delivery Callout */}
                  {!isMasked && visibleEvents[0] ? (
                    <div className="mt-5 flex items-center gap-3 rounded-xl border border-border/60 bg-surface-elevated/80 px-4 py-3 text-sm">
                      <span
                        className={cn(
                          "inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold tabular-nums",
                          outcomeTone[visibleEvents[0].outcome],
                        )}
                      >
                        {visibleEvents[0].outcome === "dot" ? "·" : visibleEvents[0].outcome}
                      </span>
                      <p className="min-w-0 flex-1 text-foreground/95">
                        <span className="mr-2 font-mono text-xs font-semibold text-gold">
                          {visibleEvents[0].overLabel}
                        </span>
                        {visibleEvents[0].commentary}
                      </p>
                      {rem ? (
                        <span className="hidden shrink-0 text-xs font-semibold text-pitch sm:inline tabular-nums">
                          {rem.runsNeeded} off {rem.ballsRemaining}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </section>

              {/* Contextual Tabs */}
              <div className="space-y-6">
                <div
                  role="tablist"
                  aria-label="Match Centre sections"
                  className="no-scrollbar flex items-center gap-1 overflow-x-auto border-b border-border/70 pb-px"
                >
                  {MATCH_CENTRE_TABS.map((t) => {
                    const active = normalizedTab === t.id;
                    return (
                      <button
                        key={t.id}
                        role="tab"
                        type="button"
                        aria-selected={active}
                        onClick={() => onTabChange(t.id)}
                        className={cn(
                          "relative shrink-0 whitespace-nowrap px-4 py-3 text-[0.9375rem] font-semibold transition-colors",
                          active
                            ? "text-foreground"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {t.label}
                        {active ? (
                          <motion.span
                            layoutId="mc-active-tab"
                            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                            className="absolute inset-x-0 bottom-0 h-0.5 bg-primary"
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={normalizedTab}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                  >
                    {isMasked && normalizedTab !== "ai" ? (
                      <div className="ott-panel flex flex-col items-center rounded-2xl p-12 text-center">
                        <Shield className="size-9 text-gold" />
                        <p className="mt-3 text-2xl font-bold text-gold">Spoiler Shield Active</p>
                        <Button size="default" className="mt-5" onClick={() => revealMatch(matchId)}>
                          Reveal Match Details
                        </Button>
                      </div>
                    ) : normalizedTab === "scorecard" ? (
                      <ProScorecard matchMeta={matchMeta} matchState={matchState} />
                    ) : normalizedTab === "commentary" ? (
                      <div className="space-y-5">
                        {/* Controls + Grounded AI Insight Strip */}
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <select
                              value={preferences.commentaryStyle}
                              onChange={(e) =>
                                updatePreferences({
                                  commentaryStyle: e.target.value as CommentaryStyle,
                                })
                              }
                              aria-label="Commentary style"
                              className="h-10 rounded-xl border border-border bg-surface px-3.5 text-sm font-medium"
                            >
                              {Object.entries(commentaryStyleLabels).map(([k, v]) => (
                                <option key={k} value={k}>
                                  {v}
                                </option>
                              ))}
                            </select>
                            <select
                              value={preferences.commentaryLanguage}
                              onChange={(e) =>
                                updatePreferences({
                                  commentaryLanguage: e.target.value as CommentaryLanguage,
                                })
                              }
                              aria-label="Commentary language"
                              className="h-10 rounded-xl border border-border bg-surface px-3.5 text-sm font-medium"
                            >
                              {Object.entries(commentaryLanguageLabels).map(([k, v]) => (
                                <option key={k} value={k}>
                                  {v}
                                </option>
                              ))}
                            </select>
                          </div>

                          <button
                            type="button"
                            onClick={() => onTabChange("ai")}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary-glow transition-colors hover:bg-primary/20"
                          >
                            <Sparkles className="size-4" />
                            Ask Match AI
                          </button>
                        </div>

                        {/* Event-Driven Commentary with Over Separators */}
                        <div className="space-y-4">
                          {commentaryGroups.map((group) => (
                            <div key={group.over} className="ott-panel overflow-hidden rounded-2xl">
                              <div className="flex items-center justify-between border-b border-border/70 bg-surface-elevated px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                <span>Over {group.over + 1}</span>
                                <span className="tabular-nums text-foreground">
                                  {group.events.length} deliver{group.events.length === 1 ? "y" : "ies"}
                                </span>
                              </div>
                              <div className="divide-y divide-border/55">
                                {group.events.map((e) => {
                                  const isKey = e.isWicket || e.runsOffBat >= 4;
                                  return (
                                    <div
                                      key={e.eventId}
                                      className={cn(
                                        "flex items-start gap-4 px-5 py-4",
                                        e.isWicket && "bg-live/8",
                                        !e.isWicket && e.runsOffBat === 6 && "bg-pitch/6",
                                        !e.isWicket && e.runsOffBat === 4 && "bg-primary/6",
                                      )}
                                    >
                                      <span className="w-11 shrink-0 pt-0.5 font-mono text-sm font-semibold tabular-nums text-muted-foreground">
                                        {e.overLabel}
                                      </span>
                                      <span
                                        className={cn(
                                          "inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold tabular-nums",
                                          outcomeTone[e.outcome],
                                        )}
                                      >
                                        {e.outcome === "dot" ? "·" : e.outcome}
                                      </span>
                                      <div className="min-w-0 flex-1">
                                        <p
                                          className={cn(
                                            "text-[0.9375rem] leading-relaxed",
                                            isKey ? "font-semibold text-foreground" : "text-foreground/90",
                                          )}
                                        >
                                          {adaptCommentaryText(
                                            e,
                                            preferences.commentaryStyle,
                                            preferences.commentaryLanguage,
                                          )}
                                        </p>
                                        <p className="mt-1 text-xs text-muted-foreground">
                                          {e.batter} · bowled by {e.bowler}
                                        </p>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : normalizedTab === "journey" ? (
                      <MatchJourneyTimeline matchState={matchState} />
                    ) : normalizedTab === "ball-vision" || normalizedTab === "statistics" ? (
                      <BallVisionAnalytics matchState={matchState} />
                    ) : (
                      <AskMatchAI />
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* Right Rail: Interactive Play Along */}
            <div className="lg:sticky lg:top-[5.25rem]">
              <PlayAlongPanel matchId={matchId} />
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
