import { AnimatePresence, motion } from "framer-motion";
import { CheckCheck, FastForward, History, PlayCircle, Sparkles, X } from "lucide-react";
import { useState } from "react";

import { BallChip, DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { formatOvers } from "@/lib/cricket-engine";
import { teams } from "@/lib/demo-data";
import { cn } from "@/lib/utils";

type Mode = "summary" | "balls" | "ai";

export function CatchUpPanel() {
  const {
    catchUpOpen,
    setCatchUpOpen,
    missedDeliveries,
    connectionStatus,
    matchState,
    replayMissedBalls,
    jumpToLatestBall,
    markCatchUpRead,
    preferences,
  } = useKrikbuzz();
  const [mode, setMode] = useState<Mode>("summary");
  const [replaying, setReplaying] = useState(false);

  const runs = missedDeliveries.reduce((sum, e) => sum + e.runsOffBat + e.extras, 0);
  const boundaries = missedDeliveries.filter(
    (e) => e.runsOffBat === 4 || e.runsOffBat === 6,
  ).length;
  const wickets = missedDeliveries.filter((e) => e.isWicket).length;
  const hidden = preferences.spoiler.enabled && preferences.spoiler.hideSummaries;

  async function handleReplay() {
    setReplaying(true);
    await replayMissedBalls();
    setReplaying(false);
    setCatchUpOpen(false);
  }

  return (
    <AnimatePresence>
      {catchUpOpen ? (
        <div
          className="fixed inset-0 z-[65] flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Never Miss a Ball catch-up"
        >
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.97 }}
            className="glass-strong flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border sm:rounded-3xl"
          >
            <header className="flex items-start justify-between gap-3 border-b p-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-pitch">
                    <History className="size-3.5" />
                    Never Miss a Ball
                  </span>
                  <DemoBadge label={`Status: ${connectionStatus}`} />
                </div>
                <h2 className="mt-1 font-display text-3xl font-bold uppercase leading-none">
                  You were away. Here&apos;s what happened.
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Sequence #{matchState.sequence} · {missedDeliveries.length} missed deliver
                  {missedDeliveries.length === 1 ? "y" : "ies"} queued in ascending order
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setCatchUpOpen(false)}
                aria-label="Close catch-up"
              >
                <X className="size-4" />
              </Button>
            </header>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {hidden ? (
                <div className="rounded-2xl border border-gold/40 bg-gold/10 p-4 text-sm text-gold">
                  Spoiler Shield is hiding the catch-up summary. Disable Spoiler Shield in Settings
                  or click Reveal inside Match Centre to view outcomes.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl bg-background/60 p-3 text-center">
                      <p className="font-display text-3xl font-bold text-primary-glow">
                        {missedDeliveries.length}
                      </p>
                      <p className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">
                        Missed Balls
                      </p>
                    </div>
                    <div className="rounded-xl bg-background/60 p-3 text-center">
                      <p className="font-display text-3xl font-bold text-pitch">{runs}</p>
                      <p className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">
                        Runs
                      </p>
                    </div>
                    <div className="rounded-xl bg-background/60 p-3 text-center">
                      <p className="font-display text-3xl font-bold text-gold">{boundaries}</p>
                      <p className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">
                        Boundaries
                      </p>
                    </div>
                    <div className="hidden rounded-xl bg-background/60 p-3 text-center sm:block">
                      <p className="font-display text-3xl font-bold text-live">{wickets}</p>
                      <p className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">
                        Wickets
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-2 rounded-full bg-background/60 p-1">
                    {(
                      [
                        { id: "summary", label: "Quick Summary" },
                        { id: "balls", label: "Ball-by-Ball" },
                        { id: "ai", label: "AI Recap" },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setMode(tab.id)}
                        className={cn(
                          "flex-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                          mode === tab.id
                            ? "bg-brand text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {mode === "summary" ? (
                    <div className="rounded-2xl bg-secondary/50 p-4 text-sm leading-relaxed">
                      <p className="font-semibold">
                        Current state before replay: {teams[matchState.battingTeam].name}{" "}
                        {matchState.totalRuns}/{matchState.wickets} (
                        {formatOvers(matchState.legalBalls)} ov)
                      </p>
                      <p className="mt-2 text-muted-foreground">
                        While you were away, {runs} runs were scored across{" "}
                        {missedDeliveries.length} deliveries with {boundaries} boundary shot(s) and{" "}
                        {wickets} wicket(s). Replaying will advance your sequence safely without
                        duplicates or skipped balls.
                      </p>
                    </div>
                  ) : null}

                  {mode === "balls" ? (
                    <ol className="space-y-2">
                      {missedDeliveries.map((d) => (
                        <li
                          key={d.eventId}
                          className={cn(
                            "flex items-start gap-3 rounded-xl border p-3 text-sm",
                            d.isWicket
                              ? "border-live/50 bg-live/10"
                              : d.runsOffBat >= 4
                                ? "border-primary/40 bg-primary/10"
                                : "bg-secondary/40",
                          )}
                        >
                          <div className="flex flex-col items-center gap-1">
                            <BallChip value={d.outcome === "dot" ? "0" : d.outcome} />
                            <span className="text-[0.65rem] tabular-nums text-muted-foreground">
                              {d.overLabel}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold">
                              {d.bowler} to {d.batter} ·{" "}
                              {d.isWicket ? "WICKET" : `${d.runsOffBat + d.extras} run(s)`}
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground">{d.commentary}</p>
                            <p className="mt-1 text-[0.65rem] text-muted-foreground">
                              Seq #{d.sequence} · {d.speedKmh ?? 138} km/h
                            </p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  ) : null}

                  {mode === "ai" ? (
                    <div className="space-y-2 rounded-2xl border border-primary/30 bg-primary/10 p-4 text-sm">
                      <p className="flex items-center gap-2 font-semibold text-primary-glow">
                        <Sparkles className="size-4" />
                        Grounded AI Catch-Up Recap (Demo)
                      </p>
                      <p className="text-foreground/90">
                        Momentum swung sharply toward the batting side during the missed stretch:{" "}
                        {runs} runs came off {missedDeliveries.length} balls ({boundaries}{" "}
                        boundaries, {wickets} wicket(s)). Replaying now updates the deterministic
                        scoreboard through sequence #
                        {missedDeliveries[missedDeliveries.length - 1]?.sequence ??
                          matchState.sequence}
                        .
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Summary derived directly from queued event payloads — no invented facts.
                      </p>
                    </div>
                  ) : null}
                </>
              )}
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-2 border-t bg-background/50 p-4">
              <Button variant="ghost" size="sm" onClick={markCatchUpRead}>
                <CheckCheck className="size-4" />
                Mark as read
              </Button>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="glass"
                  size="sm"
                  onClick={() => void handleReplay()}
                  disabled={replaying || missedDeliveries.length === 0}
                >
                  <PlayCircle className="size-4" />
                  {replaying ? "Replaying..." : "Replay missed events"}
                </Button>
                <Button
                  variant="hero"
                  size="sm"
                  onClick={jumpToLatestBall}
                  disabled={replaying || missedDeliveries.length === 0}
                >
                  <FastForward className="size-4" />
                  Jump to latest
                </Button>
              </div>
            </footer>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
