import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ExternalLink,
  History,
  Info,
  Loader2,
  MapPin,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Server,
  Shield,
  Sparkles,
  Tv,
  Wifi,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { BroadcastVideoPlayer } from "@/components/video/BroadcastVideoPlayer";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { getMatchResultText } from "@/data/demo-match-sequence";
import {
  adaptCommentaryText,
  commentaryLanguageLabels,
  commentaryStyleLabels,
} from "@/data/platform-data";
import { hackathonApi, type LiveCricketResponse } from "@/lib/api";
import { formatOvers } from "@/lib/cricket-engine";
import { teams } from "@/lib/demo-data";
import { cn } from "@/lib/utils";
import type {
  CommentaryLanguage,
  CommentaryStyle,
  DeliveryEvent,
  DeliveryOutcome,
} from "@/types/cricket";
import { AnimatedPitchStage } from "./AnimatedPitchStage";
import { AskMatchAI } from "./AskMatchAI";
import { BallVisionAnalytics } from "./BallVisionAnalytics";
import { BroadcastScoreboard, type ScoreboardOverGroup } from "./BroadcastScoreboard";
import { KeyMomentsTab, MatchUpdatesTab } from "./KeyMomentsAndUpdates";
import { MatchOverviewTab } from "./MatchOverviewTab";
import { OverTrackerTab } from "./OverTrackerTab";
import { PlayAlongPanel } from "./PlayAlongPanel";
import { PlayingXITab } from "./PlayingXITab";
import { ProScorecard } from "./ProScorecard";
import { VoiceCommentaryBar } from "./VoiceCommentaryBar";
import { WinProbabilityCard } from "./WinProbabilityCard";

export type MatchExperienceMode = "demo" | "replay" | "live";

export const MATCH_CENTRE_TABS = [
  { id: "overview", label: "Overview" },
  { id: "live", label: "Live" },
  { id: "scorecard", label: "Scorecard" },
  { id: "squads", label: "Playing XI" },
  { id: "overs", label: "Over Tracker" },
  { id: "analytics", label: "Analytics" },
  { id: "moments", label: "Key Moments" },
  { id: "commentary", label: "Commentary" },
  { id: "updates", label: "Match Updates" },
  { id: "ai", label: "Ask AI" },
] as const;

const MODE_META: {
  id: MatchExperienceMode;
  label: string;
  desc: string;
  icon: typeof Activity;
}[] = [
  { id: "demo", label: "Demo Live", desc: "Continuous simulated match engine", icon: Radio },
  {
    id: "replay",
    label: "Historical Replay",
    desc: "Authorized YouTube stream (ECN T20I 2024)",
    icon: Tv,
  },
  { id: "live", label: "Live Cricket", desc: "Provider-backed external live feeds", icon: Server },
];

const outcomeTone: Record<DeliveryOutcome, string> = {
  dot: "bg-[#F4F7F5] text-[#68756F] border border-[#E1E7E3]",
  "1": "bg-[#F4F7F5] text-[#18231F] border border-[#E1E7E3]",
  "2": "bg-[#F4F7F5] text-[#18231F] border border-[#E1E7E3]",
  "3": "bg-[#F4F7F5] text-[#18231F] border border-[#E1E7E3]",
  "4": "bg-[#087F5B] text-white",
  "6": "bg-[#173D32] text-[#F5D67B]",
  W: "bg-[#C83C49] text-white",
  WD: "bg-[#D4A72C]/15 text-[#7A5B0B] border border-[#D4A72C]/40",
  NB: "bg-[#D4A72C]/15 text-[#7A5B0B] border border-[#D4A72C]/40",
  B: "bg-[#F4F7F5] text-[#173D32] border border-[#E1E7E3]",
  LB: "bg-[#F4F7F5] text-[#173D32] border border-[#E1E7E3]",
};

function normalizeTabId(tab: string): string {
  if (tab === "journey") return "moments";
  if (tab === "ball-vision" || tab === "statistics") return "analytics";
  if (MATCH_CENTRE_TABS.some((t) => t.id === tab)) return tab;
  return "live";
}

export function MatchCentreView({
  matchId = "demo",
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
    innings1State,
    winProbHistory,
    demoPaused,
    setDemoPaused,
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
    resetDemoMatch,
    isRestartingDemo,
  } = useKrikbuzz();

  const [localMode, setLocalMode] = useState<MatchExperienceMode>(controlledMode ?? "demo");
  const mode = controlledMode ?? localMode;
  const [liveFeed, setLiveFeed] = useState<LiveCricketResponse | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);

  // Commentary filter states
  const [commentaryFilter, setCommentaryFilter] = useState<"all" | "wickets" | "boundaries">("all");
  const [commentaryInnings, setCommentaryInnings] = useState<"all" | 1 | 2>("all");

  // All Overs modal/drawer opened from compact OVERS strip
  const [allOversOpen, setAllOversOpen] = useState(false);

  useEffect(() => {
    if (!allOversOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setAllOversOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [allOversOpen]);

  useEffect(() => {
    if (mode !== "live") return;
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

  async function handleDemoControl(action: "pause" | "resume" | "restart") {
    if (action === "pause") {
      setDemoPaused(true);
      return;
    }
    if (action === "resume") {
      if (matchState.status === "COMPLETED") {
        await handleDemoControl("restart");
        return;
      }
      setDemoPaused(false);
      return;
    }
    const result = await resetDemoMatch();
    if (result.ok) {
      toast.success(
        result.message ??
          (result.mode === "global"
            ? "Global demo match restarted to 0/0 (0.0 overs)."
            : result.mode === "personal_practice"
              ? "Personal practice match restarted to 0/0."
              : "Demo sandbox restarted to 0/0."),
      );
    } else {
      toast.error(result.error ?? "Unable to restart match simulation.");
    }
  }

  function selectMode(next: MatchExperienceMode) {
    if (onModeChange) onModeChange(next);
    else setLocalMode(next);
  }

  const effectiveMatchId = matchId === "m1" ? "demo" : matchId;
  const matchMeta = matches.find((m) => m.id === effectiveMatchId) ?? matches[0]!;
  const bat = teams[matchState.battingTeam];
  const bowl = teams[matchState.bowlingTeam];

  const isMasked =
    preferences.spoiler.enabled &&
    preferences.spoiler.hideLiveScores &&
    !manualRevealedIds.has(effectiveMatchId);

  const normalizedTab = normalizeTabId(activeTab);

  const visibleEvents = matchState.events;

  // Complete commentary across innings 1 & 2, respecting filters (strictly released events)
  const combinedCommentaryEvents = useMemo(() => {
    const e1 = matchState.innings === 1 ? matchState.events : (innings1State?.events ?? []);
    const e2 = matchState.innings === 2 ? matchState.events : [];
    const base = commentaryInnings === 1 ? e1 : commentaryInnings === 2 ? e2 : [...e2, ...e1];
    return base.filter((e) => {
      if (commentaryFilter === "wickets") return e.isWicket;
      if (commentaryFilter === "boundaries") return e.runsOffBat === 4 || e.runsOffBat === 6;
      return true;
    });
  }, [
    commentaryFilter,
    commentaryInnings,
    innings1State?.events,
    matchState.events,
    matchState.innings,
  ]);

  const commentaryGroups = useMemo(() => {
    const groups: { key: string; innings: 1 | 2; over: number; events: DeliveryEvent[] }[] = [];
    for (const ev of combinedCommentaryEvents) {
      const ov = Number(ev.overLabel.split(".")[0] ?? 0);
      const key = `${ev.innings}-${ov}`;
      const existing = groups[groups.length - 1];
      if (existing && existing.key === key) {
        existing.events.push(ev);
      } else {
        groups.push({ key, innings: ev.innings, over: ov, events: [ev] });
      }
    }
    return groups;
  }, [combinedCommentaryEvents]);

  const demoRecentOvers = useMemo<ScoreboardOverGroup[]>(() => {
    const map = new Map<number, ScoreboardOverGroup>();
    const chronological = [...visibleEvents].reverse();
    for (const ev of chronological) {
      const ovIdx = Number(ev.overLabel.split(".")[0] ?? 0);
      const ovNum = ovIdx + 1;
      const group = map.get(ovNum) ?? { over: ovNum, runs: 0, wickets: 0, extras: 0, balls: [] };
      const ballRuns = ev.runsOffBat + ev.extras;
      group.runs += ballRuns;
      if (ev.isWicket) group.wickets = (group.wickets ?? 0) + 1;
      if (ev.extras > 0) group.extras = (group.extras ?? 0) + ev.extras;
      group.balls.push({
        outcome: ev.outcome,
        runs: ballRuns,
        isLegal: ev.isLegal,
        overLabel: ev.overLabel,
      });
      map.set(ovNum, group);
    }
    return [...map.values()].sort((a, b) => a.over - b.over).slice(-4);
  }, [visibleEvents]);

  const finalResult = getMatchResultText(
    innings1State,
    matchState.innings === 2 ? matchState : null,
  );

  const innings1Summary =
    matchState.innings === 2 && innings1State
      ? {
          team: innings1State.battingTeam,
          runs: innings1State.totalRuns,
          wickets: innings1State.wickets,
          overs: formatOvers(innings1State.legalBalls),
        }
      : null;

  const isEmergency = preferences.connectivityMode === "EMERGENCY";

  if (isEmergency) {
    return (
      <div className="shell py-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4A72C]/40 bg-[#D4A72C]/10 px-5 py-3 text-sm text-[#7A5B0B]">
          <span>Low-Internet Text Scoreboard Mode Active</span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => updatePreferences({ connectivityMode: "NORMAL" })}
          >
            Restore Full Mode
          </Button>
        </div>
        <BroadcastScoreboard
          matchMeta={matchMeta}
          matchState={matchState}
          isMasked={isMasked}
          onReveal={() => revealMatch(effectiveMatchId)}
          connectionLabel={`${connectionStatus} · ${lastUpdatedAt}`}
        />
      </div>
    );
  }

  return (
    <div className="shell py-6 sm:py-8 space-y-5">
      {/* Top Match Centre Bar + Mode Switcher */}
      <div className="flex flex-col gap-4 border-b border-[#E1E7E3] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#18231F] sm:text-3xl">
            {mode === "replay"
              ? "ECN Continental Cup T20I 2024 — Finals Day"
              : mode === "live"
                ? "Live Cricket Feeds"
                : matchMeta.series}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#68756F]">
            {mode === "demo" ? (
              <>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5 text-[#087F5B]" />
                  {matchMeta.venue}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Wifi className="size-3.5 text-[#087F5B]" />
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
            className="inline-flex flex-wrap rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] p-1"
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
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                    active ? "bg-[#087F5B] text-white" : "text-[#68756F] hover:text-[#18231F]",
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
              variant="outline"
              size="sm"
              className="h-9 border-[#E1E7E3] bg-white text-[#18231F] hover:bg-[#F4F7F5]"
              onClick={() =>
                missedDeliveries.length > 0 ? setCatchUpOpen(true) : simulateAwayAndMissBalls()
              }
            >
              <History className="size-3.5" />
              Catch-Up
            </Button>
          ) : null}
        </div>
      </div>

      {/* MODE: HISTORICAL REPLAY (Isolated Authorized YouTube Stream) */}
      {mode === "replay" ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,2.3fr)_minmax(20rem,1fr)] lg:items-start">
          <div className="space-y-4">
            <BroadcastVideoPlayer
              matchId="ecn-2024-finals"
              title="ECN Continental Cup T20I 2024 Finals Day — Authorized YouTube Stream"
              matchStatus="HISTORICAL REPLAY"
            />
            <div className="flex items-start gap-3 rounded-xl border border-[#087F5B]/25 bg-[#087F5B]/5 px-5 py-4 text-sm text-[#18231F]">
              <Info className="mt-0.5 size-4 shrink-0 text-[#087F5B]" />
              <div>
                <p className="font-bold">Independent Video Stream</p>
                <p className="mt-0.5 text-xs text-[#68756F]">
                  This authorized YouTube stream shows historical ECN Continental Cup T20I 2024
                  Finals Day coverage exclusively. It is intentionally separated from the fictional
                  Demo Premier League scoreboard so match data is never misrepresented as
                  synchronized.
                </p>
              </div>
            </div>
          </div>

          <aside className="rounded-2xl border border-[#E1E7E3] bg-white p-6 shadow-[var(--shadow-card)] space-y-5">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#087F5B]">
                Stream Details
              </p>
              <h2 className="mt-1 text-lg font-bold text-[#18231F]">ECN Continental Cup 2024</h2>
              <p className="mt-1 text-xs text-[#68756F]">
                Finals Day replay delivered via YouTube embed with direct external watch fallback.
              </p>
            </div>
            <dl className="divide-y divide-[#E1E7E3] text-xs">
              <div className="flex justify-between py-2.5">
                <dt className="text-[#68756F]">Source</dt>
                <dd className="font-bold text-[#18231F]">Authorized YouTube</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#68756F]">Score Sync</dt>
                <dd className="font-bold text-[#7A5B0B]">Not linked</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#68756F]">Mode</dt>
                <dd className="font-bold text-[#18231F]">Historical Replay</dd>
              </div>
            </dl>
            <div className="space-y-2 pt-1">
              <Button asChild className="w-full bg-[#087F5B] text-white hover:bg-[#173D32]">
                <a
                  href="https://www.youtube.com/watch?v=Ov7tofbFSi8"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  <ExternalLink className="size-4" />
                  Watch on YouTube
                </a>
              </Button>
              <Button
                variant="outline"
                className="w-full border-[#E1E7E3]"
                onClick={() => selectMode("demo")}
              >
                Switch to Demo Live Match
              </Button>
            </div>
          </aside>
        </div>
      ) : null}

      {/* MODE: LIVE CRICKET (Real CricketData Provider) */}
      {mode === "live" ? (
        liveLoading ? (
          <div className="rounded-2xl border border-[#E1E7E3] bg-white p-8 text-sm text-[#68756F]">
            Checking backend live cricket feed...
          </div>
        ) : liveFeed?.available && liveFeed.matches.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {liveFeed.matches.map((lm) => (
              <article
                key={lm.id}
                className="space-y-2 rounded-2xl border border-[#E1E7E3] bg-white p-5 shadow-[var(--shadow-card)]"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold uppercase text-[#087F5B]">{lm.match_type}</span>
                  <span className="text-[#68756F]">
                    {lm.match_started ? "In Progress" : "Scheduled"}
                  </span>
                </div>
                <h3 className="text-base font-bold text-[#18231F]">{lm.name}</h3>
                <p className="text-xs text-[#68756F]">{lm.venue}</p>
                {lm.score.length > 0 && (
                  <div className="space-y-1 pt-2 text-sm tabular-nums">
                    {lm.score.map((s, idx) => (
                      <div key={idx} className="flex justify-between">
                        <span className="text-[#68756F]">{s.inning ?? `Innings ${idx + 1}`}</span>
                        <span className="font-display text-lg font-extrabold text-[#173D32]">
                          {s.r ?? 0}/{s.w ?? 0} ({s.o ?? 0})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <p className="pt-1 text-xs font-semibold text-[#7A5B0B]">{lm.status}</p>
              </article>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-[#E1E7E3] bg-white p-8 shadow-[var(--shadow-card)] lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-2.5">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#7A5B0B]">
                <Server className="size-4" /> Live Cricket Data Integration
              </p>
              <h2 className="text-2xl font-extrabold text-[#18231F]">
                {liveFeed?.status === "rate_limited"
                  ? "Live Feed Temporarily Busy"
                  : liveFeed?.status === "no_live_matches"
                    ? "No Live Matches Right Now"
                    : "Live Scores Temporarily Unavailable"}
              </h2>
              <p className="text-sm leading-relaxed text-[#68756F]">
                KRIKBUZZ LIVE never displays fabricated real-world scores. Explore the live demo
                match or historical replay while live match updates reconnect.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Button
                className="bg-[#087F5B] text-white hover:bg-[#173D32]"
                onClick={() => selectMode("demo")}
              >
                Open Demo Live
              </Button>
              <Button
                variant="outline"
                className="border-[#E1E7E3]"
                onClick={() => selectMode("replay")}
              >
                Watch Historical Replay
              </Button>
            </div>
          </div>
        )
      ) : null}

      {/* MODE: DEMO LIVE (HBH vs CPC starting strictly at 0/0) */}
      {mode === "demo" ? (
        <>
          <BroadcastScoreboard
            matchMeta={matchMeta}
            matchState={matchState}
            isMasked={isMasked}
            onReveal={() => revealMatch(effectiveMatchId)}
            modeLabel="Simulated Live"
            statusOverride={
              matchState.status === "COMPLETED" ? "COMPLETED" : demoPaused ? "PAUSED" : "LIVE"
            }
            connectionLabel={
              matchState.status === "COMPLETED"
                ? "Match finished"
                : `${demoPaused ? "Paused" : "Auto-updating every 3s"} · Inn ${matchState.innings}`
            }
            toss={matchMeta.toss}
            latestOutcome={visibleEvents[0]?.outcome ?? null}
            latestOutcomeKey={visibleEvents[0]?.eventId ?? matchState.sequence}
            latestCommentary={visibleEvents[0]?.commentary ?? null}
            recentOvers={demoRecentOvers}
            finalResult={finalResult}
            innings1Summary={innings1Summary}
            onAllOversClick={() => setAllOversOpen(true)}
            controls={
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 border-[#E1E7E3] bg-white px-2.5 text-xs text-[#18231F] hover:bg-[#F4F7F5]"
                  disabled={isRestartingDemo || matchState.status === "COMPLETED"}
                  onClick={() => void handleDemoControl(demoPaused ? "resume" : "pause")}
                >
                  {demoPaused ? (
                    <>
                      <Play className="size-3.5" />
                      Resume
                    </>
                  ) : (
                    <>
                      <Pause className="size-3.5" />
                      Pause
                    </>
                  )}
                </Button>
                <Button
                  size="sm"
                  variant={matchState.status === "COMPLETED" ? "default" : "outline"}
                  className={cn(
                    "h-7 px-2.5 text-xs",
                    matchState.status === "COMPLETED"
                      ? "bg-[#087F5B] text-white hover:bg-[#173D32]"
                      : "border-[#E1E7E3] bg-white text-[#18231F] hover:bg-[#F4F7F5]",
                  )}
                  disabled={isRestartingDemo}
                  onClick={() => void handleDemoControl("restart")}
                >
                  {isRestartingDemo ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      Restarting Match...
                    </>
                  ) : (
                    <>
                      <RotateCcw className="size-3.5" />
                      Restart 0/0
                    </>
                  )}
                </Button>
              </div>
            }
          />

          <VoiceCommentaryBar matchState={matchState} innings1State={innings1State} />

          {/* Horizontal 9+ Tab Bar (Matches reference CREX/Cricbuzz light bar) */}
          <div className="rounded-xl border border-[#E1E7E3] bg-white px-2 shadow-[var(--shadow-card)]">
            <div
              role="tablist"
              aria-label="Match Centre sections"
              className="no-scrollbar flex items-center gap-1 overflow-x-auto"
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
                      "relative shrink-0 whitespace-nowrap px-3.5 py-3 text-sm font-semibold transition-colors",
                      active ? "text-[#087F5B]" : "text-[#18231F]/80 hover:text-[#087F5B]",
                    )}
                  >
                    {t.label}
                    {active ? (
                      <motion.span
                        layoutId="mc-active-tab"
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-[#087F5B]"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main Tab Content + Play Along Sticky Sidebar */}
          <div className="grid gap-6 lg:grid-cols-[minmax(0,2.2fr)_minmax(20rem,1fr)] lg:items-start">
            <div className="min-w-0">
              <AnimatePresence mode="wait">
                <motion.div
                  key={normalizedTab}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                >
                  {isMasked && normalizedTab !== "ai" && normalizedTab !== "overview" ? (
                    <div className="flex flex-col items-center rounded-2xl border border-[#D4A72C]/40 bg-white p-12 text-center shadow-[var(--shadow-card)]">
                      <Shield className="size-9 text-[#A57E12]" />
                      <p className="mt-3 text-xl font-bold text-[#18231F]">Spoiler Shield Active</p>
                      <Button
                        size="default"
                        className="mt-5 bg-[#087F5B] text-white hover:bg-[#173D32]"
                        onClick={() => revealMatch(effectiveMatchId)}
                      >
                        Reveal Match Details
                      </Button>
                    </div>
                  ) : normalizedTab === "overview" ? (
                    <MatchOverviewTab matchState={matchState} innings1State={innings1State} />
                  ) : normalizedTab === "live" ? (
                    <div className="space-y-5">
                      <AnimatedPitchStage
                        battingCode={bat.code}
                        bowlingCode={bowl.code}
                        strikerName={matchState.striker}
                        nonStrikerName={matchState.nonStriker}
                        bowlerName={matchState.currentBowler}
                        latestEvent={visibleEvents[0]}
                        isMasked={isMasked}
                      />
                      <WinProbabilityCard
                        state={matchState}
                        history={winProbHistory}
                        finalResult={finalResult}
                      />
                    </div>
                  ) : normalizedTab === "scorecard" ? (
                    <ProScorecard
                      matchMeta={matchMeta}
                      matchState={matchState}
                      innings1State={innings1State}
                    />
                  ) : normalizedTab === "squads" ? (
                    <PlayingXITab matchState={matchState} innings1State={innings1State} />
                  ) : normalizedTab === "overs" ? (
                    <OverTrackerTab matchState={matchState} innings1State={innings1State} />
                  ) : normalizedTab === "analytics" ? (
                    <BallVisionAnalytics
                      matchState={matchState}
                      innings1State={innings1State}
                      winProbHistory={winProbHistory}
                    />
                  ) : normalizedTab === "moments" ? (
                    <KeyMomentsTab matchState={matchState} innings1State={innings1State} />
                  ) : normalizedTab === "updates" ? (
                    <MatchUpdatesTab matchState={matchState} innings1State={innings1State} />
                  ) : normalizedTab === "commentary" ? (
                    <div className="space-y-4">
                      {/* Filters & Language Controls */}
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E1E7E3] bg-white p-3.5 shadow-[var(--shadow-card)]">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="inline-flex rounded-lg border border-[#E1E7E3] bg-[#F4F7F5] p-0.5 text-xs">
                            {(["all", "wickets", "boundaries"] as const).map((f) => (
                              <button
                                key={f}
                                type="button"
                                onClick={() => setCommentaryFilter(f)}
                                className={cn(
                                  "rounded-md px-2.5 py-1 font-semibold capitalize transition-colors",
                                  commentaryFilter === f
                                    ? "bg-[#087F5B] text-white"
                                    : "text-[#68756F] hover:text-[#18231F]",
                                )}
                              >
                                {f}
                              </button>
                            ))}
                          </div>
                          <div className="inline-flex rounded-lg border border-[#E1E7E3] bg-[#F4F7F5] p-0.5 text-xs">
                            {(["all", 1, 2] as const).map((inn) => (
                              <button
                                key={String(inn)}
                                type="button"
                                onClick={() => setCommentaryInnings(inn)}
                                className={cn(
                                  "rounded-md px-2.5 py-1 font-semibold transition-colors",
                                  commentaryInnings === inn
                                    ? "bg-[#173D32] text-white"
                                    : "text-[#68756F] hover:text-[#18231F]",
                                )}
                              >
                                {inn === "all" ? "Both Inn" : `Inn ${inn}`}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={preferences.commentaryStyle}
                            onChange={(e) =>
                              updatePreferences({
                                commentaryStyle: e.target.value as CommentaryStyle,
                              })
                            }
                            aria-label="Commentary style"
                            className="h-8 rounded-lg border border-[#E1E7E3] bg-white px-2.5 text-xs font-medium text-[#18231F]"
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
                            className="h-8 rounded-lg border border-[#E1E7E3] bg-white px-2.5 text-xs font-medium text-[#18231F]"
                          >
                            {Object.entries(commentaryLanguageLabels).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => onTabChange("ai")}
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#087F5B]/10 px-2.5 text-xs font-bold text-[#087F5B] hover:bg-[#087F5B]/15"
                          >
                            <Sparkles className="size-3.5" />
                            Ask AI
                          </button>
                        </div>
                      </div>

                      {commentaryGroups.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[#E1E7E3] bg-white p-10 text-center">
                          <p className="text-sm font-bold text-[#18231F]">
                            {matchState.events.length === 0
                              ? "Waiting for first delivery (0.0 overs)"
                              : "No deliveries match the active filter."}
                          </p>
                          <p className="mt-1 text-xs text-[#68756F]">
                            Ball-by-ball commentary appears automatically as each ball is bowled.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {commentaryGroups.map((group) => (
                            <div
                              key={group.key}
                              className="overflow-hidden rounded-xl border border-[#E1E7E3] bg-white shadow-[var(--shadow-card)]"
                            >
                              <div className="flex items-center justify-between border-b border-[#E1E7E3] bg-[#F4F7F5] px-5 py-2 text-xs font-bold uppercase tracking-wider text-[#68756F]">
                                <span>
                                  Innings {group.innings} · Over {group.over + 1}
                                </span>
                                <span className="tabular-nums text-[#173D32]">
                                  {group.events.length} ball{group.events.length === 1 ? "" : "s"}
                                </span>
                              </div>
                              <div className="divide-y divide-[#E1E7E3]">
                                {group.events.map((e) => {
                                  const isKey = e.isWicket || e.runsOffBat >= 4;
                                  return (
                                    <div
                                      key={e.eventId}
                                      className={cn(
                                        "flex items-start gap-3.5 px-5 py-3.5",
                                        e.isWicket && "bg-[#C83C49]/5",
                                        !e.isWicket && e.runsOffBat === 6 && "bg-[#D4A72C]/8",
                                        !e.isWicket && e.runsOffBat === 4 && "bg-[#087F5B]/5",
                                      )}
                                    >
                                      <span className="w-10 shrink-0 pt-0.5 font-mono text-xs font-bold tabular-nums text-[#68756F]">
                                        {e.overLabel}
                                      </span>
                                      <span
                                        className={cn(
                                          "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums",
                                          outcomeTone[e.outcome],
                                        )}
                                      >
                                        {e.outcome === "dot" ? "0" : e.outcome}
                                      </span>
                                      <div className="min-w-0 flex-1">
                                        <p
                                          className={cn(
                                            "text-sm leading-relaxed",
                                            isKey
                                              ? "font-semibold text-[#18231F]"
                                              : "text-[#18231F]/90",
                                          )}
                                        >
                                          {adaptCommentaryText(
                                            e,
                                            preferences.commentaryStyle,
                                            preferences.commentaryLanguage,
                                          )}
                                        </p>
                                        <p className="mt-0.5 text-[11px] text-[#68756F]">
                                          {e.batter} · bowled by {e.bowler}
                                          {e.speedKmh ? ` · ${e.speedKmh} km/h` : ""}
                                        </p>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <AskMatchAI />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Sticky Interactive Play Along Sidebar */}
            <div className="lg:sticky lg:top-[5.25rem]">
              <PlayAlongPanel matchId={effectiveMatchId} />
            </div>
          </div>

          {/* All Overs Modal / Drawer */}
          <AnimatePresence>
            {allOversOpen ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="fixed inset-0 z-50 flex items-end justify-center bg-[#18231F]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
                role="dialog"
                aria-modal="true"
                aria-label="All Overs Tracker"
                onClick={() => setAllOversOpen(false)}
              >
                <motion.div
                  initial={{ y: 24, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 16, opacity: 0 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border border-[#E1E7E3] bg-[#F8FAF9] shadow-2xl sm:rounded-2xl"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-[#E1E7E3] bg-white px-5 py-3.5">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#087F5B]">
                        Full Over History
                      </p>
                      <h2 className="text-base font-extrabold text-[#18231F]">
                        All Overs · Ball-by-Ball Breakdown
                      </h2>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        className="h-8 bg-[#087F5B] text-xs font-semibold text-white hover:bg-[#173D32]"
                        onClick={() => setAllOversOpen(false)}
                      >
                        <Radio className="size-3.5" />
                        Return to Live
                      </Button>
                      <button
                        type="button"
                        aria-label="Close All Overs"
                        onClick={() => setAllOversOpen(false)}
                        className="inline-flex size-8 items-center justify-center rounded-lg border border-[#E1E7E3] bg-white text-[#68756F] transition-colors hover:bg-[#F4F7F5] hover:text-[#18231F]"
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 sm:p-5">
                    <OverTrackerTab matchState={matchState} innings1State={innings1State} />
                  </div>
                </motion.div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </>
      ) : null}
    </div>
  );
}
