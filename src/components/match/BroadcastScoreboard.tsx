import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Eye, Shield, Trophy } from "lucide-react";

import { PlayerPortrait } from "@/components/match/PlayerPortrait";
import { LiveBatSwingIndicator } from "@/components/site/Logo";
import { AnimatedNumber } from "@/components/site/primitives";
import { TeamCrest } from "@/components/site/TeamCrest";
import { Button } from "@/components/ui/button";
import {
  calculateRequiredRunRate,
  calculateRunRate,
  formatOvers,
  getRemainingInfo,
} from "@/lib/cricket-engine";
import { teams, type TeamCode } from "@/lib/demo-data";
import type { RealMatchDisplayMeta } from "@/lib/real-match-adapter";
import { cn } from "@/lib/utils";
import type { EngineMatchState, MatchInfo } from "@/types/cricket";

export interface ScoreboardOverGroup {
  innings?: number;
  over: number;
  runs: number;
  wickets?: number;
  extras?: number;
  summaryOnly?: boolean;
  balls: Array<{
    outcome: string;
    displayOutcome?: string;
    runs: number;
    isLegal: boolean;
    overLabel: string;
  }>;
}

export interface ScoreboardLastWicket {
  batter: string;
  bowler?: string;
  dismissal: string;
  score: string;
  over: string;
}

export interface ScoreboardPartnership {
  runs: number;
  balls: number;
}

interface BroadcastScoreboardProps {
  matchMeta: MatchInfo;
  matchState: EngineMatchState;
  isMasked: boolean;
  onReveal: () => void;
  connectionLabel: string;
  modeLabel?: string;
  statusOverride?: "LIVE" | "PAUSED" | "COMPLETED" | "REPLAY_LIVE";
  toss?: string;
  latestOutcome?: string | null;
  latestOutcomeKey?: string | number;
  latestCommentary?: string | null;
  partnership?: ScoreboardPartnership | null;
  lastWicket?: ScoreboardLastWicket | null;
  recentOvers?: ScoreboardOverGroup[];
  finalResult?: string | null;
  innings1Summary?: { team: string; runs: number; wickets: number; overs: string } | null;
  onAllOversClick?: () => void;
  controls?: ReactNode;
  realDisplay?: RealMatchDisplayMeta;
}

function ballCircleClass(val: string) {
  if (val === "W") return "bg-[#C83C49] text-white border-[#C83C49]";
  if (val === "6") return "bg-[#173D32] text-[#F5D67B] border-[#173D32]";
  if (val === "4") return "bg-[#087F5B] text-white border-[#087F5B]";
  if (val === "WD" || val === "NB") return "bg-[#D4A72C]/15 text-[#7A5B0B] border-[#D4A72C]/45";
  if (val === "B" || val === "LB") return "bg-[#F4F7F5] text-[#173D32] border-[#E1E7E3]";
  return "bg-[#F4F7F5] text-[#18231F] border-[#E1E7E3]";
}

function heroOutcomeMeta(val: string | null): { display: string; caption: string; tone: string } {
  if (!val) {
    return {
      display: "—",
      caption: "Match starting",
      tone: "border-[#E1E7E3] bg-[#F4F7F5] text-[#087F5B]",
    };
  }
  switch (val) {
    case "W":
      return {
        display: "W",
        caption: "WICKET!",
        tone: "border-[#C83C49] bg-[#C83C49] text-white",
      };
    case "6":
      return {
        display: "6",
        caption: "SIX!",
        tone: "border-[#173D32] bg-[#173D32] text-[#F5D67B]",
      };
    case "4":
      return {
        display: "4",
        caption: "FOUR!",
        tone: "border-[#087F5B] bg-[#087F5B] text-white",
      };
    case "WD":
      return {
        display: "WD",
        caption: "WIDE",
        tone: "border-[#D4A72C]/50 bg-[#D4A72C]/15 text-[#7A5B0B]",
      };
    case "NB":
      return {
        display: "NB",
        caption: "NO BALL",
        tone: "border-[#D4A72C]/50 bg-[#D4A72C]/15 text-[#7A5B0B]",
      };
    case "B":
      return { display: "B", caption: "BYE", tone: "border-[#E1E7E3] bg-[#F4F7F5] text-[#173D32]" };
    case "LB":
      return {
        display: "LB",
        caption: "LEG BYE",
        tone: "border-[#E1E7E3] bg-[#F4F7F5] text-[#173D32]",
      };
    case "dot":
    case "0":
      return {
        display: "0",
        caption: "DOT BALL",
        tone: "border-[#E1E7E3] bg-[#F4F7F5] text-[#68756F]",
      };
    case "1":
      return {
        display: "1",
        caption: "1 RUN",
        tone: "border-[#087F5B]/30 bg-[#087F5B]/10 text-[#087F5B]",
      };
    case "2":
      return {
        display: "2",
        caption: "2 RUNS",
        tone: "border-[#087F5B]/30 bg-[#087F5B]/10 text-[#087F5B]",
      };
    case "3":
      return {
        display: "3",
        caption: "3 RUNS",
        tone: "border-[#087F5B]/30 bg-[#087F5B]/10 text-[#087F5B]",
      };
    default: {
      const upper = val.toUpperCase();
      if (upper.startsWith("W+")) {
        return {
          display: upper,
          caption: "WICKET + EXTRA",
          tone: "border-[#C83C49] bg-[#C83C49] text-white",
        };
      }
      if (upper.startsWith("WD")) {
        return {
          display: upper,
          caption: upper.includes("W") ? "WIDE + WICKET" : "WIDE + RUNS",
          tone: upper.includes("W")
            ? "border-[#C83C49] bg-[#C83C49] text-white"
            : "border-[#D4A72C]/50 bg-[#D4A72C]/15 text-[#7A5B0B]",
        };
      }
      if (upper.startsWith("NB")) {
        return {
          display: upper,
          caption: upper.includes("W") ? "NO BALL + WKT" : "NO BALL + RUNS",
          tone: upper.includes("W")
            ? "border-[#C83C49] bg-[#C83C49] text-white"
            : "border-[#D4A72C]/50 bg-[#D4A72C]/15 text-[#7A5B0B]",
        };
      }
      if (upper.endsWith("LB")) {
        return {
          display: upper,
          caption: "LEG BYES",
          tone: "border-[#E1E7E3] bg-[#F4F7F5] text-[#173D32]",
        };
      }
      if (upper.endsWith("B")) {
        return {
          display: upper,
          caption: "BYES",
          tone: "border-[#E1E7E3] bg-[#F4F7F5] text-[#173D32]",
        };
      }
      return {
        display: val,
        caption: "BALL",
        tone: "border-[#E1E7E3] bg-[#F4F7F5] text-[#18231F]",
      };
    }
  }
}

function resolveTeamInfo(code: string) {
  const known = teams[code as TeamCode];
  if (known) return known;
  return { code, name: code, short: code };
}

export function BroadcastScoreboard({
  matchMeta,
  matchState,
  isMasked,
  onReveal,
  connectionLabel,
  modeLabel = "Demo Live",
  statusOverride,
  toss,
  latestOutcome,
  latestOutcomeKey,
  latestCommentary,
  partnership,
  lastWicket,
  recentOvers,
  finalResult,
  innings1Summary,
  onAllOversClick,
  controls,
  realDisplay,
}: BroadcastScoreboardProps) {
  const isFreshPreStart =
    matchState.innings === 1 &&
    matchState.legalBalls === 0 &&
    matchState.totalRuns === 0 &&
    matchState.events.length === 0;

  const hbhCode: TeamCode = "HBH";
  const cpcCode: TeamCode = "CPC";
  const bat = resolveTeamInfo(matchState.battingTeam);
  const bowl = resolveTeamInfo(matchState.bowlingTeam);
  const overs = formatOvers(matchState.legalBalls);
  const crr =
    realDisplay?.currentRunRate ?? calculateRunRate(matchState.totalRuns, matchState.legalBalls);
  const rrr = realDisplay
    ? realDisplay.requiredRunRate
    : calculateRequiredRunRate(
        matchState.target,
        matchState.totalRuns,
        matchState.legalBalls,
        matchState.maxOvers,
      );
  const rem = realDisplay
    ? realDisplay.runsNeeded !== null && realDisplay.ballsRemaining !== null
      ? { runsNeeded: realDisplay.runsNeeded, ballsRemaining: realDisplay.ballsRemaining }
      : null
    : getRemainingInfo(
        matchState.target,
        matchState.totalRuns,
        matchState.legalBalls,
        matchState.maxOvers,
      );

  const striker = matchState.batters[matchState.striker];
  const nonStriker = matchState.batters[matchState.nonStriker];
  const bowler = matchState.bowlers[matchState.currentBowler];

  const effectiveStatus =
    statusOverride ??
    (matchState.status === "COMPLETED"
      ? "COMPLETED"
      : matchState.status === "INNINGS_BREAK"
        ? "PAUSED"
        : "LIVE");

  const resolvedOutcome =
    latestOutcome !== undefined
      ? latestOutcome
      : (matchState.events[0]?.outcome ??
        matchState.currentOverBalls[matchState.currentOverBalls.length - 1] ??
        null);
  const heroBall = heroOutcomeMeta(resolvedOutcome);

  // Attached animated cricket bat & ball GIF (plays once ~2.6s on genuinely new scoring updates)
  const reduceMotion = useReducedMotion();
  const [gifError, setGifError] = useState(false);
  const [gifPlaying, setGifPlaying] = useState(false);
  const [gifPlayId, setGifPlayId] = useState(0);
  const [scoreFlash, setScoreFlash] = useState(false);
  const matchKeyRef = useRef<string>("");
  const lastSigRef = useRef<string | null>(null);
  const gifTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  const matchIdentityKey = realDisplay?.matchId ?? matchMeta.id;
  const hasDeliveryFeed = realDisplay ? realDisplay.hasBallByBall : true;
  const updateSignature = hasDeliveryFeed
    ? String(
        latestOutcomeKey ??
          matchState.events[0]?.eventId ??
          `${matchState.innings}-${matchState.sequence}-${matchState.totalRuns}-${matchState.wickets}`,
      )
    : `${realDisplay?.homeScoreText ?? ""}|${realDisplay?.awayScoreText ?? ""}|${realDisplay?.homeOversText ?? ""}|${realDisplay?.awayOversText ?? ""}`;

  // Preload the exact local GIF once to prevent flickering
  useEffect(() => {
    if (typeof window === "undefined") return;
    const pre = new window.Image();
    pre.src = "/animations/cricket-bat-swing.gif";
    pre.onerror = () => setGifError(true);
    return () => {
      if (gifTimerRef.current) window.clearTimeout(gifTimerRef.current);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  // Deduplicated single-shot playback trigger strictly on genuine new scoring updates
  useEffect(() => {
    // Switching match: record baseline without animating
    if (matchKeyRef.current !== matchIdentityKey) {
      matchKeyRef.current = matchIdentityKey;
      lastSigRef.current = updateSignature;
      setGifPlaying(false);
      setScoreFlash(false);
      if (gifTimerRef.current) window.clearTimeout(gifTimerRef.current);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      return;
    }
    // First observation or duplicate signature: never animate
    if (lastSigRef.current === null || lastSigRef.current === updateSignature) {
      lastSigRef.current = updateSignature;
      return;
    }
    lastSigRef.current = updateSignature;

    // Never play on completed, upcoming, abandoned, paused, stumps/breaks, rain delays, or zero-activity states
    if (
      effectiveStatus === "COMPLETED" ||
      effectiveStatus === "PAUSED" ||
      matchState.status === "COMPLETED" ||
      matchState.status === "UPCOMING" ||
      matchState.status === "ABANDONED" ||
      matchState.status === "INNINGS_BREAK" ||
      matchState.status === "RAIN_DELAY" ||
      isFreshPreStart
    ) {
      return;
    }

    if (!hasDeliveryFeed || reduceMotion || gifError) {
      setScoreFlash(true);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => setScoreFlash(false), 1200);
      return;
    }

    setGifPlayId((n) => n + 1);
    setGifPlaying(true);
    setScoreFlash(false);
    if (gifTimerRef.current) window.clearTimeout(gifTimerRef.current);
    gifTimerRef.current = window.setTimeout(() => {
      setGifPlaying(false);
      setScoreFlash(true);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => setScoreFlash(false), 1200);
    }, 2600);
  }, [
    matchIdentityKey,
    updateSignature,
    effectiveStatus,
    matchState.status,
    isFreshPreStart,
    hasDeliveryFeed,
    reduceMotion,
    gifError,
  ]);

  const activePartnership =
    partnership ??
    (() => {
      const current = matchState.partnerships.find((p) => p.active);
      return current ? { runs: current.runs, balls: current.balls } : null;
    })();

  const activeLastWicket: ScoreboardLastWicket | null =
    lastWicket ??
    (() => {
      const latest = matchState.fallOfWickets[matchState.fallOfWickets.length - 1];
      if (!latest) return null;
      return {
        batter: latest.batter,
        dismissal: latest.dismissal,
        score: `${latest.score}/${latest.wicketNumber}`,
        over: latest.overLabel,
      };
    })();

  const fallbackRecentOvers: ScoreboardOverGroup[] =
    recentOvers ??
    (matchState.currentOverBalls.length > 0
      ? [
          {
            over:
              Math.floor(matchState.legalBalls / 6) +
              (matchState.legalBalls % 6 === 0 && matchState.legalBalls > 0 ? 0 : 1),
            runs:
              matchState.overTotals[
                Math.max(0, Math.floor((Math.max(1, matchState.legalBalls) - 1) / 6))
              ] ?? 0,
            balls: matchState.currentOverBalls.slice(-6).map((b, i) => ({
              outcome: b,
              runs: /^\d+$/.test(b) ? Number(b) : b === "WD" || b === "NB" ? 1 : 0,
              isLegal: b !== "WD" && b !== "NB",
              overLabel: `${Math.floor(matchState.legalBalls / 6)}.${i + 1}`,
            })),
          },
        ]
      : []);

  // Determine HBH vs CPC symmetrical header scores
  const hbhDisplayScore =
    matchState.battingTeam === "HBH"
      ? `${matchState.totalRuns}/${matchState.wickets}`
      : innings1Summary
        ? `${innings1Summary.runs}/${innings1Summary.wickets}`
        : "0/0";
  const hbhDisplayOvers =
    matchState.battingTeam === "HBH"
      ? `${overs} overs`
      : innings1Summary
        ? `${innings1Summary.overs} overs`
        : "0.0 overs";

  const cpcDisplayScore =
    matchState.battingTeam === "CPC" ? `${matchState.totalRuns}/${matchState.wickets}` : "—";
  const cpcDisplayOvers = matchState.battingTeam === "CPC" ? `${overs} overs` : "Yet to bat";

  const isDemoTeams =
    (matchState.battingTeam === "HBH" || matchState.battingTeam === "CPC") &&
    (matchState.bowlingTeam === "HBH" || matchState.bowlingTeam === "CPC");

  if (isMasked) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D4A72C]/40 bg-white px-5 py-4 shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-3">
          <Shield className="size-5 text-[#A57E12]" />
          <div>
            <p className="text-sm font-bold text-[#18231F]">Spoiler Shield Active</p>
            <p className="text-xs text-[#68756F]">{matchMeta.series} · Live scores hidden</p>
          </div>
        </div>
        <Button size="sm" onClick={onReveal} className="bg-[#087F5B] text-white hover:bg-[#173D32]">
          <Eye className="size-4" />
          Reveal Score
        </Button>
      </div>
    );
  }

  return (
    <section
      aria-label="Live Cricket Scoreboard"
      className="overflow-hidden rounded-2xl border border-[#E1E7E3] bg-white shadow-[var(--shadow-card)]"
    >
      {/* Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E1E7E3] bg-[#F4F7F5] px-5 py-2.5 text-xs sm:px-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold",
              effectiveStatus === "COMPLETED"
                ? "bg-[#D4A72C]/15 text-[#7A5B0B]"
                : effectiveStatus === "PAUSED"
                  ? "bg-[#173D32]/10 text-[#173D32]"
                  : "bg-[#087F5B]/12 text-[#087F5B]",
            )}
          >
            {(effectiveStatus === "LIVE" || effectiveStatus === "REPLAY_LIVE") &&
            matchState.status === "LIVE" &&
            !realDisplay?.stale ? (
              <LiveBatSwingIndicator size={20} label="Live" className="-my-1" />
            ) : null}
            {matchState.status === "INNINGS_BREAK"
              ? "Innings Break"
              : matchState.status === "UPCOMING"
                ? "Upcoming"
                : matchState.status === "RAIN_DELAY"
                  ? "Delayed"
                  : matchState.status === "ABANDONED"
                    ? "Abandoned"
                    : effectiveStatus === "PAUSED"
                      ? "Paused"
                      : effectiveStatus === "COMPLETED"
                        ? "Final"
                        : modeLabel}
          </span>
          <span className="font-medium text-[#68756F]">
            {realDisplay ? realDisplay.competition : matchMeta.series}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {realDisplay ? (
            <a
              href={realDisplay.attributionUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="font-semibold text-[#087F5B] hover:underline"
            >
              {realDisplay.attribution}
            </a>
          ) : null}
          <span className="font-medium tabular-nums text-[#68756F]">{connectionLabel}</span>
          {controls}
        </div>
      </div>

      {/* Symmetrical Match Header (matches reference light card hierarchy) */}
      <div className="grid gap-6 px-5 py-6 sm:px-8 md:grid-cols-[1fr_auto_1fr] md:items-center">
        {/* Left Team (HBH or Real Home Team) */}
        <div className="flex flex-col items-center text-center">
          <TeamCrest
            code={isDemoTeams ? hbhCode : matchState.battingTeam}
            label={realDisplay?.homeShort}
            logoUrl={realDisplay?.homeLogo}
            teamName={realDisplay?.homeName}
            size={56}
          />
          <h2 className="mt-3 text-base font-bold text-[#18231F]">
            {realDisplay ? realDisplay.homeName : isDemoTeams ? "Harbour Hurricanes" : bat.name}
          </h2>
          <div className="mt-1.5 font-display text-4xl font-extrabold leading-none tabular-nums text-[#18231F]">
            {realDisplay ? (
              realDisplay.homeScoreText
            ) : isDemoTeams ? (
              matchState.battingTeam === "HBH" ? (
                <>
                  <AnimatedNumber value={matchState.totalRuns} />/{matchState.wickets}
                </>
              ) : (
                hbhDisplayScore
              )
            ) : (
              <>
                <AnimatedNumber value={matchState.totalRuns} />/{matchState.wickets}
              </>
            )}
          </div>
          <p className="mt-1 text-xs font-medium tabular-nums text-[#68756F]">
            {realDisplay
              ? realDisplay.homeOversText
              : isDemoTeams
                ? hbhDisplayOvers
                : `${overs} overs`}
          </p>
        </div>

        {/* Center Latest Ball / Animated Cricket Bat Swing Area */}
        <div className="flex flex-col items-center justify-center text-center">
          <span className="text-xs font-medium text-[#68756F]">
            {gifPlaying
              ? "Live update"
              : realDisplay && !realDisplay.hasBallByBall
                ? "Match status"
                : effectiveStatus === "COMPLETED"
                  ? "Final result"
                  : matchState.status === "UPCOMING"
                    ? "Upcoming"
                    : "Latest ball"}
          </span>
          <div className="mt-2 flex h-[80px] w-[100px] items-center justify-center md:h-[110px] md:w-[140px]">
            <AnimatePresence mode="wait">
              {gifPlaying && !gifError ? (
                <motion.img
                  key={`bat-gif-${gifPlayId}`}
                  src={`/animations/cricket-bat-swing.gif?v=${gifPlayId}`}
                  alt="Cricket bat swing animation"
                  onError={() => {
                    setGifError(true);
                    setGifPlaying(false);
                  }}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.18 }}
                  className="h-full w-full object-contain"
                />
              ) : (
                <motion.div
                  key={`${latestOutcomeKey ?? matchState.sequence}-${resolvedOutcome ?? "start"}-${scoreFlash ? "flash" : "idle"}`}
                  initial={{ scale: 0.78, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.88, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 360, damping: 22 }}
                  className={cn(
                    "flex h-14 min-w-16 items-center justify-center rounded-xl border-2 px-4 font-display text-3xl font-extrabold tabular-nums transition-shadow",
                    heroBall.tone,
                    scoreFlash && "ring-4 ring-[#087F5B]/35 shadow-md",
                  )}
                  aria-live="polite"
                >
                  {realDisplay && !realDisplay.hasBallByBall
                    ? matchState.status === "COMPLETED"
                      ? "FT"
                      : matchState.status === "UPCOMING"
                        ? "VS"
                        : matchState.status === "INNINGS_BREAK"
                          ? /stumps|end of day/i.test(realDisplay.statusText ?? "")
                            ? "STUMPS"
                            : "BREAK"
                          : matchState.status === "RAIN_DELAY"
                            ? "DELAY"
                            : "LIVE"
                    : heroBall.display === "—" && realDisplay
                      ? (realDisplay.statusText ?? "").toUpperCase().slice(0, 6)
                      : heroBall.display}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <span
            className={cn(
              "mt-1 text-xs font-semibold transition-colors",
              scoreFlash ? "text-[#087F5B]" : "text-[#18231F]/80",
            )}
          >
            {gifPlaying
              ? "Revealing confirmed update…"
              : realDisplay && !realDisplay.hasBallByBall
                ? realDisplay.statusText
                : isFreshPreStart
                  ? realDisplay
                    ? realDisplay.statusText
                    : "Match starting"
                  : heroBall.caption}
          </span>
          <div className="mt-2 flex items-center gap-3 text-[11px] font-semibold tabular-nums text-[#68756F]">
            {realDisplay ? (
              crr !== null ? (
                <span>CRR {crr.toFixed(2)}</span>
              ) : (
                <span>CRR —</span>
              )
            ) : (
              <span>CRR {crr.toFixed(2)}</span>
            )}
            {rrr !== null && effectiveStatus !== "COMPLETED" && !finalResult && (
              <span className="text-[#087F5B]">RRR {rrr.toFixed(2)}</span>
            )}
            {(realDisplay ? realDisplay.target : matchState.target) !== null &&
              (realDisplay && matchState.format === "TEST"
                ? realDisplay.inningsTabs.length >= 4
                : matchState.innings >= 2) && (
                <span className="text-[#7A5B0B]">
                  Target {realDisplay ? realDisplay.target : matchState.target}
                </span>
              )}
          </div>
        </div>

        {/* Right Team (CPC or Real Away Team) */}
        <div className="flex flex-col items-center text-center">
          <TeamCrest
            code={isDemoTeams ? cpcCode : matchState.bowlingTeam}
            label={realDisplay?.awayShort}
            logoUrl={realDisplay?.awayLogo}
            teamName={realDisplay?.awayName}
            size={56}
          />
          <h2 className="mt-3 text-base font-bold text-[#18231F]">
            {realDisplay ? realDisplay.awayName : isDemoTeams ? "Capital Chargers" : bowl.name}
          </h2>
          <div className="mt-1.5 font-display text-4xl font-extrabold leading-none tabular-nums text-[#18231F]">
            {realDisplay ? (
              realDisplay.awayScoreText
            ) : isDemoTeams ? (
              matchState.battingTeam === "CPC" ? (
                <>
                  <AnimatedNumber value={matchState.totalRuns} />/{matchState.wickets}
                </>
              ) : (
                cpcDisplayScore
              )
            ) : innings1Summary ? (
              `${innings1Summary.runs}/${innings1Summary.wickets}`
            ) : (
              "—"
            )}
          </div>
          <p className="mt-1 text-xs font-medium tabular-nums text-[#68756F]">
            {realDisplay
              ? realDisplay.awayOversText
              : isDemoTeams
                ? cpcDisplayOvers
                : innings1Summary
                  ? `${innings1Summary.overs} overs`
                  : "Yet to bat"}
          </p>
        </div>
      </div>

      {/* Match Context Sub-strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E1E7E3] px-5 py-2.5 text-xs text-[#68756F] sm:px-6">
        <span>
          {matchMeta.venue} · {matchMeta.format} ·{" "}
          {effectiveStatus === "COMPLETED"
            ? "Completed"
            : matchState.status === "UPCOMING"
              ? "Scheduled"
              : isFreshPreStart
                ? "Opening state"
                : realDisplay && realDisplay.inningsTabs.length > 0
                  ? `Innings ${realDisplay.inningsTabs[realDisplay.inningsTabs.length - 1]!.inningNumber}`
                  : `Innings ${matchState.innings}`}
          {toss || matchMeta.toss ? ` · ${toss || matchMeta.toss}` : ""}
        </span>
        {finalResult || effectiveStatus === "COMPLETED" ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4A72C]/40 bg-[#D4A72C]/10 px-3 py-1 font-bold text-[#7A5B0B]">
            <Trophy className="size-3.5" />
            {finalResult ?? "Match Completed"}
          </span>
        ) : rem ? (
          <span className="font-bold tabular-nums text-[#087F5B]">
            Need {rem.runsNeeded} run{rem.runsNeeded === 1 ? "" : "s"} in {rem.ballsRemaining} ball
            {rem.ballsRemaining === 1 ? "" : "s"}
          </span>
        ) : realDisplay?.leadTrailText ? (
          <span className="font-bold tabular-nums text-[#087F5B]">{realDisplay.leadTrailText}</span>
        ) : null}
      </div>

      {/* Latest Delivery Commentary Line */}
      {latestCommentary ? (
        <div className="border-t border-[#E1E7E3] bg-[#F4F7F5]/60 px-5 py-2 text-xs text-[#18231F] sm:px-6">
          <span className="mr-2 font-mono font-bold text-[#087F5B]">{overs} ov</span>
          <span>{latestCommentary}</span>
        </div>
      ) : null}

      {/* 3 Prominent Player Cards: Striker, Non-Striker, Current Bowler */}
      <div className="grid gap-3 border-t border-[#E1E7E3] bg-[#F4F7F5] px-5 py-4 sm:px-6 md:grid-cols-3">
        {[
          { player: striker, onStrike: true, roleLabel: "Striker" },
          { player: nonStriker, onStrike: false, roleLabel: "Non-Striker" },
        ].map(({ player, onStrike, roleLabel }) => {
          const teamCode: "HBH" | "CPC" = matchState.battingTeam === "CPC" ? "CPC" : "HBH";
          return (
            <div
              key={roleLabel}
              className={cn(
                "flex items-center justify-between gap-3 rounded-xl border bg-white px-3.5 py-2.5",
                onStrike ? "border-[#087F5B]/45 ring-1 ring-[#087F5B]/15" : "border-[#E1E7E3]",
              )}
            >
              <div className="flex min-w-0 items-center gap-3">
                <PlayerPortrait
                  name={player?.name ?? roleLabel}
                  team={teamCode}
                  size={42}
                  photoUrl={player ? realDisplay?.playerImages[player.name] : undefined}
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#18231F]">
                    {player ? player.name : "—"}
                    {onStrike && player ? <span className="ml-1 text-[#087F5B]">*</span> : null}
                  </p>
                  <p className="text-[11px] tabular-nums text-[#68756F]">
                    {player
                      ? `4s: ${player.fours} · 6s: ${player.sixes} · SR ${player.balls > 0 ? Math.round((player.runs / player.balls) * 100) : 0}`
                      : roleLabel}
                  </p>
                </div>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                {player ? (
                  <p className="font-display text-2xl font-extrabold leading-none text-[#18231F]">
                    {player.runs}
                    <span className="ml-1 text-xs font-medium text-[#68756F]">
                      ({player.balls})
                    </span>
                  </p>
                ) : realDisplay ? (
                  <p className="text-xs font-semibold text-[#68756F]">—</p>
                ) : (
                  <p className="font-display text-2xl font-extrabold leading-none text-[#18231F]">
                    0<span className="ml-1 text-xs font-medium text-[#68756F]">(0)</span>
                  </p>
                )}
              </div>
            </div>
          );
        })}

        {/* Current Bowler Card */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E1E7E3] bg-white px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <PlayerPortrait
              name={bowler?.name ?? "Bowler"}
              team={matchState.bowlingTeam === "HBH" ? "HBH" : "CPC"}
              size={42}
              photoUrl={bowler ? realDisplay?.playerImages[bowler.name] : undefined}
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#18231F]">
                {bowler ? bowler.name : "—"}
              </p>
              <p className="text-[11px] tabular-nums text-[#68756F]">
                {bowler
                  ? `M ${bowler.maidens} · Econ ${bowler.legalBalls > 0 ? ((bowler.runs / bowler.legalBalls) * 6).toFixed(2) : "0.00"}`
                  : realDisplay
                    ? "Stats unavailable"
                    : "Current Bowler"}
              </p>
            </div>
          </div>
          <div className="shrink-0 text-right tabular-nums">
            {bowler ? (
              <>
                <p className="font-display text-2xl font-extrabold leading-none text-[#173D32]">
                  {`${bowler.wickets}-${bowler.runs}`}
                </p>
                <p className="mt-0.5 text-[11px] text-[#68756F]">
                  ({formatOvers(bowler.legalBalls)} ov)
                </p>
              </>
            ) : realDisplay ? (
              <p className="text-xs font-semibold text-[#68756F]">—</p>
            ) : (
              <>
                <p className="font-display text-2xl font-extrabold leading-none text-[#173D32]">
                  0-0
                </p>
                <p className="mt-0.5 text-[11px] text-[#68756F]">(0.0 ov)</p>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Partnership, Last Wicket & Recent Overs Ball Rail */}
      <div className="flex flex-col gap-3 border-t border-[#E1E7E3] bg-white px-5 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs tabular-nums">
          {activePartnership ? (
            <span>
              <span className="text-[#68756F]">Partnership: </span>
              <strong className="font-bold text-[#18231F]">
                {activePartnership.runs}({activePartnership.balls})
              </strong>
            </span>
          ) : null}
          {activeLastWicket ? (
            <span>
              <span className="text-[#68756F]">Last Wkt: </span>
              <strong className="font-bold text-[#C83C49]">{activeLastWicket.batter}</strong>
              <span className="text-[#68756F]">
                {" "}
                {activeLastWicket.score} ({activeLastWicket.over})
              </span>
            </span>
          ) : realDisplay ? (
            <span className="text-[#68756F]">
              {realDisplay.delayedMessage ??
                (realDisplay.stale
                  ? "Updates delayed — showing last confirmed score"
                  : realDisplay.statusText)}
            </span>
          ) : (
            <span className="text-[#68756F]">No wickets fallen yet</span>
          )}
        </div>

        <div className="no-scrollbar flex items-center gap-2.5 overflow-x-auto pb-0.5">
          <span className="shrink-0 text-[11px] font-extrabold uppercase tracking-wider text-[#173D32]">
            OVERS
          </span>
          {fallbackRecentOvers.length === 0 ? (
            <span className="text-xs text-[#68756F]">
              {realDisplay ? "No ball-by-ball published yet" : "Waiting for first delivery…"}
            </span>
          ) : (
            fallbackRecentOvers.slice(-4).map((ov, ovIdx, ovArr) => {
              const wicketsInOv = ov.wickets ?? ov.balls.filter((b) => b.outcome === "W").length;
              const extrasInOv =
                ov.extras ??
                ov.balls.filter(
                  (b) =>
                    b.outcome === "WD" ||
                    b.outcome === "NB" ||
                    b.outcome === "B" ||
                    b.outcome === "LB",
                ).length;
              const spansInnings = new Set(ovArr.map((x) => x.innings ?? 1)).size > 1;
              const overBadge =
                spansInnings && ov.innings ? `I${ov.innings}·O${ov.over}` : `O${ov.over}`;
              return (
                <div
                  key={`ov-${ov.innings ?? 0}-${ov.over}-${ovIdx}`}
                  className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[#E1E7E3] bg-[#F4F7F5] px-2.5 py-1"
                >
                  <span className="mr-0.5 text-[11px] font-bold tabular-nums text-[#68756F]">
                    {overBadge}
                  </span>
                  {ov.summaryOnly && ov.balls.length === 0 ? (
                    <span className="text-[10px] font-medium text-[#68756F]">summary</span>
                  ) : (
                    <AnimatePresence initial={false}>
                      {ov.balls.map((b, idx) => {
                        const label =
                          b.displayOutcome ??
                          (b.outcome === "dot" || b.outcome === "0" ? "0" : b.outcome);
                        return (
                          <motion.span
                            key={`${ov.innings ?? 0}-${ov.over}-${idx}-${b.overLabel}-${label}`}
                            initial={{ scale: 0.6, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: 0.16 }}
                            className={cn(
                              "inline-flex h-6 min-w-6 items-center justify-center rounded-full border px-1 text-[11px] font-bold tabular-nums",
                              ballCircleClass(b.outcome),
                            )}
                            title={`${b.overLabel}: ${label}${!b.isLegal ? " (extra, re-bowled)" : ""}`}
                          >
                            {label}
                          </motion.span>
                        );
                      })}
                    </AnimatePresence>
                  )}
                  <span className="ml-0.5 rounded border border-[#E1E7E3] bg-white px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#173D32]">
                    {ov.runs}r{wicketsInOv > 0 ? ` · ${wicketsInOv}w` : ""}
                    {extrasInOv > 0 ? ` · ${extrasInOv}ex` : ""}
                  </span>
                </div>
              );
            })
          )}
          {onAllOversClick ? (
            <button
              type="button"
              onClick={onAllOversClick}
              aria-label="Open All Overs tracker"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#087F5B]/35 bg-[#087F5B]/8 px-2.5 py-1.5 text-[11px] font-bold text-[#087F5B] transition-colors hover:bg-[#087F5B] hover:text-white"
            >
              <span aria-hidden="true">•••</span>
              <span>All Overs</span>
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
