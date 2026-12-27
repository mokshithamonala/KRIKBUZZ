import { formatOvers } from "@/lib/cricket-engine";
import { teams } from "@/lib/demo-data";
import type { EngineMatchState } from "@/types/cricket";

export interface DynamicQuizQuestion {
  id: string;
  trigger: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  points: number;
  explanation: string;
}

export interface RealQuizMeta {
  battingTeamName: string;
  bowlingTeamName: string;
  homeName: string;
  awayName: string;
  statusText?: string | null;
  resultText?: string | null;
  winner?: string | null;
  currentRunRate?: number | null;
  hasPerBallPlayers?: boolean;
}

function isNamedPlayer(name: string): boolean {
  const clean = name.trim().toLowerCase();
  return (
    clean.length > 0 &&
    clean !== "unknown" &&
    !clean.includes("(name omitted)") &&
    !clean.startsWith("batter #") &&
    !clean.startsWith("bowler #")
  );
}

function uniqueShuffle(
  correct: string,
  distractors: string[],
): { options: string[]; correctIndex: number } {
  const clean = [correct];
  for (const d of distractors) {
    if (d && !clean.some((c) => c.toLowerCase() === d.toLowerCase())) {
      clean.push(d);
    }
    if (clean.length === 4) break;
  }
  while (clean.length < 4) {
    clean.push(`Option ${clean.length + 1}`);
  }
  // Deterministic rotation based on string length so options don't jump on re-render
  const shift = correct.length % clean.length;
  const rotated = clean.map((_, idx) => clean[(idx + shift) % clean.length]!);
  return {
    options: rotated,
    correctIndex: rotated.indexOf(correct),
  };
}

/**
 * Generates grounded, verifiable quiz questions strictly from already-released
 * deliveries and/or verified scorecard rows inside `matchState` (and `innings1State`).
 * NEVER invents player names, scores, wickets, or future deliveries.
 */
export function buildDynamicQuizQuestions(
  matchState: EngineMatchState,
  innings1State: EngineMatchState | null,
  cycleKey: string,
  realMeta?: RealQuizMeta,
): DynamicQuizQuestion[] {
  const questions: DynamicQuizQuestion[] = [];
  const chronological = [...matchState.events].sort((a, b) => a.sequence - b.sequence);

  const battingName =
    realMeta?.battingTeamName || teams[matchState.battingTeam]?.name || matchState.battingTeam;
  const bowlingName =
    realMeta?.bowlingTeamName || teams[matchState.bowlingTeam]?.name || matchState.bowlingTeam;

  const namedBatters = Object.values(matchState.batters)
    .filter((b) => isNamedPlayer(b.name))
    .sort((a, b) => b.runs - a.runs);
  const namedBowlers = Object.values(matchState.bowlers)
    .filter((b) => isNamedPlayer(b.name))
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs);

  if (
    chronological.length === 0 &&
    namedBatters.length === 0 &&
    namedBowlers.length === 0 &&
    matchState.totalRuns === 0 &&
    !realMeta?.resultText
  ) {
    return [];
  }

  // 1. Completed over runs question (uses latest completed over from verified deliveries)
  const completedOverIndex = Math.floor(matchState.legalBalls / 6);
  if (chronological.length > 0 && completedOverIndex >= 1) {
    const targetOv = completedOverIndex - 1;
    const ovBalls = chronological.filter((e) => e.over === targetOv);
    if (ovBalls.length > 0) {
      const ovRuns = ovBalls.reduce((s, d) => s + d.runsOffBat + d.extras, 0);
      const ovWkts = ovBalls.filter((e) => e.isWicket).length;
      const correct = `${ovRuns} run${ovRuns === 1 ? "" : "s"}`;
      const distractors = [
        `${Math.max(0, ovRuns - 3)} run${Math.max(0, ovRuns - 3) === 1 ? "" : "s"}`,
        `${ovRuns + 4} runs`,
        `${ovRuns + 7} runs`,
      ];
      const { options, correctIndex } = uniqueShuffle(correct, distractors);
      questions.push({
        id: `${cycleKey}-i${matchState.innings}-ov${targetOv + 1}-runs`,
        trigger: `Over ${targetOv + 1} complete`,
        prompt: `How many total runs were scored by ${battingName} in Over ${targetOv + 1}?`,
        options,
        correctIndex,
        points: 15,
        explanation: `Over ${targetOv + 1} produced ${ovRuns} run${ovRuns === 1 ? "" : "s"}${
          realMeta?.hasPerBallPlayers === false
            ? ""
            : ` (${ovWkts} wicket${ovWkts === 1 ? "" : "s"})`
        } from ${ovBalls.length} recorded deliveries.`,
      });

      // 2. Boundaries in that completed over
      const boundaries = ovBalls.filter((d) => d.runsOffBat === 4 || d.runsOffBat === 6).length;
      const bCorrect = `${boundaries} boundar${boundaries === 1 ? "y" : "ies"}`;
      const bDistractors = [
        `${boundaries + 1} boundar${boundaries + 1 === 1 ? "y" : "ies"}`,
        `${boundaries + 2} boundaries`,
        `${Math.max(0, boundaries - 1)} boundar${Math.max(0, boundaries - 1) === 1 ? "y" : "ies"}`,
      ];
      const bChoice = uniqueShuffle(bCorrect, bDistractors);
      questions.push({
        id: `${cycleKey}-i${matchState.innings}-ov${targetOv + 1}-boundaries`,
        trigger: `Over ${targetOv + 1} summary`,
        prompt: `How many boundaries (4s and 6s) were hit in Over ${targetOv + 1}?`,
        options: bChoice.options,
        correctIndex: bChoice.correctIndex,
        points: 15,
        explanation: `${boundaries} boundary shot${boundaries === 1 ? "" : "s"} (4s/6s) were recorded in Over ${targetOv + 1}.`,
      });
    }
  }

  // 3. Leading run-scorer (verified scorecard or live engine batters)
  if (namedBatters.length >= 2 && namedBatters[0]!.runs > namedBatters[1]!.runs) {
    const leader = namedBatters[0]!;
    const otherNames = namedBatters.slice(1).map((b) => b.name);
    const bowlerFallback = namedBowlers.map((b) => b.name);
    const choice = uniqueShuffle(leader.name, [...otherNames, ...bowlerFallback]);
    questions.push({
      id: `${cycleKey}-i${matchState.innings}-top-scorer-${Math.floor(matchState.legalBalls / 12)}`,
      trigger: `At ${formatOvers(matchState.legalBalls)} overs`,
      prompt: `Who is the leading run-scorer for ${battingName} in Innings ${matchState.innings}?`,
      options: choice.options,
      correctIndex: choice.correctIndex,
      points: 20,
      explanation: `${leader.name} leads with ${leader.runs} run${leader.runs === 1 ? "" : "s"} off ${leader.balls} ball${leader.balls === 1 ? "" : "s"}.`,
    });
  }

  // 4. Most sixes in the innings (verified scorecard)
  if (namedBatters.length >= 2) {
    const bySixes = [...namedBatters].sort((a, b) => b.sixes - a.sixes);
    if (bySixes[0]!.sixes > 0 && bySixes[0]!.sixes > bySixes[1]!.sixes) {
      const sixLeader = bySixes[0]!;
      const choice = uniqueShuffle(sixLeader.name, [
        ...bySixes.slice(1).map((b) => b.name),
        ...namedBowlers.map((b) => b.name),
      ]);
      questions.push({
        id: `${cycleKey}-i${matchState.innings}-most-sixes`,
        trigger: "Power hitting",
        prompt: `Which ${battingName} batter hit the most sixes in Innings ${matchState.innings}?`,
        options: choice.options,
        correctIndex: choice.correctIndex,
        points: 15,
        explanation: `${sixLeader.name} hit ${sixLeader.sixes} six${sixLeader.sixes === 1 ? "" : "es"} in this innings.`,
      });
    }
  }

  // 5. Leading wicket-taker (verified scorecard)
  if (
    namedBowlers.length >= 2 &&
    namedBowlers[0]!.wickets > 0 &&
    namedBowlers[0]!.wickets > namedBowlers[1]!.wickets
  ) {
    const topBowl = namedBowlers[0]!;
    const choice = uniqueShuffle(topBowl.name, [
      ...namedBowlers.slice(1).map((b) => b.name),
      ...namedBatters.map((b) => b.name),
    ]);
    questions.push({
      id: `${cycleKey}-i${matchState.innings}-top-bowler`,
      trigger: "Bowling chart",
      prompt: `Which ${bowlingName} bowler has taken the most wickets in Innings ${matchState.innings}?`,
      options: choice.options,
      correctIndex: choice.correctIndex,
      points: 20,
      explanation: `${topBowl.name} has figures of ${topBowl.wickets}/${topBowl.runs} (${topBowl.overs} ov).`,
    });
  }

  // 6. Highest strike rate (min 10 balls faced, verified scorecard)
  const qualifiedSr = namedBatters
    .filter((b) => b.balls >= 10)
    .sort((a, b) => b.strikeRate - a.strikeRate);
  if (qualifiedSr.length >= 2 && qualifiedSr[0]!.strikeRate > qualifiedSr[1]!.strikeRate + 1) {
    const srLeader = qualifiedSr[0]!;
    const choice = uniqueShuffle(srLeader.name, [
      ...qualifiedSr.slice(1).map((b) => b.name),
      ...namedBatters.filter((b) => b.name !== srLeader.name).map((b) => b.name),
    ]);
    questions.push({
      id: `${cycleKey}-i${matchState.innings}-best-sr`,
      trigger: "Strike rate",
      prompt: `Which batter (10+ balls) holds the highest strike rate in Innings ${matchState.innings}?`,
      options: choice.options,
      correctIndex: choice.correctIndex,
      points: 15,
      explanation: `${srLeader.name} scored ${srLeader.runs} off ${srLeader.balls} balls (SR ${srLeader.strikeRate.toFixed(1)}).`,
    });
  }

  // 7. Latest wicket-taker question (ONLY when per-ball player data is present)
  if (realMeta?.hasPerBallPlayers !== false) {
    const lastWicket = [...chronological].reverse().find((e) => e.isWicket);
    if (lastWicket && isNamedPlayer(lastWicket.bowler) && isNamedPlayer(lastWicket.batter)) {
      const bowlerNames = Object.keys(matchState.bowlers).filter(
        (n) => n !== lastWicket.bowler && isNamedPlayer(n),
      );
      if (bowlerNames.length >= 1) {
        const wChoice = uniqueShuffle(lastWicket.bowler, [
          ...bowlerNames,
          ...Object.keys(matchState.batters).filter(
            (n) => n !== lastWicket.batter && isNamedPlayer(n),
          ),
        ]);
        questions.push({
          id: `${cycleKey}-i${matchState.innings}-wkt-${lastWicket.sequence}`,
          trigger: `Wicket at ${lastWicket.overLabel}`,
          prompt: `Which bowler dismissed ${lastWicket.batter} at ${lastWicket.overLabel}?`,
          options: wChoice.options,
          correctIndex: wChoice.correctIndex,
          points: 20,
          explanation: `${lastWicket.bowler} took the wicket of ${lastWicket.batter} at ${lastWicket.overLabel}.`,
        });
      }
    }
  }

  // 8. Innings score / run-rate question for real matches lacking player names
  if (realMeta && matchState.totalRuns > 0) {
    const runs = matchState.totalRuns;
    const scoreStr = `${runs}/${matchState.wickets}`;
    const sChoice = uniqueShuffle(scoreStr, [
      `${Math.max(0, runs - 14)}/${matchState.wickets}`,
      `${runs + 11}/${Math.min(10, matchState.wickets + 1)}`,
      `${runs + 23}/${matchState.wickets}`,
    ]);
    questions.push({
      id: `${cycleKey}-i${matchState.innings}-score`,
      trigger: `Innings ${matchState.innings} total`,
      prompt: `What is ${battingName}'s recorded score in Innings ${matchState.innings}?`,
      options: sChoice.options,
      correctIndex: sChoice.correctIndex,
      points: 10,
      explanation: `${battingName} recorded ${scoreStr} in ${formatOvers(matchState.legalBalls)} overs.`,
    });
  }

  if (realMeta?.currentRunRate && realMeta.currentRunRate > 0) {
    const crr = realMeta.currentRunRate;
    const crrStr = crr.toFixed(2);
    const cChoice = uniqueShuffle(crrStr, [
      Math.max(0.5, crr - 1.25).toFixed(2),
      (crr + 1.1).toFixed(2),
      (crr + 2.35).toFixed(2),
    ]);
    questions.push({
      id: `${cycleKey}-crr`,
      trigger: "Run rate",
      prompt: `What is ${battingName}'s current run rate (runs per over)?`,
      options: cChoice.options,
      correctIndex: cChoice.correctIndex,
      points: 10,
      explanation: `Calculated from verified runs and overs: ${crrStr} runs per over.`,
    });
  }

  // 9. First-innings target check during chase
  if (matchState.innings === 2 && innings1State && matchState.target !== null) {
    const t = matchState.target;
    const tChoice = uniqueShuffle(String(t), [String(t - 5), String(t + 6), String(t + 12)]);
    questions.push({
      id: `${cycleKey}-i2-target`,
      trigger: "Chase target",
      prompt: `What target is ${battingName} chasing in the 2nd innings?`,
      options: tChoice.options,
      correctIndex: tChoice.correctIndex,
      points: 10,
      explanation: `After Innings 1 finished on ${innings1State.totalRuns}/${innings1State.wickets}, the target is ${t}.`,
    });
  }

  return questions;
}
