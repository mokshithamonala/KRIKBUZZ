import { AnimatePresence, motion } from "framer-motion";
import { Radio } from "lucide-react";

import { cn } from "@/lib/utils";
import type { DeliveryEvent, DeliveryOutcome } from "@/types/cricket";

interface AnimatedPitchStageProps {
  battingCode: string;
  bowlingCode: string;
  strikerName: string;
  nonStrikerName: string;
  bowlerName: string;
  latestEvent?: DeliveryEvent | undefined;
  isMasked?: boolean;
  className?: string;
}

function getEventStyle(outcome?: DeliveryOutcome) {
  switch (outcome) {
    case "W":
      return { label: "WICKET!", color: "#f43f5e", ring: "rgba(244,63,94,0.45)", kind: "wicket" as const };
    case "6":
      return { label: "MAXIMUM · SIX", color: "#4ade80", ring: "rgba(74,222,128,0.45)", kind: "six" as const };
    case "4":
      return { label: "BOUNDARY · FOUR", color: "#22d3ee", ring: "rgba(34,211,238,0.45)", kind: "four" as const };
    case "WD":
      return { label: "WIDE BALL", color: "#facc15", ring: "rgba(250,204,21,0.35)", kind: "extra" as const };
    case "NB":
      return { label: "NO BALL", color: "#c084fc", ring: "rgba(192,132,252,0.35)", kind: "extra" as const };
    case "dot":
      return { label: "DOT BALL", color: "#94a3b8", ring: "rgba(148,163,184,0.28)", kind: "dot" as const };
    default:
      return {
        label: outcome ? `${outcome} RUN${outcome === "1" ? "" : "S"}` : "READY",
        color: "#38bdf8",
        ring: "rgba(56,189,248,0.32)",
        kind: "run" as const,
      };
  }
}

/**
 * Original event-driven animated cricket ground stage.
 * Used for Demo Live matches with no mapped video feed so no unrelated video is ever reused.
 * Intentionally does NOT fabricate Hawk-Eye trajectories, exact shot coordinates, or ball speed.
 */
export function AnimatedPitchStage({
  battingCode,
  bowlingCode,
  strikerName,
  nonStrikerName,
  bowlerName,
  latestEvent,
  isMasked = false,
  className,
}: AnimatedPitchStageProps) {
  const outcome = isMasked ? undefined : latestEvent?.outcome;
  const style = getEventStyle(outcome);
  const eventKey = latestEvent?.eventId ?? "idle";

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border border-border/80 bg-[#050c17]",
        className,
      )}
    >
      {/* Top Broadcast Meta */}
      <div className="absolute inset-x-0 top-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-b from-black/80 via-black/45 to-transparent px-4 py-3 text-xs sm:px-5">
        <div className="flex items-center gap-2 font-semibold text-white">
          <Radio className="size-3.5 text-live" />
          <span>{battingCode} vs {bowlingCode}</span>
          <span className="text-white/40" aria-hidden="true">·</span>
          <span className="text-white/75">Event-Based Simulation</span>
        </div>
        <span className="font-medium text-white/65">Not optical tracking</span>
      </div>

      {/* Broadcast Cricket Ground SVG */}
      <svg
        viewBox="0 0 800 390"
        className="block h-auto w-full select-none"
        role="img"
        aria-label={`Animated cricket pitch showing ${strikerName} facing ${bowlerName}`}
      >
        <defs>
          <radialGradient id="kbFieldGlow" cx="50%" cy="54%" r="55%">
            <stop offset="0%" stopColor="#14532d" stopOpacity="0.92" />
            <stop offset="52%" stopColor="#0f3d23" stopOpacity="0.95" />
            <stop offset="86%" stopColor="#082417" stopOpacity="1" />
            <stop offset="100%" stopColor="#040b14" stopOpacity="1" />
          </radialGradient>
          <linearGradient id="kbPitchStrip" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#9f865d" />
            <stop offset="50%" stopColor="#c4ab7d" />
            <stop offset="100%" stopColor="#987f58" />
          </linearGradient>
          <radialGradient id="kbFloodTopLeft" cx="12%" cy="6%" r="42%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="kbFloodTopRight" cx="88%" cy="6%" r="42%">
            <stop offset="0%" stopColor="#a3e635" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#a3e635" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Night Sky / Stadium Backdrop */}
        <rect x="0" y="0" width="800" height="390" fill="#050c17" />
        <rect x="0" y="0" width="800" height="390" fill="url(#kbFloodTopLeft)" />
        <rect x="0" y="0" width="800" height="390" fill="url(#kbFloodTopRight)" />

        {/* Subtle Stadium Bowl Tier Lines */}
        <ellipse cx="400" cy="215" rx="382" ry="158" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="2" />
        <ellipse cx="400" cy="215" rx="362" ry="146" fill="url(#kbFieldGlow)" stroke="rgba(255,255,255,0.22)" strokeWidth="2" />

        {/* Alternating Outfield Mowing Bands */}
        <clipPath id="kbOvalClip">
          <ellipse cx="400" cy="215" rx="360" ry="144" />
        </clipPath>
        <g clipPath="url(#kbOvalClip)" opacity="0.16">
          {[60, 140, 220, 300, 380, 460, 540, 620, 700].map((x, idx) => (
            <rect
              key={x}
              x={x}
              y="60"
              width="40"
              height="310"
              fill={idx % 2 === 0 ? "#4ade80" : "#052e16"}
            />
          ))}
        </g>

        {/* 30-Yard Inner Circle */}
        <ellipse
          cx="400"
          cy="215"
          rx="192"
          ry="78"
          fill="none"
          stroke="rgba(255,255,255,0.34)"
          strokeWidth="1.5"
          strokeDasharray="6 6"
        />

        {/* Animated Outcome Pulse Ring (Only triggers on genuine event change) */}
        <AnimatePresence mode="wait">
          {!isMasked && latestEvent && (style.kind === "four" || style.kind === "six" || style.kind === "wicket") ? (
            <motion.ellipse
              key={`pulse-${eventKey}`}
              cx="400"
              cy="215"
              rx="50"
              ry="20"
              fill="none"
              stroke={style.color}
              strokeWidth="4"
              initial={{ rx: 45, ry: 18, opacity: 0.95 }}
              animate={{
                rx: style.kind === "six" ? 360 : style.kind === "four" ? 345 : 150,
                ry: style.kind === "six" ? 145 : style.kind === "four" ? 138 : 65,
                opacity: 0,
              }}
              transition={{ duration: 1.05, ease: [0.16, 1, 0.3, 1] }}
            />
          ) : null}
        </AnimatePresence>

        {/* 22-Yard Pitch Strip */}
        <g transform="translate(400, 215)">
          <rect x="-13" y="-62" width="26" height="124" rx="4" fill="url(#kbPitchStrip)" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
          {/* Popping Creases */}
          <line x1="-22" y1="-44" x2="22" y2="-44" stroke="rgba(255,255,255,0.85)" strokeWidth="1.5" />
          <line x1="-22" y1="44" x2="22" y2="44" stroke="rgba(255,255,255,0.85)" strokeWidth="1.5" />
          {/* Bowling Stumps (Top) & Striker Stumps (Bottom) */}
          <g fill="#f8fafc">
            <rect x="-6" y="-56" width="2.2" height="9" rx="1" />
            <rect x="-1.1" y="-56" width="2.2" height="9" rx="1" />
            <rect x="3.8" y="-56" width="2.2" height="9" rx="1" />
            <rect x="-6" y="47" width="2.2" height="9" rx="1" />
            <rect x="-1.1" y="47" width="2.2" height="9" rx="1" />
            <rect x="3.8" y="47" width="2.2" height="9" rx="1" />
          </g>
        </g>

        {/* Subtle Animated Generic Delivery Line Along Pitch (Strictly bowler -> crease, no fake shot angle!) */}
        {!isMasked && latestEvent ? (
          <motion.circle
            key={`ball-${eventKey}`}
            cx="400"
            r="5"
            fill={style.color}
            initial={{ cy: 162, opacity: 0.95, scale: 0.8 }}
            animate={{
              cy: style.kind === "wicket" ? 266 : 254,
              opacity: [0.95, 1, 0.85],
              scale: style.kind === "six" || style.kind === "four" ? [0.85, 1.35, 1] : 1,
            }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          />
        ) : null}

        {/* Fielder Positions (Representative Generic Layout, NOT claimed as live GPS tracking) */}
        {[
          [245, 175],
          [265, 255],
          [325, 130],
          [485, 130],
          [555, 175],
          [535, 260],
          [175, 218],
          [625, 218],
          [400, 96],
        ].map(([x, y], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r="5"
            fill="#e2e8f0"
            fillOpacity="0.45"
            stroke="#0f172a"
            strokeWidth="1.5"
          />
        ))}

        {/* Bowler Marker */}
        <g transform="translate(400, 146)">
          <circle r="10" fill="#a855f7" stroke="#f8fafc" strokeWidth="2" />
          <text
            y="-16"
            textAnchor="middle"
            fill="#e2e8f0"
            fontSize="11"
            fontWeight="700"
            fontFamily="Manrope, sans-serif"
          >
            {bowlerName}
          </text>
        </g>

        {/* Non-Striker Marker */}
        <g transform="translate(366, 171)">
          <circle r="8.5" fill="#0ea5e9" stroke="#f8fafc" strokeWidth="2" />
          <text
            x="-16"
            y="4"
            textAnchor="end"
            fill="#cbd5e1"
            fontSize="10.5"
            fontWeight="600"
            fontFamily="Manrope, sans-serif"
          >
            {nonStrikerName}
          </text>
        </g>

        {/* Striker Marker */}
        <g transform="translate(400, 272)">
          <circle r="11" fill="#22d3ee" stroke="#f8fafc" strokeWidth="2.2" />
          <text
            y="27"
            textAnchor="middle"
            fill="#f8fafc"
            fontSize="11.5"
            fontWeight="700"
            fontFamily="Manrope, sans-serif"
          >
            {strikerName} *
          </text>
        </g>

        {/* Central Event Callout Banner */}
        <AnimatePresence mode="wait">
          <motion.g
            key={eventKey}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.25 }}
          >
            <rect
              x="296"
              y="322"
              width="208"
              height="36"
              rx="10"
              fill="rgba(5,12,23,0.88)"
              stroke={style.color}
              strokeWidth="1.5"
            />
            <text
              x="400"
              y="345"
              textAnchor="middle"
              fill={style.color}
              fontSize="14"
              fontWeight="800"
              letterSpacing="1.2"
              fontFamily="Barlow Condensed, sans-serif"
            >
              {isMasked ? "SCORE HIDDEN" : style.label}
            </text>
          </motion.g>
        </AnimatePresence>
      </svg>

      {/* Bottom Broadcast Scorebug Ribbon (inspired by live sports OTT presentation) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 bg-gradient-to-r from-[#081224] via-[#0c1a33] to-[#081224] px-4 py-3 text-xs sm:px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center rounded-md bg-primary/15 px-2 py-0.5 font-score text-sm font-bold uppercase tracking-wide text-primary-glow">
            {battingCode} v {bowlingCode}
          </span>
          <span className="truncate font-semibold text-foreground/95">
            {isMasked
              ? "Spoiler Shield active — reveal score to view live event playback."
              : latestEvent
                ? `${latestEvent.batter} vs ${latestEvent.bowler}`
                : `${strikerName} vs ${bowlerName}`}
          </span>
          {!isMasked && latestEvent ? (
            <span
              className="inline-flex items-center rounded-md px-2 py-0.5 font-score text-sm font-extrabold uppercase tracking-wider text-[#040b14]"
              style={{ backgroundColor: style.color }}
            >
              {latestEvent.outcome.toUpperCase()}
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-3 tabular-nums">
          {!isMasked && latestEvent ? (
            <span className="font-score text-sm font-bold text-foreground/85">
              OV {latestEvent.overLabel}
            </span>
          ) : null}
          <span className="font-mono text-[0.7rem] text-primary-glow">
            {isMasked ? "Hidden" : latestEvent ? `Seq #${latestEvent.sequence}` : "Demo"}
          </span>
        </div>
      </div>
    </div>
  );
}
