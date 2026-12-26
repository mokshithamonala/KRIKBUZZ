import { createFileRoute } from "@tanstack/react-router";

import {
  MATCH_CENTRE_TABS,
  MatchCentreView,
  type MatchExperienceMode,
} from "@/components/match/MatchCentreView";

const VALID_MODES = new Set<MatchExperienceMode>(["demo", "replay", "live"]);

export const Route = createFileRoute("/match-centre")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { tab?: string; mode?: MatchExperienceMode } => {
    const tab = search["tab"];
    const mode = search["mode"];
    return {
      ...(typeof tab === "string" ? { tab } : {}),
      ...(typeof mode === "string" && VALID_MODES.has(mode as MatchExperienceMode)
        ? { mode: mode as MatchExperienceMode }
        : {}),
    };
  },
  head: () => ({
    meta: [
      { title: "Match Centre | KRIKBUZZ LIVE" },
      {
        name: "description",
        content:
          "Widescreen Match Centre separating Demo Live scoring, authorized Historical Replay video, and Live Cricket provider feeds.",
      },
    ],
  }),
  component: MatchCentre,
});

function MatchCentre() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const active = MATCH_CENTRE_TABS.find((t) => t.id === search.tab)?.id ?? "scorecard";
  const mode: MatchExperienceMode = search.mode ?? "demo";

  return (
    <MatchCentreView
      matchId="m1"
      mode={mode}
      onModeChange={(nextMode) =>
        navigate({ to: ".", search: { tab: active, mode: nextMode }, replace: true, resetScroll: false })
      }
      activeTab={active}
      onTabChange={(tab) =>
        navigate({ to: ".", search: { tab, mode }, replace: true, resetScroll: false })
      }
    />
  );
}
