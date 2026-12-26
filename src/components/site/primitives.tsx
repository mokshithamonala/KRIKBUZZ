import { animate, motion, useInView, useReducedMotion } from "framer-motion";
import { useEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export function DemoBadge({
  className,
  label = "Sample data",
}: {
  className?: string;
  label?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-widest text-gold",
        className,
      )}
    >
      {label}
    </span>
  );
}

export function LiveBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full border border-live/40 bg-live/15 px-2.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-widest text-foreground",
        className,
      )}
    >
      <span className="live-dot" />
      Live demo
    </span>
  );
}

export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  text,
  action,
}: {
  eyebrow: string;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <Reveal className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.25em] text-pitch">
          <span className="h-px w-8 bg-pitch" />
          {eyebrow}
        </p>
        <h2 className="font-display text-4xl font-bold uppercase leading-none tracking-wide sm:text-5xl">
          {title}
        </h2>
        {text ? <p className="mt-3 max-w-2xl text-muted-foreground">{text}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </Reveal>
  );
}

// Animates incrementally from the previous value (never resets live scores back to 0).
export function AnimatedNumber({
  value,
  decimals = 0,
  className,
}: {
  value: number;
  decimals?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const prevRef = useRef<number>(value);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = prevRef.current;
    prevRef.current = value;
    if (!inView || reduce || from === value) {
      el.textContent = value.toFixed(decimals);
      return;
    }
    const controls = animate(from, value, {
      duration: 0.45,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        el.textContent = v.toFixed(decimals);
      },
    });
    return () => controls.stop();
  }, [inView, value, decimals, reduce]);

  return (
    <span ref={ref} className={cn("tabular-nums", className)}>
      {value.toFixed(decimals)}
    </span>
  );
}

const ballStyles: Record<string, string> = {
  "4": "bg-primary text-primary-foreground",
  "6": "bg-forest text-white",
  W: "bg-live text-white",
};

export function BallChip({ value }: { value: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-8 items-center justify-center rounded-full text-sm font-bold tabular-nums",
        ballStyles[value] ?? "bg-secondary text-secondary-foreground",
      )}
    >
      {value === "0" ? "•" : value}
    </span>
  );
}

export function Loader({ label = "Loading the action" }: { label?: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4" role="status">
      <span className="ball-spin relative inline-flex size-14 items-center justify-center rounded-full bg-brand shadow-glow">
        <svg viewBox="0 0 36 36" className="size-full text-background" aria-hidden="true">
          <path
            d="M9 8c6 5 6 15 0 20M27 8c-6 5-6 15 0 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <p className="text-sm uppercase tracking-[0.3em] text-muted-foreground">{label}</p>
    </div>
  );
}
