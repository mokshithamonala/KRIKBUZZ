import { createFileRoute, Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Award,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  Flame,
  HelpCircle,
  Play,
  Radio,
  Shield,
  Target,
  Trophy,
  Tv,
} from "lucide-react";
import { useState } from "react";

import { CollectibleArt, inferCollectibleKind } from "@/components/rewards/CollectibleArt";
import { AnimatedNumber } from "@/components/site/primitives";
import { TeamCrest } from "@/components/site/TeamCrest";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { achievementBadges, leaderboardData } from "@/data/platform-data";
import { formatOvers, getRemainingInfo } from "@/lib/cricket-engine";
import { featured, liveMatches, recentMatches, teams, upcomingMatches } from "@/lib/demo-data";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "KRIKBUZZ LIVE | Never Miss a Ball. Understand Every Moment." },
      {
        name: "description",
        content:
          "Watch authorized cricket streams, follow real-time ball-by-ball scorecards, explore AI match insights, play along with predictions and quizzes, and collect virtual goodies.",
      },
      { property: "og:title", content: "KRIKBUZZ LIVE" },
      {
        property: "og:description",
        content: "Premium cricket streaming, live intelligence, Play Along & virtual collectibles.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function SectionBar({
  title,
  subtitle,
  actionLabel,
  to,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  to?: string;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 className="font-sans text-[1.5rem] font-bold tracking-tight text-foreground sm:text-[1.75rem]">
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        ) : null}
      </div>
      {actionLabel && to ? (
        <Link
          to={to}
          className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-primary transition-colors hover:text-primary-glow"
        >
          {actionLabel}
          <ChevronRight className="size-4" />
        </Link>
      ) : null}
    </div>
  );
}

export function HomeDashboardContent() {
  const {
    matchState,
    preferences,
    manualRevealedIds,
    revealMatch,
    rewardBalance,
    rewards,
    quizzes,
  } = useKrikbuzz();

  const [heroSlide, setHeroSlide] = useState(0);

  const heroMasked =
    preferences.spoiler.enabled &&
    preferences.spoiler.hideLiveScores &&
    !manualRevealedIds.has("m1");

  const bat = teams[matchState.battingTeam];
  const bowl = teams[matchState.bowlingTeam];
  const rem = getRemainingInfo(
    matchState.target,
    matchState.totalRuns,
    matchState.legalBalls,
    matchState.maxOvers,
  );

  const sortedBatters = Object.values(matchState.batters).sort((a, b) => b.runs - a.runs);
  const sortedBowlers = Object.values(matchState.bowlers).sort((a, b) => b.wickets - a.wickets);
  const topBatter = sortedBatters[0];
  const topBowler = sortedBowlers[0];
  const liveQuiz = quizzes.find((q) => q.status === "live") ?? quizzes[0];
  const topThree = leaderboardData.slice(0, 3);
  const unlockedCount = achievementBadges.filter((b) => b.unlocked).length;
  const nextUpcoming = upcomingMatches[0];

  const heroSlides = [
    {
      id: "demo-live",
      badge: "DEMO LIVE",
      badgeTone: "text-live",
      eyebrow: `${featured.series} · ${featured.venue}`,
      title: `${bat.code} vs ${bowl.code}`,
      description: rem
        ? `Interactive Demo Match Centre — ${bat.name} need ${rem.runsNeeded} runs from ${rem.ballsRemaining} balls.`
        : "Follow real-time ball-by-ball updates, scorecard, Match Journey, and Play Along.",
      ctaLabel: "Open Demo Match",
      ctaTo: "/match-centre" as const,
      ctaSearch: { mode: "demo" as const, tab: "scorecard" },
      secondaryLabel: "Ball Vision",
      secondaryTo: "/ball-vision" as const,
      image: "/assets/cricket-batter.jpg",
      imageAlt: "Cricket batter playing a drive under floodlights",
    },
    {
      id: "historical-replay",
      badge: "HISTORICAL REPLAY",
      badgeTone: "text-primary-glow",
      eyebrow: "Authorized External YouTube Broadcast",
      title: "ECN T20I Finals Day",
      description:
        "Watch the authorized ECN Continental Cup T20I 2024 Finals Day stream independently inside our Match Centre player.",
      ctaLabel: "Watch Replay",
      ctaTo: "/match-centre" as const,
      ctaSearch: { mode: "replay" as const, tab: "scorecard" },
      secondaryLabel: "MultiCam",
      secondaryTo: "/multicam" as const,
      image: "/assets/stadium-aerial.jpg",
      imageAlt: "Aerial view of illuminated cricket stadium",
    },
    {
      id: "upcoming",
      badge: "UPCOMING",
      badgeTone: "text-gold",
      eyebrow: nextUpcoming ? `${nextUpcoming.series} · ${nextUpcoming.venue}` : "Schedule",
      title: nextUpcoming
        ? `${teams[nextUpcoming.home].code} vs ${teams[nextUpcoming.away].code}`
        : "Full Fixtures",
      description: nextUpcoming
        ? `Scheduled ${nextUpcoming.when ?? "soon"}. Enable Spoiler Shield or check team previews before first ball.`
        : "Explore upcoming fixtures, team matchups, and quiz challenges.",
      ctaLabel: "View Schedule",
      ctaTo: "/live-matches" as const,
      ctaSearch: undefined,
      secondaryLabel: "Play Quizzes",
      secondaryTo: "/quiz-arena" as const,
      image: "/assets/cricket-bowler.jpg",
      imageAlt: "Fast bowler running in under night stadium lights",
    },
  ];

  const activeSlide = heroSlides[heroSlide] ?? heroSlides[0]!;

  function prevSlide() {
    setHeroSlide((s) => (s - 1 + heroSlides.length) % heroSlides.length);
  }
  function nextSlide() {
    setHeroSlide((s) => (s + 1) % heroSlides.length);
  }

  return (
    <div className="pb-16">
      {/* FULL-BLEED CINEMATIC OTT HERO — Seamlessly blended action imagery (no disconnected right-side box) */}
      <section className="relative isolate -mt-[4.25rem] overflow-hidden border-b border-border/60 pt-[4.25rem]">
        {/* Ambient stadium base */}
        <img
          src="/assets/stadium-night.jpg"
          alt="Floodlit cricket stadium at night"
          fetchPriority="high"
          className="absolute inset-0 -z-30 size-full object-cover object-center opacity-35"
        />

        {/* Seamlessly blended right-half slide visual dissolving smoothly into midnight navy */}
        <AnimatePresence mode="wait">
          <motion.img
            key={activeSlide.image}
            src={activeSlide.image}
            alt={activeSlide.imageAlt}
            initial={{ opacity: 0, scale: 1.03 }}
            animate={{ opacity: 0.72, scale: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute inset-y-0 right-0 -z-20 h-full w-full object-cover object-[70%_25%] sm:w-[78%] lg:w-[68%]"
            style={{
              WebkitMaskImage:
                "linear-gradient(to left, rgba(0,0,0,0.95) 38%, rgba(0,0,0,0.45) 70%, transparent 100%)",
              maskImage:
                "linear-gradient(to left, rgba(0,0,0,0.95) 38%, rgba(0,0,0,0.45) 70%, transparent 100%)",
            }}
          />
        </AnimatePresence>

        {/* Measured multi-stop scrims ensuring WCAG AA contrast across left text & bottom edge */}
        <div
          className="absolute inset-0 -z-10 bg-gradient-to-r from-background via-background/85 to-transparent"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 -z-10 bg-gradient-to-t from-background via-background/15 to-background/60"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -top-24 right-0 -z-10 h-72 w-96 rounded-full bg-cyan-500/15 blur-3xl"
          aria-hidden="true"
        />

        <div className="shell flex min-h-[30rem] flex-col justify-between py-10 sm:min-h-[34rem] lg:min-h-[37rem] lg:py-14">
          <div className="flex flex-1 items-center">
            {/* Left Copy & CTAs */}
            <div className="max-w-2xl">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeSlide.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-5"
              >
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold tracking-wider sm:text-[0.8125rem]">
                  <span className={cn("inline-flex items-center gap-2 uppercase", activeSlide.badgeTone)}>
                    {activeSlide.id === "demo-live" ? (
                      <span className="live-dot" aria-hidden="true" />
                    ) : null}
                    {activeSlide.badge}
                  </span>
                  <span className="text-muted-foreground" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-medium text-foreground/85">{activeSlide.eyebrow}</span>
                </div>

                {activeSlide.id === "demo-live" ? (
                  <div className="flex flex-wrap items-center gap-4">
                    <TeamCrest code={bat.code} size="md" />
                    <h1 className="font-score text-5xl font-bold tracking-wide text-foreground sm:text-6xl lg:text-[4.5rem] lg:leading-none">
                      {activeSlide.title}
                    </h1>
                    <TeamCrest code={bowl.code} size="md" />
                  </div>
                ) : (
                  <h1 className="font-sans text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl lg:text-[3.75rem] lg:leading-[1.06]">
                    {activeSlide.title}
                  </h1>
                )}

                {activeSlide.id === "demo-live" ? (
                  heroMasked ? (
                    <div className="inline-flex items-center gap-3 text-sm font-medium text-gold">
                      <Shield className="size-4" />
                      <span>Score hidden by Spoiler Shield</span>
                      <button
                        type="button"
                        onClick={() => revealMatch("m1")}
                        className="inline-flex items-center gap-1 font-semibold underline hover:text-foreground"
                      >
                        <Eye className="size-3.5" /> Reveal
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2 tabular-nums">
                      <p className="font-score text-3xl font-bold text-foreground sm:text-4xl">
                        {bat.name}{" "}
                        <span className="text-primary-glow">
                          <AnimatedNumber value={matchState.totalRuns} />/{matchState.wickets}
                        </span>{" "}
                        <span className="font-sans text-lg font-medium text-muted-foreground sm:text-xl">
                          ({formatOvers(matchState.legalBalls)} ov)
                        </span>
                      </p>
                      <p className="max-w-xl text-base text-foreground/85">
                        {activeSlide.description}
                      </p>
                    </div>
                  )
                ) : (
                  <p className="max-w-xl text-base leading-relaxed text-foreground/85 sm:text-lg">
                    {activeSlide.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Button asChild size="lg" className="h-12 px-7 text-[0.9375rem] font-semibold">
                    {activeSlide.ctaTo === "/match-centre" && activeSlide.ctaSearch ? (
                      <Link to="/match-centre" search={activeSlide.ctaSearch}>
                        <Play className="size-4 fill-current" />
                        {activeSlide.ctaLabel}
                      </Link>
                    ) : (
                      <Link to="/live-matches">
                        <Play className="size-4 fill-current" />
                        {activeSlide.ctaLabel}
                      </Link>
                    )}
                  </Button>
                  <Button asChild variant="glass" size="lg" className="h-12 px-6 text-[0.9375rem]">
                    <Link to={activeSlide.secondaryTo}>
                      <Radio className="size-4" />
                      {activeSlide.secondaryLabel}
                    </Link>
                  </Button>
                </div>

                {activeSlide.id === "demo-live" && !heroMasked ? (
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <span className="mr-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      This Over
                    </span>
                    {matchState.currentOverBalls.slice(-6).map((b, i) => (
                      <span
                        key={`${matchState.legalBalls}-${i}-${b}`}
                        className={cn(
                          "inline-flex size-7 items-center justify-center rounded-full border text-xs font-bold tabular-nums",
                          b === "W"
                            ? "border-live bg-live text-white"
                            : b === "6"
                              ? "border-pitch bg-pitch text-pitch-foreground"
                              : b === "4"
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-white/20 bg-surface-elevated text-foreground",
                        )}
                      >
                        {b === "dot" ? "·" : b}
                      </span>
                    ))}
                  </div>
                ) : null}
              </motion.div>
            </AnimatePresence>
            </div>
          </div>

          {/* Hero Carousel Controls */}
          <div className="mt-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2" role="tablist" aria-label="Featured slides">
              {heroSlides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === heroSlide}
                  aria-label={`Show ${s.title}`}
                  onClick={() => setHeroSlide(idx)}
                  className={cn(
                    "h-1.5 rounded-full transition-all",
                    idx === heroSlide
                      ? "w-8 bg-primary"
                      : "w-2 bg-white/30 hover:bg-white/55",
                  )}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={prevSlide}
                aria-label="Previous featured item"
                className="inline-flex size-9 items-center justify-center rounded-full border border-white/15 bg-background/50 text-foreground transition-colors hover:border-primary hover:bg-surface-elevated"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                onClick={nextSlide}
                aria-label="Next featured item"
                className="inline-flex size-9 items-center justify-center rounded-full border border-white/15 bg-background/50 text-foreground transition-colors hover:border-primary hover:bg-surface-elevated"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* MAIN FLUID CONTENT AREA — Clean Solid Midnight-Navy Canvas */}
      <div className="shell space-y-14 pt-12">
        {/* 1. LIVE NOW */}
        <section>
          <SectionBar
            title="Live Now"
            subtitle="Interactive demo matches with live ball-by-ball engine and Play Along."
            actionLabel="All Matches"
            to="/live-matches"
          />
          <div className="grid gap-5 md:grid-cols-2">
            {liveMatches.map((m, idx) => (
              <motion.article
                key={m.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
                className="ott-panel group flex flex-col justify-between rounded-2xl p-6 transition-colors hover:border-primary/50"
              >
                <div className="flex items-center justify-between gap-3 text-[0.8125rem]">
                  <span className="truncate text-muted-foreground">{m.series}</span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-live">
                    <span className="live-dot" aria-hidden="true" />
                    Demo Live
                  </span>
                </div>

                <div className="mt-5 space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-3 text-base font-semibold">
                      <TeamCrest code={m.home} size="sm" />
                      {teams[m.home].name}
                    </span>
                    <span className="font-score text-3xl font-bold tabular-nums">
                      {heroMasked && m.id === "m1" ? "—" : m.homeScore}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-3 text-base font-semibold">
                      <TeamCrest code={m.away} size="sm" />
                      {teams[m.away].name}
                    </span>
                    <span className="font-score text-3xl font-bold tabular-nums">
                      {heroMasked && m.id === "m1" ? "—" : m.awayScore}
                    </span>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-border/70 pt-4 text-sm">
                  <span className="font-medium text-pitch">
                    {heroMasked && m.id === "m1" ? "Score protected" : m.note}
                  </span>
                  <Link
                    to="/match-centre/$matchId"
                    params={{ matchId: m.id }}
                    className="inline-flex items-center gap-1.5 font-semibold text-primary transition-transform group-hover:translate-x-0.5"
                  >
                    Enter Match Centre <ArrowRight className="size-4" />
                  </Link>
                </div>
              </motion.article>
            ))}
          </div>
        </section>

        {/* 2. AUTHORIZED STREAM / HISTORICAL REPLAY (Honest, Zero Fabricated Clips) */}
        <section>
          <SectionBar
            title="Watch Experience"
            subtitle="Authorized external video streams kept clearly separated from demo scoring."
            actionLabel="Open MultiCam"
            to="/multicam"
          />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Link
              to="/match-centre"
              search={{ mode: "replay", tab: "scorecard" }}
              className="group relative flex min-h-[16rem] items-end overflow-hidden rounded-2xl border border-border/80 bg-surface"
            >
              <img
                src="/assets/stadium-ground.jpg"
                alt="Night cricket stadium pitch view"
                loading="lazy"
                className="absolute inset-0 size-full object-cover opacity-55 transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-background via-background/65 to-transparent" />
              <div className="relative z-10 flex w-full flex-wrap items-end justify-between gap-4 p-6 sm:p-8">
                <div className="max-w-xl space-y-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary-glow">
                    <Tv className="size-3.5" /> Historical Replay · Authorized YouTube Stream
                  </span>
                  <h3 className="font-sans text-2xl font-bold tracking-tight text-white sm:text-3xl">
                    ECN Continental Cup T20I 2024 Finals Day
                  </h3>
                  <p className="text-sm text-foreground/80">
                    Plays via embedded YouTube player with Watch on YouTube fallback. Independent from Demo Premier League scoring.
                  </p>
                </div>
                <span className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors group-hover:bg-primary-glow">
                  <Play className="size-4 fill-current" />
                  Open Replay
                </span>
              </div>
            </Link>

            <div className="ott-panel flex flex-col justify-between rounded-2xl p-6">
              <div className="space-y-4">
                <h3 className="text-lg font-bold tracking-tight">Match Intelligence Tools</h3>
                <div className="divide-y divide-border/60">
                  <Link
                    to="/match-journey"
                    className="flex items-center justify-between py-3 text-sm font-medium transition-colors hover:text-primary"
                  >
                    <span>Player-Centric Match Journey</span>
                    <ArrowRight className="size-4 text-muted-foreground" />
                  </Link>
                  <Link
                    to="/ball-vision"
                    className="flex items-center justify-between py-3 text-sm font-medium transition-colors hover:text-primary"
                  >
                    <span>Ball Vision & Over Analytics</span>
                    <ArrowRight className="size-4 text-muted-foreground" />
                  </Link>
                  <Link
                    to="/ask-ai"
                    className="flex items-center justify-between py-3 text-sm font-medium transition-colors hover:text-primary"
                  >
                    <span>Grounded Ask Match AI</span>
                    <ArrowRight className="size-4 text-muted-foreground" />
                  </Link>
                  <a
                    href="https://www.youtube.com/watch?v=Ov7tofbFSi8"
                    target="_blank"
                    rel="noreferrer noopener"
                    className="flex items-center justify-between py-3 text-sm font-medium transition-colors hover:text-primary"
                  >
                    <span>Open ECN Stream on YouTube</span>
                    <ExternalLink className="size-4 text-muted-foreground" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. PLAYER SPOTLIGHT (Inspired by reference blue spotlight analytics banner) */}
        <section>
          <SectionBar
            title="Player Spotlight"
            subtitle={`Current leaders in ${featured.series} (Demo Live)`}
            actionLabel="Open Ball Vision"
            to="/ball-vision"
          />
          <div className="relative isolate overflow-hidden rounded-2xl border border-cyan-400/25 bg-[#061325] p-6 text-white shadow-xl sm:p-9">
            <img
              src="/assets/cricket-batter.jpg"
              alt="Batter action spotlight"
              loading="lazy"
              className="pointer-events-none absolute inset-y-0 right-0 -z-20 h-full w-full object-cover object-[70%_20%] opacity-55 sm:w-[68%]"
              style={{
                WebkitMaskImage:
                  "linear-gradient(to left, rgba(0,0,0,0.92) 32%, rgba(0,0,0,0.35) 68%, transparent 100%)",
                maskImage:
                  "linear-gradient(to left, rgba(0,0,0,0.92) 32%, rgba(0,0,0,0.35) 68%, transparent 100%)",
              }}
            />
            <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#061325] via-[#061325]/88 to-transparent" />
            <div className="relative max-w-2xl space-y-6">
              <div className="flex flex-wrap items-center gap-3.5">
                <TeamCrest code={bat.code} size="md" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-cyan-300">
                    Top Run Scorer · {bat.name}
                  </p>
                  <h3 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                    {topBatter?.name ?? matchState.striker}
                  </h3>
                  <div className="mt-1.5 h-1 w-24 rounded-full bg-gradient-to-r from-cyan-400 to-lime-400" />
                </div>
              </div>

              {topBatter ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
                  {[
                    { label: "Runs", value: topBatter.runs, accent: "text-lime-300" },
                    { label: "Balls", value: topBatter.balls, accent: "text-white" },
                    { label: "4s / 6s", value: `${topBatter.fours}/${topBatter.sixes}`, accent: "text-cyan-300" },
                    {
                      label: "Strike Rate",
                      value:
                        topBatter.balls > 0
                          ? ((topBatter.runs / topBatter.balls) * 100).toFixed(0)
                          : "0",
                      accent: "text-white",
                    },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-xl border border-cyan-400/25 bg-[#0b1f38]/80 px-4 py-3 backdrop-blur-sm"
                    >
                      <div className="mb-1.5 h-0.5 w-8 rounded-full bg-gradient-to-r from-cyan-400 to-lime-400" />
                      <p className="text-[0.7rem] font-medium uppercase tracking-wider text-slate-300">
                        {stat.label}
                      </p>
                      <p className={cn("font-score text-3xl font-bold leading-tight", stat.accent)}>
                        {stat.value}
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}

              {topBowler ? (
                <div className="inline-flex flex-wrap items-center gap-3 rounded-xl border border-white/15 bg-black/30 px-4 py-2.5 text-sm backdrop-blur-sm">
                  <span className="font-medium text-slate-300">Bowling Leader:</span>
                  <span className="font-bold text-white">{topBowler.name}</span>
                  <span className="font-score text-lg font-bold text-cyan-300">
                    {topBowler.wickets}-{topBowler.runs}
                  </span>
                  <span className="text-slate-300">({formatOvers(topBowler.legalBalls)} ov)</span>
                </div>
              ) : null}
            </div>
          </div>
        </section>

        {/* 4. PLAY ALONG & QUIZ ARENA */}
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="ott-panel flex flex-col justify-between rounded-2xl p-6 sm:p-7">
            <div>
              <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-pitch">
                <Target className="size-4" /> Over Predictions
              </p>
              <h3 className="mt-2 text-2xl font-bold tracking-tight">
                Over {Math.floor(matchState.legalBalls / 6) + 2} Window Open
              </h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Pick the run range before the over begins. Exact prediction awards 10 points; adjacent bucket awards 3 points.
              </p>
            </div>
            <div className="mt-6 grid grid-cols-3 gap-3 text-center font-score text-2xl font-bold tabular-nums">
              <div className="rounded-xl border border-border bg-surface-elevated py-3.5">0–5</div>
              <div className="rounded-xl border border-border bg-surface-elevated py-3.5">6–10</div>
              <div className="rounded-xl border border-border bg-surface-elevated py-3.5">11+</div>
            </div>
            <Button asChild size="lg" className="mt-6 w-full text-sm font-semibold">
              <Link to="/predictions">Make Your Pick</Link>
            </Button>
          </div>

          <div className="ott-panel flex flex-col justify-between rounded-2xl p-6 sm:p-7">
            <div>
              <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gold">
                <HelpCircle className="size-4" /> Quiz Arena
              </p>
              <h3 className="mt-2 text-2xl font-bold tracking-tight">
                {liveQuiz?.title ?? "Daily Cricket Trivia"}
              </h3>
              <p className="mt-2 text-sm text-muted-foreground">
                {liveQuiz
                  ? `${liveQuiz.questions.length} timed questions · Earn XP toward virtual cricket collectibles.`
                  : "Test your knowledge on timed cricket challenges."}
              </p>
            </div>
            <div className="mt-6 rounded-xl border border-border/70 bg-surface-elevated p-4 text-[0.9375rem] font-medium text-foreground/95">
              {liveQuiz?.questions[0]?.prompt ?? "Join the live quiz challenge."}
            </div>
            <Button asChild variant="glass" size="lg" className="mt-6 w-full text-sm font-semibold">
              <Link to="/quiz-arena">Enter Quiz Arena</Link>
            </Button>
          </div>
        </section>

        {/* 5. UPCOMING & RECENTLY COMPLETED (Clean Solid Tables) */}
        <section className="grid gap-8 lg:grid-cols-2">
          <div>
            <SectionBar title="Upcoming Matches" actionLabel="Full Schedule" to="/live-matches" />
            <div className="ott-panel divide-y divide-border/60 rounded-2xl">
              {upcomingMatches.slice(0, 4).map((m) => (
                <Link
                  key={m.id}
                  to="/match-centre/$matchId"
                  params={{ matchId: m.id }}
                  className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-surface-elevated"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <TeamCrest code={m.home} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-[0.9375rem] font-semibold">
                        {teams[m.home].name} vs {teams[m.away].name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {m.series} · {m.venue}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-muted-foreground">
                    {m.when ?? "Scheduled"}
                  </span>
                </Link>
              ))}
            </div>
          </div>

          <div>
            <SectionBar title="Recently Completed" actionLabel="Results" to="/live-matches" />
            <div className="ott-panel divide-y divide-border/60 rounded-2xl">
              {recentMatches.slice(0, 4).map((m) => (
                <Link
                  key={m.id}
                  to="/match-centre/$matchId"
                  params={{ matchId: m.id }}
                  className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-surface-elevated"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <TeamCrest code={m.home} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-[0.9375rem] font-semibold">
                        {teams[m.home].code} vs {teams[m.away].code}
                      </p>
                      <p className="truncate text-xs font-medium text-pitch">{m.note}</p>
                    </div>
                  </div>
                  <span className="shrink-0 font-score text-xl font-bold tabular-nums text-foreground">
                    {m.homeScore}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* 6. VIRTUAL GOODIES (Original SVG Art) + LEADERBOARD */}
        <section className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
          <div className="ott-panel rounded-2xl p-6 sm:p-7">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gold">
                  <Award className="size-4" /> Virtual Goodies
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight">Collectibles & Badges</h2>
              </div>
              <div className="text-right tabular-nums">
                <p className="font-score text-3xl font-bold text-gold">
                  {rewardBalance.toLocaleString("en-US")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {unlockedCount} badges unlocked
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              {rewards.slice(0, 3).map((r) => (
                <Link
                  key={r.id}
                  to="/rewards"
                  className="group flex flex-col gap-3 rounded-xl border border-border/70 bg-background/50 p-3.5 transition-colors hover:border-gold/50"
                >
                  <CollectibleArt kind={inferCollectibleKind(r.name, r.category)} className="h-28" />
                  <div>
                    <p className="truncate text-sm font-semibold text-foreground">{r.name}</p>
                    <p className="mt-0.5 text-xs font-medium tabular-nums text-gold">
                      {r.pointsCost.toLocaleString("en-US")} pts · Virtual
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div className="ott-panel flex flex-col rounded-2xl p-6 sm:p-7">
            <div className="mb-5 flex items-center justify-between gap-2">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                  <Trophy className="size-4" /> Standings
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight">Leaderboard</h2>
              </div>
              <Link to="/leaderboard" className="text-sm font-semibold text-primary hover:underline">
                Full Table
              </Link>
            </div>

            <div className="flex-1 divide-y divide-border/60">
              {topThree.map((entry, idx) => (
                <div key={entry.userId} className="flex items-center justify-between py-3.5">
                  <div className="flex items-center gap-3.5">
                    <span
                      className={cn(
                        "inline-flex size-9 items-center justify-center rounded-full font-score text-base font-bold",
                        idx === 0
                          ? "bg-gold/20 text-gold"
                          : idx === 1
                            ? "bg-silver/20 text-silver"
                            : "bg-bronze/20 text-bronze",
                      )}
                    >
                      {idx + 1}
                    </span>
                    <div>
                      <p className="text-[0.9375rem] font-semibold">{entry.username}</p>
                      <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Flame className="size-3.5 text-gold" /> Streak {entry.streak}
                      </p>
                    </div>
                  </div>
                  <span className="font-score text-2xl font-bold tabular-nums text-foreground">
                    {entry.points.toLocaleString("en-US")}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function Index() {
  return <HomeDashboardContent />;
}
