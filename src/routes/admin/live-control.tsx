import { createFileRoute, Link } from "@tanstack/react-router";
import { CloudRain, Coffee, Flag, Gamepad2, Pause, Play, Radio, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { formatOvers } from "@/lib/cricket-engine";
import { teams } from "@/lib/demo-data";

export const Route = createFileRoute("/admin/live-control")({
  component: AdminLiveControlPage,
});

function AdminLiveControlPage() {
  const {
    matchState,
    connectionStatus,
    lastUpdatedAt,
    updateMatchStatus,
    simulateAwayAndMissBalls,
    resetDemoMatch,
  } = useKrikbuzz();

  const setStatus = (status: typeof matchState.status, note: string) => {
    updateMatchStatus("m1", status, note);
    toast.success(`Match 24 status → ${status}`);
  };

  return (
    <div className="space-y-6">
      <div className="glass rounded-3xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-live/40 bg-live/15 px-3 py-0.5 text-xs font-semibold uppercase tracking-widest">
                <Radio className="size-3.5 text-live" />
                {matchState.status}
              </span>
              <DemoBadge label={`Client: ${connectionStatus}`} />
            </div>
            <h2 className="font-display text-5xl font-bold uppercase tabular-nums leading-none">
              {teams[matchState.battingTeam].code} {matchState.totalRuns}/{matchState.wickets}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Overs {formatOvers(matchState.legalBalls)} · Target {matchState.target ?? "—"} · Last
              Sequence #{matchState.sequence} · Updated {lastUpdatedAt}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link to="/admin/simulator">
                <Gamepad2 className="size-4" />
                Ball Simulator
              </Link>
            </Button>
            <Button variant="glass" size="sm" onClick={simulateAwayAndMissBalls}>
              Trigger Catch-Up Demo
            </Button>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Button variant="default" onClick={() => setStatus("LIVE", "Play resumed")}>
            <Play className="size-4" /> Start / Resume
          </Button>
          <Button variant="glass" onClick={() => setStatus("SUSPENDED", "Temporary halt")}>
            <Pause className="size-4" /> Pause Match
          </Button>
          <Button
            variant="glass"
            onClick={() => setStatus("RAIN_DELAY", "Covers on due to shower")}
          >
            <CloudRain className="size-4" /> Rain Delay
          </Button>
          <Button variant="glass" onClick={() => setStatus("INNINGS_BREAK", "Innings break")}>
            <Coffee className="size-4" /> Innings Break
          </Button>
          <Button
            variant="destructive"
            onClick={() => setStatus("COMPLETED", "Match concluded by Admin")}
          >
            <Flag className="size-4" /> End Match
          </Button>
        </div>

        <div className="mt-4 flex justify-end border-t border-border/60 pt-4">
          <Button variant="ghost" size="sm" onClick={resetDemoMatch}>
            <RotateCcw className="size-4" />
            Reset Demo Fixture to 18.2
          </Button>
        </div>
      </div>

      <div className="glass rounded-3xl p-6">
        <h3 className="mb-4 font-display text-2xl font-bold uppercase">
          Sequence Event History ({matchState.events.length})
        </h3>
        <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
          {matchState.events.slice(0, 20).map((evt) => (
            <div
              key={evt.eventId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-background/40 px-4 py-2.5 text-xs"
            >
              <div className="flex items-center gap-3">
                <span className="rounded bg-secondary px-2 py-0.5 font-mono font-bold">
                  #{evt.sequence}
                </span>
                <span className="font-semibold text-primary-glow">{evt.overLabel}</span>
                <span className="font-bold">{evt.outcome.toUpperCase()}</span>
                <span className="text-muted-foreground">
                  {evt.batter} off {evt.bowler}
                </span>
              </div>
              <span className="max-w-md truncate text-muted-foreground">{evt.commentary}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
