import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Bot,
  Eye,
  Gift,
  History,
  Play,
  Radio,
  Shield,
  Sparkles,
  Trophy,
} from "lucide-react";

import aerial from "@/assets/stadium-aerial.png.asset.json";
import batter from "@/assets/cricket-batter.jpg.asset.json";
import bowler from "@/assets/cricket-bowler.jpg.asset.json";
import stumps from "@/assets/cricket-stumps.jpg.asset.json";
import crowd from "@/assets/cricket-crowd.jpg.asset.json";
import { features } from "@/components/previews/features";
import { MatchCard } from "@/components/site/MatchCard";
import {
  AnimatedNumber,
  BallChip,
  DemoBadge,
  LiveBadge,
  Reveal,
  SectionHeading,
} from "@/components/site/primitives";
import { TeamCrest } from "@/components/site/TeamCrest";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { formatOvers, getRemainingInfo } from "@/lib/cricket-engine";
import { featured, liveMatches, recentMatches, teams, upcomingMatches } from "@/lib/demo-data";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "KRIKBUZZ LIVE | Never Miss a Ball. Understand Every Moment." },
      {
        name: "description",
        content:
          "KRIKBUZZ LIVE brings the stadium to your screen: scoreboards, match centre, Never Miss a Ball catch-up, AI Cricket Explainer, Spoiler Shield, MultiCam, Ball Vision and fan experiences.",
      },
      { property: "og:title", content: "KRIKBUZZ LIVE | Never Miss a Ball" },
      {
        property: "og:description",
        content: "An intelligent cricket experience platform with Never Miss a Ball, AI Explainer, and Spoiler Shield.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const highlights = [
  { title: "Mehra's 29-ball fifty", tag: "Batting", length: "2:14", src: batter.url, alt: "A batter driving through the covers under floodlights" },
  { title: "Sandhu's double strike", tag: "Bowling", length: "1:38", src: bowler.url, alt: "A fast bowler leaping into his delivery stride" },
  { title: "Middle stump out of the ground", tag: "Wicket", length: "0:52", src: stumps.url, alt: "Stumps shattered by a white cricket ball" },
  { title: "Skyline Oval erupts", tag: "Fans", length: "1:05", src: crowd.url, alt: "Fans celebrating in a floodlit stadium" },
];

export function HomeDashboardContent() {
  const {
    matchState,
    preferences,
    manualRevealedIds,
    revealMatch,
    simulateAwayAndMissBalls,
    rewardBalance,
    user,
    chatMessages,
  } = useKrikbuzz();

  const heroMasked =
    preferences.spoiler.enabled &&
    preferences.spoiler.hideLiveScores &&
    !manualRevealedIds.has("m1");
  const rem = getRemainingInfo(matchState.target, matchState.totalRuns, matchState.legalBalls, matchState.maxOvers);
  const emergency = preferences.connectivityMode === "EMERGENCY";

  return (
    <>
      <section className="relative isolate overflow-hidden">
        {!emergency ? (
          <div className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-r from-background/55 via-background/20 to-transparent" />
        ) : null}

        <div className="shell grid gap-10 pb-14 pt-12 sm:pt-16 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-center lg:pb-24 lg:pt-24">
          <div>
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="glass mb-6 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em]"
            >
              <Sparkles className="size-3.5 text-gold" />
              Never Miss a Ball · AI Explainer · Spoiler Shield
            </motion.p>
            <motion.h1
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="font-display text-6xl font-bold uppercase leading-[0.92] tracking-wide sm:text-7xl lg:text-8xl"
            >
              Never miss a ball.
              <span className="block text-brand">Understand every moment.</span>
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.16 }}
              className="mt-6 max-w-xl text-lg text-muted-foreground"
            >
              Live match recovery, grounded AI cricket explanations, Spoiler Shield, tactical
              analytics, predictions, quizzes, and rewards in one intelligent stadium companion.
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.24 }}
              className="mt-8 flex flex-wrap gap-3"
            >
              <Button asChild variant="hero" size="xl">
                <Link to="/match-centre">
                  <Radio />
                  Explore Live Cricket
                </Link>
              </Button>
              <Button variant="glass" size="xl" onClick={simulateAwayAndMissBalls}>
                <History />
                Try Catch-Up
              </Button>
              <Button asChild variant="glass" size="xl">
                <Link to="/ask-ai">
                  <Bot />
                  Ask AI
                </Link>
              </Button>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 28 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="glass relative rounded-3xl p-5 sm:p-6"
          >
            <div className="mb-5 flex items-center justify-between gap-3">
              <p className="min-w-0 truncate text-xs uppercase tracking-wider text-muted-foreground">
                {featured.series}
              </p>
              <LiveBadge className="shrink-0" />
            </div>
            {heroMasked ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-gold/40 bg-gold/10 px-6 py-10 text-center">
                <Shield className="size-8 text-gold" />
                <p className="mt-3 font-display text-2xl font-bold uppercase text-gold">Spoiler Shield Active</p>
                <p className="mt-1 text-sm text-muted-foreground">Live score & status are protected.</p>
                <Button variant="glass" size="sm" className="mt-4" onClick={() => revealMatch("m1")}>
                  <Eye className="size-4" />
                  Reveal Score
                </Button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center">
                  <div className="flex flex-col items-center gap-2">
                    <TeamCrest code={matchState.battingTeam} size="lg" />
                    <p className="text-sm font-semibold">{teams[matchState.battingTeam].name}</p>
                  </div>
                  <div>
                    <p className="font-display text-6xl font-bold leading-none sm:text-7xl">
                      <AnimatedNumber value={matchState.totalRuns} />
                      <span className="text-muted-foreground">/{matchState.wickets}</span>
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {formatOvers(matchState.legalBalls)} overs
                    </p>
                  </div>
                  <div className="flex flex-col items-center gap-2">
                    <TeamCrest code={matchState.bowlingTeam} size="lg" />
                    <p className="text-sm font-semibold">{teams[matchState.bowlingTeam].name}</p>
                  </div>
                </div>
                {rem ? (
                  <p className="mt-5 rounded-xl bg-pitch/10 px-4 py-2.5 text-center text-sm font-semibold text-pitch">
                    Need {rem.runsNeeded} runs from {rem.ballsRemaining} balls
                  </p>
                ) : null}
                <div className="mt-4 flex items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-xs uppercase tracking-wider text-muted-foreground">This over</span>
                    {matchState.currentOverBalls.map((b, i) => (
                      <BallChip key={i} value={b} />
                    ))}
                  </div>
                  <Link to="/match-centre" className="shrink-0 text-sm font-semibold text-primary hover:text-primary-glow">
                    Full scorecard
                  </Link>
                </div>
              </>
            )}
          </motion.div>
        </div>
      </section>

      {/* Personalized Signature Strip */}
      <section className="shell -mt-4 pb-10">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="glass rounded-2xl p-5">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-pitch">
              <History className="size-4" />
              Signature 1 · Continuity
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold uppercase">Never Miss a Ball</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Simulate going offline or missing deliveries. Reconnect safely with ordered replay & AI recap.
            </p>
            <Button variant="glass" size="sm" className="mt-4" onClick={simulateAwayAndMissBalls}>
              Launch Catch-Up Demo
            </Button>
          </div>
          <div className="glass rounded-2xl p-5">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary-glow">
              <Bot className="size-4" />
              Signature 2 · Intelligence
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold uppercase">AI Cricket Explainer</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Ask why fields moved, who dominates matchups, or explain any rule at Beginner to Expert level.
            </p>
            <Button asChild variant="glass" size="sm" className="mt-4">
              <Link to="/ask-ai">Open Krikbuzz AI</Link>
            </Button>
          </div>
          <div className="glass rounded-2xl p-5">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-gold">
              <Shield className="size-4" />
              Signature 3 · Control
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold uppercase">Spoiler Shield & Mode</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Mask scores across the whole app or switch to Data Saver / Emergency text-only scoreboard.
            </p>
            <Button asChild variant="glass" size="sm" className="mt-4">
              <Link to="/settings">Configure Preferences</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Personalized Fan Hub Snapshot */}
      <section className="shell pb-12">
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="glass rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold uppercase">Your Fan Pulse</h3>
              <Link to="/rewards" className="text-xs font-semibold text-primary hover:underline">Wallet</Link>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              Level: <span className="font-semibold text-gold">{user.level}</span> · Streak: <span className="font-semibold text-pitch">{user.winningStreak}</span>
            </p>
            <div className="mt-3 flex items-center gap-3 rounded-xl bg-background/50 p-3">
              <Gift className="size-6 text-gold" />
              <div>
                <p className="font-display text-3xl font-bold leading-none tabular-nums">{rewardBalance.toLocaleString("en-US")}</p>
                <p className="text-xs text-muted-foreground">Demo Reward Points</p>
              </div>
            </div>
          </div>

          <div className="glass rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold uppercase">Favourites</h3>
              <Link to="/profile" className="text-xs font-semibold text-primary hover:underline">Edit</Link>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {user.favouriteTeams.map((code) => (
                <span key={code} className="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-xs font-semibold">
                  <TeamCrest code={code} size="sm" />
                  {teams[code].name}
                </span>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Players: <span className="text-foreground">{user.favouritePlayers.join(", ")}</span>
            </p>
          </div>

          <div className="glass rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold uppercase">Trending Chat</h3>
              <Link to="/community" className="text-xs font-semibold text-primary hover:underline">Join room</Link>
            </div>
            <p className="mt-3 text-sm text-muted-foreground line-clamp-2">
              &ldquo;{chatMessages[chatMessages.length - 1]?.text}&rdquo;
            </p>
            <p className="mt-2 flex items-center gap-2 text-xs text-pitch">
              <Trophy className="size-3.5" />
              Over 19 prediction open — earn up to 10 pts
            </p>
          </div>
        </div>
      </section>

      <section className="shell py-8 sm:py-14">
        <SectionHeading
          eyebrow="On now"
          title="Demo matches in play"
          text="A taste of how live games look. These scorecards use invented sample data."
          action={<DemoBadge />}
        />
        <div className="grid gap-5 md:grid-cols-2">
          {liveMatches.map((m, i) => (
            <Reveal key={m.id} delay={i * 0.08}>
              <MatchCard match={m} />
            </Reveal>
          ))}
        </div>
      </section>

      <section className="shell grid gap-14 pb-14 sm:pb-20 lg:grid-cols-2 lg:gap-8">
        <div>
          <SectionHeading eyebrow="Coming up" title="Upcoming" />
          <div className="grid gap-4">
            {upcomingMatches.map((m, i) => (
              <Reveal key={m.id} delay={i * 0.06}>
                <MatchCard match={m} />
              </Reveal>
            ))}
          </div>
        </div>
        <div>
          <SectionHeading eyebrow="Final scores" title="Recent results" />
          <div className="grid gap-4">
            {recentMatches.map((m, i) => (
              <Reveal key={m.id} delay={i * 0.06}>
                <MatchCard match={m} />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {!emergency ? (
        <section className="shell pb-14 sm:pb-20">
          <SectionHeading
            eyebrow="Featured"
            title="Match highlights"
            text="The moments everyone will be talking about tomorrow."
          />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {highlights.map((h, i) => (
              <Reveal key={h.title} delay={i * 0.07}>
                <motion.article
                  whileHover={{ y: -6 }}
                  className="group relative aspect-[4/5] overflow-hidden rounded-2xl border"
                >
                  <img
                    src={h.src}
                    alt={h.alt}
                    loading="lazy"
                    className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover:scale-110"
                  />
                  <div className="absolute inset-0 bg-linear-to-t from-background via-background/30 to-transparent" />
                  <span className="absolute left-4 top-4 rounded-full bg-background/70 px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-widest">
                    {h.tag}
                  </span>
                  <span className="absolute left-1/2 top-1/2 inline-flex size-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-brand text-primary-foreground opacity-90 shadow-glow transition-transform group-hover:scale-110">
                    <Play className="size-5 fill-current" />
                  </span>
                  <div className="absolute inset-x-0 bottom-0 p-4">
                    <h3 className="font-display text-2xl font-bold uppercase leading-tight">{h.title}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{h.length} · Preview only</p>
                  </div>
                </motion.article>
              </Reveal>
            ))}
          </div>
        </section>
      ) : null}

      <section className="relative isolate overflow-hidden py-14 sm:py-20">
        {!emergency ? (
          <>
            <img
              src={aerial.url}
              alt=""
              loading="lazy"
              className="absolute inset-0 -z-20 size-full object-cover opacity-30"
            />
            <div className="absolute inset-0 -z-10 bg-linear-to-b from-background via-background/70 to-background" />
          </>
        ) : null}
        <div className="shell">
          <SectionHeading
            eyebrow="Jump in"
            title="Eight ways to watch"
            text="Pick a seat. Each one opens a working preview you can play with."
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f, i) => (
              <Reveal key={f.id} delay={i * 0.05}>
                <Link
                  to="/experiences"
                  hash={f.id}
                  className="glass group flex h-full flex-col gap-3 rounded-2xl p-5 transition-all hover:-translate-y-1 hover:border-primary/60"
                >
                  <span className="inline-flex size-11 items-center justify-center rounded-xl bg-primary/15 text-primary-glow transition-colors group-hover:bg-brand group-hover:text-primary-foreground">
                    <f.icon className="size-5" />
                  </span>
                  <h3 className="font-display text-2xl font-bold uppercase leading-none">{f.title}</h3>
                  <p className="text-sm text-muted-foreground">{f.text}</p>
                  <span className="mt-auto inline-flex items-center gap-1 pt-2 text-sm font-semibold text-primary">
                    Open preview
                    <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

function Index() {
  return <HomeDashboardContent />;
}
