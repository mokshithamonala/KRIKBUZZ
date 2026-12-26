import { cn } from "@/lib/utils";

export type CollectibleKind =
  "trophy" | "badge" | "bat" | "jersey" | "ball" | "frame" | "certificate";

const KIND_ACCENT: Record<CollectibleKind, { from: string; to: string; ring: string }> = {
  trophy: { from: "#f6c95d", to: "#c4841d", ring: "rgba(246, 201, 93, 0.35)" },
  badge: { from: "#38bdf8", to: "#0284c7", ring: "rgba(56, 189, 248, 0.35)" },
  bat: { from: "#f3c87d", to: "#9a6b2f", ring: "rgba(243, 200, 125, 0.32)" },
  jersey: { from: "#60a5fa", to: "#2563eb", ring: "rgba(96, 165, 250, 0.35)" },
  ball: { from: "#f87171", to: "#b91c1c", ring: "rgba(248, 113, 113, 0.35)" },
  frame: { from: "#a78bfa", to: "#6d28d9", ring: "rgba(167, 139, 250, 0.35)" },
  certificate: { from: "#34d399", to: "#059669", ring: "rgba(52, 211, 153, 0.35)" },
};

export function inferCollectibleKind(name: string, category?: string): CollectibleKind {
  const n = `${name} ${category ?? ""}`.toLowerCase();
  if (n.includes("trophy") || n.includes("cup") || n.includes("crown") || n.includes("champion")) {
    return "trophy";
  }
  if (n.includes("bat") || n.includes("willow") || n.includes("signature")) {
    return "bat";
  }
  if (n.includes("jersey") || n.includes("kit") || n.includes("merch")) {
    return "jersey";
  }
  if (n.includes("ball") || n.includes("yorker") || n.includes("seam")) {
    return "ball";
  }
  if (n.includes("frame") || n.includes("border") || n.includes("avatar")) {
    return "frame";
  }
  if (n.includes("pass") || n.includes("cert") || n.includes("ticket") || n.includes("special")) {
    return "certificate";
  }
  return "badge";
}

export function CollectibleArt({
  kind,
  className,
  locked = false,
}: {
  kind: CollectibleKind;
  className?: string;
  locked?: boolean;
}) {
  const palette = KIND_ACCENT[kind];
  const gid = `cg-${kind}`;

  return (
    <div
      className={cn(
        "relative flex items-center justify-center overflow-hidden rounded-xl border border-border/70 bg-gradient-to-br from-surface-elevated to-background",
        locked && "opacity-75 grayscale-[0.45]",
        className,
      )}
      style={{
        boxShadow: locked
          ? undefined
          : `inset 0 1px 0 rgba(255,255,255,0.06), 0 0 28px -12px ${palette.ring}`,
      }}
    >
      {/* Subtle radial glow backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          background: `radial-gradient(circle at 50% 42%, ${palette.from}, transparent 68%)`,
        }}
        aria-hidden="true"
      />

      <svg
        viewBox="0 0 120 100"
        className="relative z-10 h-20 w-24 sm:h-24 sm:w-28"
        fill="none"
        role="img"
        aria-label={`${kind} collectible illustration`}
      >
        <defs>
          <linearGradient id={gid} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.from} />
            <stop offset="100%" stopColor={palette.to} />
          </linearGradient>
        </defs>

        {kind === "trophy" ? (
          <g>
            <path d="M40 24h40v18c0 13-9 23-20 23s-20-10-20-23V24Z" fill={`url(#${gid})`} />
            <path
              d="M40 30H28c0 11 6 17 12 18"
              stroke={palette.from}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <path
              d="M80 30h12c0 11-6 17-12 18"
              stroke={palette.from}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <rect x="55" y="65" width="10" height="11" rx="2" fill={palette.to} />
            <rect x="40" y="75" width="40" height="8" rx="3" fill={`url(#${gid})`} />
            <path
              d="M60 32l2.6 5.4 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9L60 32Z"
              fill="#0f172a"
              fillOpacity="0.65"
            />
          </g>
        ) : kind === "badge" ? (
          <g>
            <path d="M60 12l28 14v28L60 88 32 54V26L60 12Z" fill={`url(#${gid})`} />
            <path
              d="M60 20l21 10.5v21L60 77.5 39 51.5v-21L60 20Z"
              fill="#0b1220"
              fillOpacity="0.55"
            />
            <path
              d="M60 31l3.6 7.4 8.2 1.2-5.9 5.8 1.4 8.1-7.3-3.9-7.3 3.9 1.4-8.1-5.9-5.8 8.2-1.2L60 31Z"
              fill={palette.from}
            />
          </g>
        ) : kind === "bat" ? (
          <g transform="rotate(-24 60 52)">
            <rect x="55" y="10" width="10" height="24" rx="4" fill="#334155" />
            <path
              d="M55 17h10M55 23h10M55 29h10"
              stroke="#e2e8f0"
              strokeWidth="1.5"
              strokeOpacity="0.5"
            />
            <path
              d="M47 36c0-3 3-5 6-5h14c3 0 6 2 6 5v44c0 5-5 9-13 9s-13-4-13-9V36Z"
              fill={`url(#${gid})`}
            />
            <path d="M60 36v51" stroke="#451a03" strokeWidth="2" strokeOpacity="0.35" />
            <rect x="50" y="50" width="20" height="10" rx="2" fill="#0f172a" fillOpacity="0.35" />
          </g>
        ) : kind === "jersey" ? (
          <g>
            <path
              d="M42 22l12-6h12l12 6 16 14-10 12-8-6v40H44V42l-8 6-10-12 16-14Z"
              fill={`url(#${gid})`}
            />
            <path d="M50 18c2 6 18 6 20 0" stroke="#0b1220" strokeWidth="3" strokeOpacity="0.6" />
            <text
              x="60"
              y="58"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="18"
              fontWeight="800"
              fontFamily="sans-serif"
            >
              07
            </text>
          </g>
        ) : kind === "ball" ? (
          <g>
            <circle cx="60" cy="50" r="28" fill={`url(#${gid})`} />
            <path
              d="M36 37c14 8 34 20 48 26"
              stroke="#fef2f2"
              strokeWidth="2.4"
              strokeDasharray="4 3"
              strokeLinecap="round"
            />
            <path
              d="M39 33c14 8 34 20 47 25"
              stroke="#fef2f2"
              strokeWidth="1.2"
              strokeOpacity="0.55"
              strokeDasharray="3 4"
            />
            <circle cx="49" cy="34" r="6" fill="#ffffff" fillOpacity="0.22" />
          </g>
        ) : kind === "frame" ? (
          <g>
            <rect
              x="26"
              y="18"
              width="68"
              height="64"
              rx="14"
              stroke={`url(#${gid})`}
              strokeWidth="6"
            />
            <rect x="35" y="27" width="50" height="46" rx="9" fill="#0f172a" fillOpacity="0.7" />
            <circle cx="60" cy="46" r="10" fill={palette.from} fillOpacity="0.85" />
            <path
              d="M44 67c3-9 29-9 32 0"
              stroke={palette.from}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          </g>
        ) : (
          <g>
            <rect
              x="20"
              y="24"
              width="80"
              height="52"
              rx="8"
              fill="#0f172a"
              stroke={`url(#${gid})`}
              strokeWidth="3"
            />
            <path
              d="M32 40h34M32 50h24"
              stroke={palette.from}
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle cx="80" cy="50" r="10" fill={`url(#${gid})`} />
            <path
              d="M76 50l3 3 5-6"
              stroke="#0b1220"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}
      </svg>
    </div>
  );
}
