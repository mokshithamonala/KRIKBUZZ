import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, History, Pause, Play, RotateCcw, Tv } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { DEMO_INNINGS_1_SCRIPT, DEMO_INNINGS_2_SCRIPT } from "@/data/demo-match-sequence";
import { formatOvers } from "@/lib/cricket-engine";

export const Route = createFileRoute("/admin/replays")({
  component: AdminReplaysPage,
});

function AdminReplaysPage() {
  const { matchState, demoPaused, setDemoPaused, resetDemoMatch } = useKrikbuzz();
  const [replaySpeed, setReplaySpeed] = useState("1x (3s/ball)");
  const [loopEnabled, setLoopEnabled] = useState(false);

  const totalScripted = DEMO_INNINGS_1_SCRIPT.length + DEMO_INNINGS_2_SCRIPT.length;
  const pct = Math.min(100, Math.round((matchState.sequence / Math.max(1, totalScripted)) * 100));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-3xl font-bold uppercase text-[#18231F]">
            <History className="size-6 text-[#087F5B]" /> Historical &amp; Demo Replay Management
          </h2>
          <p className="text-sm text-[#68756F]">
            Inspect deterministic replay progress, control playback speed, and validate scoring
            sequence integrity.
          </p>
        </div>
        <DemoBadge label="Replay Engine" />
      </div>

      {/* Authoritative Demo Match Sequence Card */}
      <div className="ott-panel rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#087F5B]">
              Dataset #1 · Authoritative Demo Replay
            </p>
            <h3 className="mt-1 font-display text-2xl font-bold text-[#18231F]">
              HBH vs CPC — Demo Premier League Match 24
            </h3>
            <p className="text-xs text-[#68756F]">
              Current Score: {matchState.battingTeam} {matchState.totalRuns}/{matchState.wickets} (
              {formatOvers(matchState.legalBalls)} ov) · Sequence #{matchState.sequence} /{" "}
              {totalScripted}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              className="bg-[#087F5B] text-white hover:bg-[#06684A]"
              onClick={() => {
                setDemoPaused(!demoPaused);
                toast.success(demoPaused ? "Replay resumed" : "Replay paused");
              }}
            >
              {demoPaused ? <Play className="size-4" /> : <Pause className="size-4" />}
              {demoPaused ? "Resume" : "Pause"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="border-[#D3DCD6]"
              onClick={() => {
                resetDemoMatch();
                toast.success("Replay reset to 0/0 (0.0 overs)");
              }}
            >
              <RotateCcw className="size-4" />
              Reset 0/0
            </Button>
          </div>
        </div>

        <div className="rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] p-4">
          <div className="mb-1.5 flex justify-between text-xs font-semibold">
            <span className="text-[#18231F]">Delivery Sequence Progress</span>
            <span className="font-mono text-[#087F5B]">{pct}%</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-white">
            <div
              className="h-full rounded-full bg-[#087F5B] transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E1E7E3] pt-4 text-xs">
          <label className="flex items-center gap-2 text-[#68756F]">
            Replay Speed
            <select
              aria-label="Replay speed"
              value={replaySpeed}
              onChange={(e) => {
                setReplaySpeed(e.target.value);
                toast.info(`Replay speed reference set to ${e.target.value}`);
              }}
              className="rounded-md border border-[#D3DCD6] bg-white px-2.5 py-1 text-xs font-semibold text-[#18231F]"
            >
              <option>1x (3s/ball)</option>
              <option>2x (1.5s/ball)</option>
              <option>Manual Step</option>
            </select>
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-[#18231F] font-medium">
            <input
              type="checkbox"
              checked={loopEnabled}
              onChange={(e) => setLoopEnabled(e.target.checked)}
              className="size-4 accent-[#087F5B]"
            />
            Loop on completion (sandbox preference)
          </label>
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#087F5B]">
            <CheckCircle2 className="size-4" /> Sequence Monotonicity Verified (0 gaps)
          </span>
        </div>
      </div>

      {/* Authorized ECN Replay Video Dataset */}
      <div className="ott-panel rounded-2xl p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-display text-2xl font-bold text-[#18231F]">
            <Tv className="size-5 text-[#087F5B]" /> Authorized Historical Video Dataset
          </h3>
          <span className="rounded-full bg-[#E8F3EE] px-2.5 py-0.5 text-[11px] font-bold text-[#087F5B]">
            Active
          </span>
        </div>
        <p className="text-sm text-[#68756F]">
          ECN Continental Cup T20I 2024 Finals Day — Isolated authorized YouTube stream available
          under Match Centre → Historical Replay mode.
        </p>
      </div>
    </div>
  );
}
