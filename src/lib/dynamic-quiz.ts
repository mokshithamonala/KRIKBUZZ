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
 * deliveries inside `matchState` (and `innings1State` if available).
 * NEVER invents player names, scores, wickets, or future deliveries.
 */
export function buildDynamicQuizQuestions(
  matchState: EngineMatchState,
  innings1State: EngineMatchState | null,
  cycleKey: string,
): DynamicQuizQuestion[] {
  const questions: DynamicQuizQuestion[] = [];
  const chronological = [...matchState.events].sort((a, b) => a.sequence - b.sequence);
  if (chronological.length === 0) return [];

  const battingName = teams[matchState.battingTeam]?.name ?? matchState.battingTeam;

  // 1. Completed over runs question (uses latest completed over)
  const completedOverIndex = Math.floor(matchState.legalBalls / 6);
  if (completedOverIndex >= 1) {
    const targetOv = completedOverIndex - 1;
    const ovBalls = chronological.filter((e) => e.over === targetOv);
    if (ovBalls.length > 0) {
      const ovRuns = ovBalls.reduce((s, d) => s + d.runsOffBat + d.extras, 0);
      const ovWkts = ovBalls.filter((e) => e.isWicket).length;
      const correct = `${ovRuns} run${ovRuns === 1 ? "" : "s"}`;
      const distractors = [
        `${Math.max(0, ovRuns - 3)} runs`,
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
        explanation: `Over ${targetOv + 1} produced ${ovRuns} run${ovRuns === 1 ? "" : "s"} (${ovWkts} wicket${ovWkts === 1 ? "" : "s"}) from ${ovBalls.length} recorded deliveries.`,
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

  // 3. Leading run-scorer so far (if at least 2 batters have batted)
  const batters = Object.values(matchState.batters).sort((a, b) => b.runs - a.runs);
  if (batters.length >= 2 && batters[0]!.runs > batters[1]!.runs) {
    const leader = batters[0]!;
    const otherNames = batters.slice(1).map((b) => b.name);
    const bowlerFallback = Object.keys(matchState.bowlers);
    const choice = uniqueShuffle(leader.name, [...otherNames, ...bowlerFallback]);
    questions.push({
      id: `${cycleKey}-i${matchState.innings}-top-scorer-${Math.floor(matchState.legalBalls / 12)}`,
      trigger: `At ${formatOvers(matchState.legalBalls)} overs`,
      prompt: `Who is currently the leading run-scorer for ${battingName} in Innings ${matchState.innings}?`,
      options: choice.options,
      correctIndex: choice.correctIndex,
      points: 20,
      explanation: `${leader.name} leads with ${leader.runs} run${leader.runs === 1 ? "" : "s"} off ${leader.balls} ball${leader.balls === 1 ? "" : "s"}.`,
    });
  }

  // 4. Latest wicket-taker question
  const lastWicket = [...chronological].reverse().find((e) => e.isWicket);
  if (lastWicket) {
    const bowlerNames = Object.keys(matchState.bowlers).filter((n) => n !== lastWicket.bowler);
    if (bowlerNames.length >= 1) {
      const wChoice = uniqueShuffle(lastWicket.bowler, [
        ...bowlerNames,
        ...Object.keys(matchState.batters).filter((n) => n !== lastWicket.batter),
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

  // 5. First-innings target check during chase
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
