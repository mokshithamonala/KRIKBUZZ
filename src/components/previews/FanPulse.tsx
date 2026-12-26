import { motion } from "framer-motion";
import { Flame, Hand, Heart, Zap } from "lucide-react";
import { useState } from "react";

const bars = [
  0.5, 0.8, 0.65, 1, 0.75, 0.9, 0.55, 0.85, 0.7, 0.95, 0.6, 0.8, 0.5, 0.9, 0.7, 1, 0.6, 0.75,
];
const reactions = [
  { key: "fire", label: "Fire", icon: Flame, start: 1284 },
  { key: "clap", label: "Clap", icon: Hand, start: 942 },
  { key: "love", label: "Love", icon: Heart, start: 761 },
  { key: "wow", label: "Electric", icon: Zap, start: 530 },
];

export function FanPulse() {
  const [counts, setCounts] = useState<Record<string, number>>(() =>
    Object.fromEntries(reactions.map((r) => [r.key, r.start])),
  );

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex h-28 items-end gap-1 rounded-xl bg-background/60 p-3" aria-hidden="true">
        {bars.map((b, i) => (
          <span
            key={i}
            className="eq-bar flex-1 rounded-t-sm bg-linear-to-t from-primary to-pitch"
            style={{ height: `${b * 100}%`, animationDelay: `${(i % 6) * 0.14}s` }}
          />
        ))}
      </div>
      <div>
        <div className="mb-1.5 flex justify-between text-xs font-semibold">
          <span>Hurricanes fans 58%</span>
          <span className="text-muted-foreground">Chargers fans 42%</span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-secondary">
          <motion.div
            className="h-full rounded-full bg-brand"
            initial={{ width: 0 }}
            whileInView={{ width: "58%" }}
            viewport={{ once: true }}
            transition={{ duration: 1.1, ease: "easeOut" }}
          />
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {reactions.map((r) => (
          <motion.button
            key={r.key}
            type="button"
            whileTap={{ scale: 0.88 }}
            onClick={() => setCounts((c) => ({ ...c, [r.key]: (c[r.key] ?? 0) + 1 }))}
            aria-label={`Send ${r.label} reaction`}
            className="flex flex-col items-center gap-1 rounded-xl bg-secondary/70 py-2.5 transition-colors hover:bg-accent"
          >
            <r.icon className="size-5 text-gold" />
            <span className="text-xs font-semibold tabular-nums">
              {(counts[r.key] ?? 0).toLocaleString("en-US")}
            </span>
          </motion.button>
        ))}
      </div>
    </div>
  );
}
