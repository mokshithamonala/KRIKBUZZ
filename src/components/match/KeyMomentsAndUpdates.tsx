import { useMemo } from "react";
import { Flag, Flame, Milestone, Trophy, Zap } from "lucide-react";

import { getMatchResultText } from "@/data/demo-match-sequence";
import type { RealMatchDisplayMeta } from "@/lib/real-match-adapter";
import type { EngineMatchState } from "@/types/cricket";

interface MomentItem {
  id: string;
  overLabel: string;
  innings: number;
  kind: "boundary" | "wicket" | "milestone" | "big-over" | "break" | "result" | "start";
  title: string;
  detail: string;
}

function isRealNamedPlayer(name: string): boolean {
  const clean = name.trim().toLowerCase();
  return (
    clean.length > 0 &&
    clean !== "unknown" &&
    !clean.includes("(name omitted)") &&
    !clean.startsWith("batter #") &&
    !clean.startsWith("bowler #")
  );
}

export function collectRealMoments(
  realDisplay: RealMatchDisplayMeta,
  realInningsStates: EngineMatchState[],
): MomentItem[] {
  const items: MomentItem[] = [];
  realInningsStates.forEach((st, idx) => {
    const meta = realDisplay.inningsTabs[idx];
    const innNo = meta?.inningNumber ?? idx + 1;
    const teamShort = meta?.teamShort ?? realDisplay.battingShort;
    const teamName = meta?.teamName ?? realDisplay.battingName;
    const chrono = [...st.events].sort((a, b) => a.sequence - b.sequence);
    let saw4 = false;
    let saw6 = false;
    chrono.forEach((e) => {
      const hasNames = isRealNamedPlayer(e.batter) || isRealNamedPlayer(e.bowler);
      const playersNote = hasNames
        ? `${isRealNamedPlayer(e.batter) ? e.batter : "Batter"}${isRealNamedPlayer(e.bowler) ? ` vs ${e.bowler}` : ""}`
        : "player names omitted by provider";
      if (e.isWicket) {
        items.push({
          id: `r-wkt-${innNo}-${e.eventId}`,
          overLabel: e.overLabel,
          innings: innNo,
          kind: "wicket",
          title: `Wicket · ${isRealNamedPlayer(e.batter) ? e.batter : teamShort}`,
          detail: `Dismissal in over ${e.over + 1} (${playersNote})${e.dismissalType ? ` — ${e.dismissalType}` : ""}.`,
        });
      }
      if (!saw4 && e.runsOffBat === 4) {
        saw4 = true;
        items.push({
          id: `r-4-${innNo}`,
          overLabel: e.overLabel,
          innings: innNo,
          kind: "boundary",
          title: `First Four · ${isRealNamedPlayer(e.batter) ? e.batter : teamShort}`,
          detail: `Boundary recorded in over ${e.over + 1} (${playersNote}).`,
        });
      }
      if (!saw6 && e.runsOffBat === 6) {
        saw6 = true;
        items.push({
          id: `r-6-${innNo}`,
          overLabel: e.overLabel,
          innings: innNo,
          kind: "boundary",
          title: `First Maximum · ${isRealNamedPlayer(e.batter) ? e.batter : teamShort}`,
          detail: `Six recorded in over ${e.over + 1} (${playersNote}).`,
        });
      }
    });
    st.overTotals.forEach((tot, ovIdx) => {
      if (tot >= 15) {
        items.push({
          id: `r-big-${innNo}-${ovIdx}`,
          overLabel: `${ovIdx + 1}.0`,
          innings: innNo,
          kind: "big-over",
          title: `Big Over · ${tot} runs in Over ${ovIdx + 1}`,
          detail: `${teamShort} scored ${tot} runs in innings ${innNo}.`,
        });
      }
    });

    // Verified batting milestones from scorecard (50s and 100s)
    Object.values(st.batters)
      .filter((b) => isRealNamedPlayer(b.name) && b.runs >= 50)
      .sort((a, b) => b.runs - a.runs)
      .forEach((b) => {
        const isTon = b.runs >= 100;
        items.push({
          id: `r-bat-${innNo}-${b.name}`,
          overLabel: meta?.oversText || `${Math.floor(st.legalBalls / 6)}.${st.legalBalls % 6}`,
          innings: innNo,
          kind: "milestone",
          title: `${isTon ? "Century" : "Half-Century"} · ${b.name} ${b.runs}${b.isOut ? "" : "*"}`,
          detail: `${b.runs} off ${b.balls} balls (${b.fours}×4, ${b.sixes}×6, SR ${b.strikeRate.toFixed(1)}) for ${teamName}.`,
        });
      });

    // Verified bowling hauls from scorecard (3+ wickets)
    Object.values(st.bowlers)
      .filter((bw) => isRealNamedPlayer(bw.name) && bw.wickets >= 3)
      .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)
      .forEach((bw) => {
        const isFive = bw.wickets >= 5;
        items.push({
          id: `r-bowl-${innNo}-${bw.name}`,
          overLabel: `${bw.overs} ov`,
          innings: innNo,
          kind: "wicket",
          title: `${isFive ? "Five-Wicket Haul" : "Bowling Spell"} · ${bw.name} ${bw.wickets}/${bw.runs}`,
          detail: `${bw.overs} overs, ${bw.maidens} maidens, econ ${bw.economy.toFixed(2)} against ${teamName}.`,
        });
      });

    // Verified innings total update
    if (st.totalRuns > 0 || st.wickets > 0) {
      items.push({
        id: `r-tot-${innNo}`,
        overLabel: meta?.oversText || `${Math.floor(st.legalBalls / 6)}.${st.legalBalls % 6}`,
        innings: innNo,
        kind: "break",
        title: `${teamShort} · ${st.totalRuns}/${st.wickets}`,
        detail: `${teamName} innings ${innNo} total (${meta?.oversText || "overs recorded"}).`,
      });
    }
  });

  if (realDisplay.resultText) {
    items.push({
      id: "r-result",
      overLabel: "Final",
      innings: realDisplay.inningsTabs.length || 1,
      kind: "result",
      title: "Match Completed",
      detail: realDisplay.resultText,
    });
  } else if (realDisplay.statusText) {
    items.push({
      id: "r-status",
      overLabel: "Live",
      innings: realDisplay.inningsTabs.length || 1,
      kind: "start",
      title: realDisplay.rawStatus || "Match Status",
      detail: realDisplay.statusText,
    });
  }
  return items;
}

function collectMoments(
  innings1: EngineMatchState | null,
  matchState: EngineMatchState,
): MomentItem[] {
  const items: MomentItem[] = [
    {
      id: "toss",
      overLabel: "0.0",
      innings: 1,
      kind: "start",
      title: "Toss & Opening",
      detail: "Harbour Hurricanes won the toss and elected to bat first at Skyline Oval.",
    },
  ];

  const scanInnings = (state: EngineMatchState | null) => {
    if (!state) return;
    const chrono = [...state.events].sort((a, b) => a.sequence - b.sequence);
    let sawFirstFour = false;
    let sawFirstSix = false;
    let sawFirstWicket = false;
    const batterFifties = new Set<string>();
    const runningBat = new Map<string, number>();

    chrono.forEach((e) => {
      runningBat.set(e.batter, (runningBat.get(e.batter) ?? 0) + e.runsOffBat);
      const batRuns = runningBat.get(e.batter) ?? 0;

      if (!sawFirstFour && e.runsOffBat === 4) {
        sawFirstFour = true;
        items.push({
          id: `first4-${state.innings}`,
          overLabel: e.overLabel,
          innings: state.innings,
          kind: "boundary",
          title: `First Four · ${state.battingTeam}`,
          detail: `${e.batter} strikes the opening boundary off ${e.bowler}.`,
        });
      }
      if (!sawFirstSix && e.runsOffBat === 6) {
        sawFirstSix = true;
        items.push({
          id: `first6-${state.innings}`,
          overLabel: e.overLabel,
          innings: state.innings,
          kind: "boundary",
          title: `First Maximum · ${state.battingTeam}`,
          detail: `${e.batter} launches ${e.bowler} over the rope for six.`,
        });
      }
      if (e.isWicket) {
        items.push({
          id: `wkt-${e.eventId}`,
          overLabel: e.overLabel,
          innings: state.innings,
          kind: "wicket",
          title: sawFirstWicket
            ? `Wicket! ${e.dismissedBatter ?? e.batter}`
            : `First Breakthrough! ${e.dismissedBatter ?? e.batter}`,
          detail: `${e.bowler} removes ${e.dismissedBatter ?? e.batter} (${e.dismissalType ?? "caught"}).`,
        });
        sawFirstWicket = true;
      }
      if (batRuns >= 50 && !batterFifties.has(e.batter)) {
        batterFifties.add(e.batter);
        items.push({
          id: `50-${state.innings}-${e.batter}`,
          overLabel: e.overLabel,
          innings: state.innings,
          kind: "milestone",
          title: `Half-Century · ${e.batter}`,
          detail: `${e.batter} brings up 50 runs for ${state.battingTeam}.`,
        });
      }
    });

    // Big overs (>= 14 runs)
    state.overTotals.forEach((tot, idx) => {
      if (tot >= 14) {
        items.push({
          id: `big-${state.innings}-${idx}`,
          overLabel: `${idx + 1}.0`,
          innings: state.innings,
          kind: "big-over",
          title: `Big Over · ${tot} runs in Over ${idx + 1}`,
          detail: `${state.battingTeam} accelerates strongly in innings ${state.innings}.`,
        });
      }
    });
  };

  if (matchState.innings === 1) {
    scanInnings(matchState);
    if (matchState.status === "INNINGS_BREAK") {
      items.push({
        id: "inn-break",
        overLabel: "20.0",
        innings: 1,
        kind: "break",
        title: "Innings Break",
        detail: `Harbour Hurricanes finished on ${matchState.totalRuns}/${matchState.wickets}. Capital Chargers need ${matchState.totalRuns + 1} to win.`,
      });
    }
  } else {
    scanInnings(innings1);
    if (innings1) {
      items.push({
        id: "inn-break",
        overLabel: "20.0",
        innings: 1,
        kind: "break",
        title: "Innings Break · Target Set",
        detail: `Harbour Hurricanes posted ${innings1.totalRuns}/${innings1.wickets}. Capital Chargers chase ${innings1.totalRuns + 1}.`,
      });
    }
    scanInnings(matchState);
    if (matchState.status === "COMPLETED") {
      items.push({
        id: "result",
        overLabel: `${Math.floor(matchState.legalBalls / 6)}.${matchState.legalBalls % 6}`,
        innings: 2,
        kind: "result",
        title: "Match Completed",
        detail: getMatchResultText(innings1, matchState) ?? "Final delivery completed.",
      });
    }
  }

  return items;
}

function MomentIcon({ kind }: { kind: MomentItem["kind"] }) {
  switch (kind) {
    case "wicket":
      return <Flame className="h-4 w-4 text-[#C83C49]" />;
    case "boundary":
      return <Zap className="h-4 w-4 text-[#087F5B]" />;
    case "milestone":
    case "result":
      return <Trophy className="h-4 w-4 text-[#A57E12]" />;
    case "big-over":
      return <Milestone className="h-4 w-4 text-[#087F5B]" />;
    default:
      return <Flag className="h-4 w-4 text-[#173D32]" />;
  }
}

export function KeyMomentsTab({
  matchState,
  innings1State,
  realDisplay,
  realInningsStates,
}: {
  matchState: EngineMatchState;
  innings1State: EngineMatchState | null;
  realDisplay?: RealMatchDisplayMeta;
  realInningsStates?: EngineMatchState[];
}) {
  const moments = useMemo(
    () =>
      realDisplay
        ? collectRealMoments(realDisplay, realInningsStates ?? [matchState]).reverse()
        : collectMoments(innings1State, matchState).reverse(),
    [innings1State, matchState, realDisplay, realInningsStates],
  );

  return (
    <div className="rounded-xl border border-[#E1E7E3] bg-white shadow-[var(--shadow-card)] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E1E7E3] bg-[#F4F7F5] px-5 py-3">
        <div>
          <h3 className="text-sm font-bold text-[#18231F]">Key Moments · Match Journey</h3>
          <p className="text-xs text-[#68756F]">
            {realDisplay
              ? `Verified highlights derived strictly from ${realDisplay.provider === "sportmonks" ? "Sportmonks" : "SportScore"} data.`
              : "Text highlights generated live from released deliveries (no external match videos fabricated)."}
          </p>
        </div>
        <span className="rounded-full border border-[#E1E7E3] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#173D32]">
          {moments.length} moment{moments.length === 1 ? "" : "s"}
        </span>
      </div>

      {moments.length === 0 ? (
        <div className="p-8 text-center text-xs text-[#68756F]">
          No key moments available from{" "}
          {realDisplay?.provider === "sportmonks" ? "Sportmonks" : "SportScore"} for this match yet.
        </div>
      ) : (
        <div className="divide-y divide-[#E1E7E3]">
          {moments.map((m) => (
            <div key={m.id} className="flex items-start gap-3.5 px-5 py-3.5">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E1E7E3] bg-[#F4F7F5]">
                <MomentIcon kind={m.kind} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] font-bold text-[#087F5B]">
                    Inn {m.innings} · {m.overLabel}
                  </span>
                  <span className="text-sm font-bold text-[#18231F]">{m.title}</span>
                </div>
                <p className="mt-0.5 text-xs text-[#68756F]">{m.detail}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function MatchUpdatesTab({
  matchState,
  innings1State,
  realDisplay,
  realInningsStates,
}: {
  matchState: EngineMatchState;
  innings1State: EngineMatchState | null;
  realDisplay?: RealMatchDisplayMeta;
  realInningsStates?: EngineMatchState[];
}) {
  const updates = useMemo(
    () =>
      realDisplay
        ? collectRealMoments(realDisplay, realInningsStates ?? [matchState])
            .reverse()
            .slice(0, 18)
        : collectMoments(innings1State, matchState).reverse().slice(0, 18),
    [innings1State, matchState, realDisplay, realInningsStates],
  );

  return (
    <div className="rounded-xl border border-[#E1E7E3] bg-white shadow-[var(--shadow-card)] overflow-hidden">
      <div className="border-b border-[#E1E7E3] bg-[#F4F7F5] px-5 py-3">
        <h3 className="text-sm font-bold text-[#18231F]">Match Updates</h3>
        <p className="text-xs text-[#68756F]">
          {realDisplay
            ? `Verified match status and over milestones from ${realDisplay.provider === "sportmonks" ? "Sportmonks" : "SportScore"} (${realDisplay.attribution}).`
            : "Live status updates, innings transitions, and milestones derived strictly from Demo Premier League Match 24 events."}
        </p>
      </div>
      {updates.length === 0 ? (
        <div className="p-8 text-center text-xs text-[#68756F]">
          Current status:{" "}
          <strong className="text-[#18231F]">
            {realDisplay?.statusText ?? "Awaiting updates"}
          </strong>
        </div>
      ) : (
        <div className="divide-y divide-[#E1E7E3]">
          {updates.map((u) => (
            <article key={u.id} className="px-5 py-3.5">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#68756F]">
                <span className="rounded bg-[#087F5B]/10 px-1.5 py-0.5 font-bold text-[#087F5B]">
                  {realDisplay ? "LIVE UPDATE" : "DEMO UPDATE"}
                </span>
                <span>
                  Innings {u.innings} · {u.overLabel} ov
                </span>
              </div>
              <h4 className="mt-1 text-sm font-bold text-[#18231F]">{u.title}</h4>
              <p className="mt-0.5 text-xs text-[#68756F]">{u.detail}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
