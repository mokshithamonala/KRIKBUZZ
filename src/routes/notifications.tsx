import { createFileRoute, Link } from "@tanstack/react-router";
import { Bell, BellOff, CheckCheck, Eye, Shield, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";

import { DemoBadge, Reveal, SectionHeading } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { isBackendConfigured, notificationsApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { NotificationCategory } from "@/types/cricket";

export const Route = createFileRoute("/notifications")({
  component: NotificationsPage,
});

const CATEGORIES: { key: "all" | NotificationCategory; label: string }[] = [
  { key: "all", label: "All" },
  { key: "wicket", label: "Wickets" },
  { key: "boundary", label: "Boundaries" },
  { key: "milestone", label: "Milestones" },
  { key: "match-start", label: "Match Start" },
  { key: "match-result", label: "Results" },
  { key: "prediction", label: "Predictions" },
  { key: "quiz", label: "Quizzes" },
  { key: "reward", label: "Rewards" },
  { key: "community", label: "Community" },
  { key: "team", label: "Team News" },
];

function NotificationsPage() {
  const {
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    preferences,
    updatePreferences,
    manualRevealedIds,
  } = useKrikbuzz();

  const [category, setCategory] = useState<"all" | NotificationCategory>("all");
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());

  const filtered = useMemo(
    () =>
      category === "all" ? notifications : notifications.filter((n) => n.category === category),
    [category, notifications],
  );

  const unreadCount = notifications.filter((n) => !n.read).length;

  const backendReady = isBackendConfigured();

  const handleMarkRead = async (id: string) => {
    markNotificationRead(id);
    if (backendReady) {
      try {
        await notificationsApi.markRead(id);
      } catch {
        // Keep local UI state updated even when demo notification id isn't a DB UUID
      }
    }
  };

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <SectionHeading
        eyebrow="Alert centre"
        title="Notifications"
        text="Review match alerts, prediction settlements, quiz reminders, and rewards. Spoiler Shield masks sensitive events automatically."
        action={<DemoBadge label={`${unreadCount} unread`} />}
      />

      <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {preferences.spoiler.enabled ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-purple/40 bg-purple/15 px-3 py-1 font-semibold text-purple">
              <Shield className="size-3.5" /> Spoiler Shield masking active
            </span>
          ) : null}
          {preferences.quietMode ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/15 px-3 py-1 font-semibold text-gold">
              <BellOff className="size-3.5" /> Quiet Mode On
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="glass"
            size="sm"
            onClick={() => updatePreferences({ quietMode: !preferences.quietMode })}
          >
            {preferences.quietMode ? (
              <Bell className="size-3.5" />
            ) : (
              <BellOff className="size-3.5" />
            )}
            {preferences.quietMode ? "Disable Quiet Mode" : "Quiet Mode"}
          </Button>
          <Button variant="glass" size="sm" onClick={markAllNotificationsRead}>
            <CheckCheck className="size-3.5" />
            Mark all read
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setCategory(c.key)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
              category === c.key
                ? "border-primary bg-primary/20 text-primary-glow"
                : "border-border bg-background/40 text-muted-foreground hover:text-foreground",
            )}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="glass flex flex-col items-center justify-center rounded-3xl p-12 text-center text-muted-foreground">
            <Bell className="mb-2 size-8 opacity-40" />
            <p className="font-semibold text-foreground">No alerts in this category</p>
            <p className="mt-1 text-sm">
              Deliveries triggered in the Admin Ball Simulator appear here automatically.
            </p>
          </div>
        ) : (
          filtered.map((n, idx) => {
            const shieldActive =
              preferences.spoiler.enabled &&
              (n.category === "wicket" ||
                n.category === "boundary" ||
                n.category === "milestone" ||
                n.category === "match-result" ||
                n.category === "prediction") &&
              !revealedIds.has(n.id) &&
              !(n.matchId && manualRevealedIds.has(n.matchId));

            return (
              <Reveal
                key={n.id}
                delay={Math.min(idx * 0.03, 0.18)}
                className={cn(
                  "glass flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center",
                  !n.read && "border-primary/40",
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-widest text-muted-foreground">
                      {n.category}
                    </span>
                    {!n.read ? (
                      <span className="size-2 rounded-full bg-primary-glow" aria-label="Unread" />
                    ) : null}
                    <span className="text-xs text-muted-foreground">{n.timestamp}</span>
                  </div>
                  <h3 className="font-semibold text-foreground">
                    {shieldActive ? `Protected ${n.category} alert` : n.title}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {shieldActive ? n.spoilerBody : n.body}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {shieldActive ? (
                    <Button variant="glass" size="sm" onClick={() => toggleReveal(n.id)}>
                      <Eye className="size-3.5" />
                      Reveal
                    </Button>
                  ) : null}
                  {n.matchId ? (
                    <Button asChild variant="ghost" size="sm">
                      <Link to="/match-centre/$matchId" params={{ matchId: n.matchId }}>
                        Open Match
                      </Link>
                    </Button>
                  ) : null}
                  {!n.read ? (
                    <Button variant="ghost" size="sm" onClick={() => void handleMarkRead(n.id)}>
                      Mark read
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label="Delete notification"
                    onClick={() => deleteNotification(n.id)}
                  >
                    <Trash2 className="size-3.5 text-muted-foreground hover:text-live" />
                  </Button>
                </div>
              </Reveal>
            );
          })
        )}
      </div>
    </div>
  );
}
