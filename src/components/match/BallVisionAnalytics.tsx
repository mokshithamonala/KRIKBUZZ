import { Info } from "lucide-react";
import { useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { PlayerPortrait } from "@/components/match/PlayerPortrait";
import { WinProbabilityCard } from "@/components/match/WinProbabilityCard";
import { TeamCrest } from "@/components/site/TeamCrest";
import type { WinProbPoint } from "@/context/KrikbuzzContext";
import { computePressureBreakdown } from "@/lib/cricket-engine";
import { teams } from "@/lib/demo-data";
import type { RealMatchDisplayMeta } from "@/lib/real-match-adapter";
import type { EngineMatchState } from "@/types/cricket";

interface BallVisionAnalyticsProps {
  matchState: EngineMatchState;
  innings1State?: EngineMatchState | null;
  winProbHistory?: WinProbPoint[];
  realDisplay?: RealMatchDisplayMeta;
  realInningsStates?: EngineMatchState[];
}

const TOOLTIP_STYLE = {
  backgroundColor: "#FFFFFF",
  border: "1px solid #E1E7E3",
  borderRadius: "0.75rem",
  color: "#18231F",
  fontSize: "12px",
};

export function BallVisionAnalytics({
  matchState,
  innings1State = null,
  winProbHistory = [],
  realDisplay,
  realInningsStates,
}: BallVisionAnalyticsProps) {
  const batCode = realDisplay ? realDisplay.battingShort : teams[matchState.battingTeam].code;
  const bowlCode = realDisplay ? realDisplay.bowlingShort : teams[matchState.bowlingTeam].code;
  const inn1Label = realDisplay ? realDisplay.homeShort : "HBH";
  const inn2Label = realDisplay ? realDisplay.awayShort : "CPC";

  // Plot STRICTLY released overs (zero future overs!)
  const overData = useMemo(() => {
    if (
      realDisplay &&
      (realDisplay.manhattanSeries.length > 0 || realDisplay.wormSeries.length > 0)
    ) {
      const m1 =
        realDisplay.manhattanSeries.find((s) => s.inning === 1)?.overs ??
        realDisplay.manhattanSeries[0]?.overs ??
        [];
      const m2 =
        realDisplay.manhattanSeries.find((s) => s.inning === 2)?.overs ??
        realDisplay.manhattanSeries[1]?.overs ??
        [];
      const w1 =
        realDisplay.wormSeries.find((s) => s.inning === 1)?.runs ??
        realDisplay.wormSeries[0]?.runs ??
        [];
      const w2 =
        realDisplay.wormSeries.find((s) => s.inning === 2)?.runs ??
        realDisplay.wormSeries[1]?.runs ??
        [];
      const count = Math.max(m1.length, m2.length, w1.length, w2.length);
      let cum1 = 0;
      let cum2 = 0;
      return Array.from({ length: count }, (_, idx) => {
        const has1 = idx < m1.length || idx < w1.length;
        const has2 = idx < m2.length || idx < w2.length;
        const r1 = m1[idx]?.runs ?? null;
        const r2 = m2[idx]?.runs ?? null;
        if (r1 !== null) cum1 += r1;
        if (r2 !== null) cum2 += r2;
        const c1 = w1[idx] ?? (r1 !== null ? cum1 : null);
        const c2 = w2[idx] ?? (r2 !== null ? cum2 : null);
        return {
          over: `${idx + 1}`,
          inn1Runs: r1,
          inn2Runs: r2,
          cum1: has1 ? c1 : null,
          cum2: has2 ? c2 : null,
          crr1: has1 && c1 !== null ? Number((c1 / (idx + 1)).toFixed(2)) : null,
          crr2: has2 && c2 !== null ? Number((c2 / (idx + 1)).toFixed(2)) : null,
        };
      });
    }

    const inn1Overs =
      matchState.innings === 1 ? matchState.overTotals : (innings1State?.overTotals ?? []);
    const inn2Overs = matchState.innings === 2 ? matchState.overTotals : [];
    const count = Math.max(inn1Overs.length, inn2Overs.length);
    let cum1 = 0;
    let cum2 = 0;
    return Array.from({ length: count }, (_, idx) => {
      const has1 = idx < inn1Overs.length;
      const has2 = idx < inn2Overs.length;
      const r1 = has1 ? (inn1Overs[idx] ?? 0) : null;
      const r2 = has2 ? (inn2Overs[idx] ?? 0) : null;
      if (r1 !== null) cum1 += r1;
      if (r2 !== null) cum2 += r2;
      return {
        over: `${idx + 1}`,
        inn1Runs: r1,
        inn2Runs: r2,
        cum1: has1 ? cum1 : null,
        cum2: has2 ? cum2 : null,
        crr1: has1 ? Number((cum1 / (idx + 1)).toFixed(2)) : null,
        crr2: has2 ? Number((cum2 / (idx + 1)).toFixed(2)) : null,
      };
    });
  }, [innings1State?.overTotals, matchState.innings, matchState.overTotals, realDisplay]);

  const activeEvents = useMemo(() => {
    if (realDisplay && realInningsStates && realInningsStates.length > 0) {
      return realInningsStates.flatMap((s) => s.events);
    }
    return matchState.events;
  }, [matchState.events, realDisplay, realInningsStates]);

  const outcomeMix = useMemo(() => {
    let dots = 0;
    let singlesTwosThrees = 0;
    let fours = 0;
    let sixes = 0;
    let wickets = 0;
    let extras = 0;
    for (const e of activeEvents) {
      if (e.isWicket) wickets += 1;
      else if (e.runsOffBat === 6) sixes += 1;
      else if (e.runsOffBat === 4) fours += 1;
      else if (e.extras > 0) extras += 1;
      else if (e.runsOffBat === 0) dots += 1;
      else singlesTwosThrees += 1;
    }
    return [
      { name: "Dots", value: dots, color: "#94A39D" },
      { name: "1s–3s", value: singlesTwosThrees, color: "#087F5B" },
      { name: "4s", value: fours, color: "#173D32" },
      { name: "6s", value: sixes, color: "#D4A72C" },
      { name: "Wickets", value: wickets, color: "#C83C49" },
      { name: "Extras", value: extras, color: "#68756F" },
    ].filter((x) => x.value > 0);
  }, [activeEvents]);

  const activePartnership = matchState.partnerships.find((p) => p.active);
  const last12Runs = matchState.events
    .slice(0, 12)
    .reduce((sum, e) => sum + e.runsOffBat + e.extras, 0);
  const pressure = computePressureBreakdown(
    matchState.target,
    matchState.totalRuns,
    matchState.wickets,
    matchState.legalBalls,
    matchState.maxOvers,
    last12Runs,
    activePartnership?.runs ?? 0,
  );

  const totalBalls = activeEvents.length;
  const dotPct =
    totalBalls > 0
      ? Math.round(
          (activeEvents.filter((e) => e.runsOffBat === 0 && e.extras === 0 && !e.isWicket).length /
            totalBalls) *
            100,
        )
      : 0;
  const boundaryRuns = activeEvents.reduce(
    (s, e) => s + (e.runsOffBat === 4 || e.runsOffBat === 6 ? e.runsOffBat : 0),
    0,
  );
  const boundaryPct =
    matchState.totalRuns > 0 ? Math.round((boundaryRuns / matchState.totalRuns) * 100) : 0;

  const sortedBatters = Object.values(matchState.batters).sort((a, b) => b.runs - a.runs);
  const spotlightBatter = sortedBatters[0];
  const roster = sortedBatters.slice(0, 6);
  const hasSecondInnings = realDisplay
    ? overData.some((d) => d.inn2Runs !== null || d.cum2 !== null)
    : matchState.innings === 2;

  return (
    <div className="space-y-5">
      {/* Honest Tracking Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] px-4 py-3 text-xs text-[#68756F]">
        <Info className="mt-0.5 size-4 shrink-0 text-[#087F5B]" />
        <p>
          {realDisplay
            ? `All charts derive strictly from verified ${realDisplay.provider === "sportmonks" ? "Sportmonks" : "SportScore"} data for ${realDisplay.homeName} vs ${realDisplay.awayName}. Missing metrics are never fabricated.`
            : "All charts derive strictly from released ball-by-ball events (zero future overs plotted). Optical shot coordinates and Hawk-Eye trajectories are never fabricated."}
        </p>
      </div>

      {/* Win Probability History */}
      {(realDisplay || winProbHistory.length > 0) && (
        <WinProbabilityCard state={matchState} history={winProbHistory} realDisplay={realDisplay} />
      )}

      {/* Spotlight Player Banner (Deep Forest Emerald — NO black/blue/cyan) */}
      {spotlightBatter ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="flex flex-col justify-between gap-6 rounded-2xl border border-[#173D32] bg-[#173D32] p-6 text-white shadow-[var(--shadow-card)] sm:p-7">
            <div className="flex flex-wrap items-center gap-4">
              <TeamCrest
                code={matchState.battingTeam}
                label={realDisplay?.battingShort}
                logoUrl={realDisplay?.battingLogo}
                teamName={realDisplay?.battingName}
                size={46}
              />
              <PlayerPortrait
                name={spotlightBatter.name}
                team={matchState.battingTeam === "CPC" ? "CPC" : "HBH"}
                size={60}
              />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#D4A72C]">
                  Innings Performance Spotlight
                </p>
                <h3 className="font-display text-3xl font-extrabold tracking-tight">
                  {spotlightBatter.name}
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 tabular-nums">
              {[
                { label: "Runs", value: spotlightBatter.runs, highlight: true },
                {
                  label: "Strike Rate",
                  value:
                    spotlightBatter.balls > 0
                      ? ((spotlightBatter.runs / spotlightBatter.balls) * 100).toFixed(1)
                      : "0.0",
                },
                { label: "Balls", value: spotlightBatter.balls },
                { label: "4s", value: spotlightBatter.fours },
                { label: "6s", value: spotlightBatter.sixes },
                { label: "Dot %", value: `${dotPct}%` },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-white/75">
                    {stat.label}
                  </p>
                  <p
                    className={`font-display text-2xl font-extrabold leading-tight ${
                      stat.highlight ? "text-[#F5D67B]" : "text-white"
                    }`}
                  >
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <aside className="rounded-2xl border border-[#E1E7E3] bg-white p-5 shadow-[var(--shadow-card)]">
            <h4 className="mb-3 text-sm font-bold text-[#18231F]">Batting Snapshot</h4>
            <div className="divide-y divide-[#E1E7E3]">
              {roster.map((b) => (
                <div key={b.name} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PlayerPortrait
                      name={b.name}
                      team={matchState.battingTeam === "CPC" ? "CPC" : "HBH"}
                      size={30}
                    />
                    <span className="truncate font-medium text-[#18231F]">{b.name}</span>
                  </div>
                  <span className="shrink-0 font-display text-base font-bold tabular-nums text-[#087F5B]">
                    {b.runs}
                    <span className="font-sans text-xs font-normal text-[#68756F]">
                      ({b.balls})
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </aside>
        </div>
      ) : null}

      {/* Pressure & Boundary KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-4">
        {[
          {
            label: "Batting Pressure",
            value: pressure.battingPressure,
            unit: "/100",
            color: "bg-[#087F5B]",
          },
          {
            label: "Bowling Control",
            value: pressure.bowlingPressure,
            unit: "/100",
            color: "bg-[#173D32]",
          },
          { label: "Boundary Run %", value: boundaryPct, unit: "%", color: "bg-[#D4A72C]" },
          { label: "Dot Ball %", value: dotPct, unit: "%", color: "bg-[#68756F]" },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-[#E1E7E3] bg-white p-4 shadow-[var(--shadow-card)]"
          >
            <p className="text-xs font-semibold text-[#68756F]">{kpi.label}</p>
            <div className="mt-1.5 flex items-baseline gap-1 tabular-nums">
              <span className="font-display text-3xl font-extrabold text-[#18231F]">
                {kpi.value}
              </span>
              <span className="text-xs text-[#68756F]">{kpi.unit}</span>
            </div>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[#F4F7F5]">
              <div
                className={`h-full rounded-full transition-all duration-300 ${kpi.color}`}
                style={{ width: `${Math.min(100, Math.max(0, kpi.value))}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Charts: Worm + Manhattan */}
      {overData.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E1E7E3] bg-white p-10 text-center">
          <p className="text-sm font-bold text-[#18231F]">Charts waiting for first delivery</p>
          <p className="mt-1 text-xs text-[#68756F]">
            Manhattan, Worm, and Run Rate charts update automatically as each over begins.
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-5 xl:grid-cols-2">
            <section className="rounded-xl border border-[#E1E7E3] bg-white p-5 shadow-[var(--shadow-card)]">
              <h3 className="text-sm font-bold text-[#18231F]">Cumulative Score (Worm)</h3>
              <p className="mb-3 text-xs text-[#68756F]">Released overs progression</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={overData}>
                    <defs>
                      <linearGradient id="wormHbh" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#087F5B" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#087F5B" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E1E7E3" />
                    <XAxis dataKey="over" stroke="#68756F" fontSize={11} />
                    <YAxis stroke="#68756F" fontSize={11} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Area
                      type="monotone"
                      dataKey="cum1"
                      name={`${inn1Label} (1st Inn)`}
                      stroke="#087F5B"
                      strokeWidth={2.5}
                      fill="url(#wormHbh)"
                      isAnimationActive={false}
                    />
                    {hasSecondInnings && (
                      <Line
                        type="monotone"
                        dataKey="cum2"
                        name={`${inn2Label} (2nd Inn)`}
                        stroke="#C83C49"
                        strokeWidth={2.5}
                        dot={false}
                        isAnimationActive={false}
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-xl border border-[#E1E7E3] bg-white p-5 shadow-[var(--shadow-card)]">
              <h3 className="text-sm font-bold text-[#18231F]">Runs per Over (Manhattan)</h3>
              <p className="mb-3 text-xs text-[#68756F]">
                {hasSecondInnings ? `${inn1Label} vs ${inn2Label}` : batCode}
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E1E7E3" />
                    <XAxis dataKey="over" stroke="#68756F" fontSize={11} />
                    <YAxis stroke="#68756F" fontSize={11} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar
                      dataKey="inn1Runs"
                      name={inn1Label}
                      fill="#087F5B"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                    {hasSecondInnings && (
                      <Bar
                        dataKey="inn2Runs"
                        name={inn2Label}
                        fill="#C83C49"
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={false}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <section className="rounded-xl border border-[#E1E7E3] bg-white p-5 shadow-[var(--shadow-card)]">
              <h3 className="mb-3 text-sm font-bold text-[#18231F]">Run Rate Comparison</h3>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={overData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E1E7E3" />
                    <XAxis dataKey="over" stroke="#68756F" fontSize={11} />
                    <YAxis stroke="#68756F" fontSize={11} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Line
                      type="monotone"
                      dataKey="crr1"
                      name={`${inn1Label} CRR`}
                      stroke="#087F5B"
                      strokeWidth={2.5}
                      dot={{ r: 2.5 }}
                      isAnimationActive={false}
                    />
                    {hasSecondInnings && (
                      <Line
                        type="monotone"
                        dataKey="crr2"
                        name={`${inn2Label} CRR`}
                        stroke="#C83C49"
                        strokeWidth={2.5}
                        dot={{ r: 2.5 }}
                        isAnimationActive={false}
                      />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-xl border border-[#E1E7E3] bg-white p-5 shadow-[var(--shadow-card)]">
              <h3 className="mb-3 text-sm font-bold text-[#18231F]">Delivery Outcome Mix</h3>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={outcomeMix}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={74}
                      paddingAngle={2}
                      isAnimationActive={false}
                    >
                      {outcomeMix.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs tabular-nums text-[#68756F]">
                {outcomeMix.map((item) => (
                  <span key={item.name} className="inline-flex items-center gap-1.5">
                    <span
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.name}: <strong className="text-[#18231F]">{item.value}</strong>
                  </span>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
