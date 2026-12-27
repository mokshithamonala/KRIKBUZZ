import {
  oversToBalls,
  type RealDeliveryEvent,
  type RealLineupPlayer,
  type RealMatchDetail,
  type RealMatchSummary,
  type RealScorecardInnings,
} from "@/lib/sportscore";
import type { TeamCode } from "@/lib/demo-data";
import type {
  BatterInningsStat,
  BowlerInningsStat,
  DeliveryEvent,
  DeliveryOutcome,
  DetailedMatchStatus,
  EngineMatchState,
  ExtraType,
  MatchFormat,
  MatchInfo,
} from "@/types/cricket";

export interface RealInningsTabMeta {
  inningNumber: number;
  label: string;
  teamName: string;
  teamShort: string;
  teamSide: "home" | "away";
  scoreText: string;
  oversText: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  superOver: boolean;
}

export interface RealMatchDisplayMeta {
  isRealMatch: true;
  readOnly: true;
  matchId: string;
  slug: string;
  competition: string;
  competitionLogo: string | null;
  homeName: string;
  homeShort: string;
  homeLogo: string | null;
  homeScoreText: string;
  homeOversText: string;
  awayName: string;
  awayShort: string;
  awayLogo: string | null;
  awayScoreText: string;
  awayOversText: string;
  battingName: string;
  battingShort: string;
  battingLogo: string | null;
  bowlingName: string;
  bowlingShort: string;
  bowlingLogo: string | null;
  inningsTabs: RealInningsTabMeta[];
  rawStatus: string;
  statusText: string;
  resultText: string | null;
  winner: string | null;
  hasSuperOver: boolean;
  venue: string | null;
  venueCity: string | null;
  scheduledTime: string | null;
  currentRunRate: number | null;
  requiredRunRate: number | null;
  target: number | null;
  runsNeeded: number | null;
  ballsRemaining: number | null;
  oddsWinProb: {
    homePct: number;
    awayPct: number;
    basis: string;
  } | null;
  wormSeries: Array<{ inning: number; team: string; runs: number[] }>;
  manhattanSeries: Array<{
    inning: number;
    team: string;
    overs: Array<{ over: number; runs: number }>;
  }>;
  hasScores: boolean;
  hasScorecard: boolean;
  hasBallByBall: boolean;
  hasLineups: boolean;
  hasWorm: boolean;
  hasManhattan: boolean;
  hasToss: boolean;
  hasPerBallPlayers: boolean;
  hasPerBallCommentaryText: boolean;
  hasPerBallWickets: boolean;
  hasPartnerships: boolean;
  hasFallOfWickets: boolean;
  tossText: string | null;
  playerOfMatch: string | null;
  lineups: RealLineupPlayer[];
  playerImages: Record<string, string>;
  unavailableNotes: string[];
  provider: "sportmonks" | "sportscore" | "cricapi";
  attribution: string;
  attributionUrl: string;
  leadTrailText?: string | null;
  fetchedAt: string;
  providerUpdatedAt: string | null;
  stale: boolean;
  delayedMessage: string | null;
}

export interface AdaptedRealMatch {
  matchMeta: MatchInfo;
  matchState: EngineMatchState;
  innings1State: EngineMatchState | null;
  inningsStates: EngineMatchState[];
  realDisplay: RealMatchDisplayMeta;
}

export function deriveTeamShortCode(name: string): string {
  const clean = name.trim();
  if (!clean) return "TBD";
  const known: Record<string, string> = {
    australia: "AUS",
    "new zealand": "NZL",
    england: "ENG",
    "south africa": "RSA",
    india: "IND",
    "sri lanka": "SL",
    pakistan: "PAK",
    bangladesh: "BAN",
    afghanistan: "AFG",
    "west indies": "WI",
    zimbabwe: "ZIM",
    ireland: "IRE",
    scotland: "SCO",
    netherlands: "NED",
    nepal: "NEP",
    hyderabad: "HYD",
    jharkhand: "JHA",
    assam: "ASM",
    pondicherry: "PDC",
    "wellington firebirds": "WFB",
    "central stags": "CST",
    "canterbury kings": "CKG",
    "otago volts": "OTG",
    "auckland aces": "AA",
    "northern districts": "ND",
    "melbourne renegades": "MR",
    "sydney thunder": "ST",
    "sydney sixers": "SIX",
    "melbourne stars": "STA",
    "brisbane heat": "HBH",
    "perth scorchers": "SCO",
    "adelaide strikers": "STR",
    "hobart hurricanes": "HUR",
  };
  const low = clean.toLowerCase();
  if (known[low]) return known[low]!;
  const words = clean.split(/[\s-]+/).filter(Boolean);
  if (words.length === 1) return words[0]!.slice(0, 3).toUpperCase();
  if (words.length === 2) {
    return `${words[0]!.slice(0, 2)}${words[1]!.slice(0, 1)}`.toUpperCase();
  }
  return words
    .slice(0, 3)
    .map((w) => w[0] ?? "")
    .join("")
    .toUpperCase();
}

function mapFormat(formatLabel: string): MatchFormat {
  const f = formatLabel.toUpperCase();
  if (f.includes("TEST") || f.includes("FIRST-CLASS")) return "TEST";
  if (f.includes("ODI") || f.includes("LIST A")) return "ODI";
  return "T20";
}

function mapDetailedStatus(status: RealMatchSummary["status"]): DetailedMatchStatus {
  switch (status) {
    case "Live":
      return "LIVE";
    case "Innings Break":
      return "INNINGS_BREAK";
    case "Delayed":
      return "RAIN_DELAY";
    case "Completed":
      return "COMPLETED";
    case "Abandoned":
    case "Cancelled":
      return "ABANDONED";
    default:
      return "UPCOMING";
  }
}

function mapExtraType(extra: RealDeliveryEvent["extraType"]): ExtraType {
  switch (extra) {
    case "WD":
      return "wide";
    case "NB":
      return "no-ball";
    case "B":
      return "bye";
    case "LB":
      return "leg-bye";
    default:
      return "none";
  }
}

function mapDeliveryOutcome(d: RealDeliveryEvent): DeliveryOutcome {
  if (d.outcome === "0") return "dot";
  if (d.outcome === "1") return "1";
  if (d.outcome === "2") return "2";
  if (d.outcome === "3") return "3";
  if (d.outcome === "4") return "4";
  if (d.outcome === "6") return "6";
  if (d.outcome === "W") return "W";
  if (d.outcome === "WD") return "WD";
  if (d.outcome === "NB") return "NB";
  if (d.outcome === "B") return "B";
  return "LB";
}

function describeRealDelivery(d: RealDeliveryEvent): string {
  const wicketSuffix = d.isWicket === true ? " · WICKET" : "";
  if (d.extraType === "WD") {
    return `${d.runs > 1 ? `Wide + ${d.runs - 1} run${d.runs - 1 === 1 ? "" : "s"}` : "Wide ball"}${wicketSuffix}`;
  }
  if (d.extraType === "NB") {
    return `${d.runs > 1 ? `No-ball + ${d.runs - 1} run${d.runs - 1 === 1 ? "" : "s"}` : "No-ball"}${wicketSuffix}`;
  }
  if (d.extraType === "B") {
    return `${d.runs} bye${d.runs === 1 ? "" : "s"}${wicketSuffix}`;
  }
  if (d.extraType === "LB") {
    return `${d.runs} leg-bye${d.runs === 1 ? "" : "s"}${wicketSuffix}`;
  }
  if (d.isWicket === true && d.runs === 0) return "Wicket";
  if (d.runs === 6) return `Six runs${wicketSuffix}`;
  if (d.runs === 4) return `Four runs${wicketSuffix}`;
  if (d.runs === 0) return "No run";
  return `${d.runs} run${d.runs === 1 ? "" : "s"}${wicketSuffix}`;
}

function adaptDelivery(d: RealDeliveryEvent, matchId: string): DeliveryEvent {
  const extraType = mapExtraType(d.extraType);
  const isExtra =
    d.extraType === "WD" || d.extraType === "NB" || d.extraType === "B" || d.extraType === "LB";
  const runsOffBat = d.extraType === "NB" && d.runs > 1 ? d.runs - 1 : isExtra ? 0 : d.runs;
  const extras = d.extraType === "NB" && d.runs > 1 ? 1 : isExtra ? d.runs : 0;
  return {
    eventId: d.deliveryId,
    matchId,
    sequence: d.seq,
    innings: Math.max(1, d.innings),
    over: Math.max(0, d.over - 1),
    ballInOver: d.ballInOver,
    overLabel: d.overLabel,
    timestamp: d.timestamp ?? "",
    batter: d.batsman ?? "",
    nonStriker: d.nonStriker ?? "",
    bowler: d.bowler ?? "",
    runsOffBat,
    extras,
    extraType,
    isLegal: d.isLegal,
    isWicket: d.isWicket === true,
    outcome: mapDeliveryOutcome(d),
    ...(d.displayOutcome ? { displayOutcome: d.displayOutcome } : {}),
    commentary: d.commentary ?? describeRealDelivery(d),
    isDemoData: true, // structural compatibility with DeliveryEvent; matchMeta/realDisplay mark REAL_LIVE
  };
}

function buildBattersMap(sc: RealScorecardInnings | undefined): Record<string, BatterInningsStat> {
  if (!sc) return {};
  const map: Record<string, BatterInningsStat> = {};
  sc.batting.forEach((b, idx) => {
    const label = b.nameAvailable ? b.name : `Batter #${idx + 1} (name omitted)`;
    const srNum = Number(b.strikeRate);
    map[label] = {
      name: label,
      runs: b.runs,
      balls: b.balls,
      fours: b.fours,
      sixes: b.sixes,
      strikeRate: Number.isFinite(srNum)
        ? srNum
        : b.balls > 0
          ? Number(((b.runs / b.balls) * 100).toFixed(1))
          : 0,
      dismissal: b.dismissal,
      isOut: b.out,
    };
  });
  return map;
}

function buildBowlersMap(sc: RealScorecardInnings | undefined): Record<string, BowlerInningsStat> {
  if (!sc) return {};
  const map: Record<string, BowlerInningsStat> = {};
  sc.bowling.forEach((bw, idx) => {
    const label = bw.nameAvailable ? bw.name : `Bowler #${idx + 1} (name omitted)`;
    const econNum = Number(bw.economy);
    const legalBalls = oversToBalls(bw.overs);
    map[label] = {
      name: label,
      legalBalls,
      overs: bw.overs,
      maidens: bw.maidens,
      runs: bw.runs,
      wickets: bw.wickets,
      economy: Number.isFinite(econNum)
        ? econNum
        : legalBalls > 0
          ? Number(((bw.runs / legalBalls) * 6).toFixed(2))
          : 0,
      wides: bw.wides ?? 0,
      noBalls: bw.noBalls ?? 0,
    };
  });
  return map;
}

export function adaptRealMatchDetail(
  detail: RealMatchDetail,
  options?: { stale?: boolean; delayedMessage?: string | null },
): AdaptedRealMatch {
  const m = detail.match;
  const homeShort = deriveTeamShortCode(m.home);
  const awayShort = deriveTeamShortCode(m.away);
  const format = mapFormat(m.formatLabel);
  const maxOvers = format === "ODI" ? 50 : format === "TEST" ? 90 : 20;
  const status = mapDetailedStatus(m.status);

  // Build chronologically ordered innings list across scorecard / innings scores / deliveries
  const homeMainRaw = m.homeInnings
    .filter((inn) => !inn.superOver)
    .map((inn) => ({
      teamSide: "home" as const,
      teamName: m.home,
      teamShort: homeShort,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: inn.overs,
      superOver: false,
    }));
  const awayMainRaw = m.awayInnings
    .filter((inn) => !inn.superOver)
    .map((inn) => ({
      teamSide: "away" as const,
      teamName: m.away,
      teamShort: awayShort,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: inn.overs,
      superOver: false,
    }));
  const superOverScores = [
    ...m.homeInnings
      .filter((inn) => inn.superOver)
      .map((inn) => ({
        teamSide: "home" as const,
        teamName: m.home,
        teamShort: homeShort,
        runs: inn.runs,
        wickets: inn.wickets,
        overs: inn.overs,
        superOver: true,
      })),
    ...m.awayInnings
      .filter((inn) => inn.superOver)
      .map((inn) => ({
        teamSide: "away" as const,
        teamName: m.away,
        teamShort: awayShort,
        runs: inn.runs,
        wickets: inn.wickets,
        overs: inn.overs,
        superOver: true,
      })),
  ];

  type ScoreEntry = {
    teamSide: "home" | "away";
    teamName: string;
    teamShort: string;
    runs: number;
    wickets: number;
    overs: string;
    superOver: boolean;
  };
  const interleave = (first: ScoreEntry[], second: ScoreEntry[]): ScoreEntry[] => {
    const out: ScoreEntry[] = [];
    const maxLen = Math.max(first.length, second.length);
    for (let i = 0; i < maxLen; i += 1) {
      if (first[i]) out.push(first[i]!);
      if (second[i]) out.push(second[i]!);
    }
    return out;
  };

  const candHomeFirst = interleave(homeMainRaw, awayMainRaw);
  const candAwayFirst = interleave(awayMainRaw, homeMainRaw);

  const scoreCandidateFit = (candidate: ScoreEntry[]): number => {
    let score = 0;
    candidate.forEach((entry, idx) => {
      const innNum = idx + 1;
      const del = detail.deliveries.find((d) => d.innings === innNum && d.teamSide);
      if (del?.teamSide) {
        score += del.teamSide === entry.teamSide ? 1000 : -1000;
      }
      const man = detail.manhattan.find((x) => x.inning === innNum && x.team);
      if (man?.team) {
        const manSide = man.team.toLowerCase();
        if (manSide === "home" || manSide === "away") {
          score += manSide === entry.teamSide ? 500 : -500;
        }
      }
      const sc = detail.scorecard.find((s) => s.inning === innNum);
      if (sc) {
        const scRuns = sc.battingRuns > 0 ? sc.battingRuns : 0;
        if (scRuns > 0) {
          const diffRuns = Math.abs(scRuns - entry.runs);
          score += Math.max(0, 200 - diffRuns);
        }
        const entryBalls = oversToBalls(entry.overs);
        if (sc.battingBalls > 0 && entryBalls > 0) {
          const diffBalls = Math.abs(sc.battingBalls - entryBalls);
          score += Math.max(0, 120 - diffBalls);
        }
      }
    });
    return score;
  };

  // Pick chronological order using verified deliveries/manhattan/scorecard fit.
  // If away team batted more times than home, away must have started.
  let mainOrdered: ScoreEntry[];
  if (awayMainRaw.length > homeMainRaw.length) {
    mainOrdered = candAwayFirst;
  } else if (homeMainRaw.length > awayMainRaw.length) {
    mainOrdered = candHomeFirst;
  } else {
    const homeScoreFit = scoreCandidateFit(candHomeFirst);
    const awayScoreFit = scoreCandidateFit(candAwayFirst);
    mainOrdered = awayScoreFit > homeScoreFit ? candAwayFirst : candHomeFirst;
  }

  // Handle Test follow-on where the same team bats twice consecutively (e.g. SA 1st, ENG 1st, ENG 2nd)
  // by matching each scorecard inning to an unused innings score by closest (runs, balls) when unambiguous.
  // Order super over entries by verified delivery/manhattan teamSide & runs when available,
  // preventing swapped Inn 3/4 labels (e.g. Rajasthan 22/0 vs Chhattisgarh 13/1).
  const usedSuperIdx = new Set<number>();
  const alignSuperOverScore = (innNum: number): ScoreEntry | undefined => {
    const delForInn = detail.deliveries.filter((d) => d.innings === innNum);
    const manForInn = detail.manhattan.find((x) => x.inning === innNum);
    const sideHint: "home" | "away" | null =
      delForInn[0]?.teamSide ??
      (manForInn?.team?.toLowerCase() === "away"
        ? "away"
        : manForInn?.team?.toLowerCase() === "home"
          ? "home"
          : null);
    const runsHint =
      delForInn.length > 0
        ? delForInn[delForInn.length - 1]!.scoreAfterInnings
        : manForInn
          ? manForInn.overs.reduce((sum, o) => sum + o.runs, 0)
          : null;
    if (sideHint) {
      const exactIdx = superOverScores.findIndex(
        (s, idx) =>
          !usedSuperIdx.has(idx) &&
          s.teamSide === sideHint &&
          (runsHint === null || s.runs === runsHint),
      );
      if (exactIdx !== -1) {
        usedSuperIdx.add(exactIdx);
        return superOverScores[exactIdx];
      }
      const sideIdx = superOverScores.findIndex(
        (s, idx) => !usedSuperIdx.has(idx) && s.teamSide === sideHint,
      );
      if (sideIdx !== -1) {
        usedSuperIdx.add(sideIdx);
        return superOverScores[sideIdx];
      }
    }
    const nextIdx = superOverScores.findIndex((_, idx) => !usedSuperIdx.has(idx));
    if (nextIdx !== -1) {
      usedSuperIdx.add(nextIdx);
      return superOverScores[nextIdx];
    }
    return undefined;
  };

  const combinedScores: ScoreEntry[] = [...mainOrdered, ...superOverScores];

  const allInningsNums = new Set<number>();
  detail.scorecard.forEach((sc) => allInningsNums.add(sc.inning));
  detail.deliveries.forEach((d) => allInningsNums.add(d.innings));
  combinedScores.forEach((_, idx) => allInningsNums.add(idx + 1));

  const sortedNums = Array.from(allInningsNums).sort((a, b) => a - b);
  if (sortedNums.length === 0) sortedNums.push(1);

  const inningsTabs: RealInningsTabMeta[] = [];
  const inningsStates: EngineMatchState[] = [];

  sortedNums.forEach((innNum) => {
    const sc = detail.scorecard.find((s) => s.inning === innNum);
    const delForInn = detail.deliveries.filter((d) => d.innings === innNum);
    const manForInn = detail.manhattan.find((x) => x.inning === innNum);
    const isSuperOverSlot = innNum > mainOrdered.length && superOverScores.length > 0;
    const fallbackScore = isSuperOverSlot
      ? alignSuperOverScore(innNum)
      : combinedScores[innNum - 1];

    const teamSide: "home" | "away" =
      delForInn[0]?.teamSide ??
      (manForInn?.team?.toLowerCase() === "away"
        ? "away"
        : manForInn?.team?.toLowerCase() === "home"
          ? "home"
          : (fallbackScore?.teamSide ?? (innNum % 2 === 1 ? "home" : "away")));

    const teamName = teamSide === "home" ? m.home : m.away;
    const teamShort = teamSide === "home" ? homeShort : awayShort;
    const bowlSide: "home" | "away" = teamSide === "home" ? "away" : "home";
    const superOver = Boolean(fallbackScore?.superOver || isSuperOverSlot);

    const runs =
      fallbackScore?.runs ??
      sc?.battingRuns ??
      (delForInn.length > 0 ? delForInn[delForInn.length - 1]!.scoreAfterInnings : 0);
    const wickets = fallbackScore?.wickets ?? 0;
    const oversText =
      fallbackScore?.overs ??
      (sc && sc.battingBalls > 0
        ? `${Math.floor(sc.battingBalls / 6)}.${sc.battingBalls % 6}`
        : delForInn.length > 0
          ? `${Math.floor(delForInn.filter((d) => d.isLegal).length / 6)}.${delForInn.filter((d) => d.isLegal).length % 6}`
          : "0.0");
    const legalBalls = oversToBalls(oversText);

    const adaptedEvents = [...delForInn]
      .sort((a, b) => b.seq - a.seq)
      .map((d) => adaptDelivery(d, m.id));

    const overTotalsFromSummaries = detail.overSummaries
      .filter((ov) => ov.innings === innNum)
      .sort((a, b) => a.over - b.over)
      .map((ov) => ov.runs);

    const overTotalsFromManhattan = manForInn
      ? [...manForInn.overs].sort((a, b) => a.over - b.over).map((o) => o.runs)
      : [];

    const overTotals =
      overTotalsFromManhattan.length > 0 ? overTotalsFromManhattan : overTotalsFromSummaries;

    const latestOver = detail.overSummaries
      .filter((ov) => ov.innings === innNum)
      .sort((a, b) => b.over - a.over)[0];

    const currentOverBalls = latestOver ? latestOver.deliveries.map((d) => d.outcome) : [];

    const extrasCount = sc?.extras ?? detail.analytics.totalExtrasCount;
    const batters = buildBattersMap(sc);
    const bowlers = buildBowlersMap(sc);
    const notOutBatters = Object.values(batters).filter((b) => !b.isOut);
    const bowlerKeys = Object.keys(bowlers);

    inningsTabs.push({
      inningNumber: innNum,
      label: superOver
        ? `${teamShort} Super Over`
        : innNum === 1
          ? `1st Inn · ${teamShort}`
          : innNum === 2
            ? `2nd Inn · ${teamShort}`
            : `${innNum}th Inn · ${teamShort}`,
      teamName,
      teamShort,
      teamSide,
      scoreText: `${runs}/${wickets}`,
      oversText,
      runs,
      wickets,
      legalBalls,
      superOver,
    });

    inningsStates.push({
      matchId: m.id,
      format,
      maxOvers,
      innings: innNum,
      target:
        format === "TEST"
          ? innNum === 4
            ? detail.analytics.target
            : null
          : innNum >= 2
            ? detail.analytics.target
            : null,
      status,
      battingTeam: (teamSide === "home" ? "HBH" : "CPC") as TeamCode,
      bowlingTeam: (bowlSide === "home" ? "HBH" : "CPC") as TeamCode,
      totalRuns: runs,
      wickets,
      legalBalls,
      extras: {
        total: extrasCount,
        wides: detail.analytics.wides,
        noBalls: detail.analytics.noBalls,
        byes: detail.analytics.byes,
        legByes: detail.analytics.legByes,
        penalty: 0,
      },
      striker:
        (detail.activeStrikerName && batters[detail.activeStrikerName]
          ? detail.activeStrikerName
          : notOutBatters[0]?.name) ?? "",
      nonStriker:
        (detail.activeNonStrikerName && batters[detail.activeNonStrikerName]
          ? detail.activeNonStrikerName
          : notOutBatters[1]?.name) ?? "",
      currentBowler:
        (detail.activeBowlerName && bowlers[detail.activeBowlerName]
          ? detail.activeBowlerName
          : bowlerKeys[bowlerKeys.length - 1]) ?? "",
      currentOverBalls,
      sequence: detail.lastSeq,
      batters,
      bowlers,
      partnerships: (detail.partnerships ?? [])
        .filter((p) => p.innings === innNum)
        .map((p) => ({
          batter1: p.batter1,
          batter2: p.batter2,
          runs: p.runs,
          balls: p.balls,
          active: p.active,
        })),
      fallOfWickets: (detail.fallOfWickets ?? [])
        .filter((f) => f.innings === innNum)
        .map((f) => ({
          wicketNumber: f.wicketNumber,
          batter: f.batter,
          score: f.score,
          overLabel: f.overLabel,
          dismissal: f.dismissal,
        })),
      events: adaptedEvents,
      overTotals,
    });
  });

  const activeState = inningsStates[inningsStates.length - 1]!;
  const inn1State = inningsStates.length >= 2 ? inningsStates[0]! : null;
  const activeTabMeta = inningsTabs[inningsTabs.length - 1]!;

  const homeMain = m.homeInnings.filter((i) => !i.superOver);
  const awayMain = m.awayInnings.filter((i) => !i.superOver);
  const homeMainLast = homeMain[homeMain.length - 1];
  const awayMainLast = awayMain[awayMain.length - 1];

  const formatMultiInningsScore = (
    list: typeof homeMain,
    fallbackText: string | undefined,
  ): string => {
    if (list.length === 0) {
      return fallbackText && fallbackText !== "-" ? fallbackText : "—";
    }
    return list
      .map((inn) =>
        inn.wickets >= 10 && list.length > 1 ? `${inn.runs}` : `${inn.runs}/${inn.wickets}`,
      )
      .join(" & ");
  };

  const homeScoreText = formatMultiInningsScore(homeMain, m.homeScoreText);
  const homeOversText = homeMainLast
    ? `${homeMainLast.overs} overs`
    : m.status === "Upcoming"
      ? "Scheduled"
      : "Yet to bat";

  const awayScoreText = formatMultiInningsScore(awayMain, m.awayScoreText);
  const awayOversText = awayMainLast
    ? `${awayMainLast.overs} overs`
    : m.status === "Upcoming"
      ? "Scheduled"
      : "Yet to bat";

  // Derive verified Test/First-Class lead/trail summary strictly from actual innings runs
  let leadTrailText: string | null = null;
  if (format === "TEST" && status !== "COMPLETED" && mainOrdered.length >= 2) {
    const homeTotal = homeMain.reduce((acc, i) => acc + i.runs, 0);
    const awayTotal = awayMain.reduce((acc, i) => acc + i.runs, 0);
    const diff = homeTotal - awayTotal;
    if (mainOrdered.length === 2 || mainOrdered.length === 3) {
      if (diff > 0) {
        leadTrailText = `${m.home} lead by ${diff} run${diff === 1 ? "" : "s"}`;
      } else if (diff < 0) {
        leadTrailText = `${m.away} lead by ${Math.abs(diff)} run${Math.abs(diff) === 1 ? "" : "s"}`;
      } else {
        leadTrailText = "Scores level";
      }
    } else if (mainOrdered.length === 4) {
      const targetRuns = Math.max(
        0,
        (activeTabMeta.teamSide === "home" ? awayTotal - homeTotal : homeTotal - awayTotal) + 1,
      );
      if (targetRuns > 0) {
        leadTrailText = `${activeTabMeta.teamName} need ${targetRuns} run${targetRuns === 1 ? "" : "s"} to win`;
      }
    }
  }

  const providerLabel =
    m.source === "sportmonks"
      ? "Sportmonks"
      : m.source === "cricapi"
        ? "CricketData"
        : "SportScore";

  const matchMeta: MatchInfo = {
    id: m.id,
    series: m.competition,
    format,
    venue: m.venue ? `${m.venue}${m.venueCity ? `, ${m.venueCity}` : ""}` : "Venue not supplied",
    city: m.venueCity ?? "",
    dateLabel: m.scheduledTime ?? "Schedule time not supplied",
    toss: detail.toss ?? m.toss ?? `Toss not provided by ${providerLabel}`,
    status,
    statusNote: m.resultText ?? m.statusText,
    home: "HBH",
    away: "CPC",
    homeScore: homeScoreText,
    homeOvers: homeOversText,
    awayScore: awayScoreText,
    awayOvers: awayOversText,
    maxOvers,
    target:
      format === "TEST"
        ? activeTabMeta.inningNumber === 4
          ? (detail.analytics.target ?? undefined)
          : undefined
        : (detail.analytics.target ?? undefined),
    umpires: [],
    pitchReport: `Pitch report not provided by ${providerLabel}.`,
    weather: `Weather data not provided by ${providerLabel}.`,
    isDemoData: true,
  };

  const realDisplay: RealMatchDisplayMeta = {
    isRealMatch: true,
    readOnly: true,
    matchId: m.id,
    slug: m.slug,
    competition: m.competition,
    competitionLogo: m.competitionLogo,
    homeName: m.home,
    homeShort,
    homeLogo: m.homeLogo,
    homeScoreText,
    homeOversText,
    awayName: m.away,
    awayShort,
    awayLogo: m.awayLogo,
    awayScoreText,
    awayOversText,
    battingName: activeTabMeta.teamName,
    battingShort: activeTabMeta.teamShort,
    battingLogo: activeTabMeta.teamSide === "home" ? m.homeLogo : m.awayLogo,
    bowlingName: activeTabMeta.teamSide === "home" ? m.away : m.home,
    bowlingShort: activeTabMeta.teamSide === "home" ? awayShort : homeShort,
    bowlingLogo: activeTabMeta.teamSide === "home" ? m.awayLogo : m.homeLogo,
    inningsTabs,
    rawStatus: m.rawStatus,
    statusText: m.statusText,
    resultText: m.resultText,
    winner: m.winner,
    hasSuperOver: m.hasSuperOver,
    venue: m.venue,
    venueCity: m.venueCity,
    scheduledTime: m.scheduledTime,
    currentRunRate: detail.analytics.currentRunRate,
    requiredRunRate: detail.analytics.requiredRunRate,
    target: detail.analytics.target,
    runsNeeded: detail.analytics.runsNeeded,
    ballsRemaining: detail.analytics.ballsRemaining,
    oddsWinProb: detail.analytics.winProbabilityEstimate
      ? {
          homePct: detail.analytics.winProbabilityEstimate.homePct,
          awayPct: detail.analytics.winProbabilityEstimate.awayPct,
          basis: detail.analytics.winProbabilityEstimate.basis,
        }
      : null,
    wormSeries: detail.worm,
    manhattanSeries: detail.manhattan,
    hasScores: detail.fieldAvailability.scores,
    hasScorecard: detail.fieldAvailability.scorecard,
    hasBallByBall: detail.fieldAvailability.ballByBall,
    hasLineups: detail.fieldAvailability.lineups,
    hasWorm: detail.fieldAvailability.worm,
    hasManhattan: detail.fieldAvailability.manhattan,
    hasToss: detail.fieldAvailability.toss,
    hasPerBallPlayers: detail.fieldAvailability.perBallPlayers,
    hasPerBallCommentaryText: detail.fieldAvailability.perBallCommentaryText,
    hasPerBallWickets: detail.fieldAvailability.perBallWickets,
    hasPartnerships: Boolean(detail.fieldAvailability.partnerships),
    hasFallOfWickets: Boolean(detail.fieldAvailability.fallOfWickets),
    tossText: detail.toss ?? m.toss ?? null,
    playerOfMatch: detail.playerOfMatch ?? m.playerOfMatch ?? null,
    lineups: detail.lineups ?? [],
    playerImages: detail.playerImages ?? {},
    unavailableNotes: detail.unavailableNotes,
    provider: m.source,
    attribution: m.attribution,
    attributionUrl: m.attributionUrl,
    leadTrailText,
    fetchedAt: m.fetchedAt,
    providerUpdatedAt: detail.providerUpdatedAt,
    stale: options?.stale ?? false,
    delayedMessage: options?.delayedMessage ?? null,
  };

  return {
    matchMeta,
    matchState: activeState,
    innings1State: inn1State,
    inningsStates,
    realDisplay,
  };
}
