import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-brand shadow-glow",
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 36 36" className="size-full text-background">
        <path
          d="M9 8c6 5 6 15 0 20M27 8c-6 5-6 15 0 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="font-display text-2xl font-bold tracking-wide leading-none">
        KRIKBUZZ
        <span className="ml-1.5 rounded-sm bg-live px-1.5 py-0.5 align-middle text-xs font-semibold tracking-widest text-foreground">
          LIVE
        </span>
      </span>
    </span>
  );
}
