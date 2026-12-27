import { Link, useRouterState } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  Bot,
  Calendar,
  CalendarClock,
  FileText,
  Gamepad2,
  Gift,
  HelpCircle,
  History,
  LayoutDashboard,
  Menu,
  MessageSquareWarning,
  Mic,
  MonitorPlay,
  Radio,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  Vote,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import { Logo } from "@/components/site/Logo";
import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { cn } from "@/lib/utils";

export const adminNavItems = [
  { to: "/admin", label: "System Overview", icon: LayoutDashboard, exact: true },
  { to: "/admin/matches", label: "Match Management", icon: Calendar },
  { to: "/admin/schedule", label: "Schedule Mgmt", icon: CalendarClock },
  { to: "/admin/replays", label: "Replay Management", icon: History },
  { to: "/admin/live-control", label: "Live Match Control", icon: Radio },
  { to: "/admin/simulator", label: "Ball Simulator", icon: Gamepad2 },
  { to: "/admin/multicam", label: "MultiCam Mgmt", icon: MonitorPlay },
  { to: "/admin/quizzes", label: "Predictions & Quizzes", icon: HelpCircle },
  { to: "/admin/rewards", label: "Rewards & XP Rules", icon: Gift },
  { to: "/admin/winners", label: "Winner Verification", icon: Award },
  { to: "/admin/polls", label: "Poll Management", icon: Vote },
  { to: "/admin/users", label: "User Management", icon: Users },
  { to: "/admin/moderation", label: "Community Moderation", icon: MessageSquareWarning },
  { to: "/admin/ai-monitoring", label: "AI Monitoring", icon: Bot },
  { to: "/admin/anomalies", label: "Anomaly Detection", icon: AlertTriangle },
  { to: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/admin/audit-logs", label: "Audit Logs", icon: FileText },
  { to: "/admin/settings", label: "Integrations & Config", icon: Settings },
] as const;

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const { authReady, isAuthenticated, user, setVoiceModalOpen, voiceState } = useKrikbuzz();

  const isProductionAdmin = isAuthenticated && user.role === "ADMIN";
  const isNonAdminUser = authReady && isAuthenticated && user.role !== "ADMIN";

  const currentItem =
    adminNavItems.find((i) =>
      i.to === "/admin" ? pathname === "/admin" : pathname.startsWith(i.to),
    ) ?? adminNavItems[0];

  const navList = (onClick?: () => void) => (
    <nav className="space-y-1 p-3" aria-label="Admin navigation">
      {adminNavItems.map((item) => {
        const active = item.to === "/admin" ? pathname === "/admin" : pathname.startsWith(item.to);
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onClick}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors",
              active
                ? "bg-[#E8F3EE] font-semibold text-[#087F5B] ring-1 ring-[#087F5B]/30"
                : "text-[#68756F] hover:bg-white hover:text-[#18231F]",
            )}
          >
            <item.icon className="size-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  if (isNonAdminUser) {
    return (
      <div className="shell flex min-h-[calc(100vh-8rem)] items-center justify-center py-12">
        <div className="ott-panel max-w-lg space-y-4 rounded-3xl p-8 text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-[#C83C49]/10 text-[#C83C49]">
            <ShieldAlert className="size-7" />
          </div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#C83C49]">
            403 · Administrator Access Required
          </p>
          <h1 className="font-display text-3xl font-bold text-[#18231F]">
            Restricted Operations Area
          </h1>
          <p className="text-sm text-[#68756F]">
            You are currently signed in as <strong className="text-[#18231F]">{user.email}</strong>{" "}
            with role <code className="font-mono font-semibold">{user.role}</code>. Production
            administrative routes require database-verified <code className="font-mono">ADMIN</code>{" "}
            or <code className="font-mono">SUPER_ADMIN</code> permissions.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Button asChild className="bg-[#087F5B] text-white hover:bg-[#06684A]">
              <Link to="/">Return to Fan App</Link>
            </Button>
            <Button asChild variant="outline" className="border-[#D3DCD6]">
              <Link to="/profile">Open Profile Dashboard</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#F4F7F5]">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#E1E7E3] bg-[#F4F7F5] lg:flex">
        <div className="flex h-[4.25rem] items-center justify-between border-b border-[#E1E7E3] bg-white px-4">
          <Link to="/admin" aria-label="Krikbuzz Admin home">
            <Logo />
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto">{navList()}</div>
        <div className="border-t border-[#E1E7E3] bg-white p-3">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="w-full justify-start border-[#D3DCD6]"
          >
            <Link to="/">
              <ArrowLeft className="size-4" />
              Back to Fan App
            </Link>
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-[4.25rem] items-center justify-between gap-4 border-b border-[#E1E7E3] bg-white/95 px-5 backdrop-blur-md lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="lg:hidden"
                  aria-label="Open admin menu"
                >
                  <Menu className="size-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 border-r border-[#E1E7E3] bg-[#F4F7F5] p-0">
                <SheetTitle className="flex h-[4.25rem] items-center border-b border-[#E1E7E3] bg-white px-4">
                  <Logo />
                </SheetTitle>
                <div className="max-h-[calc(100vh-8rem)] overflow-y-auto">
                  {navList(() => setOpen(false))}
                </div>
              </SheetContent>
            </Sheet>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#087F5B]">
                {isProductionAdmin ? "Production Admin Console" : "Admin Demo Console (Sandbox)"} /{" "}
                {currentItem.label}
              </p>
              <h1 className="truncate font-sans text-xl font-bold tracking-tight text-[#18231F] sm:text-2xl">
                {currentItem.label}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className={cn(
                "size-9 rounded-full border-[#D3DCD6]",
                voiceState !== "idle" && "border-[#087F5B] bg-[#087F5B] text-white",
              )}
              onClick={() => setVoiceModalOpen(true)}
              aria-label="Open KRIKBUZZ Voice Assistant"
            >
              <Mic className="size-4" />
            </Button>

            <DemoBadge
              label={
                isProductionAdmin
                  ? "Authorized Admin RBAC"
                  : "Admin Demo Sandbox · Production RBAC Protected"
              }
              className="hidden sm:inline-flex"
            />
            <Button asChild variant="outline" size="sm" className="border-[#D3DCD6] lg:hidden">
              <Link to="/">Fan App</Link>
            </Button>
          </div>
        </header>

        {isProductionAdmin ? (
          <div className="border-b border-[#087F5B]/25 bg-[#E8F3EE] px-5 py-2.5 text-xs font-medium text-[#173D32] lg:px-8">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="size-4 shrink-0 text-[#087F5B]" />
              Production Admin Session Active ({user.email}). Server-side RBAC verifies every
              administrative mutation.
            </span>
          </div>
        ) : (
          <div className="border-b border-[#D4A72C]/35 bg-[#D4A72C]/10 px-5 py-2.5 text-xs font-medium text-[#7A5B0B] lg:px-8">
            <span className="inline-flex items-center gap-2">
              <ShieldAlert className="size-4 shrink-0" />
              <strong>Admin Demo Console (Isolated Sandbox):</strong> Demo Fan visitors can explore
              operations safely here without accessing production secrets or privileged backend
              endpoints.
            </span>
          </div>
        )}

        <main className="flex-1 px-5 py-6 lg:px-8 lg:py-8">
          <div className="w-full space-y-6">{children}</div>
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
    primary: "text-[#087F5B]",
    pitch: "text-[#087F5B]",
    gold: "text-[#B58918]",
    live: "text-[#C83C49]",
    purple: "text-[#173D32]",
  }[tone];
  return (
    <div className="ott-panel rounded-2xl p-5">
      <p className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#68756F]">
        {label}
        <Activity className={cn("size-4", toneText)} />
      </p>
      <p className={cn("mt-2.5 font-score text-4xl font-bold leading-none tabular-nums", toneText)}>
        {value}
      </p>
      {sub ? <p className="mt-2 text-xs text-[#68756F]">{sub}</p> : null}
    </div>
  );
}
