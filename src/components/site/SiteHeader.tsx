import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  History,
  LogOut,
  Menu,
  Search,
  Shield,
  ShieldAlert,
  ShieldOff,
  User as UserIcon,
} from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { cn } from "@/lib/utils";
import { Logo } from "./Logo";

const primaryNav = [
  { to: "/", label: "Home" },
  { to: "/live-matches", label: "Live & Schedule" },
  { to: "/match-centre", label: "Match Centre" },
  { to: "/experiences", label: "Experiences" },
  { to: "/leaderboard", label: "Leaderboard" },
] as const;

const matchToolsNav = [
  { to: "/match-centre", label: "Match Centre" },
  { to: "/ask-ai", label: "Ask AI" },
  { to: "/multicam", label: "MultiCam" },
  { to: "/ball-vision", label: "Ball Vision" },
  { to: "/match-journey", label: "Match Journey" },
  { to: "/analytics", label: "Analytics" },
] as const;

const arenaNav = [
  { to: "/predictions", label: "Predictions" },
  { to: "/quiz-arena", label: "Quiz Arena" },
  { to: "/rewards", label: "Rewards" },
  { to: "/fan-pulse", label: "Fan Pulse" },
  { to: "/community", label: "Community" },
  { to: "/polls", label: "Polls" },
] as const;

const accountNav = [
  { to: "/profile", label: "Profile" },
  { to: "/notifications", label: "Notifications" },
  { to: "/settings", label: "Settings" },
  { to: "/auth", label: "Sign In" },
  { to: "/admin", label: "Admin Console" },
] as const;

const allRoutes = [...primaryNav, ...matchToolsNav, ...arenaNav, ...accountNav];

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const {
    user,
    isAuthenticated,
    matches,
    preferences,
    updateSpoiler,
    notifications,
    setNotificationDrawerOpen,
    missedDeliveries,
    setCatchUpOpen,
    simulateAwayAndMissBalls,
    logoutSession,
  } = useKrikbuzz();

  const hasLiveMatch = matches.some((m) => m.status === "LIVE");
  const unreadCount = notifications.filter((n) => !n.read).length;
  const shieldOn = preferences.spoiler.enabled;

  const filteredMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return matches.slice(0, 4);
    return matches
      .filter(
        (m) =>
          m.series.toLowerCase().includes(q) ||
          m.venue.toLowerCase().includes(q) ||
          m.home.toLowerCase().includes(q) ||
          m.away.toLowerCase().includes(q),
      )
      .slice(0, 5);
  }, [matches, query]);

  const filteredRoutes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return matchToolsNav.slice(0, 6);
    return allRoutes.filter((r) => r.label.toLowerCase().includes(q)).slice(0, 8);
  }, [query]);

  function goTo(to: string) {
    setSearchOpen(false);
    setQuery("");
    void navigate({ to });
  }

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 border-b border-[#E1E7E3] bg-white/95 backdrop-blur-md">
        <div className="shell grid h-[4.25rem] grid-cols-[auto_1fr_auto] items-center gap-6">
          <Link to="/" aria-label="KRIKBUZZ LIVE home" className="shrink-0">
            <Logo showLive={hasLiveMatch} />
          </Link>

          <nav
            className="hidden items-center justify-center gap-1 lg:flex"
            aria-label="Main navigation"
          >
            {primaryNav.map((item) => {
              const active =
                item.to === "/"
                  ? pathname === "/" || pathname === "/home"
                  : pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    "relative whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B]",
                    active
                      ? "text-[#087F5B]"
                      : "text-[#18231F]/80 hover:bg-[#F4F7F5] hover:text-[#173D32]",
                  )}
                >
                  {item.label}
                  {active ? (
                    <span
                      className="absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-[#087F5B]"
                      aria-hidden="true"
                    />
                  ) : null}
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center justify-end gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              className="size-9 rounded-full text-[#18231F]/80 hover:bg-[#F4F7F5] hover:text-[#087F5B]"
              onClick={() => setSearchOpen(true)}
              aria-label="Search matches and features"
            >
              <Search className="size-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              className="relative size-9 rounded-full text-[#18231F]/80 hover:bg-[#F4F7F5] hover:text-[#087F5B]"
              onClick={() => setNotificationDrawerOpen(true)}
              aria-label={`Notifications (${unreadCount} unread)`}
            >
              <Bell className="size-4" />
              {unreadCount > 0 ? (
                <span className="absolute right-1.5 top-1.5 flex size-2 rounded-full bg-[#C83C49] ring-2 ring-white" />
              ) : null}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Open profile menu"
                  className="hidden size-9 items-center justify-center rounded-full border border-[#E1E7E3] bg-[#F4F7F5] text-xs font-bold text-[#173D32] transition-colors hover:border-[#087F5B] hover:bg-[#087F5B]/10 sm:inline-flex"
                >
                  {isAuthenticated && user.avatarInitials ? (
                    user.avatarInitials
                  ) : (
                    <UserIcon className="size-4" />
                  )}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 border-[#E1E7E3] bg-white">
                <DropdownMenuLabel className="flex flex-col gap-0.5">
                  <span className="text-sm font-bold text-[#18231F]">
                    {isAuthenticated ? user.displayName : "Guest Fan"}
                  </span>
                  <span className="text-xs font-normal text-[#68756F]">
                    {isAuthenticated ? `@${user.username}` : "Sign in to sync points"}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => updateSpoiler({ enabled: !shieldOn })}
                  className="cursor-pointer justify-between"
                >
                  <span className="flex items-center gap-2">
                    {shieldOn ? (
                      <Shield className="size-3.5 text-[#A57E12]" />
                    ) : (
                      <ShieldOff className="size-3.5 text-[#68756F]" />
                    )}
                    Spoiler Shield
                  </span>
                  <span
                    className={cn(
                      "text-[10px] font-bold uppercase",
                      shieldOn ? "text-[#A57E12]" : "text-[#68756F]",
                    )}
                  >
                    {shieldOn ? "On" : "Off"}
                  </span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() =>
                    missedDeliveries.length > 0 ? setCatchUpOpen(true) : simulateAwayAndMissBalls()
                  }
                  className="cursor-pointer justify-between"
                >
                  <span className="flex items-center gap-2">
                    <History className="size-3.5" />
                    Catch Up
                  </span>
                  {missedDeliveries.length > 0 ? (
                    <span className="text-[10px] font-bold text-[#087F5B]">
                      {missedDeliveries.length}
                    </span>
                  ) : null}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-[#68756F]">
                  Match Tools
                </DropdownMenuLabel>
                {matchToolsNav.map((item) => (
                  <DropdownMenuItem key={item.to} asChild>
                    <Link to={item.to}>{item.label}</Link>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-[#68756F]">
                  Account
                </DropdownMenuLabel>
                {accountNav.map((item) => (
                  <DropdownMenuItem key={item.to} asChild>
                    <Link to={item.to} className="flex items-center gap-2">
                      {item.to === "/admin" ? (
                        <ShieldAlert className="size-3.5 text-[#A57E12]" />
                      ) : null}
                      {item.label}
                    </Link>
                  </DropdownMenuItem>
                ))}
                {isAuthenticated ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={() => void logoutSession()}
                      className="cursor-pointer text-[#C83C49] focus:text-[#C83C49]"
                    >
                      <LogOut className="mr-2 size-3.5" />
                      Sign Out
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>

            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-9 rounded-full lg:hidden"
                  aria-label="Open navigation menu"
                >
                  <Menu className="size-4" />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="right"
                className="flex w-80 flex-col border-l border-[#E1E7E3] bg-white p-0"
              >
                <SheetTitle className="flex h-16 items-center border-b border-[#E1E7E3] px-4">
                  <Logo showLive={hasLiveMatch} />
                </SheetTitle>
                <div className="flex-1 space-y-5 overflow-y-auto p-4">
                  {[
                    { title: "Browse", items: primaryNav },
                    { title: "Match Tools", items: matchToolsNav },
                    { title: "Play & Social", items: arenaNav },
                    { title: "Account", items: accountNav },
                  ].map((group) => (
                    <div key={group.title}>
                      <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-widest text-[#68756F]">
                        {group.title}
                      </p>
                      <div className="flex flex-col gap-0.5">
                        {group.items.map((item) => (
                          <Link
                            key={item.to}
                            to={item.to}
                            onClick={() => setMenuOpen(false)}
                            className="rounded-lg px-2.5 py-2 text-sm font-medium text-[#18231F] transition-colors hover:bg-[#F4F7F5] hover:text-[#087F5B]"
                          >
                            {item.label}
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="max-w-lg border-[#E1E7E3] bg-white p-0">
          <DialogHeader className="border-b border-[#E1E7E3] px-4 py-3">
            <DialogTitle className="sr-only">Search KRIKBUZZ LIVE</DialogTitle>
            <div className="flex items-center gap-2">
              <Search className="size-4 shrink-0 text-[#68756F]" />
              <Input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search matches, teams, or features..."
                className="h-8 border-0 bg-transparent px-0 text-sm text-[#18231F] shadow-none focus-visible:ring-0"
              />
            </div>
          </DialogHeader>
          <div className="max-h-80 space-y-4 overflow-y-auto p-3">
            {filteredMatches.length > 0 ? (
              <div>
                <p className="mb-1.5 px-2 text-[10px] font-bold uppercase tracking-widest text-[#68756F]">
                  Matches
                </p>
                <div className="flex flex-col gap-0.5">
                  {filteredMatches.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => goTo(`/match-centre/${m.id}`)}
                      className="flex items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[#F4F7F5]"
                    >
                      <span className="truncate font-semibold text-[#18231F]">
                        {m.home} vs {m.away}
                      </span>
                      <span className="ml-2 shrink-0 text-xs text-[#68756F]">
                        {m.status === "LIVE" ? (
                          <span className="font-bold text-[#C83C49]">LIVE</span>
                        ) : (
                          m.format
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {filteredRoutes.length > 0 ? (
              <div>
                <p className="mb-1.5 px-2 text-[10px] font-bold uppercase tracking-widest text-[#68756F]">
                  Navigate
                </p>
                <div className="grid grid-cols-2 gap-1">
                  {filteredRoutes.map((r) => (
                    <button
                      key={r.to}
                      type="button"
                      onClick={() => goTo(r.to)}
                      className="rounded-lg px-2.5 py-2 text-left text-sm text-[#18231F] transition-colors hover:bg-[#F4F7F5] hover:text-[#087F5B]"
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
