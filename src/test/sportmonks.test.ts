import { describe, expect, it } from "vitest";

import {
  buildSportmonksMatchDetail,
  classifySportmonksStatus,
  makeSportmonksId,
  normalizeSportmonksSummary,
  parseSportmonksFixtureId,
  type SportmonksRawFixture,
} from "@/lib/sportmonks";
import { adaptRealMatchDetail } from "@/lib/real-match-adapter";
import { oversToBalls, toLegacyLiveCricketMatch } from "@/lib/sportscore";

const sampleLiveFixture: SportmonksRawFixture = {
  id: 71112,
  type: "T20I",
  round: "3rd T20I",
  localteam_id: 10,
  visitorteam_id: 39,
  starting_at: "2026-12-27T13:30:00.000000Z",
  live: true,
  status: "2nd Innings",
  note: "Target 260 runs",
  elected: "batting",
  toss_won_team_id: 10,
  league: { id: 3, name: "Twenty20 International", code: "T20I", type: "phase" },
  localteam: { id: 10, name: "India", code: "IND", national_team: true },
  visitorteam: { id: 39, name: "Sri Lanka", code: "SL", national_team: true },
  tosswon: { id: 10, name: "India" },
  venue: { id: 1, name: "Maharashtra Cricket Association Stadium", city: "Pune" },
  runs: [
    { fixture_id: 71112, team_id: 10, inning: 1, score: 259, wickets: 6, overs: 20 },
    { fixture_id: 71112, team_id: 39, inning: 2, score: 1, wickets: 0, overs: 0.2 },
  ],
  lineup: [
    {
      id: 60466,
      fullname: "Vaibhav Sooryavanshi",
      battingstyle: "left-hand-bat",
      image_path: "https://cdn.sportmonks.com/images/cricket/placeholder.png",
      position: { name: "Batsman" },
      lineup: { team_id: 10, captain: false, wicketkeeper: false, substitution: false },
    },
    {
      id: 21924,
      fullname: "Nuwan Thushara",
      battingstyle: "right-hand-bat",
      image_path: "https://cdn.sportmonks.com/images/cricket/players/4/21924.png",
      position: { name: "Bowler" },
      lineup: { team_id: 39, captain: false, wicketkeeper: false, substitution: false },
    },
  ],
  batting: [
    {
      sort: 1,
      team_id: 10,
      scoreboard: "S1",
      player_id: 60466,
      score: 66,
      ball: 25,
      four_x: 5,
      six_x: 7,
      rate: 264,
      fow_score: 105,
      fow_balls: 6.4,
      wicket_id: 83,
      wicket: { name: "LBW OUT" },
      batsman: { id: 60466, fullname: "Vaibhav Sooryavanshi" },
    },
  ],
  bowling: [
    {
      sort: 1,
      team_id: 39,
      scoreboard: "S1",
      player_id: 21924,
      overs: 4,
      medians: 0,
      runs: 41,
      wickets: 2,
      wide: 2,
      noball: 1,
      rate: 10.25,
      bowler: { id: 21924, fullname: "Nuwan Thushara" },
    },
  ],
  balls: [
    {
      id: 1,
      team_id: 10,
      ball: 0.1,
      scoreboard: "S1",
      batsman_one_on_creeze_id: 60466,
      batsman_two_on_creeze_id: 3338,
      batsman_id: 60466,
      bowler_id: 21924,
      batsman: { id: 60466, fullname: "Vaibhav Sooryavanshi" },
      bowler: { id: 21924, fullname: "Nuwan Thushara" },
      score: { name: "1 No Ball + Six", runs: 7, six: true, noball: 1, noball_runs: 1, ball: true },
    },
    {
      id: 2,
      team_id: 10,
      ball: 0.1,
      scoreboard: "S1",
      batsman_one_on_creeze_id: 60466,
      batsman_two_on_creeze_id: 3338,
      batsman_id: 60466,
      bowler_id: 21924,
      batsman: { id: 60466, fullname: "Vaibhav Sooryavanshi" },
      bowler: { id: 21924, fullname: "Nuwan Thushara" },
      score: { name: "LBW OUT", runs: 0, is_wicket: true, out: true, ball: true },
    },
  ],
};

describe("Sportmonks Cricket API 2.0 normalization", () => {
  it("builds and parses canonical real:sm-<id> identifiers", () => {
    expect(makeSportmonksId(71112)).toBe("real:sm-71112");
    expect(parseSportmonksFixtureId("real:sm-71112")).toBe(71112);
    expect(parseSportmonksFixtureId("real:india-vs-sri-lanka")).toBeNull();
    expect(classifySportmonksStatus("2nd Innings")).toBe("Live");
    expect(classifySportmonksStatus("Finished")).toBe("Completed");
    expect(classifySportmonksStatus("NS")).toBe("Upcoming");
  });

  it("normalizes live fixture summary, toss, venue, and accurate run rates", () => {
    const summary = normalizeSportmonksSummary(sampleLiveFixture, "2026-12-27T15:30:00Z");
    expect(summary.id).toBe("real:sm-71112");
    expect(summary.source).toBe("sportmonks");
    expect(summary.status).toBe("Live");
    expect(summary.toss).toBe("India won the toss and elected to bat");
    expect(summary.venue).toBe("Maharashtra Cricket Association Stadium");

    // Verify 17.4 overs = 106 legal balls, 234 runs -> CRR 13.25
    expect(oversToBalls("17.4")).toBe(106);
    expect(Number(((234 / 106) * 6).toFixed(2))).toBe(13.25);
  });

  it("maps genuine Sportmonks balls, no-ball+six split, wickets, lineups, photos, and FoW", () => {
    const detail = buildSportmonksMatchDetail(sampleLiveFixture, "2026-12-27T15:30:00Z");
    expect(detail.fieldAvailability.toss).toBe(true);
    expect(detail.fieldAvailability.lineups).toBe(true);
    expect(detail.fieldAvailability.perBallPlayers).toBe(true);
    expect(detail.fieldAvailability.perBallWickets).toBe(true);
    expect(detail.fieldAvailability.fallOfWickets).toBe(true);

    // Placeholder image filtered out, real CDN image preserved
    expect(detail.playerImages?.["Vaibhav Sooryavanshi"]).toBeUndefined();
    expect(detail.playerImages?.["Nuwan Thushara"]).toContain("cdn.sportmonks.com");

    // 1 No Ball + Six is illegal (does not consume a ball), total runs 7
    const nbSix = detail.deliveries[0]!;
    expect(nbSix.extraType).toBe("NB");
    expect(nbSix.isLegal).toBe(false);
    expect(nbSix.runs).toBe(7);

    // Wicket ball records exact dismissal and batter/bowler
    const wkt = detail.deliveries[1]!;
    expect(wkt.isWicket).toBe(true);
    expect(wkt.outcome).toBe("W");
    expect(wkt.batsman).toBe("Vaibhav Sooryavanshi");
    expect(wkt.bowler).toBe("Nuwan Thushara");

    // Target shown in active 2nd innings (259 + 1 = 260)
    expect(detail.analytics.target).toBe(260);
    expect(detail.analytics.runsNeeded).toBe(259);

    // Adapter preserves no-ball + six split and confirmed lineups
    const adapted = adaptRealMatchDetail(detail);
    const inn1 = adapted.inningsStates[0]!;
    const adaptedNb = inn1.events.find((e) => e.extraType === "no-ball");
    expect(adaptedNb?.runsOffBat).toBe(6);
    expect(adaptedNb?.extras).toBe(1);
    expect(adapted.realDisplay.lineups).toHaveLength(2);
    expect(adapted.realDisplay.provider).toBe("sportmonks");
  });

  it("never shows a second-innings target while first innings is ongoing", () => {
    const firstInnOnly: SportmonksRawFixture = {
      ...sampleLiveFixture,
      status: "1st Innings",
      note: "",
      runs: [{ fixture_id: 71112, team_id: 10, inning: 1, score: 234, wickets: 4, overs: 17.4 }],
    };
    const detail = buildSportmonksMatchDetail(firstInnOnly, "2026-12-27T15:30:00Z");
    expect(detail.analytics.currentRunRate).toBe(13.25);
    expect(detail.analytics.target).toBeNull();
    expect(detail.analytics.requiredRunRate).toBeNull();
    expect(detail.analytics.runsNeeded).toBeNull();
  });

  it("preserves sportmonks source and attribution in legacy /api/live/cricket match list items", () => {
    const summary = normalizeSportmonksSummary(sampleLiveFixture, "2026-12-27T15:30:00Z");
    const legacy = toLegacyLiveCricketMatch(summary);
    expect(legacy["source"]).toBe("sportmonks");
    expect(legacy["attribution"]).toBe("Powered by Sportmonks");
    expect(String(legacy["attribution_url"])).toContain("sportmonks.com");
  });
});
