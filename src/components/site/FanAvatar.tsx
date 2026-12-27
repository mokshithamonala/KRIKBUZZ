import { cn } from "@/lib/utils";

interface FanAvatarProps {
  isDemoAccount?: boolean;
  initials?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

/**
 * Original SVG avatar for Demo Fan (emerald cricket-crest & ball emblem)
 * and crisp typographic avatar for authenticated accounts.
 */
export function FanAvatar({
  isDemoAccount = true,
  initials = "DF",
  size = "sm",
  className,
}: FanAvatarProps) {
  const sizeClass =
    size === "lg" ? "size-16 text-2xl" : size === "md" ? "size-10 text-sm" : "size-9 text-xs";

  if (isDemoAccount) {
    return (
      <span
        className={cn(
          "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#087F5B]/35 bg-[#E8F3EE] shadow-xs",
          sizeClass,
          className,
        )}
      >
        <svg
          viewBox="0 0 40 40"
          className="size-full"
          role="img"
          aria-label="Demo Fan original cricket avatar"
        >
          <defs>
            <linearGradient id="krikbuzz-demo-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#087F5B" />
              <stop offset="100%" stopColor="#173D32" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" rx="20" fill="url(#krikbuzz-demo-bg)" />
          {/* Pitch oval arcs */}
          <circle
            cx="20"
            cy="20"
            r="15.5"
            fill="none"
            stroke="#F5D67B"
            strokeOpacity="0.45"
            strokeWidth="1"
          />
          {/* Stylized cricket silhouette & crest */}
          <circle cx="20" cy="14.5" r="5" fill="#FFFFFF" />
          <path d="M11 31.5c1.5-5 5-7.5 9-7.5s7.5 2.5 9 7.5" fill="#FFFFFF" fillOpacity="0.95" />
          {/* Small emerald & gold cricket ball emblem */}
          <circle cx="30" cy="11" r="4.2" fill="#D4A72C" stroke="#173D32" strokeWidth="1" />
          <path d="M27.6 9.6c1.5 1 3 2.5 4.2 3.8" stroke="#173D32" strokeWidth="0.9" fill="none" />
        </svg>
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full border border-[#087F5B]/35 bg-[#087F5B] font-bold tracking-tight text-white shadow-xs",
        sizeClass,
        className,
      )}
    >
      {initials || "KF"}
    </span>
  );
}
