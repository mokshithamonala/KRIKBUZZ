import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { ArrowRight, Play, Radio, Sparkles } from "lucide-react";

import ground from "@/assets/stadium-ground.png.asset.json";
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
import { featured, liveMatches, recentMatches, teams, upcomingMatches } from "@/lib/demo-data";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "KRIKBUZZ LIVE | Never Miss a Ball. Understand Every Moment." },
      {
        name: "description",
        content:
          "KRIKBUZZ LIVE brings the stadium to your screen: scoreboards, match centre, AI answers, MultiCam, Ball Vision and fan experiences in one place.",
      },
      { property: "og:title", content: "KRIKBUZZ LIVE | Never Miss a Ball" },
      {
        property: "og:description",
        content: "An intelligent cricket experience platform. Explore the match centre and eight fan experiences.",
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

function Hero() {
  return (
    <section className="relative isolate overflow-hidden">
      <img
        src={ground.url}
        alt="A packed cricket stadium under floodlights at night"
        fetchPriority="high"
        className="absolute inset-0 -z-20 size-full object-cover"
      />
      <div className="absolute inset-0 -z-10 bg-linear-to-b from-background/70 via-background/55 to-background" />
      <div className="absolute inset-0 -z-10 bg-linear-to-r from-background/90 via-background/40 to-transparent" />
      <div className="floodlight -z-10 left-[15%] top-0 size-72 bg-primary/40" />
      <div className="floodlight -z-10 right-[10%] top-10 size-80 bg-pitch/25 [animation-delay:-4s]" />

      <div className="shell grid gap-10 pb-16 pt-14 sm:pt-20 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-center lg:pb-28 lg:pt-28">
        <div>
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="glass mb-6 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em]"
          >
            <Sparkles className="size-3.5 text-gold" />
            The intelligent cricket experience
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="font-display text-6xl font-bold uppercase leading-[0.92] tracking-wide sm:text-7xl lg:text-8xl"
          >
            Never miss a ball.
            <span className="block text-brand">Understand every moment.</span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2 }}
            className="mt-6 max-w-xl text-lg text-muted-foreground"
          >
            Scores, camera angles, ball tracking and answers to every question you shout at the
            screen. All in one seat, right behind the bowler&apos;s arm.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.3 }}
            className="mt-8 flex flex-wrap gap-3"
          >
            <Button asChild variant="hero" size="xl">
              <Link to="/match-centre">
                <Radio />
                Enter Match Centre
              </Link>
            </Button>
            <Button asChild variant="glass" size="xl">
              <Link to="/experiences">
                Explore experiences
                <ArrowRight />
              </Link>
            </Button>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 30 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="glass relative rounded-3xl p-5 sm:p-6"
        >
          <div className="mb-5 flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-xs uppercase tracking-wider text-muted-foreground">
              {featured.series}
            </p>
            <LiveBadge className="shrink-0" />
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center">
            <div className="flex flex-col items-center gap-2">
              <TeamCrest code={featured.batting} size="lg" />
              <p className="text-sm font-semibold">{teams[featured.batting].name}</p>
            </div>
            <div>
              <p className="font-display text-6xl font-bold leading-none sm:text-7xl">
                <AnimatedNumber value={featured.runs} />
                <span className="text-muted-foreground">/{featured.wickets}</span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{featured.overs} overs</p>
            </div>
            <div className="flex flex-col items-center gap-2">
              <TeamCrest code={featured.bowling} size="lg" />
              <p className="text-sm font-semibold">{teams[featured.bowling].name}</p>
            </div>
          </div>
          <p className="mt-5 rounded-xl bg-pitch/10 px-4 py-2.5 text-center text-sm font-semibold text-pitch">
            Need {featured.need.runs} runs from {featured.need.balls} balls
          </p>
          <div className="mt-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <span className="mr-1 text-xs uppercase tracking-wider text-muted-foreground">This over</span>
              {featured.thisOver.map((b, i) => (
                <BallChip key={i} value={b} />
              ))}
            </div>
            <Link to="/match-centre" className="text-sm font-semibold text-primary hover:text-primary-glow">
              Full scorecard
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

function Index() {
  return (
    <>
      <Hero />

      <section className="shell py-14 sm:py-20">
        <SectionHeading
          eyebrow="On now"
          title="Demo matches in play"
          text="A taste of how live games will look. These scorecards use invented sample data."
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

      <section className="relative isolate overflow-hidden py-14 sm:py-20">
        <img
          src={aerial.url}
          alt=""
          loading="lazy"
          className="absolute inset-0 -z-20 size-full object-cover opacity-30"
        />
        <div className="absolute inset-0 -z-10 bg-linear-to-b from-background via-background/70 to-background" />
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
