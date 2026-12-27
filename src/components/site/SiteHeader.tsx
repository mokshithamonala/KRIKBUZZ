import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Award,
  Bell,
  Gift,
  Heart,
  HelpCircle,
  History,
  LogIn,
  LogOut,
  Menu,
  Mic,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  ShieldOff,
  Target,
  Trophy,
  User as UserIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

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
import { hackathonApi } from "@/lib/api/hackathon";
import { cn } from "@/lib/utils";
import { FanAvatar } from "./FanAvatar";
import { Logo } from "./Logo";

const mainNavLinks = [
  { to: "/", label: "Home" },
  { to: "/live-matches", label: "Live & Schedule" },
  { to: "/match-centre", label: "Match Centre" },
  { to: "/experiences", label: "Experiences" },
  { to: "/leaderboard", label: "Leaderboard" },
  { to: "/admin", label: "Admin Console" },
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

const allRoutes = [
  ...mainNavLinks,
  { to: "/auth", label: "Sign Up / Sign In" },
  ...matchToolsNav,
  ...arenaNav,
  { to: "/profile", label: "My Profile" },
  { to: "/notifications", label: "Notifications" },
  { to: "/settings", label: "Account Settings" },
];

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const {
    user,
    isAuthenticated,
    isDemoAccount,
    rewardBalance,
    leaderboardRank,
    matches,
    preferences,
    updateSpoiler,
    notifications,
    setNotificationDrawerOpen,
    missedDeliveries,
    setCatchUpOpen,
    simulateAwayAndMissBalls,
    logoutSession,
    voiceModalOpen,
    setVoiceModalOpen,
    voiceState,
  } = useKrikbuzz();

  const [hasRealLiveMatch, setHasRealLiveMatch] = useState(false);
  const [realSearchMatches, setRealSearchMatches] = useState<
    Array<{
      id: string;
      title: string;
      series: string;
      status: string;
      format: string;
      venue: string;
    }>
  >([]);

  useEffect(() => {
    let cancelled = false;
    const checkRealLive = () => {
      hackathonApi
        .liveCricket()
        .then((res) => {
          if (cancelled) return;
          const list = res?.matches ?? [];
          setHasRealLiveMatch(list.some((m) => m.normalized_status === "Live"));
          setRealSearchMatches(
            list.map((m) => ({
              id: m.id,
              title: m.short_title ?? m.name,
              series: m.series ?? "",
              status: m.normalized_status ?? m.status ?? "",
              format: m.format_label ?? m.match_type ?? "MATCH",
              venue: m.venue ?? "",
            })),
          );
        })
        .catch(() => {
          if (!cancelled) setHasRealLiveMatch(false);
        });
    };
    checkRealLive();
    const timer = window.setInterval(checkRealLive, 60_000);
    const onFocus = () => checkRealLive();
    const onVis = () => {
      if (document.visibilityState === "visible") checkRealLive();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const hasLiveMatch = hasRealLiveMatch;
  const unreadCount = notifications.filter((n) => !n.read).length;
  const shieldOn = preferences.spoiler.enabled;
  const isActualAdmin = isAuthenticated && user.role === "ADMIN";
  const showAdminEntry = isActualAdmin || isDemoAccount;
  const visibleNavLinks = useMemo(
    () =>
      mainNavLinks
        .filter((item) => item.to !== "/admin" || showAdminEntry)
        .map((item) =>
          item.to === "/admin" && !isActualAdmin ? { ...item, label: "Admin Demo Console" } : item,
        ),
    [isActualAdmin, showAdminEntry],
  );

  const filteredMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return realSearchMatches.slice(0, 5);
    return realSearchMatches
      .filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.series.toLowerCase().includes(q) ||
          m.venue.toLowerCase().includes(q) ||
          m.format.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [realSearchMatches, query]);

  const filteredRoutes = useMemo(() => {
    const q = query.trim().toLowerCase();
    const allowed = allRoutes.filter((r) => r.to !== "/admin" || showAdminEntry);
    if (!q) return matchToolsNav.slice(0, 6);
    return allowed.filter((r) => r.label.toLowerCase().includes(q)).slice(0, 8);
  }, [query, showAdminEntry]);

  function goTo(to: string) {
    setSearchOpen(false);
    setQuery("");
    void navigate({ to });
  }

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 border-b border-[#E1E7E3] bg-white/95 backdrop-blur-md">
        <div className="shell flex h-[4.25rem] items-center justify-between gap-3 xl:gap-5">
          <Link to="/" aria-label="KRIKBUZZ LIVE home" className="shrink-0">
            <Logo showLive={hasLiveMatch} />
          </Link>

          {/* Primary Navigation in exact required order */}
          <nav
            className="hidden min-w-0 items-center justify-center gap-0.5 lg:flex xl:gap-1"
            aria-label="Main navigation"
          >
            {visibleNavLinks.map((item) => {
              const active =
                item.to === "/"
                  ? pathname === "/" || pathname === "/home"
                  : pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    "relative whitespace-nowrap rounded-lg px-2.5 py-2 text-[13px] font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] xl:px-3 xl:text-sm",
                    active
                      ? "text-[#087F5B]"
                      : "text-[#18231F]/80 hover:bg-[#F4F7F5] hover:text-[#173D32]",
                  )}
                >
                  {item.label}
                  {active ? (
                    <span
                      className="absolute inset-x-2.5 bottom-0 h-[3px] rounded-t-full bg-[#087F5B]"
                      aria-hidden="true"
                    />
                  ) : null}
                </Link>
              );
            })}

            {/* Item 7: Sign Up / Sign In (visually prominent emerald CTA) */}
            <Link
              to="/auth"
              className={cn(
                "ml-1 inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#087F5B] px-3.5 text-[13px] font-bold text-white shadow-xs transition-all duration-150 hover:bg-[#06684A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] focus-visible:ring-offset-2 xl:text-sm",
                pathname.startsWith("/auth") && "ring-2 ring-[#173D32] ring-offset-1",
              )}
            >
              {isAuthenticated ? "Account" : "Sign Up / Sign In"}
            </Link>
          </nav>

          {/* Right Action Cluster: Search, Voice Mic, Bell + Count, Profile Avatar */}
          <div className="flex shrink-0 items-center justify-end gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              className="size-9 rounded-full text-[#18231F]/80 transition-colors hover:bg-[#F4F7F5] hover:text-[#087F5B]"
              onClick={() => setSearchOpen(true)}
              aria-label="Search matches and features"
            >
              <Search className="size-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "relative size-9 rounded-full transition-all",
                voiceModalOpen || voiceState !== "idle"
                  ? "bg-[#087F5B] text-white shadow-glow hover:bg-[#06684A]"
                  : "text-[#18231F]/80 hover:bg-[#E8F3EE] hover:text-[#087F5B]",
              )}
              onClick={() => setVoiceModalOpen(true)}
              aria-label={`Open KRIKBUZZ Voice Assistant (${voiceState})`}
              title="KRIKBUZZ Voice — AI Cricket Assistant"
            >
              <Mic className="size-4" />
              {voiceState === "listening" || voiceState === "speaking" ? (
                <span className="absolute -right-0.5 -top-0.5 flex size-2.5">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#D4A72C] opacity-75" />
                  <span className="relative inline-flex size-2.5 rounded-full bg-[#D4A72C]" />
                </span>
              ) : null}
            </Button>

            <Button
              variant="ghost"
              size="icon"
              className="relative size-9 rounded-full text-[#18231F]/80 transition-colors hover:bg-[#F4F7F5] hover:text-[#087F5B]"
              onClick={() => setNotificationDrawerOpen(true)}
              aria-label={`Notifications (${unreadCount} unread)`}
            >
              <Bell className="size-4" />
              {unreadCount > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-[1.1rem] items-center justify-center rounded-full bg-[#C83C49] px-1 text-[10px] font-bold leading-4 text-white ring-2 ring-white tabular-nums">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              ) : null}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Open profile menu"
                  className="inline-flex items-center gap-2 rounded-full p-0.5 pr-1 transition-colors hover:bg-[#F4F7F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B]"
                >
                  <FanAvatar
                    isDemoAccount={isDemoAccount}
                    initials={user.avatarInitials}
                    size="sm"
                  />
                  {isAuthenticated ? (
                    <span className="hidden max-w-[9rem] truncate text-xs font-bold text-[#18231F] xl:inline">
                      {user.displayName}
                    </span>
                  ) : null}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-72 border-[#E1E7E3] bg-white p-1.5 shadow-lg"
              >
                <DropdownMenuLabel className="flex items-center gap-3 rounded-lg bg-[#F4F7F5] p-2.5">
                  <FanAvatar
                    isDemoAccount={isDemoAccount}
                    initials={user.avatarInitials}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-[#18231F]">
                        {user.displayName}
                      </span>
                      {isDemoAccount ? (
                        <span className="shrink-0 rounded bg-[#087F5B]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#087F5B]">
                          Demo Account
                        </span>
                      ) : (
                        <span className="shrink-0 rounded bg-[#E8F3EE] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#173D32]">
                          {user.role === "ADMIN" ? "Admin" : "Registered Fan"}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs font-normal text-[#68756F]">
                      @{user.username} · {rewardBalance} XP ·{" "}
                      {leaderboardRank > 0 ? `Rank #${leaderboardRank}` : "Unranked"}
                    </p>
                  </div>
                </DropdownMenuLabel>

                <DropdownMenuSeparator />

                <DropdownMenuItem asChild className="cursor-pointer">
                  <Link to="/profile" className="flex items-center gap-2">
                    <UserIcon className="size-3.5 text-[#087F5B]" />
                    My Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="cursor-pointer">
                  <Link
                    to="/profile"
                    search={{ tab: "predictions" }}
                    className="flex items-center gap-2"
                  >
                    <Target className="size-3.5 text-[#087F5B]" />
                    My Predictions
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="cursor-pointer">
                  <Link
                    to="/profile"
                    search={{ tab: "quizzes" }}
                    className="flex items-center gap-2"
                  >
                    <HelpCircle className="size-3.5 text-[#087F5B]" />
                    My Quiz History
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="cursor-pointer">
                  <Link
                    to="/profile"
                    search={{ tab: "rewards" }}
                    className="flex items-center gap-2"
                  >
                    <Award className="size-3.5 text-[#B58918]" />
                    My Goodies
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="cursor-pointer">
                  <Link to="/rewards" className="flex items-center gap-2">
                    <Gift className="size-3.5 text-[#B58918]" />
                    My Rewards
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="cursor-pointer">
                  <Link to="/leaderboard" className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <Trophy className="size-3.5 text-[#087F5B]" />
                      My Points
                    </span>
                    <span className="font-mono text-[11px] font-bold text-[#087F5B]">
                      {rewardBalance} XP
                    </span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="cursor-pointer">
                  <Link
                    to="/profile"
                    search={{ tab: "achievements" }}
                    className="flex items-center gap-2"
                  >
                    <Award className="size-3.5 text-[#087F5B]" />
                    My Achievements
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="cursor-pointer">
                  <Link to="/notifications" className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <Bell className="size-3.5 text-[#087F5B]" />
                      Notifications
                    </span>
                    {unreadCount > 0 ? (
                      <span className="rounded bg-[#C83C49]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#C83C49]">
                        {unreadCount}
                      </span>
                    ) : null}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="cursor-pointer">
                  <Link
                    to="/profile"
                    search={{ tab: "settings" }}
                    className="flex items-center gap-2"
                  >
                    <Heart className="size-3.5 text-[#C83C49]" />
                    Favourite Teams
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="cursor-pointer">
                  <Link to="/settings" className="flex items-center gap-2">
                    <Settings className="size-3.5 text-[#68756F]" />
                    Account Settings
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuSeparator />

                <DropdownMenuItem
                  onSelect={() => updateSpoiler({ enabled: !shieldOn })}
                  className="cursor-pointer justify-between"
                >
                  <span className="flex items-center gap-2">
                    {shieldOn ? (
                      <Shield className="size-3.5 text-[#B58918]" />
                    ) : (
                      <ShieldOff className="size-3.5 text-[#68756F]" />
                    )}
                    Spoiler Shield
                  </span>
                  <span
                    className={cn(
                      "text-[10px] font-bold uppercase",
                      shieldOn ? "text-[#B58918]" : "text-[#68756F]",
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
                    <History className="size-3.5 text-[#087F5B]" />
                    Catch Up
                  </span>
                  {missedDeliveries.length > 0 ? (
                    <span className="text-[10px] font-bold text-[#087F5B]">
                      {missedDeliveries.length}
                    </span>
                  ) : null}
                </DropdownMenuItem>

                <DropdownMenuSeparator />

                {showAdminEntry ? (
                  <DropdownMenuItem asChild className="cursor-pointer">
                    <Link to="/admin" className="flex items-center gap-2 font-medium">
                      <ShieldAlert className="size-3.5 text-[#B58918]" />
                      {isActualAdmin ? "Admin Console" : "Admin Demo Console"}
                    </Link>
                  </DropdownMenuItem>
                ) : null}

                {isAuthenticated ? (
                  <DropdownMenuItem
                    onSelect={() => void logoutSession()}
                    className="cursor-pointer font-semibold text-[#C83C49] focus:text-[#C83C49]"
                  >
                    <LogOut className="mr-2 size-3.5" />
                    Sign Out
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem asChild className="cursor-pointer font-semibold text-[#087F5B]">
                    <Link to="/auth" className="flex items-center gap-2">
                      <LogIn className="size-3.5" />
                      Sign Up / Sign In
                    </Link>
                  </DropdownMenuItem>
                )}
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
                  <div className="flex items-center justify-between rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] p-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FanAvatar
                        isDemoAccount={isDemoAccount}
                        initials={user.avatarInitials}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#18231F]">
                          {user.displayName}
                        </p>
                        <p className="text-[11px] font-semibold text-[#087F5B]">
                          {isDemoAccount ? "Demo Account" : user.role} · {rewardBalance} XP
                        </p>
                      </div>
                    </div>
                  </div>

                  <div>
                    <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-widest text-[#68756F]">
                      Navigation
                    </p>
                    <div className="flex flex-col gap-0.5">
                      {visibleNavLinks.map((item) => (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={() => setMenuOpen(false)}
                          className="rounded-lg px-2.5 py-2 text-sm font-semibold text-[#18231F] transition-colors hover:bg-[#F4F7F5] hover:text-[#087F5B]"
                        >
                          {item.label}
                        </Link>
                      ))}
                      <Link
                        to="/auth"
                        onClick={() => setMenuOpen(false)}
                        className="mt-1 rounded-lg bg-[#087F5B] px-3 py-2.5 text-center text-sm font-bold text-white transition-colors hover:bg-[#06684A]"
                      >
                        {isAuthenticated ? "Account" : "Sign Up / Sign In"}
                      </Link>
                    </div>
                  </div>

                  {[
                    { title: "Match Tools", items: matchToolsNav },
                    { title: "Play & Social", items: arenaNav },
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
                      onClick={() => goTo(`/match-centre/${encodeURIComponent(m.id)}`)}
                      className="flex items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[#F4F7F5]"
                    >
                      <span className="truncate font-semibold text-[#18231F]">{m.title}</span>
                      <span className="ml-2 shrink-0 text-xs text-[#68756F]">
                        {m.status === "Live" ? (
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
