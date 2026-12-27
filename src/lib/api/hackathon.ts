/**
 * Typed client helpers for the mandatory hackathon `/api/*` and `/ws` contract.
 * Connects to the FastAPI backend when `VITE_API_BASE_URL` (or `VITE_API_URL`) is configured.
 * Access tokens remain strictly in JS memory via `setAccessToken`.
 */

import {
  WS_BASE_URL,
  apiRequest,
  gatewayRequest,
  isBackendConfigured,
  setAccessToken,
} from "./client";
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

export interface LiveCricketMatch {
  id: string;
  external_id: string;
  name: string;
  match_type: string;
  status: string;
  venue: string;
  date: string;
  teams: string[];
  score: Array<{ r?: number; w?: number; o?: number; inning?: string }>;
  match_started: boolean;
  match_ended: boolean;
  source: string;
  fetched_at: string | null;
}

export interface LiveCricketResponse {
  available: boolean;
  status: string;
  reason?: string | null;
  matches: LiveCricketMatch[];
  fetched_at: string | null;
  poll_interval_seconds?: number;
  budget_used?: number;
  budget_limit?: number;
  budget_remaining?: number;
  stale?: boolean;
  next_refresh_at?: string | null;
}

export const hackathonApi = {
  health: () => gatewayRequest<{ status: string }>("/api/health", { timeoutMs: 12_000 }),

  servicesHealth: () =>
    gatewayRequest<ServicesHealthResponse>("/api/health/services", { timeoutMs: 15_000 }),

  liveCricket: () => apiRequest<LiveCricketResponse>("/api/live/cricket", { timeoutMs: 12_000 }),

  videoConfig: (matchId?: string) => {
    const q = matchId ? `?matchId=${encodeURIComponent(matchId)}` : "";
    return apiRequest<HackathonVideoConfig>(`/api/video-config${q}`, { timeoutMs: 10_000 });
  },

  /** Legacy hackathon simulator-only auth (production auth uses authApi on /api/v1/auth/*). */
  signup: async (payload: {
    email: string;
    password: string;
    name: string;
  }): Promise<HackathonAuthResponse> => {
    const res = await apiRequest<HackathonAuthResponse>("/api/auth/signup", {
      method: "POST",
      body: payload,
    });
    setAccessToken(res.token);
    return res;
  },

  /** Legacy hackathon simulator-only auth (production auth uses authApi on /api/v1/auth/*). */
  login: async (payload: { email: string; password: string }): Promise<HackathonAuthResponse> => {
    const res = await apiRequest<HackathonAuthResponse>("/api/auth/login", {
      method: "POST",
      body: payload,
    });
    setAccessToken(res.token);
    return res;
  },

  matches: () => apiRequest<HackathonMatchSummary[]>("/api/matches"),

  ballsSince: (matchId: string, since = 0) =>
    apiRequest<HackathonBallEvent[]>(
      `/api/matches/${encodeURIComponent(matchId)}/balls?since=${Math.max(0, Math.floor(since))}`,
    ),

  predict: (matchId: string, payload: HackathonPredictionPayload) =>
    apiRequest<Record<string, unknown>>(`/api/matches/${encodeURIComponent(matchId)}/predictions`, {
      method: "POST",
      body: payload,
    }),

  leaderboard: (matchId: string) =>
    apiRequest<HackathonLeaderboardEntry[]>(
      `/api/matches/${encodeURIComponent(matchId)}/leaderboard`,
    ),

  sendChat: (matchId: string, message: string) =>
    apiRequest<HackathonChatMessage>(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
      method: "POST",
      body: { message },
    }),

  ask: (matchId: string, question: string) =>
    apiRequest<HackathonAskResponse>(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: "POST",
      body: { question },
    }),

  simulate: (matchId: string, event?: Partial<HackathonBallEvent>) =>
    apiRequest<HackathonBallEvent>(`/api/matches/${encodeURIComponent(matchId)}/simulate`, {
      method: "POST",
      body: event ?? {},
    }),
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
  list: () => apiRequest<HistoricalReplaySummary[]>("/api/replays", { timeoutMs: 6_000 }),

  state: (replayId: string) =>
    apiRequest<HistoricalReplayState>(`/api/replays/${encodeURIComponent(replayId)}`, {
      timeoutMs: 6_000,
    }),

  ballsSince: (replayId: string, since = 0) =>
    apiRequest<HistoricalReplayBall[]>(
      `/api/replays/${encodeURIComponent(replayId)}/balls?since=${Math.max(0, Math.floor(since))}`,
      { timeoutMs: 6_000 },
    ),

  control: (
    replayId: string,
    action: "pause" | "resume" | "restart" | "set_loop",
    loop?: boolean,
  ) =>
    apiRequest<HistoricalReplayState>(`/api/replays/${encodeURIComponent(replayId)}/control`, {
      method: "POST",
      body: loop !== undefined ? { action, loop } : { action },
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
    if (typeof window === "undefined" || !isBackendConfigured() || !WS_BASE_URL) {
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
