import { createFileRoute } from "@tanstack/react-router";
import { Award, CheckCircle2, Gift, Sparkles, Trophy, Wallet } from "lucide-react";
import { useState } from "react";

import { DemoBadge, SectionHeading } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { achievementBadges, FAN_LEVELS } from "@/data/platform-data";
import { cn } from "@/lib/utils";
import type { RewardCategory } from "@/types/cricket";

export const Route = createFileRoute("/rewards")({
  head: () => ({
    meta: [
      { title: "Rewards Arena | KRIKBUZZ LIVE" },
      { name: "description", content: "Collect points, unlock fan levels, claim rewards, and earn achievement badges (demo economy, no real money)." },
    ],
  }),
  component: RewardsPage,
});

const CATEGORIES: ("all" | RewardCategory)[] = [
  "all",
  "merchandise",
  "badges",
  "prediction",
  "quiz",
  "special",
];

function RewardsPage() {
  const { rewards, rewardBalance, totalEarned, totalRedeemed, rewardTransactions, redeemReward } = useKrikbuzz();
  const [category, setCategory] = useState<"all" | RewardCategory>("all");
  const [toast, setToast] = useState<string | null>(null);

  const currentLevel = [...FAN_LEVELS].reverse().find((l) => totalEarned >= l.minPoints) ?? FAN_LEVELS[0]!;
  const levelPct = Math.min(100, Math.round(((totalEarned - currentLevel.minPoints) / (currentLevel.nextPoints - currentLevel.minPoints)) * 100));

  const visibleRewards = category === "all" ? rewards : rewards.filter((r) => r.category === category);

  function handleClaim(id: string) {
    const res = redeemReward(id);
    setToast(res.message);
    window.setTimeout(() => setToast(null), 3500);
  }

  return (
    <div className="shell py-10 sm:py-14 space-y-8">
      <SectionHeading
        eyebrow="Gamified Ecosystem"
        title="Rewards Arena"
        text="Earn points through predictions, quizzes, and fan participation. Backend verifies all winner claims. No real-money gambling."
        action={<DemoBadge label="Demo points wallet" />}
      />

      {toast ? (
        <div role="status" className="rounded-xl border border-pitch/40 bg-pitch/15 px-4 py-3 text-sm font-semibold text-pitch">
          {toast}
        </div>
      ) : null}

      {/* Vibrant Reward Wallet + Fan Level */}
      <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="glass relative overflow-hidden rounded-3xl p-6">
          <div className="absolute -right-12 -top-12 size-48 rounded-full bg-gold/20 blur-3xl pointer-events-none" />
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-gold/40 bg-gold/10 p-4">
              <p className="flex items-center gap-1.5 text-xs uppercase tracking-widest text-gold">
                <Wallet className="size-3.5" />
                Current Balance
              </p>
              <p className="mt-1 font-display text-5xl font-bold tabular-nums text-gold">
                {rewardBalance.toLocaleString("en-US")}
              </p>
            </div>
            <div className="rounded-2xl bg-background/50 p-4">
              <p className="text-xs uppercase tracking-widest text-muted-foreground">Total Earned</p>
              <p className="mt-1 font-display text-4xl font-bold tabular-nums text-pitch">{totalEarned.toLocaleString("en-US")}</p>
            </div>
            <div className="rounded-2xl bg-background/50 p-4">
              <p className="text-xs uppercase tracking-widest text-muted-foreground">Redeemed</p>
              <p className="mt-1 font-display text-4xl font-bold tabular-nums text-primary-glow">{totalRedeemed.toLocaleString("en-US")}</p>
            </div>
          </div>
        </section>

        <section className="glass rounded-3xl p-6 flex flex-col justify-between">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-purple">
              <Trophy className="size-3.5" />
              Fan Level Progression
            </p>
            <h2 className="mt-1 font-display text-4xl font-bold uppercase text-brand">{currentLevel.name}</h2>
          </div>
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-xs text-muted-foreground">
              <span>{totalEarned} pts earned</span>
              <span>Next tier: {currentLevel.nextPoints} pts</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-secondary">
              <div className="h-full rounded-full bg-brand" style={{ width: `${levelPct}%` }} />
            </div>
            <p className="mt-2 text-[0.65rem] text-muted-foreground">
              Tiers: Rookie → Rising Fan → Super Fan → Cricket Expert → Elite Supporter → Legend
            </p>
          </div>
        </section>
      </div>

      {/* Category Filter & Collectible Reward Cards */}
      <section className="space-y-4">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={cn(
                "shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold capitalize",
                category === c ? "border-gold bg-gold/15 text-gold" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleRewards.map((r) => (
            <article
              key={r.id}
              className={cn(
                "glass group flex flex-col overflow-hidden rounded-3xl",
                r.rarity === "legendary" && "border-gold/50",
                r.rarity === "epic" && "border-purple/50",
              )}
            >
              <div className="relative h-40 overflow-hidden">
                <img src={r.image} alt={r.name} className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />
                <div className="absolute inset-0 bg-linear-to-t from-background via-background/30 to-transparent" />
                <span className={cn(
                  "absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-widest",
                  r.rarity === "legendary" ? "bg-gold/90 text-background" : r.rarity === "epic" ? "bg-purple/90 text-white" : "bg-background/80 text-foreground",
                )}>
                  {r.rarity}
                </span>
                <span className="absolute right-3 top-3 rounded-full bg-background/80 px-2.5 py-0.5 text-[0.65rem] font-semibold">
                  {r.stock} left
                </span>
              </div>
              <div className="flex flex-1 flex-col p-5">
                <p className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">{r.category}</p>
                <h3 className="mt-1 font-display text-2xl font-bold uppercase">{r.name}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{r.description}</p>
                <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                  <span className="flex items-center gap-1 font-display text-2xl font-bold text-gold tabular-nums">
                    <Sparkles className="size-4" />
                    {r.pointsCost.toLocaleString("en-US")}
                  </span>
                  <Button
                    variant="hero"
                    size="sm"
                    onClick={() => handleClaim(r.id)}
                    disabled={rewardBalance < r.pointsCost || r.stock <= 0}
                  >
                    <Gift className="size-3.5" />
                    Claim
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Achievement Badges */}
      <section className="glass rounded-3xl p-5 sm:p-6">
        <h2 className="mb-4 flex items-center gap-2 font-display text-2xl font-bold uppercase">
          <Award className="size-5 text-gold" />
          Achievement Badges
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {achievementBadges.map((b) => (
            <div key={b.id} className={cn("rounded-2xl border p-4", b.unlocked ? "border-pitch/40 bg-pitch/10" : "bg-background/40 opacity-75")}>
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">{b.name}</span>
                {b.unlocked ? <CheckCircle2 className="size-4 text-pitch" /> : <span className="text-[0.65rem] text-muted-foreground">{b.progress}/{b.target}</span>}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{b.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Transaction History */}
      <section className="glass overflow-x-auto rounded-3xl p-5 sm:p-6">
        <h2 className="mb-3 font-display text-2xl font-bold uppercase">Reward Transaction Ledger</h2>
        <table className="w-full min-w-[32rem] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="pb-2">Date</th>
              <th className="pb-2">Activity</th>
              <th className="pb-2">Type</th>
              <th className="pb-2">Status</th>
              <th className="pb-2 text-right">Points</th>
            </tr>
          </thead>
          <tbody>
            {rewardTransactions.map((t) => (
              <tr key={t.id} className="border-t">
                <td className="py-2.5 text-xs text-muted-foreground">{t.date}</td>
                <td className="py-2.5 font-medium">{t.rewardName}</td>
                <td className="py-2.5 uppercase text-xs">{t.type}</td>
                <td className="py-2.5">
                  <span className={cn(
                    "rounded-full px-2 py-0.5 text-[0.65rem] font-semibold uppercase",
                    t.verificationStatus === "approved" || t.verificationStatus === "verified" ? "bg-pitch/20 text-pitch" : t.verificationStatus === "pending" ? "bg-gold/20 text-gold" : "bg-live/20 text-live",
                  )}>
                    {t.verificationStatus}
                  </span>
                </td>
                <td className={cn("py-2.5 text-right font-bold tabular-nums", t.type === "earn" ? "text-pitch" : "text-gold")}>
                  {t.type === "earn" ? "+" : "-"}{t.points}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
