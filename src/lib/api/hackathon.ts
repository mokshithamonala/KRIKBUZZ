/**
 * Typed client helpers for the mandatory hackathon `/api/*` and `/ws` contract.
 * Connects to the FastAPI backend when `VITE_API_BASE_URL` (or `VITE_API_URL`) is configured.
 * Access tokens remain strictly in JS memory via `setAccessToken`.
 */

import {
  API_BASE_URL,
  ApiError,
  WS_BASE_URL,
  executeRequest,
  gatewayRequest,
  isBackendConfigured,
  isWsConfigured,
  setAccessToken,
  type RequestOptions,
} from "./client";
import { getFreshnessLabel, normalizeCricketMatch, type RawCricketMatch } from "../cricket-feed";
import { normalizeRealMatchDetail } from "../real-match-adapter";
import type { RealDeliveryEvent, RealMatchDetail } from "../sportscore";
import type { AIAskPayload, AIAskResult, DemoSessionResponse } from "./types";

export interface HackathonUser {
  id: string;
  email: string;
  name: string;
  role: "fan" | "admin";
  roles?: string[];
  points?: number;
}

export interface HackathonAuthResponse {
  token: string;
  user: HackathonUser;
}

export interface HackathonMatchSummary {
  id: string;
  mode: string;
  isDemo?: boolean;
  series: string;
  matchCycleId?: string;
  cycleNumber?: number;
  status: string;
  homeTeam: { code: string; name: string };
  awayTeam: { code: string; name: string };
  innings: number;
  score: number;
  wickets: number;
  overs: string;
  runRate: number;
  requiredRunRate?: number | null;
  target?: number | null;
  lastSeq: number;
  striker: string;
  nonStriker: string;
  currentBowler: string;
}

export interface HackathonBallEvent {
  type?: "ball";
  seq: number;
  matchId: string;
  matchCycleId?: string;
  innings: number;
  over: number;
  ballInOver: number;
  overLabel: string;
  batter: string;
  bowler: string;
  runsOffBat: number;
  extras: number;
  extraType: string;
  isLegal: boolean;
  isWicket: boolean;
  dismissalType?: string | null;
  outcome: string;
  commentary: string;
  score: number;
  wickets: number;
  overs: string;
  target?: number | null;
  status: string;
  timestamp: string;
  isDemo?: boolean;
}

export interface HackathonPredictionPayload {
  innings: number;
  over: number;
  bucket: "0-5" | "6-10" | "11+";
}

export interface HackathonLeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  points: number;
  correctPredictions?: number;
  totalPredictions?: number;
  accuracy?: number;
  matchId?: string;
}

export interface HackathonChatMessage {
  id: string;
  matchId: string;
  userId: string;
  author: string;
  message: string;
  timestamp: string;
}

export interface HackathonAskResponse {
  answer: string;
  grounded: boolean;
  source?: string;
}

export interface HackathonVideoFeed {
  id: string;
  label: string;
  stream_type: "youtube" | "hls" | "none";
  url: string | null;
  watch_url?: string | null;
}

export interface HackathonVideoConfig {
  match_id?: string;
  provider: string;
  video_provider?: string;
  video_url?: string | null;
  video_title?: string | null;
  stream_type: "youtube" | "hls" | "none";
  playback_status?: "available" | "unavailable";
  embed_url: string | null;
  watch_url: string | null;
  synchronized: boolean;
  synchronization_status?: string;
  source_attribution?: string;
  feeds: HackathonVideoFeed[];
}

export interface ServiceReadinessItem {
  configured: boolean;
  status: string;
  provider?: string;
  model?: string;
  poll_interval_seconds?: number;
  budget_used?: number;
  budget_limit?: number;
  budget_remaining?: number;
  stale?: boolean;
  next_refresh_at?: string | null;
  last_fetched_at?: string | null;
  cached_count?: number;
  last_error?: string | null;
  keys_misconfigured?: boolean;
  designated_match_id?: string;
}

export interface ServicesHealthResponse {
  status: "ok" | "degraded";
  environment: string;
  services: {
    database: ServiceReadinessItem;
    supabase_auth: ServiceReadinessItem;
    redis: ServiceReadinessItem;
    cricket_provider: ServiceReadinessItem;
    llm_provider: ServiceReadinessItem;
    video_provider: ServiceReadinessItem;
  };
  timestamp: string;
}

export interface LiveCricketNormalizedScore {
  runs: number;
  wickets: number;
  overs: string;
  inningLabel: string;
  teamName: string;
}

export interface LiveCricketMatch {
  id: string;
  external_id: string;
  slug?: string;
  match_source?: "REAL_LIVE";
  read_only?: boolean;
  name: string;
  short_title?: string;
  series?: string;
  competition?: string;
  competition_logo?: string | null;
  competition_popular?: boolean;
  country?: string | null;
  match_type: string;
  format_label?: string;
  is_international?: boolean;
  status: string;
  status_text?: string;
  normalized_status?:
    "Upcoming" | "Live" | "Innings Break" | "Delayed" | "Completed" | "Abandoned" | "Cancelled";
  result_text?: string | null;
  winner?: string | null;
  margin?: string | null;
  venue: string;
  venue_city?: string | null;
  date: string;
  teams: string[];
  home?: string;
  away?: string;
  home_logo?: string | null;
  away_logo?: string | null;
  home_score_text?: string;
  away_score_text?: string;
  has_super_over?: boolean;
  coverage_mlive?: boolean;
  score: Array<{ r?: number; w?: number; o?: number; inning?: string }>;
  scores?: Array<LiveCricketNormalizedScore & { superOver?: boolean }>;
  match_started: boolean;
  match_ended: boolean;
  has_ball_by_ball?: boolean;
  source: string;
  attribution?: string;
  attribution_url?: string;
  fetched_at: string | null;
}

export interface LiveCricketResponse {
  available: boolean;
  status: string;
  provider?: string;
  attribution?: string;
  attribution_url?: string;
  freshness_label?: string;
  reason?: string | null;
  matches: LiveCricketMatch[];
  counts?: { total: number; live: number; upcoming: number; completed: number };
  fetched_at: string | null;
  poll_interval_seconds?: number;
  budget_used?: number;
  budget_limit?: number;
  budget_remaining?: number;
  stale?: boolean;
  next_refresh_at?: string | null;
}

export interface RealCricketDetailResponse extends RealMatchDetail {
  available: boolean;
  status: string;
  attribution: string;
  attributionUrl: string;
}

export interface RealCricketBallsResponse {
  matchId: string;
  matchSource: "REAL_LIVE";
  available: boolean;
  lastSeq: number;
  deliveries: RealDeliveryEvent[];
  unavailableReason: string | null;
  attribution: string;
  attributionUrl: string;
}

export interface RealCricketAskResponse {
  answer: string;
  verifiedFacts: string[];
  isAiGenerated: boolean;
  source: string;
  attribution: string;
  attributionUrl: string;
  generatedAt: string;
}

export interface RealCricketCommentaryEntry {
  deliveryId: string;
  text: string;
  isAiGenerated: boolean;
  source?: "gemini-grounded" | "deterministic-facts";
  label: string;
  model: string;
  generatedAt: string;
}

export interface RealCricketCommentaryResponse {
  matchId: string;
  matchSource: "REAL_LIVE";
  isAiGenerated: boolean;
  label: string;
  cachedCount: number;
  generatedCount: number;
  fallbackCount?: number;
  entries: Record<string, RealCricketCommentaryEntry>;
  attribution: string;
  attributionUrl: string;
}

export type ReactionKey = "six" | "four" | "wicket" | "amazing" | "pressure" | "comeback";

export interface PulseActivityItem {
  id: string;
  type: "reaction" | "vote" | "poll";
  label: string;
  timestamp: string;
}

export interface MatchPulseResponse {
  matchId: string;
  cycleId?: string | null;
  isDemo: boolean;
  totalReactions: number;
  counts: Record<ReactionKey, number>;
  recentActivity?: PulseActivityItem[];
  updatedAt: string;
  persisted: boolean;
}

export interface MatchPollOption {
  id: string;
  label: string;
  votes: number;
  percentage: number;
}

export interface MatchPollItem {
  id: string;
  matchId: string;
  cycleId: string | null;
  question: string;
  status: "open" | "closed";
  trigger?: string;
  closingCondition?: string;
  options: MatchPollOption[];
  totalVotes: number;
  userVoteOptionId: string | null;
  createdAt: string;
  closedAt?: string | null;
}

/**
 * Normalizes any `/api/live/cricket` response — whether from the unified SSR Node
 * gateway (Sportmonks/SportScore) or directly from the Python FastAPI Render backend
 * (CricAPI or SportScore) — so `normalized_status`, `scores`, `counts`, and
 * `freshness_label` are always populated and matches never silently vanish.
 */
export function normalizeLiveCricketResponse(raw: LiveCricketResponse): LiveCricketResponse {
  const rawList = Array.isArray(raw?.matches) ? raw.matches : [];
  const matches: LiveCricketMatch[] = rawList.map((item) => {
    const alreadyNormalized = Boolean(item.normalized_status) && Array.isArray(item.scores);
    if (alreadyNormalized) {
      return {
        ...item,
        id: String(item.id || item.external_id || item.name),
        external_id: String(item.external_id || item.id || item.name),
      };
    }
    const norm = normalizeCricketMatch(item as unknown as RawCricketMatch);
    const resolvedStatus = item.normalized_status ?? norm.status;
    return {
      ...item,
      id: item.id || norm.id,
      external_id: item.external_id || norm.id,
      name: item.name || norm.name,
      short_title: item.short_title || norm.shortTitle,
      series: item.series || norm.series,
      format_label: item.format_label || norm.formatLabel,
      is_international: item.is_international ?? norm.isInternational,
      status: item.status || norm.statusText,
      normalized_status: resolvedStatus,
      winner: item.winner ?? norm.winner,
      margin: item.margin ?? norm.margin,
      venue: item.venue || norm.venue,
      date: item.date || norm.date,
      teams: Array.isArray(item.teams) && item.teams.length > 0 ? item.teams : norm.teams,
      scores: Array.isArray(item.scores) && item.scores.length > 0 ? item.scores : norm.scores,
      match_started:
        item.match_started ??
        (resolvedStatus === "Live" ||
          resolvedStatus === "Innings Break" ||
          resolvedStatus === "Delayed" ||
          resolvedStatus === "Completed"),
      match_ended:
        item.match_ended ??
        (resolvedStatus === "Completed" ||
          resolvedStatus === "Abandoned" ||
          resolvedStatus === "Cancelled"),
      has_ball_by_ball: item.has_ball_by_ball ?? norm.hasBallByBall,
      source: item.source || norm.source,
      fetched_at: item.fetched_at ?? norm.fetchedAt ?? raw.fetched_at ?? null,
    };
  });

  const live = matches.filter((m) => m.normalized_status === "Live").length;
  const upcoming = matches.filter((m) => m.normalized_status === "Upcoming").length;
  const completed = matches.filter((m) => m.normalized_status === "Completed").length;
  const counts = raw.counts ?? {
    total: matches.length,
    live,
    upcoming,
    completed,
  };
  const available = Boolean(raw.available) || matches.length > 0;
  const status = raw.status || (matches.length > 0 ? "connected" : "no_live_matches");
  const isCricApi =
    raw.provider === "cricapi" ||
    raw.provider === "cricketdata" ||
    matches.some((m) => m.source === "cricketdata");

  return {
    ...raw,
    available,
    status,
    matches,
    counts,
    freshness_label:
      raw.freshness_label ??
      getFreshnessLabel({
        available,
        status,
        stale: Boolean(raw.stale),
        fetched_at: raw.fetched_at ?? null,
        matches,
      }),
    attribution:
      raw.attribution ?? (isCricApi ? "Powered by CricketData" : "Powered by SportScore"),
    attribution_url:
      raw.attribution_url ?? (isCricApi ? "https://cricketdata.org" : "https://sportscore.com"),
  };
}

/**
 * Prefers the same-origin `/api/live/cricket*` gateway (which serves full Sportmonks +
 * SportScore discovery, `overSummaries`, `displayOutcome`, and `/commentary`) and
 * automatically falls back to `VITE_API_BASE_URL` (Render FastAPI) if same-origin is
 * unavailable (e.g., static-only hosting) or returns an HTML/non-JSON response.
 */
async function liveCricketRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (typeof window === "undefined") {
    return gatewayRequest<T>(normalizedPath, options);
  }
  try {
    const res = await executeRequest<T>(normalizedPath, options, false);
    if (res && typeof res === "object") {
      return res;
    }
    throw new ApiError(
      "Invalid JSON response from same-origin live cricket API",
      502,
      "BAD_GATEWAY",
    );
  } catch (sameOriginErr) {
    // Respect explicit caller aborts
    if (options.signal?.aborted) throw sameOriginErr;
    if (!isBackendConfigured()) throw sameOriginErr;
    return executeRequest<T>(`${API_BASE_URL}${normalizedPath}`, options, false);
  }
}

export const hackathonApi = {
  health: () => gatewayRequest<{ status: string }>("/api/health", { timeoutMs: 12_000 }),

  servicesHealth: () =>
    gatewayRequest<ServicesHealthResponse>("/api/health/services", { timeoutMs: 15_000 }),

  liveCricket: async (): Promise<LiveCricketResponse> => {
    try {
      const sameOrigin = await liveCricketRequest<LiveCricketResponse>("/api/live/cricket", {
        timeoutMs: 15_000,
      });
      const normalized = normalizeLiveCricketResponse(sameOrigin);
      // If same-origin succeeded but returned no matches and a separate backend is configured,
      // check the external backend once as a fallback before reporting empty.
      if (
        normalized.matches.length === 0 &&
        isBackendConfigured() &&
        typeof window !== "undefined"
      ) {
        try {
          const fallback = await executeRequest<LiveCricketResponse>(
            `${API_BASE_URL}/api/live/cricket`,
            { timeoutMs: 15_000 },
            false,
          );
          if (fallback && typeof fallback === "object") {
            const normFallback = normalizeLiveCricketResponse(fallback);
            if (normFallback.matches.length > 0) return normFallback;
          }
        } catch {
          // Keep same-origin response if fallback fails
        }
      }
      return normalized;
    } catch (err) {
      if (!isBackendConfigured()) throw err;
      const fallback = await executeRequest<LiveCricketResponse>(
        `${API_BASE_URL}/api/live/cricket`,
        { timeoutMs: 15_000 },
        false,
      );
      return normalizeLiveCricketResponse(fallback);
    }
  },

  liveCricketDetail: async (
    matchId: string,
    signal?: AbortSignal,
  ): Promise<RealCricketDetailResponse> => {
    const raw = await liveCricketRequest<RealCricketDetailResponse>(
      `/api/live/cricket/${encodeURIComponent(matchId)}`,
      {
        timeoutMs: 15_000,
        ...(signal ? { signal } : {}),
      },
    );
    const normalized = normalizeRealMatchDetail(raw);
    if (!normalized) return raw;
    return {
      ...normalized,
      available: raw?.available !== undefined ? Boolean(raw.available) : true,
      status: typeof raw?.status === "string" ? raw.status : "connected",
      attribution:
        typeof raw?.attribution === "string" && raw.attribution.trim()
          ? raw.attribution
          : normalized.match.attribution,
      attributionUrl:
        typeof raw?.attributionUrl === "string" && raw.attributionUrl.trim()
          ? raw.attributionUrl
          : normalized.match.attributionUrl,
    };
  },

  liveCricketBalls: (matchId: string, since = 0) =>
    liveCricketRequest<RealCricketBallsResponse>(
      `/api/live/cricket/${encodeURIComponent(matchId)}/balls?since=${Math.max(0, Math.floor(since))}`,
      { timeoutMs: 15_000 },
    ),

  liveCricketAsk: (matchId: string, question: string) =>
    liveCricketRequest<RealCricketAskResponse>(
      `/api/live/cricket/${encodeURIComponent(matchId)}/ask`,
      {
        method: "POST",
        body: { question },
        timeoutMs: 20_000,
      },
    ),

  liveCricketCommentaryGet: (matchId: string, signal?: AbortSignal) =>
    liveCricketRequest<RealCricketCommentaryResponse>(
      `/api/live/cricket/${encodeURIComponent(matchId)}/commentary`,
      { timeoutMs: 12_000, ...(signal ? { signal } : {}) },
    ),

  liveCricketCommentary: (matchId: string, deliveryIds: string[]) =>
    liveCricketRequest<RealCricketCommentaryResponse>(
      `/api/live/cricket/${encodeURIComponent(matchId)}/commentary`,
      {
        method: "POST",
        body: { deliveryIds, allowFallback: true },
        timeoutMs: 30_000,
      },
    ),

  videoConfig: (matchId?: string) => {
    const q = matchId ? `?matchId=${encodeURIComponent(matchId)}` : "";
    return gatewayRequest<HackathonVideoConfig>(`/api/video-config${q}`, { timeoutMs: 12_000 });
  },

  signup: async (payload: {
    email: string;
    password: string;
    name: string;
  }): Promise<HackathonAuthResponse> => {
    const res = await gatewayRequest<HackathonAuthResponse>("/api/auth/signup", {
      method: "POST",
      body: payload,
    });
    if (res.token) {
      setAccessToken(res.token);
    }
    return res;
  },

  login: async (payload: { email: string; password: string }): Promise<HackathonAuthResponse> => {
    const res = await gatewayRequest<HackathonAuthResponse>("/api/auth/login", {
      method: "POST",
      body: payload,
    });
    if (res.token) {
      setAccessToken(res.token);
    }
    return res;
  },

  matches: () => gatewayRequest<HackathonMatchSummary[]>("/api/matches", { timeoutMs: 15_000 }),

  ballsSince: async (matchId: string, since = 0): Promise<HackathonBallEvent[]> => {
    const res = await gatewayRequest<HackathonBallEvent[] | { balls: HackathonBallEvent[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/balls?since=${Math.max(0, Math.floor(since))}`,
      { timeoutMs: 15_000 },
    );
    return Array.isArray(res) ? res : Array.isArray(res?.balls) ? res.balls : [];
  },

  predict: (matchId: string, payload: HackathonPredictionPayload) =>
    gatewayRequest<Record<string, unknown>>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions`,
      {
        method: "POST",
        body: payload,
        includeCredentials: true,
      },
    ),

  leaderboard: (matchId: string) =>
    gatewayRequest<HackathonLeaderboardEntry[]>(
      `/api/matches/${encodeURIComponent(matchId)}/leaderboard`,
      { timeoutMs: 15_000 },
    ),

  sendChat: (matchId: string, text: string) =>
    gatewayRequest<HackathonChatMessage>(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
      method: "POST",
      body: { text, message: text },
      includeCredentials: true,
    }),

  ask: (matchId: string, question: string) =>
    gatewayRequest<HackathonAskResponse>(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: "POST",
      body: { question },
      timeoutMs: 20_000,
    }),

  simulate: (matchId: string, event?: Partial<HackathonBallEvent>) =>
    gatewayRequest<HackathonBallEvent>(`/api/matches/${encodeURIComponent(matchId)}/simulate`, {
      method: "POST",
      body: event ?? {},
      includeCredentials: true,
    }),

  pulse: (matchId: string, cycleId?: string | null) =>
    gatewayRequest<MatchPulseResponse>(
      `/api/matches/${encodeURIComponent(matchId)}/pulse${cycleId ? `?cycleId=${encodeURIComponent(cycleId)}` : ""}`,
      { timeoutMs: 10_000 },
    ),

  sendReaction: (
    matchId: string,
    reaction: ReactionKey,
    options?: { cycleId?: string | null; matchStatus?: string },
  ) =>
    gatewayRequest<MatchPulseResponse>(`/api/matches/${encodeURIComponent(matchId)}/reactions`, {
      method: "POST",
      body: {
        reaction,
        ...(options?.cycleId ? { cycleId: options.cycleId } : {}),
        ...(options?.matchStatus ? { matchStatus: options.matchStatus } : {}),
      },
      includeCredentials: true,
      timeoutMs: 10_000,
    }),

  restartMatch: (
    matchId: string,
    options?: { scope?: "auto" | "global" | "sandbox" | "personal" },
  ) =>
    gatewayRequest<{
      ok: boolean;
      mode: "global" | "personal_practice" | "sandbox";
      matchId: string;
      matchCycleId: string;
      cycleNumber?: number;
      status: "LIVE";
      innings: 1;
      score: 0;
      wickets: 0;
      overs: "0.0";
      lastSeq: number;
      upstreamSynced?: boolean;
      message?: string;
      restartedAt: string;
    }>(`/api/matches/${encodeURIComponent(matchId)}/restart`, {
      method: "POST",
      body: { scope: options?.scope ?? "auto" },
      includeCredentials: true,
      timeoutMs: 12_000,
    }),

  polls: async (matchId: string, cycleId?: string | null): Promise<MatchPollItem[]> => {
    const res = await gatewayRequest<MatchPollItem[] | { polls: MatchPollItem[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/polls${cycleId ? `?cycleId=${encodeURIComponent(cycleId)}` : ""}`,
      { includeCredentials: true, timeoutMs: 10_000 },
    );
    return Array.isArray(res) ? res : Array.isArray(res?.polls) ? res.polls : [];
  },

  votePoll: async (
    matchId: string,
    pollId: string,
    optionId: string,
    cycleId?: string | null,
    matchStatus?: string,
  ): Promise<MatchPollItem> => {
    const res = await gatewayRequest<MatchPollItem | { ok: boolean; poll: MatchPollItem }>(
      `/api/matches/${encodeURIComponent(matchId)}/polls/${encodeURIComponent(pollId)}/vote`,
      {
        method: "POST",
        body: {
          optionId,
          ...(cycleId ? { cycleId } : {}),
          ...(matchStatus ? { matchStatus } : {}),
        },
        includeCredentials: true,
        timeoutMs: 10_000,
      },
    );
    return "poll" in res ? res.poll : res;
  },

  createAdminPoll: async (payload: {
    matchId: string;
    question: string;
    options: string[];
    closingCondition?: string;
    cycleId?: string | null;
  }): Promise<MatchPollItem> => {
    const res = await gatewayRequest<MatchPollItem | { ok: boolean; poll: MatchPollItem }>(
      "/api/v1/admin/polls",
      {
        method: "POST",
        body: payload,
        includeCredentials: true,
        timeoutMs: 10_000,
      },
    );
    return "poll" in res ? res.poll : res;
  },

  closeAdminPoll: async (pollId: string): Promise<MatchPollItem> => {
    const res = await gatewayRequest<MatchPollItem | { ok: boolean; poll: MatchPollItem }>(
      `/api/v1/admin/polls/${encodeURIComponent(pollId)}/close`,
      {
        method: "POST",
        includeCredentials: true,
        timeoutMs: 10_000,
      },
    );
    return "poll" in res ? res.poll : res;
  },
};

export interface HistoricalReplaySummary {
  replayId: string;
  title: string;
  series: string;
  venue: string;
  format: string;
  isRealDataset: boolean;
  datasetSource: string;
  status: "REPLAY_LIVE" | "PAUSED" | "COMPLETED";
  seq: number;
  totalDeliveries: number;
  score: number;
  wickets: number;
  overs: string;
}

export interface HistoricalReplayBall {
  type: "ball";
  seq: number;
  matchId: string;
  isHistoricalReplay: boolean;
  isRealDataset: boolean;
  datasetSource: string;
  innings: number;
  over: number;
  overLabel: string;
  batter: string;
  bowler: string;
  runsOffBat: number;
  extras: number;
  extraType: string;
  isLegal: boolean;
  isWicket: boolean;
  dismissalType?: string | null;
  outcome: string;
  commentary: string;
  score: number;
  wickets: number;
  overs: string;
  target?: number | null;
  status: string;
  finalResult?: string | null;
  timestamp: string;
}

export interface HistoricalReplayOverSummary {
  over: number;
  runs: number;
  balls: Array<{
    outcome: string;
    runs: number;
    isLegal: boolean;
    overLabel: string;
  }>;
}

export interface HistoricalReplayState {
  replayId: string;
  title: string;
  series: string;
  venue: string;
  toss: string;
  date: string;
  format: string;
  homeTeam: { code: string; name: string };
  awayTeam: { code: string; name: string };
  battingTeam: string;
  bowlingTeam: string;
  isHistoricalReplay: boolean;
  isRealDataset: boolean;
  datasetSource: string;
  paused: boolean;
  loop: boolean;
  completed: boolean;
  status: "REPLAY_LIVE" | "PAUSED" | "COMPLETED";
  finalResult?: string | null;
  innings: number;
  innings1Summary?: { team: string; runs: number; wickets: number; overs: string } | null;
  score: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  target?: number | null;
  runRate: number;
  requiredRunRate?: number | null;
  runsRequired?: number | null;
  ballsRemaining?: number | null;
  seq: number;
  totalDeliveries: number;
  striker: {
    name: string;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    strikeRate: number;
  };
  nonStriker: {
    name: string;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    strikeRate: number;
  };
  currentBowler: {
    name: string;
    overs: string;
    runs: number;
    wickets: number;
    economy: number;
  };
  partnership: { runs: number; balls: number };
  lastWicket?: {
    batter: string;
    bowler: string;
    dismissal: string;
    score: string;
    over: string;
  } | null;
  recentOvers: HistoricalReplayOverSummary[];
  latestBall?: HistoricalReplayBall | null;
}

export const replayApi = {
  list: () => gatewayRequest<HistoricalReplaySummary[]>("/api/replays", { timeoutMs: 12_000 }),

  state: (replayId: string) =>
    gatewayRequest<HistoricalReplayState>(`/api/replays/${encodeURIComponent(replayId)}`, {
      timeoutMs: 12_000,
    }),

  ballsSince: (replayId: string, since = 0) =>
    gatewayRequest<HistoricalReplayBall[]>(
      `/api/replays/${encodeURIComponent(replayId)}/balls?since=${Math.max(0, Math.floor(since))}`,
      { timeoutMs: 12_000 },
    ),

  control: (
    replayId: string,
    action: "pause" | "resume" | "restart" | "set_loop",
    loop?: boolean,
  ) =>
    gatewayRequest<HistoricalReplayState>(`/api/replays/${encodeURIComponent(replayId)}/control`, {
      method: "POST",
      body: loop !== undefined ? { action, loop } : { action },
      includeCredentials: true,
    }),
};

export type HackathonWsMessage =
  | HackathonBallEvent
  | {
      type: "chat";
      message: string;
      author?: string;
      userId?: string;
      id?: string;
      timestamp?: string;
    }
  | { type: "pong" }
  | { type: string; seq?: number; [key: string]: unknown };

export class HackathonWsClient {
  private socket: WebSocket | null = null;
  private closedManually = false;
  private reconnectAttempts = 0;
  private lastSeq: number;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly matchId: string;
  private readonly onMessage: (msg: HackathonWsMessage) => void;
  private readonly onStatus?: (
    status: "connecting" | "connected" | "disconnected" | "error",
  ) => void;

  constructor(options: {
    matchId: string;
    since?: number;
    onMessage: (msg: HackathonWsMessage) => void;
    onStatus?: (status: "connecting" | "connected" | "disconnected" | "error") => void;
  }) {
    this.matchId = options.matchId;
    this.lastSeq = options.since ?? 0;
    this.onMessage = options.onMessage;
    if (options.onStatus) this.onStatus = options.onStatus;
  }

  connect(): void {
    if (typeof window === "undefined" || !isWsConfigured()) {
      return;
    }
    this.closedManually = false;
    this.onStatus?.("connecting");

    const url = `${WS_BASE_URL}/ws?matchId=${encodeURIComponent(this.matchId)}&since=${this.lastSeq}`;
    try {
      this.socket = new WebSocket(url);
    } catch {
      this.onStatus?.("error");
      this.scheduleReconnect();
      return;
    }

    this.socket.onopen = () => {
      this.reconnectAttempts = 0;
      this.onStatus?.("connected");
      this.startHeartbeat();
    };

    this.socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as HackathonWsMessage;
        if (msg.type === "pong") return;
        const seq = "seq" in msg && typeof msg.seq === "number" ? msg.seq : undefined;
        if (msg.type === "ball" && seq !== undefined) {
          if (seq <= this.lastSeq) return;
          this.lastSeq = seq;
        }
        this.onMessage(msg);
      } catch {
        // Ignore malformed frames safely
      }
    };

    this.socket.onerror = () => {
      this.onStatus?.("error");
    };

    this.socket.onclose = () => {
      this.stopHeartbeat();
      if (!this.closedManually) {
        this.onStatus?.("disconnected");
        this.scheduleReconnect();
      }
    };
  }

  close(): void {
    this.closedManually = true;
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
    this.onStatus?.("disconnected");
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.socket && this.socket.readyState === WebSocket.OPEN) {
        this.socket.send(JSON.stringify({ type: "ping" }));
      }
    }, 25_000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.closedManually) return;
    const delayMs = Math.min(15_000, 1_000 * 2 ** Math.min(this.reconnectAttempts, 4));
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, delayMs);
  }
}

export const demoSessionApi = {
  init: (sessionId?: string) =>
    gatewayRequest<DemoSessionResponse>("/api/demo/session", {
      method: "POST",
      body: sessionId ? { session_id: sessionId } : {},
      timeoutMs: 6_000,
    }),

  get: (sessionId: string) =>
    gatewayRequest<DemoSessionResponse>(`/api/demo/session/${encodeURIComponent(sessionId)}`, {
      timeoutMs: 6_000,
    }),

  recordAction: (
    sessionId: string,
    payload: {
      action_type: "prediction" | "quiz" | "reward" | "voice" | "navigation" | "session";
      title: string;
      detail: string;
      xp_delta?: number;
      prediction?: Record<string, unknown>;
      quiz_id?: string;
      quiz_score?: number;
      reward?: Record<string, unknown>;
    },
  ) =>
    gatewayRequest<DemoSessionResponse>(
      `/api/demo/session/${encodeURIComponent(sessionId)}/action`,
      {
        method: "POST",
        body: payload,
        timeoutMs: 6_000,
      },
    ),
};

export const voiceApi = {
  ask: (payload: AIAskPayload) =>
    gatewayRequest<AIAskResult>("/api/voice/ask", {
      method: "POST",
      body: payload,
      timeoutMs: 12_000,
    }),
};

export interface AdminSystemOverview {
  active_demo_sessions: number;
  voice_cache_entries?: number;
  services: ServicesHealthResponse["services"];
  timestamp: string;
}

export const adminOverviewApi = {
  systemOverview: () =>
    gatewayRequest<AdminSystemOverview>("/api/admin/system-overview", { timeoutMs: 6_000 }),
};
