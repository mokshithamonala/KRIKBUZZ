import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Gamepad2,
  Radio,
  Server,
  ShieldAlert,
  Video,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { AdminKpiCard } from "@/components/layout/AdminShell";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { hackathonApi, isBackendConfigured, type ServicesHealthResponse } from "@/lib/api";
import { formatOvers } from "@/lib/cricket-engine";
import { teams } from "@/lib/demo-data";

export const Route = createFileRoute("/admin/")({
  component: AdminOverviewPage,
});

const ACTIVITY_SERIES = [
  { window: "17:00", predictions: 310, chat: 420 },
  { window: "18:00", predictions: 580, chat: 790 },
  { window: "19:00", predictions: 940, chat: 1210 },
  { window: "19:30", predictions: 1280, chat: 1640 },
  { window: "19:55", predictions: 1490, chat: 1842 },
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
    connectionStatus,
  } = useKrikbuzz();

  const liveMatches = matches.filter((m) => m.status === "LIVE").length;
  const openReports = chatReports.filter((r) => r.status === "pending").length;
  const openAnomalies = anomalies.filter((a) => a.status !== "resolved").length;
  const pendingWinners = rewardTransactions.filter(
    (t) => t.verificationStatus === "pending",
  ).length;
  const backendConfigured = isBackendConfigured();
  const [servicesHealth, setServicesHealth] = useState<ServicesHealthResponse | null>(null);

  useEffect(() => {
    if (!backendConfigured) return;
    let cancelled = false;
    hackathonApi
      .servicesHealth()
      .then((res) => {
        if (!cancelled) setServicesHealth(res);
      })
      .catch(() => {
        if (!cancelled) setServicesHealth(null);
      });
    return () => {
      cancelled = true;
    };
  }, [backendConfigured]);

  const serviceHealth = servicesHealth
    ? [
        {
          name: "Supabase PostgreSQL",
          state: servicesHealth.services.database.status,
          ok: servicesHealth.services.database.status === "connected",
        },
        {
          name: "Supabase Auth",
          state: servicesHealth.services.supabase_auth.status,
          ok: servicesHealth.services.supabase_auth.status === "configured",
        },
        {
          name: "Redis Cache / PubSub",
          state: servicesHealth.services.redis.status,
          ok: servicesHealth.services.redis.status === "connected",
        },
        {
          name: "CricketData Provider",
          state: servicesHealth.services.cricket_provider.configured
            ? `${servicesHealth.services.cricket_provider.stale ? "Stale cache" : "Configured"} (${servicesHealth.services.cricket_provider.budget_used ?? 0}/${servicesHealth.services.cricket_provider.budget_limit ?? 80} today)`
            : "Not configured",
          ok:
            servicesHealth.services.cricket_provider.configured &&
            !servicesHealth.services.cricket_provider.stale,
        },
        {
          name: "Ask AI / Gemini",
          state: servicesHealth.services.llm_provider.status,
          ok: servicesHealth.services.llm_provider.configured,
        },
        {
          name: "Authorized Video Feed",
          state: servicesHealth.services.video_provider.status,
          ok: servicesHealth.services.video_provider.configured,
        },
      ]
    : [
        { name: "Frontend Cricket Engine", state: "Demo Ready", ok: true },
        {
          name: "Realtime Event Stream",
          state: connectionStatus,
          ok: connectionStatus !== "OFFLINE",
        },
        {
          name: "FastAPI Backend API",
          state: backendConfigured ? "Unreachable" : "Not Configured (Demo)",
          ok: false,
        },
        { name: "Authorized Video Feed", state: "ECN Replay Only", ok: true },
        { name: "Gemini Grounded AI", state: "Backend env required", ok: false },
      ];

  return (
    <div className="space-y-6">
      {/* Top Broadcast Control Strip */}
      <div className="ott-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div className="space-y-1">
          <p className="text-xs font-medium text-primary">Broadcast Operations Centre</p>
          <div className="flex flex-wrap items-baseline gap-3">
            <h2 className="font-display text-3xl font-bold tabular-nums">
              {teams[matchState.battingTeam].code} {matchState.totalRuns}/{matchState.wickets}
            </h2>
            <span className="text-sm text-muted-foreground tabular-nums">
              ({formatOvers(matchState.legalBalls)} ov) · Seq #{matchState.sequence} ·{" "}
              {matchState.status}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Striker: <strong className="text-foreground">{matchState.striker}</strong> · Bowler:{" "}
            <strong className="text-foreground">{matchState.currentBowler}</strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link to="/admin/simulator">
              <Gamepad2 className="size-4" />
              Ball Simulator
            </Link>
          </Button>
          <Button asChild variant="glass" size="sm">
            <Link to="/admin/live-control">
              <Radio className="size-4" />
              Live Control
            </Link>
          </Button>
          <Button asChild variant="glass" size="sm">
            <Link to="/admin/multicam">
              <Video className="size-4" />
              Feeds
            </Link>
          </Button>
          <Button asChild variant="glass" size="sm">
            <Link to="/match-centre">
              Fan View <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <AdminKpiCard
          label="Live Demo Matches"
          value={liveMatches}
          sub={`${matches.length} total fixtures`}
          tone="live"
        />
        <AdminKpiCard
          label="Roster Users"
          value={usersList.length}
          sub="Active dataset"
          tone="primary"
        />
        <AdminKpiCard
          label="Moderation Queue"
          value={openReports}
          sub="Pending reports"
          tone="gold"
        />
        <AdminKpiCard
          label="Open Anomalies"
          value={openAnomalies}
          sub="Integrity review"
          tone="purple"
        />
        <AdminKpiCard
          label="AI Queries"
          value={aiLogs.length}
          sub={`${pendingWinners} reward reviews`}
          tone="pitch"
        />
      </div>

      {/* Charts + Service Health */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="ott-panel rounded-2xl p-6 lg:col-span-7">
          <div className="mb-5 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-bold tracking-tight">Sample Engagement Windows</h3>
              <p className="text-sm text-muted-foreground">
                Illustrative predictions & chat volume (demo data)
              </p>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ACTIVITY_SERIES}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" />
                <XAxis dataKey="window" stroke="rgba(255,255,255,0.55)" fontSize={12} />
                <YAxis stroke="rgba(255,255,255,0.55)" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "oklch(0.155 0.024 258)",
                    border: "1px solid rgba(255,255,255,0.14)",
                    borderRadius: "0.75rem",
                    color: "#fff",
                    fontSize: "13px",
                  }}
                />
                <Bar
                  dataKey="predictions"
                  name="Predictions"
                  fill="oklch(0.72 0.16 218)"
                  radius={[5, 5, 0, 0]}
                />
                <Bar dataKey="chat" name="Chat" fill="oklch(0.78 0.17 154)" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="ott-panel rounded-2xl p-6 lg:col-span-5">
          <h3 className="mb-4 flex items-center gap-2 text-lg font-bold tracking-tight">
            <Server className="size-4 text-primary" />
            Service Status
          </h3>
          <div className="divide-y divide-border/55">
            {serviceHealth.map((svc) => (
              <div key={svc.name} className="flex items-center justify-between gap-3 py-3 text-sm">
                <span className="truncate font-medium text-foreground/90">{svc.name}</span>
                <span
                  className={
                    svc.ok
                      ? "inline-flex shrink-0 items-center gap-1.5 font-semibold text-pitch"
                      : "inline-flex shrink-0 items-center gap-1.5 font-semibold text-gold"
                  }
                >
                  {svc.ok ? (
                    <CheckCircle2 className="size-4" />
                  ) : (
                    <AlertTriangle className="size-4" />
                  )}
                  {svc.state}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Button asChild variant="glass" size="sm">
              <Link to="/admin/moderation">
                <ShieldAlert className="size-4" />
                Moderation ({openReports})
              </Link>
            </Button>
            <Button asChild variant="glass" size="sm">
              <Link to="/admin/settings">Settings</Link>
            </Button>
          </div>
        </section>
      </div>

      {/* Audit Log Stream */}
      <section className="ott-panel rounded-2xl p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold tracking-tight">Recent Audit Log</h3>
          <Link
            to="/admin/audit-logs"
            className="text-sm font-semibold text-primary hover:underline"
          >
            View All
          </Link>
        </div>
        <div className="divide-y divide-border/50">
          {auditLogs.slice(0, 6).map((log) => (
            <div
              key={log.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
            >
              <div>
                <span className="font-semibold text-primary-glow">{log.action}</span>
                <span className="mx-1.5 text-muted-foreground">·</span>
                <span className="text-foreground/90">{log.resource}</span>
              </div>
              <div className="text-muted-foreground tabular-nums">
                {log.actor} · {log.timestamp}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
