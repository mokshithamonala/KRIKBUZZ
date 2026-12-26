import { createFileRoute } from "@tanstack/react-router";
import { Bot, CheckCircle2, Cpu, ShieldAlert } from "lucide-react";

import { AdminKpiCard } from "@/components/layout/AdminShell";
import { DemoBadge } from "@/components/site/primitives";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/ai-monitoring")({
  component: AdminAIMonitoringPage,
});

function AdminAIMonitoringPage() {
  const { aiLogs } = useKrikbuzz();

  const answered = aiLogs.filter((l) => l.status === "answered").length;
  const unanswered = aiLogs.filter((l) => l.status === "unanswered").length;
  const avgLatency =
    aiLogs.length > 0 ? Math.round(aiLogs.reduce((s, l) => s + l.latencyMs, 0) / aiLogs.length) : 0;
  const groundedPct =
    aiLogs.length > 0
      ? Math.round((aiLogs.filter((l) => l.grounded).length / aiLogs.length) * 100)
      : 100;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-3xl font-bold uppercase">
            <Bot className="size-6 text-purple" /> AI Monitoring
          </h2>
          <p className="text-sm text-muted-foreground">
            Inspect grounded status, latency, and unanswered questions from Ask the Match AI.
          </p>
        </div>
        <DemoBadge label="Demo Grounded Engine · LLM API required" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminKpiCard label="Total Queries" value={aiLogs.length} tone="purple" />
        <AdminKpiCard
          label="Grounded Rate"
          value={`${groundedPct}%`}
          sub={`${answered} answered`}
          tone="pitch"
        />
        <AdminKpiCard
          label="Avg Latency"
          value={`${avgLatency} ms`}
          sub="Simulated response time"
          tone="primary"
        />
        <AdminKpiCard
          label="Unanswered"
          value={unanswered}
          sub="Flagged out-of-scope"
          tone="gold"
        />
      </div>

      <div className="glass rounded-3xl p-5">
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <Cpu className="size-4 text-primary-glow" />
          <span>
            Active Engine: <strong className="text-foreground">demo-grounded-engine</strong> (reads
            local verified match state; never fabricates scores).
          </span>
          <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-gold/15 px-2.5 py-0.5 text-gold">
            <ShieldAlert className="size-3" /> Server-side Gemini API proxy required for production
          </span>
        </div>
      </div>

      <div className="glass overflow-hidden rounded-3xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border/70 bg-background/50 text-[0.65rem] uppercase tracking-widest text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Question</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Grounded</th>
                <th className="px-4 py-3">Latency</th>
                <th className="px-4 py-3">Tokens</th>
                <th className="px-4 py-3">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {aiLogs.map((log) => (
                <tr key={log.id} className="hover:bg-secondary/30">
                  <td className="px-4 py-3 font-medium">{log.question}</td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-widest",
                        log.status === "answered"
                          ? "bg-pitch/15 text-pitch"
                          : "bg-gold/15 text-gold",
                      )}
                    >
                      {log.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {log.grounded ? (
                      <span className="inline-flex items-center gap-1 text-xs text-pitch">
                        <CheckCircle2 className="size-3.5" /> Yes
                      </span>
                    ) : (
                      <span className="text-xs text-live">No</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{log.latencyMs} ms</td>
                  <td className="px-4 py-3 font-mono text-xs">{log.tokensUsed}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{log.timestamp}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
