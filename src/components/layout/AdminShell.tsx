import { Link, useRouterState } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  Bot,
  Calendar,
  FileText,
  Gamepad2,
  Gift,
  HelpCircle,
  LayoutDashboard,
  Menu,
  MessageSquareWarning,
  MonitorPlay,
  Radio,
  Settings,
  ShieldAlert,
  Users,
  Vote,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import { Logo } from "@/components/site/Logo";
import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export const adminNavItems = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/admin/matches", label: "Match Management", icon: Calendar },
  { to: "/admin/live-control", label: "Live Match Control", icon: Radio },
  { to: "/admin/simulator", label: "Ball Simulator", icon: Gamepad2 },
  { to: "/admin/multicam", label: "MultiCam Mgmt", icon: MonitorPlay },
  { to: "/admin/quizzes", label: "Quiz Management", icon: HelpCircle },
  { to: "/admin/rewards", label: "Rewards Inventory", icon: Gift },
  { to: "/admin/winners", label: "Winner Verification", icon: Award },
  { to: "/admin/polls", label: "Poll Management", icon: Vote },
  { to: "/admin/users", label: "User Management", icon: Users },
  { to: "/admin/moderation", label: "Chat Moderation", icon: MessageSquareWarning },
  { to: "/admin/ai-monitoring", label: "AI Monitoring", icon: Bot },
  { to: "/admin/anomalies", label: "Anomaly Detection", icon: AlertTriangle },
  { to: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/admin/audit-logs", label: "Audit Logs", icon: FileText },
  { to: "/admin/settings", label: "Admin Settings", icon: Settings },
] as const;

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);

  const currentItem =
    adminNavItems.find((i) => (i.to === "/admin" ? pathname === "/admin" : pathname.startsWith(i.to))) ??
    adminNavItems[0];

  const navList = (onClick?: () => void) => (
    <nav className="space-y-0.5 p-3" aria-label="Admin navigation">
      {adminNavItems.map((item) => {
        const active = item.to === "/admin" ? pathname === "/admin" : pathname.startsWith(item.to);
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onClick}
            className={cn(
              "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-primary/20 text-primary-glow ring-1 ring-primary/40"
                : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground",
            )}
          >
            <item.icon className="size-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-transparent">
      <aside className="hidden w-64 shrink-0 flex-col border-r bg-surface/65 backdrop-blur-xl lg:flex">
        <div className="flex h-16 items-center justify-between border-b px-4">
          <Link to="/admin" aria-label="Krikbuzz Admin home">
            <Logo />
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto">{navList()}</div>
        <div className="border-t p-3">
          <Button asChild variant="glass" size="sm" className="w-full justify-start">
            <Link to="/">
              <ArrowLeft className="size-4" />
              Back to Fan App
            </Link>
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass-strong sticky top-0 z-40 flex h-16 items-center justify-between gap-3 border-b px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open admin menu">
                  <Menu className="size-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="glass-strong w-72 border-r p-0">
                <SheetTitle className="flex h-16 items-center border-b px-4">
                  <Logo />
                </SheetTitle>
                <div className="max-h-[calc(100vh-8rem)] overflow-y-auto">{navList(() => setOpen(false))}</div>
              </SheetContent>
            </Sheet>
            <div className="min-w-0">
              <p className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">
                Admin / {currentItem.label}
              </p>
              <h1 className="truncate font-display text-2xl font-bold uppercase leading-none">
                {currentItem.label}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <DemoBadge label="Demo UI · Auth required on backend" className="hidden sm:inline-flex" />
            <Button asChild variant="ghost" size="sm" className="lg:hidden">
              <Link to="/">Fan App</Link>
            </Button>
          </div>
        </header>

        <div className="border-b border-gold/25 bg-gold/5 px-4 py-2 text-xs text-gold lg:px-6">
          <span className="inline-flex items-center gap-1.5">
            <ShieldAlert className="size-3.5 shrink-0" />
            Demo Admin Command Centre: All metrics and controls run on local frontend fixtures. Production privileges must be enforced server-side.
          </span>
        </div>

        <main className="flex-1 p-4 lg:p-6">
          <div className="mx-auto max-w-7xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}

export function AdminKpiCard({
  label,
  value,
  sub,
  tone = "primary",
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: "primary" | "pitch" | "gold" | "live" | "purple";
}) {
  const toneText = {
    primary: "text-primary-glow",
    pitch: "text-pitch",
    gold: "text-gold",
    live: "text-live",
    purple: "text-purple",
  }[tone];
  return (
    <div className="glass rounded-2xl p-4">
      <p className="flex items-center justify-between text-[0.65rem] uppercase tracking-widest text-muted-foreground">
        {label}
        <Activity className={cn("size-3.5", toneText)} />
      </p>
      <p className={cn("mt-2 font-display text-4xl font-bold leading-none tabular-nums", toneText)}>
        {value}
      </p>
      {sub ? <p className="mt-1.5 text-xs text-muted-foreground">{sub}</p> : null}
    </div>
  );
}
