import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { DemoBadge, SectionHeading } from "@/components/site/primitives";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { firstInningsOversCPC, playersCatalog } from "@/data/platform-data";
import {
  calculateRequiredRunRate,
  computeOverMomentum,
  computePressureBreakdown,
  formatOvers,
} from "@/lib/cricket-engine";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/analytics")({
  head: () => ({
    meta: [
      { title: "Analytics & Tactical Intelligence | KRIKBUZZ LIVE" },
      {
        name: "description",
        content:
          "Pressure Meter, Match Momentum, Player Focus, Tactical Match Map, and What If Cricket simulator.",
      },
    ],
  }),
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const { matchState } = useKrikbuzz();
  const [p1Id, setP1Id] = useState(playersCatalog[0]!.id);
  const [p2Id, setP2Id] = useState(playersCatalog[2]!.id);
  const [extraRuns, setExtraRuns] = useState(0);
  const [removedWickets, setRemovedWickets] = useState(0);
  const [outcomeFilter, setOutcomeFilter] = useState<"ALL" | "4" | "6" | "W">("ALL");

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

  const momentumData = matchState.overTotals.map((r, i) => ({
    over: `Ov ${i + 1}`,
    hbh: computeOverMomentum(r, i === 4 || i === 7 || i === 12 || i === 14 ? 1 : 0),
    runs: r,
    cpc: firstInningsOversCPC[i] ?? 0,
  }));

  const p1 = playersCatalog.find((p) => p.id === p1Id) ?? playersCatalog[0]!;
  const p2 = playersCatalog.find((p) => p.id === p2Id) ?? playersCatalog[2]!;

  // Deterministic What-If Scenario Explorer
  const simRuns = matchState.totalRuns + extraRuns;
  const simWickets = Math.max(0, matchState.wickets - removedWickets);
  const baseRRR =
    calculateRequiredRunRate(
      matchState.target,
      matchState.totalRuns,
      matchState.legalBalls,
      matchState.maxOvers,
    ) ?? 0;
  const simRRR =
    calculateRequiredRunRate(
      matchState.target,
      simRuns,
      matchState.legalBalls,
      matchState.maxOvers,
    ) ?? 0;

  const shotEvents = matchState.events.filter((e) => {
    if (outcomeFilter === "ALL") return true;
    return e.outcome === outcomeFilter;
  });

  const fielders = [
    { label: "WK", x: 50, y: 80 },
    { label: "Slip", x: 58, y: 78 },
    { label: "Mid-off", x: 40, y: 40 },
    { label: "Cover", x: 25, y: 48 },
    { label: "Point", x: 20, y: 65 },
    { label: "Long-on", x: 68, y: 15 },
    { label: "Deep MW", x: 85, y: 42 },
    { label: "Fine Leg", x: 75, y: 85 },
    { label: "Third", x: 22, y: 84 },
  ];

  return (
    <div className="shell py-10 sm:py-14 space-y-8">
      <SectionHeading
        eyebrow="Advanced Intelligence"
        title="Pressure, Momentum & Tactics"
        text="Transparent mathematical models and illustrative tracking layouts. Not scientifically validated win guarantees."
        action={<DemoBadge label="Illustrative demo model" />}
      />

      {/* Pressure Meter */}
      <section className="glass rounded-3xl p-5 sm:p-6">
        <h2 className="font-display text-2xl font-bold uppercase">Match Pressure Meter</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { label: "Batting Pressure", val: pressure.battingPressure, tone: "bg-live" },
            { label: "Bowling Pressure", val: pressure.bowlingPressure, tone: "bg-primary" },
            { label: "Required Rate Pressure", val: pressure.rrrPressure, tone: "bg-gold" },
            { label: "Scoring Pressure", val: pressure.scoringPressure, tone: "bg-purple" },
            { label: "Wicket Pressure", val: pressure.wicketPressure, tone: "bg-live" },
            {
              label: "Partnership Stability",
              val: pressure.partnershipStability,
              tone: "bg-pitch",
            },
          ].map((m) => (
            <div key={m.label} className="rounded-xl bg-background/50 p-3.5">
              <div className="flex justify-between text-xs font-semibold">
                <span>{m.label}</span>
                <span className="tabular-nums">{m.val}/100</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
                <div
                  className={cn("h-full rounded-full transition-all", m.tone)}
                  style={{ width: `${m.val}%` }}
                />
              </div>
            </div>
          ))}
        </div>
        <ul className="mt-4 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
          {pressure.factors.map((f) => (
            <li key={f}>• {f}</li>
          ))}
        </ul>
      </section>

      {/* Momentum & Tactical Map */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="glass rounded-3xl p-5">
          <h2 className="mb-1 font-display text-2xl font-bold uppercase">Match Momentum</h2>
          <p className="mb-4 text-xs text-muted-foreground">
            Formula: (overRuns - 8.5) × 6 − (wickets × 22), clamped −50 to +50
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={momentumData}>
                <CartesianGrid stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
                <XAxis dataKey="over" tick={{ fill: "#A6B3C5", fontSize: 10 }} />
                <YAxis domain={[-50, 50]} tick={{ fill: "#A6B3C5", fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    background: "#101B30",
                    border: "1px solid rgba(255,255,255,0.12)",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="hbh"
                  stroke="#39A9FF"
                  fill="#39A9FF"
                  fillOpacity={0.22}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="glass rounded-3xl p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-bold uppercase">Tactical Match Map</h2>
              <p className="text-[0.65rem] text-gold">
                Illustrative shot zones &amp; fielding positions (demo)
              </p>
            </div>
            <div className="flex gap-1">
              {(["ALL", "4", "6", "W"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setOutcomeFilter(f)}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-semibold",
                    outcomeFilter === f
                      ? "bg-brand text-primary-foreground"
                      : "bg-secondary text-muted-foreground",
                  )}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <svg
            viewBox="0 0 100 100"
            className="mx-auto max-w-xs w-full"
            role="img"
            aria-label="Tactical cricket field map"
          >
            <circle
              cx="50"
              cy="50"
              r="46"
              fill="var(--pitch)"
              fillOpacity="0.12"
              stroke="var(--pitch)"
              strokeOpacity="0.4"
            />
            <circle
              cx="50"
              cy="50"
              r="24"
              fill="none"
              stroke="var(--border)"
              strokeDasharray="2 2"
            />
            <rect
              x="47"
              y="42"
              width="6"
              height="16"
              rx="1"
              fill="var(--gold)"
              fillOpacity="0.45"
            />
            {shotEvents.map((e) => {
              const rad = ((e.shotZone ?? 90) * Math.PI) / 180;
              const dist = (e.shotDistance ?? 0.5) * 44;
              const tx = 50 + Math.sin(rad) * dist;
              const ty = 50 - Math.cos(rad) * dist;
              const color = e.isWicket
                ? "var(--live)"
                : e.runsOffBat === 6
                  ? "var(--pitch)"
                  : e.runsOffBat === 4
                    ? "var(--primary)"
                    : "var(--gold)";
              return (
                <line
                  key={e.eventId}
                  x1="50"
                  y1="50"
                  x2={tx}
                  y2={ty}
                  stroke={color}
                  strokeWidth={e.runsOffBat >= 4 ? "1.4" : "0.8"}
                  strokeOpacity="0.85"
                />
              );
            })}
            {fielders.map((f) => (
              <g key={f.label}>
                <circle cx={f.x} cy={f.y} r="1.8" fill="#fff" />
                <text
                  x={f.x}
                  y={f.y - 2.6}
                  textAnchor="middle"
                  fontSize="2.7"
                  fill="var(--muted-foreground)"
                >
                  {f.label}
                </text>
              </g>
            ))}
          </svg>
        </section>
      </div>

      {/* Player Focus Comparison */}
      <section className="glass rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-bold uppercase">
            Player Focus &amp; Comparison
          </h2>
          <div className="flex gap-2">
            <select
              value={p1Id}
              onChange={(e) => setP1Id(e.target.value)}
              className="rounded-lg border bg-background/70 px-2.5 py-1.5 text-xs"
            >
              {playersCatalog.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              value={p2Id}
              onChange={(e) => setP2Id(e.target.value)}
              className="rounded-lg border bg-background/70 px-2.5 py-1.5 text-xs"
            >
              {playersCatalog.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {[p1, p2].map((p) => (
            <div key={p.id} className="rounded-2xl border bg-background/40 p-4">
              <div className="flex items-center gap-3">
                <img
                  src={p.image}
                  alt={p.name}
                  className="size-14 rounded-full border-2 border-primary object-cover"
                />
                <div>
                  <p className="font-display text-2xl font-bold leading-none">{p.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.role} · {p.team} · {p.battingStyle}
                  </p>
                </div>
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-lg bg-secondary/50 p-2">
                  <dt className="text-muted-foreground">Runs</dt>
                  <dd className="font-bold">{p.runs}</dd>
                </div>
                <div className="rounded-lg bg-secondary/50 p-2">
                  <dt className="text-muted-foreground">SR</dt>
                  <dd className="font-bold">{p.strikeRate}</dd>
                </div>
                <div className="rounded-lg bg-secondary/50 p-2">
                  <dt className="text-muted-foreground">Avg</dt>
                  <dd className="font-bold">{p.average}</dd>
                </div>
                <div className="rounded-lg bg-secondary/50 p-2">
                  <dt className="text-muted-foreground">Boundary %</dt>
                  <dd className="font-bold">{p.boundaryPct}%</dd>
                </div>
                <div className="rounded-lg bg-secondary/50 p-2">
                  <dt className="text-muted-foreground">Dot %</dt>
                  <dd className="font-bold">{p.dotBallPct}%</dd>
                </div>
                <div className="rounded-lg bg-secondary/50 p-2">
                  <dt className="text-muted-foreground">Economy</dt>
                  <dd className="font-bold">{p.economy}</dd>
                </div>
              </dl>
              <p className="mt-3 text-xs text-muted-foreground">
                Milestones: {p.milestones.join(" · ")}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* What If Cricket Explorer */}
      <section className="glass rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold uppercase">What If Cricket Explorer</h2>
            <p className="text-xs text-muted-foreground">
              Deterministic hypothetical calculation — NOT an actual match outcome.
            </p>
          </div>
          <DemoBadge label="Hypothetical scenario" />
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-4 text-sm">
            <div>
              <label className="text-xs text-muted-foreground">
                Add hypothetical runs: <strong className="text-foreground">+{extraRuns}</strong>
              </label>
              <input
                type="range"
                min={0}
                max={24}
                step={2}
                value={extraRuns}
                onChange={(e) => setExtraRuns(Number(e.target.value))}
                className="mt-1 w-full accent-[var(--pitch)]"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">
                If wickets had not fallen:{" "}
                <strong className="text-foreground">−{removedWickets}</strong>
              </label>
              <input
                type="range"
                min={0}
                max={2}
                step={1}
                value={removedWickets}
                onChange={(e) => setRemovedWickets(Number(e.target.value))}
                className="mt-1 w-full accent-[var(--primary)]"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Assumptions: Keeps overs bowled constant ({formatOvers(matchState.legalBalls)}) and
              target fixed at {matchState.target ?? "N/A"}.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-2xl bg-background/50 p-4">
              <p className="text-[0.65rem] uppercase text-muted-foreground">Actual State</p>
              <p className="mt-1 font-display text-4xl font-bold">
                {matchState.totalRuns}/{matchState.wickets}
              </p>
              <p className="text-xs text-muted-foreground">RRR {baseRRR.toFixed(2)}</p>
            </div>
            <div className="rounded-2xl border border-pitch/40 bg-pitch/10 p-4">
              <p className="text-[0.65rem] uppercase text-pitch">Hypothetical</p>
              <p className="mt-1 font-display text-4xl font-bold text-pitch">
                {simRuns}/{simWickets}
              </p>
              <p className="text-xs text-muted-foreground">RRR {simRRR.toFixed(2)}</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
