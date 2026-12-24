import { Link, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  Bot,
  ChevronDown,
  History,
  Menu,
  Radio,
  Shield,
  ShieldAlert,
  ShieldOff,
  User as UserIcon,
  Wifi,
} from "lucide-react";
import { useState } from "react";

import { PWAInstallButton } from "@/components/site/PWAWidgets";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { cn } from "@/lib/utils";
import { Logo } from "./Logo";

const primaryNav = [
  { to: "/", label: "Home" },
  { to: "/live-matches", label: "Live Matches" },
  { to: "/match-centre", label: "Match Centre" },
  { to: "/experiences", label: "Experiences" },
] as const;

const intelligenceNav = [
  { to: "/ask-ai", label: "Ask the Match AI" },
  { to: "/multicam", label: "MultiCam" },
  { to: "/ball-vision", label: "Ball Vision" },
  { to: "/match-journey", label: "Match Journey" },
  { to: "/analytics", label: "Analytics & Pressure" },
] as const;

const playNav = [
  { to: "/predictions", label: "Predictions" },
  { to: "/leaderboard", label: "Leaderboard" },
  { to: "/quiz-arena", label: "Live Quiz Arena" },
  { to: "/rewards", label: "Rewards Arena" },
  { to: "/fan-pulse", label: "Fan Pulse" },
  { to: "/community", label: "Fan Chat" },
  { to: "/polls", label: "Match Polls" },
] as const;

const accountNav = [
  { to: "/profile", label: "My Profile" },
  { to: "/notifications", label: "Notifications" },
  { to: "/settings", label: "Settings" },
  { to: "/auth", label: "Sign In / Account" },
  { to: "/admin", label: "Admin Console" },
] as const;

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const {
    preferences,
    updateSpoiler,
    notifications,
    setNotificationDrawerOpen,
    missedDeliveries,
    setCatchUpOpen,
    simulateAwayAndMissBalls,
    connectionStatus,
  } = useKrikbuzz();

  const unreadCount = notifications.filter((n) => !n.read).length;
  const shieldOn = preferences.spoiler.enabled;

  return (
    <header className="glass-strong fixed inset-x-0 top-0 z-50 border-x-0 border-t-0">
      <div className="shell flex h-16 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-4">
          <Link to="/" aria-label="KRIKBUZZ LIVE home" className="shrink-0">
            <Logo />
          </Link>

          <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Main">
            {primaryNav.map((item) => {
              const active =
                item.to === "/" ? pathname === "/" || pathname === "/home" : pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
                    active ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  Intelligence
                  <ChevronDown className="size-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="glass-strong w-56">
                <DropdownMenuLabel>AI & Analytics</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {intelligenceNav.map((item) => (
                  <DropdownMenuItem key={item.to} asChild>
                    <Link to={item.to}>{item.label}</Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  Play & Social
                  <ChevronDown className="size-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="glass-strong w-56">
                <DropdownMenuLabel>Fan Engagement</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {playNav.map((item) => (
                  <DropdownMenuItem key={item.to} asChild>
                    <Link to={item.to}>{item.label}</Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <div className="hidden items-center gap-1.5 xl:flex">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border bg-background/50 px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground"
              title={`Connection: ${connectionStatus} · Mode: ${preferences.connectivityMode}`}
            >
              <Wifi className={cn("size-3", connectionStatus === "OFFLINE" ? "text-live" : "text-pitch")} />
              {preferences.connectivityMode === "NORMAL" ? "Live Demo" : preferences.connectivityMode.replace("_", " ")}
            </span>
            <PWAInstallButton compact />
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => updateSpoiler({ enabled: !shieldOn })}
            className={cn(
              "hidden rounded-full px-2.5 text-xs sm:inline-flex",
              shieldOn ? "border border-gold/50 bg-gold/15 text-gold" : "text-muted-foreground",
            )}
            title="Toggle Spoiler Shield"
            aria-pressed={shieldOn}
          >
            {shieldOn ? <Shield className="size-3.5" /> : <ShieldOff className="size-3.5" />}
            <span className="hidden xl:inline">{shieldOn ? "Shield ON" : "Shield"}</span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => (missedDeliveries.length > 0 ? setCatchUpOpen(true) : simulateAwayAndMissBalls())}
            className={cn(
              "relative rounded-full px-2.5 text-xs",
              missedDeliveries.length > 0 ? "border border-pitch/50 bg-pitch/15 text-pitch" : "text-muted-foreground",
            )}
            title="Never Miss a Ball — Catch-Up"
            aria-label="Open Never Miss a Ball catch-up"
          >
            <History className="size-3.5" />
            <span className="hidden sm:inline">
              {missedDeliveries.length > 0 ? `${missedDeliveries.length} missed` : "Catch Up"}
            </span>
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="relative rounded-full"
            onClick={() => setNotificationDrawerOpen(true)}
            aria-label={`Open notifications (${unreadCount} unread)`}
          >
            <Bell className="size-4" />
            {unreadCount > 0 ? (
              <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-live text-[0.6rem] font-bold text-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            ) : null}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="hidden rounded-full sm:inline-flex" aria-label="Account menu">
                <UserIcon className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="glass-strong w-52">
              <DropdownMenuLabel>Fan Account</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {accountNav.map((item) => (
                <DropdownMenuItem key={item.to} asChild>
                  <Link to={item.to} className="flex items-center gap-2">
                    {item.to === "/admin" ? <ShieldAlert className="size-3.5 text-gold" /> : null}
                    {item.label}
                  </Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button asChild variant="hero" size="sm" className="hidden rounded-full 2xl:inline-flex">
            <Link to="/match-centre">
              <Radio className="size-3.5" />
              Match Centre
            </Link>
          </Button>

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open full menu">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="glass-strong flex w-80 flex-col border-l p-0">
              <SheetTitle className="flex h-16 items-center justify-between border-b px-4">
                <Logo />
              </SheetTitle>
              <div className="flex-1 space-y-5 overflow-y-auto p-4">
                {[
                  { title: "Core", items: primaryNav },
                  { title: "Intelligence", items: intelligenceNav },
                  { title: "Play & Social", items: playNav },
                  { title: "Account & Admin", items: accountNav },
                ].map((group) => (
                  <div key={group.title}>
                    <p className="mb-1.5 px-2 text-[0.65rem] font-semibold uppercase tracking-widest text-pitch">
                      {group.title}
                    </p>
                    <div className="flex flex-col gap-0.5">
                      {group.items.map((item) => (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={() => setOpen(false)}
                          className="rounded-lg px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                        >
                          {item.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="pt-2">
                  <Button asChild variant="hero" className="w-full" onClick={() => setOpen(false)}>
                    <Link to="/ask-ai">
                      <Bot className="size-4" />
                      Ask the Match AI
                    </Link>
                  </Button>
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
