import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { TeamCode } from "@/lib/demo-data";

const SKIN_TONES = ["#f1c27d", "#e0ac69", "#c68642", "#8d5524", "#d9a066"];
const HAIR_TONES = ["#18231f", "#2c1d11", "#3b2f2f", "#4a3728", "#1f2937"];

function hashString(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h;
}

/**
 * Illustrated SVG portrait for demo/missing-photo players, or verified
 * provider photograph when `photoUrl` is supplied and loads cleanly.
 */
export function PlayerPortrait({
  name,
  team = "HBH",
  size = "md",
  className,
  photoUrl,
}: {
  name: string;
  team?: TeamCode | string;
  size?: "sm" | "md" | "lg" | number;
  className?: string;
  photoUrl?: string | null;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl]);

  const hash = hashString(name);
  const skin = SKIN_TONES[hash % SKIN_TONES.length]!;
  const hair = HAIR_TONES[(hash >> 3) % HAIR_TONES.length]!;
  const jersey = team === "CPC" ? "#C83C49" : team === "HBH" ? "#087F5B" : "#173D32";
  const jerseyAccent = team === "CPC" ? "#FDECEE" : "#E8F3EE";
  const bg = team === "CPC" ? "#FDF2F3" : "#EDF6F2";
  const isNumeric = typeof size === "number";
  const sizeClass = isNumeric
    ? undefined
    : size === "sm"
      ? "size-9"
      : size === "lg"
        ? "size-16"
        : "size-12";

  if (photoUrl && !imgFailed) {
    return (
      <span
        className={cn(
          "relative inline-flex shrink-0 overflow-hidden rounded-xl border border-border bg-white",
          sizeClass,
          className,
        )}
        style={isNumeric ? { width: size, height: size } : undefined}
      >
        <img
          src={photoUrl}
          alt={name}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="size-full object-cover object-top"
        />
      </span>
    );
  }

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 overflow-hidden rounded-xl border border-border",
        sizeClass,
        className,
      )}
      style={
        isNumeric ? { backgroundColor: bg, width: size, height: size } : { backgroundColor: bg }
      }
      role="img"
      aria-label={`Illustrated portrait of ${name}`}
    >
      <svg viewBox="0 0 64 64" className="size-full">
        {/* Subtle diagonal stadium band */}
        <path d="M0 44 L64 28 L64 64 L0 64 Z" fill={jersey} opacity="0.12" />
        {/* Shoulders / Jersey */}
        <path d="M12 64 C12 48, 22 44, 32 44 C42 44, 52 48, 52 64 Z" fill={jersey} />
        {/* Collar V-Stripe */}
        <path
          d="M25 45 L32 54 L39 45"
          fill="none"
          stroke={jerseyAccent}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Neck */}
        <rect x="27" y="36" width="10" height="10" rx="4" fill={skin} />
        {/* Head */}
        <circle cx="32" cy="26" r="12.5" fill={skin} />
        {/* Hair */}
        <path
          d="M19.5 25 C19.5 15, 25 11.5, 32 11.5 C39 11.5, 44.5 15, 44.5 25 C41.5 19.5, 37 18, 32 18 C27 18, 22.5 19.5, 19.5 25 Z"
          fill={hair}
        />
        {/* Eyes & Smile */}
        <circle cx="27.5" cy="26.5" r="1.4" fill="#18231F" />
        <circle cx="36.5" cy="26.5" r="1.4" fill="#18231F" />
        <path
          d="M27.5 32 Q32 35 36.5 32"
          fill="none"
          stroke="#18231F"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.7"
        />
      </svg>
    </span>
  );
}
