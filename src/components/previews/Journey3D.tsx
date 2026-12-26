import { motion } from "framer-motion";

import { oversCPC, oversHBH } from "@/lib/demo-data";

function wormPath(overs: number[], w: number, h: number, max: number) {
  let total = 0;
  const pts = overs.map((r, i) => {
    total += r;
    const x = ((i + 1) / 20) * w;
    const y = h - (total / max) * h;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return `M0,${h} L${pts.join(" L")}`;
}

export function Journey3D() {
  const w = 400;
  const h = 220;
  const max = 210;

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="relative h-56 overflow-hidden rounded-xl bg-background/60 [perspective:900px] sm:h-64">
        <motion.div
          className="grid-lines absolute inset-x-6 -bottom-6 top-2 origin-bottom rounded-lg border"
          initial={{ rotateX: 0, opacity: 0 }}
          whileInView={{ rotateX: 48, rotateZ: -6, opacity: 1 }}
          whileHover={{ rotateX: 30, rotateZ: -2 }}
          viewport={{ once: true }}
          transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
        >
          <svg
            viewBox={`0 0 ${w} ${h}`}
            className="size-full"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <motion.path
              d={wormPath(oversCPC, w, h, max)}
              fill="none"
              stroke="var(--gold)"
              strokeWidth="3"
              vectorEffect="non-scaling-stroke"
              initial={{ pathLength: 0 }}
              whileInView={{ pathLength: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 1.8, delay: 0.3 }}
            />
            <motion.path
              d={wormPath(oversHBH, w, h, max)}
              fill="none"
              stroke="var(--primary-glow)"
              strokeWidth="4"
              vectorEffect="non-scaling-stroke"
              initial={{ pathLength: 0 }}
              whileInView={{ pathLength: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 1.8, delay: 0.6 }}
            />
          </svg>
        </motion.div>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-linear-to-b from-card to-transparent" />
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-2">
          <span className="h-1 w-6 rounded-full bg-primary-glow" /> Hurricanes chase
        </span>
        <span className="flex items-center gap-2">
          <span className="h-1 w-6 rounded-full bg-gold" /> Chargers innings
        </span>
        <span className="ml-auto">Hover to tilt the field</span>
      </div>
    </div>
  );
}
