import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ExternalLink,
  History,
  Info,
  Loader2,
  MapPin,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Server,
  Shield,
  Sparkles,
  Tv,
  Wifi,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { BroadcastVideoPlayer } from "@/components/video/BroadcastVideoPlayer";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { getMatchResultText } from "@/data/demo-match-sequence";
import {
  adaptCommentaryText,
  commentaryLanguageLabels,
  commentaryStyleLabels,
} from "@/data/platform-data";
import {
  hackathonApi,
  type LiveCricketResponse,
  type RealCricketCommentaryEntry,
  type RealCricketDetailResponse,
} from "@/lib/api";
import { formatOvers } from "@/lib/cricket-engine";
import { teams } from "@/lib/demo-data";
import { adaptRealMatchDetail, normalizeRealMatchDetail } from "@/lib/real-match-adapter";
import { cn } from "@/lib/utils";
import type {
  CommentaryLanguage,
  CommentaryStyle,
  DeliveryEvent,
  DeliveryOutcome,
} from "@/types/cricket";
import { AnimatedPitchStage } from "./AnimatedPitchStage";
import { AskMatchAI } from "./AskMatchAI";
import { BallVisionAnalytics } from "./BallVisionAnalytics";
import { BroadcastScoreboard, type ScoreboardOverGroup } from "./BroadcastScoreboard";
import { KeyMomentsTab, MatchUpdatesTab } from "./KeyMomentsAndUpdates";
import { MatchOverviewTab } from "./MatchOverviewTab";
import { OverTrackerTab } from "./OverTrackerTab";
import { PlayAlongPanel } from "./PlayAlongPanel";
import { PlayingXITab } from "./PlayingXITab";
import { ProScorecard } from "./ProScorecard";
import { VoiceCommentaryBar } from "./VoiceCommentaryBar";
import { WinProbabilityCard } from "./WinProbabilityCard";

export type MatchExperienceMode = "demo" | "replay" | "live";

export const MATCH_CENTRE_TABS = [
  { id: "overview", label: "Overview" },
  { id: "live", label: "Live" },
  { id: "scorecard", label: "Scorecard" },
  { id: "squads", label: "Playing XI" },
  { id: "overs", label: "Over Tracker" },
  { id: "analytics", label: "Analytics" },
  { id: "moments", label: "Key Moments" },
  { id: "commentary", label: "Commentary" },
  { id: "updates", label: "Match Updates" },
  { id: "ai", label: "Ask AI" },
] as const;

const MODE_META: {
  id: MatchExperienceMode;
  label: string;
  desc: string;
  icon: typeof Activity;
}[] = [
  {
    id: "demo",
    label: "Demo Simulator",
    desc: "Isolated judge sandbox (matchId: demo)",
    icon: Radio,
  },
  {
    id: "replay",
    label: "Historical Replay",
    desc: "Authorized YouTube stream (ECN T20I 2024)",
    icon: Tv,
  },
  { id: "live", label: "Live Cricket", desc: "Provider-backed external live feeds", icon: Server },
];

const outcomeTone: Record<DeliveryOutcome, string> = {
  dot: "bg-[#F4F7F5] text-[#68756F] border border-[#E1E7E3]",
  "1": "bg-[#F4F7F5] text-[#18231F] border border-[#E1E7E3]",
  "2": "bg-[#F4F7F5] text-[#18231F] border border-[#E1E7E3]",
  "3": "bg-[#F4F7F5] text-[#18231F] border border-[#E1E7E3]",
  "4": "bg-[#087F5B] text-white",
  "6": "bg-[#173D32] text-[#F5D67B]",
  W: "bg-[#C83C49] text-white",
  WD: "bg-[#D4A72C]/15 text-[#7A5B0B] border border-[#D4A72C]/40",
  NB: "bg-[#D4A72C]/15 text-[#7A5B0B] border border-[#D4A72C]/40",
  B: "bg-[#F4F7F5] text-[#173D32] border border-[#E1E7E3]",
  LB: "bg-[#F4F7F5] text-[#173D32] border border-[#E1E7E3]",
};

function normalizeTabId(tab: string): string {
  if (tab === "journey") return "moments";
  if (tab === "ball-vision" || tab === "statistics") return "analytics";
  if (MATCH_CENTRE_TABS.some((t) => t.id === tab)) return tab;
  return "live";
}

export function MatchCentreView({
  matchId = "demo",
  mode: controlledMode,
  onModeChange,
  activeTab,
  explicitTabSelected = true,
  onTabChange,
}: {
  matchId?: string;
  mode?: MatchExperienceMode;
  onModeChange?: (mode: MatchExperienceMode) => void;
  activeTab: string;
  explicitTabSelected?: boolean;
  onTabChange: (tab: string) => void;
}) {
  const {
    matchState,
    innings1State,
    winProbHistory,
    demoPaused,
    setDemoPaused,
    matches,
    preferences,
    updatePreferences,
    manualRevealedIds,
    revealMatch,
    simulateAwayAndMissBalls,
    connectionStatus,
    lastUpdatedAt,
    setCatchUpOpen,
    missedDeliveries,
    resetDemoMatch,
    isRestartingDemo,
  } = useKrikbuzz();

  const effectiveMatchId = useMemo(() => {
    let decoded = matchId;
    try {
      decoded = decodeURIComponent(matchId).trim();
    } catch {
      decoded = matchId.trim();
    }
    if (!decoded || decoded === "m1") return "demo";
    return decoded;
  }, [matchId]);

  const isDemoRoute = effectiveMatchId === "demo";
  const isRealSportScoreRoute = effectiveMatchId.startsWith("real:");
  const isRealRoute = !isDemoRoute;

  const [localMode, setLocalMode] = useState<MatchExperienceMode>(
    isRealRoute ? "live" : (controlledMode ?? "demo"),
  );
  const mode: MatchExperienceMode = isRealRoute ? "live" : (controlledMode ?? localMode);
  const [liveFeed, setLiveFeed] = useState<LiveCricketResponse | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);

  // Real match detail + live SSE updates (strictly scoped to effectiveMatchId)
  const [realDetail, setRealDetail] = useState<RealCricketDetailResponse | null>(null);
  const [realDetailLoading, setRealDetailLoading] = useState(isRealRoute);
  const [realDetailError, setRealDetailError] = useState<string | null>(null);
  const [realStale, setRealStale] = useState(false);
  const [defaultTabAppliedFor, setDefaultTabAppliedFor] = useState<string | null>(null);

  // Commentary filter states
  const [commentaryFilter, setCommentaryFilter] = useState<"all" | "wickets" | "boundaries">("all");
  const [commentaryInnings, setCommentaryInnings] = useState<"all" | number>("all");
  const [aiCommentaryMap, setAiCommentaryMap] = useState<
    Record<string, RealCricketCommentaryEntry>
  >({});
  const [aiCommentaryLoading, setAiCommentaryLoading] = useState(false);
  const activeMatchIdRef = useRef(effectiveMatchId);
  const aiCommentaryMapRef = useRef(aiCommentaryMap);
  const commentaryInFlightRef = useRef<Set<string>>(new Set());
  const commentaryHydratedRef = useRef<string | null>(null);

  useEffect(() => {
    activeMatchIdRef.current = effectiveMatchId;
  }, [effectiveMatchId]);

  useEffect(() => {
    aiCommentaryMapRef.current = aiCommentaryMap;
  }, [aiCommentaryMap]);

  // All Overs modal/drawer opened from compact OVERS strip
  const [allOversOpen, setAllOversOpen] = useState(false);

  useEffect(() => {
    if (!allOversOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setAllOversOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [allOversOpen]);

  useEffect(() => {
    if (!isRealRoute) return;
    let cancelled = false;
    let activeController: AbortController | null = null;
    // Clear previous match immediately so stale data can NEVER leak into a newly selected match
    setRealDetail(null);
    setRealDetailLoading(true);
    setRealDetailError(null);
    setRealStale(false);
    setAiCommentaryMap({});
    commentaryInFlightRef.current.clear();
    commentaryHydratedRef.current = null;

    if (!isRealSportScoreRoute) {
      setRealDetailLoading(false);
      setRealDetailError(
        "This match ID is not available in the live SportScore feed. Real scores are never replaced with demo data.",
      );
      return;
    }

    const load = () => {
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      hackathonApi
        .liveCricketDetail(effectiveMatchId, controller.signal)
        .then((res) => {
          if (cancelled || controller.signal.aborted) return;
          if (!res?.match || res.match.id !== effectiveMatchId) {
            setRealDetailError(
              "Match details are not currently available from SportScore. Real scores are never replaced with demo data.",
            );
            return;
          }
          setRealDetail(res);
          setRealStale(false);
          setRealDetailError(null);
        })
        .catch((err) => {
          if (cancelled || controller.signal.aborted) return;
          if (err && typeof err === "object" && (err as { code?: string }).code === "TIMEOUT") {
            // Keep cached confirmed data for this same match if available
          }
          setRealStale(true);
          setRealDetailError("Updates delayed — unable to reach SportScore right now.");
        })
        .finally(() => {
          if (!cancelled && !controller.signal.aborted) setRealDetailLoading(false);
        });
    };

    load();

    // Live SSE stream scoped strictly to effectiveMatchId
    let es: EventSource | null = null;
    try {
      es = new EventSource(`/api/live/cricket/${encodeURIComponent(effectiveMatchId)}/events`);
      es.addEventListener("snapshot", (ev) => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as {
            detail?: RealCricketDetailResponse;
          };
          if (payload?.detail && !cancelled) {
            const normalizedSnap = normalizeRealMatchDetail(payload.detail);
            if (normalizedSnap && normalizedSnap.match.id === effectiveMatchId) {
              setRealDetail({
                ...normalizedSnap,
                available:
                  payload.detail.available !== undefined ? Boolean(payload.detail.available) : true,
                status:
                  typeof payload.detail.status === "string" ? payload.detail.status : "connected",
                attribution:
                  typeof payload.detail.attribution === "string"
                    ? payload.detail.attribution
                    : normalizedSnap.match.attribution,
                attributionUrl:
                  typeof payload.detail.attributionUrl === "string"
                    ? payload.detail.attributionUrl
                    : normalizedSnap.match.attributionUrl,
              });
              setRealStale(false);
              setRealDetailError(null);
              setRealDetailLoading(false);
            }
          }
        } catch {
          // ignore malformed frames
        }
      });
      es.addEventListener("score_update", () => {
        if (!cancelled) load();
      });
      es.addEventListener("deliveries", () => {
        if (!cancelled) load();
      });
      es.onerror = () => {
        if (!cancelled) setRealStale(true);
      };
    } catch {
      // Fallback polling still keeps match synchronized
    }

    const pollIntervalMs = effectiveMatchId.startsWith("real:sm-") ? 15_000 : 60_000;
    const pollTimer = window.setInterval(load, pollIntervalMs);
    return () => {
      cancelled = true;
      activeController?.abort();
      window.clearInterval(pollTimer);
      es?.close();
    };
  }, [isRealRoute, isRealSportScoreRoute, effectiveMatchId]);

  useEffect(() => {
    if (mode !== "live" || isRealRoute) return;
    let cancelled = false;
    setLiveLoading(true);
    hackathonApi
      .liveCricket()
      .then((res) => {
        if (!cancelled) setLiveFeed(res);
      })
      .catch(() => {
        if (!cancelled) {
          setLiveFeed({
            available: false,
            status: "unreachable",
            reason: "Unable to reach backend live cricket endpoint.",
            matches: [],
            fetched_at: null,
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLiveLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, isRealRoute]);

  async function handleDemoControl(action: "pause" | "resume" | "restart") {
    if (action === "pause") {
      setDemoPaused(true);
      return;
    }
    if (action === "resume") {
      if (matchState.status === "COMPLETED") {
        await handleDemoControl("restart");
        return;
      }
      setDemoPaused(false);
      return;
    }
    const result = await resetDemoMatch();
    if (result.ok) {
      toast.success(
        result.message ??
          (result.mode === "global"
            ? "Global demo match restarted to 0/0 (0.0 overs)."
            : result.mode === "personal_practice"
              ? "Personal practice match restarted to 0/0."
              : "Demo sandbox restarted to 0/0."),
      );
    } else {
      toast.error(result.error ?? "Unable to restart match simulation.");
    }
  }

  function selectMode(next: MatchExperienceMode) {
    if (onModeChange) onModeChange(next);
    else setLocalMode(next);
  }

  const adaptedReal = useMemo(() => {
    if (!isRealRoute || !realDetail || realDetail.match?.id !== effectiveMatchId) return null;
    try {
      return adaptRealMatchDetail(realDetail, {
        stale: realStale,
        delayedMessage: realDetailError,
      });
    } catch (err) {
      console.error("Failed to adapt real match detail payload:", err);
      return null;
    }
  }, [isRealRoute, realDetail, effectiveMatchId, realDetailError, realStale]);

  // Hydrate persisted real-match commentary & asynchronously generate entries for newest deliveries
  useEffect(() => {
    if (!isRealRoute || !isRealSportScoreRoute || !adaptedReal?.realDisplay.hasBallByBall) return;
    const matchKey = effectiveMatchId;
    const allDeliveries = adaptedReal.inningsStates
      .flatMap((st) => st.events)
      .filter((ev) => Boolean(ev.eventId))
      .sort((a, b) => b.sequence - a.sequence);
    if (allDeliveries.length === 0) return;

    const controller = new AbortController();

    const hydrateAndGenerate = async () => {
      let existingIds = new Set<string>(Object.keys(aiCommentaryMapRef.current));
      if (commentaryHydratedRef.current !== matchKey) {
        commentaryHydratedRef.current = matchKey;
        try {
          const cached = await hackathonApi.liveCricketCommentaryGet(matchKey, controller.signal);
          if (controller.signal.aborted || activeMatchIdRef.current !== matchKey) return;
          if (cached?.entries && Object.keys(cached.entries).length > 0) {
            setAiCommentaryMap((prev) => ({ ...cached.entries, ...prev }));
            existingIds = new Set([...existingIds, ...Object.keys(cached.entries)]);
          }
        } catch {
          // Non-blocking: scoreboard and deliveries must never depend on commentary endpoint
        }
      }

      if (controller.signal.aborted || activeMatchIdRef.current !== matchKey) return;
      const missingIds = allDeliveries
        .map((ev) => ev.eventId)
        .filter((id) => !existingIds.has(id) && !commentaryInFlightRef.current.has(id))
        .slice(0, 12);
      if (missingIds.length === 0) return;

      for (const id of missingIds) commentaryInFlightRef.current.add(id);
      try {
        const res = await hackathonApi.liveCricketCommentary(matchKey, missingIds);
        if (controller.signal.aborted || activeMatchIdRef.current !== matchKey) return;
        if (res?.entries && Object.keys(res.entries).length > 0) {
          setAiCommentaryMap((prev) => ({ ...prev, ...res.entries }));
        }
      } catch {
        // Release failed IDs so a later poll can retry without spamming immediately
        for (const id of missingIds) commentaryInFlightRef.current.delete(id);
      }
    };

    void hydrateAndGenerate();
    return () => {
      controller.abort();
    };
  }, [isRealRoute, isRealSportScoreRoute, effectiveMatchId, adaptedReal]);

  // Auto-select Scorecard for completed real matches or Overview for upcoming when no explicit tab param was provided
  useEffect(() => {
    if (!isRealRoute || !adaptedReal || explicitTabSelected) return;
    if (defaultTabAppliedFor === effectiveMatchId) return;
    if (adaptedReal.matchState.status === "COMPLETED") {
      setDefaultTabAppliedFor(effectiveMatchId);
      onTabChange("scorecard");
    } else if (adaptedReal.matchState.status === "UPCOMING") {
      setDefaultTabAppliedFor(effectiveMatchId);
      onTabChange("overview");
    } else {
      setDefaultTabAppliedFor(effectiveMatchId);
    }
  }, [
    isRealRoute,
    adaptedReal,
    explicitTabSelected,
    defaultTabAppliedFor,
    effectiveMatchId,
    onTabChange,
  ]);

  const activeMatchState = adaptedReal ? adaptedReal.matchState : matchState;
  const activeInnings1State = adaptedReal ? adaptedReal.innings1State : innings1State;
  const matchMeta = adaptedReal
    ? adaptedReal.matchMeta
    : (matches.find((m) => m.id === effectiveMatchId) ?? matches[0]!);
  const realDisplay = adaptedReal?.realDisplay;
  const realProviderLabel = realDisplay
    ? realDisplay.provider === "sportmonks"
      ? "Sportmonks"
      : realDisplay.provider === "cricapi"
        ? "CricketData"
        : "SportScore"
    : "";
  const realInningsStates = adaptedReal?.inningsStates;
  const bat = teams[activeMatchState.battingTeam];
  const bowl = teams[activeMatchState.bowlingTeam];

  const isMasked =
    !isRealRoute &&
    preferences.spoiler.enabled &&
    preferences.spoiler.hideLiveScores &&
    !manualRevealedIds.has(effectiveMatchId);

  const normalizedTab = normalizeTabId(activeTab);

  const visibleEvents = activeMatchState.events;

  // Complete commentary across innings, respecting filters (strictly released events)
  const combinedCommentaryEvents = useMemo(() => {
    if (realDisplay && realInningsStates && realInningsStates.length > 0) {
      const tagged = realInningsStates.flatMap((st, idx) => {
        const trueInn = realDisplay.inningsTabs[idx]?.inningNumber ?? idx + 1;
        if (commentaryInnings !== "all" && trueInn !== commentaryInnings) return [];
        return st.events.map((ev) => ({ ...ev, _trueInn: trueInn }));
      });
      const ordered = [...tagged].sort((a, b) => b.sequence - a.sequence);
      return ordered.filter((e) => {
        if (commentaryFilter === "wickets") return e.isWicket;
        if (commentaryFilter === "boundaries") return e.runsOffBat === 4 || e.runsOffBat === 6;
        return true;
      });
    }
    const e1 =
      activeMatchState.innings === 1
        ? activeMatchState.events
        : (activeInnings1State?.events ?? []);
    const e2 = activeMatchState.innings === 2 ? activeMatchState.events : [];
    const base = commentaryInnings === 1 ? e1 : commentaryInnings === 2 ? e2 : [...e2, ...e1];
    return base
      .filter((e) => {
        if (commentaryFilter === "wickets") return e.isWicket;
        if (commentaryFilter === "boundaries") return e.runsOffBat === 4 || e.runsOffBat === 6;
        return true;
      })
      .map((ev) => ({ ...ev, _trueInn: ev.innings }));
  }, [
    commentaryFilter,
    commentaryInnings,
    activeInnings1State?.events,
    activeMatchState.events,
    activeMatchState.innings,
    realDisplay,
    realInningsStates,
  ]);

  async function handleGenerateAiDescriptions() {
    if (!realDisplay || !realDisplay.hasBallByBall || aiCommentaryLoading) return;
    const ids = combinedCommentaryEvents
      .map((ev) => ev.eventId)
      .filter((id) => {
        if (!id) return false;
        const existing = aiCommentaryMap[id];
        return !existing || !existing.isAiGenerated;
      })
      .slice(0, 24);
    if (ids.length === 0) {
      toast.info("AI-grounded descriptions are already loaded for the latest visible deliveries.");
      return;
    }
    setAiCommentaryLoading(true);
    try {
      const res = await hackathonApi.liveCricketCommentary(effectiveMatchId, ids);
      setAiCommentaryMap((prev) => ({ ...prev, ...res.entries }));
      const aiTotal = Object.values(res.entries ?? {}).filter((e) => e.isAiGenerated).length;
      const fallbackTotal = res.fallbackCount ?? 0;
      if (aiTotal > 0) {
        toast.success(
          `Loaded ${aiTotal} AI-grounded delivery description${aiTotal === 1 ? "" : "s"}${
            fallbackTotal > 0 ? ` and ${fallbackTotal} verified factual notes` : ""
          }.`,
        );
      } else {
        toast.info(
          `Loaded ${fallbackTotal || Object.keys(res.entries ?? {}).length} verified delivery facts (AI service unavailable).`,
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Unable to generate AI-grounded delivery descriptions right now.",
      );
    } finally {
      setAiCommentaryLoading(false);
    }
  }

  const commentaryGroups = useMemo(() => {
    const groups: { key: string; innings: number; over: number; events: DeliveryEvent[] }[] = [];
    for (const ev of combinedCommentaryEvents) {
      const ov = Number((ev.overLabel ?? "0.0").split(".")[0] ?? 0);
      const inn = ev._trueInn;
      const key = `${inn}-${ov}`;
      const existing = groups[groups.length - 1];
      if (existing && existing.key === key) {
        existing.events.push(ev);
      } else {
        groups.push({ key, innings: inn, over: ov, events: [ev] });
      }
    }
    return groups;
  }, [combinedCommentaryEvents]);

  const demoRecentOvers = useMemo<ScoreboardOverGroup[]>(() => {
    const buildOverGroups = (
      events: DeliveryEvent[],
      inningsNumber?: number,
    ): ScoreboardOverGroup[] => {
      const map = new Map<number, ScoreboardOverGroup>();
      const chronological = [...events].sort((a, b) => a.sequence - b.sequence);
      for (const ev of chronological) {
        const ovIdx = Number((ev.overLabel ?? "0.0").split(".")[0] ?? 0);
        const ovNum = ovIdx + 1;
        const group =
          map.get(ovNum) ??
          ({
            ...(inningsNumber !== undefined ? { innings: inningsNumber } : {}),
            over: ovNum,
            runs: 0,
            wickets: 0,
            extras: 0,
            balls: [],
          } satisfies ScoreboardOverGroup);
        const ballRuns = ev.runsOffBat + ev.extras;
        group.runs += ballRuns;
        if (ev.isWicket) group.wickets = (group.wickets ?? 0) + 1;
        if (ev.extras > 0) group.extras = (group.extras ?? 0) + ev.extras;
        group.balls.push({
          outcome: ev.outcome,
          ...(ev.displayOutcome ? { displayOutcome: ev.displayOutcome } : {}),
          runs: ballRuns,
          isLegal: ev.isLegal,
          overLabel: ev.overLabel,
        });
        map.set(ovNum, group);
      }
      return [...map.values()].sort((a, b) => a.over - b.over);
    };

    if (realDisplay && realInningsStates && realInningsStates.length > 0) {
      const allRealOvers: ScoreboardOverGroup[] = [];
      realInningsStates.forEach((st, idx) => {
        const innNum = realDisplay.inningsTabs[idx]?.inningNumber ?? idx + 1;
        if (st.events.length > 0) {
          allRealOvers.push(...buildOverGroups(st.events, innNum));
        }
      });
      if (allRealOvers.length > 0) {
        return allRealOvers
          .sort((a, b) => (a.innings ?? 0) - (b.innings ?? 0) || a.over - b.over)
          .slice(-4);
      }
    } else {
      const demoGroups = buildOverGroups(visibleEvents);
      if (demoGroups.length > 0) {
        return demoGroups.slice(-4);
      }
    }

    // If real match lacks per-ball arrays but provider supplied verified over totals, show summary-only
    if (realDisplay && realDisplay.manhattanSeries.length > 0) {
      const latestSeries = realDisplay.manhattanSeries[realDisplay.manhattanSeries.length - 1];
      if (latestSeries && latestSeries.overs.length > 0) {
        return [...latestSeries.overs]
          .sort((a, b) => a.over - b.over)
          .slice(-4)
          .map((o) => ({
            innings: latestSeries.inning,
            over: o.over,
            runs: o.runs,
            summaryOnly: true,
            balls: [],
          }));
      }
    }
    return [];
  }, [realDisplay, realInningsStates, visibleEvents]);

  const finalResult = realDisplay
    ? realDisplay.resultText
    : getMatchResultText(innings1State, matchState.innings === 2 ? matchState : null);

  const innings1Summary = realDisplay
    ? null
    : matchState.innings === 2 && innings1State
      ? {
          team: innings1State.battingTeam,
          runs: innings1State.totalRuns,
          wickets: innings1State.wickets,
          overs: formatOvers(innings1State.legalBalls),
        }
      : null;

  const isEmergency = preferences.connectivityMode === "EMERGENCY";

  if (isEmergency && (!isRealRoute || adaptedReal)) {
    return (
      <div className="shell py-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4A72C]/40 bg-[#D4A72C]/10 px-5 py-3 text-sm text-[#7A5B0B]">
          <span>Low-Internet Text Scoreboard Mode Active</span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => updatePreferences({ connectivityMode: "NORMAL" })}
          >
            Restore Full Mode
          </Button>
        </div>
        <BroadcastScoreboard
          matchMeta={matchMeta}
          matchState={activeMatchState}
          realDisplay={realDisplay}
          isMasked={isMasked}
          onReveal={() => revealMatch(effectiveMatchId)}
          connectionLabel={
            realDisplay
              ? realStale
                ? "DELAYED"
                : "LIVE FEED"
              : `${connectionStatus} · ${lastUpdatedAt}`
          }
        />
      </div>
    );
  }

  return (
    <div className="shell py-6 sm:py-8 space-y-5">
      {/* Top Match Centre Bar + Mode Switcher */}
      <div className="flex flex-col gap-4 border-b border-[#E1E7E3] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#18231F] sm:text-3xl">
            {mode === "replay"
              ? "ECN Continental Cup T20I 2024 — Finals Day"
              : realDisplay
                ? realDisplay.competition
                : mode === "live"
                  ? "Live Cricket Feeds"
                  : matchMeta.series}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#68756F]">
            {realDisplay ? (
              <>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5 text-[#087F5B]" />
                  {matchMeta.venue}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Wifi className="size-3.5 text-[#087F5B]" />
                  {realStale ? "DELAYED" : "LIVE FEED"}
                </span>
                <span aria-hidden="true">·</span>
                <a
                  href={realDisplay.attributionUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="font-semibold text-[#087F5B] hover:underline"
                >
                  {realDisplay.attribution}
                </a>
              </>
            ) : mode === "demo" ? (
              <>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5 text-[#087F5B]" />
                  {matchMeta.venue}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Wifi className="size-3.5 text-[#087F5B]" />
                  {connectionStatus}
                </span>
                <span aria-hidden="true">·</span>
                <span>Updated {lastUpdatedAt}</span>
              </>
            ) : mode === "replay" ? (
              <span>Authorized External YouTube Stream · Independent from Demo Match scoring</span>
            ) : (
              <span>External cricket data provider status</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Match experience mode"
            className="inline-flex flex-wrap rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] p-1"
          >
            {MODE_META.map((m) => {
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectMode(m.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                    active ? "bg-[#087F5B] text-white" : "text-[#68756F] hover:text-[#18231F]",
                  )}
                >
                  <m.icon className="size-3.5" />
                  {m.label}
                </button>
              );
            })}
          </div>

          {mode === "demo" ? (
            <Button
              variant="outline"
              size="sm"
              className="h-9 border-[#E1E7E3] bg-white text-[#18231F] hover:bg-[#F4F7F5]"
              onClick={() =>
                missedDeliveries.length > 0 ? setCatchUpOpen(true) : simulateAwayAndMissBalls()
              }
            >
              <History className="size-3.5" />
              Catch-Up
            </Button>
          ) : null}
        </div>
      </div>

      {/* MODE: HISTORICAL REPLAY (Isolated Authorized YouTube Stream) */}
      {mode === "replay" ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,2.3fr)_minmax(20rem,1fr)] lg:items-start">
          <div className="space-y-4">
            <BroadcastVideoPlayer
              matchId="ecn-2024-finals"
              title="ECN Continental Cup T20I 2024 Finals Day — Authorized YouTube Stream"
              matchStatus="HISTORICAL REPLAY"
            />
            <div className="flex items-start gap-3 rounded-xl border border-[#087F5B]/25 bg-[#087F5B]/5 px-5 py-4 text-sm text-[#18231F]">
              <Info className="mt-0.5 size-4 shrink-0 text-[#087F5B]" />
              <div>
                <p className="font-bold">Independent Video Stream</p>
                <p className="mt-0.5 text-xs text-[#68756F]">
                  This authorized YouTube stream shows historical ECN Continental Cup T20I 2024
                  Finals Day coverage exclusively. It is intentionally separated from the fictional
                  Demo Premier League scoreboard so match data is never misrepresented as
                  synchronized.
                </p>
              </div>
            </div>
          </div>

          <aside className="rounded-2xl border border-[#E1E7E3] bg-white p-6 shadow-[var(--shadow-card)] space-y-5">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#087F5B]">
                Stream Details
              </p>
              <h2 className="mt-1 text-lg font-bold text-[#18231F]">ECN Continental Cup 2024</h2>
              <p className="mt-1 text-xs text-[#68756F]">
                Finals Day replay delivered via YouTube embed with direct external watch fallback.
              </p>
            </div>
            <dl className="divide-y divide-[#E1E7E3] text-xs">
              <div className="flex justify-between py-2.5">
                <dt className="text-[#68756F]">Source</dt>
                <dd className="font-bold text-[#18231F]">Authorized YouTube</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#68756F]">Score Sync</dt>
                <dd className="font-bold text-[#7A5B0B]">Not linked</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#68756F]">Mode</dt>
                <dd className="font-bold text-[#18231F]">Historical Replay</dd>
              </div>
            </dl>
            <div className="space-y-2 pt-1">
              <Button asChild className="w-full bg-[#087F5B] text-white hover:bg-[#173D32]">
                <a
                  href="https://www.youtube.com/watch?v=Ov7tofbFSi8"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  <ExternalLink className="size-4" />
                  Watch on YouTube
                </a>
              </Button>
              <Button
                variant="outline"
                className="w-full border-[#E1E7E3]"
                onClick={() => selectMode("demo")}
              >
                Open Judge Simulator (demo)
              </Button>
            </div>
          </aside>
        </div>
      ) : null}

      {/* MODE: LIVE CRICKET (Real SportScore Feed List — hidden when viewing a specific real match) */}
      {mode === "live" && !isRealRoute ? (
        liveLoading ? (
          <div className="rounded-2xl border border-[#E1E7E3] bg-white p-8 text-sm text-[#68756F]">
            Checking backend live cricket feed...
          </div>
        ) : liveFeed?.available && liveFeed.matches.length > 0 ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] px-4 py-2.5 text-xs">
              <span className="font-semibold text-[#173D32]">
                {liveFeed.freshness_label ?? "Connected"} · {liveFeed.matches.length} live fixtures
                (REAL_LIVE · read-only)
              </span>
              <a
                href={liveFeed.attribution_url ?? "https://sportscore.com"}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 font-bold text-[#087F5B] hover:underline"
              >
                {liveFeed.attribution ?? "Powered by SportScore"}{" "}
                <ExternalLink className="size-3" />
              </a>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {liveFeed.matches.map((lm) => (
                <Link
                  key={lm.id}
                  to="/match-centre/$matchId"
                  params={{ matchId: lm.id }}
                  search={{
                    tab:
                      lm.normalized_status === "Completed"
                        ? "scorecard"
                        : lm.normalized_status === "Upcoming"
                          ? "overview"
                          : "live",
                  }}
                  className="block space-y-2.5 rounded-2xl border border-[#E1E7E3] bg-white p-5 shadow-[var(--shadow-card)] transition-colors hover:border-[#087F5B]/60"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-[#087F5B]/10 px-2 py-0.5 font-bold uppercase text-[#087F5B]">
                        {lm.format_label ?? lm.match_type}
                      </span>
                      {lm.has_super_over ? (
                        <span className="rounded bg-[#D4A72C]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#7A5B0B]">
                          SUPER OVER
                        </span>
                      ) : null}
                    </div>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-bold",
                        lm.normalized_status === "Live"
                          ? "bg-[#C83C49]/12 text-[#C83C49]"
                          : lm.normalized_status === "Completed"
                            ? "bg-[#087F5B]/12 text-[#087F5B]"
                            : "bg-[#F4F7F5] text-[#68756F]",
                      )}
                    >
                      {lm.normalized_status ?? (lm.match_started ? "In Progress" : "Scheduled")}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {lm.home_logo ? (
                      <img
                        src={lm.home_logo}
                        alt={lm.home ?? ""}
                        className="size-6 object-contain"
                      />
                    ) : null}
                    <h3 className="text-base font-bold text-[#18231F]">
                      {lm.short_title ?? lm.name}
                    </h3>
                    {lm.away_logo ? (
                      <img
                        src={lm.away_logo}
                        alt={lm.away ?? ""}
                        className="size-6 object-contain"
                      />
                    ) : null}
                  </div>
                  <p className="text-xs text-[#68756F]">{lm.series ?? lm.venue}</p>
                  {Array.isArray(lm.scores) && lm.scores.length > 0 ? (
                    <div className="space-y-1 pt-1 text-sm tabular-nums">
                      {lm.scores.map((s, idx) => (
                        <div key={idx} className="flex justify-between gap-2">
                          <span className="text-[#68756F]">{s.inningLabel}</span>
                          <span className="font-display text-lg font-extrabold text-[#173D32]">
                            {s.runs}/{s.wickets} ({s.overs})
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between pt-1 text-xs">
                    <span className="font-semibold text-[#7A5B0B]">{lm.status}</span>
                    <span className="font-bold text-[#087F5B]">Open Match Centre →</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-[#E1E7E3] bg-white p-8 shadow-[var(--shadow-card)] lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-2.5">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#7A5B0B]">
                <Server className="size-4" /> Live Cricket Data Integration
              </p>
              <h2 className="text-2xl font-extrabold text-[#18231F]">
                {liveFeed?.status === "rate_limited"
                  ? "Live Feed Temporarily Busy"
                  : liveFeed?.status === "no_live_matches"
                    ? "No Live Matches Right Now"
                    : "Live Scores Temporarily Unavailable"}
              </h2>
              <p className="text-sm leading-relaxed text-[#68756F]">
                KRIKBUZZ LIVE never displays fabricated real-world scores. Explore the live demo
                match or historical replay while live match updates reconnect.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Button
                className="bg-[#087F5B] text-white hover:bg-[#173D32]"
                onClick={() => selectMode("demo")}
              >
                Open Judge Simulator (demo)
              </Button>
              <Button
                variant="outline"
                className="border-[#E1E7E3]"
                onClick={() => selectMode("replay")}
              >
                Watch Historical Replay
              </Button>
            </div>
          </div>
        )
      ) : null}

      {/* MODE: DEMO LIVE OR SPECIFIC REAL_LIVE MATCH (Unified Existing Match Centre UI) */}
      {(isDemoRoute && mode === "demo") || (isRealRoute && adaptedReal) ? (
        <>
          <BroadcastScoreboard
            matchMeta={matchMeta}
            matchState={activeMatchState}
            realDisplay={realDisplay}
            isMasked={isMasked}
            onReveal={() => revealMatch(effectiveMatchId)}
            modeLabel={
              realDisplay
                ? activeMatchState.status === "COMPLETED" || Boolean(realDisplay.resultText)
                  ? "Completed"
                  : activeMatchState.status === "UPCOMING"
                    ? "Upcoming"
                    : activeMatchState.status === "INNINGS_BREAK"
                      ? "Innings Break"
                      : activeMatchState.status === "RAIN_DELAY"
                        ? "Delayed"
                        : activeMatchState.status === "ABANDONED"
                          ? "Abandoned"
                          : "Real Live"
                : "Simulated Live"
            }
            statusOverride={
              realDisplay
                ? activeMatchState.status === "COMPLETED" || Boolean(realDisplay.resultText)
                  ? "COMPLETED"
                  : activeMatchState.status === "INNINGS_BREAK" ||
                      activeMatchState.status === "RAIN_DELAY" ||
                      activeMatchState.status === "UPCOMING" ||
                      activeMatchState.status === "ABANDONED"
                    ? "PAUSED"
                    : "LIVE"
                : matchState.status === "COMPLETED"
                  ? "COMPLETED"
                  : demoPaused
                    ? "PAUSED"
                    : "LIVE"
            }
            connectionLabel={
              realDisplay
                ? realStale
                  ? "Updates delayed · cached score"
                  : (() => {
                      const dt = realDisplay.fetchedAt ? new Date(realDisplay.fetchedAt) : null;
                      return dt && !Number.isNaN(dt.getTime())
                        ? `Updated ${dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                        : "Live feed connected";
                    })()
                : matchState.status === "COMPLETED"
                  ? "Match finished"
                  : `${demoPaused ? "Paused" : "Auto-updating every 3s"} · Inn ${matchState.innings}`
            }
            toss={realDisplay?.tossText ?? matchMeta.toss}
            latestOutcome={
              realDisplay && !realDisplay.hasBallByBall
                ? null
                : (visibleEvents[0]?.displayOutcome ?? visibleEvents[0]?.outcome ?? null)
            }
            latestOutcomeKey={
              realDisplay && !realDisplay.hasBallByBall
                ? `${realDisplay.homeScoreText}|${realDisplay.awayScoreText}`
                : (visibleEvents[0]?.eventId ?? matchState.sequence)
            }
            latestCommentary={
              realDisplay && !realDisplay.hasBallByBall
                ? null
                : ((realDisplay && visibleEvents[0]?.eventId
                    ? aiCommentaryMap[visibleEvents[0].eventId]?.text
                    : undefined) ??
                  visibleEvents[0]?.commentary ??
                  null)
            }
            recentOvers={demoRecentOvers}
            finalResult={finalResult}
            innings1Summary={innings1Summary}
            onAllOversClick={() => setAllOversOpen(true)}
            controls={
              realDisplay ? (
                <span className="rounded-md border border-[#E1E7E3] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#68756F]">
                  Read-only live feed
                </span>
              ) : (
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 border-[#E1E7E3] bg-white px-2.5 text-xs text-[#18231F] hover:bg-[#F4F7F5]"
                    disabled={isRestartingDemo || matchState.status === "COMPLETED"}
                    onClick={() => void handleDemoControl(demoPaused ? "resume" : "pause")}
                  >
                    {demoPaused ? (
                      <>
                        <Play className="size-3.5" />
                        Resume
                      </>
                    ) : (
                      <>
                        <Pause className="size-3.5" />
                        Pause
                      </>
                    )}
                  </Button>
                  <Button
                    size="sm"
                    variant={matchState.status === "COMPLETED" ? "default" : "outline"}
                    className={cn(
                      "h-7 px-2.5 text-xs",
                      matchState.status === "COMPLETED"
                        ? "bg-[#087F5B] text-white hover:bg-[#173D32]"
                        : "border-[#E1E7E3] bg-white text-[#18231F] hover:bg-[#F4F7F5]",
                    )}
                    disabled={isRestartingDemo}
                    onClick={() => void handleDemoControl("restart")}
                  >
                    {isRestartingDemo ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" />
                        Restarting Match...
                      </>
                    ) : (
                      <>
                        <RotateCcw className="size-3.5" />
                        Restart 0/0
                      </>
                    )}
                  </Button>
                </div>
              )
            }
          />

          {!realDisplay ? (
            <VoiceCommentaryBar matchState={matchState} innings1State={innings1State} />
          ) : null}

          {/* Horizontal 9+ Tab Bar (Matches reference CREX/Cricbuzz light bar) */}
          <div className="rounded-xl border border-[#E1E7E3] bg-white px-2 shadow-[var(--shadow-card)]">
            <div
              role="tablist"
              aria-label="Match Centre sections"
              className="no-scrollbar flex items-center gap-1 overflow-x-auto"
            >
              {MATCH_CENTRE_TABS.map((t) => {
                const active = normalizedTab === t.id;
                return (
                  <button
                    key={t.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => onTabChange(t.id)}
                    className={cn(
                      "relative shrink-0 whitespace-nowrap px-3.5 py-3 text-sm font-semibold transition-colors",
                      active ? "text-[#087F5B]" : "text-[#18231F]/80 hover:text-[#087F5B]",
                    )}
                  >
                    {t.label}
                    {active ? (
                      <motion.span
                        layoutId="mc-active-tab"
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-[#087F5B]"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main Tab Content + Play Along Sticky Sidebar */}
          <div className="grid gap-6 lg:grid-cols-[minmax(0,2.2fr)_minmax(20rem,1fr)] lg:items-start">
            <div className="min-w-0">
              <AnimatePresence mode="wait">
                <motion.div
                  key={normalizedTab}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                >
                  {isMasked && normalizedTab !== "ai" && normalizedTab !== "overview" ? (
                    <div className="flex flex-col items-center rounded-2xl border border-[#D4A72C]/40 bg-white p-12 text-center shadow-[var(--shadow-card)]">
                      <Shield className="size-9 text-[#A57E12]" />
                      <p className="mt-3 text-xl font-bold text-[#18231F]">Spoiler Shield Active</p>
                      <Button
                        size="default"
                        className="mt-5 bg-[#087F5B] text-white hover:bg-[#173D32]"
                        onClick={() => revealMatch(effectiveMatchId)}
                      >
                        Reveal Match Details
                      </Button>
                    </div>
                  ) : normalizedTab === "overview" ? (
                    <MatchOverviewTab
                      matchState={activeMatchState}
                      innings1State={activeInnings1State}
                      matchMeta={matchMeta}
                      realDisplay={realDisplay}
                    />
                  ) : normalizedTab === "live" ? (
                    <div className="space-y-5">
                      <AnimatedPitchStage
                        battingCode={realDisplay ? realDisplay.battingShort : bat.code}
                        bowlingCode={realDisplay ? realDisplay.bowlingShort : bowl.code}
                        strikerName={activeMatchState.striker || "Batter"}
                        nonStrikerName={activeMatchState.nonStriker || "Non-striker"}
                        bowlerName={activeMatchState.currentBowler || "Bowler"}
                        latestEvent={
                          realDisplay && !realDisplay.hasBallByBall ? undefined : visibleEvents[0]
                        }
                        isMasked={isMasked}
                        oversText={
                          realDisplay ? `${formatOvers(activeMatchState.legalBalls)} ov` : undefined
                        }
                        statusLabel={
                          realDisplay
                            ? activeMatchState.status === "COMPLETED"
                              ? "Match Completed"
                              : activeMatchState.status === "INNINGS_BREAK"
                                ? "Innings Break"
                                : activeMatchState.status === "RAIN_DELAY"
                                  ? "Match Delayed"
                                  : activeMatchState.status === "UPCOMING"
                                    ? "Scheduled"
                                    : realDisplay.hasBallByBall
                                      ? undefined
                                      : "Score Snapshot Live"
                            : undefined
                        }
                        isSnapshotOnly={Boolean(realDisplay && !realDisplay.hasBallByBall)}
                        badgeLabel={
                          realDisplay
                            ? `Real Match · ${realProviderLabel}`
                            : "Judge Simulator · matchId: demo"
                        }
                      />
                      <WinProbabilityCard
                        state={activeMatchState}
                        history={winProbHistory}
                        finalResult={finalResult}
                        realDisplay={realDisplay}
                      />
                    </div>
                  ) : normalizedTab === "scorecard" ? (
                    <ProScorecard
                      matchMeta={matchMeta}
                      matchState={activeMatchState}
                      innings1State={activeInnings1State}
                      realDisplay={realDisplay}
                      realInningsStates={realInningsStates}
                    />
                  ) : normalizedTab === "squads" ? (
                    <PlayingXITab
                      matchState={activeMatchState}
                      innings1State={activeInnings1State}
                      realDisplay={realDisplay}
                      realInningsStates={realInningsStates}
                    />
                  ) : normalizedTab === "overs" ? (
                    <OverTrackerTab
                      matchState={activeMatchState}
                      innings1State={activeInnings1State}
                      realDisplay={realDisplay}
                      realInningsStates={realInningsStates}
                    />
                  ) : normalizedTab === "analytics" ? (
                    <BallVisionAnalytics
                      matchState={activeMatchState}
                      innings1State={activeInnings1State}
                      winProbHistory={winProbHistory}
                      realDisplay={realDisplay}
                      realInningsStates={realInningsStates}
                    />
                  ) : normalizedTab === "moments" ? (
                    <KeyMomentsTab
                      matchState={activeMatchState}
                      innings1State={activeInnings1State}
                      realDisplay={realDisplay}
                      realInningsStates={realInningsStates}
                    />
                  ) : normalizedTab === "updates" ? (
                    <MatchUpdatesTab
                      matchState={activeMatchState}
                      innings1State={activeInnings1State}
                      realDisplay={realDisplay}
                      realInningsStates={realInningsStates}
                    />
                  ) : normalizedTab === "commentary" ? (
                    <div className="space-y-4">
                      {/* Filters & Language Controls */}
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E1E7E3] bg-white p-3.5 shadow-[var(--shadow-card)]">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="inline-flex rounded-lg border border-[#E1E7E3] bg-[#F4F7F5] p-0.5 text-xs">
                            {(["all", "wickets", "boundaries"] as const).map((f) => (
                              <button
                                key={f}
                                type="button"
                                onClick={() => setCommentaryFilter(f)}
                                className={cn(
                                  "rounded-md px-2.5 py-1 font-semibold capitalize transition-colors",
                                  commentaryFilter === f
                                    ? "bg-[#087F5B] text-white"
                                    : "text-[#68756F] hover:text-[#18231F]",
                                )}
                              >
                                {f}
                              </button>
                            ))}
                          </div>
                          <div className="inline-flex rounded-lg border border-[#E1E7E3] bg-[#F4F7F5] p-0.5 text-xs">
                            {(
                              [
                                "all",
                                ...(realDisplay && realDisplay.inningsTabs.length > 0
                                  ? realDisplay.inningsTabs.map((t) => t.inningNumber)
                                  : [1, 2]),
                              ] as Array<"all" | number>
                            ).map((inn) => (
                              <button
                                key={String(inn)}
                                type="button"
                                onClick={() => setCommentaryInnings(inn)}
                                className={cn(
                                  "rounded-md px-2.5 py-1 font-semibold transition-colors",
                                  commentaryInnings === inn
                                    ? "bg-[#173D32] text-white"
                                    : "text-[#68756F] hover:text-[#18231F]",
                                )}
                              >
                                {inn === "all"
                                  ? realDisplay && realDisplay.inningsTabs.length > 2
                                    ? "All Inn"
                                    : "Both Inn"
                                  : `Inn ${inn}`}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={preferences.commentaryStyle}
                            onChange={(e) =>
                              updatePreferences({
                                commentaryStyle: e.target.value as CommentaryStyle,
                              })
                            }
                            aria-label="Commentary style"
                            className="h-8 rounded-lg border border-[#E1E7E3] bg-white px-2.5 text-xs font-medium text-[#18231F]"
                          >
                            {Object.entries(commentaryStyleLabels).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                          <select
                            value={preferences.commentaryLanguage}
                            onChange={(e) =>
                              updatePreferences({
                                commentaryLanguage: e.target.value as CommentaryLanguage,
                              })
                            }
                            aria-label="Commentary language"
                            className="h-8 rounded-lg border border-[#E1E7E3] bg-white px-2.5 text-xs font-medium text-[#18231F]"
                          >
                            {Object.entries(commentaryLanguageLabels).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                          {realDisplay?.hasBallByBall ? (
                            <button
                              type="button"
                              onClick={() => void handleGenerateAiDescriptions()}
                              disabled={aiCommentaryLoading}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E1E7E3] bg-white px-2.5 text-xs font-bold text-[#173D32] hover:bg-[#F4F7F5] disabled:opacity-60"
                            >
                              {aiCommentaryLoading ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Sparkles className="size-3.5 text-[#087F5B]" />
                              )}
                              AI Descriptions
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => onTabChange("ai")}
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#087F5B]/10 px-2.5 text-xs font-bold text-[#087F5B] hover:bg-[#087F5B]/15"
                          >
                            <Sparkles className="size-3.5" />
                            Ask AI
                          </button>
                        </div>
                      </div>

                      {commentaryGroups.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[#E1E7E3] bg-white p-10 text-center">
                          <p className="text-sm font-bold text-[#18231F]">
                            {realDisplay
                              ? activeMatchState.events.length === 0
                                ? `No ball-by-ball commentary published by ${realProviderLabel}`
                                : "No deliveries match the active filter."
                              : matchState.events.length === 0
                                ? "Waiting for first delivery (0.0 overs)"
                                : "No deliveries match the active filter."}
                          </p>
                          <p className="mt-1 text-xs text-[#68756F]">
                            {realDisplay
                              ? `${realProviderLabel} does not supply textual commentary for every fixture. Verified deliveries appear automatically when available.`
                              : "Ball-by-ball commentary appears automatically as each ball is bowled."}
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {commentaryGroups.map((group) => (
                            <div
                              key={group.key}
                              className="overflow-hidden rounded-xl border border-[#E1E7E3] bg-white shadow-[var(--shadow-card)]"
                            >
                              <div className="flex items-center justify-between border-b border-[#E1E7E3] bg-[#F4F7F5] px-5 py-2 text-xs font-bold uppercase tracking-wider text-[#68756F]">
                                <span>
                                  Innings {group.innings} · Over {group.over + 1}
                                </span>
                                <span className="tabular-nums text-[#173D32]">
                                  {group.events.length} ball{group.events.length === 1 ? "" : "s"}
                                </span>
                              </div>
                              <div className="divide-y divide-[#E1E7E3]">
                                {group.events.map((e) => {
                                  const isKey = e.isWicket || e.runsOffBat >= 4;
                                  const hasPlayers = Boolean(e.batter && e.bowler);
                                  return (
                                    <div
                                      key={e.eventId}
                                      className={cn(
                                        "flex items-start gap-3.5 px-5 py-3.5",
                                        e.isWicket && "bg-[#C83C49]/5",
                                        !e.isWicket && e.runsOffBat === 6 && "bg-[#D4A72C]/8",
                                        !e.isWicket && e.runsOffBat === 4 && "bg-[#087F5B]/5",
                                      )}
                                    >
                                      <span className="w-10 shrink-0 pt-0.5 font-mono text-xs font-bold tabular-nums text-[#68756F]">
                                        {e.overLabel}
                                      </span>
                                      <span
                                        className={cn(
                                          "inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-1 text-xs font-bold tabular-nums",
                                          outcomeTone[e.outcome],
                                        )}
                                      >
                                        {e.displayOutcome ??
                                          (e.outcome === "dot" ? "0" : e.outcome)}
                                      </span>
                                      <div className="min-w-0 flex-1">
                                        <p
                                          className={cn(
                                            "text-sm leading-relaxed",
                                            isKey
                                              ? "font-semibold text-[#18231F]"
                                              : "text-[#18231F]/90",
                                          )}
                                        >
                                          {realDisplay
                                            ? (aiCommentaryMap[e.eventId]?.text ?? e.commentary)
                                            : adaptCommentaryText(
                                                e,
                                                preferences.commentaryStyle,
                                                preferences.commentaryLanguage,
                                              )}
                                        </p>
                                        <p className="mt-0.5 text-[11px] text-[#68756F]">
                                          {hasPlayers ? (
                                            <>
                                              {e.batter} · bowled by {e.bowler}
                                              {e.speedKmh ? ` · ${e.speedKmh} km/h` : ""}
                                              {realDisplay && aiCommentaryMap[e.eventId]?.label
                                                ? ` · ${aiCommentaryMap[e.eventId]!.label}`
                                                : ""}
                                            </>
                                          ) : realDisplay ? (
                                            aiCommentaryMap[e.eventId] ? (
                                              `${aiCommentaryMap[e.eventId]!.label} · player names omitted by provider`
                                            ) : (
                                              "Verified delivery · player names omitted by provider"
                                            )
                                          ) : (
                                            <>
                                              {e.batter} · bowled by {e.bowler}
                                            </>
                                          )}
                                        </p>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <AskMatchAI realDisplay={realDisplay} />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Sticky Interactive Play Along Sidebar */}
            <div className="lg:sticky lg:top-[5.25rem]">
              <PlayAlongPanel
                matchId={effectiveMatchId}
                realDisplay={realDisplay}
                realMatchState={adaptedReal?.matchState}
                realInnings1State={adaptedReal?.innings1State}
              />
            </div>
          </div>

          {/* All Overs Modal / Drawer */}
          <AnimatePresence>
            {allOversOpen ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="fixed inset-0 z-50 flex items-end justify-center bg-[#18231F]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
                role="dialog"
                aria-modal="true"
                aria-label="All Overs Tracker"
                onClick={() => setAllOversOpen(false)}
              >
                <motion.div
                  initial={{ y: 24, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 16, opacity: 0 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border border-[#E1E7E3] bg-[#F8FAF9] shadow-2xl sm:rounded-2xl"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-[#E1E7E3] bg-white px-5 py-3.5">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#087F5B]">
                        Full Over History
                      </p>
                      <h2 className="text-base font-extrabold text-[#18231F]">
                        All Overs · Ball-by-Ball Breakdown
                      </h2>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        className="h-8 bg-[#087F5B] text-xs font-semibold text-white hover:bg-[#173D32]"
                        onClick={() => setAllOversOpen(false)}
                      >
                        <Radio className="size-3.5" />
                        Return to Live
                      </Button>
                      <button
                        type="button"
                        aria-label="Close All Overs"
                        onClick={() => setAllOversOpen(false)}
                        className="inline-flex size-8 items-center justify-center rounded-lg border border-[#E1E7E3] bg-white text-[#68756F] transition-colors hover:bg-[#F4F7F5] hover:text-[#18231F]"
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 sm:p-5">
                    <OverTrackerTab
                      matchState={activeMatchState}
                      innings1State={activeInnings1State}
                      realDisplay={realDisplay}
                      realInningsStates={realInningsStates}
                    />
                  </div>
                </motion.div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </>
      ) : isRealRoute && realDetailLoading ? (
        <div className="rounded-2xl border border-[#E1E7E3] bg-white p-10 text-center text-sm text-[#68756F] shadow-[var(--shadow-card)]">
          Loading verified live match data…
        </div>
      ) : isRealRoute ? (
        <div className="rounded-2xl border border-dashed border-[#E1E7E3] bg-white p-10 text-center shadow-[var(--shadow-card)]">
          <h2 className="text-base font-bold text-[#18231F]">Match details unavailable</h2>
          <p className="mt-1 text-xs text-[#68756F]">
            {realDetailError ??
              "Unable to load live match data right now. Real scores are never replaced with demo data."}
          </p>
          <p className="mt-1 font-mono text-[11px] text-[#68756F]">Match ID: {effectiveMatchId}</p>
          <Button asChild size="sm" className="mt-4 bg-[#087F5B] text-white hover:bg-[#173D32]">
            <Link to="/live-matches">Back to Live Scores</Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
