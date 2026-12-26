import { Link, useRouterState } from "@tanstack/react-router";
import { Compass, Home, Radio, User } from "lucide-react";

import { cn } from "@/lib/utils";

const items = [
  { to: "/", label: "Home", icon: Home },
  { to: "/live-matches", label: "Live", icon: Radio },
  { to: "/experiences", label: "Experiences", icon: Compass },
  { to: "/profile", label: "Profile", icon: User },
] as const;

export function FanBottomNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <nav
      aria-label="Mobile navigation"
      className="glass-strong fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-x-0 border-b-0 border-t border-border/60 px-2 py-1.5 md:hidden"
    >
      {items.map((item) => {
        const active =
          item.to === "/"
            ? pathname === "/" || pathname === "/home"
            : pathname.startsWith(item.to);
        return (
          <Link
            key={item.to}
            to={item.to}
            className={cn(
              "relative flex flex-col items-center gap-1 rounded-xl py-1.5 text-[0.68rem] font-medium transition-colors",
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {active ? (
              <span
                className="absolute top-0 h-0.5 w-6 rounded-full bg-primary"
                aria-hidden="true"
              />
            ) : null}
            <item.icon className={cn("size-4", active && "text-primary")} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
