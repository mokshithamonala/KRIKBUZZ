import { Link } from "@tanstack/react-router";
import { ArrowUpRight, CalendarClock, Eye, MapPin, Shield } from "lucide-react";
import { motion } from "framer-motion";

import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { teams, type MatchSummary, type TeamCode } from "@/lib/demo-data";
import { DemoBadge, LiveBadge } from "./primitives";
import { TeamCrest } from "./TeamCrest";

function TeamRow({
  code,
  score,
  overs,
  masked,
}: {
  code: TeamCode;
  score?: string;
  overs?: string;
  masked?: boolean;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <TeamCrest code={code} size="sm" />
        <span className="truncate font-semibold">{teams[code].name}</span>
      </div>
      {masked ? (
        <span className="rounded-md bg-gold/15 px-2 py-0.5 text-xs font-semibold text-gold">
          Hidden
        </span>
      ) : score ? (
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
  const { preferences, manualRevealedIds, revealMatch } = useKrikbuzz();
  const isLive = match.status === "live";
  const isResult = match.status === "result";
  const shouldMask =
    preferences.spoiler.enabled &&
    !manualRevealedIds.has(match.id) &&
    ((isLive && preferences.spoiler.hideLiveScores) ||
      (isResult && preferences.spoiler.hideResults));

  return (
    <motion.article
      whileHover={{ y: -4 }}
      transition={{ type: "spring", stiffness: 300, damping: 24 }}
      className="glass group relative flex h-full flex-col overflow-hidden rounded-2xl p-5"
    >
      {isLive ? <span className="absolute inset-x-0 top-0 h-0.5 bg-brand" /> : null}
      <header className="mb-4 flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-xs uppercase tracking-wider text-muted-foreground">
          {match.series}
        </p>
        {shouldMask ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wider text-gold">
            <Shield className="size-3" />
            Protected
          </span>
        ) : isLive ? (
          <LiveBadge className="shrink-0" />
        ) : (
          <DemoBadge className="shrink-0" />
        )}
      </header>

      <div className="space-y-3">
        <TeamRow
          code={match.home}
          {...scoreProps(match.homeScore, match.homeOvers)}
          masked={shouldMask}
        />
        <TeamRow
          code={match.away}
          {...scoreProps(match.awayScore, match.awayOvers)}
          masked={shouldMask}
        />
      </div>

      {shouldMask ? (
        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-gold/10 px-3 py-2 text-xs text-gold">
          <span>Score & result hidden by Spoiler Shield.</span>
          <button
            type="button"
            onClick={() => revealMatch(match.id)}
            className="inline-flex shrink-0 items-center gap-1 font-semibold underline"
          >
            <Eye className="size-3.5" />
            Reveal
          </button>
        </div>
      ) : (
        <p className={isLive ? "mt-4 text-sm font-medium text-pitch" : "mt-4 text-sm font-medium"}>
          {match.note}
        </p>
      )}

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
            to="/match-centre/$matchId"
            params={{ matchId: match.id }}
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
