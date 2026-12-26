import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";

import ground from "@/assets/stadium-ground.png.asset.json";
import aerial from "@/assets/stadium-aerial.png.asset.json";
import stumps from "@/assets/cricket-stumps.jpg.asset.json";
import batter from "@/assets/cricket-batter.jpg.asset.json";
import { cn } from "@/lib/utils";

const cams = [
  { name: "Main broadcast", src: ground.url },
  { name: "Sky cam", src: aerial.url },
  { name: "Stump cam", src: stumps.url },
  { name: "Player cam", src: batter.url },
];

export function MultiCam() {
  const [active, setActive] = useState(0);
  const cam = cams[active] ?? cams[0];

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="relative aspect-video overflow-hidden rounded-xl bg-background">
        <AnimatePresence mode="popLayout">
          <motion.img
            key={cam?.name}
            src={cam?.src}
            alt={`${cam?.name ?? "Camera"} view of the stadium`}
            loading="lazy"
            className="absolute inset-0 size-full object-cover"
            initial={{ opacity: 0, scale: 1.06 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
          />
        </AnimatePresence>
        <div className="absolute inset-0 bg-linear-to-t from-background/80 via-transparent to-background/30" />
        <span className="absolute left-3 top-3 rounded-md bg-background/70 px-2 py-1 text-[0.65rem] font-semibold uppercase tracking-widest">
          Cam {active + 1} · {cam?.name}
        </span>
        <span className="absolute right-3 top-3 rounded-md bg-gold/20 px-2 py-1 text-[0.65rem] font-semibold uppercase tracking-widest text-gold">
          Still preview
        </span>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {cams.map((c, i) => (
          <button
            key={c.name}
            type="button"
            onClick={() => setActive(i)}
            aria-pressed={i === active}
            aria-label={`Switch to ${c.name}`}
            className={cn(
              "relative aspect-video overflow-hidden rounded-lg border-2 transition-all",
              i === active
                ? "border-primary shadow-glow"
                : "border-transparent opacity-60 hover:opacity-100",
            )}
          >
            <img src={c.src} alt="" loading="lazy" className="size-full object-cover" />
          </button>
        ))}
      </div>
    </div>
  );
}
