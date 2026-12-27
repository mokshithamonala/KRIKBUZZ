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
import {
  adminApi,
  adminOverviewApi,
  hackathonApi,
  type AdminSystemOverview,
  type ServicesHealthResponse,
} from "@/lib/api";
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
    isAuthenticated,
    user,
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
  const completedMatches = matches.filter((m) => m.status === "COMPLETED").length;
  const openReports = chatReports.filter((r) => r.status === "pending").length;
  const openAnomalies = anomalies.filter((a) => a.status !== "resolved").length;
  const pendingWinners = rewardTransactions.filter(
    (t) => t.verificationStatus === "pending",
  ).length;

  const [servicesHealth, setServicesHealth] = useState<ServicesHealthResponse | null>(null);
  const [overview, setOverview] = useState<AdminSystemOverview | null>(null);
  const [realAnalytics, setRealAnalytics] = useState<Record<string, unknown> | null>(null);
  const isProductionAdmin = isAuthenticated && user.role === "ADMIN";

  useEffect(() => {
    let cancelled = false;
    hackathonApi
      .servicesHealth()
      .then((res) => {
        if (!cancelled) setServicesHealth(res);
      })
      .catch(() => {
        if (!cancelled) setServicesHealth(null);
      });
    adminOverviewApi
      .systemOverview()
      .then((res) => {
        if (!cancelled) setOverview(res);
      })
      .catch(() => {
        if (!cancelled) setOverview(null);
      });
    if (isProductionAdmin) {
      adminApi
        .analytics()
        .then((res) => {
          if (!cancelled) setRealAnalytics(res);
        })
        .catch(() => {
          if (!cancelled) setRealAnalytics(null);
        });
    } else {
      setRealAnalytics(null);
    }
    return () => {
      cancelled = true;
    };
  }, [isProductionAdmin]);

  const serviceHealth = servicesHealth
    ? [
        {
          name: "Supabase PostgreSQL",
          state: servicesHealth.services.database.status,
          ok:
            servicesHealth.services.database.status === "connected" ||
            servicesHealth.services.database.status === "configured",
        },
        {
          name: "Supabase Auth",
          state: servicesHealth.services.supabase_auth.status,
          ok: servicesHealth.services.supabase_auth.configured,
        },
        {
          name: "Redis Cache / PubSub",
          state: servicesHealth.services.redis.status,
          ok:
            servicesHealth.services.redis.status === "connected" ||
            servicesHealth.services.redis.status === "configured",
        },
        {
          name: "CricketData Provider",
          state: servicesHealth.services.cricket_provider.configured
            ? servicesHealth.services.cricket_provider.status === "connected"
              ? `Connected${servicesHealth.services.cricket_provider.cached_count ? ` (${servicesHealth.services.cricket_provider.cached_count} matches)` : ""}`
              : servicesHealth.services.cricket_provider.status
            : "Not configured",
          ok: servicesHealth.services.cricket_provider.configured,
        },
        {
          name: "Ask AI / Gemini Voice",
          state: servicesHealth.services.llm_provider.configured
            ? `Configured (${servicesHealth.services.llm_provider.model ?? "gemini"})`
            : "Deterministic fallback",
          ok: servicesHealth.services.llm_provider.configured,
        },
        {
          name: "Authorized Video Feed",
          state: servicesHealth.services.video_provider.status,
          ok:
            servicesHealth.services.video_provider.configured ||
            servicesHealth.services.video_provider.status === "ecn_youtube_replay",
        },
      ]
    : [
        { name: "Frontend Cricket Engine", state: "Demo Ready", ok: true },
        {
          name: "Realtime Event Stream",
          state: connectionStatus,
          ok: connectionStatus !== "OFFLINE",
        },
        { name: "Authorized Video Feed", state: "ECN Replay Ready", ok: true },
      ];

  return (
    <div className="space-y-6">
      {/* Top Broadcast Control Strip */}
      <div className="ott-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-[#087F5B]">
            Broadcast Operations Centre
          </p>
          <div className="flex flex-wrap items-baseline gap-3">
            <h2 className="font-display text-3xl font-bold tabular-nums text-[#18231F]">
              {teams[matchState.battingTeam].code} {matchState.totalRuns}/{matchState.wickets}
            </h2>
            <span className="text-sm text-[#68756F] tabular-nums">
              ({formatOvers(matchState.legalBalls)} ov) · Seq #{matchState.sequence} ·{" "}
              {matchState.status}
            </span>
          </div>
          <p className="text-xs text-[#68756F]">
            Striker: <strong className="text-[#18231F]">{matchState.striker}</strong> · Bowler:{" "}
            <strong className="text-[#18231F]">{matchState.currentBowler}</strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" className="bg-[#087F5B] text-white hover:bg-[#06684A]">
            <Link to="/admin/simulator">
              <Gamepad2 className="size-4" />
              Ball Simulator
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="border-[#D3DCD6]">
            <Link to="/admin/live-control">
              <Radio className="size-4" />
              Live Control
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="border-[#D3DCD6]">
            <Link to="/admin/schedule">Schedule</Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="border-[#D3DCD6]">
            <Link to="/admin/replays">Replays</Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="border-[#D3DCD6]">
            <Link to="/admin/multicam">
              <Video className="size-4" />
              Feeds
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="border-[#D3DCD6]">
            <Link to="/match-centre">
              Fan View <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <AdminKpiCard
          label="Live Matches"
          value={liveMatches}
          sub={`${completedMatches} completed · ${matches.length} total`}
          tone="live"
        />
        <AdminKpiCard
          label="Active Demo Sessions"
          value={overview?.active_demo_sessions ?? 1}
          sub="Isolated visitor sandboxes"
          tone="primary"
        />
        <AdminKpiCard
          label={realAnalytics ? "Registered Users" : "Roster Users"}
          value={realAnalytics ? Number(realAnalytics["total_users"] ?? 0) : usersList.length}
          sub={
            realAnalytics
              ? `${Number(realAnalytics["new_users_today"] ?? 0)} today · ${Number(realAnalytics["new_users_week"] ?? 0)} this week`
              : "Demo roster (isolated sandbox)"
          }
          tone="purple"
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
          sub="Integrity alerts"
          tone="purple"
        />
        <AdminKpiCard
          label="AI & Voice Logs"
          value={aiLogs.length}
          sub={`${pendingWinners} reward reviews`}
          tone="pitch"
        />
      </div>

      {/* Light-Theme Charts + Service Health */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="ott-panel rounded-2xl p-6 lg:col-span-7">
          <div className="mb-5 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-bold tracking-tight text-[#18231F]">
                Engagement Windows
              </h3>
              <p className="text-sm text-[#68756F]">
                Predictions &amp; fan chat volume across match windows (demo dataset)
              </p>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ACTIVITY_SERIES}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E1E7E3" />
                <XAxis dataKey="window" stroke="#68756F" fontSize={12} />
                <YAxis stroke="#68756F" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    border: "1px solid #E1E7E3",
                    borderRadius: "0.75rem",
                    color: "#18231F",
                    fontSize: "13px",
                    boxShadow: "0 8px 20px -10px rgba(24,35,31,0.18)",
                  }}
                />
                <Bar
                  dataKey="predictions"
                  name="Predictions"
                  fill="#087F5B"
                  radius={[5, 5, 0, 0]}
                />
                <Bar dataKey="chat" name="Chat" fill="#173D32" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="ott-panel rounded-2xl p-6 lg:col-span-5">
          <h3 className="mb-4 flex items-center gap-2 text-lg font-bold tracking-tight text-[#18231F]">
            <Server className="size-4 text-[#087F5B]" />
            Backend &amp; Integration Health
          </h3>
          <div className="divide-y divide-[#E1E7E3]">
            {serviceHealth.map((svc) => (
              <div key={svc.name} className="flex items-center justify-between gap-3 py-3 text-sm">
                <span className="truncate font-medium text-[#18231F]">{svc.name}</span>
                <span
                  className={
                    svc.ok
                      ? "inline-flex shrink-0 items-center gap-1.5 font-semibold text-[#087F5B]"
                      : "inline-flex shrink-0 items-center gap-1.5 font-semibold text-[#B58918]"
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
            <Button asChild variant="outline" size="sm" className="border-[#D3DCD6]">
              <Link to="/admin/moderation">
                <ShieldAlert className="size-4" />
                Moderation ({openReports})
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="border-[#D3DCD6]">
              <Link to="/admin/settings">Integration Mgmt</Link>
            </Button>
          </div>
        </section>
      </div>

      {/* Audit Log Stream */}
      <section className="ott-panel rounded-2xl p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold tracking-tight text-[#18231F]">Recent Audit Activity</h3>
          <Link
            to="/admin/audit-logs"
            className="text-sm font-semibold text-[#087F5B] hover:underline"
          >
            View All
          </Link>
        </div>
        <div className="divide-y divide-[#E1E7E3]">
          {auditLogs.slice(0, 6).map((log) => (
            <div
              key={log.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
            >
              <div>
                <span className="font-semibold text-[#087F5B]">{log.action}</span>
                <span className="mx-1.5 text-[#68756F]">·</span>
                <span className="text-[#18231F]">{log.resource}</span>
              </div>
              <div className="text-[#68756F] tabular-nums">
                {log.actor} · {log.timestamp}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
