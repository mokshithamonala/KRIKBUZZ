import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Gamepad2, Pause, Play, RotateCcw, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { BallChip, DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { ApiError, hackathonApi, isBackendConfigured } from "@/lib/api";
import { formatOvers, getDeliveryOutcome, type DeliveryInput } from "@/lib/cricket-engine";
import { teams } from "@/lib/demo-data";
import { cn } from "@/lib/utils";
import type { DismissalType, ExtraType } from "@/types/cricket";

export const Route = createFileRoute("/admin/simulator")({
  component: AdminSimulatorPage,
});

const KEYPAD: {
  key: string;
  label: string;
  tone: string;
  patch: Partial<DeliveryInput>;
}[] = [
  {
    key: "0",
    label: "0",
    tone: "border-border bg-surface-elevated text-foreground hover:border-primary",
    patch: {
      runsOffBat: 0,
      extras: 0,
      extraType: "none",
      isWicket: false,
      commentary: "Tight length ball, defended back to the bowler.",
    },
  },
  {
    key: "1",
    label: "1",
    tone: "border-border bg-surface-elevated text-foreground hover:border-primary",
    patch: {
      runsOffBat: 1,
      extras: 0,
      extraType: "none",
      isWicket: false,
      commentary: "Tapped into the gap for a brisk single.",
    },
  },
  {
    key: "2",
    label: "2",
    tone: "border-border bg-surface-elevated text-foreground hover:border-primary",
    patch: {
      runsOffBat: 2,
      extras: 0,
      extraType: "none",
      isWicket: false,
      commentary: "Driven deep into the outfield, batters sprint back for two.",
    },
  },
  {
    key: "3",
    label: "3",
    tone: "border-border bg-surface-elevated text-foreground hover:border-primary",
    patch: {
      runsOffBat: 3,
      extras: 0,
      extraType: "none",
      isWicket: false,
      commentary: "Timed well into the deep pocket, three runs taken.",
    },
  },
  {
    key: "4",
    label: "4",
    tone: "border-primary/60 bg-primary/15 text-primary-glow hover:bg-primary/25",
    patch: {
      runsOffBat: 4,
      extras: 0,
      extraType: "none",
      isWicket: false,
      commentary: "FOUR! Timed crisply through extra cover to the rope!",
    },
  },
  {
    key: "6",
    label: "6",
    tone: "border-pitch/60 bg-pitch/15 text-pitch hover:bg-pitch/25",
    patch: {
      runsOffBat: 6,
      extras: 0,
      extraType: "none",
      isWicket: false,
      commentary: "SIX! Launched cleanly over deep midwicket into the crowd!",
    },
  },
  {
    key: "W",
    label: "W",
    tone: "border-live/60 bg-live/15 text-live hover:bg-live/25",
    patch: {
      runsOffBat: 0,
      extras: 0,
      extraType: "none",
      isWicket: true,
      dismissalType: "caught",
      commentary: "OUT! Lofted straight to long-on, massive breakthrough!",
    },
  },
  {
    key: "WD",
    label: "WD",
    tone: "border-gold/50 bg-gold/12 text-gold hover:bg-gold/22",
    patch: {
      runsOffBat: 0,
      extras: 1,
      extraType: "wide",
      isWicket: false,
      commentary: "Wide called — straying down the leg side.",
    },
  },
  {
    key: "NB",
    label: "NB",
    tone: "border-purple/50 bg-purple/12 text-purple hover:bg-purple/22",
    patch: {
      runsOffBat: 1,
      extras: 1,
      extraType: "no-ball",
      isWicket: false,
      commentary: "No-ball for overstepping! Free hit coming up.",
    },
  },
];

function AdminSimulatorPage() {
  const { matchState, applySimulatorDelivery, resetDemoMatch } = useKrikbuzz();

  const [runsOffBat, setRunsOffBat] = useState(4);
  const [extras, setExtras] = useState(0);
  const [extraType, setExtraType] = useState<ExtraType>("none");
  const [isWicket, setIsWicket] = useState(false);
  const [dismissalType, setDismissalType] = useState<DismissalType>("caught");
  const [nextBatter, setNextBatter] = useState("Kiran Nair");
  const [commentary, setCommentary] = useState("FOUR! Driven cleanly past point for a boundary!");
  const [autoPlay, setAutoPlay] = useState(false);
  const [speedMs, setSpeedMs] = useState(3000);
  const backendReady = isBackendConfigured();

  const previewOutcome = getDeliveryOutcome({
    runsOffBat,
    extras,
    extraType,
    isWicket,
  });

  const emitDelivery = async () => {
    const input: DeliveryInput = {
      runsOffBat,
      extras,
      extraType,
      isWicket,
      ...(isWicket ? { dismissalType, nextBatter: nextBatter.trim() || "New Batter" } : {}),
      commentary: commentary.trim() || `Delivery recorded: ${previewOutcome}`,
      line: isWicket ? "off" : runsOffBat >= 4 ? "wide-off" : "middle",
      length: runsOffBat === 6 ? "full" : "good",
      timestamp: new Date().toISOString(),
    };
    if (backendReady) {
      try {
        const remote = await hackathonApi.simulate("demo", {
          runsOffBat,
          extras,
          extraType,
          isWicket,
          ...(isWicket ? { dismissalType } : {}),
          ...(input.commentary ? { commentary: input.commentary } : {}),
        });
        applySimulatorDelivery(input);
        toast.success(
          `Server broadcasted ${remote.overLabel} · ${remote.outcome} (Seq #${remote.seq})`,
        );
        return;
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          toast.error(
            "Admin sign-in required to emit server deliveries (HTTP " + err.status + ").",
          );
          return;
        }
      }
    }
    const emitted = applySimulatorDelivery(input);
    toast.success(
      `Broadcasted ${emitted.overLabel} · ${emitted.outcome.toUpperCase()} (Seq #${emitted.sequence})`,
    );
  };

  useEffect(() => {
    if (!autoPlay) return;
    const id = window.setInterval(() => {
      const options: DeliveryInput[] = [
        {
          runsOffBat: 0,
          extras: 0,
          extraType: "none",
          isWicket: false,
          commentary: "Dot ball! Excellent yorker.",
        },
        {
          runsOffBat: 1,
          extras: 0,
          extraType: "none",
          isWicket: false,
          commentary: "Single to long-on, strike rotated.",
        },
        {
          runsOffBat: 2,
          extras: 0,
          extraType: "none",
          isWicket: false,
          commentary: "Two runs clipped through square leg.",
        },
        {
          runsOffBat: 4,
          extras: 0,
          extraType: "none",
          isWicket: false,
          commentary: "FOUR! Crisp drive pierces the infield!",
        },
        {
          runsOffBat: 6,
          extras: 0,
          extraType: "none",
          isWicket: false,
          commentary: "SIX! High and handsome over cow corner!",
        },
      ];
      const pick = options[Math.floor(Math.random() * options.length)]!;
      applySimulatorDelivery({ ...pick, timestamp: new Date().toISOString() });
    }, speedMs);
    return () => window.clearInterval(id);
  }, [applySimulatorDelivery, autoPlay, speedMs]);

  return (
    <div className="space-y-6">
      {/* Live Match Header Bar */}
      <div className="ott-panel rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-pitch">
              Demo Match Broadcast Control
            </p>
            <h2 className="mt-1 font-score text-4xl font-bold leading-none tabular-nums sm:text-5xl">
              {teams[matchState.battingTeam].code} {matchState.totalRuns}/{matchState.wickets}{" "}
              <span className="font-sans text-xl font-medium text-muted-foreground">
                ({formatOvers(matchState.legalBalls)} ov)
              </span>
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Striker: <strong className="text-foreground">{matchState.striker}</strong> ·
              Non-striker: {matchState.nonStriker} · Bowler:{" "}
              <strong className="text-foreground">{matchState.currentBowler}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <DemoBadge label={`Seq #${matchState.sequence}`} />
            <Button asChild variant="glass" size="sm">
              <Link to="/match-centre">
                Open Match Centre <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Current Over
          </span>
          {matchState.currentOverBalls.length === 0 ? (
            <span className="text-sm text-muted-foreground">New over ready</span>
          ) : (
            matchState.currentOverBalls.map((b, i) => <BallChip key={`${b}-${i}`} value={b} />)
          )}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(22rem,1fr)]">
        {/* Broadcast Scoring Keypad */}
        <div className="ott-panel space-y-6 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 text-xl font-bold tracking-tight">
              <Gamepad2 className="size-5 text-primary" /> Delivery Keypad
            </h3>
            <div className="flex items-center gap-2.5">
              <Button
                variant={autoPlay ? "destructive" : "glass"}
                size="sm"
                onClick={() => setAutoPlay((v) => !v)}
              >
                {autoPlay ? <Pause className="size-4" /> : <Play className="size-4" />}
                {autoPlay ? "Pause Auto-Play" : "Auto-Play"}
              </Button>
              <select
                aria-label="Auto-play interval"
                value={speedMs}
                onChange={(e) => setSpeedMs(Number(e.target.value))}
                className="h-9 rounded-lg border border-border bg-surface-elevated px-3 text-xs font-medium"
              >
                <option value={1500}>Fast (1.5s)</option>
                <option value={2600}>Normal (2.6s)</option>
                <option value={4500}>Slow (4.5s)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-9">
            {KEYPAD.map((btn) => (
              <button
                key={btn.key}
                type="button"
                onClick={() => {
                  if (btn.patch.runsOffBat !== undefined) setRunsOffBat(btn.patch.runsOffBat);
                  if (btn.patch.extras !== undefined) setExtras(btn.patch.extras);
                  if (btn.patch.extraType) setExtraType(btn.patch.extraType);
                  if (btn.patch.isWicket !== undefined) setIsWicket(btn.patch.isWicket);
                  if (btn.patch.dismissalType) setDismissalType(btn.patch.dismissalType);
                  if (btn.patch.commentary) setCommentary(btn.patch.commentary);
                }}
                className={cn(
                  "flex h-14 items-center justify-center rounded-xl border font-score text-2xl font-bold transition-colors",
                  btn.tone,
                )}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="sim-runs">Runs off bat</Label>
              <Input
                id="sim-runs"
                type="number"
                min={0}
                max={6}
                value={runsOffBat}
                onChange={(e) => setRunsOffBat(Number(e.target.value) || 0)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sim-extra">Extra type</Label>
              <select
                id="sim-extra"
                value={extraType}
                onChange={(e) => {
                  const v = e.target.value as ExtraType;
                  setExtraType(v);
                  setExtras(v === "none" ? 0 : Math.max(1, extras));
                }}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="none">None (Legal)</option>
                <option value="wide">Wide (Illegal)</option>
                <option value="no-ball">No-ball (Illegal)</option>
                <option value="bye">Bye (Legal)</option>
                <option value="leg-bye">Leg-bye (Legal)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sim-extras-n">Extra runs</Label>
              <Input
                id="sim-extras-n"
                type="number"
                min={0}
                max={5}
                value={extras}
                onChange={(e) => setExtras(Number(e.target.value) || 0)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={isWicket}
                onChange={(e) => setIsWicket(e.target.checked)}
                className="size-4 accent-primary"
              />
              Wicket on this delivery
            </label>
            {isWicket ? (
              <>
                <select
                  aria-label="Dismissal type"
                  value={dismissalType}
                  onChange={(e) => setDismissalType(e.target.value as DismissalType)}
                  className="h-9 rounded-lg border border-border bg-background px-3 text-sm"
                >
                  <option value="caught">Caught</option>
                  <option value="bowled">Bowled</option>
                  <option value="lbw">LBW</option>
                  <option value="run-out">Run Out</option>
                  <option value="stumped">Stumped</option>
                </select>
                <Input
                  value={nextBatter}
                  onChange={(e) => setNextBatter(e.target.value)}
                  placeholder="Incoming batter name"
                  className="max-w-xs"
                />
              </>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sim-comm">Commentary Text</Label>
            <Input
              id="sim-comm"
              value={commentary}
              onChange={(e) => setCommentary(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-5">
            <Button variant="ghost" onClick={resetDemoMatch}>
              <RotateCcw className="size-4" />
              Reset Demo Match
            </Button>
            <Button size="lg" onClick={emitDelivery}>
              <Send className="size-4" />
              Emit Delivery ({previewOutcome.toUpperCase()})
            </Button>
          </div>
        </div>

        {/* Live Preview + Recent Sequence */}
        <div className="ott-panel space-y-5 rounded-2xl p-6">
          <h3 className="text-xl font-bold tracking-tight">Live Event Preview</h3>
          <div
            className={cn(
              "rounded-2xl border p-5",
              isWicket
                ? "border-live/50 bg-live/10"
                : runsOffBat === 6
                  ? "border-pitch/50 bg-pitch/10"
                  : runsOffBat === 4
                    ? "border-primary/50 bg-primary/10"
                    : "border-border bg-background/60",
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                Next Sequence #{matchState.sequence + 1}
              </span>
              <BallChip value={previewOutcome === "dot" ? "0" : previewOutcome} />
            </div>
            <p className="mt-3 text-base font-bold">
              {matchState.striker} vs {matchState.currentBowler}
            </p>
            <p className="mt-1.5 text-sm text-foreground/90">{commentary}</p>
            <p className="mt-3 text-xs text-muted-foreground">
              Total +{runsOffBat + extras} run(s) ·{" "}
              {extraType === "wide" || extraType === "no-ball" ? "Illegal (re-bowl)" : "Legal ball"}
            </p>
          </div>

          <div>
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Recent Deliveries
            </p>
            <div className="divide-y divide-border/55">
              {matchState.events.slice(0, 5).map((ev) => (
                <div
                  key={ev.eventId}
                  className="flex items-center justify-between gap-2 py-2.5 text-sm"
                >
                  <div className="min-w-0 truncate">
                    <span className="mr-2 font-mono text-xs font-semibold text-gold">
                      {ev.overLabel}
                    </span>
                    <span className="text-foreground/90">{ev.batter}</span>
                  </div>
                  <span className="shrink-0 font-score text-lg font-bold text-foreground">
                    {ev.outcome === "dot" ? "0" : ev.outcome.toUpperCase()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
