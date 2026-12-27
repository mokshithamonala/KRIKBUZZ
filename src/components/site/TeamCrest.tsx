import { useState } from "react";
import { teams, type TeamCode } from "@/lib/demo-data";
import { cn } from "@/lib/utils";

const sizes = {
  sm: "size-9 text-[0.7rem]",
  md: "size-12 text-xs",
  lg: "size-16 text-base sm:size-[4.5rem] sm:text-lg",
};

const TEAM_PALETTE: Record<TeamCode, { top: string; bottom: string }> = {
  HBH: { top: "#0B8A63", bottom: "#173D32" }, // Emerald & Deep Forest
  CPC: { top: "#C83C49", bottom: "#7D1F2A" }, // Crimson
  DSF: { top: "#D4A72C", bottom: "#8A660F" }, // Gold
  NTW: { top: "#3F4F49", bottom: "#18231F" }, // Charcoal Slate
  CMR: { top: "#1E6B52", bottom: "#0E3C2E" }, // Sea Green
  RYT: { top: "#9A3412", bottom: "#5B1E0A" }, // Copper
};

// Original shield crest using the white & emerald-green brand palette (no blue primary).
export function TeamCrest({
  code,
  size = "md",
  className,
  label,
  logoUrl,
  teamName,
}: {
  code: TeamCode | (string & {});
  size?: keyof typeof sizes | number;
  className?: string;
  label?: string;
  logoUrl?: string | null | undefined;
  teamName?: string | undefined;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const team = teams[code as TeamCode];
  const pal = TEAM_PALETTE[code as TeamCode] ?? TEAM_PALETTE.HBH;
  const isNumeric = typeof size === "number";
  const displayLabel = label ?? code;
  const ariaLabel = `${teamName ?? team?.name ?? displayLabel} crest`;

  if (logoUrl && !imgFailed) {
    return (
      <span
        className={cn(
          "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E1E7E3] bg-white p-1.5 drop-shadow-sm",
          isNumeric ? undefined : sizes[size],
          className,
        )}
        style={isNumeric ? { width: size, height: size } : undefined}
      >
        <img
          src={logoUrl}
          alt={ariaLabel}
          className="size-full object-contain"
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      </span>
    );
  }

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center font-display font-bold tracking-wider text-white drop-shadow-sm",
        isNumeric ? undefined : sizes[size],
        className,
      )}
      style={
        isNumeric
          ? { width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.25)) }
          : undefined
      }
      role="img"
      aria-label={ariaLabel}
    >
      <svg viewBox="0 0 48 48" className="absolute inset-0 size-full" aria-hidden="true">
        <defs>
          <linearGradient id={`crest-${code}-${displayLabel}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={pal.top} />
            <stop offset="1" stopColor={pal.bottom} />
          </linearGradient>
        </defs>
        <path
          d="M24 3 42 9v14c0 11-7.5 18.5-18 22C13.5 41.5 6 34 6 23V9z"
          fill={`url(#crest-${code}-${displayLabel})`}
          stroke="rgba(255,255,255,0.55)"
          strokeWidth="1.25"
        />
      </svg>
      <span className="relative">{displayLabel}</span>
    </span>
  );
}
