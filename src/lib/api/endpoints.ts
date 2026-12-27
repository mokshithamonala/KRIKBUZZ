/**
 * Typed endpoint modules covering every FastAPI `/api/v1/*` domain.
 */

import { apiRequest, gatewayRequest, registerTokenRefresher, setAccessToken } from "./client";
import type {
  AIAskPayload,
  AIAskResult,
  AuthSession,
  AuthUser,
  BackendHealth,
  BackendMatchSummary,
  BackendTeam,
  RegisterResponse,
  UserDashboardResponse,
} from "./types";

export const healthApi = {
  check: () => apiRequest<BackendHealth>("/health", { timeoutMs: 12_000 }),
};

export const authApi = {
  register: async (payload: {
    email: string;
    password: string;
    username: string;
    display_name: string;
  }): Promise<RegisterResponse> => {
    const res = await gatewayRequest<RegisterResponse>("/api/v1/auth/register", {
      method: "POST",
      body: payload,
      includeCredentials: true,
      timeoutMs: 15_000,
    });
    if (res.access_token) {
      setAccessToken(res.access_token);
    }
    return res;
  },

  login: async (payload: { email: string; password: string }): Promise<AuthSession> => {
    const session = await gatewayRequest<AuthSession>("/api/v1/auth/login", {
      method: "POST",
      body: payload,
      includeCredentials: true,
      timeoutMs: 15_000,
    });
    setAccessToken(session.access_token);
    return session;
  },

  refresh: async (): Promise<AuthSession> => {
    const session = await gatewayRequest<AuthSession>("/api/v1/auth/refresh", {
      method: "POST",
      includeCredentials: true,
      skipAuthRefresh: true,
      timeoutMs: 15_000,
    });
    setAccessToken(session.access_token);
    return session;
  },

  callback: async (payload: {
    access_token: string;
    refresh_token?: string | null;
  }): Promise<AuthSession> => {
    const session = await gatewayRequest<AuthSession>("/api/v1/auth/callback", {
      method: "POST",
      body: payload,
      includeCredentials: true,
      skipAuthRefresh: true,
      timeoutMs: 15_000,
    });
    setAccessToken(session.access_token);
    return session;
  },

  logout: async (): Promise<void> => {
    try {
      await gatewayRequest<{ ok: boolean; message: string }>("/api/v1/auth/logout", {
        method: "POST",
        includeCredentials: true,
        skipAuthRefresh: true,
        timeoutMs: 10_000,
      });
    } finally {
      setAccessToken(null);
    }
  },

  passwordReset: (email: string) =>
    gatewayRequest<{ ok: boolean; message: string }>("/api/v1/auth/password-reset", {
      method: "POST",
      body: { email },
      timeoutMs: 15_000,
    }),

  updatePassword: (newPassword: string) =>
    gatewayRequest<{ ok: boolean; message: string }>("/api/v1/auth/update-password", {
      method: "POST",
      body: { new_password: newPassword },
      includeCredentials: true,
      timeoutMs: 15_000,
    }),

  me: () => gatewayRequest<AuthUser>("/api/v1/auth/me", { includeCredentials: true }),

  session: async (): Promise<AuthSession> => {
    const session = await gatewayRequest<AuthSession>("/api/v1/auth/session", {
      includeCredentials: true,
      skipAuthRefresh: true,
      timeoutMs: 15_000,
    });
    setAccessToken(session.access_token);
    return session;
  },
};

registerTokenRefresher(async () => {
  try {
    const refreshed = await authApi.refresh();
    return refreshed.access_token;
  } catch {
    setAccessToken(null);
    return null;
  }
});

export const usersApi = {
  me: () => gatewayRequest<AuthUser>("/api/v1/users/me", { includeCredentials: true }),
  dashboard: () =>
    gatewayRequest<UserDashboardResponse>("/api/v1/users/me/dashboard", {
      includeCredentials: true,
      timeoutMs: 15_000,
    }),
  updateMe: (body: Record<string, unknown>) =>
    gatewayRequest<AuthUser>("/api/v1/users/me", {
      method: "PATCH",
      body,
      includeCredentials: true,
    }),
  getPreferences: () => apiRequest<Record<string, unknown>>("/api/v1/users/me/preferences"),
  updatePreferences: (body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>("/api/v1/users/me/preferences", { method: "PATCH", body }),
};

export const matchesApi = {
  list: (params?: { status?: string; format?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set("status", params.status);
    if (params?.format) q.set("format", params.format);
    const suffix = q.toString() ? `?${q.toString()}` : "";
    return apiRequest<BackendMatchSummary[]>(`/api/v1/matches${suffix}`);
  },
  get: (matchId: string) => apiRequest<Record<string, unknown>>(`/api/v1/matches/${matchId}`),
  scorecard: (matchId: string) =>
    apiRequest<Record<string, unknown>>(`/api/v1/matches/${matchId}/scorecard`),
  teams: () => apiRequest<BackendTeam[]>("/api/v1/teams"),
  players: (params?: { team_code?: string; q?: string }) => {
    const q = new URLSearchParams();
    if (params?.team_code) q.set("team_code", params.team_code);
    if (params?.q) q.set("q", params.q);
    const suffix = q.toString() ? `?${q.toString()}` : "";
    return apiRequest<Record<string, unknown>[]>(`/api/v1/players${suffix}`);
  },
  commentary: (matchId: string, limit = 50) =>
    apiRequest<Record<string, unknown>[]>(`/api/v1/commentary/matches/${matchId}?limit=${limit}`),
};

export const scoringApi = {
  submitDelivery: (matchId: string, body: Record<string, unknown>, idempotencyKey?: string) =>
    apiRequest<Record<string, unknown>>(`/api/v1/scoring/matches/${matchId}/deliveries`, {
      method: "POST",
      body,
      ...(idempotencyKey ? { idempotencyKey } : {}),
    }),
  reconcile: (matchId: string, inningsNumber?: number) => {
    const q = inningsNumber ? `?innings_number=${inningsNumber}` : "";
    return apiRequest<Record<string, unknown>>(`/api/v1/scoring/matches/${matchId}/reconcile${q}`, {
      method: "POST",
    });
  },
};

export const predictionsApi = {
  mine: (matchId?: string) =>
    apiRequest<Record<string, unknown>[]>(
      `/api/v1/predictions/me${matchId ? `?match_id=${encodeURIComponent(matchId)}` : ""}`,
    ),
  submit: (payload: { match_id: string; over_number: number; bucket: "0-5" | "6-10" | "11+" }) =>
    apiRequest<Record<string, unknown>>("/api/v1/predictions", { method: "POST", body: payload }),
};

export const pollsApi = {
  list: (matchId?: string) =>
    apiRequest<Record<string, unknown>[]>(
      `/api/v1/polls${matchId ? `?match_id=${encodeURIComponent(matchId)}` : ""}`,
    ),
  vote: (pollId: string, optionId: string) =>
    apiRequest<Record<string, unknown>>(`/api/v1/polls/${pollId}/vote`, {
      method: "POST",
      body: { option_id: optionId },
    }),
};

export const quizzesApi = {
  list: () => apiRequest<Record<string, unknown>[]>("/api/v1/quizzes"),
  get: (quizId: string) => apiRequest<Record<string, unknown>>(`/api/v1/quizzes/${quizId}`),
  submitAttempt: (quizId: string, answers: number[]) =>
    apiRequest<Record<string, unknown>>(`/api/v1/quizzes/${quizId}/attempt`, {
      method: "POST",
      body: { answers },
    }),
};

export const communityApi = {
  listPosts: (roomId: string, limit = 50) =>
    apiRequest<Record<string, unknown>[]>(
      `/api/v1/community/rooms/${encodeURIComponent(roomId)}/posts?limit=${limit}`,
    ),
  createPost: (body: { room_id: string; body: string; match_id?: string; parent_id?: string }) =>
    apiRequest<Record<string, unknown>>("/api/v1/community/posts", { method: "POST", body }),
  react: (postId: string, reaction: "fire" | "clap" | "love" | "wow") =>
    apiRequest<Record<string, unknown>>(`/api/v1/community/posts/${postId}/reactions`, {
      method: "POST",
      body: { reaction },
    }),
  report: (postId: string, reason: string) =>
    apiRequest<Record<string, unknown>>(`/api/v1/community/posts/${postId}/report`, {
      method: "POST",
      body: { reason },
    }),
};

export const rewardsApi = {
  catalog: () => apiRequest<Record<string, unknown>[]>("/api/v1/rewards"),
  redeem: (rewardId: string, idempotencyKey?: string) =>
    apiRequest<Record<string, unknown>>("/api/v1/rewards/redeem", {
      method: "POST",
      body: { reward_id: rewardId, ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}) },
    }),
  transactions: () => apiRequest<Record<string, unknown>[]>("/api/v1/rewards/transactions/me"),
};

export const leaderboardApi = {
  list: (limit = 50) => apiRequest<Record<string, unknown>[]>(`/api/v1/leaderboard?limit=${limit}`),
};

export const notificationsApi = {
  list: () => apiRequest<Record<string, unknown>[]>("/api/v1/notifications"),
  markRead: (notifId: string) =>
    apiRequest<{ ok: boolean; message: string }>(`/api/v1/notifications/${notifId}/read`, {
      method: "POST",
    }),
};

export const aiApi = {
  ask: (payload: AIAskPayload) =>
    gatewayRequest<AIAskResult>("/api/v1/ai/ask", { method: "POST", body: payload }),
};

export const multicamApi = {
  feeds: (matchId?: string) =>
    apiRequest<Record<string, unknown>[]>(
      `/api/v1/multicam/feeds${matchId ? `?match_id=${encodeURIComponent(matchId)}` : ""}`,
    ),
};

export const adminApi = {
  overview: () => apiRequest<Record<string, unknown>>("/api/v1/admin/overview"),
  users: () => apiRequest<Record<string, unknown>[]>("/api/v1/admin/users"),
  reports: () => apiRequest<Record<string, unknown>[]>("/api/v1/admin/moderation/reports"),
  anomalies: () => apiRequest<Record<string, unknown>[]>("/api/v1/admin/anomalies"),
  aiLogs: () => apiRequest<Record<string, unknown>[]>("/api/v1/admin/ai-logs"),
  auditLogs: () => apiRequest<Record<string, unknown>[]>("/api/v1/admin/audit-logs"),
  settings: () => apiRequest<Record<string, unknown>>("/api/v1/admin/settings"),
};
