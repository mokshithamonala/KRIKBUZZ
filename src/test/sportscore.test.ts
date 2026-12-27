import { describe, expect, it } from "vitest";

import {
  SPORTSCORE_ATTRIBUTION_TEXT,
  SPORTSCORE_ATTRIBUTION_URL,
  buildRealMatchDetail,
  classifySportScoreFormat,
  classifySportScoreStatus,
  computeRealMatchAnalytics,
  normalizeSportScoreDeliveries,
  normalizeSportScoreScorecard,
  normalizeSportScoreSummary,
  oversToBalls,
  sanitizeSlug,
  toLegacyLiveCricketMatch,
  type SportScoreRawMatch,
} from "@/lib/sportscore";
import { collectRealMoments } from "@/components/match/KeyMomentsAndUpdates";
import { buildDynamicQuizQuestions } from "@/lib/dynamic-quiz";
import { adaptRealMatchDetail, deriveTeamShortCode } from "@/lib/real-match-adapter";
import { handleApiRequest } from "@/server/api-handler";

describe("sportscore normalization and validation", () => {
  it("sanitizes match slugs and prefixes ids with real:", () => {
    expect(sanitizeSlug("real:australia-vs-new-zealand")).toBe("australia-vs-new-zealand");
    expect(sanitizeSlug("/cricket/england-vs-south-africa/")).toBe("england-vs-south-africa");
    expect(sanitizeSlug("real:bad/../slug!@#")).toBe("slug");
  });

  it("classifies formats and match statuses accurately", () => {
    expect(classifySportScoreFormat("Big Bash League")).toEqual({
      formatLabel: "T20",
      isInternational: false,
    });
    expect(classifySportScoreFormat("T20 Series India vs. Sri Lanka")).toEqual({
      formatLabel: "T20I",
      isInternational: true,
    });
    expect(classifySportScoreFormat("Vijay Hazare Trophy")).toEqual({
      formatLabel: "List A",
      isInternational: false,
    });
    expect(classifySportScoreFormat("CSA 4-Day Franchise Series")).toEqual({
      formatLabel: "First-Class",
      isInternational: false,
    });

    expect(classifySportScoreStatus("live", "In progress")).toBe("Live");
    expect(classifySportScoreStatus("finished", "Australia won by 6 wickets")).toBe("Completed");
    expect(classifySportScoreStatus("live", "Innings break")).toBe("Innings Break");
    expect(classifySportScoreStatus("delayed", "Rain delay")).toBe("Delayed");
    expect(classifySportScoreStatus("scheduled", "Starts 19:00")).toBe("Upcoming");
    expect(classifySportScoreStatus("abandoned", "Match abandoned")).toBe("Abandoned");
  });

  it("normalizes summary with super over, safe https logos, and attribution", () => {
    const raw: SportScoreRawMatch = {
      id: "abc123",
      home: "Hyderabad",
      away: "Jharkhand",
      home_logo: "https://sportscore.com/logos/hyd.png",
      away_logo: "http://insecure.example.com/jha.png",
      status: "finished",
      status_text: "Hyderabad won in Super Over",
      result_text: "Hyderabad won Super Over",
      winner: "home",
      competition: "Vijay Hazare Trophy",
      url: "/cricket/jharkhand-vs-hyderabad/",
      home_innings: [
        { runs: 250, wickets: 8, overs: "50.0", super_over: false },
        { runs: 14, wickets: 1, overs: "1.0", super_over: true },
      ],
      away_innings: [
        { runs: 250, wickets: 9, overs: "50.0", super_over: false },
        { runs: 12, wickets: 2, overs: "0.5", super_over: true },
      ],
      venue: "Rajiv Gandhi Stadium",
      venue_city: "Hyderabad",
    };

    const summary = normalizeSportScoreSummary(raw, "2026-12-27T05:00:00Z");
    expect(summary.id).toBe("real:jharkhand-vs-hyderabad");
    expect(summary.matchSource).toBe("REAL_LIVE");
    expect(summary.readOnly).toBe(true);
    expect(summary.hasSuperOver).toBe(true);
    expect(summary.homeLogo).toBe("https://sportscore.com/logos/hyd.png");
    expect(summary.awayLogo).toBeNull(); // non-https rejected
    expect(summary.winner).toBe("Hyderabad");
    expect(summary.attribution).toBe(SPORTSCORE_ATTRIBUTION_TEXT);
    expect(summary.attributionUrl).toBe(SPORTSCORE_ATTRIBUTION_URL);

    const legacy = toLegacyLiveCricketMatch(summary);
    expect(legacy.id).toBe("real:jharkhand-vs-hyderabad");
    expect(legacy.match_source).toBe("REAL_LIVE");
    expect(legacy.read_only).toBe(true);
    expect(legacy.has_super_over).toBe(true);
  });

  it("handles repeated ball numbers on WD/NB and leaves omitted fields null", () => {
    const raw: SportScoreRawMatch = {
      home: "Wellington Firebirds",
      away: "Central Stags",
      competition: "Super Smash",
      status: "finished",
      cricket_commentary: {
        innings: [
          {
            inning: 1,
            team: "home",
            overs: [
              {
                over: 1,
                runs: 13,
                balls: [
                  { ball: 1, runs: 0, extra: "" },
                  { ball: 2, runs: 4, extra: "" },
                  { ball: 3, runs: 1, extra: "LB" },
                  { ball: 4, runs: 1, extra: "NB" },
                  { ball: 4, runs: 0, extra: "" },
                  { ball: 5, runs: 6, extra: "" },
                  { ball: 6, runs: 1, extra: "WD" },
                  { ball: 6, runs: 0, extra: "" },
                ],
              },
            ],
          },
        ],
      },
    };

    const { deliveries, overSummaries } = normalizeSportScoreDeliveries(
      raw,
      "wellington-firebirds-vs-central-stags",
    );

    expect(deliveries).toHaveLength(8);
    expect(overSummaries).toHaveLength(1);
    expect(overSummaries[0]?.legalBalls).toBe(6);
    expect(overSummaries[0]?.extrasCount).toBe(3);

    // Every deliveryId must be unique despite repeated ball 4 (NB) and ball 6 (WD)
    const uniqueIds = new Set(deliveries.map((d) => d.deliveryId));
    expect(uniqueIds.size).toBe(8);

    // Check extra types and legality
    expect(deliveries[2]?.extraType).toBe("LB");
    expect(deliveries[2]?.isLegal).toBe(true);
    expect(deliveries[2]?.outcome).toBe("LB");

    expect(deliveries[3]?.extraType).toBe("NB");
    expect(deliveries[3]?.isLegal).toBe(false);
    expect(deliveries[3]?.ballInOver).toBe(4);
    expect(deliveries[4]?.ballInOver).toBe(4);
    expect(deliveries[4]?.isLegal).toBe(true);

    expect(deliveries[6]?.extraType).toBe("WD");
    expect(deliveries[6]?.isLegal).toBe(false);
    expect(deliveries[6]?.ballInOver).toBe(6);
    expect(deliveries[7]?.ballInOver).toBe(6);
    expect(deliveries[7]?.isLegal).toBe(true);

    // Cumulative verified run total after each ball
    expect(deliveries.map((d) => d.scoreAfterInnings)).toEqual([0, 4, 5, 6, 6, 12, 13, 13]);

    // Unsupported provider fields MUST remain explicitly null
    for (const d of deliveries) {
      expect(d.batsman).toBeNull();
      expect(d.bowler).toBeNull();
      expect(d.nonStriker).toBeNull();
      expect(d.isWicket).toBeNull();
      expect(d.dismissalType).toBeNull();
      expect(d.commentary).toBeNull();
      expect(d.timestamp).toBeNull();
    }
  });

  it("flags Unknown scorecard player names as nameAvailable: false", () => {
    const raw: SportScoreRawMatch = {
      scorecard: {
        innings: [
          {
            inning: 1,
            batting_runs: 120,
            batting_balls: 90,
            extras: 6,
            batting: [
              { name: "Unknown", runs: 25, balls: 20, fours: 3, sixes: 0, sr: "125.0", out: true },
              {
                name: "M. Marsh",
                runs: 54,
                balls: 30,
                fours: 6,
                sixes: 3,
                sr: "180.0",
                out: false,
              },
            ],
            bowling: [
              { name: "Unknown", overs: "4.0", maidens: 0, runs: 32, wickets: 2, econ: "8.0" },
            ],
          },
        ],
      },
    };

    const scorecard = normalizeSportScoreScorecard(raw);
    expect(scorecard[0]?.batting[0]?.nameAvailable).toBe(false);
    expect(scorecard[0]?.batting[1]?.nameAvailable).toBe(true);
    expect(scorecard[0]?.bowling[0]?.nameAvailable).toBe(false);
  });

  it("computes CRR, target, RRR, and marks odds-implied win probability as estimate", () => {
    expect(oversToBalls("15.4")).toBe(94);
    expect(oversToBalls("0.0")).toBe(0);

    const raw: SportScoreRawMatch = {
      home: "Australia",
      away: "New Zealand",
      competition: "Big Bash League",
      status: "live",
      status_text: "In progress",
      home_innings: [{ runs: 180, wickets: 6, overs: "20.0" }],
      away_innings: [{ runs: 90, wickets: 2, overs: "10.0" }],
      odds: {
        markets: [
          {
            key: "ml",
            label: "Match Winner",
            rows: [{ company: "DemoBook", home: 1.5, away: 2.5 }],
          },
        ],
      },
    };

    const detail = buildRealMatchDetail(
      raw,
      "2026-12-27T05:00:00Z",
      null,
      "australia-vs-new-zealand",
    );
    expect(detail.analytics.currentRunRate).toBe(9);
    expect(detail.analytics.target).toBe(181);
    expect(detail.analytics.runsNeeded).toBe(91);
    expect(detail.analytics.ballsRemaining).toBe(60);
    expect(detail.analytics.requiredRunRate).toBe(9.1);
    expect(detail.analytics.winProbabilityEstimate?.isEstimate).toBe(true);
    expect(detail.analytics.winProbabilityEstimate?.homePct).toBe(63);
    expect(detail.analytics.winProbabilityEstimate?.awayPct).toBe(37);
    expect(detail.fieldAvailability.toss).toBe(false);
    expect(detail.fieldAvailability.perBallPlayers).toBe(false);

    // Without odds, winProbabilityEstimate must be null (no fabricated probability)
    const noOddsAnalytics = computeRealMatchAnalytics(detail.match, [], [], []);
    expect(noOddsAnalytics.winProbabilityEstimate).toBeNull();
  });
});

describe("REAL_LIVE read-only API guard", () => {
  it("blocks simulate and restart on real: match ids with HTTP 403 READ_ONLY_REAL_MATCH", async () => {
    const simRes = await handleApiRequest(
      new Request("http://localhost:3000/api/matches/real:australia-vs-new-zealand/simulate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(simRes.status).toBe(403);
    const simJson = (await simRes.json()) as { error?: { code?: string } };
    expect(simJson.error?.code).toBe("READ_ONLY_REAL_MATCH");

    const restartRes = await handleApiRequest(
      new Request("http://localhost:3000/api/matches/real:australia-vs-new-zealand/restart", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(restartRes.status).toBe(403);
    const restartJson = (await restartRes.json()) as { error?: { code?: string } };
    expect(restartJson.error?.code).toBe("READ_ONLY_REAL_MATCH");
  });
});

describe("real-match-adapter UI preservation mapping", () => {
  it("derives readable team short codes for known and unknown teams", () => {
    expect(deriveTeamShortCode("Australia")).toBe("AUS");
    expect(deriveTeamShortCode("New Zealand")).toBe("NZL");
    expect(deriveTeamShortCode("Wellington Firebirds")).toBe("WFB");
    expect(deriveTeamShortCode("Central Stags")).toBe("CST");
    expect(deriveTeamShortCode("Northern Brave")).toBe("NOB");
    expect(deriveTeamShortCode("Gujarat")).toBe("GUJ");
    expect(deriveTeamShortCode("")).toBe("TBD");
  });

  it("adapts real multi-ball overs, Unknown scorecard names, and super over innings without fabrication", () => {
    const raw: SportScoreRawMatch = {
      home: "Hyderabad",
      away: "Jharkhand",
      competition: "Vijay Hazare Trophy",
      status: "finished",
      status_text: "Hyderabad won in Super Over",
      result_text: "Hyderabad won Super Over",
      winner: "home",
      home_innings: [
        { runs: 250, wickets: 8, overs: "50.0", super_over: false },
        { runs: 14, wickets: 1, overs: "1.0", super_over: true },
      ],
      away_innings: [
        { runs: 250, wickets: 9, overs: "50.0", super_over: false },
        { runs: 12, wickets: 2, overs: "0.5", super_over: true },
      ],
      scorecard: {
        innings: [
          {
            inning: 1,
            batting_runs: 250,
            batting_balls: 300,
            extras: 10,
            batting: [
              { name: "Unknown", runs: 42, balls: 50, fours: 4, sixes: 0, sr: "84.0", out: true },
              { name: "T. Varma", runs: 88, balls: 90, fours: 8, sixes: 2, sr: "97.8", out: false },
            ],
            bowling: [
              { name: "Unknown", overs: "10.0", maidens: 1, runs: 54, wickets: 2, econ: "5.4" },
            ],
          },
        ],
      },
      cricket_commentary: {
        innings: [
          {
            inning: 1,
            team: "home",
            overs: [
              {
                over: 1,
                runs: 7,
                balls: [
                  { ball: 1, runs: 1, extra: "WD" },
                  { ball: 1, runs: 0, extra: "" },
                  { ball: 2, runs: 4, extra: "" },
                  { ball: 3, runs: 2, extra: "" },
                  { ball: 4, runs: 0, extra: "" },
                  { ball: 5, runs: 0, extra: "" },
                  { ball: 6, runs: 0, extra: "" },
                ],
              },
            ],
          },
        ],
      },
    };

    const detail = buildRealMatchDetail(
      raw,
      "2026-12-27T05:00:00Z",
      null,
      "jharkhand-vs-hyderabad",
    );
    const adapted = adaptRealMatchDetail(detail, { stale: true, delayedMessage: "Feed delayed" });

    expect(adapted.realDisplay.isRealMatch).toBe(true);
    expect(adapted.realDisplay.readOnly).toBe(true);
    expect(adapted.realDisplay.homeShort).toBe("HYD");
    expect(adapted.realDisplay.awayShort).toBe("JHA");
    expect(adapted.realDisplay.hasSuperOver).toBe(true);
    expect(adapted.realDisplay.hasToss).toBe(false);
    expect(adapted.realDisplay.hasPerBallPlayers).toBe(false);
    expect(adapted.realDisplay.hasPerBallCommentaryText).toBe(false);
    expect(adapted.realDisplay.stale).toBe(true);
    expect(adapted.realDisplay.delayedMessage).toBe("Feed delayed");

    // 2 main innings + 2 super overs
    expect(adapted.inningsStates.length).toBe(4);
    expect(adapted.realDisplay.inningsTabs.some((t) => t.superOver)).toBe(true);

    // First innings preserves Unknown honestly and maps multi-ball over
    const inn1 = adapted.inningsStates[0]!;
    expect(Object.keys(inn1.batters)).toContain("Batter #1 (name omitted)");
    expect(Object.keys(inn1.batters)).toContain("T. Varma");
    expect(Object.keys(inn1.bowlers)).toContain("Bowler #1 (name omitted)");
    expect(inn1.events).toHaveLength(7);
    expect(inn1.partnerships).toEqual([]);
    expect(inn1.fallOfWickets).toEqual([]);
    // Real deliveries never invent player names
    for (const ev of inn1.events) {
      expect(ev.batter).toBe("");
      expect(ev.bowler).toBe("");
      expect(ev.isWicket).toBe(false);
    }
  });

  it("handles matches with missing scorecard and missing ball-by-ball honestly", () => {
    const raw: SportScoreRawMatch = {
      home: "England",
      away: "South Africa",
      competition: "ODI Series",
      status: "scheduled",
      status_text: "Starts 14:00 UTC",
    };

    const detail = buildRealMatchDetail(
      raw,
      "2026-12-27T05:00:00Z",
      null,
      "england-vs-south-africa",
    );
    const adapted = adaptRealMatchDetail(detail);

    expect(adapted.realDisplay.hasScorecard).toBe(false);
    expect(adapted.realDisplay.hasBallByBall).toBe(false);
    expect(adapted.realDisplay.oddsWinProb).toBeNull();
    expect(adapted.matchState.events).toHaveLength(0);
    expect(Object.keys(adapted.matchState.batters)).toHaveLength(0);
    expect(Object.keys(adapted.matchState.bowlers)).toHaveLength(0);
    expect(adapted.realDisplay.homeScoreText).toBe("—");
    expect(adapted.realDisplay.awayScoreText).toBe("—");
  });
});

describe("real match quiz and key moments", () => {
  it("builds verified quiz questions from real scorecard with zero HBH/CPC leakage", () => {
    const raw: SportScoreRawMatch = {
      home: "India",
      away: "Sri Lanka",
      competition: "T20I Series",
      status: "live",
      status_text: "In progress",
      home_innings: [{ runs: 112, wickets: 2, overs: "9.0" }],
      scorecard: {
        innings: [
          {
            inning: 1,
            batting_runs: 112,
            batting_balls: 54,
            extras: 4,
            batting: [
              {
                name: "Vaibhav Suryavanshi",
                runs: 66,
                balls: 25,
                fours: 5,
                sixes: 7,
                sr: "264.0",
                out: true,
              },
              {
                name: "Shubman Gill",
                runs: 32,
                balls: 20,
                fours: 4,
                sixes: 1,
                sr: "160.0",
                out: false,
              },
              {
                name: "Unknown",
                runs: 10,
                balls: 9,
                fours: 1,
                sixes: 0,
                sr: "111.1",
                out: false,
              },
            ],
            bowling: [
              {
                name: "Vijayakanth Viyaskanth",
                overs: "3.0",
                maidens: 0,
                runs: 26,
                wickets: 3,
                econ: "8.67",
              },
              {
                name: "Nuwan Thushara",
                overs: "2.0",
                maidens: 0,
                runs: 28,
                wickets: 1,
                econ: "14.0",
              },
            ],
          },
        ],
      },
    };

    const detail = buildRealMatchDetail(raw, "2026-12-27T06:00:00Z", null, "india-vs-sri-lanka");
    const adapted = adaptRealMatchDetail(detail);
    const questions = buildDynamicQuizQuestions(
      adapted.matchState,
      adapted.innings1State,
      "real:india-vs-sri-lanka-i1",
      {
        battingTeamName: adapted.realDisplay.battingName,
        bowlingTeamName: adapted.realDisplay.bowlingName,
        homeName: adapted.realDisplay.homeName,
        awayName: adapted.realDisplay.awayName,
        statusText: adapted.realDisplay.statusText,
        resultText: adapted.realDisplay.resultText,
        winner: adapted.realDisplay.winner,
        currentRunRate: adapted.realDisplay.currentRunRate,
        hasPerBallPlayers: adapted.realDisplay.hasPerBallPlayers,
      },
    );

    expect(questions.length).toBeGreaterThanOrEqual(4);
    const joined = JSON.stringify(questions);
    expect(joined).toContain("India");
    expect(joined).toContain("Vaibhav Suryavanshi");
    expect(joined).toContain("Vijayakanth Viyaskanth");
    expect(joined).not.toContain("Harbour Hurricanes");
    expect(joined).not.toContain("Capital Chargers");
    expect(joined).not.toContain("name omitted");
    expect(joined).not.toContain("Unknown");

    const moments = collectRealMoments(adapted.realDisplay, adapted.inningsStates);
    const titles = moments.map((m) => m.title);
    expect(
      titles.some((t) => t.includes("Half-Century") && t.includes("Vaibhav Suryavanshi")),
    ).toBe(true);
    expect(
      titles.some((t) => t.includes("Bowling Spell") && t.includes("Vijayakanth Viyaskanth")),
    ).toBe(true);
    expect(titles.some((t) => t.includes("112/2"))).toBe(true);
  });

  it("builds over-based quiz questions without inventing player dismissals for delivery-only matches", () => {
    const raw: SportScoreRawMatch = {
      home: "Chandigarh",
      away: "Maharashtra",
      competition: "Vijay Hazare Trophy",
      status: "finished",
      result_text: "Maharashtra won by 5 wickets",
      home_innings: [{ runs: 16, wickets: 0, overs: "2.0" }],
      cricket_commentary: {
        innings: [
          {
            inning: 1,
            overs: [
              { over: 1, balls: ["0", "4", "1", "0", "0", "1"] },
              { over: 2, balls: ["6", "0", "1", "0", "2", "1"] },
            ],
          },
        ],
      },
    };

    const detail = buildRealMatchDetail(
      raw,
      "2026-12-27T06:00:00Z",
      null,
      "chandigarh-vs-maharashtra",
    );
    const adapted = adaptRealMatchDetail(detail);
    const questions = buildDynamicQuizQuestions(
      adapted.matchState,
      adapted.innings1State,
      "real:chandigarh-vs-maharashtra-i1",
      {
        battingTeamName: adapted.realDisplay.battingName,
        bowlingTeamName: adapted.realDisplay.bowlingName,
        homeName: adapted.realDisplay.homeName,
        awayName: adapted.realDisplay.awayName,
        statusText: adapted.realDisplay.statusText,
        resultText: adapted.realDisplay.resultText,
        winner: adapted.realDisplay.winner,
        currentRunRate: adapted.realDisplay.currentRunRate,
        hasPerBallPlayers: adapted.realDisplay.hasPerBallPlayers,
      },
    );

    expect(questions.some((q) => q.prompt.includes("Over 2"))).toBe(true);
    expect(questions.some((q) => q.prompt.includes("boundaries"))).toBe(true);
    expect(questions.some((q) => q.prompt.toLowerCase().includes("dismissed"))).toBe(false);
    expect(JSON.stringify(questions)).not.toContain("Harbour Hurricanes");
  });

  it("orders multi-innings Test matches chronologically so batters never appear under the wrong team (SA vs ENG regression)", () => {
    const raw: SportScoreRawMatch = {
      home: "South Africa",
      away: "England",
      competition: "Test Series South Africa vs England",
      status: "live",
      status_text: "End of day",
      home_innings: [
        { runs: 247, wickets: 10, overs: "75.4", super_over: false },
        { runs: 83, wickets: 2, overs: "22", super_over: false },
      ],
      away_innings: [{ runs: 267, wickets: 10, overs: "60.2", super_over: false }],
      scorecard: {
        innings: [
          {
            inning: 1,
            batting_runs: 247,
            batting_balls: 455,
            extras: 8,
            batting: [
              {
                name: "Aiden Markram",
                runs: 54,
                balls: 92,
                fours: 7,
                sixes: 0,
                sr: "58.7",
                out: true,
              },
              {
                name: "David Guy Bedingham",
                runs: 41,
                balls: 80,
                fours: 5,
                sixes: 0,
                sr: "51.3",
                out: true,
              },
            ],
            bowling: [
              {
                name: "Ollie Robinson",
                overs: "18.4",
                maidens: 4,
                runs: 58,
                wickets: 3,
                econ: "3.1",
              },
            ],
          },
          {
            inning: 2,
            batting_runs: 267,
            batting_balls: 368,
            extras: 20,
            batting: [
              {
                name: "Emilio Gay",
                runs: 62,
                balls: 100,
                fours: 8,
                sixes: 0,
                sr: "62.0",
                out: true,
              },
              {
                name: "Ben Matthew Duckett",
                runs: 45,
                balls: 55,
                fours: 6,
                sixes: 1,
                sr: "81.8",
                out: true,
              },
            ],
            bowling: [
              {
                name: "Kagiso Rabada",
                overs: "16.2",
                maidens: 2,
                runs: 64,
                wickets: 4,
                econ: "3.9",
              },
            ],
          },
          {
            inning: 3,
            batting_runs: 83,
            batting_balls: 132,
            extras: 0,
            batting: [
              {
                name: "Aiden Markram",
                runs: 42,
                balls: 66,
                fours: 6,
                sixes: 0,
                sr: "63.6",
                out: false,
              },
            ],
            bowling: [
              {
                name: "Ollie Robinson",
                overs: "6.0",
                maidens: 1,
                runs: 22,
                wickets: 1,
                econ: "3.7",
              },
            ],
          },
        ],
      },
    };

    const detail = buildRealMatchDetail(
      raw,
      "2026-12-27T15:50:00Z",
      null,
      "england-vs-south-africa",
    );
    const adapted = adaptRealMatchDetail(detail);

    expect(adapted.realDisplay.inningsTabs).toHaveLength(3);
    expect(adapted.realDisplay.inningsTabs[0]?.teamName).toBe("South Africa");
    expect(adapted.realDisplay.inningsTabs[0]?.scoreText).toBe("247/10");
    expect(adapted.realDisplay.inningsTabs[1]?.teamName).toBe("England");
    expect(adapted.realDisplay.inningsTabs[1]?.scoreText).toBe("267/10");
    expect(adapted.realDisplay.inningsTabs[2]?.teamName).toBe("South Africa");
    expect(adapted.realDisplay.inningsTabs[2]?.scoreText).toBe("83/2");

    // Aiden Markram MUST be in South Africa innings (1 & 3), NEVER in England innings (2)
    expect(Object.keys(adapted.inningsStates[0]!.batters)).toContain("Aiden Markram");
    expect(Object.keys(adapted.inningsStates[1]!.batters)).not.toContain("Aiden Markram");
    expect(Object.keys(adapted.inningsStates[1]!.batters)).toContain("Emilio Gay");
    expect(Object.keys(adapted.inningsStates[2]!.batters)).toContain("Aiden Markram");

    // Multi-innings scores, Test lead, active CRR, and Stumps status
    expect(adapted.realDisplay.homeScoreText).toBe("247 & 83/2");
    expect(adapted.realDisplay.awayScoreText).toBe("267/10");
    expect(adapted.realDisplay.currentRunRate).toBe(3.77);
    expect(adapted.realDisplay.leadTrailText).toBe("South Africa lead by 63 runs");
    expect(adapted.realDisplay.target).toBeNull();
    expect(adapted.matchState.status).toBe("INNINGS_BREAK");
  });
});
