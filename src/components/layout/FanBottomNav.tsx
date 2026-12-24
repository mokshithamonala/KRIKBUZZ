import { Link, useRouterState } from "@tanstack/react-router";
import { Bot, Gift, Home, Radio, Trophy } from "lucide-react";

import { cn } from "@/lib/utils";

const items = [
  { to: "/", label: "Home", icon: Home, exact: true },
  { to: "/live-matches", label: "Matches", icon: Radio },
  { to: "/match-centre", label: "Centre", icon: Trophy },
  { to: "/ask-ai", label: "Ask AI", icon: Bot },
  { to: "/rewards", label: "Rewards", icon: Gift },
] as const;

export function FanBottomNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <nav
      aria-label="Mobile navigation"
      className="glass-strong fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-x-0 border-b-0 px-1 py-1.5 md:hidden"
    >
      {items.map((item) => {
        const active = item.to === "/" ? pathname === "/" || pathname === "/home" : pathname.startsWith(item.to);
        return (
          <Link
            key={item.to}
            to={item.to}
            className={cn(
              "flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[0.65rem] font-semibold transition-colors",
              active ? "text-primary-glow" : "text-muted-foreground",
            )}
          >
            <item.icon className="size-4" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
