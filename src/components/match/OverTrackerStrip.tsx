import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronRight, Radio, X } from "lucide-react";
import { useMemo, useState } from "react";

import { calculateRunRate } from "@/lib/cricket-engine";
import { cn } from "@/lib/utils";
import type { DeliveryEvent, EngineMatchState } from "@/types/cricket";

interface OverBucket {
  key: string;
  innings: number;
  team: string;
  overNumber: number; // 1-based display number
  deliveries: DeliveryEvent[];
  bowler: string;
  batters: string[];
  runs: number;
  extras: number;
  wickets: number;
  endScore: number;
  endWickets: number;
  crr: number;
  isComplete: boolean;
}

function groupOvers(state: EngineMatchState | null): OverBucket[] {
  if (!state || state.events.length === 0) return [];
  const chronological = [...state.events].sort((a, b) => a.sequence - b.sequence);
  const byOver = new Map<number, DeliveryEvent[]>();

  for (const e of chronological) {
    const ovNum = e.over + 1;
    const list = byOver.get(ovNum) ?? [];
    list.push(e);
    byOver.set(ovNum, list);
  }

  let runningRuns = 0;
  let runningWickets = 0;
  let runningLegal = 0;
  const result: OverBucket[] = [];

  for (const ovNum of Array.from(byOver.keys()).sort((a, b) => a - b)) {
    const deliveries = byOver.get(ovNum)!;
    const runs = deliveries.reduce((s, d) => s + d.runsOffBat + d.extras, 0);
    const extras = deliveries.reduce((s, d) => s + d.extras, 0);
    const wickets = deliveries.filter((d) => d.isWicket).length;
    const legalInOver = deliveries.filter((d) => d.isLegal).length;
    runningRuns += runs;
    runningWickets += wickets;
    runningLegal += legalInOver;
    const battersSet = new Set<string>();
    for (const d of deliveries) {
      battersSet.add(d.batter);
      battersSet.add(d.nonStriker);
    }

    result.push({
      key: `${state.innings}-${ovNum}`,
      innings: state.innings,
      team: state.battingTeam,
      overNumber: ovNum,
      deliveries,
      bowler: deliveries[0]?.bowler ?? "Bowler",
      batters: Array.from(battersSet),
      runs,
      extras,
      wickets,
      endScore: runningRuns,
      endWickets: runningWickets,
      crr: calculateRunRate(runningRuns, runningLegal),
      isComplete: legalInOver >= 6,
    });
  }

  return result;
}

function outcomeChipClass(outcome: DeliveryEvent["outcome"]): string {
  if (outcome === "W") return "bg-[#C83C49] text-white border-[#C83C49]";
  if (outcome === "6") return "bg-[#173D32] text-[#F5D67B] border-[#173D32]";
  if (outcome === "4") return "bg-[#087F5B] text-white border-[#087F5B]";
  if (outcome === "WD" || outcome === "NB" || outcome === "B" || outcome === "LB") {
    return "bg-[#D4A72C]/15 text-[#7A5B0B] border-[#D4A72C]/40";
  }
  return "bg-[#F4F7F5] text-[#18231F] border-[#E1E7E3]";
}

export function OverTrackerStrip({
  matchState,
  innings1State,
  title = "Over Tracker",
  subtitle = "Click any over to inspect deliveries, extras, wickets, and commentary.",
}: {
  matchState: EngineMatchState;
  innings1State: EngineMatchState | null;
  title?: string;
  subtitle?: string;
}) {
  const reduce = useReducedMotion();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const overs = useMemo(() => {
    const g1 = groupOvers(matchState.innings === 1 ? matchState : innings1State);
    const g2 = matchState.innings === 2 ? groupOvers(matchState) : [];
    return [...g1, ...g2];
  }, [innings1State, matchState]);

  const selectedOver = useMemo(
    () => (selectedKey ? (overs.find((o) => o.key === selectedKey) ?? null) : null),
    [overs, selectedKey],
  );

  const isViewingHistorical = selectedOver !== null;

  return (
    <div className="rounded-2xl border border-[#E1E7E3] bg-white p-4 shadow-[var(--shadow-card)] sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-[#18231F]">{title}</h3>
            {isViewingHistorical ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#D4A72C]/40 bg-[#D4A72C]/10 px-2 py-0.5 text-[10px] font-bold text-[#7A5B0B]">
                Reviewing Inn {selectedOver.innings} · Ov {selectedOver.overNumber}
              </span>
            ) : overs.length > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#087F5B]/10 px-2 py-0.5 text-[10px] font-bold text-[#087F5B]">
                <Radio className="size-2.5" /> {overs.length} over{overs.length === 1 ? "" : "s"}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-[#68756F]">{subtitle}</p>
        </div>

        {isViewingHistorical ? (
          <button
            type="button"
            onClick={() => setSelectedKey(null)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#087F5B] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#173D32]"
          >
            Return to Live
            <ChevronRight className="size-3.5" />
          </button>
        ) : null}
      </div>

      {overs.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-[#E1E7E3] bg-[#F4F7F5] px-4 py-5 text-center text-xs text-[#68756F]">
          Waiting for the first released delivery (0.0 overs). Completed and current overs will
          appear here horizontally.
        </div>
      ) : (
        <div className="no-scrollbar mt-3 flex items-stretch gap-2.5 overflow-x-auto pb-1">
          {[...overs].reverse().map((ov) => {
            const isActive = selectedKey === ov.key;
            return (
              <button
                key={ov.key}
                type="button"
                onClick={() => setSelectedKey(isActive ? null : ov.key)}
                className={cn(
                  "flex min-w-[148px] shrink-0 flex-col justify-between rounded-xl border px-3 py-2.5 text-left transition-all",
                  isActive
                    ? "border-[#087F5B] bg-[#087F5B]/8 ring-1 ring-[#087F5B]/30"
                    : "border-[#E1E7E3] bg-[#F4F7F5] hover:border-[#087F5B]/50 hover:bg-white",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-[#173D32]">
                    I{ov.innings} · OV {ov.overNumber}
                  </span>
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                      ov.wickets > 0
                        ? "bg-[#C83C49]/15 text-[#C83C49]"
                        : "bg-white text-[#087F5B] border border-[#E1E7E3]",
                    )}
                  >
                    {ov.runs}r{ov.wickets > 0 ? ` · ${ov.wickets}w` : ""}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1">
                  {ov.deliveries.map((d) => (
                    <span
                      key={d.eventId}
                      className={cn(
                        "inline-flex h-5 min-w-5 items-center justify-center rounded-full border px-1 text-[10px] font-bold tabular-nums",
                        outcomeChipClass(d.outcome),
                      )}
                    >
                      {d.displayOutcome ?? (d.outcome === "dot" ? "0" : d.outcome)}
                    </span>
                  ))}
                </div>

                <div className="mt-2 flex items-center justify-between text-[10px] text-[#68756F]">
                  <span className="truncate max-w-[82px]">{ov.bowler}</span>
                  <span className="font-bold tabular-nums text-[#18231F]">
                    {ov.endScore}/{ov.endWickets}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <AnimatePresence initial={false}>
        {selectedOver ? (
          <motion.div
            key={selectedOver.key}
            initial={reduce ? { opacity: 1 } : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden"
          >
            <div className="mt-4 rounded-xl border border-[#087F5B]/30 bg-[#F4F7F5]/70 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E1E7E3] pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-[#173D32]">
                      Innings {selectedOver.innings} · Over {selectedOver.overNumber}
                    </span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#087F5B] border border-[#E1E7E3]">
                      {selectedOver.isComplete ? "Completed Over" : "In Progress"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#68756F]">
                    Bowler: <strong className="text-[#18231F]">{selectedOver.bowler}</strong> ·
                    Batters:{" "}
                    <strong className="text-[#18231F]">{selectedOver.batters.join(", ")}</strong>
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right tabular-nums">
                    <div className="text-sm font-extrabold text-[#18231F]">
                      {selectedOver.runs} runs · {selectedOver.wickets} wkt
                    </div>
                    <div className="text-[11px] text-[#68756F]">
                      Extras: {selectedOver.extras} · End: {selectedOver.endScore}/
                      {selectedOver.endWickets} (CRR {selectedOver.crr.toFixed(2)})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedKey(null)}
                    aria-label="Close over detail"
                    className="inline-flex size-7 items-center justify-center rounded-lg border border-[#E1E7E3] bg-white text-[#68756F] hover:text-[#18231F]"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-2 divide-y divide-[#E1E7E3]">
                {selectedOver.deliveries.map((d) => (
                  <div key={d.eventId} className="flex items-start gap-3 py-2 text-xs">
                    <span className="mt-0.5 w-8 shrink-0 font-mono font-bold tabular-nums text-[#68756F]">
                      {d.overLabel}
                    </span>
                    <span
                      className={cn(
                        "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full border px-1 text-[10px] font-bold tabular-nums",
                        outcomeChipClass(d.outcome),
                      )}
                    >
                      {d.displayOutcome ?? (d.outcome === "dot" ? "0" : d.outcome)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="text-[#18231F]">{d.commentary}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
