import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import type { DeliveryEvent } from "@/types/cricket";

interface BannerEvent {
  dedupKey: string;
  label: string;
  sublabel: string;
  tone: "six" | "four" | "wicket" | "over" | "milestone" | "complete";
}

function classifyBanner(event: DeliveryEvent, matchStatus: string): BannerEvent | null {
  const dedupKey = `${event.matchId}-${event.innings}-${event.sequence}`;
  if (matchStatus === "COMPLETED") {
    return {
      dedupKey: `${dedupKey}-complete`,
      label: "MATCH COMPLETE",
      sublabel: "Final result recorded",
      tone: "complete",
    };
  }
  if (event.isWicket) {
    return {
      dedupKey,
      label: "WICKET!",
      sublabel: `${event.batter} dismissed`,
      tone: "wicket",
    };
  }
  if (event.runsOffBat === 6) {
    return {
      dedupKey,
      label: "SIX!",
      sublabel: `${event.batter} launches a maximum`,
      tone: "six",
    };
  }
  if (event.runsOffBat === 4) {
    return {
      dedupKey,
      label: "FOUR!",
      sublabel: `${event.batter} finds the boundary`,
      tone: "four",
    };
  }
  if (event.isLegal && event.ballInOver === 6) {
    return {
      dedupKey: `${dedupKey}-ov`,
      label: `OVER ${event.over + 1} COMPLETE`,
      sublabel: `${event.bowler} finishes the over`,
      tone: "over",
    };
  }
  return null;
}

const TONE_CLASS: Record<BannerEvent["tone"], string> = {
  six: "border-[#D4A72C] bg-[#173D32] text-[#F5D67B]",
  four: "border-[#087F5B] bg-[#087F5B] text-white",
  wicket: "border-[#C83C49] bg-[#C83C49] text-white",
  over: "border-[#087F5B]/40 bg-[#F4F7F5] text-[#173D32]",
  milestone: "border-[#D4A72C]/60 bg-[#D4A72C]/15 text-[#7A5B0B]",
  complete: "border-[#D4A72C] bg-[#173D32] text-[#F5D67B]",
};

/**
 * Lightweight, non-blocking cricket outcome flash strip.
 * Deduplicated strictly by (matchId, innings, sequence) so repeated renders
 * never re-trigger animations and WebSocket updates are never blocked.
 */
export function MatchScoreboardAnimation({
  latestEvent,
  matchStatus,
  className,
}: {
  latestEvent: DeliveryEvent | undefined;
  matchStatus: string;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const seenKeysRef = useRef<Set<string>>(new Set());
  const [banner, setBanner] = useState<BannerEvent | null>(null);

  useEffect(() => {
    if (!latestEvent) return;
    const candidate = classifyBanner(latestEvent, matchStatus);
    if (!candidate) return;
    if (seenKeysRef.current.has(candidate.dedupKey)) return;
    seenKeysRef.current.add(candidate.dedupKey);
    if (seenKeysRef.current.size > 200) {
      const oldest = seenKeysRef.current.values().next().value;
      if (oldest) seenKeysRef.current.delete(oldest);
    }

    setBanner(candidate);
    const timeoutMs = candidate.tone === "complete" ? 4500 : 2100;
    const timer = window.setTimeout(() => {
      setBanner((cur) => (cur?.dedupKey === candidate.dedupKey ? null : cur));
    }, timeoutMs);
    return () => window.clearTimeout(timer);
  }, [latestEvent, matchStatus]);

  return (
    <div className={cn("min-h-[30px]", className)} aria-live="polite">
      <AnimatePresence mode="wait">
        {banner ? (
          <motion.div
            key={banner.dedupKey}
            initial={reduce ? { opacity: 1 } : { opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: reduce ? 0 : 0.24, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              "inline-flex flex-wrap items-center gap-2 rounded-full border px-3 py-1 text-xs font-extrabold tracking-wide shadow-sm",
              TONE_CLASS[banner.tone],
            )}
          >
            <span>{banner.label}</span>
            <span className="font-medium opacity-85">{banner.sublabel}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
