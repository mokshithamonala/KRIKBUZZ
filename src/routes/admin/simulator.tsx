import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Gamepad2,
  Pause,
  Play,
  RotateCcw,
  Send,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { BallChip, DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { formatOvers, getDeliveryOutcome, type DeliveryInput } from "@/lib/cricket-engine";
import { teams } from "@/lib/demo-data";
import { cn } from "@/lib/utils";
import type { DismissalType, ExtraType } from "@/types/cricket";

export const Route = createFileRoute("/admin/simulator")({
  component: AdminSimulatorPage,
});

const PRESETS: { label: string; patch: Partial<DeliveryInput> }[] = [
  { label: "Dot (0)", patch: { runsOffBat: 0, extras: 0, extraType: "none", isWicket: false, commentary: "Tight length ball, defended back to the bowler." } },
  { label: "Single (1)", patch: { runsOffBat: 1, extras: 0, extraType: "none", isWicket: false, commentary: "Tapped into the gap for a brisk single." } },
  { label: "Double (2)", patch: { runsOffBat: 2, extras: 0, extraType: "none", isWicket: false, commentary: "Driven deep into the outfield, batters sprint back for two." } },
  { label: "FOUR (4)", patch: { runsOffBat: 4, extras: 0, extraType: "none", isWicket: false, commentary: "FOUR! Timed crisply through extra cover to the rope!" } },
  { label: "SIX (6)", patch: { runsOffBat: 6, extras: 0, extraType: "none", isWicket: false, commentary: "SIX! Launched cleanly over deep midwicket into the crowd!" } },
  { label: "Wicket (W)", patch: { runsOffBat: 0, extras: 0, extraType: "none", isWicket: true, dismissalType: "caught", commentary: "OUT! Lofted straight to long-on, massive breakthrough!" } },
  { label: "Wide (WD)", patch: { runsOffBat: 0, extras: 1, extraType: "wide", isWicket: false, commentary: "Wide called — straying down the leg side." } },
  { label: "No-ball (NB)", patch: { runsOffBat: 1, extras: 1, extraType: "no-ball", isWicket: false, commentary: "No-ball for overstepping! Batter tucks it away for a single, free hit next." } },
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
  const [speedKmh, setSpeedKmh] = useState(141);
  const [autoPlay, setAutoPlay] = useState(false);
  const [speedMs, setSpeedMs] = useState(2600);

  const previewOutcome = getDeliveryOutcome({
    runsOffBat,
    extras,
    extraType,
    isWicket,
  });

  const emitDelivery = () => {
    const input: DeliveryInput = {
      runsOffBat,
      extras,
      extraType,
      isWicket,
      ...(isWicket ? { dismissalType, nextBatter: nextBatter.trim() || "New Batter" } : {}),
      commentary: commentary.trim() || `Delivery recorded: ${previewOutcome}`,
      speedKmh,
      line: isWicket ? "off" : runsOffBat >= 4 ? "wide-off" : "middle",
      length: runsOffBat === 6 ? "full" : "good",
      timestamp: new Date().toISOString(),
    };
    const emitted = applySimulatorDelivery(input);
    toast.success(`Broadcasted ${emitted.overLabel} · ${emitted.outcome.toUpperCase()} (Seq #${emitted.sequence})`);
  };

  useEffect(() => {
    if (!autoPlay) return;
    const id = window.setInterval(() => {
      const options: DeliveryInput[] = [
        { runsOffBat: 0, extras: 0, extraType: "none", isWicket: false, commentary: "Dot ball! Excellent yorker." },
        { runsOffBat: 1, extras: 0, extraType: "none", isWicket: false, commentary: "Single to long-on, strike rotated." },
        { runsOffBat: 2, extras: 0, extraType: "none", isWicket: false, commentary: "Two runs clipped through square leg." },
        { runsOffBat: 4, extras: 0, extraType: "none", isWicket: false, commentary: "FOUR! Crisp drive pierces the infield!" },
        { runsOffBat: 6, extras: 0, extraType: "none", isWicket: false, commentary: "SIX! High and handsome over cow corner!" },
      ];
      const pick = options[Math.floor(Math.random() * options.length)]!;
      applySimulatorDelivery({ ...pick, speedKmh: 130 + Math.floor(Math.random() * 18), timestamp: new Date().toISOString() });
    }, speedMs);
    return () => window.clearInterval(id);
  }, [applySimulatorDelivery, autoPlay, speedMs]);

  return (
    <div className="space-y-6">
      <div className="glass rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[0.65rem] uppercase tracking-widest text-pitch">Real-time Cross-App Propagation</p>
            <h2 className="font-display text-4xl font-bold uppercase tabular-nums leading-none">
              {teams[matchState.battingTeam].code} {matchState.totalRuns}/{matchState.wickets}{" "}
              <span className="text-2xl text-muted-foreground">({formatOvers(matchState.legalBalls)})</span>
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Striker: <strong className="text-foreground">{matchState.striker}</strong> · Non-striker: {matchState.nonStriker} · Bowler: <strong className="text-foreground">{matchState.currentBowler}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <DemoBadge label={`Seq #${matchState.sequence}`} />
            <Button asChild variant="glass" size="sm">
              <Link to="/match-centre">
                Watch Match Centre <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">This over:</span>
          {matchState.currentOverBalls.length === 0 ? (
            <span className="text-xs text-muted-foreground">New over ready</span>
          ) : (
            matchState.currentOverBalls.map((b, i) => <BallChip key={`${b}-${i}`} value={b} />)
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="glass space-y-5 rounded-3xl p-6 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-display text-2xl font-bold uppercase">
              <Gamepad2 className="size-5 text-primary-glow" /> Compose Delivery
            </h3>
            <div className="flex items-center gap-2">
              <Button
                variant={autoPlay ? "destructive" : "glass"}
                size="sm"
                onClick={() => setAutoPlay((v) => !v)}
              >
                {autoPlay ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                {autoPlay ? "Pause Auto-Play" : "Auto-Play"}
              </Button>
              <select
                aria-label="Auto-play interval"
                value={speedMs}
                onChange={(e) => setSpeedMs(Number(e.target.value))}
                className="rounded-lg border border-border bg-background px-2 py-1 text-xs"
              >
                <option value={1500}>Fast (1.5s)</option>
                <option value={2600}>Normal (2.6s)</option>
                <option value={4500}>Slow (4.5s)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  if (p.patch.runsOffBat !== undefined) setRunsOffBat(p.patch.runsOffBat);
                  if (p.patch.extras !== undefined) setExtras(p.patch.extras);
                  if (p.patch.extraType) setExtraType(p.patch.extraType);
                  if (p.patch.isWicket !== undefined) setIsWicket(p.patch.isWicket);
                  if (p.patch.dismissalType) setDismissalType(p.patch.dismissalType);
                  if (p.patch.commentary) setCommentary(p.patch.commentary);
                }}
                className="rounded-full border border-border bg-background/50 px-3 py-1.5 text-xs font-semibold transition-colors hover:border-primary hover:bg-primary/15"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
            <div className="space-y-1.5">
              <Label htmlFor="sim-speed">Speed (km/h)</Label>
              <Input
                id="sim-speed"
                type="number"
                min={70}
                max={160}
                value={speedKmh}
                onChange={(e) => setSpeedKmh(Number(e.target.value) || 138)}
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
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm"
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

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
            <Button variant="ghost" onClick={resetDemoMatch}>
              <RotateCcw className="size-4" />
              Reset Match
            </Button>
            <Button onClick={emitDelivery}>
              <Send className="size-4" />
              Emit Delivery ({previewOutcome.toUpperCase()})
            </Button>
          </div>
        </div>

        <div className="glass space-y-4 rounded-3xl p-6 lg:col-span-4">
          <h3 className="font-display text-2xl font-bold uppercase">Live Event Preview</h3>
          <div
            className={cn(
              "rounded-2xl border p-4",
              isWicket
                ? "border-live/50 bg-live/10"
                : runsOffBat === 6
                  ? "border-pitch/50 bg-pitch/10"
                  : runsOffBat === 4
                    ? "border-primary/50 bg-primary/10"
                    : "border-border bg-background/50",
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                Next Sequence #{matchState.sequence + 1}
              </span>
              <BallChip value={previewOutcome === "dot" ? "0" : previewOutcome} />
            </div>
            <p className="mt-3 text-sm font-semibold">
              {matchState.striker} vs {matchState.currentBowler}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{commentary}</p>
            <p className="mt-3 text-[0.7rem] text-muted-foreground">
              Total +{runsOffBat + extras} run(s) · {extraType === "wide" || extraType === "no-ball" ? "Illegal (re-bowl)" : "Legal ball"} · {speedKmh} km/h
            </p>
          </div>
          <p className="text-xs text-muted-foreground">
            Emitting updates Match Centre, Home, Ball Vision, Highlight Banner, Notifications, and Admin Audit Logs instantly.
          </p>
        </div>
      </div>
    </div>
  );
}
