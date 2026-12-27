import { useReducedMotion } from "framer-motion";
import { useState } from "react";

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

export function LiveBatSwingIndicator({
  size = 32,
  label = "Live",
  className,
}: {
  size?: number;
  label?: string;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  const [imgFailed, setImgFailed] = useState(false);

  if (reduceMotion || imgFailed) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full border border-[#087F5B]/30 bg-[#E8F3EE] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#087F5B]",
          className,
        )}
        role="status"
        aria-label={label}
      >
        <span className="size-1.5 rounded-full bg-[#087F5B]" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }

  return (
    <span
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
      role="status"
      aria-label={label}
      title={label}
    >
      <img
        src="/animations/cricket-bat-swing.gif"
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        decoding="async"
        onError={() => setImgFailed(true)}
        className="size-full object-contain"
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function Logo({ className, showLive = false }: { className?: string; showLive?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 whitespace-nowrap", className)}>
      <LogoMark />
      <span className="font-display text-xl font-extrabold leading-none tracking-tight text-[#173D32] sm:text-[1.35rem]">
        KRIKBUZZ
      </span>
      {showLive ? <LiveBatSwingIndicator size={32} label="Live match in progress" /> : null}
    </span>
  );
}
