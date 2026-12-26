import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-brand shadow-glow",
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 36 36" className="size-full text-background">
        <path
          d="M9 8c6 5 6 15 0 20M27 8c-6 5-6 15 0 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

export function Logo({
  className,
  showLive = false,
}: {
  className?: string;
  showLive?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2 whitespace-nowrap", className)}>
      <LogoMark />
      <span className="font-display text-xl font-bold leading-none tracking-wide text-foreground sm:text-[1.35rem]">
        KRIKBUZZ
      </span>
      {showLive ? (
        <span className="inline-flex items-center gap-1 rounded bg-live/90 px-1.5 py-0.5 text-[0.6rem] font-bold uppercase tracking-widest text-white">
          <span className="size-1.5 animate-pulse rounded-full bg-white" aria-hidden="true" />
          LIVE
        </span>
      ) : null}
    </span>
  );
}
