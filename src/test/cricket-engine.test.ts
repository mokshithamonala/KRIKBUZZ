import { describe, expect, it } from "vitest";

import {
  applyDeliveryToState,
  calculateEconomy,
  calculateRequiredRunRate,
  calculateRunRate,
  calculateStrikeRate,
  formatOvers,
  isLegalDelivery,
  mergeOrderedEvents,
  oversToLegalBalls,
  runsToBucket,
  scorePrediction,
} from "@/lib/cricket-engine";
import { createInitialEngineStateM1 } from "@/data/platform-data";
import type { DeliveryEvent } from "@/types/cricket";

describe("cricket-engine deterministic calculations", () => {
  it("converts overs to legal balls accurately (15.4 = 94)", () => {
    expect(oversToLegalBalls("15.4")).toBe(94);
    expect(formatOvers(94)).toBe("15.4");
    expect(formatOvers(110)).toBe("18.2");
    expect(oversToLegalBalls("0.0")).toBe(0);
    expect(formatOvers(0)).toBe("0.0");
  });

  it("distinguishes legal deliveries from wides and no-balls", () => {
    expect(isLegalDelivery("none")).toBe(true);
    expect(isLegalDelivery("bye")).toBe(true);
    expect(isLegalDelivery("leg-bye")).toBe(true);
    expect(isLegalDelivery("wide")).toBe(false);
    expect(isLegalDelivery("no-ball")).toBe(false);
  });

  it("calculates strike rate, run rate, economy, and required run rate", () => {
    expect(calculateStrikeRate(50, 25)).toBe(200);
    expect(calculateStrikeRate(0, 0)).toBe(0);
    expect(calculateRunRate(60, 36)).toBe(10);
    expect(calculateEconomy(24, 18)).toBe(8);
    expect(calculateRequiredRunRate(202, 186, 110, 20)).toBe(9.6);
    expect(calculateRequiredRunRate(null, 100, 60, 20)).toBeNull();
  });

  it("does not increment legal balls on wide/no-ball and rotates strike on odd runs", () => {
    const start = createInitialEngineStateM1();
    const initialBalls = start.legalBalls;
    const initialRuns = start.totalRuns;
    const initialStriker = start.striker;
    const initialNonStriker = start.nonStriker;

    const wideRes = applyDeliveryToState(start, {
      runsOffBat: 0,
      extras: 1,
      extraType: "wide",
    });
    expect(wideRes.state.legalBalls).toBe(initialBalls);
    expect(wideRes.state.totalRuns).toBe(initialRuns + 1);
    expect(wideRes.state.extras.wides).toBe(start.extras.wides + 1);
    expect(wideRes.event.outcome).toBe("WD");
    expect(wideRes.state.striker).toBe(initialStriker);

    const nbRes = applyDeliveryToState(wideRes.state, {
      runsOffBat: 2,
      extras: 1,
      extraType: "no-ball",
    });
    expect(nbRes.state.legalBalls).toBe(initialBalls);
    expect(nbRes.state.totalRuns).toBe(initialRuns + 4);
    expect(nbRes.state.extras.noBalls).toBe(start.extras.noBalls + 1);
    expect(nbRes.event.outcome).toBe("NB");

    const singleRes = applyDeliveryToState(nbRes.state, {
      runsOffBat: 1,
      extraType: "none",
    });
    expect(singleRes.state.legalBalls).toBe(initialBalls + 1);
    expect(singleRes.state.striker).toBe(initialNonStriker);
    expect(singleRes.state.nonStriker).toBe(initialStriker);
  });

  it("handles wickets, fall-of-wickets, and new batter entry", () => {
    const start = createInitialEngineStateM1();
    const res = applyDeliveryToState(start, {
      runsOffBat: 0,
      isWicket: true,
      dismissalType: "caught",
      nextBatter: "Kiran Nair",
    });
    expect(res.state.wickets).toBe(start.wickets + 1);
    expect(res.state.legalBalls).toBe(start.legalBalls + 1);
    expect(res.state.fallOfWickets.length).toBe(start.fallOfWickets.length + 1);
    expect(res.state.striker).toBe("Kiran Nair");
    expect(res.state.batters[start.striker]?.isOut).toBe(true);
  });

  it("completes an over after 6 legal balls and swaps strike", () => {
    let state = createInitialEngineStateM1(); // 18.2 -> 4 legal balls remaining in over 18
    const beforeStriker = state.striker;
    for (let i = 0; i < 4; i++) {
      state = applyDeliveryToState(state, { runsOffBat: 0, extraType: "none" }).state;
    }
    expect(formatOvers(state.legalBalls)).toBe("19.0");
    expect(state.currentOverBalls).toEqual([]);
    expect(state.striker).not.toBe(beforeStriker);
  });

  it("enforces exact prediction bucket boundaries and 10/3/0 scoring", () => {
    expect(runsToBucket(0)).toBe("0-5");
    expect(runsToBucket(5)).toBe("0-5");
    expect(runsToBucket(6)).toBe("6-10");
    expect(runsToBucket(10)).toBe("6-10");
    expect(runsToBucket(11)).toBe("11+");
    expect(runsToBucket(24)).toBe("11+");

    expect(scorePrediction("0-5", 4)).toEqual({
      actualBucket: "0-5",
      points: 10,
      status: "CORRECT",
    });
    expect(scorePrediction("0-5", 7)).toEqual({
      actualBucket: "6-10",
      points: 3,
      status: "ADJACENT",
    });
    expect(scorePrediction("0-5", 12)).toEqual({
      actualBucket: "11+",
      points: 0,
      status: "INCORRECT",
    });
    expect(scorePrediction("6-10", 14)).toEqual({
      actualBucket: "11+",
      points: 3,
      status: "ADJACENT",
    });
    expect(scorePrediction("11+", 3)).toEqual({
      actualBucket: "0-5",
      points: 0,
      status: "INCORRECT",
    });
  });

  it("deduplicates and orders events ascending by sequence", () => {
    const mk = (seq: number): DeliveryEvent => ({
      eventId: `m1-seq-${seq}`,
      matchId: "m1",
      sequence: seq,
      innings: 2,
      over: 18,
      ballInOver: 1,
      overLabel: "18.1",
      timestamp: "2026-12-23T19:55:00Z",
      batter: "A",
      nonStriker: "B",
      bowler: "C",
      runsOffBat: 1,
      extras: 0,
      extraType: "none",
      isLegal: true,
      isWicket: false,
      outcome: "1",
      commentary: "test",
      isDemoData: true,
    });

    const merged = mergeOrderedEvents([mk(3), mk(1)], [mk(2), mk(3), mk(4)]);
    expect(merged.addedCount).toBe(2);
    expect(merged.lastSequence).toBe(4);
    expect(merged.events.map((e) => e.sequence)).toEqual([1, 2, 3, 4]);
  });
});
