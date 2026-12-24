import { motion } from "framer-motion";
import { Bot, Clock, Eye, History, MapPin, Shield, Sparkles, Wifi } from "lucide-react";
import { useState } from "react";

import ground from "@/assets/stadium-ground.png.asset.json";
import {
  AnimatedNumber,
  BallChip,
  DemoBadge,
  LiveBadge,
  Reveal,
} from "@/components/site/primitives";
import { TeamCrest } from "@/components/site/TeamCrest";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import {
  adaptCommentaryText,
  commentaryLanguageLabels,
  commentaryStyleLabels,
  firstInningsOversCPC,
  playersCatalog,
} from "@/data/platform-data";
import {
  calculateRequiredRunRate,
  calculateRunRate,
  computePressureBreakdown,
  formatOvers,
  getRemainingInfo,
} from "@/lib/cricket-engine";
import { featured, matchStats, teams } from "@/lib/demo-data";
import { cn } from "@/lib/utils";
import { demoAIService } from "@/services/platform-services";
import type {
  AIResponse,
  CommentaryLanguage,
  CommentaryStyle,
  DeliveryOutcome,
  ExplanationLevel,
} from "@/types/cricket";

export const MATCH_CENTRE_TABS = [
  { id: "live", label: "Live" },
  { id: "scorecard", label: "Scorecard" },
  { id: "commentary", label: "Commentary" },
  { id: "timeline", label: "Ball Timeline" },
  { id: "analytics", label: "Statistics" },
  { id: "players", label: "Players" },
  { id: "partnerships", label: "Partnerships" },
  { id: "fow", label: "Fall of Wickets" },
  { id: "info", label: "Match Info" },
  { id: "ai", label: "AI Insights" },
] as const;

const outcomeColor: Record<DeliveryOutcome, string> = {
  dot: "bg-secondary text-muted-foreground",
  "1": "bg-secondary text-foreground",
  "2": "bg-secondary text-foreground",
  "3": "bg-secondary text-foreground",
  "4": "bg-primary text-primary-foreground",
  "6": "bg-pitch text-pitch-foreground",
  W: "bg-live text-white",
  WD: "bg-gold/25 text-gold border border-gold/40",
  NB: "bg-purple/25 text-purple border border-purple/40",
  B: "bg-secondary text-primary-glow",
  LB: "bg-secondary text-primary-glow",
};

export function MatchCentreView({
  matchId = "m1",
  activeTab,
  onTabChange,
}: {
  matchId?: string;
  activeTab: string;
  onTabChange: (tab: string) => void;
}) {
  const {
    matchState,
    matches,
    preferences,
    updatePreferences,
    manualRevealedIds,
    revealMatch,
    simulateAwayAndMissBalls,
    connectionStatus,
    lastUpdatedAt,
    logAIQuery,
  } = useKrikbuzz();

  const matchMeta = matches.find((m) => m.id === matchId) ?? matches[0]!;
  const bat = teams[matchState.battingTeam];
  const bowl = teams[matchState.bowlingTeam];
  const oversLabel = formatOvers(matchState.legalBalls);
  const crr = calculateRunRate(matchState.totalRuns, matchState.legalBalls);
  const rrr = calculateRequiredRunRate(matchState.target, matchState.totalRuns, matchState.legalBalls, matchState.maxOvers) ?? 0;
  const rem = getRemainingInfo(matchState.target, matchState.totalRuns, matchState.legalBalls, matchState.maxOvers);
  const activePartnership = matchState.partnerships.find((p) => p.active);
  const last12Runs = matchState.events.slice(0, 12).reduce((sum, e) => sum + e.runsOffBat + e.extras, 0);
  const pressure = computePressureBreakdown(
    matchState.target,
    matchState.totalRuns,
    matchState.wickets,
    matchState.legalBalls,
    matchState.maxOvers,
    last12Runs,
    activePartnership?.runs ?? 0,
  );

  // Delay assistant skips newest N deliveries manually
  const delaySteps = Math.min(matchState.events.length - 1, Math.floor(preferences.timelineDelaySeconds / 30));
  const visibleEvents = matchState.events.slice(Math.max(0, delaySteps));

  const isMasked =
    preferences.spoiler.enabled &&
    preferences.spoiler.hideLiveScores &&
    !manualRevealedIds.has(matchId);

  const isEmergency = preferences.connectivityMode === "EMERGENCY";

  const [aiResp, setAiResp] = useState<AIResponse | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  async function runExplainer(
    question: string,
    actionType: NonNullable<Parameters<typeof demoAIService.ask>[0]["actionType"]>,
  ) {
    setAiLoading(true);
    const resp = await demoAIService.ask(
      {
        question,
        matchId: matchState.matchId,
        level: preferences.explanationLevel,
        language: preferences.commentaryLanguage,
        actionType,
      },
      matchState,
    );
    setAiResp(resp);
    logAIQuery({
      id: resp.id,
      question,
      matchId: matchState.matchId,
      status: "answered",
      grounded: resp.grounded,
      latencyMs: resp.latencyMs,
      tokensUsed: 210,
      timestamp: resp.timestamp,
      model: "demo-grounded-engine",
    });
    setAiLoading(false);
  }

  const battersList = Object.values(matchState.batters);
  const bowlersList = Object.values(matchState.bowlers);
  const maxOver = Math.max(15, ...matchState.overTotals, ...firstInningsOversCPC);

  function worm(overs: number[], w: number, h: number, max: number) {
    let total = 0;
    const pts = overs.map((r, i) => {
      total += r;
      return `${(((i + 1) / 20) * w).toFixed(1)},${(h - (total / max) * h).toFixed(1)}`;
    });
    return `M0,${h} L${pts.join(" L")}`;
  }

  // Emergency low-internet text-only scoreboard mode
  if (isEmergency) {
    return (
      <div className="shell py-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold/40 bg-gold/10 px-4 py-2 text-xs text-gold">
          <span>EMERGENCY LOW-INTERNET MODE — Text-only essential scoreboard</span>
          <Button size="sm" variant="ghost" onClick={() => updatePreferences({ connectivityMode: "NORMAL" })}>
            Restore Full Mode
          </Button>
        </div>
        <div className="rounded-xl border bg-card p-5">
          <p className="text-xs text-muted-foreground">{matchMeta.series} · {connectionStatus} · Updated {lastUpdatedAt}</p>
          <p className="mt-2 font-mono text-3xl font-bold">
            {isMasked ? "SCORE HIDDEN" : `${bat.code} ${matchState.totalRuns}/${matchState.wickets} (${oversLabel})`}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {isMasked ? "Reveal in settings" : `Target ${matchState.target ?? "N/A"} · CRR ${crr.toFixed(2)} · RRR ${rrr.toFixed(2)}`}
          </p>
          <div className="mt-4 border-t pt-3 text-sm space-y-1">
            {visibleEvents.slice(0, 6).map((e) => (
              <p key={e.eventId} className="font-mono text-xs">
                {e.overLabel} [{e.outcome}] {isMasked ? "Protected event" : e.commentary}
              </p>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <section className="relative isolate overflow-hidden">
        <img
          src={ground.url}
          alt="A cricket ground under floodlights"
          fetchPriority="high"
          className="absolute inset-0 -z-20 size-full object-cover"
        />
        <div className="absolute inset-0 -z-10 bg-linear-to-b from-background/82 via-background/72 to-background" />
        <div className="floodlight -z-10 right-[20%] top-0 size-80 bg-primary/30" />

        <div className="shell py-8 sm:py-12">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <LiveBadge />
              <DemoBadge label={`Status: ${matchState.status} · Demo`} />
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <MapPin className="size-3.5" />
                {matchMeta.venue}
              </span>
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Wifi className="size-3.5 text-pitch" />
                {connectionStatus} · {lastUpdatedAt}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="glass" size="sm" onClick={simulateAwayAndMissBalls}>
                <History className="size-3.5" />
                Simulate Missed Balls
              </Button>
            </div>
          </div>

          <h1 className="mb-5 font-display text-3xl font-bold uppercase tracking-wide sm:text-4xl">
            {matchMeta.series}
          </h1>

          {isMasked ? (
            <div className="glass flex flex-col items-center rounded-3xl border border-gold/40 p-10 text-center">
              <Shield className="size-10 text-gold" />
              <h2 className="mt-3 font-display text-3xl font-bold uppercase text-gold">Spoiler Shield Active</h2>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                Scores, balls, and commentary are masked so nothing gets spoiled.
              </p>
              <Button variant="hero" size="sm" className="mt-5" onClick={() => revealMatch(matchId)}>
                <Eye className="size-4" />
                Reveal Match Scoreboard
              </Button>
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass rounded-3xl p-5 sm:p-7"
            >
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-center">
                <div>
                  <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
                    <TeamCrest code={bat.code} size="lg" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                        {bat.name} ({matchMeta.format} · Innings {matchState.innings})
                      </p>
                      <p className="font-display text-7xl font-bold leading-none sm:text-8xl">
                        <AnimatedNumber value={matchState.totalRuns} />
                        <span className="text-muted-foreground">/{matchState.wickets}</span>
                        <span className="ml-3 text-2xl font-semibold text-muted-foreground sm:text-3xl">
                          ({oversLabel})
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 opacity-85">
                    <TeamCrest code={bowl.code} size="md" />
                    <p className="truncate">
                      <span className="mr-3 text-sm text-muted-foreground">{bowl.name}</span>
                      <span className="font-display text-3xl font-bold">
                        {featured.firstInnings.runs}/{featured.firstInnings.wickets}
                      </span>
                      <span className="ml-2 text-sm text-muted-foreground">({featured.firstInnings.overs})</span>
                    </p>
                  </div>
                  {rem ? (
                    <p className="mt-4 inline-block rounded-xl bg-pitch/10 px-4 py-2 text-sm font-semibold text-pitch">
                      {bat.name} need {rem.runsNeeded} runs from {rem.ballsRemaining} balls · Toss: {matchMeta.toss}
                    </p>
                  ) : null}
                </div>

                <dl className="grid grid-cols-2 gap-3">
                  {[
                    { label: "Run rate", value: crr, decimals: 2 },
                    { label: "Required rate", value: rrr, decimals: 2 },
                    { label: "Target", value: matchState.target ?? 0, decimals: 0 },
                    { label: "Batting pressure*", value: pressure.battingPressure, decimals: 0, suffix: "/100" },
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

              <div className="mt-6 grid gap-4 border-t pt-5 lg:grid-cols-3">
                <div className="lg:col-span-2">
                  <p className="mb-2 text-[0.65rem] uppercase tracking-widest text-muted-foreground">
                    At the crease · Partnership {activePartnership?.runs ?? 0}({activePartnership?.balls ?? 0}) RR {(activePartnership?.runRate ?? 0).toFixed(2)}
                  </p>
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
                        {[matchState.striker, matchState.nonStriker].map((name) => {
                          const b = matchState.batters[name];
                          if (!b) return null;
                          return (
                            <tr key={name} className="border-t">
                              <td className="py-2 font-semibold">
                                {b.name}
                                {name === matchState.striker ? <span className="ml-1.5 text-pitch">*</span> : null}
                              </td>
                              <td className="py-2 text-right font-display text-xl font-bold tabular-nums">{b.runs}</td>
                              <td className="py-2 text-right tabular-nums">{b.balls}</td>
                              <td className="py-2 text-right tabular-nums">{b.fours}</td>
                              <td className="py-2 text-right tabular-nums">{b.sixes}</td>
                              <td className="py-2 text-right tabular-nums">{b.strikeRate.toFixed(1)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div>
                  <p className="mb-2 text-[0.65rem] uppercase tracking-widest text-muted-foreground">Bowling now</p>
                  {matchState.bowlers[matchState.currentBowler] ? (
                    <>
                      <p className="font-semibold">{matchState.currentBowler}</p>
                      <p className="text-sm text-muted-foreground">
                        {matchState.bowlers[matchState.currentBowler]!.overs}-
                        {matchState.bowlers[matchState.currentBowler]!.maidens}-
                        {matchState.bowlers[matchState.currentBowler]!.runs}-
                        {matchState.bowlers[matchState.currentBowler]!.wickets} · Econ{" "}
                        {matchState.bowlers[matchState.currentBowler]!.economy.toFixed(2)}
                      </p>
                    </>
                  ) : null}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-xs text-muted-foreground">This over</span>
                    {matchState.currentOverBalls.length > 0 ? (
                      matchState.currentOverBalls.map((b, i) => <BallChip key={i} value={b} />)
                    ) : (
                      <span className="text-xs text-muted-foreground">New over ready</span>
                    )}
                  </div>
                  <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                    <Clock className="size-3.5 text-primary-glow" />
                    <span>Delay offset: {preferences.timelineDelaySeconds}s</span>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </section>

      <section className="shell pb-10">
        <Reveal>
          <Tabs value={activeTab} onValueChange={onTabChange}>
            <div className="mb-6 overflow-x-auto pb-1">
              <TabsList className="glass h-auto w-max rounded-full p-1.5">
                {MATCH_CENTRE_TABS.map((t) => (
                  <TabsTrigger
                    key={t.id}
                    value={t.id}
                    className="rounded-full px-3.5 py-2 text-xs font-semibold data-[state=active]:bg-brand data-[state=active]:text-primary-foreground sm:text-sm"
                  >
                    {t.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>

            <TabsContent value="live" className="space-y-5">
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="glass rounded-2xl p-5">
                  <h3 className="mb-3 font-display text-2xl font-bold uppercase">Latest Deliveries</h3>
                  <div className="space-y-2.5">
                    {visibleEvents.slice(0, 5).map((e) => (
                      <div key={e.eventId} className="flex items-start gap-3 rounded-xl bg-background/50 p-3 text-sm">
                        <span className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-full font-display text-base font-bold", outcomeColor[e.outcome])}>
                          {e.outcome === "dot" ? "•" : e.outcome}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold">{e.overLabel} · {e.bowler} to {e.batter}</p>
                          <p className="text-xs text-muted-foreground">
                            {isMasked ? "Hidden by Spoiler Shield" : adaptCommentaryText(e, preferences.commentaryStyle, preferences.commentaryLanguage)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="glass rounded-2xl p-5 space-y-4">
                  <h3 className="font-display text-2xl font-bold uppercase">Match Delay & Style</h3>
                  <div className="space-y-2">
                    <label className="text-xs text-muted-foreground">
                      Manual broadcast delay offset: <strong className="text-foreground">{preferences.timelineDelaySeconds}s</strong> (skips {delaySteps} newest ball(s))
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={180}
                      step={30}
                      value={preferences.timelineDelaySeconds}
                      onChange={(e) => updatePreferences({ timelineDelaySeconds: Number(e.target.value) })}
                      className="w-full accent-[var(--primary)]"
                    />
                    <p className="text-[0.65rem] text-muted-foreground">
                      Manual offset only — does not auto-sync with third-party TV/streams.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="mb-1 text-xs text-muted-foreground">Commentary Style</p>
                      <select
                        value={preferences.commentaryStyle}
                        onChange={(e) => updatePreferences({ commentaryStyle: e.target.value as CommentaryStyle })}
                        className="w-full rounded-lg border bg-background/70 px-2.5 py-2 text-xs"
                      >
                        {(Object.keys(commentaryStyleLabels) as CommentaryStyle[]).map((k) => (
                          <option key={k} value={k}>{commentaryStyleLabels[k]}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <p className="mb-1 text-xs text-muted-foreground">Language Preview</p>
                      <select
                        value={preferences.commentaryLanguage}
                        onChange={(e) => updatePreferences({ commentaryLanguage: e.target.value as CommentaryLanguage })}
                        className="w-full rounded-lg border bg-background/70 px-2.5 py-2 text-xs"
                      >
                        {(Object.keys(commentaryLanguageLabels) as CommentaryLanguage[]).map((k) => (
                          <option key={k} value={k}>{commentaryLanguageLabels[k]}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="rounded-xl bg-primary/10 p-3 text-xs">
                    <p className="font-semibold text-primary-glow">Transparent Pressure Model*</p>
                    <ul className="mt-1.5 space-y-1 text-muted-foreground">
                      {pressure.factors.slice(0, 3).map((f) => (
                        <li key={f}>• {f}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="scorecard">
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                <div className="glass overflow-x-auto rounded-2xl p-5">
                  <h3 className="mb-3 font-display text-2xl font-bold uppercase">{bat.name} batting</h3>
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
                      {battersList.map((b) => (
                        <tr key={b.name} className="border-t">
                          <td className="py-2.5">
                            <span className="font-semibold">{b.name}</span>
                            <span className={cn("block text-xs", !b.isOut ? "text-pitch" : "text-muted-foreground")}>
                              {b.dismissal}
                            </span>
                          </td>
                          <td className="py-2.5 text-right font-display text-xl font-bold tabular-nums">{b.runs}</td>
                          <td className="py-2.5 text-right tabular-nums">{b.balls}</td>
                          <td className="py-2.5 text-right tabular-nums">{b.fours}</td>
                          <td className="py-2.5 text-right tabular-nums">{b.sixes}</td>
                          <td className="py-2.5 text-right tabular-nums">{b.strikeRate.toFixed(1)}</td>
                        </tr>
                      ))}
                      <tr className="border-t text-muted-foreground">
                        <td className="py-2.5">Extras</td>
                        <td className="py-2.5 text-right tabular-nums">{matchState.extras.total}</td>
                        <td colSpan={4} className="py-2.5 text-right text-xs">
                          b {matchState.extras.byes}, lb {matchState.extras.legByes}, w {matchState.extras.wides}, nb {matchState.extras.noBalls}
                        </td>
                      </tr>
                      <tr className="border-t font-semibold">
                        <td className="py-2.5">Total</td>
                        <td className="py-2.5 text-right font-display text-xl tabular-nums">{matchState.totalRuns}</td>
                        <td colSpan={4} className="py-2.5 text-right text-xs text-muted-foreground">
                          {matchState.wickets} wickets, {oversLabel} overs ({matchState.legalBalls} legal balls)
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="glass overflow-x-auto rounded-2xl p-5">
                  <h3 className="mb-3 font-display text-2xl font-bold uppercase">{bowl.name} bowling</h3>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-muted-foreground">
                        <th className="pb-2 font-medium">Bowler</th>
                        <th className="pb-2 text-right font-medium">O</th>
                        <th className="pb-2 text-right font-medium">M</th>
                        <th className="pb-2 text-right font-medium">R</th>
                        <th className="pb-2 text-right font-medium">W</th>
                        <th className="pb-2 text-right font-medium">Econ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bowlersList.map((b) => (
                        <tr key={b.name} className="border-t">
                          <td className="py-2.5 font-semibold">{b.name}</td>
                          <td className="py-2.5 text-right tabular-nums">{b.overs}</td>
                          <td className="py-2.5 text-right tabular-nums">{b.maidens}</td>
                          <td className="py-2.5 text-right tabular-nums">{b.runs}</td>
                          <td className="py-2.5 text-right font-display text-xl font-bold tabular-nums">{b.wickets}</td>
                          <td className="py-2.5 text-right tabular-nums">{b.economy.toFixed(1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="commentary">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>Style: <strong className="text-foreground">{commentaryStyleLabels[preferences.commentaryStyle]}</strong> · Language: <strong className="text-foreground">{commentaryLanguageLabels[preferences.commentaryLanguage]}</strong></span>
                <DemoBadge label="Demo commentary — not official broadcast" />
              </div>
              <ol className="glass divide-y divide-border rounded-2xl">
                {visibleEvents.map((c) => (
                  <li key={c.eventId} className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 p-4 sm:p-5">
                    <div className="flex flex-col items-center gap-1.5">
                      <span className={cn("inline-flex size-10 items-center justify-center rounded-full font-display text-lg font-bold", outcomeColor[c.outcome])}>
                        {c.outcome === "dot" ? "•" : c.outcome}
                      </span>
                      <span className="text-xs tabular-nums text-muted-foreground">{c.overLabel}</span>
                    </div>
                    <div>
                      <p className="font-semibold">{c.bowler} to {c.batter}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {isMasked ? "Protected by Spoiler Shield" : adaptCommentaryText(c, preferences.commentaryStyle, preferences.commentaryLanguage)}
                      </p>
                      <p className="mt-1 text-[0.65rem] text-muted-foreground">Seq #{c.sequence} · {c.speedKmh ?? 138} km/h</p>
                    </div>
                  </li>
                ))}
              </ol>
            </TabsContent>

            <TabsContent value="timeline">
              <div className="glass rounded-2xl p-5">
                <h3 className="mb-1 font-display text-2xl font-bold uppercase">Chronological Ball-by-Ball Timeline</h3>
                <p className="mb-4 text-xs text-muted-foreground">Distinguishes Dot, 1, 2, 3, 4, 6, W, WD, NB, B, LB with sequence numbers.</p>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {visibleEvents.map((e) => (
                    <div key={e.eventId} className="rounded-xl border bg-background/50 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn("inline-flex h-6 min-w-8 items-center justify-center rounded-full px-2 font-bold", outcomeColor[e.outcome])}>
                          {e.outcome}
                        </span>
                        <span className="font-semibold tabular-nums">Over {e.overLabel}</span>
                        <span className="text-muted-foreground">#{e.sequence}</span>
                      </div>
                      <p className="mt-2 font-medium">{e.batter} vs {e.bowler}</p>
                      <p className="mt-0.5 text-muted-foreground">{e.isLegal ? "Legal delivery" : `Extra (${e.extraType})`} · {e.runsOffBat + e.extras} run(s)</p>
                    </div>
                  ))}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="analytics">
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="glass rounded-2xl p-5">
                  <h3 className="mb-1 font-display text-2xl font-bold uppercase">Run chase worm</h3>
                  <svg viewBox="0 0 600 220" className="mt-3 w-full" role="img" aria-label="Run progression">
                    {[0.25, 0.5, 0.75].map((g) => (
                      <line key={g} x1="0" x2={600} y1={220 * g} y2={220 * g} stroke="var(--border)" />
                    ))}
                    <path d={worm(firstInningsOversCPC, 600, 220, 220)} fill="none" stroke="var(--gold)" strokeWidth="2.5" />
                    <path d={worm(matchState.overTotals, 600, 220, 220)} fill="none" stroke="var(--primary-glow)" strokeWidth="3.5" />
                  </svg>
                </div>
                <div className="glass rounded-2xl p-5">
                  <h3 className="mb-1 font-display text-2xl font-bold uppercase">Runs per over</h3>
                  <div className="mt-3 flex h-44 items-end gap-1">
                    {matchState.overTotals.map((r, i) => (
                      <div
                        key={i}
                        className={cn("flex-1 rounded-t-sm", r >= 12 ? "bg-pitch" : "bg-primary")}
                        style={{ height: `${Math.max(8, (r / maxOver) * 100)}%` }}
                        title={`Over ${i + 1}: ${r} runs`}
                      />
                    ))}
                  </div>
                </div>
                <div className="glass rounded-2xl p-5 lg:col-span-2">
                  <h3 className="mb-4 font-display text-2xl font-bold uppercase">Match Statistics</h3>
                  <dl className="space-y-4">
                    {matchStats.map((s) => {
                      const share = (s.a / (s.a + s.b)) * 100;
                      return (
                        <div key={s.label}>
                          <div className="mb-1 flex justify-between text-sm">
                            <span className="font-bold tabular-nums">{s.a}</span>
                            <span className="text-xs uppercase tracking-widest text-muted-foreground">{s.label}</span>
                            <span className="font-bold tabular-nums">{s.b}</span>
                          </div>
                          <div className="flex h-1.5 overflow-hidden rounded-full bg-gold/70">
                            <div className="h-full bg-primary-glow" style={{ width: `${share}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </dl>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="players">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {playersCatalog.map((p) => (
                  <div key={p.id} className="glass rounded-2xl p-4">
                    <div className="flex items-center gap-3">
                      <img src={p.image} alt={p.name} className="size-12 rounded-full border border-primary object-cover" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{p.name}</p>
                        <p className="text-xs text-muted-foreground">{p.role} · {p.team}</p>
                      </div>
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-background/50 p-2"><dt className="text-muted-foreground">Runs</dt><dd className="font-bold">{p.runs}</dd></div>
                      <div className="rounded-lg bg-background/50 p-2"><dt className="text-muted-foreground">SR</dt><dd className="font-bold">{p.strikeRate}</dd></div>
                      <div className="rounded-lg bg-background/50 p-2"><dt className="text-muted-foreground">Wickets</dt><dd className="font-bold">{p.wickets}</dd></div>
                      <div className="rounded-lg bg-background/50 p-2"><dt className="text-muted-foreground">Econ</dt><dd className="font-bold">{p.economy}</dd></div>
                    </dl>
                  </div>
                ))}
              </div>
            </TabsContent>

            <TabsContent value="partnerships">
              <div className="glass space-y-3 rounded-2xl p-5">
                {matchState.partnerships.map((p) => (
                  <div key={`${p.wicketsDown}-${p.batter1}`} className={cn("rounded-xl border p-4", p.active ? "border-pitch/50 bg-pitch/5" : "bg-background/40")}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold">
                        Wicket #{p.wicketsDown + 1}: {p.batter1} ({p.batter1Runs}/{p.batter1Balls}) &amp; {p.batter2} ({p.batter2Runs}/{p.batter2Balls})
                      </p>
                      <span className="font-display text-2xl font-bold text-pitch">
                        {p.runs} <span className="text-xs font-sans font-normal text-muted-foreground">({p.balls}b · RR {p.runRate.toFixed(2)})</span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </TabsContent>

            <TabsContent value="fow">
              <div className="glass overflow-x-auto rounded-2xl p-5">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th className="pb-2">#</th>
                      <th className="pb-2">Score</th>
                      <th className="pb-2">Over</th>
                      <th className="pb-2">Batter</th>
                      <th className="pb-2">Dismissal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matchState.fallOfWickets.map((f) => (
                      <tr key={f.wicketNumber} className="border-t">
                        <td className="py-2.5 font-bold text-live">{f.wicketNumber}</td>
                        <td className="py-2.5 font-display text-xl font-bold">{f.score}</td>
                        <td className="py-2.5 tabular-nums">{f.overLabel}</td>
                        <td className="py-2.5 font-semibold">{f.batter}</td>
                        <td className="py-2.5 text-muted-foreground">{f.dismissal}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </TabsContent>

            <TabsContent value="info">
              <dl className="glass grid gap-4 rounded-2xl p-5 text-sm sm:grid-cols-2">
                <div><dt className="text-xs uppercase text-muted-foreground">Venue</dt><dd className="font-semibold">{matchMeta.venue}, {matchMeta.city}</dd></div>
                <div><dt className="text-xs uppercase text-muted-foreground">Format</dt><dd className="font-semibold">{matchMeta.format} ({matchMeta.maxOvers} overs)</dd></div>
                <div><dt className="text-xs uppercase text-muted-foreground">Toss</dt><dd className="font-semibold">{matchMeta.toss}</dd></div>
                <div><dt className="text-xs uppercase text-muted-foreground">Umpires</dt><dd className="font-semibold">{matchMeta.umpires.join(", ")}</dd></div>
                <div><dt className="text-xs uppercase text-muted-foreground">Pitch Report</dt><dd className="text-muted-foreground">{matchMeta.pitchReport}</dd></div>
                <div><dt className="text-xs uppercase text-muted-foreground">Weather</dt><dd className="text-muted-foreground">{matchMeta.weather}</dd></div>
              </dl>
            </TabsContent>

            <TabsContent value="ai">
              <div className="glass space-y-4 rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 font-display text-2xl font-bold uppercase">
                      <Bot className="size-5 text-primary-glow" />
                      AI Cricket Explainer
                    </h3>
                    <p className="text-xs text-muted-foreground">Grounded in current match state. Never invents scorecard numbers.</p>
                  </div>
                  <div className="flex gap-1 rounded-full bg-background/60 p-1">
                    {(["beginner", "intermediate", "expert"] as ExplanationLevel[]).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => updatePreferences({ explanationLevel: lvl })}
                        className={cn(
                          "rounded-full px-3 py-1 text-xs font-semibold capitalize",
                          preferences.explanationLevel === lvl ? "bg-brand text-primary-foreground" : "text-muted-foreground",
                        )}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="glass" size="sm" onClick={() => void runExplainer("Explain this ball", "explain-ball")}>Explain This Ball</Button>
                  <Button variant="glass" size="sm" onClick={() => void runExplainer("Explain this over", "explain-over")}>Explain This Over</Button>
                  <Button variant="glass" size="sm" onClick={() => void runExplainer("Why has the captain placed three fielders on the leg side?", "explain-field")}>Explain This Field</Button>
                  <Button variant="glass" size="sm" onClick={() => void runExplainer("Explain current partnership", "explain-partnership")}>Explain Partnership</Button>
                  <Button variant="glass" size="sm" onClick={() => void runExplainer("Explain the match situation", "explain-situation")}>Explain Situation</Button>
                  <Button variant="glass" size="sm" onClick={() => void runExplainer("Who is the most economical bowler?", "ask")}>Best Economy?</Button>
                </div>
                {aiLoading ? (
                  <p className="text-sm text-muted-foreground">Checking verified match context...</p>
                ) : aiResp ? (
                  <div className="space-y-3 rounded-2xl border border-primary/30 bg-primary/10 p-4 text-sm">
                    <p className="font-medium leading-relaxed">{aiResp.answer}</p>
                    <div className="text-xs text-muted-foreground">
                      <p className="font-semibold text-pitch">Verified facts:</p>
                      <ul className="mt-1 space-y-0.5">{aiResp.verifiedFacts.map((f) => <li key={f}>• {f}</li>)}</ul>
                    </div>
                    <p className="flex items-center gap-1.5 text-[0.65rem] text-gold">
                      <Sparkles className="size-3" />
                      {aiResp.tacticalInterpretation} · {aiResp.sourceLabel}
                    </p>
                  </div>
                ) : null}
              </div>
            </TabsContent>
          </Tabs>
        </Reveal>
      </section>
    </>
  );
}
