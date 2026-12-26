import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { MatchCentreView } from "@/components/match/MatchCentreView";

export const Route = createFileRoute("/match-centre/$matchId")({
  head: () => ({
    meta: [
      { title: "Match Detail | KRIKBUZZ LIVE" },
      { name: "description", content: "Live match centre detail view with scorecard, timeline, and AI insights." },
    ],
  }),
  component: MatchDetail,
});

function MatchDetail() {
  const { matchId } = Route.useParams();
  const [tab, setTab] = useState("scorecard");
  return <MatchCentreView matchId={matchId} activeTab={tab} onTabChange={setTab} />;
}
