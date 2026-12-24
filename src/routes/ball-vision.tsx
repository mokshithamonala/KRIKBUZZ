import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import { BallVision } from "@/components/previews/BallVision";
import { DemoBadge, SectionHeading } from "@/components/site/primitives";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/ball-vision")({
  head: () => ({
    meta: [
      { title: "Ball Vision | KRIKBUZZ LIVE" },
      { name: "description", content: "Delivery speed, line, length, swing, bounce, and pitch map analysis (demo fixtures)." },
    ],
  }),
  component: BallVisionPage,
});

function BallVisionPage() {
  const { matchState } = useKrikbuzz();
  const [bowlerFilter, setBowlerFilter] = useState("ALL");
  const [batterFilter, setBatterFilter] = useState("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const bowlers = useMemo(() => ["ALL", ...Array.from(new Set(matchState.events.map((e) => e.bowler)))], [matchState.events]);
  const batters = useMemo(() => ["ALL", ...Array.from(new Set(matchState.events.map((e) => e.batter)))], [matchState.events]);

  const filtered = useMemo(
    () =>
      matchState.events.filter(
        (e) =>
          (bowlerFilter === "ALL" || e.bowler === bowlerFilter) &&
          (batterFilter === "ALL" || e.batter === batterFilter),
      ),
    [matchState.events, bowlerFilter, batterFilter],
  );

  const active = filtered.find((e) => e.eventId === selectedId) ?? filtered[0];

  function pitchCoords(line?: string, length?: string) {
    const xMap: Record<string, number> = { "wide-off": 24, off: 38, middle: 50, leg: 62, "wide-leg": 76 };
    const yMap: Record<string, number> = { yorker: 82, full: 68, good: 48, short: 28, bouncer: 15 };
    return { x: xMap[line ?? "off"] ?? 45, y: yMap[length ?? "good"] ?? 48 };
  }

  return (
    <div className="shell py-10 sm:py-14 space-y-6">
      <SectionHeading
        eyebrow="Delivery Intelligence"
        title="Ball Vision & Pitch Map"
        text="Inspect line, length, speed, swing, seam, bounce, and variations. Actual ball-tracking metrics require an external tracking provider."
        action={<DemoBadge label="Illustrative demo tracking" />}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass rounded-3xl p-5">
          <h2 className="mb-3 font-display text-2xl font-bold uppercase">Trajectory Preview</h2>
          <BallVision />
        </div>

        <div className="glass rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-bold uppercase">Interactive Pitch Map</h2>
            <div className="flex gap-2">
              <select
                value={bowlerFilter}
                onChange={(e) => setBowlerFilter(e.target.value)}
                className="rounded-lg border bg-background/70 px-2.5 py-1.5 text-xs"
                aria-label="Filter by bowler"
              >
                {bowlers.map((b) => <option key={b} value={b}>{b === "ALL" ? "All Bowlers" : b}</option>)}
              </select>
              <select
                value={batterFilter}
                onChange={(e) => setBatterFilter(e.target.value)}
                className="rounded-lg border bg-background/70 px-2.5 py-1.5 text-xs"
                aria-label="Filter by batter"
              >
                {batters.map((b) => <option key={b} value={b}>{b === "ALL" ? "All Batters" : b}</option>)}
              </select>
            </div>
          </div>

          <div className="relative mx-auto max-w-sm rounded-2xl border bg-background/60 p-4">
            <svg viewBox="0 0 100 100" className="w-full" role="img" aria-label="Pitch landing zone map">
              <rect x="18" y="6" width="64" height="88" rx="4" fill="var(--pitch)" fillOpacity="0.14" stroke="var(--border)" />
              <line x1="18" y1="22" x2="82" y2="22" stroke="var(--border)" strokeDasharray="2 2" />
              <line x1="18" y1="40" x2="82" y2="40" stroke="var(--border)" strokeDasharray="2 2" />
              <line x1="18" y1="60" x2="82" y2="60" stroke="var(--border)" strokeDasharray="2 2" />
              <line x1="18" y1="80" x2="82" y2="80" stroke="var(--gold)" strokeWidth="0.8" />
              <text x="20" y="18" fontSize="3.2" fill="var(--muted-foreground)">SHORT</text>
              <text x="20" y="52" fontSize="3.2" fill="var(--muted-foreground)">GOOD</text>
              <text x="20" y="72" fontSize="3.2" fill="var(--muted-foreground)">FULL</text>
              <text x="20" y="88" fontSize="3.2" fill="var(--gold)">YORKER</text>
              {filtered.map((e, i) => {
                const pos = pitchCoords(e.line, e.length);
                const jitterX = ((i * 7) % 9) - 4;
                const jitterY = ((i * 5) % 7) - 3;
                const fill = e.isWicket ? "var(--live)" : e.runsOffBat === 6 ? "var(--pitch)" : e.runsOffBat === 4 ? "var(--primary)" : "var(--gold)";
                return (
                  <circle
                    key={e.eventId}
                    cx={pos.x + jitterX}
                    cy={pos.y + jitterY}
                    r={active?.eventId === e.eventId ? 4.2 : 2.8}
                    fill={fill}
                    stroke={active?.eventId === e.eventId ? "#fff" : "none"}
                    strokeWidth="0.9"
                    className="cursor-pointer transition-all"
                    onClick={() => setSelectedId(e.eventId)}
                  />
                );
              })}
            </svg>
          </div>

          {active ? (
            <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <div className="rounded-lg bg-secondary/60 p-2.5"><dt className="text-muted-foreground">Speed</dt><dd className="font-bold">{active.speedKmh ?? 138} km/h</dd></div>
              <div className="rounded-lg bg-secondary/60 p-2.5"><dt className="text-muted-foreground">Line / Length</dt><dd className="font-bold capitalize">{active.line} / {active.length}</dd></div>
              <div className="rounded-lg bg-secondary/60 p-2.5"><dt className="text-muted-foreground">Swing / Seam</dt><dd className="font-bold">{active.swingDeg ?? 0.5}° / {active.seamDeg ?? 1.2}°</dd></div>
              <div className="rounded-lg bg-secondary/60 p-2.5"><dt className="text-muted-foreground">Bounce</dt><dd className="font-bold">{active.bounceM ?? 0.8} m</dd></div>
              <div className="col-span-2 rounded-lg bg-secondary/60 p-2.5"><dt className="text-muted-foreground">Variation</dt><dd className="font-bold">{active.variation ?? "Stock ball"}</dd></div>
              <div className="col-span-2 rounded-lg bg-secondary/60 p-2.5"><dt className="text-muted-foreground">Outcome ({active.overLabel})</dt><dd className={cn("font-bold", active.isWicket ? "text-live" : "text-pitch")}>{active.shotType} ({active.outcome})</dd></div>
            </dl>
          ) : null}
        </div>
      </div>
    </div>
  );
}
