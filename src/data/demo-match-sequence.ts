import { DEMO_SQUADS } from "@/data/demo-squads";
import { type DeliveryInput } from "@/lib/cricket-engine";
import type { DismissalType, EngineMatchState, ExtraType } from "@/types/cricket";

export const DEMO_MATCH_ID = "demo";

const HBH_XI = DEMO_SQUADS.HBH.filter((p) => p.isPlayingXI).map((p) => p.name);
const CPC_XI = DEMO_SQUADS.CPC.filter((p) => p.isPlayingXI).map((p) => p.name);

export const HBH_BOWLERS = [
  "Benji Cole",
  "Farhan Ali",
  "Liam Carter",
  "Mateo Silva",
  "Rohan Desai",
  "Karan Joshi",
] as const;

export const CPC_BOWLERS = [
  "Dev Sandhu",
  "Jack Whitlock",
  "Aarav Bose",
  "Pravin Naidoo",
  "Imran Rahim",
  "Kofi Adeyemi",
] as const;

// Realistic T20 bowling rotation plans (max 4 overs each, no consecutive overs by same bowler)
export const INNINGS_1_BOWLER_PLAN: readonly string[] = [
  "Dev Sandhu", // ov 1
  "Jack Whitlock", // ov 2
  "Dev Sandhu", // ov 3
  "Aarav Bose", // ov 4
  "Pravin Naidoo", // ov 5
  "Jack Whitlock", // ov 6
  "Imran Rahim", // ov 7
  "Pravin Naidoo", // ov 8
  "Kofi Adeyemi", // ov 9
  "Imran Rahim", // ov 10
  "Pravin Naidoo", // ov 11
  "Aarav Bose", // ov 12
  "Imran Rahim", // ov 13
  "Kofi Adeyemi", // ov 14
  "Jack Whitlock", // ov 15
  "Pravin Naidoo", // ov 16
  "Dev Sandhu", // ov 17
  "Aarav Bose", // ov 18
  "Dev Sandhu", // ov 19
  "Jack Whitlock", // ov 20
];

export const INNINGS_2_BOWLER_PLAN: readonly string[] = [
  "Benji Cole", // ov 1
  "Farhan Ali", // ov 2
  "Benji Cole", // ov 3
  "Liam Carter", // ov 4
  "Mateo Silva", // ov 5
  "Farhan Ali", // ov 6
  "Rohan Desai", // ov 7
  "Mateo Silva", // ov 8
  "Karan Joshi", // ov 9
  "Rohan Desai", // ov 10
  "Mateo Silva", // ov 11
  "Liam Carter", // ov 12
  "Rohan Desai", // ov 13
  "Karan Joshi", // ov 14
  "Farhan Ali", // ov 15
  "Mateo Silva", // ov 16
  "Benji Cole", // ov 17
  "Liam Carter", // ov 18
  "Benji Cole", // ov 19
  "Farhan Ali", // ov 20
];

/**
 * Creates the exact fresh starting state for the primary Demo Premier League Match 24.
 * ALWAYS starts at 0/0 (0.0 overs) after the toss (HBH won the toss and elected to bat).
 */
export function createFreshDemoMatchState(): EngineMatchState {
  const opener1 = HBH_XI[0] ?? "Ravi Fernando";
  const opener2 = HBH_XI[1] ?? "Theo Blake";
  const openingBowler = CPC_BOWLERS[0];

  return {
    matchId: DEMO_MATCH_ID,
    format: "T20",
    maxOvers: 20,
    innings: 1,
    target: null,
    status: "LIVE",
    battingTeam: "HBH",
    bowlingTeam: "CPC",
    totalRuns: 0,
    wickets: 0,
    legalBalls: 0,
    extras: {
      total: 0,
      wides: 0,
      noBalls: 0,
      byes: 0,
      legByes: 0,
      penalty: 0,
    },
    striker: opener1,
    nonStriker: opener2,
    currentBowler: openingBowler,
    currentOverBalls: [],
    sequence: 0,
    batters: {
      [opener1]: {
        name: opener1,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        dismissal: "not out",
        isOut: false,
        onStrike: true,
      },
      [opener2]: {
        name: opener2,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        dismissal: "not out",
        isOut: false,
        onStrike: false,
      },
    },
    bowlers: {
      [openingBowler]: {
        name: openingBowler,
        legalBalls: 0,
        overs: "0.0",
        maidens: 0,
        runs: 0,
        wickets: 0,
        economy: 0,
        wides: 0,
        noBalls: 0,
      },
    },
    partnerships: [
      {
        wicketsDown: 0,
        batter1: opener1,
        batter1Runs: 0,
        batter1Balls: 0,
        batter2: opener2,
        batter2Runs: 0,
        batter2Balls: 0,
        runs: 0,
        balls: 0,
        runRate: 0,
        active: true,
      },
    ],
    fallOfWickets: [],
    events: [],
    overTotals: [],
  };
}

/**
 * Transitions seamlessly from completed 1st innings to a fresh 0/0 (0.0 ov) 2nd innings chase.
 */
export function createSecondInningsDemoState(innings1: EngineMatchState): EngineMatchState {
  const opener1 = CPC_XI[0] ?? "Daniel Brooks";
  const opener2 = CPC_XI[1] ?? "Kabir Verma";
  const openingBowler = HBH_BOWLERS[0];
  const target = innings1.totalRuns + 1;

  return {
    matchId: DEMO_MATCH_ID,
    format: "T20",
    maxOvers: 20,
    innings: 2,
    target,
    status: "LIVE",
    battingTeam: "CPC",
    bowlingTeam: "HBH",
    totalRuns: 0,
    wickets: 0,
    legalBalls: 0,
    extras: {
      total: 0,
      wides: 0,
      noBalls: 0,
      byes: 0,
      legByes: 0,
      penalty: 0,
    },
    striker: opener1,
    nonStriker: opener2,
    currentBowler: openingBowler,
    currentOverBalls: [],
    sequence: innings1.sequence,
    batters: {
      [opener1]: {
        name: opener1,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        dismissal: "not out",
        isOut: false,
        onStrike: true,
      },
      [opener2]: {
        name: opener2,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        dismissal: "not out",
        isOut: false,
        onStrike: false,
      },
    },
    bowlers: {
      [openingBowler]: {
        name: openingBowler,
        legalBalls: 0,
        overs: "0.0",
        maidens: 0,
        runs: 0,
        wickets: 0,
        economy: 0,
        wides: 0,
        noBalls: 0,
      },
    },
    partnerships: [
      {
        wicketsDown: 0,
        batter1: opener1,
        batter1Runs: 0,
        batter1Balls: 0,
        batter2: opener2,
        batter2Runs: 0,
        batter2Balls: 0,
        runs: 0,
        balls: 0,
        runRate: 0,
        active: true,
      },
    ],
    fallOfWickets: [],
    events: [],
    overTotals: [],
  };
}

interface RawBallSpec {
  runs: number;
  extraType?: ExtraType;
  extras?: number;
  wicket?: DismissalType;
  line: NonNullable<DeliveryInput["line"]>;
  length: NonNullable<DeliveryInput["length"]>;
  speed: number;
  shotType: string;
  variation: string;
  shotZone: number;
}

const LINES: NonNullable<DeliveryInput["line"]>[] = [
  "off",
  "middle",
  "leg",
  "wide-off",
  "off",
  "middle",
];
const LENGTHS: NonNullable<DeliveryInput["length"]>[] = [
  "good",
  "full",
  "short",
  "yorker",
  "good",
  "full",
];
const SHOT_TYPES = [
  "Cover drive",
  "Pull shot",
  "Flick",
  "Straight punch",
  "Late cut",
  "Lofted drive",
  "Defensive push",
];
const DISMISSALS: DismissalType[] = ["caught", "bowled", "lbw", "caught", "caught"];

/**
 * Deterministic pseudo-random generator (mulberry32) so match flow is identical
 * for all users and tests with zero runtime randomness.
 */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildInningsScript(
  seed: number,
  targetScoreBias: "high" | "chase",
  battingOrder: string[],
): DeliveryInput[] {
  const rng = seededRandom(seed);
  const script: DeliveryInput[] = [];
  let legalBalls = 0;
  let wickets = 0;
  let nextBatterIdx = 2;

  while (legalBalls < 120 && wickets < 10) {
    const over = Math.floor(legalBalls / 6);
    const isPowerplay = over < 6;
    const isDeath = over >= 16;
    const r = rng();

    let runs = 0;
    let extraType: ExtraType = "none";
    let extras = 0;
    let wicket: DismissalType | undefined;

    if (r < 0.045) {
      extraType = "wide";
      extras = 1;
    } else if (r < 0.062) {
      extraType = "no-ball";
      extras = 1;
      runs = rng() < 0.4 ? 1 : rng() < 0.7 ? 0 : 4;
    } else if (r < 0.075) {
      extraType = "leg-bye";
      extras = 1;
    } else {
      const wicketProb =
        targetScoreBias === "chase" ? (isDeath ? 0.065 : 0.042) : isDeath ? 0.07 : 0.048;
      const roll = rng();
      if (roll < wicketProb && wickets < 9) {
        wicket = DISMISSALS[Math.floor(rng() * DISMISSALS.length)]!;
      } else {
        const scoreRoll = rng();
        if (isDeath || (targetScoreBias === "chase" && over >= 12)) {
          if (scoreRoll < 0.16) runs = 0;
          else if (scoreRoll < 0.44) runs = 1;
          else if (scoreRoll < 0.62) runs = 2;
          else if (scoreRoll < 0.84) runs = 4;
          else runs = 6;
        } else if (isPowerplay) {
          if (scoreRoll < 0.3) runs = 0;
          else if (scoreRoll < 0.56) runs = 1;
          else if (scoreRoll < 0.68) runs = 2;
          else if (scoreRoll < 0.9) runs = 4;
          else runs = 6;
        } else {
          if (scoreRoll < 0.28) runs = 0;
          else if (scoreRoll < 0.64) runs = 1;
          else if (scoreRoll < 0.79) runs = 2;
          else if (scoreRoll < 0.81) runs = 3;
          else if (scoreRoll < 0.93) runs = 4;
          else runs = 6;
        }
      }
    }

    const isPace = over < 4 || over >= 14;
    const speed = isPace
      ? Number((133 + rng() * 13).toFixed(1))
      : Number((86 + rng() * 10).toFixed(1));
    const line = LINES[Math.floor(rng() * LINES.length)]!;
    const length = LENGTHS[Math.floor(rng() * LENGTHS.length)]!;
    const shotType = wicket
      ? "Dismissal"
      : runs === 0
        ? "Solid defence"
        : SHOT_TYPES[Math.floor(rng() * SHOT_TYPES.length)]!;
    const variation = isPace
      ? rng() < 0.25
        ? "Off-cutter"
        : rng() < 0.45
          ? "Hard length seam"
          : "Stock seam-up"
      : rng() < 0.35
        ? "Flighted arm ball"
        : "Googly / slider";
    const shotZone = Math.floor(rng() * 360);

    const spec: RawBallSpec = {
      runs,
      ...(extraType !== "none" ? { extraType, extras } : {}),
      ...(wicket ? { wicket } : {}),
      line,
      length,
      speed,
      shotType,
      variation,
      shotZone,
    };

    const nextBatterName = wicket ? battingOrder[nextBatterIdx++] : undefined;
    if (wicket) wickets += 1;
    if (extraType !== "wide" && extraType !== "no-ball") legalBalls += 1;

    script.push({
      runsOffBat: spec.runs,
      ...(spec.extraType ? { extraType: spec.extraType, extras: spec.extras ?? 1 } : {}),
      ...(spec.wicket
        ? {
            isWicket: true,
            dismissalType: spec.wicket,
            ...(nextBatterName ? { nextBatter: nextBatterName } : {}),
          }
        : {}),
      line: spec.line,
      length: spec.length,
      speedKmh: spec.speed,
      shotType: spec.shotType,
      variation: spec.variation,
      shotZone: spec.shotZone,
      shotDistance:
        spec.runs === 6
          ? 1.04
          : spec.runs === 4
            ? 0.96
            : spec.runs >= 2
              ? 0.58
              : spec.runs === 1
                ? 0.36
                : 0.14,
    });
  }

  return script;
}

export const DEMO_INNINGS_1_SCRIPT: readonly DeliveryInput[] = buildInningsScript(
  20261226,
  "high",
  HBH_XI,
);
export const DEMO_INNINGS_2_SCRIPT: readonly DeliveryInput[] = buildInningsScript(
  20261227,
  "chase",
  CPC_XI,
);

export function getBowlerForOver(innings: 1 | 2, legalBalls: number): string {
  const overIdx = Math.min(19, Math.floor(Math.max(0, legalBalls) / 6));
  return innings === 1
    ? (INNINGS_1_BOWLER_PLAN[overIdx] ?? CPC_BOWLERS[0])
    : (INNINGS_2_BOWLER_PLAN[overIdx] ?? HBH_BOWLERS[0]);
}

export interface PotmCandidate {
  name: string;
  team: "HBH" | "CPC";
  points: number;
  summary: string;
}

/**
 * Computes Player of the Match strictly from verified released innings stats
 * using the transparent formula published in DEMO_MATCH_OVERVIEW.potmRule.
 */
export function computePlayerOfTheMatch(
  innings1: EngineMatchState | null,
  innings2: EngineMatchState | null,
): PotmCandidate | null {
  const byName = new Map<
    string,
    {
      team: "HBH" | "CPC";
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      wickets: number;
      bowlRuns: number;
      bowlBalls: number;
    }
  >();

  const addBat = (team: "HBH" | "CPC", state: EngineMatchState | null) => {
    if (!state) return;
    Object.values(state.batters).forEach((b) => {
      const existing = byName.get(b.name) ?? {
        team,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        wickets: 0,
        bowlRuns: 0,
        bowlBalls: 0,
      };
      existing.runs += b.runs;
      existing.balls += b.balls;
      existing.fours += b.fours;
      existing.sixes += b.sixes;
      byName.set(b.name, existing);
    });
  };

  const addBowl = (team: "HBH" | "CPC", state: EngineMatchState | null) => {
    if (!state) return;
    Object.values(state.bowlers).forEach((bw) => {
      const existing = byName.get(bw.name) ?? {
        team,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        wickets: 0,
        bowlRuns: 0,
        bowlBalls: 0,
      };
      existing.wickets += bw.wickets;
      existing.bowlRuns += bw.runs;
      existing.bowlBalls += bw.legalBalls;
      byName.set(bw.name, existing);
    });
  };

  addBat("HBH", innings1);
  addBowl("CPC", innings1);
  addBat("CPC", innings2);
  addBowl("HBH", innings2);

  let best: PotmCandidate | null = null;
  byName.forEach((stats, name) => {
    const batPts = stats.runs + stats.fours * 0.5 + stats.sixes;
    const bowlPts = stats.wickets * 25;
    const econ = stats.bowlBalls > 0 ? (stats.bowlRuns / stats.bowlBalls) * 6 : 99;
    const econBonus = stats.bowlBalls >= 12 ? Math.max(0, (8.5 - econ) * 4) : 0;
    const points = Number((batPts + bowlPts + econBonus).toFixed(1));
    if (points <= 0) return;

    const parts: string[] = [];
    if (stats.runs > 0 || stats.balls > 0) parts.push(`${stats.runs} (${stats.balls})`);
    if (stats.wickets > 0 || stats.bowlBalls >= 6) {
      const ov = `${Math.floor(stats.bowlBalls / 6)}.${stats.bowlBalls % 6}`;
      parts.push(`${stats.wickets}/${stats.bowlRuns} in ${ov}`);
    }
    const candidate: PotmCandidate = {
      name,
      team: stats.team,
      points,
      summary: parts.join(" · ") || `${points} pts`,
    };
    if (!best || candidate.points > best.points) {
      best = candidate;
    }
  });

  return best;
}

export function getMatchResultText(
  innings1: EngineMatchState | null,
  innings2: EngineMatchState | null,
): string | null {
  if (!innings1 || !innings2 || innings2.status !== "COMPLETED") return null;
  const target = innings1.totalRuns + 1;
  if (innings2.totalRuns >= target) {
    const wicketsLeft = Math.max(0, 10 - innings2.wickets);
    const ballsLeft = Math.max(0, innings2.maxOvers * 6 - innings2.legalBalls);
    return `Capital Chargers won by ${wicketsLeft} wicket${wicketsLeft === 1 ? "" : "s"} (${ballsLeft} ball${ballsLeft === 1 ? "" : "s"} remaining)`;
  }
  if (innings2.totalRuns === innings1.totalRuns) {
    return "Match Tied";
  }
  const margin = innings1.totalRuns - innings2.totalRuns;
  return `Harbour Hurricanes won by ${margin} run${margin === 1 ? "" : "s"}`;
}
