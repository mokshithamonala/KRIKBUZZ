import { motion } from "framer-motion";
import { Check, Trophy } from "lucide-react";
import { useState } from "react";

import { TeamCrest } from "@/components/site/TeamCrest";
import { featured, leaderboard, teams, type TeamCode } from "@/lib/demo-data";
import { cn } from "@/lib/utils";

export function Predictions() {
  const [pick, setPick] = useState<TeamCode | null>(null);
  const options: { code: TeamCode; chance: number }[] = [
    { code: "HBH", chance: featured.winChance },
    { code: "CPC", chance: 100 - featured.winChance },
  ];

  return (
    <div className="grid h-full gap-5 sm:grid-cols-2">
      <div className="flex flex-col gap-3">
        <p className="text-sm font-semibold">Who wins from here?</p>
        {options.map((o) => (
          <button
            key={o.code}
            type="button"
            onClick={() => setPick(o.code)}
            aria-pressed={pick === o.code}
            className={cn(
              "relative overflow-hidden rounded-xl border p-3 text-left transition-colors",
              pick === o.code ? "border-pitch" : "hover:border-primary/60",
            )}
          >
            <motion.span
              className="absolute inset-y-0 left-0 bg-primary/15"
              initial={{ width: 0 }}
              whileInView={{ width: `${o.chance}%` }}
              viewport={{ once: true }}
              transition={{ duration: 1, ease: "easeOut" }}
            />
            <span className="relative flex items-center gap-3">
              <TeamCrest code={o.code} size="sm" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {teams[o.code].name}
              </span>
              {pick === o.code ? <Check className="size-4 text-pitch" /> : null}
              <span className="font-display text-xl font-bold tabular-nums">{o.chance}%</span>
            </span>
          </button>
        ))}
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {pick
            ? `Pick locked: ${teams[pick].name}. +50 demo points if they win.`
            : "Tap a team to lock a practice pick."}
        </p>
      </div>

      <ol className="space-y-1.5">
        {leaderboard.map((row, i) => (
          <li
            key={row.name}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm",
              i === 0 ? "bg-gold/10" : "bg-secondary/60",
              row.name.startsWith("You") && "ring-1 ring-primary",
            )}
          >
            <span className="w-5 font-display text-lg font-bold text-muted-foreground">
              {i + 1}
            </span>
            {i === 0 ? <Trophy className="size-4 shrink-0 text-gold" /> : null}
            <span className="min-w-0 flex-1 truncate">{row.name}</span>
            <span className="font-semibold tabular-nums">{row.points.toLocaleString("en-US")}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
