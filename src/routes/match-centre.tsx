import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { MapPin } from "lucide-react";

import ground from "@/assets/stadium-ground.png.asset.json";
import {
  AnimatedNumber,
  BallChip,
  DemoBadge,
  LiveBadge,
  Reveal,
} from "@/components/site/primitives";
import { TeamCrest } from "@/components/site/TeamCrest";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  battingCard,
  bowlingCard,
  commentary,
  featured,
  journey,
  matchStats,
  oversCPC,
  oversHBH,
  teams,
  type BallKind,
} from "@/lib/demo-data";
import { cn } from "@/lib/utils";

const tabs = [
  { id: "scorecard", label: "Scorecard" },
  { id: "commentary", label: "Commentary" },
  { id: "analytics", label: "Analytics" },
  { id: "journey", label: "Match Journey" },
] as const;

export const Route = createFileRoute("/match-centre")({
  validateSearch: (search: Record<string, unknown>): { tab?: string } => {
    const tab = search["tab"];
    return typeof tab === "string" ? { tab } : {};
  },
  head: () => ({
    meta: [
      { title: "Match Centre | KRIKBUZZ LIVE" },
      {
        name: "description",
        content:
          "The KRIKBUZZ LIVE match centre: scoreboard, scorecard, ball-by-ball commentary, analytics and match journey, shown with a sample match.",
      },
      { property: "og:title", content: "Match Centre | KRIKBUZZ LIVE" },
      {
        property: "og:description",
        content: "Scoreboard, commentary, analytics and match journey in one view. Sample match data.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MatchCentre,
});

function Scoreboard() {
  const bat = teams[featured.batting];
  const bowl = teams[featured.bowling];
  return (
    <section className="relative isolate overflow-hidden">
      <img
        src={ground.url}
        alt="A cricket ground under floodlights"
        fetchPriority="high"
        className="absolute inset-0 -z-20 size-full object-cover"
      />
      <div className="absolute inset-0 -z-10 bg-linear-to-b from-background/80 via-background/70 to-background" />
      <div className="floodlight -z-10 right-[20%] top-0 size-80 bg-primary/30" />

      <div className="shell py-10 sm:py-14">
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <LiveBadge />
          <DemoBadge label="Sample match, not real" />
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <MapPin className="size-3.5" />
            {featured.venue}
          </span>
        </div>
        <h1 className="mb-6 font-display text-3xl font-bold uppercase tracking-wide sm:text-4xl">
          {featured.series}
        </h1>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="glass rounded-3xl p-5 sm:p-8"
        >
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-center">
            <div>
              <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
                <TeamCrest code={bat.code} size="lg" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                    {bat.name}
                  </p>
                  <p className="font-display text-7xl font-bold leading-none sm:text-8xl">
                    <AnimatedNumber value={featured.runs} />
                    <span className="text-muted-foreground">/{featured.wickets}</span>
                    <span className="ml-3 text-2xl font-semibold text-muted-foreground sm:text-3xl">
                      ({featured.overs})
                    </span>
                  </p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 opacity-80">
                <TeamCrest code={bowl.code} size="md" />
                <p className="truncate">
                  <span className="mr-3 text-sm text-muted-foreground">{bowl.name}</span>
                  <span className="font-display text-3xl font-bold">
                    {featured.firstInnings.runs}/{featured.firstInnings.wickets}
                  </span>
                  <span className="ml-2 text-sm text-muted-foreground">({featured.firstInnings.overs})</span>
                </p>
              </div>
              <p className="mt-5 inline-block rounded-xl bg-pitch/10 px-4 py-2.5 text-sm font-semibold text-pitch">
                {bat.name} need {featured.need.runs} runs from {featured.need.balls} balls
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-3">
              {[
                { label: "Run rate", value: featured.runRate, decimals: 2 },
                { label: "Required rate", value: featured.requiredRate, decimals: 2 },
                { label: "Target", value: featured.target, decimals: 0 },
                { label: "Win chance", value: featured.winChance, decimals: 0, suffix: "%" },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl bg-background/50 p-4">
                  <dt className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">{s.label}</dt>
                  <dd className="font-display text-4xl font-bold">
                    <AnimatedNumber value={s.value} decimals={s.decimals} />
                    {s.suffix}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="mt-6 grid gap-4 border-t pt-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <p className="mb-2 text-[0.65rem] uppercase tracking-widest text-muted-foreground">At the crease</p>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[22rem] text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th className="pb-1.5 font-medium">Batter</th>
                      <th className="pb-1.5 text-right font-medium">R</th>
                      <th className="pb-1.5 text-right font-medium">B</th>
                      <th className="pb-1.5 text-right font-medium">4s</th>
                      <th className="pb-1.5 text-right font-medium">6s</th>
                      <th className="pb-1.5 text-right font-medium">SR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {featured.batters.map((b) => (
                      <tr key={b.name} className="border-t">
                        <td className="py-2 font-semibold">
                          {b.name}
                          {b.onStrike ? <span className="ml-1.5 text-pitch">*</span> : null}
                        </td>
                        <td className="py-2 text-right font-display text-xl font-bold tabular-nums">{b.runs}</td>
                        <td className="py-2 text-right tabular-nums">{b.balls}</td>
                        <td className="py-2 text-right tabular-nums">{b.fours}</td>
                        <td className="py-2 text-right tabular-nums">{b.sixes}</td>
                        <td className="py-2 text-right tabular-nums">{b.sr.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div>
              <p className="mb-2 text-[0.65rem] uppercase tracking-widest text-muted-foreground">Bowling now</p>
              <p className="font-semibold">{featured.bowler.name}</p>
              <p className="text-sm text-muted-foreground">
                {featured.bowler.overs}-{featured.bowler.maidens}-{featured.bowler.runs}-{featured.bowler.wickets}
                <span className="ml-2">Econ {featured.bowler.econ.toFixed(2)}</span>
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs text-muted-foreground">This over</span>
                {featured.thisOver.map((b, i) => (
                  <BallChip key={i} value={b} />
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 opacity-70">
                <span className="mr-1 text-xs text-muted-foreground">Last over</span>
                {featured.lastOver.map((b, i) => (
                  <BallChip key={i} value={b} />
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

function ScorecardTab() {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="glass overflow-x-auto rounded-2xl p-5">
        <h3 className="mb-3 font-display text-2xl font-bold uppercase">
          {teams[featured.batting].name} batting
        </h3>
        <table className="w-full min-w-[28rem] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="pb-2 font-medium">Batter</th>
              <th className="pb-2 text-right font-medium">R</th>
              <th className="pb-2 text-right font-medium">B</th>
              <th className="pb-2 text-right font-medium">4s</th>
              <th className="pb-2 text-right font-medium">6s</th>
              <th className="pb-2 text-right font-medium">SR</th>
            </tr>
          </thead>
          <tbody>
            {battingCard.map((b) => (
              <tr key={b.name} className="border-t">
                <td className="py-2.5">
                  <span className="font-semibold">{b.name}</span>
                  <span className={cn("block text-xs", b.how === "not out" ? "text-pitch" : "text-muted-foreground")}>
                    {b.how}
                  </span>
                </td>
                <td className="py-2.5 text-right font-display text-xl font-bold tabular-nums">{b.runs}</td>
                <td className="py-2.5 text-right tabular-nums">{b.balls}</td>
                <td className="py-2.5 text-right tabular-nums">{b.fours}</td>
                <td className="py-2.5 text-right tabular-nums">{b.sixes}</td>
                <td className="py-2.5 text-right tabular-nums">{((b.runs / b.balls) * 100).toFixed(1)}</td>
              </tr>
            ))}
            <tr className="border-t text-muted-foreground">
              <td className="py-2.5">Extras</td>
              <td className="py-2.5 text-right tabular-nums">9</td>
              <td colSpan={4} className="py-2.5 text-right text-xs">
                b 2, lb 4, w 3
              </td>
            </tr>
            <tr className="border-t font-semibold">
              <td className="py-2.5">Total</td>
              <td className="py-2.5 text-right font-display text-xl tabular-nums">{featured.runs}</td>
              <td colSpan={4} className="py-2.5 text-right text-xs text-muted-foreground">
                {featured.wickets} wickets, {featured.overs} overs
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="glass overflow-x-auto rounded-2xl p-5">
        <h3 className="mb-3 font-display text-2xl font-bold uppercase">
          {teams[featured.bowling].name} bowling
        </h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="pb-2 font-medium">Bowler</th>
              <th className="pb-2 text-right font-medium">O</th>
              <th className="pb-2 text-right font-medium">M</th>
              <th className="pb-2 text-right font-medium">R</th>
              <th className="pb-2 text-right font-medium">W</th>
            </tr>
          </thead>
          <tbody>
            {bowlingCard.map((b) => (
              <tr key={b.name} className="border-t">
                <td className="py-2.5 font-semibold">{b.name}</td>
                <td className="py-2.5 text-right tabular-nums">{b.overs}</td>
                <td className="py-2.5 text-right tabular-nums">{b.maidens}</td>
                <td className="py-2.5 text-right tabular-nums">{b.runs}</td>
                <td className="py-2.5 text-right font-display text-xl font-bold tabular-nums">{b.wickets}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const kindStyles: Record<BallKind, string> = {
  run: "bg-secondary text-secondary-foreground",
  dot: "bg-secondary text-muted-foreground",
  four: "bg-primary text-primary-foreground",
  six: "bg-pitch text-pitch-foreground",
  wicket: "bg-live text-foreground",
};

function CommentaryTab() {
  return (
    <ol className="glass divide-y divide-border rounded-2xl">
      {commentary.map((c, i) => (
        <motion.li
          key={c.over}
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: i * 0.05 }}
          className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 p-4 sm:p-5"
        >
          <div className="flex flex-col items-center gap-1.5">
            <span
              className={cn(
                "inline-flex size-10 items-center justify-center rounded-full font-display text-lg font-bold",
                kindStyles[c.kind],
              )}
            >
              {c.result}
            </span>
            <span className="text-xs tabular-nums text-muted-foreground">{c.over}</span>
          </div>
          <div>
            <p className="font-semibold">{c.title}</p>
            <p className="mt-1 text-sm text-muted-foreground">{c.text}</p>
          </div>
        </motion.li>
      ))}
    </ol>
  );
}

function worm(overs: number[], w: number, h: number, max: number) {
  let total = 0;
  const pts = overs.map((r, i) => {
    total += r;
    return `${(((i + 1) / 20) * w).toFixed(1)},${(h - (total / max) * h).toFixed(1)}`;
  });
  return `M0,${h} L${pts.join(" L")}`;
}

function AnalyticsTab() {
  const w = 600;
  const h = 220;
  const maxOver = Math.max(...oversHBH, ...oversCPC);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="glass rounded-2xl p-5">
        <h3 className="mb-1 font-display text-2xl font-bold uppercase">Run chase worm</h3>
        <p className="mb-4 text-xs text-muted-foreground">Total runs after each over</p>
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label="Runs after each over for both teams">
          {[0.25, 0.5, 0.75].map((g) => (
            <line key={g} x1="0" x2={w} y1={h * g} y2={h * g} stroke="var(--border)" />
          ))}
          <motion.path
            d={worm(oversCPC, w, h, 210)}
            fill="none"
            stroke="var(--gold)"
            strokeWidth="2.5"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.4 }}
          />
          <motion.path
            d={worm(oversHBH, w, h, 210)}
            fill="none"
            stroke="var(--primary-glow)"
            strokeWidth="3.5"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.4, delay: 0.2 }}
          />
        </svg>
        <div className="mt-3 flex flex-wrap gap-5 text-xs text-muted-foreground">
          <span className="flex items-center gap-2">
            <span className="h-1 w-6 rounded-full bg-primary-glow" /> {teams.HBH.name}
          </span>
          <span className="flex items-center gap-2">
            <span className="h-1 w-6 rounded-full bg-gold" /> {teams.CPC.name}
          </span>
        </div>
      </div>

      <div className="glass rounded-2xl p-5">
        <h3 className="mb-1 font-display text-2xl font-bold uppercase">Runs per over</h3>
        <p className="mb-4 text-xs text-muted-foreground">{teams.HBH.name}, overs 1 to 19</p>
        <div className="flex h-44 items-end gap-1 sm:gap-1.5">
          {oversHBH.map((r, i) => (
            <motion.div
              key={i}
              className={cn("flex-1 origin-bottom rounded-t-sm", r >= 12 ? "bg-pitch" : "bg-primary")}
              style={{ height: `${(r / maxOver) * 100}%` }}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ delay: i * 0.03, duration: 0.5 }}
              title={`Over ${i + 1}: ${r} runs`}
            />
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Green bars are overs of 12 runs or more.</p>
      </div>

      <div className="glass rounded-2xl p-5 lg:col-span-2">
        <h3 className="mb-4 font-display text-2xl font-bold uppercase">Match statistics</h3>
        <div className="mb-4 flex justify-between text-sm font-semibold">
          <span className="text-primary-glow">{teams.HBH.name}</span>
          <span className="text-gold">{teams.CPC.name}</span>
        </div>
        <dl className="space-y-4">
          {matchStats.map((s) => {
            const share = (s.a / (s.a + s.b)) * 100;
            return (
              <div key={s.label}>
                <div className="mb-1.5 grid grid-cols-[3rem_1fr_3rem] items-center text-sm">
                  <dd className="font-display text-xl font-bold tabular-nums">{s.a}</dd>
                  <dt className="text-center text-xs uppercase tracking-widest text-muted-foreground">{s.label}</dt>
                  <dd className="text-right font-display text-xl font-bold tabular-nums">{s.b}</dd>
                </div>
                <div className="flex h-1.5 overflow-hidden rounded-full bg-gold/70">
                  <motion.div
                    className="h-full bg-primary-glow"
                    initial={{ width: "50%" }}
                    animate={{ width: `${share}%` }}
                    transition={{ duration: 0.9 }}
                  />
                </div>
              </div>
            );
          })}
        </dl>
      </div>
    </div>
  );
}

function JourneyTab() {
  return (
    <ol className="relative ml-3 space-y-5 border-l border-primary/40 pl-6 sm:ml-6 sm:pl-8">
      {journey.map((j, i) => (
        <motion.li
          key={j.title}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.08 }}
          className="glass relative rounded-2xl p-5"
        >
          <span className="absolute -left-[2.1rem] top-6 size-3.5 rounded-full bg-brand shadow-glow sm:-left-[2.6rem]" />
          <p className="text-xs font-semibold uppercase tracking-widest text-pitch">{j.over}</p>
          <h3 className="mt-1 font-display text-2xl font-bold uppercase">{j.title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{j.text}</p>
        </motion.li>
      ))}
    </ol>
  );
}

function MatchCentre() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const active = tabs.find((t) => t.id === search.tab)?.id ?? "scorecard";

  return (
    <>
      <Scoreboard />
      <section className="shell pb-8">
        <Reveal>
          <Tabs
            value={active}
            onValueChange={(tab) =>
              navigate({ to: ".", search: { tab }, replace: true, resetScroll: false })
            }
          >
            <div className="mb-6 overflow-x-auto pb-1">
              <TabsList className="glass h-auto w-max rounded-full p-1.5">
                {tabs.map((t) => (
                  <TabsTrigger
                    key={t.id}
                    value={t.id}
                    className="rounded-full px-4 py-2 text-sm font-semibold data-[state=active]:bg-brand data-[state=active]:text-primary-foreground"
                  >
                    {t.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
            <TabsContent value="scorecard">
              <ScorecardTab />
            </TabsContent>
            <TabsContent value="commentary">
              <CommentaryTab />
            </TabsContent>
            <TabsContent value="analytics">
              <AnalyticsTab />
            </TabsContent>
            <TabsContent value="journey">
              <JourneyTab />
            </TabsContent>
          </Tabs>
        </Reveal>
      </section>
    </>
  );
}
