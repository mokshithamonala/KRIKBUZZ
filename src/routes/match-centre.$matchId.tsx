import { createFileRoute } from "@tanstack/react-router";

import {
  MATCH_CENTRE_TABS,
  MatchCentreView,
  type MatchExperienceMode,
} from "@/components/match/MatchCentreView";

const VALID_MODES = new Set<MatchExperienceMode>(["demo", "replay", "live"]);

const LEGACY_TAB_MAP: Record<string, string> = {
  journey: "moments",
  "ball-vision": "analytics",
  statistics: "analytics",
};

function safeDecodeMatchId(raw: string): string {
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}

export const Route = createFileRoute("/match-centre/$matchId")({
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
      { title: "Match Detail | KRIKBUZZ LIVE" },
      {
        name: "description",
        content: "Live match centre detail view with scorecard, timeline, and AI insights.",
      },
    ],
  }),
  component: MatchDetail,
});

function MatchDetail() {
  const { matchId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const decoded = safeDecodeMatchId(matchId);
  const resolvedMatchId = decoded === "m1" ? "demo" : decoded;
  const isDemo = resolvedMatchId === "demo";

  const normalizedTab = search.tab ? (LEGACY_TAB_MAP[search.tab] ?? search.tab) : undefined;
  const activeTab = MATCH_CENTRE_TABS.find((t) => t.id === normalizedTab)?.id ?? "";

  return (
    <MatchCentreView
      key={resolvedMatchId}
      matchId={resolvedMatchId}
      mode={isDemo ? (search.mode ?? "demo") : "live"}
      onModeChange={(nextMode) => {
        if (nextMode === "demo" || nextMode === "replay") {
          void navigate({
            to: "/match-centre",
            search: { mode: nextMode, tab: "live" },
          });
        } else if (isDemo) {
          void navigate({
            to: "/match-centre",
            search: { mode: "live", tab: "live" },
          });
        }
      }}
      activeTab={activeTab || "live"}
      explicitTabSelected={Boolean(activeTab)}
      onTabChange={(nextTab) => {
        void navigate({
          to: "/match-centre/$matchId",
          params: { matchId: resolvedMatchId },
          search: { tab: nextTab },
          replace: true,
          resetScroll: false,
        });
      }}
    />
  );
}
