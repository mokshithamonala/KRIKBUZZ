import { createFileRoute } from "@tanstack/react-router";
import { FileText, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { DemoBadge } from "@/components/site/primitives";
import { Input } from "@/components/ui/input";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/audit-logs")({
  component: AdminAuditLogsPage,
});

function AdminAuditLogsPage() {
  const { auditLogs } = useKrikbuzz();
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        l.actor.toLowerCase().includes(q) ||
        l.resource.toLowerCase().includes(q) ||
        (l.note?.toLowerCase().includes(q) ?? false),
    );
  }, [auditLogs, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-3xl font-bold uppercase">
            <FileText className="size-6 text-primary-glow" /> Audit Logs
          </h2>
          <p className="text-sm text-muted-foreground">
            Append-only log of admin state changes during this session (immutable backend storage
            required for production compliance).
          </p>
        </div>
        <DemoBadge label={`${auditLogs.length} entries`} />
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by action, actor, resource..."
          className="pl-9"
        />
      </div>

      <div className="glass overflow-hidden rounded-3xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border/70 bg-background/50 text-[0.65rem] uppercase tracking-widest text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Resource</th>
                <th className="px-4 py-3">Change / Note</th>
                <th className="px-4 py-3">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50 text-xs">
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-secondary/30">
                  <td className="px-4 py-3 font-mono text-muted-foreground">{log.timestamp}</td>
                  <td className="px-4 py-3 font-semibold">{log.actor}</td>
                  <td className="px-4 py-3 font-mono font-semibold text-primary-glow">
                    {log.action}
                  </td>
                  <td className="px-4 py-3 font-mono">{log.resource}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {log.previousState && log.newState
                      ? `${log.previousState} → ${log.newState} · `
                      : ""}
                    {log.note ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-widest",
                        log.result === "success"
                          ? "bg-pitch/15 text-pitch"
                          : log.result === "blocked"
                            ? "bg-gold/15 text-gold"
                            : "bg-live/15 text-live",
                      )}
                    >
                      {log.result}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
