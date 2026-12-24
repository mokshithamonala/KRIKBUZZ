import { createFileRoute } from "@tanstack/react-router";

import { MATCH_CENTRE_TABS, MatchCentreView } from "@/components/match/MatchCentreView";

export const Route = createFileRoute("/match-centre")({
  validateSearch: (search: Record<string, unknown>): { tab?: string } => {
    const tab = search["tab"];
    return typeof tab === "string" ? { tab } : {};
  },
  head: () => ({
    meta: [
      { title: "Match Centre | KRIKBUZZ LIVE" },
      { name: "description", content: "Broadcast-style match centre with 10 tabs, Spoiler Shield, Never Miss a Ball, and AI Cricket Explainer." },
    ],
  }),
  component: MatchCentre,
});

function MatchCentre() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const active = MATCH_CENTRE_TABS.find((t) => t.id === search.tab)?.id ?? "scorecard";

  return (
    <MatchCentreView
      matchId="m1"
      activeTab={active}
      onTabChange={(tab) => navigate({ to: ".", search: { tab }, replace: true, resetScroll: false })}
    />
  );
}
