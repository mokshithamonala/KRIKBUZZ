import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Flag, Flame, ShieldAlert, Zap } from "lucide-react";
import { useMemo, useState } from "react";

import { cn } from "@/lib/utils";
import type { DeliveryEvent, EngineMatchState } from "@/types/cricket";

interface MatchJourneyTimelineProps {
  matchState: EngineMatchState;
}

type EventFilter = "all" | "key" | "boundaries" | "wickets";

function classifyEvent(e: DeliveryEvent): {
  kind: "wicket" | "six" | "four" | "extra" | "normal";
  label: string;
} {
  if (e.isWicket) return { kind: "wicket", label: "Wicket" };
  if (e.runsOffBat === 6) return { kind: "six", label: "Six" };
  if (e.runsOffBat === 4) return { kind: "four", label: "Four" };
  if (e.extraType && e.extraType !== "none") {
    return { kind: "extra", label: e.extraType.toUpperCase() };
  }
  return { kind: "normal", label: `${e.runsOffBat} run${e.runsOffBat === 1 ? "" : "s"}` };
}

function initialsOf(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() ?? "")
    .join("");
}

export function MatchJourneyTimeline({ matchState }: MatchJourneyTimelineProps) {
  const [filter, setFilter] = useState<EventFilter>("all");
  const [playerFilter, setPlayerFilter] = useState<string>("ALL");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const players = useMemo(() => {
    const names = new Set<string>();
    for (const e of matchState.events) {
      names.add(e.batter);
      names.add(e.bowler);
    }
    return ["ALL", ...Array.from(names)];
  }, [matchState.events]);

  const orderedEvents = useMemo(() => {
    return [...matchState.events]
      .sort((a, b) => a.sequence - b.sequence)
      .filter((e) => {
        if (playerFilter !== "ALL" && e.batter !== playerFilter && e.bowler !== playerFilter) {
          return false;
        }
        if (filter === "wickets") return e.isWicket;
        if (filter === "boundaries") return e.runsOffBat === 4 || e.runsOffBat === 6;
        if (filter === "key") return e.isWicket || e.runsOffBat >= 4 || e.extras > 0;
        return true;
      });
  }, [filter, matchState.events, playerFilter]);

  const milestones = useMemo(() => {
    const wickets = matchState.events.filter((e) => e.isWicket).length;
    const fours = matchState.events.filter((e) => e.runsOffBat === 4).length;
    const sixes = matchState.events.filter((e) => e.runsOffBat === 6).length;
    const topBatter = Object.values(matchState.batters).sort((a, b) => b.runs - a.runs)[0];
    return [
      { label: "Deliveries Logged", value: String(matchState.events.length) },
      { label: "Fours / Sixes", value: `${fours} / ${sixes}` },
      { label: "Wickets", value: String(wickets) },
      { label: "Top Scorer", value: topBatter ? `${topBatter.name} (${topBatter.runs})` : "—" },
    ];
  }, [matchState.batters, matchState.events]);

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {milestones.map((m) => (
          <div key={m.label} className="ott-panel rounded-2xl px-5 py-4">
            <p className="text-xs font-medium text-muted-foreground">{m.label}</p>
            <p className="mt-1.5 truncate font-score text-3xl font-bold tabular-nums text-foreground">
              {m.value}
            </p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="no-scrollbar inline-flex max-w-full overflow-x-auto rounded-xl border border-border bg-surface p-1">
          {(
            [
              ["all", "All Events"],
              ["key", "Key Moments"],
              ["boundaries", "Boundaries"],
              ["wickets", "Wickets"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={cn(
                "whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition-colors",
                filter === id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          value={playerFilter}
          onChange={(e) => setPlayerFilter(e.target.value)}
          aria-label="Filter journey by player"
          className="h-10 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {players.map((p) => (
            <option key={p} value={p}>
              {p === "ALL" ? "All Players" : p}
            </option>
          ))}
        </select>
      </div>

      {/* Player-Centric Dotted Vertical Timeline */}
      {orderedEvents.length === 0 ? (
        <div className="ott-panel rounded-2xl p-10 text-center text-sm text-muted-foreground">
          No deliveries match this filter yet.
        </div>
      ) : (
        <div className="relative pl-10 sm:pl-12">
          <div
            className="pointer-events-none absolute bottom-5 left-3.5 top-5 w-px border-l-2 border-dashed border-gold/40 sm:left-[1.125rem]"
            aria-hidden="true"
          />
          <ol className="space-y-4">
            {orderedEvents.map((e, idx) => {
              const info = classifyEvent(e);
              const expanded = expandedId === e.eventId;
              const nodeColor =
                info.kind === "wicket"
                  ? "bg-live text-white border-live"
                  : info.kind === "six"
                    ? "bg-pitch text-pitch-foreground border-pitch"
                    : info.kind === "four"
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-surface-elevated text-gold border-gold/60";
              return (
                <motion.li
                  key={e.eventId}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, delay: Math.min(idx * 0.025, 0.22) }}
                  className="relative"
                >
                  <span
                    className={cn(
                      "absolute -left-10 top-4 inline-flex size-8 items-center justify-center rounded-full border-2 sm:-left-12 sm:size-9",
                      nodeColor,
                    )}
                    aria-hidden="true"
                  >
                    {info.kind === "wicket" ? (
                      <ShieldAlert className="size-4" />
                    ) : info.kind === "six" ? (
                      <Flame className="size-4" />
                    ) : info.kind === "four" ? (
                      <Zap className="size-4" />
                    ) : (
                      <Flag className="size-3.5" />
                    )}
                  </span>

                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : e.eventId)}
                    className="ott-panel flex w-full flex-col rounded-2xl px-5 py-4 text-left transition-colors hover:border-primary/50"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 flex-wrap items-center gap-3">
                        <span className="font-mono text-sm font-bold tabular-nums text-gold">
                          {e.overLabel}
                        </span>
                        <span className="inline-flex size-7 items-center justify-center rounded-full bg-surface-elevated text-[0.7rem] font-bold text-foreground">
                          {initialsOf(e.batter)}
                        </span>
                        <span className="text-base font-bold text-foreground">{info.label}</span>
                        <span className="text-sm text-muted-foreground">
                          {e.batter} vs {e.bowler}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2.5">
                        <span className="text-xs font-medium tabular-nums text-muted-foreground">
                          Seq #{e.sequence}
                        </span>
                        <ChevronDown
                          className={cn(
                            "size-4 text-muted-foreground transition-transform",
                            expanded && "rotate-180",
                          )}
                        />
                      </div>
                    </div>

                    <p className="mt-2 text-[0.9375rem] leading-relaxed text-foreground/85">
                      {e.commentary}
                    </p>

                    <AnimatePresence>
                      {expanded ? (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden"
                        >
                          <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-border/60 pt-4 text-sm sm:grid-cols-4 tabular-nums">
                            <div>
                              <dt className="text-xs text-muted-foreground">Runs off bat</dt>
                              <dd className="mt-0.5 font-semibold text-foreground">
                                {e.runsOffBat}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-xs text-muted-foreground">Extras</dt>
                              <dd className="mt-0.5 font-semibold text-foreground">
                                {e.extras} {e.extraType !== "none" ? `(${e.extraType})` : ""}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-xs text-muted-foreground">Outcome</dt>
                              <dd className="mt-0.5 font-semibold text-foreground">{e.outcome}</dd>
                            </div>
                            <div>
                              <dt className="text-xs text-muted-foreground">Timestamp</dt>
                              <dd className="mt-0.5 font-semibold text-foreground">
                                {e.timestamp}
                              </dd>
                            </div>
                          </dl>
                        </motion.div>
                      ) : null}
                    </AnimatePresence>
                  </button>
                </motion.li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}
