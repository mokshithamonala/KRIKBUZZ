import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Ban, Check, MessageSquareWarning, ShieldAlert, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { cn } from "@/lib/utils";
import type { ChatReport } from "@/types/cricket";

export const Route = createFileRoute("/admin/moderation")({
  component: AdminModerationPage,
});

function AdminModerationPage() {
  const { chatReports, resolveReport } = useKrikbuzz();

  const act = (id: string, status: ChatReport["status"], label: string) => {
    resolveReport(id, status, `Moderator decision: ${label}`);
    toast.success(`Report marked ${status}`);
  };

  const pending = chatReports.filter((r) => r.status === "pending").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-3xl font-bold uppercase">
            <MessageSquareWarning className="size-6 text-live" /> Chat Moderation Queue
          </h2>
          <p className="text-sm text-muted-foreground">
            Reports from Fan Chat and automated keyword checks land here for human review. Every
            decision logs to Audit Logs.
          </p>
        </div>
        <DemoBadge label={`${pending} pending`} />
      </div>

      <div className="space-y-4">
        {chatReports.map((rep) => (
          <div key={rep.id} className="glass space-y-4 rounded-2xl p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-widest",
                      rep.status === "pending"
                        ? "bg-gold/15 text-gold"
                        : rep.status === "dismissed"
                          ? "bg-secondary text-muted-foreground"
                          : "bg-live/15 text-live",
                    )}
                  >
                    {rep.status}
                  </span>
                  <span className="text-xs text-muted-foreground">Room: {rep.roomId}</span>
                  <span className="text-xs text-muted-foreground">{rep.reportedAt}</span>
                </div>
                <p className="text-sm font-semibold">
                  Author: <span className="text-foreground">{rep.authorName}</span> · Reported by:{" "}
                  <span className="text-primary-glow">{rep.reportedBy}</span>
                </p>
                <p className="text-xs text-gold">
                  Reason: {rep.reason} · Prior warnings: {rep.priorWarnings}
                </p>
              </div>
            </div>

            <blockquote className="rounded-xl border-l-2 border-live/60 bg-background/50 p-3 text-sm text-foreground/95">
              &ldquo;{rep.messageText}&rdquo;
            </blockquote>

            {rep.status === "pending" ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="glass"
                  size="sm"
                  onClick={() => act(rep.id, "dismissed", "Dismissed")}
                >
                  <Check className="size-3.5" /> Dismiss
                </Button>
                <Button
                  variant="glass"
                  size="sm"
                  onClick={() => act(rep.id, "removed", "Message removed")}
                >
                  <Trash2 className="size-3.5" /> Remove Message
                </Button>
                <Button
                  variant="glass"
                  size="sm"
                  onClick={() => act(rep.id, "warned", "Issued warning")}
                >
                  <AlertTriangle className="size-3.5 text-gold" /> Warn User
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => act(rep.id, "suspended", "User suspended")}
                >
                  <Ban className="size-3.5" /> Suspend
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => act(rep.id, "escalated", "Escalated to safety lead")}
                >
                  <ShieldAlert className="size-3.5" /> Escalate
                </Button>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
