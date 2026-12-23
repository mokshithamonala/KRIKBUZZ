import { motion } from "framer-motion";

import batter from "@/assets/cricket-batter.jpg.asset.json";

const playerStats = [
  { label: "Strike rate", value: 168, max: 200, text: "168.4" },
  { label: "Average", value: 47, max: 60, text: "47.2" },
  { label: "Boundary %", value: 64, max: 100, text: "64%" },
  { label: "vs pace", value: 82, max: 100, text: "82 / 100" },
];

const table = [
  { team: "Harbour Hurricanes", p: 9, w: 7, nrr: "+1.12" },
  { team: "Capital Chargers", p: 9, w: 6, nrr: "+0.64" },
  { team: "Royal Titans", p: 9, w: 5, nrr: "+0.21" },
  { team: "Coastal Mariners", p: 9, w: 4, nrr: "-0.18" },
];

export function StatsPreview() {
  return (
    <div className="grid h-full gap-5 sm:grid-cols-2">
      <div>
        <div className="mb-4 flex items-center gap-3">
          <img
            src={batter.url}
            alt="A batter playing a cover drive under floodlights"
            loading="lazy"
            className="size-14 rounded-full border-2 border-primary object-cover"
          />
          <div className="min-w-0">
            <p className="truncate font-display text-2xl font-bold leading-none">Arjun Mehra</p>
            <p className="text-xs text-muted-foreground">Batter · Harbour Hurricanes</p>
          </div>
        </div>
        <dl className="space-y-3">
          {playerStats.map((s) => (
            <div key={s.label}>
              <div className="mb-1 flex justify-between text-xs">
                <dt className="text-muted-foreground">{s.label}</dt>
                <dd className="font-semibold tabular-nums">{s.text}</dd>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                <motion.div
                  className="h-full rounded-full bg-brand"
                  initial={{ width: 0 }}
                  whileInView={{ width: `${(s.value / s.max) * 100}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 1, ease: "easeOut" }}
                />
              </div>
            </div>
          ))}
        </dl>
      </div>

      <table className="w-full self-start text-sm">
        <thead>
          <tr className="text-left text-[0.65rem] uppercase tracking-widest text-muted-foreground">
            <th className="pb-2 font-medium">Team</th>
            <th className="pb-2 text-right font-medium">P</th>
            <th className="pb-2 text-right font-medium">W</th>
            <th className="pb-2 text-right font-medium">NRR</th>
          </tr>
        </thead>
        <tbody>
          {table.map((r, i) => (
            <tr key={r.team} className="border-t">
              <td className="py-2.5">
                <span className="mr-2 font-display font-bold text-muted-foreground">{i + 1}</span>
                {r.team}
              </td>
              <td className="py-2.5 text-right tabular-nums">{r.p}</td>
              <td className="py-2.5 text-right tabular-nums">{r.w}</td>
              <td className="py-2.5 text-right font-semibold tabular-nums text-pitch">{r.nrr}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
