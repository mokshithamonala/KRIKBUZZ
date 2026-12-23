import { Link } from "@tanstack/react-router";
import { ArrowUpRight, CalendarClock, MapPin } from "lucide-react";
import { motion } from "framer-motion";

import { teams, type MatchSummary, type TeamCode } from "@/lib/demo-data";
import { DemoBadge, LiveBadge } from "./primitives";
import { TeamCrest } from "./TeamCrest";

function TeamRow({ code, score, overs }: { code: TeamCode; score?: string; overs?: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <TeamCrest code={code} size="sm" />
        <span className="truncate font-semibold">{teams[code].name}</span>
      </div>
      {score ? (
        <div className="text-right">
          <span className="font-display text-2xl font-bold tabular-nums">{score}</span>
          {overs ? <span className="ml-1.5 text-xs text-muted-foreground">({overs})</span> : null}
        </div>
      ) : (
        <span className="text-xs text-muted-foreground">Yet to bat</span>
      )}
    </div>
  );
}

export function MatchCard({ match }: { match: MatchSummary }) {
  const isLive = match.status === "live";
  return (
    <motion.article
      whileHover={{ y: -6 }}
      transition={{ type: "spring", stiffness: 300, damping: 22 }}
      className="glass group relative flex h-full flex-col overflow-hidden rounded-2xl p-5"
    >
      {isLive ? <span className="absolute inset-x-0 top-0 h-0.5 bg-brand" /> : null}
      <header className="mb-4 flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-xs uppercase tracking-wider text-muted-foreground">
          {match.series}
        </p>
        {isLive ? <LiveBadge className="shrink-0" /> : <DemoBadge className="shrink-0" />}
      </header>

      <div className="space-y-3">
        <TeamRow code={match.home} {...scoreProps(match.homeScore, match.homeOvers)} />
        <TeamRow code={match.away} {...scoreProps(match.awayScore, match.awayOvers)} />
      </div>

      <p className={isLive ? "mt-4 text-sm font-medium text-pitch" : "mt-4 text-sm font-medium"}>
        {match.note}
      </p>

      <footer className="mt-auto flex items-center justify-between gap-3 pt-4 text-xs text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1.5">
          {match.when ? (
            <CalendarClock className="size-3.5 shrink-0" />
          ) : (
            <MapPin className="size-3.5 shrink-0" />
          )}
          <span className="truncate">{match.when ?? match.venue}</span>
        </span>
        {match.status !== "upcoming" ? (
          <Link
            to="/match-centre"
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary transition-colors hover:text-primary-glow"
          >
            Match Centre
            <ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        ) : (
          <span className="shrink-0">{match.venue}</span>
        )}
      </footer>
    </motion.article>
  );
}

function scoreProps(score?: string, overs?: string) {
  return { ...(score ? { score } : {}), ...(overs ? { overs } : {}) };
}
