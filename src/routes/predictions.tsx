import { createFileRoute } from "@tanstack/react-router";
import { Lock, Timer, Trophy } from "lucide-react";
import { useEffect, useState } from "react";

import { DemoBadge, SectionHeading } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { ApiError, hackathonApi, isBackendConfigured } from "@/lib/api";
import { formatOvers, PREDICTION_BUCKETS } from "@/lib/cricket-engine";
import { cn } from "@/lib/utils";
import type { PredictionBucket } from "@/types/cricket";

export const Route = createFileRoute("/predictions")({
  head: () => ({
    meta: [
      { title: "Predictions | KRIKBUZZ LIVE" },
      {
        name: "description",
        content:
          "Predict total runs in the next over (0-5, 6-10, 11+). Exact 10 pts, adjacent 3 pts, far 0 pts.",
      },
    ],
  }),
  component: PredictionsPage,
});

function PredictionsPage() {
  const { matchState, predictions, submitPrediction, settlePrediction } = useKrikbuzz();
  const nextOver = Math.floor(matchState.legalBalls / 6) + 2;
  const [selected, setSelected] = useState<PredictionBucket | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(45);

  useEffect(() => {
    const id = window.setInterval(() => setCountdown((c) => (c > 0 ? c - 1 : 45)), 1000);
    return () => window.clearInterval(id);
  }, []);

  const currentPick = predictions.find((p) => p.matchId === "m1" && p.over === nextOver);

  const backendReady = isBackendConfigured();

  async function handleLock() {
    if (!selected) return;
    if (backendReady) {
      try {
        await hackathonApi.predict("demo", {
          innings: matchState.innings,
          over: nextOver,
          bucket: selected,
        });
        const local = submitPrediction(nextOver, selected);
        setFeedback(`Locked on server: ${selected} runs for Over ${nextOver}. (${local.message})`);
        return;
      } catch (err) {
        if (err instanceof ApiError) {
          if (err.status === 401) {
            setFeedback("Sign in first to lock a server-verified prediction.");
            return;
          }
          if (err.status === 409) {
            setFeedback("You already locked a prediction for this over on the server.");
            return;
          }
          if (err.status === 422) {
            setFeedback(`Server rejected prediction: ${err.message}`);
            return;
          }
        }
      }
    }
    const res = submitPrediction(nextOver, selected);
    setFeedback(res.message);
  }

  return (
    <div className="shell py-10 sm:py-14 space-y-8">
      <SectionHeading
        eyebrow="Prediction Engine"
        title="Predict the Next Over"
        text="Pick exactly one bucket before the over starts: 0–5 runs, 6–10 runs, or 11+ runs. Exact = 10 pts, Adjacent = 3 pts, Incorrect = 0 pts."
        action={
          <DemoBadge label={backendReady ? "Backend-connected scoring" : "Demo scoring engine"} />
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="glass rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs uppercase tracking-widest text-pitch">
                Upcoming Over {nextOver}
              </p>
              <h2 className="font-display text-3xl font-bold uppercase">
                {matchState.striker} vs {matchState.currentBowler}
              </h2>
              <p className="text-xs text-muted-foreground">
                Current score: {matchState.totalRuns}/{matchState.wickets} (
                {formatOvers(matchState.legalBalls)} ov)
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-semibold text-gold tabular-nums">
              <Timer className="size-3.5" />
              Locks in {countdown}s
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {PREDICTION_BUCKETS.map((bucket) => {
              const active = currentPick ? currentPick.bucket === bucket : selected === bucket;
              return (
                <button
                  key={bucket}
                  type="button"
                  disabled={Boolean(currentPick)}
                  onClick={() => setSelected(bucket)}
                  aria-pressed={active}
                  className={cn(
                    "rounded-2xl border p-5 text-center transition-all",
                    active
                      ? "border-pitch bg-pitch/15 shadow-glow"
                      : "bg-background/50 hover:border-primary/60",
                    currentPick && !active && "opacity-50",
                  )}
                >
                  <p className="font-display text-4xl font-bold">{bucket}</p>
                  <p className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">
                    Runs
                  </p>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {currentPick ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-pitch">
                  <Lock className="size-4" />
                  Locked: {currentPick.bucket} runs for over {nextOver}
                </span>
                {currentPick.actualRuns === undefined ? (
                  <Button variant="glass" size="sm" onClick={() => settlePrediction(nextOver, 8)}>
                    Simulate Over Result (8 runs)
                  </Button>
                ) : (
                  <span className="rounded-full bg-primary/20 px-3 py-1 text-xs font-semibold text-primary-glow">
                    Actual: {currentPick.actualRuns} ({currentPick.actualBucket}) · +
                    {currentPick.pointsAwarded} pts
                  </span>
                )}
              </div>
            ) : (
              <Button variant="hero" onClick={handleLock} disabled={!selected}>
                <Lock className="size-4" />
                Lock Prediction
              </Button>
            )}
            {feedback ? <p className="text-xs text-muted-foreground">{feedback}</p> : null}
          </div>
        </section>

        <section className="glass rounded-3xl p-5 sm:p-6 space-y-3">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase">
            <Trophy className="size-5 text-gold" />
            Scoring Rules
          </h2>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li className="rounded-xl bg-background/50 p-3">
              <strong className="text-pitch">Exact Bucket: 10 points</strong>
              <br />
              e.g., Pick 6–10, Actual 8 runs.
            </li>
            <li className="rounded-xl bg-background/50 p-3">
              <strong className="text-gold">Adjacent Bucket: 3 points</strong>
              <br />
              e.g., Pick 0–5 or 11+, Actual 8 runs.
            </li>
            <li className="rounded-xl bg-background/50 p-3">
              <strong className="text-live">Non-adjacent: 0 points</strong>
              <br />
              e.g., Pick 0–5, Actual 12 runs.
            </li>
          </ul>
          <p className="text-[0.65rem] text-muted-foreground">
            In production, predictions lock server-side at over start and outcomes are calculated
            exclusively by the backend. No real-money wagering.
          </p>
        </section>
      </div>

      <section className="glass overflow-x-auto rounded-3xl p-5 sm:p-6">
        <h2 className="mb-4 font-display text-2xl font-bold uppercase">Prediction History</h2>
        <table className="w-full min-w-[34rem] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="pb-2">Match</th>
              <th className="pb-2">Over</th>
              <th className="pb-2">Your Pick</th>
              <th className="pb-2">Actual</th>
              <th className="pb-2">Status</th>
              <th className="pb-2 text-right">Points</th>
            </tr>
          </thead>
          <tbody>
            {predictions.map((p) => (
              <tr key={p.id} className="border-t">
                <td className="py-2.5 font-semibold">{p.matchLabel}</td>
                <td className="py-2.5 tabular-nums">{p.over}</td>
                <td className="py-2.5 font-semibold text-primary-glow">{p.bucket}</td>
                <td className="py-2.5 tabular-nums">
                  {p.actualRuns !== undefined ? `${p.actualRuns} (${p.actualBucket})` : "Pending"}
                </td>
                <td className="py-2.5">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[0.65rem] font-semibold uppercase",
                      p.status === "CORRECT" && "bg-pitch/20 text-pitch",
                      p.status === "ADJACENT" && "bg-gold/20 text-gold",
                      p.status === "INCORRECT" && "bg-live/20 text-live",
                      p.status === "LOCKED" && "bg-primary/20 text-primary-glow",
                    )}
                  >
                    {p.status}
                  </span>
                </td>
                <td className="py-2.5 text-right font-display text-xl font-bold tabular-nums">
                  {p.pointsAwarded !== undefined ? `+${p.pointsAwarded}` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
