import { Outlet, createFileRoute, useChildMatches } from "@tanstack/react-router";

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
          "Widescreen Match Centre for real-world live cricket feeds, authorized Historical Replay video, and the isolated judge Demo Simulator.",
      },
    ],
  }),
  component: MatchCentre,
});

const LEGACY_TAB_MAP: Record<string, string> = {
  journey: "moments",
  "ball-vision": "analytics",
  statistics: "analytics",
};

function MatchCentre() {
  const hasChildMatch = useChildMatches({ select: (matches) => matches.length > 0 });
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  if (hasChildMatch) {
    return <Outlet />;
  }

  const normalizedTab = search.tab ? (LEGACY_TAB_MAP[search.tab] ?? search.tab) : undefined;
  const active = MATCH_CENTRE_TABS.find((t) => t.id === normalizedTab)?.id ?? "live";
  const mode: MatchExperienceMode = search.mode ?? "live";

  return (
    <MatchCentreView
      key={mode === "demo" ? "demo-match-centre" : `match-centre-${mode}`}
      matchId="demo"
      mode={mode}
      onModeChange={(nextMode) =>
        navigate({
          to: ".",
          search: { tab: active, mode: nextMode },
          replace: true,
          resetScroll: false,
        })
      }
      activeTab={active}
      onTabChange={(tab) =>
        navigate({ to: ".", search: { tab, mode }, replace: true, resetScroll: false })
      }
    />
  );
}
