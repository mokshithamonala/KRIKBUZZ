/**
 * Centralized server-side SportScore Cricket API polling, caching, deduplication,
 * exponential backoff, rate-limit protection, and SSE subscriber registry.
 *
 * All browser clients share this single cached upstream pipeline instead of calling
 * SportScore independently. Keeps any optional SPORTSCORE_API_KEY strictly server-side.
 */

import {
  SPORTSCORE_ATTRIBUTION_TEXT,
  SPORTSCORE_ATTRIBUTION_URL,
  SPORTSCORE_BASE_URL,
  buildRealMatchDetail,
  normalizeSportScoreSummary,
  sanitizeSlug,
  toLegacyLiveCricketMatch,
  type RealDeliveryEvent,
  type RealMatchDetail,
  type RealMatchSummary,
  type SportScoreRawMatch,
} from "../lib/sportscore";
import { deliveryStore } from "./delivery-store";

const DEFAULT_POLL_INTERVAL_SECONDS = 60; // Matches SportScore edge Cache-Control: max-age=60
const MIN_POLL_INTERVAL_SECONDS = 30;
const MAX_BACKOFF_MS = 120_000;
const BASE_BACKOFF_MS = 5_000;
const DAILY_REQUEST_SOFT_LIMIT = 9_500; // Buffer under documented ~10,000 req/24h anonymous limit

interface MatchCacheEntry {
  detail: RealMatchDetail;
  fetchedAtMs: number;
  lastScoreHash: string;
  correctionCount: number;
  deliveredIds: Set<string>;
}

interface Subscriber {
  id: string;
  send: (event: string, data: unknown) => void;
  close: () => void;
}

class SportScoreService {
  private listCache: {
    matches: RealMatchSummary[];
    fetchedAtIso: string;
    fetchedAtMs: number;
  } | null = null;

  private listInFlight: Promise<RealMatchSummary[]> | null = null;
  private matchCache = new Map<string, MatchCacheEntry>();
  private matchInFlight = new Map<string, Promise<RealMatchDetail | null>>();
  private knownBallByBall = new Map<string, boolean>();
  private subscribers = new Map<string, Set<Subscriber>>();

  // Quota & backoff tracking
  private utcDay = this.todayUtc();
  private requestsToday = 0;
  private consecutiveFailures = 0;
  private backoffUntilMs = 0;
  private lastError: string | null = null;
  private lastStatus: string = "idle";
  private lastSuccessfulFetchIso: string | null = null;
  private totalErrors = 0;
  private rateLimitedUntilMs = 0;

  private todayUtc(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private rollDayIfNeeded(): void {
    const today = this.todayUtc();
    if (today !== this.utcDay) {
      this.utcDay = today;
      this.requestsToday = 0;
    }
  }

  private getPollIntervalMs(): number {
    const raw = Number(process.env["SPORTSCORE_POLL_INTERVAL_SECONDS"] ?? "");
    const secs =
      Number.isFinite(raw) && raw >= MIN_POLL_INTERVAL_SECONDS
        ? Math.min(3600, raw)
        : DEFAULT_POLL_INTERVAL_SECONDS;
    return secs * 1000;
  }

  private getDailyLimit(): number {
    const raw = Number(process.env["SPORTSCORE_DAILY_BUDGET"] ?? "");
    if (Number.isFinite(raw) && raw >= 10) return Math.min(100_000, Math.floor(raw));
    return DAILY_REQUEST_SOFT_LIMIT;
  }

  private getOptionalApiKey(): string {
    const key = (process.env["SPORTSCORE_API_KEY"] ?? "").trim();
    if (!key || key.toLowerCase().includes("placeholder") || key.toLowerCase().startsWith("your")) {
      return "";
    }
    return key;
  }

  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      accept: "application/json",
      "user-agent": "KrikbuzzLive/2.0 (SportScore integration)",
    };
    const apiKey = this.getOptionalApiKey();
    if (apiKey) {
      headers["x-api-key"] = apiKey;
    }
    return headers;
  }

  private async fetchJson(
    pathWithQuery: string,
    timeoutMs = 10_000,
  ): Promise<{
    ok: boolean;
    status: number;
    data: unknown;
    error?: string;
    retryAfterMs?: number;
  }> {
    this.rollDayIfNeeded();

    const now = Date.now();
    if (now < this.rateLimitedUntilMs) {
      return { ok: false, status: 429, data: null, error: "rate_limited" };
    }
    if (now < this.backoffUntilMs) {
      return { ok: false, status: 503, data: null, error: "backoff_active" };
    }
    if (this.requestsToday >= this.getDailyLimit()) {
      this.lastError = "daily_budget_exhausted";
      this.lastStatus = "rate_limited";
      return { ok: false, status: 429, data: null, error: "daily_budget_exhausted" };
    }

    // Strict allowlist host — never accepts user-supplied URLs
    const url = `${SPORTSCORE_BASE_URL}${pathWithQuery}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    this.requestsToday += 1;

    try {
      const res = await fetch(url, {
        method: "GET",
        headers: this.buildHeaders(),
        signal: controller.signal,
      });

      if (res.status === 429) {
        const retryAfter = Number(res.headers.get("retry-after") ?? "");
        const retryMs =
          Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(300_000, retryAfter * 1000)
            : 60_000;
        this.rateLimitedUntilMs = Date.now() + retryMs;
        this.lastError = "rate_limited";
        this.lastStatus = "rate_limited";
        this.totalErrors += 1;
        return { ok: false, status: 429, data: null, error: "rate_limited", retryAfterMs: retryMs };
      }

      if (!res.ok) {
        this.recordFailure(`http_${res.status}`);
        return { ok: false, status: res.status, data: null, error: `http_${res.status}` };
      }

      const contentType = res.headers.get("content-type") ?? "";
      if (!contentType.includes("json")) {
        this.recordFailure("unexpected_content_type");
        return { ok: false, status: 502, data: null, error: "unexpected_content_type" };
      }

      const data = await res.json();
      this.consecutiveFailures = 0;
      this.backoffUntilMs = 0;
      this.lastError = null;
      this.lastStatus = "connected";
      this.lastSuccessfulFetchIso = new Date().toISOString();
      return { ok: true, status: res.status, data };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "network_error";
      this.recordFailure(msg.slice(0, 80));
      return { ok: false, status: 502, data: null, error: msg.slice(0, 80) };
    } finally {
      clearTimeout(timer);
    }
  }

  private recordFailure(reason: string): void {
    this.consecutiveFailures += 1;
    this.totalErrors += 1;
    this.lastError = reason;
    this.lastStatus = "temporarily_unavailable";
    const delay = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** (this.consecutiveFailures - 1));
    this.backoffUntilMs = Date.now() + delay;
  }

  async getMatches(forceRefresh = false): Promise<{
    available: boolean;
    status: string;
    reason: string | null;
    matches: RealMatchSummary[];
    fetchedAt: string | null;
    stale: boolean;
    pollIntervalSeconds: number;
    nextRefreshAt: string | null;
  }> {
    const now = Date.now();
    const ttlMs = this.getPollIntervalMs();

    if (!forceRefresh && this.listCache && now - this.listCache.fetchedAtMs < ttlMs) {
      return {
        available: true,
        status: this.listCache.matches.some((m) => m.status === "Live")
          ? "connected"
          : this.listCache.matches.length > 0
            ? "connected"
            : "no_live_matches",
        reason: null,
        matches: this.listCache.matches,
        fetchedAt: this.listCache.fetchedAtIso,
        stale: false,
        pollIntervalSeconds: Math.round(ttlMs / 1000),
        nextRefreshAt: new Date(this.listCache.fetchedAtMs + ttlMs).toISOString(),
      };
    }

    if (!this.listInFlight) {
      this.listInFlight = this.refreshMatchList().finally(() => {
        this.listInFlight = null;
      });
    }

    const refreshed = await this.listInFlight;
    if (refreshed.length > 0 || (this.listCache && !this.lastError)) {
      const stale = Boolean(this.lastError);
      const fetchedAt = this.listCache?.fetchedAtIso ?? new Date().toISOString();
      return {
        available: true,
        status: stale
          ? "cached_data"
          : refreshed.some((m) => m.status === "Live")
            ? "connected"
            : refreshed.length > 0
              ? "connected"
              : "no_live_matches",
        reason: this.lastError,
        matches: refreshed,
        fetchedAt,
        stale,
        pollIntervalSeconds: Math.round(ttlMs / 1000),
        nextRefreshAt: new Date(Date.now() + ttlMs).toISOString(),
      };
    }

    return {
      available: false,
      status: this.lastStatus === "rate_limited" ? "rate_limited" : "temporarily_unavailable",
      reason: this.lastError ?? "SportScore live feed is temporarily unavailable.",
      matches: [],
      fetchedAt: this.lastSuccessfulFetchIso,
      stale: false,
      pollIntervalSeconds: Math.round(ttlMs / 1000),
      nextRefreshAt:
        this.backoffUntilMs > Date.now() ? new Date(this.backoffUntilMs).toISOString() : null,
    };
  }

  private async refreshMatchList(): Promise<RealMatchSummary[]> {
    const [liveRes, allRes] = await Promise.all([
      this.fetchJson("/api/v1/cricket/live/", 10_000),
      this.fetchJson("/api/widget/matches/?sport=cricket&limit=100", 10_000),
    ]);

    const fetchedAt = new Date().toISOString();
    const bySlug = new Map<string, RealMatchSummary>();

    const ingest = (payload: unknown) => {
      if (!payload || typeof payload !== "object") return;
      const matches = (payload as { matches?: unknown }).matches;
      if (!Array.isArray(matches)) return;
      for (const item of matches) {
        if (!item || typeof item !== "object") continue;
        const norm = normalizeSportScoreSummary(
          item as SportScoreRawMatch,
          fetchedAt,
          this.knownBallByBall.get(sanitizeSlug(String((item as SportScoreRawMatch).url ?? ""))) ??
            null,
        );
        const existing = bySlug.get(norm.slug);
        if (!existing) {
          bySlug.set(norm.slug, norm);
        } else {
          // Prefer richer record (innings present or live status)
          const merged: RealMatchSummary = {
            ...existing,
            ...norm,
            homeInnings:
              norm.homeInnings.length >= existing.homeInnings.length
                ? norm.homeInnings
                : existing.homeInnings,
            awayInnings:
              norm.awayInnings.length >= existing.awayInnings.length
                ? norm.awayInnings
                : existing.awayInnings,
            hasBallByBall:
              norm.hasBallByBall ??
              existing.hasBallByBall ??
              this.knownBallByBall.get(norm.slug) ??
              deliveryStore.hasVerifiedBallByBall(norm.id) ??
              null,
          };
          bySlug.set(norm.slug, merged);
        }
      }
    };

    if (allRes.ok) ingest(allRes.data);
    if (liveRes.ok) ingest(liveRes.data);

    if (bySlug.size === 0 && !liveRes.ok && !allRes.ok) {
      return this.listCache?.matches ?? [];
    }

    const statusOrder: Record<RealMatchSummary["status"], number> = {
      Live: 0,
      "Innings Break": 1,
      Delayed: 2,
      Upcoming: 3,
      Completed: 4,
      Abandoned: 5,
      Cancelled: 6,
    };

    const sorted = [...bySlug.values()].sort((a, b) => {
      const sa = statusOrder[a.status];
      const sb = statusOrder[b.status];
      if (sa !== sb) return sa - sb;
      if (a.competitionPopular !== b.competitionPopular) {
        return a.competitionPopular ? -1 : 1;
      }
      return (b.scheduledTime ?? "").localeCompare(a.scheduledTime ?? "");
    });

    this.listCache = {
      matches: sorted,
      fetchedAtIso: fetchedAt,
      fetchedAtMs: Date.now(),
    };

    return sorted;
  }

  async getLegacyLivePayload(): Promise<Record<string, unknown>> {
    const res = await this.getMatches();
    const matches = res.matches.map((m) => toLegacyLiveCricketMatch(m));
    const liveCount = res.matches.filter((m) => m.status === "Live").length;
    const upcomingCount = res.matches.filter((m) => m.status === "Upcoming").length;
    const completedCount = res.matches.filter((m) => m.status === "Completed").length;

    const freshnessLabel =
      res.status === "rate_limited"
        ? "Rate limited"
        : !res.available
          ? "Temporarily unavailable"
          : res.stale
            ? "Cached data"
            : res.matches.length === 0
              ? "No ongoing matches"
              : "Fresh live data";

    return {
      available: res.available,
      status: res.status,
      provider: "sportscore",
      attribution: SPORTSCORE_ATTRIBUTION_TEXT,
      attribution_url: SPORTSCORE_ATTRIBUTION_URL,
      freshness_label: freshnessLabel,
      reason: res.reason,
      matches,
      counts: {
        total: matches.length,
        live: liveCount,
        upcoming: upcomingCount,
        completed: completedCount,
      },
      fetched_at: res.fetchedAt,
      poll_interval_seconds: res.pollIntervalSeconds,
      budget_used: this.requestsToday,
      budget_limit: this.getDailyLimit(),
      budget_remaining: Math.max(0, this.getDailyLimit() - this.requestsToday),
      stale: res.stale,
      next_refresh_at: res.nextRefreshAt,
    };
  }

  async getMatchDetail(rawSlugOrId: string, forceRefresh = false): Promise<RealMatchDetail | null> {
    const slug = sanitizeSlug(rawSlugOrId);
    if (!slug) return null;

    const now = Date.now();
    const existing = this.matchCache.get(slug);
    const ttlMs =
      existing && existing.detail.match.status === "Completed"
        ? Math.max(this.getPollIntervalMs(), 180_000) // Completed matches change rarely
        : this.getPollIntervalMs();

    if (!forceRefresh && existing && now - existing.fetchedAtMs < ttlMs) {
      return existing.detail;
    }

    const inFlight = this.matchInFlight.get(slug);
    if (inFlight) return inFlight;

    const promise = this.refreshMatchDetail(slug, existing).finally(() => {
      this.matchInFlight.delete(slug);
    });
    this.matchInFlight.set(slug, promise);
    return promise;
  }

  private async refreshMatchDetail(
    slug: string,
    previous?: MatchCacheEntry,
  ): Promise<RealMatchDetail | null> {
    const res = await this.fetchJson(
      `/api/widget/match/?sport=cricket&slug=${encodeURIComponent(slug)}`,
      12_000,
    );

    if (!res.ok || !res.data || typeof res.data !== "object") {
      return previous?.detail ?? null;
    }

    const payload = res.data as { match?: SportScoreRawMatch; updated?: string };
    if (!payload.match || typeof payload.match !== "object") {
      return previous?.detail ?? null;
    }

    const fetchedAt = new Date().toISOString();
    const prevHash = previous?.lastScoreHash ?? "";
    const newHash = JSON.stringify({
      home: payload.match.home_score,
      away: payload.match.away_score,
      status: payload.match.status,
      status_text: payload.match.status_text,
      innings: payload.match.home_innings,
      awayInnings: payload.match.away_innings,
    });

    const isCorrection =
      Boolean(previous) &&
      prevHash !== newHash &&
      payload.match.home_score === previous?.detail.match.homeScoreText &&
      payload.match.away_score === previous?.detail.match.awayScoreText;

    const correctionCount = (previous?.correctionCount ?? 0) + (isCorrection ? 1 : 0);

    const rawDetail = buildRealMatchDetail(
      payload.match,
      fetchedAt,
      typeof payload.updated === "string" ? payload.updated : null,
      slug,
      correctionCount,
    );

    // Merge & persist verified deliveries across restarts, stumps, breaks, or transient omissions
    const persisted = deliveryStore.mergeAndPersistMatch(
      rawDetail.match.id,
      "sportscore",
      rawDetail.deliveries,
      rawDetail.overSummaries,
      rawDetail.worm,
      rawDetail.manhattan,
    );

    let detail: RealMatchDetail = rawDetail;
    const prevDeliveries = previous?.detail.deliveries ?? [];
    const baseDeliveries =
      persisted.deliveries.length >= prevDeliveries.length ? persisted.deliveries : prevDeliveries;

    if (baseDeliveries.length > rawDetail.deliveries.length) {
      const mergedById = new Map<string, RealDeliveryEvent>();
      for (const d of baseDeliveries) {
        mergedById.set(d.deliveryId, d);
      }
      for (const d of rawDetail.deliveries) {
        mergedById.set(d.deliveryId, d);
      }
      const mergedDeliveries = [...mergedById.values()]
        .sort(
          (a, b) =>
            a.innings - b.innings ||
            a.over - b.over ||
            a.deliveryIndexInOver - b.deliveryIndexInOver ||
            a.ballInOver - b.ballInOver,
        )
        .map((d, idx) => ({ ...d, seq: idx + 1 }));

      const mergedOverMap = new Map<string, RealMatchDetail["overSummaries"][number]>();
      for (const ov of persisted.overSummaries) {
        mergedOverMap.set(`${ov.innings}:${ov.over}`, { ...ov, deliveries: [] });
      }
      for (const ov of previous?.detail.overSummaries ?? []) {
        mergedOverMap.set(`${ov.innings}:${ov.over}`, { ...ov, deliveries: [] });
      }
      for (const ov of rawDetail.overSummaries) {
        mergedOverMap.set(`${ov.innings}:${ov.over}`, { ...ov, deliveries: [] });
      }
      for (const d of mergedDeliveries) {
        const key = `${d.innings}:${d.over}`;
        let ov = mergedOverMap.get(key);
        if (!ov) {
          ov = {
            innings: d.innings,
            teamSide: d.teamSide,
            over: d.over,
            runs: 0,
            legalBalls: 0,
            extrasCount: 0,
            deliveries: [],
          };
          mergedOverMap.set(key, ov);
        }
        ov.deliveries.push(d);
      }
      const mergedOverSummaries = [...mergedOverMap.values()]
        .map((ov) => ({
          ...ov,
          runs:
            ov.deliveries.length > 0 ? ov.deliveries.reduce((sum, d) => sum + d.runs, 0) : ov.runs,
          legalBalls: ov.deliveries.filter((d) => d.isLegal).length,
          extrasCount: ov.deliveries.filter((d) => d.extraType !== "").length,
        }))
        .sort((a, b) => a.innings - b.innings || a.over - b.over);

      const mergedWorm =
        rawDetail.worm.length > 0
          ? rawDetail.worm
          : persisted.worm.length > 0
            ? persisted.worm
            : (previous?.detail.worm ?? []);
      const mergedManhattan =
        rawDetail.manhattan.length > 0
          ? rawDetail.manhattan
          : persisted.manhattan.length > 0
            ? persisted.manhattan
            : (previous?.detail.manhattan ?? []);

      detail = {
        ...rawDetail,
        match: {
          ...rawDetail.match,
          hasBallByBall: mergedDeliveries.length > 0,
        },
        deliveries: mergedDeliveries,
        overSummaries: mergedOverSummaries,
        worm: mergedWorm,
        manhattan: mergedManhattan,
        fieldAvailability: {
          ...rawDetail.fieldAvailability,
          ballByBall: mergedDeliveries.length > 0,
          worm: mergedWorm.length > 0,
          manhattan: mergedManhattan.length > 0,
        },
        lastSeq: mergedDeliveries[mergedDeliveries.length - 1]?.seq ?? rawDetail.lastSeq,
        analytics: {
          ...rawDetail.analytics,
          totalDeliveriesLogged: mergedDeliveries.length,
        },
      };
    }

    this.knownBallByBall.set(slug, detail.fieldAvailability.ballByBall);

    // Detect strictly new deliveries (idempotent dedup via deliveryId set)
    const prevIds = previous?.deliveredIds ?? new Set<string>();
    const newDeliveries: RealDeliveryEvent[] = [];
    const nextIds = new Set<string>();
    for (const d of detail.deliveries) {
      nextIds.add(d.deliveryId);
      if (!prevIds.has(d.deliveryId)) {
        newDeliveries.push(d);
      }
    }

    this.matchCache.set(slug, {
      detail,
      fetchedAtMs: Date.now(),
      lastScoreHash: newHash,
      correctionCount,
      deliveredIds: nextIds,
    });

    // Broadcast incremental updates to connected SSE subscribers (only when changed!)
    if (previous) {
      if (newDeliveries.length > 0) {
        this.broadcast(slug, "deliveries", {
          matchId: detail.match.id,
          matchSource: "REAL_LIVE",
          deliveries: newDeliveries,
          lastSeq: detail.lastSeq,
          updatedAt: fetchedAt,
        });
      }
      if (prevHash !== newHash || newDeliveries.length > 0) {
        this.broadcast(slug, "score_update", {
          matchId: detail.match.id,
          matchSource: "REAL_LIVE",
          match: detail.match,
          analytics: detail.analytics,
          correction: isCorrection,
          updatedAt: fetchedAt,
        });
      }
    }

    return detail;
  }

  async getDeliveriesSince(
    rawSlugOrId: string,
    since = 0,
  ): Promise<{
    matchId: string;
    matchSource: "REAL_LIVE";
    available: boolean;
    lastSeq: number;
    deliveries: RealDeliveryEvent[];
    unavailableReason: string | null;
    attribution: string;
    attributionUrl: string;
  } | null> {
    const detail = await this.getMatchDetail(rawSlugOrId);
    if (!detail) return null;
    const minSeq = Math.max(0, Math.floor(since));
    return {
      matchId: detail.match.id,
      matchSource: "REAL_LIVE",
      available: detail.fieldAvailability.ballByBall,
      lastSeq: detail.lastSeq,
      deliveries: detail.deliveries.filter((d) => d.seq > minSeq),
      unavailableReason: detail.fieldAvailability.ballByBall
        ? null
        : "SportScore has not published ball-by-ball deliveries for this match yet.",
      attribution: SPORTSCORE_ATTRIBUTION_TEXT,
      attributionUrl: SPORTSCORE_ATTRIBUTION_URL,
    };
  }

  subscribe(
    slugOrId: string,
    send: (event: string, data: unknown) => void,
    close: () => void,
  ): () => void {
    const slug = sanitizeSlug(slugOrId);
    const sub: Subscriber = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      send,
      close,
    };
    let set = this.subscribers.get(slug);
    if (!set) {
      set = new Set();
      this.subscribers.set(slug, set);
    }
    set.add(sub);

    return () => {
      const current = this.subscribers.get(slug);
      if (current) {
        current.delete(sub);
        if (current.size === 0) {
          this.subscribers.delete(slug);
        }
      }
    };
  }

  private broadcast(slug: string, event: string, data: unknown): void {
    const set = this.subscribers.get(slug);
    if (!set || set.size === 0) return;
    for (const sub of [...set]) {
      try {
        sub.send(event, data);
      } catch {
        set.delete(sub);
      }
    }
  }

  getHealthSummary(): Record<string, unknown> {
    this.rollDayIfNeeded();
    const ttlSecs = Math.round(this.getPollIntervalMs() / 1000);
    const stale = Boolean(this.lastError && this.listCache);
    return {
      configured: true,
      provider: "sportscore",
      auth_mode: this.getOptionalApiKey() ? "api_key" : "public_free_tier",
      status:
        this.lastStatus === "rate_limited"
          ? "rate_limited"
          : this.lastError && !this.listCache
            ? "temporarily_unavailable"
            : stale
              ? "cached_data"
              : "connected",
      poll_interval_seconds: ttlSecs,
      budget_used: this.requestsToday,
      budget_limit: this.getDailyLimit(),
      budget_remaining: Math.max(0, this.getDailyLimit() - this.requestsToday),
      stale,
      last_fetched_at: this.lastSuccessfulFetchIso,
      next_refresh_at: this.listCache
        ? new Date(this.listCache.fetchedAtMs + ttlSecs * 1000).toISOString()
        : null,
      cached_count: this.listCache?.matches.length ?? 0,
      cached_details_count: this.matchCache.size,
      active_subscribers: [...this.subscribers.values()].reduce((acc, s) => acc + s.size, 0),
      consecutive_failures: this.consecutiveFailures,
      total_errors: this.totalErrors,
      last_error: this.lastError,
      attribution: SPORTSCORE_ATTRIBUTION_TEXT,
      attribution_url: SPORTSCORE_ATTRIBUTION_URL,
    };
  }
}

export const sportScoreService = new SportScoreService();
