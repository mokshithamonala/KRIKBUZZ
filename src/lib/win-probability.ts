/**
 * Explainable, deterministic Cricket Win Probability Estimator.
 * Supports limited-overs (T20 / ODI / T10) and multi-innings Test / First-Class cricket.
 * Uses strictly verified current/past match state (NEVER future deliveries, random numbers, or LLMs).
 * Clearly labeled as an uncalibrated analytical estimate, not betting odds or a guarantee.
 */

export interface WinProbabilityInput {
  innings: 1 | 2;
  runs: number;
  wickets: number;
  legalBalls: number;
  maxOvers: number;
  target: number | null;
  recentRunsLast12: number;
  recentWicketsLast12: number;
  status: string;
  format?: "T20" | "ODI" | "T10" | "TEST";
  battingTeamWonToss?: boolean;
}

export interface WinProbabilityResult {
  battingWinPct: number;
  bowlingWinPct: number;
  available: boolean;
  label: string;
  explanation: string;
  phase:
    | "Pre-Match"
    | "Powerplay"
    | "Middle Overs"
    | "Death Overs"
    | "Completed"
    | "Tied"
    | "Unavailable";
}

export interface RealMatchProbabilityInput {
  formatLabel?: string | null;
  status: string; // e.g., Live, Innings Break, Delayed, Upcoming, Completed, Abandoned, Cancelled
  resultText?: string | null;
  homeName: string;
  awayName: string;
  inningsScores: Array<{
    teamSide: "home" | "away" | "unknown";
    teamName?: string;
    runs: number;
    wickets: number;
    legalBalls: number;
    superOver?: boolean;
  }>;
  target?: number | null;
  maxOvers?: number | null;
  statusText?: string | null;
}

export interface RealMatchProbabilityResult {
  available: boolean;
  isTest: boolean;
  isCompleted: boolean;
  isPreMatch: boolean;
  homeWinPct: number;
  awayWinPct: number;
  drawPct: number | null;
  label: string;
  basis: string;
  explanation: string;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function parRateForOvers(maxOvers: number, format?: string): number {
  const f = (format ?? "").toUpperCase();
  if (f.includes("T10") || maxOvers <= 10) return 10.2;
  if (f.includes("ODI") || f.includes("LIST A") || maxOvers >= 40) return 5.6;
  if (maxOvers <= 20) return 8.4;
  return 6.4;
}

export function estimateWinProbability(input: WinProbabilityInput): WinProbabilityResult {
  if (
    !Number.isFinite(input.maxOvers) ||
    input.maxOvers <= 0 ||
    !Number.isFinite(input.runs) ||
    input.runs < 0 ||
    !Number.isFinite(input.legalBalls) ||
    input.legalBalls < 0
  ) {
    return {
      battingWinPct: 50,
      bowlingWinPct: 50,
      available: false,
      label: "Probability unavailable",
      explanation: "Insufficient match state data to compute an analytical estimate.",
      phase: "Unavailable",
    };
  }

  const maxBalls = Math.max(6, input.maxOvers * 6);
  const remainingBalls = Math.max(0, maxBalls - input.legalBalls);
  const wicketsInHand = Math.max(0, 10 - input.wickets);
  const normStatus = input.status.toUpperCase();

  // Completed / Abandoned / Cancelled MUST always short-circuit before any live phase calculation
  if (normStatus === "ABANDONED" || normStatus === "CANCELLED" || normStatus === "NO_RESULT") {
    return {
      battingWinPct: 50,
      bowlingWinPct: 50,
      available: false,
      label: "No Result",
      explanation: "Match ended without a result — analytical estimate disabled.",
      phase: "Completed",
    };
  }

  if (input.innings === 2 && input.target !== null) {
    const runsNeeded = Math.max(0, input.target - input.runs);
    if (runsNeeded === 0) {
      return {
        battingWinPct: 100,
        bowlingWinPct: 0,
        available: true,
        label: "Final Result · Target Achieved",
        explanation: "Target achieved — batting side won the match.",
        phase: "Completed",
      };
    }
    if (remainingBalls === 0 || wicketsInHand === 0 || normStatus === "COMPLETED") {
      if (input.runs === input.target - 1) {
        return {
          battingWinPct: 50,
          bowlingWinPct: 50,
          available: true,
          label: "Final Result · Match Tied",
          explanation: "Scores finished level at the end of the match.",
          phase: "Tied",
        };
      }
      return {
        battingWinPct: 0,
        bowlingWinPct: 100,
        available: true,
        label: "Final Result · Target Defended",
        explanation: `Bowling side won by ${Math.max(1, input.target - 1 - input.runs)} runs.`,
        phase: "Completed",
      };
    }
  }

  if (normStatus === "COMPLETED") {
    return {
      battingWinPct: 50,
      bowlingWinPct: 50,
      available: false,
      label: "Match Completed",
      explanation: "Match is complete — live win probability is no longer active.",
      phase: "Completed",
    };
  }

  // Neutral starting estimate before first ball
  if (input.innings === 1 && input.legalBalls === 0 && input.runs === 0 && input.wickets === 0) {
    return {
      battingWinPct: 50,
      bowlingWinPct: 50,
      available: true,
      label: "Evenly poised",
      explanation: "Neutral 50/50 starting estimate prior to the first delivery.",
      phase: "Pre-Match",
    };
  }

  const ppBalls = input.maxOvers >= 40 ? 60 : Math.min(36, Math.round(maxBalls * 0.3));
  const deathBalls = input.maxOvers >= 40 ? 60 : Math.min(24, Math.round(maxBalls * 0.2));
  const phase: WinProbabilityResult["phase"] =
    input.legalBalls < ppBalls
      ? "Powerplay"
      : input.legalBalls < maxBalls - deathBalls
        ? "Middle Overs"
        : "Death Overs";

  const parRate = parRateForOvers(input.maxOvers, input.format);
  const formatTag =
    input.format ?? (input.maxOvers >= 40 ? "ODI" : input.maxOvers <= 10 ? "T10" : "T20");

  // 1st innings: compare against format par rate adjusted for wickets in hand
  if (input.innings === 1 || input.target === null) {
    const expectedRunsSoFar = (input.legalBalls / 6) * parRate;
    const runDelta = input.runs - expectedRunsSoFar;
    const expectedWickets = (input.legalBalls / maxBalls) * (input.maxOvers >= 40 ? 6.2 : 5.2);
    const wicketImpact = (input.wickets - expectedWickets) * -8.5;
    const expectedLast12 = parRate * 2;
    const momentum =
      (input.recentRunsLast12 - expectedLast12) * 0.12 - input.recentWicketsLast12 * 0.4;
    const runScale = input.maxOvers >= 40 ? 0.032 : 0.055;
    const z = runDelta * runScale + wicketImpact * 0.045 + momentum * 0.22;
    const batPct = clamp(Math.round(sigmoid(z) * 100), 12, 88);
    return {
      battingWinPct: batPct,
      bowlingWinPct: 100 - batPct,
      available: true,
      label:
        batPct >= 62
          ? "Batting side ahead of par"
          : batPct <= 38
            ? "Bowling side applying pressure"
            : "Balanced contest",
      explanation: `1st innings ${phase.toLowerCase()}: comparing ${input.runs}/${input.wickets} against ${formatTag} par (~${Math.round(expectedRunsSoFar)} runs) with ${wicketsInHand} wickets in hand.`,
      phase,
    };
  }

  // 2nd innings chase: combine RRR vs CRR, wickets remaining, balls left, and recent momentum
  const runsNeeded = Math.max(0, input.target - input.runs);
  const rrr = (runsNeeded / remainingBalls) * 6;
  const crr = input.legalBalls > 0 ? (input.runs / input.legalBalls) * 6 : 0;
  const resourceFactor = (remainingBalls / maxBalls) * Math.pow(wicketsInHand / 10, 0.72);
  const basePar = parRate * 0.92;
  const parRrr = basePar + (1 - resourceFactor) * (input.maxOvers >= 40 ? 2.4 : 3.4);
  const rateAdvantage = (parRrr - rrr) * (input.maxOvers >= 40 ? 0.58 : 0.42);
  const wicketBonus = (wicketsInHand - 5) * 0.22;
  const crrMomentum =
    (crr - rrr) * 0.12 +
    (input.recentRunsLast12 - parRate * 2) * 0.05 -
    input.recentWicketsLast12 * 0.55;
  const batPct = clamp(Math.round(sigmoid(rateAdvantage + wicketBonus + crrMomentum) * 100), 2, 98);

  return {
    battingWinPct: batPct,
    bowlingWinPct: 100 - batPct,
    available: true,
    label:
      batPct >= 70
        ? "Strong chase position"
        : batPct <= 30
          ? "Defending side in command"
          : "Tight chase",
    explanation: `Need ${runsNeeded} off ${remainingBalls} (RRR ${rrr.toFixed(2)}) with ${wicketsInHand} wickets in hand; CRR ${crr.toFixed(2)}.`,
    phase,
  };
}

/**
 * Deterministic analytical estimator for verified real-world matches (T20, ODI, T10, and Test/First-Class).
 * Never fabricates probabilities for missing/invalid states, completed fixtures, or no-result matches.
 */
export function estimateRealMatchWinProbability(
  input: RealMatchProbabilityInput,
): RealMatchProbabilityResult {
  const normStatus = input.status.trim().toLowerCase();
  const fmtRaw = (input.formatLabel ?? "").toUpperCase();
  const isTest =
    fmtRaw.includes("TEST") ||
    fmtRaw.includes("FIRST-CLASS") ||
    fmtRaw.includes("FC") ||
    fmtRaw.includes("RANJI") ||
    fmtRaw.includes("SHIELD") ||
    input.inningsScores.filter((i) => !i.superOver).length > 2;

  if (
    normStatus === "abandoned" ||
    normStatus === "cancelled" ||
    normStatus === "no result" ||
    normStatus === "no_result"
  ) {
    return {
      available: false,
      isTest,
      isCompleted: true,
      isPreMatch: false,
      homeWinPct: 50,
      awayWinPct: 50,
      drawPct: isTest ? 0 : null,
      label: "No Result",
      basis: "Match ended without a result",
      explanation: "Analytical estimate is disabled for abandoned or cancelled matches.",
    };
  }

  if (normStatus === "completed" || Boolean(input.resultText)) {
    return {
      available: false,
      isTest,
      isCompleted: true,
      isPreMatch: false,
      homeWinPct: 50,
      awayWinPct: 50,
      drawPct: isTest ? 0 : null,
      label: "Match Completed",
      basis: "Official result recorded",
      explanation: input.resultText ?? "Match completed — live analytical estimate closed.",
    };
  }

  const mainInnings = input.inningsScores.filter((i) => !i.superOver);
  if (normStatus === "upcoming" || mainInnings.length === 0) {
    return {
      available: true,
      isTest,
      isCompleted: false,
      isPreMatch: true,
      homeWinPct: isTest ? 35 : 50,
      awayWinPct: isTest ? 35 : 50,
      drawPct: isTest ? 30 : null,
      label: isTest ? "Pre-Match Baseline" : "Pre-Match · Evenly poised",
      basis: "Analytical pre-match baseline",
      explanation: isTest
        ? "Balanced starting estimate prior to play (35% each side, 30% draw baseline)."
        : "Neutral 50/50 starting estimate prior to the first verified score update.",
    };
  }

  // Test / First-Class 3-way estimator: Home Win + Draw + Away Win = 100
  if (isTest) {
    const homeRuns = mainInnings
      .filter((i) => i.teamSide === "home")
      .reduce((acc, i) => acc + i.runs, 0);
    const awayRuns = mainInnings
      .filter((i) => i.teamSide === "away")
      .reduce((acc, i) => acc + i.runs, 0);
    const latest = mainInnings[mainInnings.length - 1]!;
    const lead = homeRuns - awayRuns; // +ve favors home, -ve favors away
    const wicketsInHand = Math.max(0, 10 - latest.wickets);
    const innCount = mainInnings.length;

    // Approximate day/time progress from total legal balls across all innings (max ~450 overs in 5-day Test)
    const totalBalls = mainInnings.reduce((acc, i) => acc + Math.max(0, i.legalBalls), 0);
    const progress = clamp(totalBalls / (450 * 6), 0.05, 0.96);

    // Wickets in hand advantage for current batting side
    const batAdvantage = (wicketsInHand - 5) * 28;
    const adjustedLead =
      latest.teamSide === "home"
        ? lead + batAdvantage * 0.45
        : latest.teamSide === "away"
          ? lead - batAdvantage * 0.45
          : lead;

    // Strength scales as match advances into 3rd / 4th innings
    const leverageScale = innCount >= 4 ? 0.018 : innCount === 3 ? 0.011 : 0.0075;
    const decisiveProb = clamp(
      sigmoid((Math.abs(adjustedLead) - (1 - progress) * 140) * 0.0075 + (progress - 0.5) * 1.4),
      0.22,
      0.94,
    );

    // When chasing in 4th innings with explicit target
    if (innCount >= 4 && typeof input.target === "number" && input.target > 0) {
      const battingIsHome = latest.teamSide === "home";
      const runsNeeded = Math.max(0, input.target - latest.runs);
      const chaseZ = (wicketsInHand - 5) * 0.55 - (runsNeeded - 90) * 0.016;
      const batWinShare = clamp(sigmoid(chaseZ), 0.04, 0.96);
      const drawPct = clamp(Math.round((1 - decisiveProb) * 100), 4, 42);
      const rem = 100 - drawPct;
      const batPct = Math.round(rem * batWinShare);
      const bowlPct = rem - batPct;
      const homeWinPct = battingIsHome ? batPct : bowlPct;
      const awayWinPct = battingIsHome ? bowlPct : batPct;
      const leader =
        homeWinPct > awayWinPct && homeWinPct >= drawPct
          ? `${input.homeName} favored`
          : awayWinPct > homeWinPct && awayWinPct >= drawPct
            ? `${input.awayName} favored`
            : "Draw remains strong";
      return {
        available: true,
        isTest: true,
        isCompleted: false,
        isPreMatch: false,
        homeWinPct,
        awayWinPct,
        drawPct,
        label: `4th Innings · ${leader}`,
        basis: "Analytical Test model",
        explanation: `4th-innings chase: target ${input.target}, need ${runsNeeded} with ${wicketsInHand} wickets in hand (aggregate ${homeRuns} vs ${awayRuns}).`,
      };
    }

    const homeShare = clamp(sigmoid(adjustedLead * leverageScale), 0.08, 0.92);
    const drawPct = clamp(Math.round((1 - decisiveProb) * 100), 6, 56);
    const rem = 100 - drawPct;
    const homeWinPct = Math.round(rem * homeShare);
    const awayWinPct = rem - homeWinPct;
    const leadText =
      lead > 0
        ? `${input.homeName} lead by ${lead} runs`
        : lead < 0
          ? `${input.awayName} lead by ${Math.abs(lead)} runs`
          : "Scores level";
    return {
      available: true,
      isTest: true,
      isCompleted: false,
      isPreMatch: false,
      homeWinPct,
      awayWinPct,
      drawPct,
      label: `Innings ${innCount} · ${lead === 0 ? "Even contest" : lead > 0 ? `${input.homeName} ahead` : `${input.awayName} ahead`}`,
      basis: "Analytical Test model",
      explanation: `${leadText} (${homeRuns} vs ${awayRuns}) with ${wicketsInHand} wickets in hand in innings ${innCount}.`,
    };
  }

  // Limited-overs real match (T20, ODI, T10)
  const inferredMaxOvers =
    input.maxOvers && input.maxOvers > 0
      ? input.maxOvers
      : fmtRaw.includes("ODI") || fmtRaw.includes("LIST A")
        ? 50
        : fmtRaw.includes("T10")
          ? 10
          : 20;
  const latest = mainInnings[mainInnings.length - 1]!;
  const isSecondInn = mainInnings.length >= 2;
  const firstInnRuns = isSecondInn ? (mainInnings[0]?.runs ?? 0) : null;
  const target =
    isSecondInn && typeof input.target === "number" && input.target > 0
      ? input.target
      : isSecondInn && firstInnRuns !== null
        ? firstInnRuns + 1
        : null;

  const est = estimateWinProbability({
    innings: isSecondInn ? 2 : 1,
    runs: latest.runs,
    wickets: latest.wickets,
    legalBalls: latest.legalBalls,
    maxOvers: inferredMaxOvers,
    target,
    recentRunsLast12:
      latest.legalBalls > 0
        ? (latest.runs / latest.legalBalls) * 12
        : parRateForOvers(inferredMaxOvers, input.formatLabel ?? undefined) * 2,
    recentWicketsLast12: 0,
    status: input.status,
    format: inferredMaxOvers >= 40 ? "ODI" : inferredMaxOvers <= 10 ? "T10" : "T20",
  });

  if (!est.available) {
    return {
      available: false,
      isTest: false,
      isCompleted: est.phase === "Completed",
      isPreMatch: false,
      homeWinPct: 50,
      awayWinPct: 50,
      drawPct: null,
      label: est.label,
      basis: "Insufficient data",
      explanation: est.explanation,
    };
  }

  const battingIsHome =
    latest.teamSide === "home" || (latest.teamSide === "unknown" && !isSecondInn);
  const homeWinPct = battingIsHome ? est.battingWinPct : est.bowlingWinPct;
  const awayWinPct = 100 - homeWinPct;

  return {
    available: true,
    isTest: false,
    isCompleted: false,
    isPreMatch: est.phase === "Pre-Match",
    homeWinPct,
    awayWinPct,
    drawPct: null,
    label: est.label,
    basis: `Analytical ${inferredMaxOvers >= 40 ? "ODI" : inferredMaxOvers <= 10 ? "T10" : "T20"} model`,
    explanation: est.explanation,
  };
}
