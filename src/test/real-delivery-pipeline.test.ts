import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  buildRealMatchDetail,
  formatCombinedOutcome,
  normalizeSportScoreDeliveries,
  type RealDeliveryEvent,
  type SportScoreRawMatch,
} from "@/lib/sportscore";
import { adaptRealMatchDetail } from "@/lib/real-match-adapter";
import { scoreDeliveryCompleteness } from "@/server/delivery-store";

describe("combined delivery outcome formatting", () => {
  it("formats single and combined extras accurately without fabricating tokens", () => {
    expect(formatCombinedOutcome(0, "", false)).toBe("0");
    expect(formatCombinedOutcome(4, "", false)).toBe("4");
    expect(formatCombinedOutcome(6, "", false)).toBe("6");
    expect(formatCombinedOutcome(0, "", true)).toBe("W");
    expect(formatCombinedOutcome(1, "WD", false)).toBe("WD");
    expect(formatCombinedOutcome(5, "WD", false)).toBe("WD+4");
    expect(formatCombinedOutcome(2, "WD", false)).toBe("WD+1");
    expect(formatCombinedOutcome(1, "NB", false)).toBe("NB");
    expect(formatCombinedOutcome(5, "NB", false)).toBe("NB+4");
    expect(formatCombinedOutcome(7, "NB", false)).toBe("NB+6");
    expect(formatCombinedOutcome(0, "NB", true)).toBe("W+NB");
    expect(formatCombinedOutcome(1, "WD", true)).toBe("W+WD");
    expect(formatCombinedOutcome(1, "LB", false)).toBe("LB");
    expect(formatCombinedOutcome(2, "LB", false)).toBe("2LB");
    expect(formatCombinedOutcome(1, "B", false)).toBe("B");
    expect(formatCombinedOutcome(4, "B", false)).toBe("4B");
  });

  it("populates displayOutcome and marks WD/NB as illegal on normalized deliveries", () => {
    const raw: SportScoreRawMatch = {
      home: "Himachal Pradesh",
      away: "Delhi",
      competition: "Vijay Hazare Trophy",
      status: "finished",
      cricket_commentary: {
        innings: [
          {
            inning: 1,
            team: "home",
            overs: [
              {
                over: 1,
                runs: 18,
                balls: [
                  { ball: 1, runs: 5, extra: "WD" },
                  { ball: 1, runs: 5, extra: "NB" },
                  { ball: 1, runs: 2, extra: "LB" },
                  { ball: 2, runs: 4, extra: "B" },
                  { ball: 3, runs: 2, extra: "" },
                ],
              },
            ],
          },
        ],
      },
    };

    const { deliveries, overSummaries } = normalizeSportScoreDeliveries(
      raw,
      "himachal-pradesh-vs-delhi",
    );
    expect(deliveries.map((d) => d.displayOutcome)).toEqual(["WD+4", "NB+4", "2LB", "4B", "2"]);
    expect(deliveries.map((d) => d.isLegal)).toEqual([false, false, true, true, true]);
    expect(overSummaries[0]?.legalBalls).toBe(3);
    expect(overSummaries[0]?.runs).toBe(18);
    expect(overSummaries[0]?.extrasCount).toBe(4);
  });
});

describe("4-innings Super Over adaptation (no innings collapse or swapped SO scores)", () => {
  it("preserves true innings [1,2,3,4] and aligns Super Over scores with verified deliveries", () => {
    const raw: SportScoreRawMatch = {
      home: "Chhattisgarh",
      away: "Rajasthan",
      competition: "Vijay Hazare Trophy",
      status: "finished",
      status_text: "Rajasthan won",
      result_text: "Rajasthan won",
      winner: "away",
      home_innings: [
        { runs: 236, wickets: 10, overs: "47", super_over: false },
        { runs: 13, wickets: 1, overs: "1", super_over: true },
      ],
      away_innings: [
        { runs: 236, wickets: 10, overs: "49.5", super_over: false },
        { runs: 22, wickets: 0, overs: "1", super_over: true },
      ],
      cricket_commentary: {
        innings: [
          {
            inning: 1,
            team: "home",
            overs: [{ over: 1, runs: 236, balls: [{ ball: 1, runs: 4, extra: "" }] }],
          },
          {
            inning: 2,
            team: "away",
            overs: [{ over: 1, runs: 236, balls: [{ ball: 1, runs: 2, extra: "" }] }],
          },
          {
            inning: 3,
            team: "away",
            overs: [
              {
                over: 1,
                runs: 22,
                balls: [
                  { ball: 1, runs: 6, extra: "" },
                  { ball: 2, runs: 4, extra: "" },
                  { ball: 3, runs: 1, extra: "WD" },
                  { ball: 3, runs: 4, extra: "" },
                  { ball: 4, runs: 6, extra: "" },
                  { ball: 5, runs: 1, extra: "" },
                  { ball: 6, runs: 0, extra: "" },
                ],
              },
            ],
          },
          {
            inning: 4,
            team: "home",
            overs: [
              {
                over: 1,
                runs: 13,
                balls: [
                  { ball: 1, runs: 1, extra: "" },
                  { ball: 2, runs: 4, extra: "" },
                  { ball: 3, runs: 6, extra: "" },
                  { ball: 4, runs: 0, extra: "" },
                  { ball: 5, runs: 2, extra: "" },
                  { ball: 6, runs: 0, extra: "" },
                ],
              },
            ],
          },
        ],
      },
      cricket_manhattan: {
        innings: [
          { inning: 1, team: "home", overs: [{ over: 1, runs: 236 }] },
          { inning: 2, team: "away", overs: [{ over: 1, runs: 236 }] },
          { inning: 3, team: "away", overs: [{ over: 1, runs: 22 }] },
          { inning: 4, team: "home", overs: [{ over: 1, runs: 13 }] },
        ],
      },
    };

    const detail = buildRealMatchDetail(
      raw,
      "2026-12-27T08:00:00Z",
      null,
      "rajasthan-vs-chhattisgarh",
    );
    const adapted = adaptRealMatchDetail(detail);

    expect(adapted.inningsStates).toHaveLength(4);
    expect(adapted.inningsStates.map((s) => s.innings)).toEqual([1, 2, 3, 4]);
    expect(adapted.inningsStates[2]?.events.every((e) => e.innings === 3)).toBe(true);
    expect(adapted.inningsStates[3]?.events.every((e) => e.innings === 4)).toBe(true);

    // Super Over 1 (Innings 3) must align to Rajasthan (away) 22/0, NOT Chhattisgarh 13/1
    expect(adapted.realDisplay.inningsTabs[2]?.teamName).toBe("Rajasthan");
    expect(adapted.realDisplay.inningsTabs[2]?.scoreText).toBe("22/0");
    expect(adapted.realDisplay.inningsTabs[2]?.superOver).toBe(true);
    expect(adapted.inningsStates[2]?.totalRuns).toBe(22);
    expect(adapted.inningsStates[2]?.wickets).toBe(0);

    // Super Over 2 (Innings 4) must align to Chhattisgarh (home) 13/1
    expect(adapted.realDisplay.inningsTabs[3]?.teamName).toBe("Chhattisgarh");
    expect(adapted.realDisplay.inningsTabs[3]?.scoreText).toBe("13/1");
    expect(adapted.realDisplay.inningsTabs[3]?.superOver).toBe(true);
    expect(adapted.inningsStates[3]?.totalRuns).toBe(13);
    expect(adapted.inningsStates[3]?.wickets).toBe(1);

    // displayOutcome preserved onto adapted DeliveryEvent
    expect(adapted.inningsStates[2]?.events.some((e) => e.displayOutcome === "WD")).toBe(true);
  });
});

describe("automatic cross-provider completeness ranking", () => {
  const makeBall = (overrides: Partial<RealDeliveryEvent>): RealDeliveryEvent => ({
    deliveryId: "d1",
    seq: 1,
    matchId: "real:test-fixture",
    matchSource: "REAL_LIVE",
    innings: 1,
    teamSide: "home",
    teamName: "Home XI",
    over: 1,
    ballInOver: 1,
    deliveryIndexInOver: 0,
    overLabel: "0.1",
    runs: 4,
    extraType: "",
    displayOutcome: "4",
    isLegal: true,
    outcome: "4",
    scoreAfterInnings: 4,
    scoreAfterAvailable: true,
    batsman: null,
    bowler: null,
    nonStriker: null,
    isWicket: null,
    dismissalType: null,
    commentary: null,
    timestamp: null,
    ...overrides,
  });

  const emptyFieldAvailability = {
    scores: true,
    scorecard: false,
    ballByBall: false,
    perBallPlayers: false,
    perBallWickets: false,
    perBallCommentaryText: false,
    perBallTimestamps: false,
    lineups: false,
    toss: false,
    worm: false,
    manhattan: false,
    odds: false,
    h2h: false,
    weather: false,
    venue: false,
    incidents: false,
  };

  it("prefers Sportmonks with players/wickets/text over ball-only SportScore, and prefers SportScore with balls over empty Sportmonks", () => {
    const emptyFeedScore = scoreDeliveryCompleteness({
      deliveries: [],
      overSummaries: [],
      worm: [],
      manhattan: [],
      fieldAvailability: emptyFieldAvailability,
    });
    const ballOnlyScore = scoreDeliveryCompleteness({
      deliveries: [
        makeBall({ deliveryId: "ss-1" }),
        makeBall({ deliveryId: "ss-2", ballInOver: 2 }),
      ],
      overSummaries: [
        {
          innings: 1,
          teamSide: "home",
          over: 1,
          runs: 8,
          legalBalls: 2,
          extrasCount: 0,
          deliveries: [],
        },
      ],
      worm: [],
      manhattan: [],
      fieldAvailability: { ...emptyFieldAvailability, ballByBall: true },
    });
    const richFeedScore = scoreDeliveryCompleteness({
      deliveries: [
        makeBall({
          deliveryId: "sm-1",
          batsman: "R. Sharma",
          bowler: "M. Starc",
          isWicket: false,
          commentary: "Driven through cover for four.",
          timestamp: "2026-12-27T06:00:00Z",
        }),
        makeBall({
          deliveryId: "sm-2",
          ballInOver: 2,
          batsman: "R. Sharma",
          bowler: "M. Starc",
          isWicket: true,
          commentary: "Caught at slip!",
          timestamp: "2026-12-27T06:00:40Z",
        }),
      ],
      overSummaries: [
        {
          innings: 1,
          teamSide: "home",
          over: 1,
          runs: 4,
          legalBalls: 2,
          extrasCount: 0,
          deliveries: [],
        },
      ],
      worm: [],
      manhattan: [],
      fieldAvailability: {
        ...emptyFieldAvailability,
        ballByBall: true,
        perBallPlayers: true,
        perBallCommentaryText: true,
        perBallTimestamps: true,
      },
    });

    expect(ballOnlyScore).toBeGreaterThan(emptyFeedScore);
    expect(richFeedScore).toBeGreaterThan(ballOnlyScore);
  });
});

describe("deliveryStore atomic persistence, dedup, and commentary precedence", () => {
  const originalPath = process.env["KRIKBUZZ_DELIVERY_STORE_PATH"];
  let tempDir = "";

  afterEach(() => {
    vi.resetModules();
    if (originalPath === undefined) {
      delete process.env["KRIKBUZZ_DELIVERY_STORE_PATH"];
    } else {
      process.env["KRIKBUZZ_DELIVERY_STORE_PATH"] = originalPath;
    }
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
      tempDir = "";
    }
  });

  it("deduplicates deliveries, preserves across empty updates, enriches metadata, persists to disk, and protects AI commentary", async () => {
    tempDir = mkdtempSync(path.join(os.tmpdir(), "kbz-delivery-store-"));
    const storeFile = path.join(tempDir, "store.json");
    process.env["KRIKBUZZ_DELIVERY_STORE_PATH"] = storeFile;
    vi.resetModules();

    const { deliveryStore } = await import("@/server/delivery-store");
    const ball1: RealDeliveryEvent = {
      deliveryId: "test-match:i1:o1:b1:d0",
      seq: 1,
      matchId: "real:test-match",
      matchSource: "REAL_LIVE",
      innings: 1,
      teamSide: "home",
      teamName: "Home XI",
      over: 1,
      ballInOver: 1,
      deliveryIndexInOver: 0,
      overLabel: "0.1",
      runs: 4,
      extraType: "",
      displayOutcome: "4",
      isLegal: true,
      outcome: "4",
      scoreAfterInnings: 4,
      scoreAfterAvailable: true,
      batsman: null,
      bowler: null,
      nonStriker: null,
      isWicket: null,
      dismissalType: null,
      commentary: null,
      timestamp: null,
    };

    deliveryStore.mergeAndPersistMatch("real:test-match", "sportscore", [ball1], [], [], []);
    // Merging duplicate ID with richer metadata preserves and enriches the record
    const enriched = deliveryStore.mergeAndPersistMatch(
      "real:test-match",
      "sportmonks",
      [{ ...ball1, batsman: "A. Batter", bowler: "B. Bowler", isWicket: false }],
      [],
      [],
      [],
    );
    expect(enriched.deliveries).toHaveLength(1);
    expect(enriched.deliveries[0]?.batsman).toBe("A. Batter");
    expect(enriched.deliveries[0]?.bowler).toBe("B. Bowler");

    // Empty transient update (e.g., stumps/break) must NOT wipe stored deliveries
    const afterEmpty = deliveryStore.mergeAndPersistMatch(
      "real:test-match",
      "sportscore",
      [],
      [],
      [],
      [],
    );
    expect(afterEmpty.deliveries).toHaveLength(1);
    expect(afterEmpty.overSummaries).toHaveLength(1);

    // Deterministic entry can be upgraded to AI-grounded, NEVER downgraded back
    deliveryStore.setCommentary({
      deliveryId: ball1.deliveryId,
      matchId: "real:test-match",
      text: "0.1: Four runs scored.",
      isAiGenerated: false,
      source: "deterministic-facts",
      label: "Verified delivery fact (not official commentary)",
      model: "deterministic",
      generatedAt: "2026-12-27T08:00:00Z",
    });
    expect(deliveryStore.getCommentary(ball1.deliveryId)?.isAiGenerated).toBe(false);

    deliveryStore.setCommentary({
      deliveryId: ball1.deliveryId,
      matchId: "real:test-match",
      text: "0.1: Four runs added to the total.",
      isAiGenerated: true,
      source: "gemini-grounded",
      label: "AI-grounded description (not official commentary)",
      model: "gemini-helium",
      generatedAt: "2026-12-27T08:00:05Z",
    });
    deliveryStore.setCommentary({
      deliveryId: ball1.deliveryId,
      matchId: "real:test-match",
      text: "0.1: Should NOT overwrite AI entry.",
      isAiGenerated: false,
      source: "deterministic-facts",
      label: "Verified delivery fact (not official commentary)",
      model: "deterministic",
      generatedAt: "2026-12-27T08:00:10Z",
    });
    expect(deliveryStore.getCommentary(ball1.deliveryId)?.isAiGenerated).toBe(true);
    expect(deliveryStore.getCommentary(ball1.deliveryId)?.text).toBe(
      "0.1: Four runs added to the total.",
    );

    // Wait past the 1200ms atomic debounce flush and reload fresh module instance
    await new Promise((resolve) => setTimeout(resolve, 1450));
    vi.resetModules();
    const { deliveryStore: reloaded } = await import("@/server/delivery-store");
    const restored = reloaded.getMatchHistory("real:test-match");
    expect(restored?.deliveries).toHaveLength(1);
    expect(restored?.deliveries[0]?.batsman).toBe("A. Batter");
    expect(reloaded.getCommentary(ball1.deliveryId)?.isAiGenerated).toBe(true);
  });
});
