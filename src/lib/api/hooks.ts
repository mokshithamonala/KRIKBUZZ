/**
 * React Query hooks bound to the typed KRIKBUZZ LIVE backend API.
 * Queries are automatically disabled when `VITE_API_URL` is unset (Demo Mode).
 */

import { useQuery } from "@tanstack/react-query";
import { isBackendConfigured } from "./client";
import {
  healthApi,
  leaderboardApi,
  matchesApi,
  multicamApi,
  pollsApi,
  rewardsApi,
} from "./endpoints";

export function useBackendHealthQuery(enabled = true) {
  return useQuery({
    queryKey: ["backend", "health"],
    queryFn: healthApi.check,
    enabled: enabled && isBackendConfigured(),
    retry: false,
    staleTime: 15_000,
  });
}

export function useMatchesQuery(params?: { status?: string; format?: string }) {
  return useQuery({
    queryKey: ["matches", params ?? {}],
    queryFn: () => matchesApi.list(params),
    enabled: isBackendConfigured(),
    staleTime: 10_000,
  });
}

export function useMatchScorecardQuery(matchId: string | undefined) {
  return useQuery({
    queryKey: ["matches", matchId, "scorecard"],
    queryFn: () => matchesApi.scorecard(matchId ?? ""),
    enabled: Boolean(matchId) && isBackendConfigured(),
  });
}

export function usePollsQuery(matchId?: string) {
  return useQuery({
    queryKey: ["polls", matchId ?? "all"],
    queryFn: () => pollsApi.list(matchId),
    enabled: isBackendConfigured(),
  });
}

export function useRewardsQuery() {
  return useQuery({
    queryKey: ["rewards", "catalog"],
    queryFn: rewardsApi.catalog,
    enabled: isBackendConfigured(),
  });
}

export function useLeaderboardQuery(limit = 50) {
  return useQuery({
    queryKey: ["leaderboard", limit],
    queryFn: () => leaderboardApi.list(limit),
    enabled: isBackendConfigured(),
  });
}

export function useMulticamFeedsQuery(matchId?: string) {
  return useQuery({
    queryKey: ["multicam", "feeds", matchId ?? "all"],
    queryFn: () => multicamApi.feeds(matchId),
    enabled: isBackendConfigured(),
  });
}
