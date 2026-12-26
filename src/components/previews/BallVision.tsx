import { motion } from "framer-motion";

const stats = [
  { label: "Speed", value: "142.6", unit: "km/h" },
  { label: "Swing", value: "1.8", unit: "deg" },
  { label: "Bounce", value: "0.92", unit: "m" },
  { label: "Length", value: "Good", unit: "" },
];

export function BallVision() {
  return (
    <div className="flex h-full flex-col gap-4">
      <div className="relative overflow-hidden rounded-xl bg-background/60 p-2">
        <svg
          viewBox="0 0 320 180"
          className="w-full"
          role="img"
          aria-label="Ball path from the bowler to the stumps"
        >
          <defs>
            <linearGradient id="bv-pitch" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="var(--pitch)" stopOpacity="0.12" />
              <stop offset="1" stopColor="var(--pitch)" stopOpacity="0.32" />
            </linearGradient>
            <linearGradient id="bv-trail" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="var(--primary)" stopOpacity="0.2" />
              <stop offset="1" stopColor="var(--primary-glow)" />
            </linearGradient>
          </defs>
          <path d="M10 150 L310 132 L310 168 L10 172 Z" fill="url(#bv-pitch)" />
          <path d="M10 161 L310 150" stroke="var(--border)" strokeDasharray="4 6" />
          {/* stumps */}
          <g stroke="var(--gold)" strokeWidth="2.5" strokeLinecap="round">
            <path d="M292 108v40M298 108v40M304 108v40" />
          </g>
          {/* landing zone */}
          <ellipse cx="205" cy="152" rx="26" ry="5" fill="var(--primary)" opacity="0.25" />
          <motion.path
            d="M22 52 Q130 60 205 150 Q250 128 296 122"
            fill="none"
            stroke="url(#bv-trail)"
            strokeWidth="3"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            whileInView={{ pathLength: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 1.6, ease: "easeInOut" }}
          />
          <motion.circle
            r="6"
            fill="var(--live)"
            initial={{ cx: 22, cy: 52, opacity: 0 }}
            whileInView={{ cx: 296, cy: 122, opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 1.6, ease: "easeInOut" }}
          />
          <text x="205" y="174" textAnchor="middle" fontSize="9" fill="var(--muted-foreground)">
            Pitched 6.4 m from stumps
          </text>
        </svg>
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg bg-secondary/70 px-3 py-2">
            <dt className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">
              {s.label}
            </dt>
            <dd className="font-display text-2xl font-bold">
              {s.value}
              {s.unit ? (
                <span className="ml-1 text-xs font-medium text-muted-foreground">{s.unit}</span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
