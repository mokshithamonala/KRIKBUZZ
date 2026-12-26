import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { Award, CheckCircle2, Gift, Lock, Sparkles, Trophy, Wallet, Zap } from "lucide-react";
import { useState } from "react";

import {
  CollectibleArt,
  inferCollectibleKind,
  type CollectibleKind,
} from "@/components/rewards/CollectibleArt";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { achievementBadges, FAN_LEVELS } from "@/data/platform-data";
import { ApiError, isBackendConfigured, rewardsApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { RewardCategory } from "@/types/cricket";

export const Route = createFileRoute("/rewards")({
  head: () => ({
    meta: [
      { title: "Virtual Goodies & Rewards | KRIKBUZZ LIVE" },
      {
        name: "description",
        content:
          "Collect virtual XP, unlock digital trophies, collectible cricket bats, jerseys, badges, and profile frames.",
      },
    ],
  }),
  component: RewardsPage,
});

const CATEGORIES: ("all" | RewardCategory)[] = [
  "all",
  "badges",
  "prediction",
  "quiz",
  "special",
  "merchandise",
];

const SHOWCASE_GOODIES: { kind: CollectibleKind; label: string }[] = [
  { kind: "trophy", label: "Digital Trophy" },
  { kind: "badge", label: "Match Badge" },
  { kind: "bat", label: "Signature Bat" },
  { kind: "jersey", label: "Digital Jersey" },
  { kind: "ball", label: "Seam Ball" },
  { kind: "frame", label: "Profile Frame" },
  { kind: "certificate", label: "Certificate" },
];

function RewardsPage() {
  const { rewards, rewardBalance, totalEarned, totalRedeemed, rewardTransactions, redeemReward } =
    useKrikbuzz();
  const [category, setCategory] = useState<"all" | RewardCategory>("all");
  const [toast, setToast] = useState<string | null>(null);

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

  const visibleRewards =
    category === "all" ? rewards : rewards.filter((r) => r.category === category);

  const backendReady = isBackendConfigured();

  async function handleClaim(id: string) {
    if (backendReady) {
      try {
        await rewardsApi.redeem(id, `redeem-${id}-${Date.now()}`);
        const res = redeemReward(id);
        setToast(`Verified on server · ${res.message}`);
        window.setTimeout(() => setToast(null), 3500);
        return;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setToast("Please sign in to claim collectibles on your persistent account.");
          window.setTimeout(() => setToast(null), 3500);
          return;
        }
        if (err instanceof ApiError && err.status === 409) {
          setToast("Already unlocked — duplicate collectible claims are blocked.");
          window.setTimeout(() => setToast(null), 3500);
          return;
        }
      }
    }
    const res = redeemReward(id);
    setToast(res.message);
    window.setTimeout(() => setToast(null), 3500);
  }

  return (
    <div className="shell py-8 sm:py-10 space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-sans text-3xl font-extrabold tracking-tight sm:text-4xl">
            Virtual Goodies & Rewards
          </h1>
          <p className="mt-1.5 text-base text-muted-foreground">
            Non-monetary digital cricket collectibles earned through predictions, quizzes, and live
            engagement.
          </p>
        </div>
        <span className="rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-muted-foreground">
          Virtual XP only · No cash prizes
        </span>
      </div>

      <AnimatePresence>
        {toast ? (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            role="status"
            className="rounded-xl border border-pitch/40 bg-pitch/15 px-5 py-3.5 text-sm font-semibold text-pitch"
          >
            {toast}
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* LEVEL UP HERO + XP & COIN CARDS */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="ott-panel flex flex-col justify-between rounded-2xl bg-gradient-to-br from-surface-elevated via-surface to-background p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-gold/15 text-gold ring-1 ring-gold/35">
                <Trophy className="size-7" />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-gold">
                  Current Fan Tier
                </p>
                <h2 className="mt-0.5 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
                  {currentLevel.name}
                </h2>
              </div>
            </div>
            <span className="font-score text-4xl font-bold tabular-nums text-gold">
              {levelPct}%
            </span>
          </div>

          <div className="mt-6 space-y-2.5">
            <div className="h-3 overflow-hidden rounded-full bg-background/80 ring-1 ring-border">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${levelPct}%` }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                className="h-full rounded-full bg-gradient-to-r from-primary via-primary-glow to-gold"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm tabular-nums text-muted-foreground">
              <span>
                <strong className="text-foreground">{totalEarned.toLocaleString("en-US")}</strong>{" "}
                XP earned
              </span>
              <span>
                Next tier at{" "}
                <strong className="text-foreground">
                  {currentLevel.nextPoints.toLocaleString("en-US")}
                </strong>{" "}
                XP
              </span>
            </div>
          </div>
        </section>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <section className="ott-panel flex flex-col justify-between rounded-2xl border-primary/30 p-6">
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary-glow">
              <Zap className="size-4" /> Total XP
            </p>
            <p className="mt-3 font-score text-5xl font-bold leading-none tabular-nums text-foreground">
              {totalEarned.toLocaleString("en-US")}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Claimed so far: {totalRedeemed.toLocaleString("en-US")} pts
            </p>
          </section>

          <section className="ott-panel flex flex-col justify-between rounded-2xl border-gold/35 p-6">
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gold">
              <Wallet className="size-4" /> Available Balance
            </p>
            <p className="mt-3 font-score text-5xl font-bold leading-none tabular-nums text-gold">
              {rewardBalance.toLocaleString("en-US")}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Ready to unlock virtual collectibles
            </p>
          </section>
        </div>
      </div>

      {/* Achievement Badge Tiles (Original SVG Art) */}
      <section className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight">
            <Award className="size-6 text-gold" />
            Achievement Badges
          </h2>
          <span className="text-sm text-muted-foreground tabular-nums">
            {achievementBadges.filter((b) => b.unlocked).length} / {achievementBadges.length}{" "}
            unlocked
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {achievementBadges.map((b) => {
            const pct = Math.min(100, Math.round((b.progress / Math.max(1, b.target)) * 100));
            return (
              <div
                key={b.id}
                className={cn(
                  "ott-panel flex flex-col gap-3.5 rounded-2xl p-5",
                  b.unlocked ? "border-gold/40" : "opacity-85",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <CollectibleArt
                    kind={b.unlocked ? "trophy" : "badge"}
                    locked={!b.unlocked}
                    className="h-16 w-20 shrink-0 rounded-lg"
                  />
                  {b.unlocked ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-pitch/15 px-2.5 py-1 text-xs font-semibold text-pitch">
                      <CheckCircle2 className="size-3.5" /> Unlocked
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-surface-elevated px-2.5 py-1 text-xs font-medium text-muted-foreground tabular-nums">
                      <Lock className="size-3" /> {b.progress}/{b.target}
                    </span>
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">{b.name}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {b.description}
                  </p>
                </div>
                <div className="mt-auto h-1.5 overflow-hidden rounded-full bg-surface-elevated">
                  <div
                    className={cn("h-full rounded-full", b.unlocked ? "bg-gold" : "bg-primary")}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Redeem Virtual Goodies Collection */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-2xl font-bold tracking-tight">Redeem Virtual Goodies</h2>
          <div className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-border bg-surface p-1">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={cn(
                  "shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-semibold capitalize transition-colors",
                  category === c
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visibleRewards.map((r) => {
            const canAfford = rewardBalance >= r.pointsCost && r.stock > 0;
            const kind = inferCollectibleKind(r.name, r.category);
            return (
              <motion.article
                key={r.id}
                whileHover={{ y: -4 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className={cn(
                  "relative flex flex-col gap-4 overflow-hidden rounded-2xl border p-5 transition-colors",
                  canAfford
                    ? "border-amber-400/65 bg-gradient-to-b from-[#0f221b] via-[#09151a] to-[#060c14] shadow-[0_0_28px_rgba(250,204,21,0.12)]"
                    : "border-border/75 bg-gradient-to-b from-[#0c1420] via-[#080f18] to-[#050911]",
                  r.rarity === "legendary" &&
                    canAfford &&
                    "border-amber-300/80 shadow-[0_0_34px_rgba(251,191,36,0.2)]",
                )}
              >
                {/* Top Spotlight Radiance for unlocked/affordable collectibles */}
                {canAfford ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-10 left-1/2 h-28 w-44 -translate-x-1/2 rounded-full bg-amber-300/20 blur-2xl"
                  />
                ) : null}

                <div className="relative overflow-hidden rounded-xl border border-amber-400/25 bg-[#050b12]">
                  <CollectibleArt kind={kind} locked={!canAfford} className="h-44 w-full" />
                  {!canAfford ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/50 backdrop-blur-[1.5px]">
                      <span className="inline-flex size-11 items-center justify-center rounded-full border border-amber-400/50 bg-[#0b131f]/90 text-amber-300 shadow-lg">
                        <Lock className="size-5" />
                      </span>
                      <span className="text-[0.68rem] font-semibold uppercase tracking-widest text-amber-200/90">
                        Locked
                      </span>
                    </div>
                  ) : null}
                  <span className="absolute left-2.5 top-2.5 rounded-md bg-black/75 px-2 py-0.5 text-[0.68rem] font-semibold uppercase tracking-wider text-amber-200">
                    {r.rarity}
                  </span>
                  <span className="absolute right-2.5 top-2.5 rounded-md bg-black/75 px-2 py-0.5 text-[0.68rem] font-medium tabular-nums text-slate-200">
                    {r.stock} left
                  </span>
                </div>

                <div className="relative flex-1">
                  <p className="text-xs font-medium capitalize text-muted-foreground">
                    {r.category} · Virtual Collectible
                  </p>
                  <h3 className="mt-1 text-lg font-bold tracking-tight text-foreground">
                    {r.name}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">{r.description}</p>
                </div>

                <div className="relative flex items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <span className="inline-flex items-center gap-1.5 font-score text-2xl font-bold tabular-nums text-gold">
                    <Sparkles className="size-4" />
                    {r.pointsCost.toLocaleString("en-US")}
                  </span>
                  <Button
                    size="sm"
                    onClick={() => handleClaim(r.id)}
                    disabled={!canAfford}
                    className={cn(
                      canAfford &&
                        "bg-gradient-to-r from-amber-400 to-yellow-500 font-bold text-slate-950 hover:from-amber-300 hover:to-yellow-400",
                    )}
                  >
                    {canAfford ? (
                      <>
                        <Gift className="size-4" /> Claim
                      </>
                    ) : (
                      <>
                        <Lock className="size-3.5" /> Locked
                      </>
                    )}
                  </Button>
                </div>
              </motion.article>
            );
          })}
        </div>
      </section>

      {/* Original Collectible Types Strip */}
      <section className="ott-panel rounded-2xl p-6">
        <h3 className="mb-4 text-base font-bold text-foreground">KRIKBUZZ Collectible Series</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {SHOWCASE_GOODIES.map((item) => (
            <div key={item.kind} className="flex flex-col items-center gap-2 text-center">
              <CollectibleArt kind={item.kind} className="h-24 w-full" />
              <span className="text-xs font-medium text-muted-foreground">{item.label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Transaction Ledger */}
      <section className="ott-panel overflow-x-auto rounded-2xl p-6">
        <h2 className="mb-4 text-xl font-bold tracking-tight">Activity Ledger</h2>
        <table className="w-full min-w-[36rem] text-[0.9375rem]">
          <thead>
            <tr className="border-b border-border/70 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <th className="pb-3">Date</th>
              <th className="pb-3">Item</th>
              <th className="pb-3">Type</th>
              <th className="pb-3">Status</th>
              <th className="pb-3 text-right">Points</th>
            </tr>
          </thead>
          <tbody>
            {rewardTransactions.map((t) => (
              <tr key={t.id} className="border-b border-border/45 last:border-b-0">
                <td className="py-3 text-sm text-muted-foreground">{t.date}</td>
                <td className="py-3 font-semibold">{t.rewardName}</td>
                <td className="py-3 text-sm capitalize text-muted-foreground">{t.type}</td>
                <td className="py-3 text-sm capitalize">{t.verificationStatus}</td>
                <td
                  className={cn(
                    "py-3 text-right font-score text-xl font-bold tabular-nums",
                    t.type === "earn" ? "text-pitch" : "text-gold",
                  )}
                >
                  {t.type === "earn" ? "+" : "-"}
                  {t.points}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
