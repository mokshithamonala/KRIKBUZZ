/**
 * Explainable, deterministic T20 Win Probability Estimator.
 * Uses strictly current/past released match state (NEVER future deliveries or known final results).
 * Clearly labeled as an estimated analytical indicator, not a guaranteed outcome or betting prediction.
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

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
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

  const phase: WinProbabilityResult["phase"] =
    input.legalBalls < 36
      ? "Powerplay"
      : input.legalBalls < maxBalls - 24
        ? "Middle Overs"
        : "Death Overs";

  // 1st innings: compare projected par score (~170 in 20 overs) adjusted for wickets in hand
  if (input.innings === 1 || input.target === null) {
    const parRate = 8.4;
    const expectedRunsSoFar = (input.legalBalls / 6) * parRate;
    const runDelta = input.runs - expectedRunsSoFar;
    const wicketImpact = (input.wickets - (input.legalBalls / maxBalls) * 5.2) * -8.5;
    const momentum = (input.recentRunsLast12 - 16) * 0.14 - input.recentWicketsLast12 * 0.4;
    const z = runDelta * 0.055 + wicketImpact * 0.045 + momentum * 0.25;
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
      explanation: `1st innings ${phase.toLowerCase()}: comparing ${input.runs}/${input.wickets} against T20 par (~${Math.round(expectedRunsSoFar)} runs) with ${wicketsInHand} wickets in hand.`,
      phase,
    };
  }

  // 2nd innings chase: combine RRR vs CRR, wickets remaining, balls left, and recent momentum
  const runsNeeded = Math.max(0, input.target - input.runs);
  const rrr = (runsNeeded / remainingBalls) * 6;
  const crr = input.legalBalls > 0 ? (input.runs / input.legalBalls) * 6 : 0;
  const resourceFactor = (remainingBalls / maxBalls) * Math.pow(wicketsInHand / 10, 0.72);
  const parRrr = 7.8 + (1 - resourceFactor) * 3.4;
  const rateAdvantage = (parRrr - rrr) * 0.42;
  const wicketBonus = (wicketsInHand - 5) * 0.22;
  const crrMomentum =
    (crr - rrr) * 0.12 + (input.recentRunsLast12 - 16) * 0.06 - input.recentWicketsLast12 * 0.55;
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
