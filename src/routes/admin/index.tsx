import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Gamepad2,
  Radio,
  Server,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { AdminKpiCard } from "@/components/layout/AdminShell";
import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { formatOvers } from "@/lib/cricket-engine";
import { teams } from "@/lib/demo-data";

export const Route = createFileRoute("/admin/")({
  component: AdminOverviewPage,
});

const ACTIVITY_SERIES = [
  { hour: "17:00", predictions: 310, chat: 420 },
  { hour: "18:00", predictions: 580, chat: 790 },
  { hour: "19:00", predictions: 940, chat: 1210 },
  { hour: "19:30", predictions: 1280, chat: 1640 },
  { hour: "19:55", predictions: 1490, chat: 1842 },
];

const SERVICE_HEALTH = [
  { name: "Frontend Cricket Engine", state: "Operational (Local)", ok: true },
  { name: "Live Event Client", state: "Demo Simulated Stream", ok: true },
  { name: "FastAPI / PostgreSQL / Redis", state: "Backend Required", ok: false },
  { name: "Gemini / LLM Grounded API", state: "API Required (Demo engine)", ok: false },
  { name: "HLS / WebRTC MultiCam", state: "Provider Required", ok: false },
];

function AdminOverviewPage() {
  const {
    matches,
    matchState,
    usersList,
    chatReports,
    anomalies,
    auditLogs,
    rewardTransactions,
    aiLogs,
  } = useKrikbuzz();

  const liveMatches = matches.filter((m) => m.status === "LIVE").length;
  const openReports = chatReports.filter((r) => r.status === "pending").length;
  const openAnomalies = anomalies.filter((a) => a.status !== "resolved").length;
  const pendingWinners = rewardTransactions.filter((t) => t.verificationStatus === "pending").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl font-bold uppercase">Operations Overview</h2>
          <p className="text-sm text-muted-foreground">
            Live snapshot across matches, integrity queues, and engagement fixtures.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link to="/admin/simulator">
              <Gamepad2 className="size-4" />
              Open Ball Simulator
            </Link>
          </Button>
          <Button asChild variant="glass" size="sm">
            <Link to="/admin/live-control">
              <Radio className="size-4" />
              Live Control
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <AdminKpiCard label="Live Matches" value={liveMatches} sub={`${matches.length} total fixtures`} tone="live" />
        <AdminKpiCard label="Demo Users" value={usersList.length} sub="Local fixture roster" tone="primary" />
        <AdminKpiCard label="Pending Reports" value={openReports} sub="Moderation queue" tone="gold" />
        <AdminKpiCard label="Winner Queue" value={pendingWinners} sub="Awaiting review" tone="pitch" />
        <AdminKpiCard label="AI Queries" value={aiLogs.length} sub="Demo grounded engine" tone="purple" />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="glass rounded-3xl p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-2xl font-bold uppercase">Simulated Match Activity</h3>
              <p className="text-xs text-muted-foreground">Predictions & chat messages per window (sample data)</p>
            </div>
            <DemoBadge label="Demo metrics" />
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ACTIVITY_SERIES}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                <XAxis dataKey="hour" stroke="rgba(255,255,255,0.5)" fontSize={12} />
                <YAxis stroke="rgba(255,255,255,0.5)" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "oklch(0.185 0.034 262)",
                    borderColor: "rgba(255,255,255,0.12)",
                    borderRadius: "0.75rem",
                    color: "#fff",
                  }}
                />
                <Bar dataKey="predictions" name="Predictions" fill="oklch(0.66 0.2 252)" radius={[6, 6, 0, 0]} />
                <Bar dataKey="chat" name="Chat msgs" fill="oklch(0.76 0.17 158)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass rounded-3xl p-6 lg:col-span-5">
          <h3 className="mb-4 flex items-center gap-2 font-display text-2xl font-bold uppercase">
            <Server className="size-5 text-primary-glow" /> Service Readiness
          </h3>
          <div className="space-y-2.5">
            {SERVICE_HEALTH.map((svc) => (
              <div
                key={svc.name}
                className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/40 px-3.5 py-2.5 text-sm"
              >
                <span className="truncate font-medium">{svc.name}</span>
                <span
                  className={
                    svc.ok
                      ? "inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-pitch"
                      : "inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-gold"
                  }
                >
                  {svc.ok ? <CheckCircle2 className="size-3.5" /> : <AlertTriangle className="size-3.5" />}
                  {svc.state}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="glass rounded-3xl p-6 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-2xl font-bold uppercase">Active Match State</h3>
            <Button asChild variant="ghost" size="sm">
              <Link to="/match-centre">
                Fan View <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>
          <div className="rounded-2xl border border-primary/30 bg-primary/10 p-4">
            <p className="text-xs uppercase tracking-widest text-primary-glow">Match 24 · {matchState.status}</p>
            <p className="mt-1 font-display text-4xl font-bold tabular-nums">
              {teams[matchState.battingTeam].code} {matchState.totalRuns}/{matchState.wickets}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {formatOvers(matchState.legalBalls)} overs · Seq #{matchState.sequence} · Target {matchState.target ?? "—"}
            </p>
            <p className="mt-2 text-xs text-foreground/90">
              Striker: <strong>{matchState.striker}</strong> · Bowler: <strong>{matchState.currentBowler}</strong>
            </p>
          </div>

          <div className="mt-4 rounded-2xl border border-gold/30 bg-gold/5 p-4 text-sm">
            <p className="font-semibold text-gold">Open Anomalies: {openAnomalies}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Simulated integrity rules detect spam bursts, rapid locked predictions, and reconnect spikes.
            </p>
            <Button asChild variant="glass" size="sm" className="mt-3">
              <Link to="/admin/anomalies">Review Alerts</Link>
            </Button>
          </div>
        </div>

        <div className="glass rounded-3xl p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-2xl font-bold uppercase">Recent Audit Activity</h3>
            <Button asChild variant="ghost" size="sm">
              <Link to="/admin/audit-logs">View all</Link>
            </Button>
          </div>
          <div className="space-y-2">
            {auditLogs.slice(0, 6).map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-background/40 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-semibold text-primary-glow">{log.action}</span>
                  <span className="mx-2 text-muted-foreground">·</span>
                  <span className="text-foreground">{log.resource}</span>
                  {log.note ? <p className="mt-0.5 text-muted-foreground">{log.note}</p> : null}
                </div>
                <div className="text-right text-muted-foreground">
                  <p className="font-medium text-foreground">{log.actor}</p>
                  <p>{log.timestamp}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
