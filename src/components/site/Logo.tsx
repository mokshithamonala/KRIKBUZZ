import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[#087F5B] shadow-sm",
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 36 36" className="size-full text-white">
        <path
          d="M11 8c5 5 5 15 0 20M25 8c-5 5-5 15 0 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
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
      <span className="font-display text-xl font-extrabold leading-none tracking-tight text-[#173D32] sm:text-[1.35rem]">
        KRIKBUZZ
      </span>
      {showLive ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#C83C49] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
          <span className="size-1.5 animate-pulse rounded-full bg-white" aria-hidden="true" />
          LIVE
        </span>
      ) : null}
    </span>
  );
}
