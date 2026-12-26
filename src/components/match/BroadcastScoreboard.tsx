import { AnimatePresence, motion } from "framer-motion";
import { Eye, Shield } from "lucide-react";

import { AnimatedNumber } from "@/components/site/primitives";
import { TeamCrest } from "@/components/site/TeamCrest";
import { Button } from "@/components/ui/button";
import {
  calculateRequiredRunRate,
  calculateRunRate,
  formatOvers,
  getRemainingInfo,
} from "@/lib/cricket-engine";
import { teams } from "@/lib/demo-data";
import { cn } from "@/lib/utils";
import type { EngineMatchState, MatchInfo } from "@/types/cricket";

interface BroadcastScoreboardProps {
  matchMeta: MatchInfo;
  matchState: EngineMatchState;
  isMasked: boolean;
  onReveal: () => void;
  connectionLabel: string;
}

function ballStyle(val: string) {
  if (val === "W") return "bg-live text-white border-live/70";
  if (val === "6") return "bg-pitch text-pitch-foreground border-pitch/70";
  if (val === "4") return "bg-primary text-primary-foreground border-primary/70";
  if (val === "WD" || val === "NB") return "bg-gold/20 text-gold border-gold/40";
  return "bg-secondary/90 text-foreground/90 border-border";
}

export function BroadcastScoreboard({
  matchMeta,
  matchState,
  isMasked,
  onReveal,
  connectionLabel,
}: BroadcastScoreboardProps) {
  const bat = teams[matchState.battingTeam];
  const bowl = teams[matchState.bowlingTeam];
  const overs = formatOvers(matchState.legalBalls);
  const crr = calculateRunRate(matchState.totalRuns, matchState.legalBalls);
  const rrr = calculateRequiredRunRate(
    matchState.target,
    matchState.totalRuns,
    matchState.legalBalls,
    matchState.maxOvers,
  );
  const rem = getRemainingInfo(
    matchState.target,
    matchState.totalRuns,
    matchState.legalBalls,
    matchState.maxOvers,
  );

  const striker = matchState.batters[matchState.striker];
  const nonStriker = matchState.batters[matchState.nonStriker];
  const bowler = matchState.bowlers[matchState.currentBowler];

  if (isMasked) {
    return (
      <div className="ott-panel flex flex-wrap items-center justify-between gap-4 rounded-xl border-gold/30 px-5 py-3.5">
        <div className="flex items-center gap-3">
          <Shield className="size-5 text-gold" />
          <div>
            <p className="text-sm font-semibold text-gold">Spoiler Shield Active</p>
            <p className="text-xs text-muted-foreground">
              {matchMeta.series} · Live scores hidden
            </p>
          </div>
        </div>
        <Button size="sm" variant="glass" onClick={onReveal}>
          <Eye className="size-4" />
          Reveal Score
        </Button>
      </div>
    );
  }

  return (
    <div className="ott-panel overflow-hidden rounded-2xl">
      {/* Top Broadcast Strip */}
      <div className="flex flex-wrap items-center justify-between gap-5 px-5 py-4 sm:px-6">
        {/* Teams & Score */}
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex items-center gap-3.5">
            <TeamCrest code={bat.code} size="md" />
            <div>
              <div className="flex items-baseline gap-2.5">
                <span className="font-sans text-lg font-bold tracking-tight text-foreground">
                  {bat.code}
                </span>
                <motion.span
                  key={`${matchState.totalRuns}-${matchState.wickets}`}
                  initial={{ opacity: 0.5, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22 }}
                  className="font-score text-4xl font-bold leading-none tabular-nums text-foreground"
                >
                  <AnimatedNumber value={matchState.totalRuns} />/{matchState.wickets}
                </motion.span>
                <span className="text-sm font-medium tabular-nums text-muted-foreground">
                  ({overs} ov)
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                vs {bowl.name}
                {matchMeta.homeScore && matchMeta.home !== bat.code
                  ? ` · ${matchMeta.homeScore}`
                  : ""}
                <span className="mx-1.5" aria-hidden="true">·</span>
                Innings {matchState.innings}
              </p>
            </div>
          </div>

          <div className="hidden h-9 w-px bg-border sm:block" aria-hidden="true" />

          {/* Rates */}
          <div className="flex items-center gap-5 text-sm tabular-nums">
            <div>
              <p className="text-xs text-muted-foreground">CRR</p>
              <p className="font-bold text-foreground">{crr.toFixed(2)}</p>
            </div>
            {rrr !== null ? (
              <div>
                <p className="text-xs text-muted-foreground">RRR</p>
                <p className="font-bold text-primary-glow">{rrr.toFixed(2)}</p>
              </div>
            ) : null}
            {matchState.target ? (
              <div>
                <p className="text-xs text-muted-foreground">Target</p>
                <p className="font-bold text-gold">{matchState.target}</p>
              </div>
            ) : null}
          </div>
        </div>

        {/* Status & Recent Balls */}
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex items-center gap-1.5">
            <AnimatePresence initial={false}>
              {matchState.currentOverBalls.slice(-6).map((b, i) => (
                <motion.span
                  key={`${matchState.legalBalls}-${i}-${b}`}
                  initial={{ scale: 0.75, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.75, opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className={cn(
                    "inline-flex size-7 items-center justify-center rounded-full border text-xs font-bold tabular-nums",
                    ballStyle(b),
                  )}
                >
                  {b === "dot" ? "·" : b}
                </motion.span>
              ))}
            </AnimatePresence>
          </div>
          <div className="text-right text-sm">
            <p className="font-semibold text-foreground">
              {matchMeta.status === "LIVE" ? (
                <span className="inline-flex items-center gap-1.5 text-live">
                  <span className="live-dot" aria-hidden="true" />
                  Demo Live
                </span>
              ) : (
                matchMeta.status.replace("_", " ")
              )}
            </p>
            <p className="text-xs text-muted-foreground">{connectionLabel}</p>
          </div>
        </div>
      </div>

      {/* Bottom Crease Strip */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-border/70 bg-surface-elevated/70 px-5 py-2.5 text-[0.8125rem] sm:px-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 tabular-nums">
          {striker ? (
            <span className="text-foreground">
              <strong className="font-semibold text-primary-glow">{striker.name}*</strong>{" "}
              <span className="font-bold">{striker.runs}</span>
              <span className="text-muted-foreground">({striker.balls})</span>
            </span>
          ) : null}
          {nonStriker ? (
            <span className="text-foreground/85">
              <span>{nonStriker.name}</span>{" "}
              <span className="font-semibold">{nonStriker.runs}</span>
              <span className="text-muted-foreground">({nonStriker.balls})</span>
            </span>
          ) : null}
          {bowler ? (
            <span className="text-muted-foreground">
              Bowling: <strong className="font-semibold text-foreground">{bowler.name}</strong>{" "}
              {bowler.wickets}-{bowler.runs} ({formatOvers(bowler.legalBalls)})
            </span>
          ) : null}
        </div>
        {rem ? (
          <p className="font-semibold text-pitch tabular-nums">
            Need {rem.runsNeeded} off {rem.ballsRemaining} balls
          </p>
        ) : (
          <p className="text-muted-foreground">{matchMeta.statusNote}</p>
        )}
      </div>
    </div>
  );
}
