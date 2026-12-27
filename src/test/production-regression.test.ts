import { describe, expect, it } from "vitest";

import { normalizeLiveCricketResponse, type LiveCricketResponse } from "@/lib/api/hackathon";
import { adaptRealMatchDetail, normalizeRealMatchDetail } from "@/lib/real-match-adapter";

describe("production regression: raw Render CricAPI normalization", () => {
  it("normalizes Render CricAPI payloads missing normalized_status, scores, and counts", () => {
    const rawRenderResponse: LiveCricketResponse = {
      available: true,
      status: "connected",
      reason: null,
      fetched_at: "2026-12-27T18:14:36.134694+00:00",
      matches: [
        {
          id: "c36c30e2-2dfe-49f2-9085-5b2deb8bee95",
          external_id: "c36c30e2-2dfe-49f2-9085-5b2deb8bee95",
          name: "Thailand vs Uzbekistan, 4th T20I, Uzbekistan tour of Thailand, 2026",
          match_type: "T20",
          status: "Thailand won by 5 wkts",
          venue: "Terdthai Cricket Ground, Bangkok",
          date: "2026-12-25T06:30:00",
          teams: ["Thailand", "Uzbekistan"],
          score: [
            { r: 130, w: 3, o: 20, inning: "uzbekistan Inning 1" },
            { r: 133, w: 5, o: 14.2, inning: "Thailand,Uzbekistan Inning 1" },
          ],
          match_started: true,
          match_ended: true,
          source: "cricketdata",
          fetched_at: "2026-12-27T18:14:36.134694+00:00",
        },
        {
          id: "fe9ebb3c-2fab-4413-8fa5-9e4eba3d939a",
          external_id: "fe9ebb3c-2fab-4413-8fa5-9e4eba3d939a",
          name: "Chhattisgarh vs Rajasthan, Group C, Vijay Hazare Trophy Elite 2026-27",
          match_type: "ODI",
          status: "Match tied  -  Rajasthan won the Super over",
          venue: "Gujarat College Ground, Ahmedabad",
          date: "2026-12-27T03:30:00",
          teams: ["Chhattisgarh", "Rajasthan"],
          score: [
            { r: 236, w: 10, o: 47, inning: "chhattisgarh Inning 1" },
            { r: 236, w: 10, o: 49.5, inning: "Chhattisgarh,Rajasthan Inning 1" },
          ],
          match_started: true,
          match_ended: true,
          source: "cricketdata",
          fetched_at: "2026-12-27T18:14:36.134694+00:00",
        },
        {
          id: "live-raw-1",
          external_id: "live-raw-1",
          name: "Australia vs New Zealand, 2nd Test",
          match_type: "TEST",
          status: "Australia lead by 145 runs",
          venue: "MCG, Melbourne",
          date: "2026-12-27T00:00:00",
          teams: ["Australia", "New Zealand"],
          score: [{ r: 310, w: 4, o: 82.3, inning: "Australia Inning 1" }],
          match_started: true,
          match_ended: false,
          source: "cricketdata",
          fetched_at: "2026-12-27T18:14:36.134694+00:00",
        },
      ],
    };

    const normalized = normalizeLiveCricketResponse(rawRenderResponse);
    expect(normalized.available).toBe(true);
    expect(normalized.matches).toHaveLength(3);
    expect(normalized.counts).toEqual({ total: 3, live: 1, upcoming: 0, completed: 2 });
    expect(normalized.attribution).toBe("Powered by CricketData");

    const [thailand, chhattisgarh, australia] = normalized.matches;
    expect(thailand?.normalized_status).toBe("Completed");
    expect(thailand?.short_title).toBe("Thailand vs Uzbekistan");
    expect(thailand?.format_label).toBe("T20I");
    expect(thailand?.scores?.map((s) => s.inningLabel)).toEqual(["Uzbekistan", "Thailand"]);

    expect(chhattisgarh?.normalized_status).toBe("Completed");
    expect(chhattisgarh?.format_label).toBe("List A");
    expect(chhattisgarh?.scores?.map((s) => s.inningLabel)).toEqual(["Chhattisgarh", "Rajasthan"]);

    expect(australia?.normalized_status).toBe("Live");
    expect(australia?.format_label).toBe("Test");
    expect(australia?.scores?.[0]?.overs).toBe("82.3");
  });

  it("preserves already-normalized SportScore/Sportmonks responses unchanged", () => {
    const ssResponse: LiveCricketResponse = {
      available: true,
      status: "connected",
      provider: "sportscore",
      attribution: "Powered by SportScore",
      attribution_url: "https://sportscore.com",
      freshness_label: "Fresh live data",
      fetched_at: "2026-12-27T18:17:22.276Z",
      counts: { total: 1, live: 1, upcoming: 0, completed: 0 },
      matches: [
        {
          id: "real:knights-vs-titans",
          external_id: "knights-vs-titans",
          name: "Knights vs Titans, 4-Day Franchise Series",
          short_title: "Knights vs Titans",
          series: "4-Day Franchise Series",
          match_type: "FIRST CLASS",
          format_label: "First-Class",
          status: "1st innings (home)",
          normalized_status: "Live",
          venue: "Bloemfontein",
          date: "2026-12-27T08:00:00Z",
          teams: ["Knights", "Titans"],
          score: [],
          scores: [
            { runs: 142, wickets: 3, overs: "41.0", inningLabel: "Knights", teamName: "Knights" },
          ],
          match_started: true,
          match_ended: false,
          source: "sportscore",
          fetched_at: "2026-12-27T18:17:22.276Z",
        },
      ],
    };

    const out = normalizeLiveCricketResponse(ssResponse);
    expect(out.matches[0]?.id).toBe("real:knights-vs-titans");
    expect(out.matches[0]?.normalized_status).toBe("Live");
    expect(out.attribution).toBe("Powered by SportScore");
    expect(out.counts?.live).toBe(1);
  });
});

describe("production regression: Render snake_case match detail normalization", () => {
  it("adapts Render western-province-vs-rocks payload without crashing", () => {
    const renderPayload = {
      available: true,
      status: "connected",
      match: {
        id: "real:western-province-vs-rocks",
        external_id: "western-province-vs-rocks",
        slug: "western-province-vs-rocks",
        match_source: "REAL_LIVE",
        read_only: true,
        name: "Rocks vs Western Province, CSA 4-Day Series Division 1",
        short_title: "Rocks vs Western Province",
        series: "CSA 4-Day Series Division 1",
        competition: "CSA 4-Day Series Division 1",
        match_type: "CRICKET",
        status: "End of day",
        status_text: "End of day",
        normalized_status: "Innings Break",
        result_text: null,
        winner: null,
        venue: "Boland Park",
        venue_city: "Paarl",
        home: "Rocks",
        away: "Western Province",
        home_score_text: "0/0",
        away_score_text: "327/6",
        home_innings: [
          {
            runs: 0,
            wickets: 0,
            overs: "0",
            superOver: false,
            teamName: "Rocks",
            teamSide: "home",
          },
        ],
        away_innings: [
          {
            runs: 327,
            wickets: 6,
            overs: "93",
            superOver: false,
            teamName: "Western Province",
            teamSide: "away",
          },
        ],
        has_super_over: false,
        has_ball_by_ball: false,
        source: "sportscore",
        attribution: "Powered by SportScore",
        attribution_url: "https://sportscore.com",
        fetched_at: "2026-12-27T18:40:00+00:00",
      },
      scorecard: [
        {
          inning: 1,
          batting_runs: 327,
          batting_balls: 558,
          extras: 14,
          batting: [
            {
              name: "Jiveshan Pillay",
              runs: 40,
              balls: 87,
              fours: 6,
              sixes: 0,
              sr: "45.97",
              out: true,
              dismissal: "c Ethan-John Cunningham b Imran Manack",
            },
          ],
          bowling: [
            {
              name: "Lizaad Williams",
              overs: 15,
              maidens: 4,
              runs: 48,
              wickets: 2,
              econ: "3.2",
            },
          ],
        },
      ],
      deliveries: [],
      worm: [],
      manhattan: [],
      odds: [],
      providerUpdatedAt: null,
      lastSeq: 0,
      attribution: "Powered by SportScore",
      attributionUrl: "https://sportscore.com",
    };

    const normalized = normalizeRealMatchDetail(renderPayload);
    expect(normalized).not.toBeNull();
    expect(normalized?.match.formatLabel).toBe("First-Class");
    expect(normalized?.match.status).toBe("Innings Break");
    expect(normalized?.fieldAvailability.scorecard).toBe(true);
    expect(normalized?.fieldAvailability.ballByBall).toBe(false);
    expect(normalized?.scorecard[0]?.batting[0]?.strikeRate).toBe("45.97");
    expect(normalized?.scorecard[0]?.bowling[0]?.economy).toBe("3.2");

    const adapted = adaptRealMatchDetail(
      renderPayload as unknown as Parameters<typeof adaptRealMatchDetail>[0],
    );
    expect(adapted.matchMeta.format).toBe("TEST");
    expect(adapted.matchState.status).toBe("INNINGS_BREAK");
    expect(adapted.realDisplay.hasScorecard).toBe(true);
    expect(adapted.realDisplay.hasBallByBall).toBe(false);
    expect(adapted.realDisplay.homeName).toBe("Rocks");
    expect(adapted.realDisplay.awayName).toBe("Western Province");
  });

  it("derives overSummaries and displayOutcome when missing on Render ball-by-ball payloads", () => {
    const renderCompleted = {
      match: {
        id: "real:rajasthan-vs-chhattisgarh",
        home: "Chhattisgarh",
        away: "Rajasthan",
        competition: "Vijay Hazare Trophy",
        normalized_status: "Completed",
        status_text: "Finished",
        result_text: "Rajasthan won",
        home_innings: [
          { runs: 236, wickets: 10, overs: "47", superOver: false },
          { runs: 13, wickets: 1, overs: "1", superOver: true },
        ],
        away_innings: [
          { runs: 236, wickets: 10, overs: "49.5", superOver: false },
          { runs: 22, wickets: 0, overs: "1", superOver: true },
        ],
      },
      deliveries: [
        {
          deliveryId: "d1",
          seq: 1,
          innings: 1,
          teamSide: "home",
          over: 1,
          ballInOver: 1,
          runs: 1,
          extraType: "WD",
          isLegal: false,
          outcome: "WD",
          scoreAfterInnings: 1,
        },
        {
          deliveryId: "d2",
          seq: 2,
          innings: 1,
          teamSide: "home",
          over: 1,
          ballInOver: 1,
          runs: 4,
          extraType: "",
          isLegal: true,
          outcome: "4",
          scoreAfterInnings: 5,
        },
      ],
    };

    const adapted = adaptRealMatchDetail(
      renderCompleted as unknown as Parameters<typeof adaptRealMatchDetail>[0],
    );
    expect(adapted.matchState.status).toBe("COMPLETED");
    expect(adapted.inningsStates).toHaveLength(4);
    expect(adapted.realDisplay.hasBallByBall).toBe(true);
    expect(adapted.inningsStates[0]?.events[0]?.displayOutcome).toBe("4");
  });

  it("handles minimal upcoming payload with no scores, scorecard, or deliveries", () => {
    const upcoming = {
      match: {
        id: "real:upcoming-fixture",
        home: "Team A",
        away: "Team B",
      },
    };
    const adapted = adaptRealMatchDetail(
      upcoming as unknown as Parameters<typeof adaptRealMatchDetail>[0],
    );
    expect(adapted.matchState.status).toBe("UPCOMING");
    expect(adapted.realDisplay.hasScores).toBe(false);
    expect(adapted.realDisplay.hasScorecard).toBe(false);
    expect(adapted.realDisplay.hasBallByBall).toBe(false);
  });
});
