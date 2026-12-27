import { describe, expect, it } from "vitest";

import { normalizeLiveCricketResponse, type LiveCricketResponse } from "@/lib/api/hackathon";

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
