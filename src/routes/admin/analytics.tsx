import { createFileRoute } from "@tanstack/react-router";
import { BarChart3, Download } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

import { AdminKpiCard } from "@/components/layout/AdminShell";
import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";

export const Route = createFileRoute("/admin/analytics")({
  component: AdminAnalyticsPage,
});

const GROWTH_DATA = [
  { day: "Mon", users: 1200, active: 680 },
  { day: "Tue", users: 1480, active: 840 },
  { day: "Wed", users: 1890, active: 1120 },
  { day: "Thu", users: 2150, active: 1310 },
  { day: "Fri", users: 2640, active: 1690 },
  { day: "Sat", users: 3290, active: 2210 },
  { day: "Sun", users: 3820, active: 2580 },
];

const FEATURE_ENGAGEMENT = [
  { feature: "Match Centre", sessions: 2450 },
  { feature: "Predictions", sessions: 1620 },
  { feature: "Ask AI", sessions: 1190 },
  { feature: "Ball Vision", sessions: 980 },
  { feature: "Fan Chat", sessions: 1480 },
  { feature: "Quizzes", sessions: 860 },
];

function AdminAnalyticsPage() {
  const { predictions, quizzes, rewardTransactions } = useKrikbuzz();

  const exportCsv = () => {
    const rows = [
      ["Feature", "Simulated Sessions"],
      ...FEATURE_ENGAGEMENT.map((r) => [r.feature, String(r.sessions)]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "krikbuzz-demo-analytics.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Exported demo CSV report");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-3xl font-bold uppercase">
            <BarChart3 className="size-6 text-primary-glow" /> Platform Analytics
          </h2>
          <p className="text-sm text-muted-foreground">
            Sample engagement metrics illustrating dashboard reporting until connected to a live
            analytics store.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <DemoBadge label="Simulated data" />
          <Button variant="glass" size="sm" onClick={exportCsv}>
            <Download className="size-4" />
            Export CSV
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminKpiCard
          label="Demo Active Users"
          value="2,580"
          sub="+16% vs prior day (sim)"
          tone="primary"
        />
        <AdminKpiCard
          label="Prediction Logs"
          value={predictions.length}
          sub="Current session"
          tone="pitch"
        />
        <AdminKpiCard
          label="Quizzes Active"
          value={quizzes.length}
          sub="Catalog entries"
          tone="purple"
        />
        <AdminKpiCard
          label="Reward Ledger"
          value={rewardTransactions.length}
          sub="Earn & redeem records"
          tone="gold"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass rounded-3xl p-6">
          <h3 className="mb-4 font-display text-2xl font-bold uppercase">
            User Growth (Simulated)
          </h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={GROWTH_DATA}>
                <defs>
                  <linearGradient id="usersGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="oklch(0.66 0.2 252)" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="oklch(0.66 0.2 252)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                <XAxis dataKey="day" stroke="rgba(255,255,255,0.5)" fontSize={12} />
                <YAxis stroke="rgba(255,255,255,0.5)" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "oklch(0.185 0.034 262)",
                    borderColor: "rgba(255,255,255,0.12)",
                    borderRadius: "0.75rem",
                    color: "#fff",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="users"
                  name="Total"
                  stroke="oklch(0.66 0.2 252)"
                  fill="url(#usersGrad)"
                  strokeWidth={2.5}
                />
                <Area
                  type="monotone"
                  dataKey="active"
                  name="Daily Active"
                  stroke="oklch(0.76 0.17 158)"
                  fill="transparent"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass rounded-3xl p-6">
          <h3 className="mb-4 font-display text-2xl font-bold uppercase">Feature Engagement</h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={FEATURE_ENGAGEMENT} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                <XAxis type="number" stroke="rgba(255,255,255,0.5)" fontSize={12} />
                <YAxis
                  type="category"
                  dataKey="feature"
                  width={100}
                  stroke="rgba(255,255,255,0.5)"
                  fontSize={12}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "oklch(0.185 0.034 262)",
                    borderColor: "rgba(255,255,255,0.12)",
                    borderRadius: "0.75rem",
                    color: "#fff",
                  }}
                />
                <Bar
                  dataKey="sessions"
                  name="Sessions"
                  fill="oklch(0.76 0.17 158)"
                  radius={[0, 6, 6, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
