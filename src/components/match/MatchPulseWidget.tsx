import { motion, useReducedMotion } from "framer-motion";
import { Activity, Flame, Gauge, Sparkles, TrendingUp, Trophy, Zap } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { hackathonApi, type MatchPulseResponse, type ReactionKey } from "@/lib/api/hackathon";
import { cn } from "@/lib/utils";
import type { EngineMatchState } from "@/types/cricket";

export const REACTION_CATEGORIES: ReadonlyArray<{
  key: ReactionKey;
  label: string;
  icon: typeof Zap;
  activeClass: string;
  idleClass: string;
}> = [
  {
    key: "six",
    label: "SIX!",
    icon: Zap,
    activeClass: "border-[#173D32] bg-[#173D32] text-[#F5D67B]",
    idleClass: "border-[#E1E7E3] bg-[#F4F7F5] text-[#173D32] hover:border-[#173D32]/50",
  },
  {
    key: "four",
    label: "FOUR!",
    icon: Sparkles,
    activeClass: "border-[#087F5B] bg-[#087F5B] text-white",
    idleClass: "border-[#E1E7E3] bg-[#F4F7F5] text-[#087F5B] hover:border-[#087F5B]/50",
  },
  {
    key: "wicket",
    label: "WICKET!",
    icon: Flame,
    activeClass: "border-[#C83C49] bg-[#C83C49] text-white",
    idleClass: "border-[#E1E7E3] bg-[#F4F7F5] text-[#C83C49] hover:border-[#C83C49]/50",
  },
  {
    key: "amazing",
    label: "AMAZING!",
    icon: Trophy,
    activeClass: "border-[#A57E12] bg-[#D4A72C]/20 text-[#7A5B0B]",
    idleClass: "border-[#E1E7E3] bg-[#F4F7F5] text-[#7A5B0B] hover:border-[#D4A72C]/60",
  },
  {
    key: "pressure",
    label: "PRESSURE!",
    icon: Gauge,
    activeClass: "border-[#173D32] bg-[#173D32]/12 text-[#173D32]",
    idleClass: "border-[#E1E7E3] bg-[#F4F7F5] text-[#18231F] hover:border-[#173D32]/40",
  },
  {
    key: "comeback",
    label: "COMEBACK!",
    icon: TrendingUp,
    activeClass: "border-[#087F5B] bg-[#087F5B]/15 text-[#087F5B]",
    idleClass: "border-[#E1E7E3] bg-[#F4F7F5] text-[#087F5B] hover:border-[#087F5B]/40",
  },
];

function computeCricketMomentum(state: EngineMatchState | null): {
  score: number;
  label: string;
  detail: string;
} {
  if (!state || state.events.length === 0) {
    return {
      score: 50,
      label: "Balanced",
      detail: "Momentum updates strictly from released match deliveries.",
    };
  }
  const recent = state.events.slice(0, 12);
  let runs = 0;
  let boundaries = 0;
  let wickets = 0;
  let dots = 0;
  for (const e of recent) {
    runs += e.runsOffBat + e.extras;
    if (e.runsOffBat === 4 || e.runsOffBat === 6) boundaries += 1;
    if (e.isWicket) wickets += 1;
    if (e.outcome === "dot") dots += 1;
  }
  const raw = 50 + (runs - 12) * 2.1 + boundaries * 5 - wickets * 16 - dots * 1.5;
  const score = Math.max(5, Math.min(98, Math.round(raw)));
  const label =
    score >= 70 ? "Batting surge" : score <= 35 ? "Bowling pressure" : "Balanced contest";
  return {
    score,
    label,
    detail: `Last ${recent.length} deliveries: ${runs} runs, ${boundaries} boundary${boundaries === 1 ? "" : "ies"}, ${wickets} wicket${wickets === 1 ? "" : "s"}.`,
  };
}

export function MatchPulseWidget({
  matchId,
  matchState,
  isDemo = false,
  compact = false,
}: {
  matchId: string;
  matchState: EngineMatchState | null;
  isDemo?: boolean;
  compact?: boolean;
}) {
  const reduce = useReducedMotion();
  const [pulse, setPulse] = useState<MatchPulseResponse | null>(null);
  const [sendingKey, setSendingKey] = useState<ReactionKey | null>(null);
  const [lastBurst, setLastBurst] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadPulse = useCallback(async () => {
    try {
      const res = await hackathonApi.pulse(matchId);
      setPulse(res);
    } catch {
      // Leave null quietly; UI falls back cleanly to 0 recorded reactions without fabricating counts
    }
  }, [matchId]);

  useEffect(() => {
    void loadPulse();
    const timer = window.setInterval(() => {
      void loadPulse();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [loadPulse]);

  const sendReaction = async (key: ReactionKey, label: string) => {
    setSendingKey(key);
    setErrorMsg(null);
    try {
      const res = await hackathonApi.sendReaction(matchId, key);
      setPulse(res);
      setLastBurst(label);
      window.setTimeout(() => setLastBurst((cur) => (cur === label ? null : cur)), 1400);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not record reaction right now.");
    } finally {
      setSendingKey(null);
    }
  };

  const counts = useMemo<Record<ReactionKey, number>>(
    () =>
      pulse?.counts ?? {
        six: 0,
        four: 0,
        wicket: 0,
        amazing: 0,
        pressure: 0,
        comeback: 0,
      },
    [pulse?.counts],
  );
  const totalReactions = pulse?.totalReactions ?? 0;

  const momentum = useMemo(() => computeCricketMomentum(matchState), [matchState]);

  const sentiment = useMemo(() => {
    const attacking = (counts.six ?? 0) + (counts.four ?? 0) + (counts.amazing ?? 0);
    const tense = (counts.wicket ?? 0) + (counts.pressure ?? 0) + (counts.comeback ?? 0);
    const sum = attacking + tense;
    if (sum === 0) {
      return {
        attackingPct: 50,
        tensePct: 50,
        summary: "No reactions recorded yet — be the first to tap below.",
      };
    }
    const attackingPct = Math.round((attacking / sum) * 100);
    return {
      attackingPct,
      tensePct: 100 - attackingPct,
      summary: `${attackingPct}% hype · ${100 - attackingPct}% pressure/wicket (${totalReactions} recorded)`,
    };
  }, [counts, totalReactions]);

  return (
    <div className="rounded-2xl border border-[#E1E7E3] bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="inline-flex items-center gap-2 font-display text-xl font-extrabold text-[#18231F]">
              <Activity className="size-4 text-[#087F5B]" /> Match Pulse &amp; Tap Your Reaction
            </h3>
            <span className="rounded-full border border-[#E1E7E3] bg-[#F4F7F5] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#68756F]">
              {isDemo ? "Simulated demo reactions" : "Live recorded reactions"}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#68756F]">
            Cricket momentum (from match deliveries) is tracked separately from recorded fan
            reactions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {lastBurst ? (
            <motion.span
              key={lastBurst}
              initial={reduce ? { opacity: 1 } : { opacity: 0, scale: 0.85, y: 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              className="rounded-full border border-[#087F5B]/30 bg-[#087F5B]/10 px-2.5 py-1 text-xs font-bold text-[#087F5B]"
            >
              +1 {lastBurst}
            </motion.span>
          ) : null}
          <span className="inline-flex items-center gap-1 rounded-full border border-[#E1E7E3] bg-[#F4F7F5] px-3 py-1 text-xs font-bold tabular-nums text-[#173D32]">
            {totalReactions.toLocaleString("en-US")} taps
          </span>
        </div>
      </div>

      {/* Reaction Buttons */}
      <div
        className={cn(
          "mt-4 grid gap-2.5",
          compact ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6",
        )}
      >
        {REACTION_CATEGORIES.map((item) => {
          const Icon = item.icon;
          const count = counts[item.key] ?? 0;
          const isSending = sendingKey === item.key;
          return (
            <motion.button
              key={item.key}
              type="button"
              whileTap={reduce ? undefined : { scale: 0.94 }}
              disabled={isSending}
              onClick={() => void sendReaction(item.key, item.label)}
              className={cn(
                "flex flex-col items-center justify-center gap-1.5 rounded-xl border px-3 py-3 text-center transition-colors disabled:opacity-60",
                isSending ? item.activeClass : item.idleClass,
              )}
              aria-label={`Send ${item.label} reaction (${count} recorded)`}
            >
              <Icon className="size-4" />
              <span className="text-[11px] font-extrabold tracking-wide">{item.label}</span>
              <span className="font-display text-lg font-extrabold leading-none tabular-nums">
                {count.toLocaleString("en-US")}
              </span>
            </motion.button>
          );
        })}
      </div>

      {errorMsg ? <p className="mt-2 text-xs font-medium text-[#C83C49]">{errorMsg}</p> : null}

      {/* Separated Cricket Momentum vs Fan Sentiment */}
      <div className="mt-4 grid gap-4 border-t border-[#E1E7E3] pt-4 md:grid-cols-2">
        <div>
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-[#18231F]">Cricket Momentum (deliveries)</span>
            <span className="tabular-nums text-[#087F5B]">
              {momentum.label} · {momentum.score}/100
            </span>
          </div>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[#F4F7F5]">
            <motion.div
              className="h-full rounded-full bg-[#087F5B]"
              animate={{ width: `${momentum.score}%` }}
              transition={{ duration: reduce ? 0 : 0.4 }}
            />
          </div>
          <p className="mt-1 text-[11px] text-[#68756F]">{momentum.detail}</p>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-[#18231F]">Fan Sentiment (recorded taps)</span>
            <span className="tabular-nums text-[#173D32]">
              {totalReactions === 0
                ? "0 recorded"
                : `${sentiment.attackingPct}% / ${sentiment.tensePct}%`}
            </span>
          </div>
          <div className="mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-[#F4F7F5]">
            {totalReactions === 0 ? (
              <div className="h-full w-full bg-[#E1E7E3]" />
            ) : (
              <>
                <motion.div
                  className="h-full bg-[#087F5B]"
                  animate={{ width: `${sentiment.attackingPct}%` }}
                  transition={{ duration: reduce ? 0 : 0.4 }}
                />
                <motion.div
                  className="h-full bg-[#C83C49]"
                  animate={{ width: `${sentiment.tensePct}%` }}
                  transition={{ duration: reduce ? 0 : 0.4 }}
                />
              </>
            )}
          </div>
          <p className="mt-1 text-[11px] text-[#68756F]">{sentiment.summary}</p>
        </div>
      </div>
    </div>
  );
}
