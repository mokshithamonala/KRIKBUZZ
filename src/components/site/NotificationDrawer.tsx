import { Link } from "@tanstack/react-router";
import { Bell, CheckCheck, Shield, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { cn } from "@/lib/utils";

export function NotificationDrawer() {
  const {
    notificationDrawerOpen,
    setNotificationDrawerOpen,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    preferences,
  } = useKrikbuzz();

  const shieldOn = preferences.spoiler.enabled;

  return (
    <Sheet open={notificationDrawerOpen} onOpenChange={setNotificationDrawerOpen}>
      <SheetContent
        side="right"
        className="glass-strong flex w-full max-w-md flex-col border-l p-0"
      >
        <SheetHeader className="border-b p-5">
          <div className="flex items-center justify-between gap-2">
            <SheetTitle className="flex items-center gap-2 font-display text-2xl uppercase">
              <Bell className="size-5 text-primary-glow" />
              Notifications
            </SheetTitle>
            <Button variant="ghost" size="sm" onClick={markAllNotificationsRead}>
              <CheckCheck className="size-4" />
              Mark all read
            </Button>
          </div>
          {shieldOn ? (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-gold">
              <Shield className="size-3.5" />
              Spoiler Shield active — scores & wickets masked
            </p>
          ) : null}
        </SheetHeader>

        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          {notifications.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No notifications right now.
            </p>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={cn(
                  "rounded-xl border p-3.5 text-sm transition-colors",
                  n.read
                    ? "border-border bg-background/30 opacity-75"
                    : "border-primary/40 bg-primary/10",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => markNotificationRead(n.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="text-[0.65rem] font-semibold uppercase tracking-widest text-pitch">
                      {n.category} · {n.timestamp}
                    </p>
                    <p className="mt-0.5 font-semibold">
                      {shieldOn ? "Protected match alert" : n.title}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {shieldOn ? n.spoilerBody : n.body}
                    </p>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 shrink-0"
                    onClick={() => deleteNotification(n.id)}
                    aria-label="Delete notification"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="border-t p-4">
          <Button
            asChild
            variant="glass"
            className="w-full"
            onClick={() => setNotificationDrawerOpen(false)}
          >
            <Link to="/notifications">Open full notification centre</Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
