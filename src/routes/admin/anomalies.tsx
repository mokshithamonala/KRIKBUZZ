import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { cn } from "@/lib/utils";
import type { AnomalyAlert } from "@/types/cricket";

export const Route = createFileRoute("/admin/anomalies")({
  component: AdminAnomaliesPage,
});

function AdminAnomaliesPage() {
  const { anomalies, updateAnomalyStatus } = useKrikbuzz();
  const [severity, setSeverity] = useState<"all" | AnomalyAlert["severity"]>("all");

  const filtered = anomalies.filter((a) => severity === "all" || a.severity === severity);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-3xl font-bold uppercase">
            <AlertTriangle className="size-6 text-gold" /> Anomaly Detection
          </h2>
          <p className="text-sm text-muted-foreground">
            Rule-based integrity alerts simulated locally. Production requires backend stream
            processing and Redis rate telemetry.
          </p>
        </div>
        <DemoBadge label="Simulated integrity alerts" />
      </div>

      <div className="flex flex-wrap gap-2">
        {(["all", "high", "medium", "low"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSeverity(s)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition-colors",
              severity === s
                ? "border-primary bg-primary/20 text-primary-glow"
                : "border-border bg-background/40 text-muted-foreground hover:text-foreground",
            )}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {filtered.map((a) => (
          <div
            key={a.id}
            className="glass flex flex-col gap-4 rounded-2xl p-5 lg:flex-row lg:items-center lg:justify-between"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-widest",
                    a.severity === "high"
                      ? "bg-live/15 text-live"
                      : a.severity === "medium"
                        ? "bg-gold/15 text-gold"
                        : "bg-primary/15 text-primary-glow",
                  )}
                >
                  {a.severity}
                </span>
                <span className="rounded bg-secondary px-2 py-0.5 text-[0.65rem] uppercase tracking-wider">
                  {a.type}
                </span>
                <span className="text-xs text-muted-foreground">{a.detectedAt}</span>
                <span className="rounded bg-background/70 px-2 py-0.5 font-mono text-[0.65rem] text-muted-foreground">
                  Rule: {a.rule}
                </span>
              </div>
              <h3 className="text-base font-semibold">{a.title}</h3>
              <p className="text-sm text-muted-foreground">{a.detail}</p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold uppercase">
                {a.status}
              </span>
              {a.status !== "investigating" && a.status !== "resolved" ? (
                <Button
                  variant="glass"
                  size="sm"
                  onClick={() => {
                    updateAnomalyStatus(a.id, "investigating");
                    toast.success("Marked investigating");
                  }}
                >
                  <Search className="size-3.5" /> Investigate
                </Button>
              ) : null}
              {a.status !== "resolved" ? (
                <Button
                  size="sm"
                  onClick={() => {
                    updateAnomalyStatus(a.id, "resolved");
                    toast.success("Alert resolved");
                  }}
                >
                  <CheckCircle2 className="size-3.5" /> Resolve
                </Button>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
