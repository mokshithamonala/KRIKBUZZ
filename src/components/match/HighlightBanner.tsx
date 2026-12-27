import { useRouterState } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect } from "react";

import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { cn } from "@/lib/utils";

export function HighlightBanner() {
  const { lastDeliveredHighlight, clearHighlight, preferences } = useKrikbuzz();
  const { pathname, searchStr } = useRouterState({
    select: (s) => ({ pathname: s.location.pathname, searchStr: s.location.searchStr }),
  });

  // Only show simulated demo delivery banners when explicitly viewing the isolated Demo Simulator route
  const isDemoRoute =
    pathname === "/match-centre/demo" ||
    pathname === "/match-centre/m1" ||
    (pathname === "/match-centre" && new URLSearchParams(searchStr).get("mode") === "demo");

  useEffect(() => {
    if (!lastDeliveredHighlight) return;
    const t = window.setTimeout(clearHighlight, 4200);
    return () => window.clearTimeout(t);
  }, [clearHighlight, lastDeliveredHighlight]);

  if (!isDemoRoute || !lastDeliveredHighlight) return null;
  if (
    preferences.spoiler.enabled &&
    ((lastDeliveredHighlight.kind === "wicket" && preferences.spoiler.hideWickets) ||
      ((lastDeliveredHighlight.kind === "four" || lastDeliveredHighlight.kind === "six") &&
        preferences.spoiler.hideBoundaries))
  ) {
    return null;
  }

  return (
    <AnimatePresence>
      <motion.div
        key={lastDeliveredHighlight.label}
        initial={{ opacity: 0, y: -24, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -20 }}
        role="status"
        aria-live="assertive"
        className={cn(
          "fixed left-1/2 top-20 z-[55] flex -translate-x-1/2 items-center gap-3 rounded-full border px-5 py-2.5 text-sm font-bold shadow-glow backdrop-blur-xl",
          lastDeliveredHighlight.kind === "wicket" && "border-live/60 bg-live/90 text-white",
          lastDeliveredHighlight.kind === "six" &&
            "border-pitch/60 bg-pitch/90 text-pitch-foreground",
          lastDeliveredHighlight.kind === "four" &&
            "border-primary/60 bg-primary/90 text-primary-foreground",
        )}
      >
        <span className="font-display text-xl uppercase tracking-wide">
          {lastDeliveredHighlight.label}
        </span>
        <button type="button" onClick={clearHighlight} aria-label="Dismiss highlight">
          <X className="size-4" />
        </button>
      </motion.div>
    </AnimatePresence>
  );
}
