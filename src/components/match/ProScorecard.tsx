import { useState } from "react";

import { formatOvers } from "@/lib/cricket-engine";
import { featured, teams } from "@/lib/demo-data";
import { cn } from "@/lib/utils";
import type { EngineMatchState, MatchInfo } from "@/types/cricket";

interface ProScorecardProps {
  matchMeta: MatchInfo;
  matchState: EngineMatchState;
}

function initialsOf(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() ?? "")
    .join("");
}

export function ProScorecard({ matchMeta, matchState }: ProScorecardProps) {
  const [inningsView, setInningsView] = useState<1 | 2>(matchState.innings === 1 ? 1 : 2);
  const batters = Object.values(matchState.batters);
  const bowlers = Object.values(matchState.bowlers);
  const batTeam = teams[matchState.battingTeam];
  const bowlTeam = teams[matchState.bowlingTeam];

  const totalExtras = matchState.events.reduce((sum, e) => sum + e.extras, 0);
  const wides = matchState.events.filter((e) => e.extraType === "wide").length;
  const noBalls = matchState.events.filter((e) => e.extraType === "no-ball").length;
  const byes = matchState.events.filter((e) => e.extraType === "bye").length;
  const legByes = matchState.events.filter((e) => e.extraType === "leg-bye").length;
  const maxPartnership = Math.max(1, ...matchState.partnerships.map((p) => p.runs));

  return (
    <div className="space-y-6">
      {/* Innings Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-xl border border-border bg-surface p-1">
          <button
            type="button"
            onClick={() => setInningsView(2)}
            className={cn(
              "rounded-lg px-4 py-2 text-sm font-semibold tabular-nums transition-colors",
              inningsView === 2
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {batTeam.code} {matchState.totalRuns}/{matchState.wickets} ({formatOvers(matchState.legalBalls)})
          </button>
          <button
            type="button"
            onClick={() => setInningsView(1)}
            className={cn(
              "rounded-lg px-4 py-2 text-sm font-semibold tabular-nums transition-colors",
              inningsView === 1
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {bowlTeam.code} {featured.firstInnings.runs}/{featured.firstInnings.wickets} ({featured.firstInnings.overs})
          </button>
        </div>
        <p className="text-sm text-muted-foreground">
          {matchMeta.toss} · {matchMeta.venue}
        </p>
      </div>

      {inningsView === 1 ? (
        <div className="ott-panel rounded-2xl p-6">
          <h3 className="text-xl font-bold tracking-tight">
            {bowlTeam.name} — 1st Innings
          </h3>
          <p className="mt-2 text-[0.9375rem] text-muted-foreground">
            Completed on{" "}
            <strong className="font-semibold text-foreground tabular-nums">
              {featured.firstInnings.runs}/{featured.firstInnings.wickets} ({featured.firstInnings.overs} overs)
            </strong>
            . Full 1st-innings batter and bowler rows appear when the innings dataset is connected from the backend.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Batting Table — Clean Solid Charcoal Surface, Zero Noisy Background */}
          <div className="ott-panel overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-surface-elevated px-5 py-3.5">
              <h3 className="text-base font-bold tracking-tight">{batTeam.name} Batting</h3>
              <span className="font-score text-xl font-bold tabular-nums text-foreground">
                {matchState.totalRuns}/{matchState.wickets}{" "}
                <span className="font-sans text-sm font-medium text-muted-foreground">
                  ({formatOvers(matchState.legalBalls)} ov)
                </span>
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[38rem] text-[0.9375rem]">
                <thead>
                  <tr className="border-b border-border/60 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="px-5 py-3">Batter</th>
                    <th className="px-4 py-3 text-right">R</th>
                    <th className="px-4 py-3 text-right">B</th>
                    <th className="px-4 py-3 text-right">4s</th>
                    <th className="px-4 py-3 text-right">6s</th>
                    <th className="px-5 py-3 text-right">SR</th>
                  </tr>
                </thead>
                <tbody>
                  {batters.map((b) => {
                    const isStriker = b.name === matchState.striker;
                    const isActive = isStriker || b.name === matchState.nonStriker;
                    const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : "0.0";
                    return (
                      <tr
                        key={b.name}
                        className={cn(
                          "border-b border-border/50 last:border-b-0 transition-colors hover:bg-surface-elevated/50",
                          isActive && "bg-primary/6",
                        )}
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-elevated text-xs font-bold text-foreground/90">
                              {initialsOf(b.name)}
                            </span>
                            <div className="min-w-0">
                              <p className="font-semibold text-foreground">
                                {b.name}
                                {isStriker ? (
                                  <span className="ml-1 text-primary-glow">*</span>
                                ) : null}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {b.isOut ? b.dismissal || "out" : "not out"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-bold tabular-nums text-foreground">
                          {b.runs}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-muted-foreground">
                          {b.balls}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-muted-foreground">
                          {b.fours}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-muted-foreground">
                          {b.sixes}
                        </td>
                        <td className="px-5 py-3.5 text-right tabular-nums text-foreground/85">
                          {sr}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 bg-surface-elevated/60 px-5 py-3.5 text-sm tabular-nums">
              <span className="text-muted-foreground">
                Extras: <strong className="font-semibold text-foreground">{totalExtras}</strong>{" "}
                (w {wides}, nb {noBalls}, b {byes}, lb {legByes})
              </span>
              <span className="font-bold text-foreground">
                Total: {matchState.totalRuns}/{matchState.wickets} ({formatOvers(matchState.legalBalls)} ov)
              </span>
            </div>
          </div>

          {/* Bowling Table */}
          <div className="ott-panel overflow-hidden rounded-2xl">
            <div className="border-b border-border/70 bg-surface-elevated px-5 py-3.5">
              <h3 className="text-base font-bold tracking-tight">{bowlTeam.name} Bowling</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] text-[0.9375rem]">
                <thead>
                  <tr className="border-b border-border/60 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="px-5 py-3">Bowler</th>
                    <th className="px-4 py-3 text-right">O</th>
                    <th className="px-4 py-3 text-right">M</th>
                    <th className="px-4 py-3 text-right">R</th>
                    <th className="px-4 py-3 text-right">W</th>
                    <th className="px-5 py-3 text-right">Econ</th>
                  </tr>
                </thead>
                <tbody>
                  {bowlers.map((bw) => {
                    const active = bw.name === matchState.currentBowler;
                    const econ =
                      bw.legalBalls > 0 ? ((bw.runs / bw.legalBalls) * 6).toFixed(2) : "0.00";
                    return (
                      <tr
                        key={bw.name}
                        className={cn(
                          "border-b border-border/50 last:border-b-0 transition-colors hover:bg-surface-elevated/50",
                          active && "bg-primary/6",
                        )}
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-elevated text-xs font-bold text-foreground/90">
                              {initialsOf(bw.name)}
                            </span>
                            <span className="font-semibold text-foreground">
                              {bw.name}
                              {active ? <span className="ml-1 text-primary-glow">*</span> : null}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-muted-foreground">
                          {formatOvers(bw.legalBalls)}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-muted-foreground">
                          {bw.maidens}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-muted-foreground">
                          {bw.runs}
                        </td>
                        <td className="px-4 py-3.5 text-right font-bold tabular-nums text-foreground">
                          {bw.wickets}
                        </td>
                        <td className="px-5 py-3.5 text-right tabular-nums text-foreground/85">
                          {econ}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Fall of Wickets & Partnerships */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="ott-panel rounded-2xl p-5 sm:p-6">
              <h4 className="mb-3 text-sm font-bold tracking-tight text-foreground">
                Fall of Wickets
              </h4>
              {matchState.fallOfWickets.length === 0 ? (
                <p className="text-sm text-muted-foreground">No wickets fallen yet.</p>
              ) : (
                <div className="flex flex-wrap gap-2.5 text-sm tabular-nums">
                  {matchState.fallOfWickets.map((f) => (
                    <span
                      key={f.wicketNumber}
                      className="rounded-lg border border-border bg-surface-elevated px-3 py-1.5 text-foreground/95"
                    >
                      <strong className="font-bold text-live">
                        {f.score}-{f.wicketNumber}
                      </strong>{" "}
                      <span className="text-xs text-muted-foreground">
                        ({f.batter}, {f.overLabel})
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="ott-panel rounded-2xl p-5 sm:p-6">
              <h4 className="mb-3 text-sm font-bold tracking-tight text-foreground">
                Partnerships
              </h4>
              <div className="space-y-3.5">
                {matchState.partnerships.map((p, idx) => (
                  <div key={`${p.batter1}-${p.batter2}-${idx}`} className="space-y-1.5 text-sm tabular-nums">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-foreground/95">
                        {p.batter1} & {p.batter2}
                        {p.active ? <span className="ml-1 text-primary-glow">*</span> : null}
                      </span>
                      <span className="shrink-0 font-bold text-foreground">
                        {p.runs} <span className="font-normal text-muted-foreground">({p.balls}b)</span>
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-elevated">
                      <div
                        className={cn("h-full rounded-full", p.active ? "bg-primary" : "bg-muted-foreground/50")}
                        style={{ width: `${Math.max(4, Math.round((p.runs / maxPartnership) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
