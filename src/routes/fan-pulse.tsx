import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import {
  Activity,
  Flame,
  Gauge,
  MessageSquare,
  Sparkles,
  TrendingUp,
  Trophy,
  Vote,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { FanPulse } from "@/components/previews/FanPulse";
import { DemoBadge, Reveal, SectionHeading } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { formatOvers } from "@/lib/cricket-engine";
import { teams } from "@/lib/demo-data";

export const Route = createFileRoute("/fan-pulse")({
  component: FanPulsePage,
});

const PULSE_REACTIONS = [
  {
    key: "six",
    label: "SIX!",
    icon: Zap,
    tone: "text-pitch border-pitch/40 bg-pitch/10",
    base: 2418,
  },
  {
    key: "four",
    label: "FOUR!",
    icon: Sparkles,
    tone: "text-primary-glow border-primary/40 bg-primary/10",
    base: 1842,
  },
  {
    key: "wicket",
    label: "WICKET!",
    icon: Flame,
    tone: "text-live border-live/40 bg-live/10",
    base: 1294,
  },
  {
    key: "amazing",
    label: "Amazing",
    icon: Trophy,
    tone: "text-gold border-gold/40 bg-gold/10",
    base: 982,
  },
  {
    key: "pressure",
    label: "Pressure",
    icon: Gauge,
    tone: "text-purple border-purple/40 bg-purple/10",
    base: 745,
  },
  {
    key: "comeback",
    label: "Comeback",
    icon: TrendingUp,
    tone: "text-foreground border-border bg-secondary/70",
    base: 618,
  },
] as const;

function FanPulsePage() {
  const { matchState, chatMessages, polls } = useKrikbuzz();
  const [counts, setCounts] = useState<Record<string, number>>(() =>
    Object.fromEntries(PULSE_REACTIONS.map((r) => [r.key, r.base])),
  );
  const [recentBurst, setRecentBurst] = useState<string | null>(null);

  const sendReaction = (key: string, label: string) => {
    setCounts((prev) => ({ ...prev, [key]: (prev[key] ?? 0) + 1 }));
    setRecentBurst(label);
    window.setTimeout(() => setRecentBurst((cur) => (cur === label ? null : cur)), 1400);
  };

  const totalReactions = useMemo(
    () => Object.values(counts).reduce((sum, v) => sum + v, 0),
    [counts],
  );

  const sentimentTimeline = useMemo(
    () => [
      { over: "11", hype: 54, hbhPct: 51 },
      { over: "12", hype: 61, hbhPct: 53 },
      { over: "13", hype: 74, hbhPct: 49 },
      { over: "14", hype: 68, hbhPct: 46 },
      { over: "15", hype: 79, hbhPct: 52 },
      { over: "16", hype: 82, hbhPct: 56 },
      { over: "17", hype: 76, hbhPct: 54 },
      { over: "18", hype: 91, hbhPct: 58 },
      {
        over: formatOvers(matchState.legalBalls),
        hype: Math.min(99, 88 + (totalReactions % 10)),
        hbhPct: 58,
      },
    ],
    [matchState.legalBalls, totalReactions],
  );

  const hbhShare = Math.min(
    75,
    Math.max(
      40,
      Math.round(
        58 +
          ((counts["six"] ?? 0) - 2418) * 0.4 +
          ((counts["four"] ?? 0) - 1842) * 0.2 -
          ((counts["wicket"] ?? 0) - 1294) * 0.5,
      ),
    ),
  );

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-10 sm:px-6 lg:px-8">
      <SectionHeading
        eyebrow="Live crowd energy"
        title="Fan Pulse"
        text="React ball-by-ball with the stadium crowd, track live sentiment shifts, and feel the momentum across every over."
        action={<DemoBadge label="Simulated crowd telemetry" />}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <Reveal className="glass rounded-3xl p-6 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <p className="text-[0.65rem] font-semibold uppercase tracking-widest text-pitch">
                Match 24 · Live Energy
              </p>
              <h3 className="font-display text-2xl font-bold uppercase">
                {teams[matchState.battingTeam].code} {matchState.totalRuns}/{matchState.wickets} (
                {formatOvers(matchState.legalBalls)})
              </h3>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold tabular-nums text-primary-glow">
              <Activity className="size-3.5" />
              {totalReactions.toLocaleString("en-US")}
            </span>
          </div>
          <FanPulse />
        </Reveal>

        <Reveal
          delay={0.08}
          className="glass flex flex-col justify-between rounded-3xl p-6 lg:col-span-7"
        >
          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-2xl font-bold uppercase">Tap Your Reaction</h3>
                <p className="text-sm text-muted-foreground">
                  Instant crowd pulses update local momentum bars and sentiment share.
                </p>
              </div>
              {recentBurst ? (
                <motion.span
                  key={recentBurst}
                  initial={{ opacity: 0, scale: 0.85, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  className="rounded-full border border-gold/40 bg-gold/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-gold"
                >
                  +1 {recentBurst} sent!
                </motion.span>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {PULSE_REACTIONS.map((item) => {
                const Icon = item.icon;
                return (
                  <motion.button
                    key={item.key}
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={() => sendReaction(item.key, item.label)}
                    className={`flex flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-all hover:brightness-110 ${item.tone}`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <Icon className="size-5" />
                      <span className="font-display text-2xl font-bold tabular-nums leading-none">
                        {(counts[item.key] ?? 0).toLocaleString("en-US")}
                      </span>
                    </div>
                    <span className="text-sm font-semibold uppercase tracking-wide">
                      {item.label}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-border/70 bg-background/40 p-4">
            <div className="mb-2 flex justify-between text-xs font-semibold">
              <span className="text-pitch">HBH Sentiment · {hbhShare}%</span>
              <span className="text-primary-glow">CPC Sentiment · {100 - hbhShare}%</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-secondary">
              <motion.div
                className="h-full rounded-full bg-brand"
                animate={{ width: `${hbhShare}%` }}
                transition={{ duration: 0.45, ease: "easeOut" }}
              />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild variant="glass" size="sm">
                <Link to="/community">
                  <MessageSquare className="size-4" />
                  Join Fan Chat ({chatMessages.length})
                </Link>
              </Button>
              <Button asChild variant="glass" size="sm">
                <Link to="/polls">
                  <Vote className="size-4" />
                  Vote in Live Polls ({polls.filter((p) => p.status === "open").length})
                </Link>
              </Button>
            </div>
          </div>
        </Reveal>
      </div>

      <Reveal className="glass rounded-3xl p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[0.65rem] font-semibold uppercase tracking-widest text-primary-glow">
              Sentiment Timeline
            </p>
            <h3 className="font-display text-3xl font-bold uppercase">Crowd Hype vs Win Belief</h3>
          </div>
          <span className="text-xs text-muted-foreground">
            Hover any over for simulated reaction index
          </span>
        </div>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={sentimentTimeline}>
              <defs>
                <linearGradient id="hypeGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="oklch(0.66 0.2 252)" stopOpacity={0.5} />
                  <stop offset="95%" stopColor="oklch(0.66 0.2 252)" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="hbhGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="oklch(0.76 0.17 158)" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="oklch(0.76 0.17 158)" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
              <XAxis
                dataKey="over"
                stroke="rgba(255,255,255,0.5)"
                fontSize={12}
                tickFormatter={(v: string) => `Ov ${v}`}
              />
              <YAxis stroke="rgba(255,255,255,0.5)" fontSize={12} domain={[0, 100]} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "oklch(0.185 0.034 262)",
                  borderColor: "rgba(255,255,255,0.12)",
                  borderRadius: "0.75rem",
                  color: "#fff",
                }}
              />
              <Area
                type="monotone"
                dataKey="hype"
                name="Crowd Hype"
                stroke="oklch(0.66 0.2 252)"
                fill="url(#hypeGrad)"
                strokeWidth={2.5}
              />
              <Area
                type="monotone"
                dataKey="hbhPct"
                name="HBH Belief %"
                stroke="oklch(0.76 0.17 158)"
                fill="url(#hbhGrad)"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Reveal>
    </div>
  );
}
