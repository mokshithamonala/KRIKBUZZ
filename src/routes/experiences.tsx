import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Award,
  BarChart2,
  Bot,
  CheckCircle2,
  Gift,
  HelpCircle,
  Lock,
  MessageSquare,
  Play,
  Target,
  Trophy,
  Video,
} from "lucide-react";

import { CollectibleArt, inferCollectibleKind } from "@/components/rewards/CollectibleArt";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { achievementBadges, FAN_LEVELS } from "@/data/platform-data";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/experiences")({
  head: () => ({
    meta: [
      { title: "Experiences & Goodies | KRIKBUZZ LIVE" },
      {
        name: "description",
        content:
          "Play quizzes, make over predictions, vote in fan polls, track XP, unlock trophies, and explore virtual cricket goodies.",
      },
    ],
  }),
  component: ExperiencesPage,
});

function XpProgressRing({ percent, levelName }: { percent: number; levelName: string }) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percent / 100) * circumference;

  return (
    <div className="relative inline-flex size-28 shrink-0 items-center justify-center">
      <svg className="size-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="oklch(1 0 0 / 10%)"
          strokeWidth="7"
        />
        <motion.circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="var(--gold)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-score text-3xl font-bold leading-none tabular-nums text-gold">
          {percent}%
        </span>
        <span className="mt-0.5 text-[0.65rem] font-medium text-muted-foreground">
          {levelName.split(" ")[0]}
        </span>
      </div>
    </div>
  );
}

const ARENA_ITEMS = [
  {
    title: "Over Predictions",
    text: "Pick 0–5, 6–10, or 11+ runs for the next over. 10 pts exact, 3 pts adjacent.",
    to: "/predictions" as const,
    icon: Target,
    cta: "Predict Now",
  },
  {
    title: "Quiz Arena",
    text: "Timed cricket trivia and match-day challenges with instant XP rewards.",
    to: "/quiz-arena" as const,
    icon: HelpCircle,
    cta: "Play Quiz",
  },
  {
    title: "Fan Pulse Polls",
    text: "Vote on momentum, player picks, and match calls with live community splits.",
    to: "/fan-pulse" as const,
    icon: BarChart2,
    cta: "Vote Now",
  },
  {
    title: "Community Chat",
    text: "Moderated real-time fan room connected to the active match.",
    to: "/community" as const,
    icon: MessageSquare,
    cta: "Join Room",
  },
  {
    title: "Ask Match AI",
    text: "Ask grounded questions on scores, rates, batters, and recent overs.",
    to: "/ask-ai" as const,
    icon: Bot,
    cta: "Open AI",
  },
  {
    title: "MultiCam",
    text: "Switch between authorized broadcast feeds where configured.",
    to: "/multicam" as const,
    icon: Video,
    cta: "View Feeds",
  },
];

function ExperiencesPage() {
  const { rewards, rewardBalance, totalEarned, quizzes, quizScores, predictions } = useKrikbuzz();

  const currentLevel =
    [...FAN_LEVELS].reverse().find((l) => totalEarned >= l.minPoints) ?? FAN_LEVELS[0]!;
  const levelPct = Math.min(
    100,
    Math.round(
      ((totalEarned - currentLevel.minPoints) /
        Math.max(1, currentLevel.nextPoints - currentLevel.minPoints)) *
        100,
    ),
  );

  const unlockedBadges = achievementBadges.filter((b) => b.unlocked).length;

  return (
    <div className="shell py-8 sm:py-10 space-y-12">
      {/* Header + XP Progress Banner */}
      <section className="ott-panel flex flex-col gap-6 rounded-2xl p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div className="flex items-center gap-6">
          <XpProgressRing percent={levelPct} levelName={currentLevel.name} />
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-gold">
              Fan Experiences
            </p>
            <h1 className="mt-0.5 text-3xl font-extrabold tracking-tight sm:text-4xl">
              {currentLevel.name}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground tabular-nums">
              {rewardBalance.toLocaleString("en-US")} virtual points · {unlockedBadges}/
              {achievementBadges.length} badges unlocked
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-6 border-t border-border/60 pt-4 sm:border-l sm:border-t-0 sm:pl-8 sm:pt-0 tabular-nums">
          <div>
            <p className="text-xs text-muted-foreground">Predictions</p>
            <p className="font-score text-3xl font-bold">{predictions.length}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Quizzes</p>
            <p className="font-score text-3xl font-bold">
              {Object.keys(quizScores).length}/{quizzes.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Goodies</p>
            <p className="font-score text-3xl font-bold text-gold">{rewards.length}</p>
          </div>
        </div>
      </section>

      {/* Dedicated Judge & Sandbox Access: Always-Live Demo Match */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-[#087F5B]/30 bg-[#E8F3EE]/60 p-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#087F5B]">
            Always-Live Simulator · Match ID: demo
          </p>
          <h2 className="mt-1 text-xl font-extrabold tracking-tight text-[#173D32]">
            Demo Premier League — Live Ball-by-Ball Sandbox
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-[#18231F]/75">
            Dedicated simulated match kept strictly separate from real-world cricket on the
            homepage. Emits sequenced deliveries every 3 seconds with reconnect replay, predictions,
            chat moderation, and grounded AI.
          </p>
        </div>
        <Button asChild className="shrink-0 bg-[#087F5B] text-white hover:bg-[#173D32]">
          <Link to="/match-centre" search={{ mode: "demo", tab: "live" }}>
            <Play className="size-4 fill-current" /> Open Demo Live
          </Link>
        </Button>
      </section>

      {/* Interactive Arena Grid */}
      <section className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Play & Explore</h2>
          <Link to="/leaderboard" className="text-sm font-semibold text-primary hover:underline">
            View Leaderboard
          </Link>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {ARENA_ITEMS.map((item, idx) => (
            <motion.div
              key={item.title}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04 }}
            >
              <Link
                to={item.to}
                className="ott-panel group flex h-full flex-col justify-between rounded-2xl p-6 transition-colors hover:border-primary/50"
              >
                <div>
                  <span className="inline-flex size-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
                    <item.icon className="size-5" />
                  </span>
                  <h3 className="mt-4 text-xl font-bold tracking-tight">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {item.text}
                  </p>
                </div>
                <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-primary transition-transform group-hover:translate-x-0.5">
                  {item.cta} <ArrowRight className="size-4" />
                </span>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Virtual Goodies Showcase (Original SVG Art) */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Virtual Goodies & Collectibles
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Original digital cricket cosmetics & trophies earned via XP. Non-monetary collectibles
              only.
            </p>
          </div>
          <Button asChild variant="glass">
            <Link to="/rewards">
              <Gift className="size-4 text-gold" />
              Open Goodies Wallet
            </Link>
          </Button>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {rewards.map((r) => {
            const canAfford = rewardBalance >= r.pointsCost;
            return (
              <Link
                key={r.id}
                to="/rewards"
                className={cn(
                  "ott-panel group flex flex-col gap-3.5 rounded-2xl p-5 transition-colors hover:border-gold/50",
                  r.rarity === "legendary" && "border-gold/35",
                )}
              >
                <CollectibleArt
                  kind={inferCollectibleKind(r.name, r.category)}
                  locked={!canAfford}
                  className="h-32 w-full"
                />
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-bold">{r.name}</h3>
                    <p className="truncate text-xs capitalize text-muted-foreground">
                      {r.rarity} · {r.category}
                    </p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <p className="font-score text-xl font-bold text-gold">
                      {r.pointsCost.toLocaleString("en-US")}
                    </p>
                    <p
                      className={cn(
                        "text-xs font-medium",
                        canAfford ? "text-pitch" : "text-muted-foreground",
                      )}
                    >
                      {canAfford ? "Ready" : "Locked"}
                    </p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Digital Trophies & Achievement Badges */}
      <section className="space-y-5">
        <div className="flex items-center gap-2.5">
          <Trophy className="size-6 text-gold" />
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Digital Trophies & Badges
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {achievementBadges.map((b) => {
            const pct = Math.min(100, Math.round((b.progress / Math.max(1, b.target)) * 100));
            return (
              <div
                key={b.id}
                className={cn(
                  "ott-panel rounded-2xl p-5",
                  b.unlocked ? "border-gold/35" : "opacity-85",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-base font-bold">
                    <Award
                      className={cn("size-4", b.unlocked ? "text-gold" : "text-muted-foreground")}
                    />
                    {b.name}
                  </span>
                  {b.unlocked ? (
                    <CheckCircle2 className="size-4 shrink-0 text-pitch" />
                  ) : (
                    <Lock className="size-4 shrink-0 text-muted-foreground" />
                  )}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {b.description}
                </p>
                <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-elevated">
                  <div
                    className={cn("h-full rounded-full", b.unlocked ? "bg-gold" : "bg-primary")}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="mt-1.5 text-right text-xs tabular-nums text-muted-foreground">
                  {b.progress} / {b.target}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
