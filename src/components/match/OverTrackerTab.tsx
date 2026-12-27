import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

import { calculateRunRate } from "@/lib/cricket-engine";
import type { TeamCode } from "@/lib/demo-data";
import type { RealMatchDisplayMeta } from "@/lib/real-match-adapter";
import type { DeliveryEvent, EngineMatchState } from "@/types/cricket";

interface OverGroup {
  innings: number;
  team: string;
  overNumber: number; // 1-based display number
  deliveries: DeliveryEvent[]; // chronological inside over
  bowler: string;
  batters: string[];
  runs: number;
  wickets: number;
  endScore: number;
  endWickets: number;
  crr: number;
}

function buildOverGroups(
  state: EngineMatchState | null,
  inningNumberOverride?: number,
  teamLabelOverride?: string,
): OverGroup[] {
  if (!state || state.events.length === 0) return [];
  const chronological = [...state.events].sort((a, b) => a.sequence - b.sequence);
  const groups = new Map<number, DeliveryEvent[]>();
  for (const e of chronological) {
    const ovNum = e.over + 1;
    const list = groups.get(ovNum) ?? [];
    list.push(e);
    groups.set(ovNum, list);
  }

  let runningRuns = 0;
  let runningWickets = 0;
  let runningLegal = 0;
  const out: OverGroup[] = [];

  Array.from(groups.keys())
    .sort((a, b) => a - b)
    .forEach((ovNum) => {
      const deliveries = groups.get(ovNum)!;
      const runs = deliveries.reduce((s, d) => s + d.runsOffBat + d.extras, 0);
      const wickets = deliveries.filter((d) => d.isWicket).length;
      const legalInOver = deliveries.filter((d) => d.isLegal).length;
      runningRuns += runs;
      runningWickets += wickets;
      runningLegal += legalInOver;
      const battersSet = new Set<string>();
      deliveries.forEach((d) => {
        battersSet.add(d.batter);
        battersSet.add(d.nonStriker);
      });
      out.push({
        innings: inningNumberOverride ?? state.innings,
        team: teamLabelOverride ?? (state.battingTeam as TeamCode),
        overNumber: ovNum,
        deliveries,
        bowler: deliveries[0]?.bowler || "Not supplied",
        batters: Array.from(battersSet).filter(Boolean),
        runs,
        wickets,
        endScore: runningRuns,
        endWickets: runningWickets,
        crr: calculateRunRate(runningRuns, runningLegal),
      });
    });

  return out;
}

function tokenStyle(outcome: DeliveryEvent["outcome"]): string {
  if (outcome === "W") return "bg-[#C83C49] text-white border-[#C83C49]";
  if (outcome === "6") return "bg-[#173D32] text-[#F5D67B] border-[#173D32]";
  if (outcome === "4") return "bg-[#087F5B] text-white border-[#087F5B]";
  if (outcome === "WD" || outcome === "NB" || outcome === "B" || outcome === "LB") {
    return "bg-[#D4A72C]/15 text-[#7A5B0B] border-[#D4A72C]/40";
  }
  return "bg-[#F4F7F5] text-[#18231F] border-[#E1E7E3]";
}

export function OverTrackerTab({
  matchState,
  innings1State,
  realDisplay,
  realInningsStates,
}: {
  matchState: EngineMatchState;
  innings1State: EngineMatchState | null;
  realDisplay?: RealMatchDisplayMeta;
  realInningsStates?: EngineMatchState[];
}) {
  const [newestFirst, setNewestFirst] = useState(true);
  const [inningsFilter, setInningsFilter] = useState<"all" | number>("all");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const allGroups = useMemo(() => {
    if (realDisplay && realInningsStates && realInningsStates.length > 0) {
      const combined: OverGroup[] = [];
      realInningsStates.forEach((st, idx) => {
        const meta = realDisplay.inningsTabs[idx];
        const innNo = meta?.inningNumber ?? idx + 1;
        if (inningsFilter !== "all" && innNo !== inningsFilter) return;
        combined.push(...buildOverGroups(st, innNo, meta?.teamShort ?? realDisplay.battingShort));
      });
      return newestFirst ? [...combined].reverse() : combined;
    }
    const g1 = buildOverGroups(matchState.innings === 1 ? matchState : innings1State);
    const g2 = matchState.innings === 2 ? buildOverGroups(matchState) : [];
    const combined = inningsFilter === 1 ? g1 : inningsFilter === 2 ? g2 : [...g1, ...g2];
    return newestFirst ? [...combined].reverse() : combined;
  }, [innings1State, inningsFilter, matchState, newestFirst, realDisplay, realInningsStates]);

  const summaryOnlyGroups = useMemo(() => {
    if (allGroups.length > 0 || !realDisplay || realDisplay.manhattanSeries.length === 0) {
      return [];
    }
    const items: Array<{
      innings: number;
      team: string;
      over: number;
      runs: number;
      cumulative: number;
    }> = [];
    for (const series of realDisplay.manhattanSeries) {
      if (inningsFilter !== "all" && series.inning !== inningsFilter) continue;
      const meta = realDisplay.inningsTabs.find((t) => t.inningNumber === series.inning);
      const teamLabel = meta?.teamShort ?? series.team ?? realDisplay.battingShort;
      let running = 0;
      const sorted = [...series.overs].sort((a, b) => a.over - b.over);
      for (const o of sorted) {
        running += o.runs;
        items.push({
          innings: series.inning,
          team: teamLabel,
          over: o.over,
          runs: o.runs,
          cumulative: running,
        });
      }
    }
    return newestFirst ? [...items].reverse() : items;
  }, [allGroups.length, inningsFilter, newestFirst, realDisplay]);

  const providerLabel = realDisplay
    ? realDisplay.provider === "sportmonks"
      ? "Sportmonks"
      : realDisplay.provider === "cricapi"
        ? "CricketData"
        : "SportScore"
    : "";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E1E7E3] bg-white px-4 py-3 shadow-[var(--shadow-card)]">
        <div>
          <div className="text-sm font-bold text-[#18231F]">Over Tracker</div>
          <div className="text-xs text-[#68756F]">
            {allGroups.length > 0
              ? `Only completed and live released overs appear here (${allGroups.length} over${allGroups.length === 1 ? "" : "s"}).`
              : summaryOnlyGroups.length > 0
                ? `${summaryOnlyGroups.length} verified over summary total${summaryOnlyGroups.length === 1 ? "" : "s"} (per-ball feed not published).`
                : `Only completed and live released overs appear here (0 overs).`}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E1E7E3] bg-[#F4F7F5] p-0.5 text-xs">
            {(
              [
                "all",
                ...(realDisplay && realDisplay.inningsTabs.length > 0
                  ? realDisplay.inningsTabs.map((t) => t.inningNumber)
                  : [1, 2]),
              ] as Array<"all" | number>
            ).map((f) => (
              <button
                key={String(f)}
                type="button"
                onClick={() => setInningsFilter(f)}
                className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                  inningsFilter === f
                    ? "bg-[#087F5B] text-white"
                    : "text-[#68756F] hover:text-[#18231F]"
                }`}
              >
                {f === "all" ? "All" : `Inn ${f}`}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setNewestFirst((v) => !v)}
            className="rounded-lg border border-[#E1E7E3] bg-white px-3 py-1.5 text-xs font-semibold text-[#18231F] hover:bg-[#F4F7F5]"
          >
            {newestFirst ? "Newest first" : "Chronological"}
          </button>
        </div>
      </div>

      {allGroups.length === 0 && summaryOnlyGroups.length > 0 ? (
        <div className="space-y-2">
          <div className="rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] px-4 py-2 text-xs text-[#68756F]">
            Over-by-over run totals are supplied by {providerLabel}. Per-ball breakdowns are not
            published for this fixture, so individual deliveries are never fabricated.
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {summaryOnlyGroups.map((ov) => (
              <div
                key={`sum-${ov.innings}-${ov.over}`}
                className="flex items-center justify-between rounded-xl border border-[#E1E7E3] bg-white px-4 py-3 shadow-[var(--shadow-card)]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-lg bg-[#173D32] text-white">
                    <span className="text-[8px] font-semibold uppercase leading-none opacity-80">
                      OV
                    </span>
                    <span className="text-xs font-extrabold tabular-nums leading-tight">
                      {ov.over}
                    </span>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#18231F]">
                      {ov.team} · Inn {ov.innings}
                    </div>
                    <div className="text-[11px] text-[#68756F]">Summary total only</div>
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-sm font-extrabold text-[#173D32]">
                    {ov.runs} run{ov.runs === 1 ? "" : "s"}
                  </div>
                  <div className="text-[11px] text-[#68756F]">Total {ov.cumulative}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : allGroups.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E1E7E3] bg-white p-10 text-center">
          <div className="text-sm font-bold text-[#18231F]">
            {realDisplay
              ? `Ball-by-ball deliveries not published by ${providerLabel} yet`
              : "Match starting at 0/0 (0.0 overs)"}
          </div>
          <p className="mt-1 text-xs text-[#68756F]">
            {realDisplay
              ? realDisplay.hasScorecard && realDisplay.inningsTabs.length > 0
                ? `${providerLabel} currently provides verified scores and scorecard data (${realDisplay.inningsTabs.length} innings), but no over-by-over ball feed for this match. Fictional deliveries are never generated.`
                : `Real deliveries appear automatically when ${providerLabel} supplies structured over-by-over ball data. Fictional deliveries are never generated.`
              : "Overs will appear here automatically as each delivery is bowled."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {allGroups.map((ov, idx) => {
            const key = `${ov.innings}-${ov.overNumber}`;
            const isOpen = expandedKey ? expandedKey === key : idx === 0;
            return (
              <div
                key={key}
                className="rounded-xl border border-[#E1E7E3] bg-white shadow-[var(--shadow-card)] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedKey(isOpen ? "__none__" : key)}
                  className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#F4F7F5]/60 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg bg-[#173D32] text-white">
                      <span className="text-[9px] font-semibold uppercase leading-none opacity-80">
                        OV
                      </span>
                      <span className="text-sm font-extrabold tabular-nums leading-tight">
                        {ov.overNumber}
                      </span>
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#18231F]">
                        <span>
                          {ov.team} · {ov.runs} run{ov.runs === 1 ? "" : "s"}
                          {ov.wickets > 0 ? ` · ${ov.wickets} wkt` : ""}
                        </span>
                        <span className="rounded bg-[#F4F7F5] px-1.5 py-0.5 text-[10px] font-semibold text-[#68756F] border border-[#E1E7E3]">
                          Inn {ov.innings}
                        </span>
                      </div>
                      <div className="text-xs text-[#68756F]">
                        {ov.bowler !== "Not supplied" ? (
                          <>
                            Bowler: <strong className="text-[#18231F]">{ov.bowler}</strong>
                            {ov.batters.length > 0
                              ? ` · Batters: ${ov.batters.slice(0, 3).join(", ")}`
                              : ""}
                          </>
                        ) : (
                          <span>
                            {ov.deliveries.length} deliver{ov.deliveries.length === 1 ? "y" : "ies"}{" "}
                            · Player names omitted by provider
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ov.deliveries.map((d) => (
                        <span
                          key={d.eventId}
                          title={`${d.overLabel}: ${d.displayOutcome ?? d.outcome}${!d.isLegal ? " (re-bowled)" : ""}`}
                          className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full border px-1.5 text-[11px] font-bold tabular-nums ${tokenStyle(d.outcome)}`}
                        >
                          {d.displayOutcome ?? (d.outcome === "dot" ? "0" : d.outcome)}
                        </span>
                      ))}
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-extrabold tabular-nums text-[#173D32]">
                        {ov.endScore}/{ov.endWickets}
                      </div>
                      <div className="text-[11px] tabular-nums text-[#68756F]">
                        CRR {ov.crr.toFixed(2)}
                      </div>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 text-[#68756F]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#68756F]" />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t border-[#E1E7E3] bg-[#F4F7F5]/40 divide-y divide-[#E1E7E3]">
                    {ov.deliveries.map((d) => (
                      <div key={d.eventId} className="flex items-start gap-3 px-4 py-2.5 text-sm">
                        <span className="mt-0.5 w-8 shrink-0 font-mono text-xs font-bold tabular-nums text-[#68756F]">
                          {d.overLabel}
                        </span>
                        <span
                          className={`inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full border px-1.5 text-[10px] font-bold ${tokenStyle(d.outcome)}`}
                        >
                          {d.displayOutcome ?? (d.outcome === "dot" ? "0" : d.outcome)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[#18231F]">{d.commentary}</div>
                          {d.speedKmh || d.shotType || d.variation ? (
                            <div className="mt-0.5 text-[11px] text-[#68756F]">
                              {d.speedKmh ? `${d.speedKmh} km/h · ` : ""}
                              {d.shotType ?? d.variation}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
