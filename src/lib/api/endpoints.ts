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

  resendVerification: (email: string) =>
    gatewayRequest<{ ok: boolean; message: string }>("/api/v1/auth/resend-verification", {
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

  checkUsername: (username: string) =>
    gatewayRequest<{ available: boolean; checked: boolean; username: string }>(
      `/api/v1/auth/check-username?username=${encodeURIComponent(username)}`,
      { skipAuthRefresh: true, timeoutMs: 8_000 },
    ),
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
  getPreferences: () =>
    gatewayRequest<Record<string, unknown>>("/api/v1/users/me/preferences", {
      includeCredentials: true,
    }),
  updatePreferences: (body: Record<string, unknown>) =>
    gatewayRequest<Record<string, unknown>>("/api/v1/users/me/preferences", {
      method: "PATCH",
      body,
      includeCredentials: true,
    }),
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
    gatewayRequest<Record<string, unknown>[]>(
      `/api/v1/predictions/me${matchId ? `?match_id=${encodeURIComponent(matchId)}` : ""}`,
      { includeCredentials: true },
    ),
  submit: (payload: { match_id: string; over_number: number; bucket: "0-5" | "6-10" | "11+" }) =>
    gatewayRequest<Record<string, unknown>>("/api/v1/predictions", {
      method: "POST",
      body: payload,
      includeCredentials: true,
    }),
  settle: (payload: {
    match_id: string;
    over_number: number;
    bucket: "0-5" | "6-10" | "11+";
    actual_runs: number;
  }) =>
    gatewayRequest<Record<string, unknown>>("/api/v1/predictions/settle", {
      method: "POST",
      body: payload,
      includeCredentials: true,
    }),
};

export const pollsApi = {
  list: (matchId?: string) =>
    gatewayRequest<Record<string, unknown>[]>(
      `/api/v1/polls${matchId ? `?match_id=${encodeURIComponent(matchId)}` : ""}`,
      { includeCredentials: true },
    ),
  vote: (pollId: string, optionId: string) =>
    gatewayRequest<Record<string, unknown>>(`/api/v1/polls/${pollId}/vote`, {
      method: "POST",
      body: { option_id: optionId },
      includeCredentials: true,
    }),
};

export const quizzesApi = {
  list: () => gatewayRequest<Record<string, unknown>[]>("/api/v1/quizzes"),
  get: (quizId: string) => gatewayRequest<Record<string, unknown>>(`/api/v1/quizzes/${quizId}`),
  submitAttempt: (
    quizId: string,
    payload:
      | number[]
      | { score: number; correct_count: number; total_questions: number; answers?: number[] },
  ) =>
    gatewayRequest<Record<string, unknown>>(`/api/v1/quizzes/${quizId}/attempt`, {
      method: "POST",
      body: Array.isArray(payload) ? { answers: payload } : payload,
      includeCredentials: true,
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
  catalog: () => gatewayRequest<Record<string, unknown>[]>("/api/v1/rewards"),
  redeem: (rewardId: string, idempotencyKey?: string) =>
    gatewayRequest<Record<string, unknown>>("/api/v1/rewards/redeem", {
      method: "POST",
      body: { reward_id: rewardId, ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}) },
      includeCredentials: true,
      ...(idempotencyKey ? { idempotencyKey } : {}),
    }),
  transactions: () =>
    gatewayRequest<Record<string, unknown>[]>("/api/v1/rewards/transactions/me", {
      includeCredentials: true,
    }),
};

export const leaderboardApi = {
  list: (limit = 50) =>
    gatewayRequest<Record<string, unknown>[]>(`/api/v1/leaderboard?limit=${limit}`),
};

export const notificationsApi = {
  list: () =>
    gatewayRequest<Record<string, unknown>[]>("/api/v1/notifications", {
      includeCredentials: true,
    }),
  markRead: (notifId: string) =>
    gatewayRequest<{ ok: boolean; message: string }>(`/api/v1/notifications/${notifId}/read`, {
      method: "POST",
      includeCredentials: true,
    }),
  remove: (notifId: string) =>
    gatewayRequest<{ ok: boolean }>(`/api/v1/notifications/${notifId}`, {
      method: "DELETE",
      includeCredentials: true,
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
  overview: () =>
    gatewayRequest<Record<string, unknown>>("/api/v1/admin/overview", {
      includeCredentials: true,
    }),
  analytics: () =>
    gatewayRequest<Record<string, unknown>>("/api/v1/admin/analytics", {
      includeCredentials: true,
    }),
  users: () =>
    gatewayRequest<Record<string, unknown>[]>("/api/v1/admin/users", {
      includeCredentials: true,
    }),
  reports: () =>
    gatewayRequest<Record<string, unknown>[]>("/api/v1/admin/moderation/reports", {
      includeCredentials: true,
    }),
  anomalies: () =>
    gatewayRequest<Record<string, unknown>[]>("/api/v1/admin/anomalies", {
      includeCredentials: true,
    }),
  aiLogs: () =>
    gatewayRequest<Record<string, unknown>[]>("/api/v1/admin/ai-logs", {
      includeCredentials: true,
    }),
  auditLogs: () =>
    gatewayRequest<Record<string, unknown>[]>("/api/v1/admin/audit-logs", {
      includeCredentials: true,
    }),
  settings: () =>
    gatewayRequest<Record<string, unknown>>("/api/v1/admin/settings", {
      includeCredentials: true,
    }),
};
