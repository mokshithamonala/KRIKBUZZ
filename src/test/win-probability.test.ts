import { describe, expect, it } from "vitest";

import { estimateRealMatchWinProbability, estimateWinProbability } from "@/lib/win-probability";

describe("Deterministic Win Probability Engine", () => {
  it("produces identical outputs for identical inputs (deterministic)", () => {
    const input = {
      innings: 2 as const,
      runs: 112,
      wickets: 3,
      legalBalls: 84,
      maxOvers: 20,
      target: 165,
      recentRunsLast12: 20,
      recentWicketsLast12: 0,
      status: "LIVE",
      format: "T20" as const,
    };
    const a = estimateWinProbability(input);
    const b = estimateWinProbability(input);
    expect(a).toEqual(b);
    expect(a.battingWinPct + a.bowlingWinPct).toBe(100);
    expect(a.battingWinPct).toBeGreaterThan(50);
  });

  it("supports ODI par rate and avoids hardcoding 50-50 mid-innings", () => {
    const res = estimateWinProbability({
      innings: 1,
      runs: 210,
      wickets: 2,
      legalBalls: 180,
      maxOvers: 50,
      target: null,
      recentRunsLast12: 14,
      recentWicketsLast12: 0,
      status: "LIVE",
      format: "ODI",
    });
    expect(res.available).toBe(true);
    expect(res.battingWinPct).toBeGreaterThan(60);
    expect(res.battingWinPct + res.bowlingWinPct).toBe(100);
  });

  it("supports 3-way Test match probabilities summing to 100%", () => {
    const res = estimateRealMatchWinProbability({
      formatLabel: "TEST",
      status: "Live",
      homeName: "India",
      awayName: "Australia",
      inningsScores: [
        { teamSide: "home", runs: 410, wickets: 10, legalBalls: 720 },
        { teamSide: "away", runs: 220, wickets: 10, legalBalls: 480 },
        { teamSide: "home", runs: 140, wickets: 3, legalBalls: 240 },
      ],
    });
    expect(res.available).toBe(true);
    expect(res.isTest).toBe(true);
    expect(res.drawPct).not.toBeNull();
    expect(res.homeWinPct + res.awayWinPct + (res.drawPct ?? 0)).toBe(100);
    expect(res.homeWinPct).toBeGreaterThan(res.awayWinPct);
  });

  it("closes probability for completed real matches", () => {
    const res = estimateRealMatchWinProbability({
      formatLabel: "T20",
      status: "Completed",
      resultText: "India won by 6 wickets",
      homeName: "India",
      awayName: "Sri Lanka",
      inningsScores: [
        { teamSide: "away", runs: 162, wickets: 7, legalBalls: 120 },
        { teamSide: "home", runs: 165, wickets: 4, legalBalls: 112 },
      ],
    });
    expect(res.isCompleted).toBe(true);
    expect(res.available).toBe(false);
    expect(res.explanation).toContain("India won");
  });
});
