import type {
  BatterInningsStat,
  BowlerInningsStat,
  DeliveryEvent,
  DeliveryOutcome,
  DismissalType,
  EngineMatchState,
  ExtraType,
  PredictionBucket,
} from "@/types/cricket";

export interface DeliveryInput {
  runsOffBat: number;
  extras?: number;
  extraType?: ExtraType;
  isWicket?: boolean;
  dismissalType?: DismissalType;
  dismissedBatter?: string;
  nextBatter?: string;
  commentary?: string;
  tacticalNote?: string;
  speedKmh?: number;
  line?: DeliveryEvent["line"];
  length?: DeliveryEvent["length"];
  shotZone?: number;
  shotDistance?: number;
  shotType?: string;
  variation?: string;
  timestamp?: string;
}

export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safeBalls / 6);
  const rem = safeBalls % 6;
  return `${completedOvers}.${rem}`;
}

export function oversToLegalBalls(oversLabel: string): number {
  const [ovStr = "0", ballStr = "0"] = oversLabel.split(".");
  const ov = Number.parseInt(ovStr, 10) || 0;
  const ball = Number.parseInt(ballStr, 10) || 0;
  return ov * 6 + Math.min(5, Math.max(0, ball));
}

export function isLegalDelivery(extraType: ExtraType): boolean {
  return extraType !== "wide" && extraType !== "no-ball";
}

export function calculateStrikeRate(runs: number, balls: number): number {
  if (balls <= 0) return 0;
  return Number(((runs / balls) * 100).toFixed(2));
}

export function calculateEconomy(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs / legalBalls) * 6).toFixed(2));
}

export function calculateRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs / legalBalls) * 6).toFixed(2));
}

export function calculateRequiredRunRate(
  target: number | null,
  currentRuns: number,
  legalBalls: number,
  maxOvers: number,
): number | null {
  if (target === null) return null;
  const remainingRuns = Math.max(0, target - currentRuns);
  const remainingBalls = Math.max(0, maxOvers * 6 - legalBalls);
  if (remainingRuns === 0) return 0;
  if (remainingBalls === 0) return null;
  return Number(((remainingRuns / remainingBalls) * 6).toFixed(2));
}

export function getRemainingInfo(
  target: number | null,
  currentRuns: number,
  legalBalls: number,
  maxOvers: number,
): { runsNeeded: number; ballsRemaining: number } | null {
  if (target === null) return null;
  return {
    runsNeeded: Math.max(0, target - currentRuns),
    ballsRemaining: Math.max(0, maxOvers * 6 - legalBalls),
  };
}

export function getDeliveryOutcome(input: DeliveryInput): DeliveryOutcome {
  if (input.isWicket) return "W";
  const extraType = input.extraType ?? "none";
  if (extraType === "wide") return "WD";
  if (extraType === "no-ball") return "NB";
  if (extraType === "bye") return "B";
  if (extraType === "leg-bye") return "LB";
  if (input.runsOffBat === 6) return "6";
  if (input.runsOffBat === 4) return "4";
  if (input.runsOffBat === 3) return "3";
  if (input.runsOffBat === 2) return "2";
  if (input.runsOffBat === 1) return "1";
  return "dot";
}

function getOrCreateBatter(
  map: Record<string, BatterInningsStat>,
  name: string,
): BatterInningsStat {
  return (
    map[name] ?? {
      name,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      strikeRate: 0,
      dismissal: "not out",
      isOut: false,
      onStrike: false,
    }
  );
}

function getOrCreateBowler(
  map: Record<string, BowlerInningsStat>,
  name: string,
): BowlerInningsStat {
  return (
    map[name] ?? {
      name,
      legalBalls: 0,
      overs: "0.0",
      maidens: 0,
      runs: 0,
      wickets: 0,
      economy: 0,
      wides: 0,
      noBalls: 0,
    }
  );
}

/**
 * Deterministic cricket scoring reducer.
 * Shared by the live match event stream, replay engine, and Admin Ball Simulator.
 */
export function applyDeliveryToState(
  prev: EngineMatchState,
  input: DeliveryInput,
): { state: EngineMatchState; event: DeliveryEvent } {
  const extraType = input.extraType ?? "none";
  const legal = isLegalDelivery(extraType);
  const runsOffBat = Math.max(0, Math.floor(input.runsOffBat));
  const extras = Math.max(
    0,
    Math.floor(input.extras ?? (extraType === "wide" || extraType === "no-ball" ? 1 : 0)),
  );
  const totalDeliveryRuns = runsOffBat + extras;
  const nextLegalBalls = prev.legalBalls + (legal ? 1 : 0);
  const over = Math.floor(prev.legalBalls / 6);
  const ballInOver = (prev.legalBalls % 6) + (legal ? 1 : 0);
  const overLabel = `${over}.${Math.min(6, ballInOver === 0 ? 1 : ballInOver)}`;
  const sequence = prev.sequence + 1;
  const outcome = getDeliveryOutcome(input);

  const event: DeliveryEvent = {
    eventId: `${prev.matchId}-seq-${sequence}`,
    matchId: prev.matchId,
    sequence,
    innings: prev.innings,
    over,
    ballInOver: Math.max(1, ballInOver),
    overLabel,
    timestamp: input.timestamp ?? new Date().toISOString(),
    batter: prev.striker,
    nonStriker: prev.nonStriker,
    bowler: prev.currentBowler,
    runsOffBat,
    extras,
    extraType,
    isLegal: legal,
    isWicket: Boolean(input.isWicket),
    ...(input.dismissalType ? { dismissalType: input.dismissalType } : {}),
    ...(input.isWicket ? { dismissedBatter: input.dismissedBatter ?? prev.striker } : {}),
    outcome,
    commentary:
      input.commentary ??
      buildDefaultCommentary(
        prev.currentBowler,
        prev.striker,
        runsOffBat,
        extraType,
        extras,
        Boolean(input.isWicket),
        input.dismissalType,
      ),
    ...(input.tacticalNote ? { tacticalNote: input.tacticalNote } : {}),
    speedKmh: input.speedKmh ?? 138.4,
    line: input.line ?? "off",
    length: input.length ?? "good",
    shotZone: input.shotZone ?? (runsOffBat >= 4 ? 120 : 210),
    shotDistance: input.shotDistance ?? (runsOffBat === 6 ? 1.05 : runsOffBat === 4 ? 0.98 : 0.45),
    shotType:
      input.shotType ??
      (input.isWicket ? "Dismissal" : runsOffBat >= 4 ? "Boundary drive" : "Worked shot"),
    variation: input.variation ?? "Stock delivery",
    isDemoData: true,
  };

  // Update batters
  const batters: Record<string, BatterInningsStat> = { ...prev.batters };
  const strikerStat = { ...getOrCreateBatter(batters, prev.striker) };
  if (extraType !== "wide") {
    strikerStat.balls += 1;
  }
  strikerStat.runs += runsOffBat;
  if (runsOffBat === 4) strikerStat.fours += 1;
  if (runsOffBat === 6) strikerStat.sixes += 1;
  strikerStat.strikeRate = calculateStrikeRate(strikerStat.runs, strikerStat.balls);
  batters[prev.striker] = strikerStat;

  // Update bowlers
  const bowlers: Record<string, BowlerInningsStat> = { ...prev.bowlers };
  const bowlerStat = { ...getOrCreateBowler(bowlers, prev.currentBowler) };
  if (legal) bowlerStat.legalBalls += 1;
  const bowlerCountsRuns =
    extraType !== "bye" && extraType !== "leg-bye" && extraType !== "penalty";
  if (bowlerCountsRuns) bowlerStat.runs += totalDeliveryRuns;
  if (extraType === "wide") bowlerStat.wides += 1;
  if (extraType === "no-ball") bowlerStat.noBalls += 1;
  if (input.isWicket && input.dismissalType !== "run-out") bowlerStat.wickets += 1;
  bowlerStat.overs = formatOvers(bowlerStat.legalBalls);
  bowlerStat.economy = calculateEconomy(bowlerStat.runs, bowlerStat.legalBalls);
  bowlers[prev.currentBowler] = bowlerStat;

  // Update extras
  const nextExtras = {
    total: prev.extras.total + extras,
    wides: prev.extras.wides + (extraType === "wide" ? extras : 0),
    noBalls: prev.extras.noBalls + (extraType === "no-ball" ? extras : 0),
    byes: prev.extras.byes + (extraType === "bye" ? extras : 0),
    legByes: prev.extras.legByes + (extraType === "leg-bye" ? extras : 0),
    penalty: prev.extras.penalty + (extraType === "penalty" ? extras : 0),
  };

  // Update wickets & fall of wickets
  let nextWickets = prev.wickets;
  let nextStriker = prev.striker;
  let nextNonStriker = prev.nonStriker;
  const fallOfWickets = [...prev.fallOfWickets];
  const partnerships = [...prev.partnerships];
  const activeIdx = partnerships.findIndex((p) => p.active);

  if (activeIdx >= 0) {
    const p = { ...partnerships[activeIdx]! };
    p.runs += totalDeliveryRuns;
    if (legal) p.balls += 1;
    if (p.batter1 === prev.striker) {
      p.batter1Runs += runsOffBat;
      if (extraType !== "wide") p.batter1Balls += 1;
    } else if (p.batter2 === prev.striker) {
      p.batter2Runs += runsOffBat;
      if (extraType !== "wide") p.batter2Balls += 1;
    }
    p.runRate = calculateRunRate(p.runs, p.balls);
    partnerships[activeIdx] = p;
  }

  if (input.isWicket) {
    nextWickets = Math.min(10, prev.wickets + 1);
    const dismissedName = input.dismissedBatter ?? prev.striker;
    const dismissedStat = { ...getOrCreateBatter(batters, dismissedName) };
    dismissedStat.isOut = true;
    dismissedStat.onStrike = false;
    dismissedStat.dismissal = `${input.dismissalType ?? "caught"} b ${prev.currentBowler}`;
    batters[dismissedName] = dismissedStat;

    fallOfWickets.push({
      wicketNumber: nextWickets,
      score: prev.totalRuns + totalDeliveryRuns,
      overLabel,
      batter: dismissedName,
      dismissal: dismissedStat.dismissal,
    });

    if (activeIdx >= 0) {
      partnerships[activeIdx] = { ...partnerships[activeIdx]!, active: false };
    }

    const incoming = input.nextBatter ?? `Batter ${nextWickets + 2}`;
    if (nextWickets < 10) {
      batters[incoming] = getOrCreateBatter(batters, incoming);
      if (dismissedName === prev.striker) nextStriker = incoming;
      else nextNonStriker = incoming;

      partnerships.push({
        wicketsDown: nextWickets,
        batter1: nextStriker,
        batter1Runs: 0,
        batter1Balls: 0,
        batter2: nextNonStriker,
        batter2Runs: 0,
        batter2Balls: 0,
        runs: 0,
        balls: 0,
        runRate: 0,
        active: true,
      });
    }
  }

  // Strike rotation for odd runs off bat or bye/leg-bye
  const runningRuns = extraType === "bye" || extraType === "leg-bye" ? extras : runsOffBat;
  if (!input.isWicket && runningRuns % 2 === 1) {
    [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
  }

  // Over completion
  const overCompleted = legal && nextLegalBalls % 6 === 0;
  let currentOverBalls = [...prev.currentOverBalls, formatBallToken(outcome, totalDeliveryRuns)];
  const overTotals = [...prev.overTotals];
  if (overTotals.length <= over) {
    overTotals.push(totalDeliveryRuns);
  } else {
    overTotals[over] = (overTotals[over] ?? 0) + totalDeliveryRuns;
  }

  if (overCompleted) {
    [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
    currentOverBalls = [];
  }

  Object.keys(batters).forEach((name) => {
    batters[name] = { ...batters[name]!, onStrike: name === nextStriker };
  });

  const nextTotalRuns = prev.totalRuns + totalDeliveryRuns;
  let nextStatus = prev.status;
  if (prev.target !== null && nextTotalRuns >= prev.target) {
    nextStatus = "COMPLETED";
  } else if (nextWickets >= 10 || nextLegalBalls >= prev.maxOvers * 6) {
    nextStatus = prev.innings === 1 ? "INNINGS_BREAK" : "COMPLETED";
  }

  return {
    state: {
      ...prev,
      status: nextStatus,
      totalRuns: nextTotalRuns,
      wickets: nextWickets,
      legalBalls: nextLegalBalls,
      extras: nextExtras,
      striker: nextStriker,
      nonStriker: nextNonStriker,
      currentOverBalls,
      sequence,
      batters,
      bowlers,
      partnerships,
      fallOfWickets,
      events: [event, ...prev.events],
      overTotals,
    },
    event,
  };
}

function formatBallToken(outcome: DeliveryOutcome, totalRuns: number): string {
  if (outcome === "W") return "W";
  if (outcome === "WD") return totalRuns > 1 ? `Wd+${totalRuns - 1}` : "Wd";
  if (outcome === "NB") return totalRuns > 1 ? `Nb+${totalRuns - 1}` : "Nb";
  if (outcome === "B") return `B${totalRuns}`;
  if (outcome === "LB") return `Lb${totalRuns}`;
  if (outcome === "dot") return "0";
  return outcome;
}

function buildDefaultCommentary(
  bowler: string,
  batter: string,
  runsOffBat: number,
  extraType: ExtraType,
  extras: number,
  isWicket: boolean,
  dismissalType?: DismissalType,
): string {
  if (isWicket)
    return `${bowler} to ${batter}, OUT! (${dismissalType ?? "caught"}) Big breakthrough.`;
  if (extraType === "wide") return `${bowler} to ${batter}, wide ball (+${extras}).`;
  if (extraType === "no-ball")
    return `${bowler} to ${batter}, no-ball (+${extras + runsOffBat}). Free hit next.`;
  if (extraType === "bye") return `${bowler} to ${batter}, ${extras} bye(s).`;
  if (extraType === "leg-bye") return `${bowler} to ${batter}, ${extras} leg-bye(s).`;
  if (runsOffBat === 6) return `${bowler} to ${batter}, SIX! Launched cleanly over the rope.`;
  if (runsOffBat === 4) return `${bowler} to ${batter}, FOUR! Pierces the field cleanly.`;
  if (runsOffBat === 0) return `${bowler} to ${batter}, dot ball. Tight line and length.`;
  return `${bowler} to ${batter}, ${runsOffBat} run${runsOffBat === 1 ? "" : "s"}.`;
}

// ---- Prediction Bucket Engine (exact rules: 10 / 3 / 0) ----

export const PREDICTION_BUCKETS: PredictionBucket[] = ["0-5", "6-10", "11+"];

export function runsToBucket(runs: number): PredictionBucket {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}

export function scorePrediction(
  predicted: PredictionBucket,
  actualRuns: number,
): {
  actualBucket: PredictionBucket;
  points: 0 | 3 | 10;
  status: "CORRECT" | "ADJACENT" | "INCORRECT";
} {
  const actualBucket = runsToBucket(actualRuns);
  if (predicted === actualBucket) {
    return { actualBucket, points: 10, status: "CORRECT" };
  }
  const pIdx = PREDICTION_BUCKETS.indexOf(predicted);
  const aIdx = PREDICTION_BUCKETS.indexOf(actualBucket);
  if (Math.abs(pIdx - aIdx) === 1) {
    return { actualBucket, points: 3, status: "ADJACENT" };
  }
  return { actualBucket, points: 0, status: "INCORRECT" };
}

// ---- Transparent Pressure & Momentum Model ----

export interface PressureBreakdown {
  battingPressure: number;
  bowlingPressure: number;
  rrrPressure: number;
  scoringPressure: number;
  wicketPressure: number;
  partnershipStability: number;
  factors: string[];
}

export function computePressureBreakdown(
  target: number | null,
  runs: number,
  wickets: number,
  legalBalls: number,
  maxOvers: number,
  last12BallsRuns: number,
  partnershipRuns: number,
): PressureBreakdown {
  const crr = calculateRunRate(runs, legalBalls);
  const rrr = calculateRequiredRunRate(target, runs, legalBalls, maxOvers) ?? crr;
  const rrrDelta = rrr - crr;
  const rrrPressure = clamp(Math.round(50 + rrrDelta * 11), 10, 96);
  const wicketPressure = clamp(Math.round(wickets * 11.5), 5, 95);
  const scoringPressure = clamp(Math.round(80 - last12BallsRuns * 2.2), 12, 94);
  const partnershipStability = clamp(Math.round(25 + partnershipRuns * 1.15), 15, 95);
  const battingPressure = clamp(
    Math.round(rrrPressure * 0.45 + wicketPressure * 0.3 + scoringPressure * 0.25),
    10,
    98,
  );
  const bowlingPressure = clamp(
    100 - battingPressure + Math.round((partnershipStability - 50) * 0.25),
    8,
    96,
  );

  const factors = [
    `Required rate ${rrr.toFixed(2)} vs current rate ${crr.toFixed(2)} (gap ${rrrDelta >= 0 ? "+" : ""}${rrrDelta.toFixed(2)}).`,
    `${wickets} wicket(s) down with ${Math.max(0, maxOvers * 6 - legalBalls)} legal balls remaining.`,
    `${last12BallsRuns} runs scored in the last 12 legal deliveries.`,
    `Active partnership of ${partnershipRuns} runs offsets wicket pressure.`,
  ];

  return {
    battingPressure,
    bowlingPressure,
    rrrPressure,
    scoringPressure,
    wicketPressure,
    partnershipStability,
    factors,
  };
}

export function computeOverMomentum(overRuns: number, wicketsInOver = 0): number {
  return clamp(Math.round((overRuns - 8.5) * 6 - wicketsInOver * 22), -50, 50);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

// ---- Ordered Event Replay Helper ----

export function mergeOrderedEvents(
  existing: DeliveryEvent[],
  incoming: DeliveryEvent[],
): { events: DeliveryEvent[]; addedCount: number; lastSequence: number } {
  const bySeq = new Map<number, DeliveryEvent>();
  for (const e of existing) bySeq.set(e.sequence, e);
  let addedCount = 0;
  for (const e of incoming) {
    if (!bySeq.has(e.sequence)) {
      bySeq.set(e.sequence, e);
      addedCount += 1;
    }
  }
  const ordered = Array.from(bySeq.values()).sort((a, b) => a.sequence - b.sequence);
  const lastSequence = ordered[ordered.length - 1]?.sequence ?? 0;
  return { events: ordered, addedCount, lastSequence };
}
