import { useEffect, useState } from "react";

import { PlayerPortrait } from "@/components/match/PlayerPortrait";
import { DEMO_SQUADS } from "@/data/demo-squads";
import { formatOvers } from "@/lib/cricket-engine";
import { teams } from "@/lib/demo-data";
import type { RealMatchDisplayMeta } from "@/lib/real-match-adapter";
import { cn } from "@/lib/utils";
import type { EngineMatchState, MatchInfo } from "@/types/cricket";

interface ProScorecardProps {
  matchMeta: MatchInfo;
  matchState: EngineMatchState;
  innings1State?: EngineMatchState | null;
  realDisplay?: RealMatchDisplayMeta;
  realInningsStates?: EngineMatchState[];
}

export function ProScorecard({
  matchMeta,
  matchState,
  innings1State = null,
  realDisplay,
  realInningsStates,
}: ProScorecardProps) {
  const [inningsView, setInningsView] = useState<1 | 2>(matchState.innings === 1 ? 1 : 2);
  const realCount = realInningsStates?.length ?? 0;
  const realMatchId = realDisplay?.matchId ?? "";
  const [realInnIdx, setRealInnIdx] = useState<number>(Math.max(0, realCount - 1));

  useEffect(() => {
    if (realMatchId && realCount > 0) {
      setRealInnIdx(realCount - 1);
    }
  }, [realMatchId, realCount]);

  if (realDisplay) {
    const states = realInningsStates ?? [matchState];
    const safeIdx = Math.min(Math.max(0, realInnIdx), Math.max(0, states.length - 1));
    const activeRealState = states[safeIdx];
    const activeTabMeta = realDisplay.inningsTabs[safeIdx];

    if (!realDisplay.hasScorecard || !activeRealState) {
      return (
        <div className="rounded-xl border border-dashed border-[#E1E7E3] bg-white p-10 text-center">
          <h3 className="text-sm font-bold text-[#18231F]">
            Scorecard not yet supplied by{" "}
            {realDisplay.provider === "sportmonks" ? "Sportmonks" : "SportScore"}
          </h3>
          <p className="mt-1 text-xs text-[#68756F]">
            Batting and bowling tables for {realDisplay.homeName} vs {realDisplay.awayName} appear
            automatically once the provider publishes innings data.
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] p-1">
            {realDisplay.inningsTabs.map((tab, idx) => (
              <button
                key={tab.inningNumber}
                type="button"
                onClick={() => setRealInnIdx(idx)}
                className={cn(
                  "rounded-lg px-4 py-2 text-xs font-bold tabular-nums transition-colors sm:text-sm",
                  safeIdx === idx
                    ? "bg-[#087F5B] text-white"
                    : "text-[#68756F] hover:text-[#18231F]",
                )}
              >
                {tab.label} {tab.scoreText} ({tab.oversText})
              </button>
            ))}
          </div>
          <p className="text-xs text-[#68756F]">
            {realDisplay.venue ?? matchMeta.venue} · {realDisplay.attribution}
          </p>
        </div>

        <InningsScorecardTables
          state={activeRealState}
          isReal
          providerLabel={realDisplay.provider === "sportmonks" ? "Sportmonks" : "SportScore"}
          playerImages={realDisplay.playerImages}
          battingTeamLabel={activeTabMeta?.teamName ?? realDisplay.battingName}
          bowlingTeamLabel={
            activeTabMeta?.teamSide === "home" ? realDisplay.awayName : realDisplay.homeName
          }
        />
      </div>
    );
  }

  const inn1Data = matchState.innings === 1 ? matchState : innings1State;
  const inn2Data = matchState.innings === 2 ? matchState : null;
  const activeData = inningsView === 1 ? inn1Data : inn2Data;

  return (
    <div className="space-y-5">
      {/* Innings Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] p-1">
          <button
            type="button"
            onClick={() => setInningsView(1)}
            className={cn(
              "rounded-lg px-4 py-2 text-xs font-bold tabular-nums transition-colors sm:text-sm",
              inningsView === 1 ? "bg-[#087F5B] text-white" : "text-[#68756F] hover:text-[#18231F]",
            )}
          >
            1st Inn · HBH{" "}
            {inn1Data
              ? `${inn1Data.totalRuns}/${inn1Data.wickets} (${formatOvers(inn1Data.legalBalls)})`
              : "—"}
          </button>
          <button
            type="button"
            onClick={() => setInningsView(2)}
            className={cn(
              "rounded-lg px-4 py-2 text-xs font-bold tabular-nums transition-colors sm:text-sm",
              inningsView === 2 ? "bg-[#087F5B] text-white" : "text-[#68756F] hover:text-[#18231F]",
            )}
          >
            2nd Inn · CPC{" "}
            {inn2Data
              ? `${inn2Data.totalRuns}/${inn2Data.wickets} (${formatOvers(inn2Data.legalBalls)})`
              : "Yet to bat"}
          </button>
        </div>
        <p className="text-xs text-[#68756F]">
          {matchMeta.toss} · {matchMeta.venue}
        </p>
      </div>

      {!activeData ? (
        <div className="rounded-xl border border-dashed border-[#E1E7E3] bg-white p-10 text-center">
          <h3 className="text-sm font-bold text-[#18231F]">
            {inningsView === 2 ? "Capital Chargers — Yet to bat" : "Innings data not started"}
          </h3>
          <p className="mt-1 text-xs text-[#68756F]">
            The 2nd innings scorecard will populate automatically once Harbour Hurricanes complete
            their innings.
          </p>
        </div>
      ) : (
        <InningsScorecardTables state={activeData} />
      )}
    </div>
  );
}

function InningsScorecardTables({
  state,
  isReal = false,
  providerLabel = "SportScore",
  playerImages,
  battingTeamLabel,
  bowlingTeamLabel,
}: {
  state: EngineMatchState;
  isReal?: boolean;
  providerLabel?: string;
  playerImages?: Record<string, string>;
  battingTeamLabel?: string;
  bowlingTeamLabel?: string;
}) {
  const batters = Object.values(state.batters);
  const bowlers = Object.values(state.bowlers);
  const batTeam = teams[state.battingTeam];
  const bowlTeam = teams[state.bowlingTeam];

  const totalExtras = state.extras.total;
  const maxPartnership = Math.max(1, ...state.partnerships.map((p) => p.runs));

  const battedNames = new Set(batters.map((b) => b.name));
  const fullSquad =
    !isReal && (state.battingTeam === "HBH" || state.battingTeam === "CPC")
      ? DEMO_SQUADS[state.battingTeam].filter((p) => p.isPlayingXI)
      : [];
  const yetToBat = fullSquad.filter((p) => !battedNames.has(p.name));

  return (
    <div className="space-y-5">
      {/* Batting Table */}
      <div className="overflow-hidden rounded-xl border border-[#E1E7E3] bg-white shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E1E7E3] bg-[#F4F7F5] px-5 py-3">
          <h3 className="text-sm font-bold text-[#18231F]">
            {battingTeamLabel ?? batTeam.name} Batting
          </h3>
          <span className="font-display text-xl font-extrabold tabular-nums text-[#173D32]">
            {state.totalRuns}/{state.wickets}{" "}
            <span className="font-sans text-xs font-medium text-[#68756F]">
              ({formatOvers(state.legalBalls)} ov)
            </span>
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[38rem] text-sm">
            <thead>
              <tr className="border-b border-[#E1E7E3] text-left text-[11px] font-bold uppercase tracking-wider text-[#68756F]">
                <th className="px-5 py-2.5">Batter</th>
                <th className="px-4 py-2.5 text-right">R</th>
                <th className="px-4 py-2.5 text-right">B</th>
                <th className="px-4 py-2.5 text-right">4s</th>
                <th className="px-4 py-2.5 text-right">6s</th>
                <th className="px-5 py-2.5 text-right">SR</th>
              </tr>
            </thead>
            <tbody>
              {batters.map((b) => {
                const isStriker = b.name === state.striker && !b.isOut && state.status === "LIVE";
                const isActive =
                  (isStriker || b.name === state.nonStriker) && !b.isOut && state.status === "LIVE";
                const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : "0.0";
                return (
                  <tr
                    key={b.name}
                    className={cn(
                      "border-b border-[#E1E7E3] last:border-b-0 transition-colors hover:bg-[#F4F7F5]/60",
                      isActive && "bg-[#087F5B]/5",
                    )}
                  >
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <PlayerPortrait
                          name={b.name}
                          team={state.battingTeam === "CPC" ? "CPC" : "HBH"}
                          size={34}
                          photoUrl={playerImages?.[b.name]}
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-[#18231F]">
                            {b.name}
                            {isStriker ? <span className="ml-1 text-[#087F5B]">*</span> : null}
                          </p>
                          <p className="text-xs text-[#68756F]">
                            {b.isOut ? b.dismissal || "out" : "not out"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-[#18231F]">
                      {b.runs}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#68756F]">{b.balls}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#68756F]">{b.fours}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#68756F]">{b.sixes}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-[#18231F]">{sr}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E1E7E3] bg-[#F4F7F5] px-5 py-3 text-xs tabular-nums">
          <span className="text-[#68756F]">
            Extras: <strong className="font-bold text-[#18231F]">{totalExtras}</strong> (w{" "}
            {state.extras.wides}, nb {state.extras.noBalls}, b {state.extras.byes}, lb{" "}
            {state.extras.legByes})
          </span>
          <span className="font-bold text-[#173D32]">
            Total: {state.totalRuns}/{state.wickets} ({formatOvers(state.legalBalls)} ov)
          </span>
        </div>
        {yetToBat.length > 0 && (
          <div className="border-t border-[#E1E7E3] px-5 py-3 text-xs">
            <span className="font-bold text-[#68756F]">Yet to bat: </span>
            <span className="text-[#18231F]">{yetToBat.map((p) => p.name).join(", ")}</span>
          </div>
        )}
      </div>

      {/* Bowling Table */}
      <div className="overflow-hidden rounded-xl border border-[#E1E7E3] bg-white shadow-[var(--shadow-card)]">
        <div className="border-b border-[#E1E7E3] bg-[#F4F7F5] px-5 py-3">
          <h3 className="text-sm font-bold text-[#18231F]">
            {bowlingTeamLabel ?? bowlTeam.name} Bowling
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <thead>
              <tr className="border-b border-[#E1E7E3] text-left text-[11px] font-bold uppercase tracking-wider text-[#68756F]">
                <th className="px-5 py-2.5">Bowler</th>
                <th className="px-3 py-2.5 text-right">O</th>
                <th className="px-3 py-2.5 text-right">M</th>
                <th className="px-3 py-2.5 text-right">R</th>
                <th className="px-3 py-2.5 text-right">W</th>
                <th className="px-3 py-2.5 text-right">WD</th>
                <th className="px-3 py-2.5 text-right">NB</th>
                <th className="px-5 py-2.5 text-right">Econ</th>
              </tr>
            </thead>
            <tbody>
              {bowlers.map((bw) => {
                const active = bw.name === state.currentBowler && state.status === "LIVE";
                const econ =
                  bw.legalBalls > 0 ? ((bw.runs / bw.legalBalls) * 6).toFixed(2) : "0.00";
                return (
                  <tr
                    key={bw.name}
                    className={cn(
                      "border-b border-[#E1E7E3] last:border-b-0 transition-colors hover:bg-[#F4F7F5]/60",
                      active && "bg-[#087F5B]/5",
                    )}
                  >
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <PlayerPortrait
                          name={bw.name}
                          team={state.bowlingTeam === "HBH" ? "HBH" : "CPC"}
                          size={34}
                          photoUrl={playerImages?.[bw.name]}
                        />
                        <span className="font-semibold text-[#18231F]">
                          {bw.name}
                          {active ? <span className="ml-1 text-[#087F5B]">*</span> : null}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-[#68756F]">
                      {formatOvers(bw.legalBalls)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-[#68756F]">
                      {bw.maidens}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-[#68756F]">{bw.runs}</td>
                    <td className="px-3 py-3 text-right font-bold tabular-nums text-[#173D32]">
                      {bw.wickets}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-[#68756F]">{bw.wides}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-[#68756F]">
                      {bw.noBalls}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums text-[#18231F]">{econ}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Fall of Wickets & Partnerships */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E1E7E3] bg-white p-5 shadow-[var(--shadow-card)]">
          <h4 className="mb-3 text-sm font-bold text-[#18231F]">Fall of Wickets</h4>
          {state.fallOfWickets.length === 0 ? (
            <p className="text-xs text-[#68756F]">No wickets fallen yet in this innings.</p>
          ) : (
            <div className="flex flex-wrap gap-2 text-xs tabular-nums">
              {state.fallOfWickets.map((f) => (
                <span
                  key={f.wicketNumber}
                  className="rounded-lg border border-[#E1E7E3] bg-[#F4F7F5] px-2.5 py-1.5 text-[#18231F]"
                >
                  <strong className="font-bold text-[#C83C49]">
                    {f.score}-{f.wicketNumber}
                  </strong>{" "}
                  <span className="text-[#68756F]">
                    ({f.batter}, {f.overLabel})
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#E1E7E3] bg-white p-5 shadow-[var(--shadow-card)]">
          <h4 className="mb-3 text-sm font-bold text-[#18231F]">Partnerships</h4>
          {state.partnerships.length === 0 ? (
            <p className="text-xs text-[#68756F]">
              {isReal
                ? `Partnership breakdown is not supplied by ${providerLabel} for this fixture.`
                : "No partnerships recorded yet."}
            </p>
          ) : (
            <div className="space-y-3">
              {state.partnerships.map((p, idx) => (
                <div
                  key={`${p.batter1}-${p.batter2}-${idx}`}
                  className="space-y-1 text-xs tabular-nums"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-[#18231F]">
                      {p.batter1} & {p.batter2}
                      {p.active && state.status === "LIVE" ? (
                        <span className="ml-1 text-[#087F5B]">*</span>
                      ) : null}
                    </span>
                    <span className="shrink-0 font-bold text-[#173D32]">
                      {p.runs} <span className="font-normal text-[#68756F]">({p.balls}b)</span>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#F4F7F5]">
                    <div
                      className={cn(
                        "h-full rounded-full",
                        p.active ? "bg-[#087F5B]" : "bg-[#68756F]/45",
                      )}
                      style={{
                        width: `${Math.max(4, Math.round((p.runs / maxPartnership) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
