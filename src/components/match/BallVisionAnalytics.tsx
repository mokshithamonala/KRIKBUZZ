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

import { TeamCrest } from "@/components/site/TeamCrest";
import { firstInningsOversCPC } from "@/data/platform-data";
import { computePressureBreakdown } from "@/lib/cricket-engine";
import { teams } from "@/lib/demo-data";
import { cn } from "@/lib/utils";
import type { EngineMatchState } from "@/types/cricket";

interface BallVisionAnalyticsProps {
  matchState: EngineMatchState;
}

const TOOLTIP_STYLE = {
  backgroundColor: "oklch(0.155 0.024 258)",
  border: "1px solid rgba(255,255,255,0.14)",
  borderRadius: "0.75rem",
  color: "#f8fafc",
  fontSize: "13px",
};

function initialsOf(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() ?? "")
    .join("");
}

export function BallVisionAnalytics({ matchState }: BallVisionAnalyticsProps) {
  const batCode = teams[matchState.battingTeam].code;
  const bowlCode = teams[matchState.bowlingTeam].code;

  const overData = useMemo(() => {
    const maxLen = Math.max(matchState.overTotals.length, firstInningsOversCPC.length);
    let cumBat = 0;
    let cumBowl = 0;
    return Array.from({ length: maxLen }, (_, idx) => {
      const batRuns = matchState.overTotals[idx] ?? 0;
      const bowlRuns = firstInningsOversCPC[idx] ?? 0;
      const hasBat = idx < matchState.overTotals.length;
      if (hasBat) cumBat += batRuns;
      cumBowl += bowlRuns;
      return {
        over: `${idx + 1}`,
        batRuns: hasBat ? batRuns : null,
        bowlRuns,
        cumBat: hasBat ? cumBat : null,
        cumBowl,
        crrBat: hasBat ? Number((cumBat / (idx + 1)).toFixed(2)) : null,
        crrBowl: Number((cumBowl / (idx + 1)).toFixed(2)),
      };
    });
  }, [matchState.overTotals]);

  const outcomeMix = useMemo(() => {
    let dots = 0;
    let onesTwosThrees = 0;
    let fours = 0;
    let sixes = 0;
    let wickets = 0;
    let extras = 0;
    for (const e of matchState.events) {
      if (e.isWicket) wickets += 1;
      else if (e.runsOffBat === 6) sixes += 1;
      else if (e.runsOffBat === 4) fours += 1;
      else if (e.extras > 0) extras += 1;
      else if (e.runsOffBat === 0) dots += 1;
      else onesTwosThrees += 1;
    }
    return [
      { name: "Dots", value: dots, color: "oklch(0.5 0.02 258)" },
      { name: "1s–3s", value: onesTwosThrees, color: "oklch(0.72 0.16 218)" },
      { name: "4s", value: fours, color: "oklch(0.84 0.12 208)" },
      { name: "6s", value: sixes, color: "oklch(0.78 0.17 154)" },
      { name: "Wickets", value: wickets, color: "oklch(0.63 0.23 24)" },
      { name: "Extras", value: extras, color: "oklch(0.83 0.13 86)" },
    ].filter((x) => x.value > 0);
  }, [matchState.events]);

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

  const sortedBatters = Object.values(matchState.batters).sort((a, b) => b.runs - a.runs);
  const spotlightBatter = sortedBatters[0];
  const roster = sortedBatters.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Honest Tracking Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-border bg-surface px-5 py-3.5 text-sm text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" />
        <p>
          All charts below derive directly from recorded ball-by-ball events. Optical shot coordinates, Hawk-Eye trajectories, and ball-speed tracking are never fabricated when no tracking feed is attached.
        </p>
      </div>

      {/* Player Analytics Spotlight Banner + Right Roster (inspired by reference dashboard) */}
      {spotlightBatter ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="relative isolate flex flex-col justify-between gap-6 overflow-hidden rounded-2xl border border-cyan-400/25 bg-[#061325] p-6 text-white shadow-xl sm:p-8">
            <img
              src="/assets/cricket-batter.jpg"
              alt="Batter action spotlight"
              loading="lazy"
              className="pointer-events-none absolute inset-y-0 right-0 -z-20 h-full w-full object-cover object-[72%_18%] opacity-50 sm:w-[62%]"
              style={{
                WebkitMaskImage:
                  "linear-gradient(to left, rgba(0,0,0,0.92) 30%, rgba(0,0,0,0.35) 68%, transparent 100%)",
                maskImage:
                  "linear-gradient(to left, rgba(0,0,0,0.92) 30%, rgba(0,0,0,0.35) 68%, transparent 100%)",
              }}
            />
            <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#061325] via-[#061325]/90 to-transparent" />

            <div className="relative flex flex-wrap items-center gap-4">
              <TeamCrest code={matchState.battingTeam} size="md" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-cyan-300">
                  Innings Performance Spotlight
                </p>
                <h3 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                  {spotlightBatter.name}
                </h3>
                <div className="mt-1.5 h-1 w-24 rounded-full bg-gradient-to-r from-cyan-400 to-lime-400" />
              </div>
            </div>

            <div className="relative grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 tabular-nums">
              {[
                { label: "Runs", value: spotlightBatter.runs, highlight: true },
                {
                  label: "Strike Rate",
                  value:
                    spotlightBatter.balls > 0
                      ? ((spotlightBatter.runs / spotlightBatter.balls) * 100).toFixed(1)
                      : "0.0",
                  highlight: false,
                },
                { label: "Balls", value: spotlightBatter.balls, highlight: false },
                { label: "Boundaries", value: spotlightBatter.fours + spotlightBatter.sixes, highlight: false },
                { label: "Fours", value: spotlightBatter.fours, highlight: false },
                { label: "Sixes", value: spotlightBatter.sixes, highlight: false },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-cyan-400/25 bg-[#0b1f38]/82 px-3.5 py-3 backdrop-blur-sm"
                >
                  <div className="mb-1.5 h-0.5 w-7 rounded-full bg-gradient-to-r from-cyan-400 to-lime-400" />
                  <p className="text-[0.68rem] font-medium uppercase tracking-wider text-slate-300">
                    {stat.label}
                  </p>
                  <p
                    className={cn(
                      "font-score text-3xl font-bold leading-tight",
                      stat.highlight ? "text-lime-300" : "text-white",
                    )}
                  >
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <aside className="ott-panel rounded-2xl p-5">
            <h4 className="mb-3 text-sm font-bold tracking-tight text-foreground">
              Batting Order Snapshot
            </h4>
            <div className="divide-y divide-border/55">
              {roster.map((b) => (
                <div key={b.name} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-elevated text-xs font-bold">
                      {initialsOf(b.name)}
                    </span>
                    <span className="truncate font-medium text-foreground">{b.name}</span>
                  </div>
                  <span className="shrink-0 font-score text-lg font-bold tabular-nums text-primary-glow">
                    {b.runs}
                    <span className="font-sans text-xs font-normal text-muted-foreground">({b.balls})</span>
                  </span>
                </div>
              ))}
            </div>
          </aside>
        </div>
      ) : null}

      {/* Momentum & Pressure Meters */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Batting Pressure Index", value: pressure.battingPressure, note: "From RRR, wickets & last 12 balls" },
          { label: "Bowling Control Index", value: pressure.bowlingPressure, note: "Inverse pressure balance" },
          { label: "Wicket Impact", value: matchState.wickets * 10, note: `${matchState.wickets}/10 wickets lost` },
        ].map((kpi) => (
          <div key={kpi.label} className="ott-panel rounded-2xl p-5">
            <p className="text-sm font-medium text-muted-foreground">{kpi.label}</p>
            <div className="mt-2 flex items-baseline justify-between tabular-nums">
              <span className="font-score text-4xl font-bold text-foreground">{kpi.value}</span>
              <span className="text-xs text-muted-foreground">/ 100</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-elevated">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, kpi.value))}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{kpi.note}</p>
          </div>
        ))}
      </div>

      {/* Primary Charts: Area Worm + Manhattan Bars */}
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="ott-panel rounded-2xl p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold">Cumulative Score (Worm)</h3>
              <p className="text-xs text-muted-foreground">Innings progression over by over</p>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={overData}>
                <defs>
                  <linearGradient id="wormBatGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="oklch(0.72 0.16 218)" stopOpacity={0.42} />
                    <stop offset="95%" stopColor="oklch(0.72 0.16 218)" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" />
                <XAxis dataKey="over" stroke="rgba(255,255,255,0.55)" fontSize={12} />
                <YAxis stroke="rgba(255,255,255,0.55)" fontSize={12} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                <Area
                  type="monotone"
                  dataKey="cumBat"
                  name={batCode}
                  stroke="oklch(0.72 0.16 218)"
                  strokeWidth={2.5}
                  fill="url(#wormBatGrad)"
                />
                <Line
                  type="monotone"
                  dataKey="cumBowl"
                  name={bowlCode}
                  stroke="oklch(0.72 0.03 258)"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="ott-panel rounded-2xl p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold">Runs per Over (Manhattan)</h3>
              <p className="text-xs text-muted-foreground">{batCode} vs {bowlCode}</p>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overData}>
                <defs>
                  <linearGradient id="kbCyanLimeBar" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#a3e635" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#06b6d4" stopOpacity={0.92} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" />
                <XAxis dataKey="over" stroke="rgba(255,255,255,0.55)" fontSize={12} />
                <YAxis stroke="rgba(255,255,255,0.55)" fontSize={12} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                <Bar dataKey="bowlRuns" name={bowlCode} fill="rgba(148,163,184,0.38)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="batRuns" name={batCode} fill="url(#kbCyanLimeBar)" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Run Rate + Outcome Mix */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="ott-panel rounded-2xl p-5 sm:p-6">
          <h3 className="mb-4 text-base font-bold">Run Rate Comparison</h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={overData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" />
                <XAxis dataKey="over" stroke="rgba(255,255,255,0.55)" fontSize={12} />
                <YAxis stroke="rgba(255,255,255,0.55)" fontSize={12} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                <Line type="monotone" dataKey="crrBowl" name={`${bowlCode} CRR`} stroke="oklch(0.65 0.03 258)" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="crrBat" name={`${batCode} CRR`} stroke="oklch(0.83 0.13 86)" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="ott-panel rounded-2xl p-5 sm:p-6">
          <h3 className="mb-4 text-base font-bold">Delivery Outcome Mix</h3>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={outcomeMix}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={2}
                >
                  {outcomeMix.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-muted-foreground tabular-nums">
            {outcomeMix.map((item) => (
              <span key={item.name} className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                {item.name}: <strong className="text-foreground">{item.value}</strong>
              </span>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
