import { teams, type TeamCode } from "@/lib/demo-data";
import { cn } from "@/lib/utils";

const sizes = { sm: "size-9 text-xs", md: "size-12 text-sm", lg: "size-16 text-lg sm:size-20 sm:text-xl" };

// Fictional team crest: a shield in the team's colour with its three-letter code.
export function TeamCrest({
  code,
  size = "md",
  className,
}: {
  code: TeamCode;
  size?: keyof typeof sizes;
  className?: string;
}) {
  const team = teams[code];
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center font-display font-bold tracking-wider text-foreground",
        sizes[size],
        className,
      )}
      role="img"
      aria-label={`${team.name} crest`}
    >
      <svg viewBox="0 0 48 48" className="absolute inset-0 size-full" aria-hidden="true">
        <defs>
          <linearGradient id={`crest-${code}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={`oklch(0.72 0.18 ${team.hue})`} />
            <stop offset="1" stopColor={`oklch(0.38 0.14 ${team.hue})`} />
          </linearGradient>
        </defs>
        <path
          d="M24 3 42 9v14c0 11-7.5 18.5-18 22C13.500 41.500 6 34 6 23V9z"
          fill={`url(#crest-${code})`}
          stroke="oklch(1 0 0 / 0.35)"
          strokeWidth="1"
        />
      </svg>
      <span className="relative">{code}</span>
    </span>
  );
}
