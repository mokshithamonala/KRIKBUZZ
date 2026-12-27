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
  badgeLabel?: string;
  oversText?: string | undefined;
  statusLabel?: string | undefined;
  isSnapshotOnly?: boolean | undefined;
}

function getEventStyle(outcome?: DeliveryOutcome) {
  switch (outcome) {
    case "W":
      return { label: "WICKET!", color: "#C83C49", kind: "wicket" as const };
    case "6":
      return { label: "MAXIMUM · SIX", color: "#D4A72C", kind: "six" as const };
    case "4":
      return { label: "BOUNDARY · FOUR", color: "#087F5B", kind: "four" as const };
    case "WD":
      return { label: "WIDE BALL", color: "#D4A72C", kind: "extra" as const };
    case "NB":
      return { label: "NO BALL", color: "#D4A72C", kind: "extra" as const };
    case "dot":
      return { label: "DOT BALL", color: "#68756F", kind: "dot" as const };
    default:
      return {
        label: outcome ? `${outcome} RUN${outcome === "1" ? "" : "S"}` : "READY · 0.0 OV",
        color: "#087F5B",
        kind: "run" as const,
      };
  }
}

/**
 * Light emerald-green event-driven animated cricket ground stage.
 * Zero black/blue/cyan styling; does NOT fabricate optical tracking or Hawk-Eye.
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
  badgeLabel = "Simulated demo view",
  oversText,
  statusLabel,
  isSnapshotOnly = false,
}: AnimatedPitchStageProps) {
  const outcome = isMasked || isSnapshotOnly ? undefined : latestEvent?.outcome;
  const style = isSnapshotOnly
    ? {
        label: statusLabel ? statusLabel.toUpperCase().slice(0, 22) : "SCORE SNAPSHOT",
        color: "#087F5B",
        kind: "run" as const,
      }
    : getEventStyle(outcome);
  const eventKey = latestEvent?.eventId ?? "idle";

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border border-[#E1E7E3] bg-[#173D32] shadow-[var(--shadow-card)]",
        className,
      )}
    >
      {/* Top Broadcast Meta */}
      <div className="absolute inset-x-0 top-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-b from-[#0E2921]/85 via-[#0E2921]/40 to-transparent px-4 py-3 text-xs sm:px-5">
        <div className="flex items-center gap-2 font-semibold text-white">
          <Radio className="size-3.5 text-[#D4A72C]" />
          <span>
            {battingCode} vs {bowlingCode}
          </span>
          <span className="text-white/45" aria-hidden="true">
            ·
          </span>
          <span className="text-white/85">Event-Driven Pitch Stage</span>
        </div>
        <span className="text-[11px] font-medium text-white/75">{badgeLabel}</span>
      </div>

      {/* Emerald Cricket Ground SVG */}
      <svg
        viewBox="0 0 800 360"
        className="block h-auto w-full select-none"
        role="img"
        aria-label={`Animated cricket pitch showing ${strikerName} facing ${bowlerName}`}
      >
        <defs>
          <radialGradient id="kbEmeraldTurf" cx="50%" cy="54%" r="55%">
            <stop offset="0%" stopColor="#148F68" />
            <stop offset="56%" stopColor="#087F5B" />
            <stop offset="88%" stopColor="#173D32" />
            <stop offset="100%" stopColor="#0E2921" />
          </radialGradient>
          <linearGradient id="kbClayPitch" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#D7C39A" />
            <stop offset="50%" stopColor="#E9D9B5" />
            <stop offset="100%" stopColor="#CBB58B" />
          </linearGradient>
        </defs>

        <rect x="0" y="0" width="800" height="360" fill="#173D32" />
        <ellipse
          cx="400"
          cy="198"
          rx="374"
          ry="148"
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="2"
        />
        <ellipse
          cx="400"
          cy="198"
          rx="354"
          ry="136"
          fill="url(#kbEmeraldTurf)"
          stroke="rgba(255,255,255,0.55)"
          strokeWidth="2.5"
        />

        {/* Mowing stripes */}
        <clipPath id="kbEmeraldOval">
          <ellipse cx="400" cy="198" rx="352" ry="134" />
        </clipPath>
        <g clipPath="url(#kbEmeraldOval)" opacity="0.14">
          {[70, 150, 230, 310, 390, 470, 550, 630, 710].map((x, idx) => (
            <rect
              key={x}
              x={x}
              y="40"
              width="40"
              height="320"
              fill={idx % 2 === 0 ? "#FFFFFF" : "#0E2921"}
            />
          ))}
        </g>

        {/* 30-yard inner circle */}
        <ellipse
          cx="400"
          cy="198"
          rx="190"
          ry="74"
          fill="none"
          stroke="rgba(255,255,255,0.55)"
          strokeWidth="1.5"
          strokeDasharray="6 6"
        />

        {/* Outcome pulse ring */}
        <AnimatePresence mode="wait">
          {!isMasked &&
          latestEvent &&
          (style.kind === "four" || style.kind === "six" || style.kind === "wicket") ? (
            <motion.ellipse
              key={`pulse-${eventKey}`}
              cx="400"
              cy="198"
              rx="45"
              ry="18"
              fill="none"
              stroke={style.kind === "wicket" ? "#C83C49" : "#D4A72C"}
              strokeWidth="4"
              initial={{ rx: 45, ry: 18, opacity: 0.95 }}
              animate={{
                rx: style.kind === "six" ? 352 : style.kind === "four" ? 335 : 150,
                ry: style.kind === "six" ? 134 : style.kind === "four" ? 126 : 60,
                opacity: 0,
              }}
              transition={{ duration: 0.95, ease: [0.16, 1, 0.3, 1] }}
            />
          ) : null}
        </AnimatePresence>

        {/* 22-yard pitch strip */}
        <g transform="translate(400, 198)">
          <rect
            x="-13"
            y="-58"
            width="26"
            height="116"
            rx="4"
            fill="url(#kbClayPitch)"
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="1"
          />
          <line x1="-22" y1="-41" x2="22" y2="-41" stroke="#FFFFFF" strokeWidth="1.5" />
          <line x1="-22" y1="41" x2="22" y2="41" stroke="#FFFFFF" strokeWidth="1.5" />
          <g fill="#18231F">
            <rect x="-6" y="-52" width="2.2" height="8" rx="1" />
            <rect x="-1.1" y="-52" width="2.2" height="8" rx="1" />
            <rect x="3.8" y="-52" width="2.2" height="8" rx="1" />
            <rect x="-6" y="44" width="2.2" height="8" rx="1" />
            <rect x="-1.1" y="44" width="2.2" height="8" rx="1" />
            <rect x="3.8" y="44" width="2.2" height="8" rx="1" />
          </g>
        </g>

        {/* Delivery animation along pitch */}
        {!isMasked && latestEvent ? (
          <motion.circle
            key={`ball-${eventKey}`}
            cx="400"
            r="5.5"
            fill={style.kind === "wicket" ? "#C83C49" : "#FFFFFF"}
            stroke={style.kind === "six" ? "#D4A72C" : "#173D32"}
            strokeWidth="1.8"
            initial={{ cy: 148, opacity: 0.95, scale: 0.8 }}
            animate={{
              cy: style.kind === "wicket" ? 248 : 236,
              opacity: [0.95, 1, 0.9],
              scale: style.kind === "six" || style.kind === "four" ? [0.85, 1.35, 1] : 1,
            }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          />
        ) : null}

        {/* Fielder markers */}
        {[
          [245, 160],
          [265, 240],
          [325, 118],
          [485, 118],
          [555, 160],
          [535, 242],
          [175, 200],
          [625, 200],
          [400, 82],
        ].map(([x, y], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r="5"
            fill="#FFFFFF"
            fillOpacity="0.7"
            stroke="#173D32"
            strokeWidth="1.5"
          />
        ))}

        {/* Bowler Marker */}
        <g transform="translate(400, 132)">
          <circle r="9.5" fill="#C83C49" stroke="#FFFFFF" strokeWidth="2" />
          <text
            y="-15"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="11"
            fontWeight="700"
            fontFamily="Inter, system-ui, sans-serif"
          >
            {bowlerName}
          </text>
        </g>

        {/* Non-Striker Marker */}
        <g transform="translate(366, 155)">
          <circle r="8.5" fill="#D4A72C" stroke="#FFFFFF" strokeWidth="2" />
          <text
            x="-15"
            y="4"
            textAnchor="end"
            fill="#FFFFFF"
            fontSize="10.5"
            fontWeight="600"
            fontFamily="Inter, system-ui, sans-serif"
          >
            {nonStrikerName}
          </text>
        </g>

        {/* Striker Marker */}
        <g transform="translate(400, 255)">
          <circle r="10.5" fill="#FFFFFF" stroke="#087F5B" strokeWidth="2.5" />
          <text
            y="25"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="11.5"
            fontWeight="700"
            fontFamily="Inter, system-ui, sans-serif"
          >
            {strikerName} *
          </text>
        </g>

        {/* Event Banner */}
        <AnimatePresence mode="wait">
          <motion.g
            key={eventKey}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
          >
            <rect
              x="292"
              y="302"
              width="216"
              height="34"
              rx="10"
              fill="#FFFFFF"
              stroke={style.color}
              strokeWidth="2"
            />
            <text
              x="400"
              y="324"
              textAnchor="middle"
              fill={style.color}
              fontSize="13"
              fontWeight="800"
              letterSpacing="1"
              fontFamily="Inter, system-ui, sans-serif"
            >
              {isMasked ? "SCORE HIDDEN" : style.label}
            </text>
          </motion.g>
        </AnimatePresence>
      </svg>

      {/* Bottom White Broadcast Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E1E7E3] bg-white px-4 py-2.5 text-xs sm:px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center rounded-md bg-[#087F5B]/12 px-2 py-0.5 text-xs font-extrabold uppercase tracking-wide text-[#087F5B]">
            {battingCode} v {bowlingCode}
          </span>
          <span className="truncate font-semibold text-[#18231F]">
            {isMasked
              ? "Spoiler Shield active — reveal score to view live event playback."
              : latestEvent
                ? `${latestEvent.batter} vs ${latestEvent.bowler}`
                : `${strikerName} vs ${bowlerName}`}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-3 tabular-nums text-[#68756F]">
          {!isMasked && latestEvent && !isSnapshotOnly ? (
            <span className="font-bold text-[#173D32]">OV {latestEvent.overLabel}</span>
          ) : oversText ? (
            <span className="font-bold text-[#173D32]">{oversText}</span>
          ) : (
            <span className="font-semibold text-[#087F5B]">0.0 ov</span>
          )}
        </div>
      </div>
    </div>
  );
}
