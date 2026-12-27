/**
 * Unified server-side cricket data engine.
 *
 * Priority order (configurable via CRICKET_PRIMARY_PROVIDER / CRICKET_FALLBACK_PROVIDERS):
 *   1. Sportmonks Cricket API 2.0 (when SPORTMONKS_API_KEY is set and SPORTMONKS_ENABLED != false)
 *   2. SportScore Cricket API fallback (free tier, zero key required)
 *
 * Features:
 *   - Centralized caching (shared by all connected clients — never 1 upstream request per user)
 *   - Automatic daily fixture discovery (today - 3 days to today + 7 days, UTC dynamic dates)
 *   - Hourly request budget & rate-limit header protection (Sportmonks limit: 180/min default)
 *   - Exponential backoff & graceful fallback when token is absent, expired, or rate-limited
 *   - Strict cross-provider deduplication (normalized teams + format/date) — never merges unrelated matches
 *   - SSE subscriber registry for incremental delivery and score broadcasts
 *   - NEVER exposes or logs API tokens
 */

import {
  SPORTMONKS_ATTRIBUTION_TEXT,
  SPORTMONKS_ATTRIBUTION_URL,
  SPORTMONKS_BASE_URL,
  buildSportmonksMatchDetail,
  normalizeSportmonksSummary,
  parseSportmonksFixtureId,
  type SportmonksRawFixture,
} from "../lib/sportmonks";
import {
  toLegacyLiveCricketMatch,
  type RealDeliveryEvent,
  type RealMatchDetail,
  type RealMatchSummary,
} from "../lib/sportscore";
import { deliveryStore, scoreDeliveryCompleteness } from "./delivery-store";
import { sportScoreService } from "./sportscore-service";

const DEFAULT_POLL_INTERVAL_SECONDS = 15;
const MIN_POLL_INTERVAL_SECONDS = 10;
const DEFAULT_HOURLY_BUDGET = 1000;
const LIST_TTL_MS = 60_000;
const COMPLETED_DETAIL_TTL_MS = 300_000;
const MAX_BACKOFF_MS = 120_000;
const BASE_BACKOFF_MS = 5_000;

interface CachedDetailEntry {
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

function normalizeTeamKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function matchPairKey(a: string, b: string): string {
  const x = normalizeTeamKey(a);
  const y = normalizeTeamKey(b);
  return x < y ? `${x}::${y}` : `${y}::${x}`;
}

class UnifiedCricketDataService {
  private smListCache: {
    matches: RealMatchSummary[];
    fetchedAtIso: string;
    fetchedAtMs: number;
  } | null = null;
  private smListInFlight: Promise<RealMatchSummary[]> | null = null;
  private smDetailCache = new Map<number, CachedDetailEntry>();
  private smDetailInFlight = new Map<number, Promise<RealMatchDetail | null>>();
  private subscribers = new Map<string, Set<Subscriber>>();

  // Budget & health tracking
  private hourBucket = this.currentHourBucket();
  private requestsThisHour = 0;
  private lastRateLimitRemaining: number | null = null;
  private consecutiveFailures = 0;
  private backoffUntilMs = 0;
  private authRejectedUntilMs = 0;
  private lastError: string | null = null;
  private lastStatus: string = "idle";
  private lastSuccessfulFetchIso: string | null = null;
  private totalErrors = 0;

  private currentHourBucket(): string {
    return new Date().toISOString().slice(0, 13);
  }

  private rollHourIfNeeded(): void {
    const bucket = this.currentHourBucket();
    if (bucket !== this.hourBucket) {
      this.hourBucket = bucket;
      this.requestsThisHour = 0;
    }
  }

  private getApiKey(): string {
    const raw = (process.env["SPORTMONKS_API_KEY"] ?? "").trim();
    if (!raw || raw.toLowerCase().includes("placeholder") || raw.toLowerCase().startsWith("your")) {
      return "";
    }
    return raw;
  }

  private getBaseUrl(): string {
    const configured = (process.env["SPORTMONKS_API_URL"] ?? "").trim().replace(/\/+$/, "");
    if (configured && configured.startsWith("https://")) {
      return configured;
    }
    return SPORTMONKS_BASE_URL;
  }

  private isSportmonksEnabled(): boolean {
    const flag = (process.env["SPORTMONKS_ENABLED"] ?? "true").trim().toLowerCase();
    if (flag === "false" || flag === "0" || flag === "no") return false;
    return Boolean(this.getApiKey());
  }

  private getPollIntervalMs(): number {
    const raw = Number(process.env["SPORTMONKS_POLL_INTERVAL_SECONDS"] ?? "");
    const secs =
      Number.isFinite(raw) && raw >= MIN_POLL_INTERVAL_SECONDS
        ? Math.min(3600, raw)
        : DEFAULT_POLL_INTERVAL_SECONDS;
    return secs * 1000;
  }

  private getHourlyBudget(): number {
    const raw = Number(process.env["SPORTMONKS_HOURLY_BUDGET"] ?? "");
    if (Number.isFinite(raw) && raw >= 10) return Math.min(50_000, Math.floor(raw));
    return DEFAULT_HOURLY_BUDGET;
  }

  private getPrimaryProvider(): string {
    return (process.env["CRICKET_PRIMARY_PROVIDER"] ?? "sportmonks").trim().toLowerCase();
  }

  private getSportmonksSkipReason(): string | null {
    const primary = this.getPrimaryProvider();
    if (primary !== "sportmonks") {
      return `CRICKET_PRIMARY_PROVIDER is set to "${primary}"`;
    }
    const flag = (process.env["SPORTMONKS_ENABLED"] ?? "true").trim().toLowerCase();
    if (flag === "false" || flag === "0" || flag === "no") {
      return "SPORTMONKS_ENABLED is set to false";
    }
    if (!this.getApiKey()) {
      return "SPORTMONKS_API_KEY is not configured in the running backend environment";
    }
    return null;
  }

  private async fetchSportmonks(
    pathWithQuery: string,
    timeoutMs = 12_000,
  ): Promise<{ ok: boolean; status: number; data: unknown; error?: string }> {
    this.rollHourIfNeeded();
    const apiKey = this.getApiKey();
    if (!apiKey) {
      return { ok: false, status: 503, data: null, error: "not_configured" };
    }
    const now = Date.now();
    if (now < this.authRejectedUntilMs) {
      return { ok: false, status: 401, data: null, error: "auth_rejected" };
    }
    if (now < this.backoffUntilMs) {
      return { ok: false, status: 503, data: null, error: "backoff_active" };
    }
    if (this.requestsThisHour >= this.getHourlyBudget()) {
      this.lastError = "hourly_budget_exhausted";
      this.lastStatus = "rate_limited";
      return { ok: false, status: 429, data: null, error: "hourly_budget_exhausted" };
    }

    const sep = pathWithQuery.includes("?") ? "&" : "?";
    const url = `${this.getBaseUrl()}${pathWithQuery}${sep}api_token=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    this.requestsThisHour += 1;

    try {
      const res = await fetch(url, {
        method: "GET",
        headers: {
          accept: "application/json",
          "user-agent": "KrikbuzzLive/2.0 (Sportmonks Cricket API)",
        },
        signal: controller.signal,
      });

      const rem = Number(res.headers.get("x-ratelimit-remaining") ?? "");
      if (Number.isFinite(rem)) this.lastRateLimitRemaining = rem;

      if (res.status === 401 || res.status === 403) {
        this.authRejectedUntilMs = Date.now() + 300_000;
        this.lastError = `http_${res.status}`;
        this.lastStatus = "auth_error";
        this.totalErrors += 1;
        return { ok: false, status: res.status, data: null, error: `http_${res.status}` };
      }

      if (res.status === 429) {
        this.recordFailure("rate_limited", 60_000);
        this.lastStatus = "rate_limited";
        return { ok: false, status: 429, data: null, error: "rate_limited" };
      }

      if (!res.ok) {
        this.recordFailure(`http_${res.status}`);
        return { ok: false, status: res.status, data: null, error: `http_${res.status}` };
      }

      const json = await res.json();
      this.consecutiveFailures = 0;
      this.backoffUntilMs = 0;
      this.lastError = null;
      this.lastStatus = "connected";
      this.lastSuccessfulFetchIso = new Date().toISOString();
      return { ok: true, status: res.status, data: json };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "network_error";
      this.recordFailure(msg.slice(0, 80));
      return { ok: false, status: 502, data: null, error: msg.slice(0, 80) };
    } finally {
      clearTimeout(timer);
    }
  }

  private recordFailure(reason: string, minDelayMs = 0): void {
    this.consecutiveFailures += 1;
    this.totalErrors += 1;
    this.lastError = reason;
    this.lastStatus = "temporarily_unavailable";
    const delay = Math.max(
      minDelayMs,
      Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** (this.consecutiveFailures - 1)),
    );
    this.backoffUntilMs = Date.now() + delay;
  }

  private async refreshSportmonksList(): Promise<RealMatchSummary[]> {
    const start = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
    const end = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    const [liveRes, fxRes] = await Promise.all([
      this.fetchSportmonks("/livescores?include=localteam,visitorteam,league,venue,runs,tosswon"),
      this.fetchSportmonks(
        `/fixtures?filter[starts_between]=${start},${end}&include=localteam,visitorteam,league,venue,runs,tosswon,winnerteam,manofmatch`,
      ),
    ]);

    const fetchedAt = new Date().toISOString();
    const byId = new Map<number, RealMatchSummary>();
    const ingest = (payload: unknown) => {
      if (!payload || typeof payload !== "object") return;
      const rows = (payload as { data?: unknown }).data;
      if (!Array.isArray(rows)) return;
      for (const row of rows) {
        if (!row || typeof row !== "object" || !("id" in row)) continue;
        const fx = row as SportmonksRawFixture;
        const norm = normalizeSportmonksSummary(fx, fetchedAt);
        const prev = byId.get(fx.id);
        byId.set(
          fx.id,
          prev
            ? {
                ...prev,
                ...norm,
                homeInnings:
                  norm.homeInnings.length >= prev.homeInnings.length
                    ? norm.homeInnings
                    : prev.homeInnings,
                awayInnings:
                  norm.awayInnings.length >= prev.awayInnings.length
                    ? norm.awayInnings
                    : prev.awayInnings,
                toss: norm.toss ?? prev.toss ?? null,
                playerOfMatch: norm.playerOfMatch ?? prev.playerOfMatch ?? null,
              }
            : norm,
        );
      }
    };

    if (fxRes.ok) ingest(fxRes.data);
    if (liveRes.ok) ingest(liveRes.data);

    if (byId.size === 0 && !liveRes.ok && !fxRes.ok) {
      return this.smListCache?.matches ?? [];
    }

    const list = [...byId.values()];
    this.smListCache = {
      matches: list,
      fetchedAtIso: fetchedAt,
      fetchedAtMs: Date.now(),
    };
    return list;
  }

  async getSportmonksMatches(forceRefresh = false): Promise<RealMatchSummary[]> {
    if (!this.isSportmonksEnabled()) return [];
    const now = Date.now();
    if (!forceRefresh && this.smListCache && now - this.smListCache.fetchedAtMs < LIST_TTL_MS) {
      return this.smListCache.matches;
    }
    if (!this.smListInFlight) {
      this.smListInFlight = this.refreshSportmonksList().finally(() => {
        this.smListInFlight = null;
      });
    }
    return this.smListInFlight;
  }

  async getLegacyLivePayload(): Promise<Record<string, unknown>> {
    const skipReason = this.getSportmonksSkipReason();
    const preferSm = skipReason === null;
    const [smMatches, ssResult] = await Promise.all([
      preferSm ? this.getSportmonksMatches() : Promise.resolve([]),
      sportScoreService.getMatches(),
    ]);

    // Deduplicate SportScore entries against Sportmonks ONLY when normalized team pair AND calendar day match
    const smKeys = new Set<string>();
    for (const m of smMatches) {
      const day = (m.scheduledTime ?? "").slice(0, 10);
      smKeys.add(`${matchPairKey(m.home, m.away)}|${day}`);
      if (m.status === "Live") {
        smKeys.add(`${matchPairKey(m.home, m.away)}|LIVE`);
      }
    }

    const fallbackMatches = ssResult.matches.filter((m) => {
      const day = (m.scheduledTime ?? "").slice(0, 10);
      const pair = matchPairKey(m.home, m.away);
      if (smKeys.has(`${pair}|${day}`)) return false;
      if (m.status === "Live" && smKeys.has(`${pair}|LIVE`)) return false;
      return true;
    });

    const combined = [...smMatches, ...fallbackMatches].map((m) => {
      if (m.hasBallByBall !== null) return m;
      const persistedFlag = deliveryStore.hasVerifiedBallByBall(m.id);
      return persistedFlag !== null ? { ...m, hasBallByBall: persistedFlag } : m;
    });
    const statusOrder: Record<RealMatchSummary["status"], number> = {
      Live: 0,
      "Innings Break": 1,
      Delayed: 2,
      Upcoming: 3,
      Completed: 4,
      Abandoned: 5,
      Cancelled: 6,
    };
    combined.sort((a, b) => {
      const sa = statusOrder[a.status];
      const sb = statusOrder[b.status];
      if (sa !== sb) return sa - sb;
      if (a.source !== b.source) return a.source === "sportmonks" ? -1 : 1;
      return (b.scheduledTime ?? "").localeCompare(a.scheduledTime ?? "");
    });

    const matches = combined.map((m) => toLegacyLiveCricketMatch(m));
    const liveCount = combined.filter((m) => m.status === "Live").length;
    const upcomingCount = combined.filter((m) => m.status === "Upcoming").length;
    const completedCount = combined.filter((m) => m.status === "Completed").length;

    const usingSm = smMatches.length > 0;
    const available = combined.length > 0 || ssResult.available || usingSm;
    const primaryProvider = usingSm ? "sportmonks" : "sportscore";
    const attribution = usingSm ? SPORTMONKS_ATTRIBUTION_TEXT : "Powered by SportScore";
    const attributionUrl = usingSm ? SPORTMONKS_ATTRIBUTION_URL : "https://sportscore.com";

    return {
      available,
      status: usingSm ? "connected" : ssResult.status,
      provider: primaryProvider,
      providers_active: [
        ...(usingSm ? ["sportmonks"] : []),
        ...(fallbackMatches.length > 0 || !usingSm ? ["sportscore"] : []),
      ],
      attribution,
      attribution_url: attributionUrl,
      freshness_label: usingSm
        ? "Live Sportmonks + SportScore fallback"
        : ssResult.stale
          ? "Cached data"
          : ssResult.available
            ? "Fresh live data"
            : "Temporarily unavailable",
      reason: usingSm ? null : (skipReason ?? this.lastError ?? ssResult.reason),
      fallback_reason: usingSm
        ? fallbackMatches.length > 0
          ? "SportScore supplies competitions outside the subscribed Sportmonks leagues (e.g. Test Series)"
          : null
        : (skipReason ??
          this.lastError ??
          "Sportmonks returned 0 fixtures in the current date window"),
      matches,
      counts: {
        total: matches.length,
        live: liveCount,
        upcoming: upcomingCount,
        completed: completedCount,
        sportmonks: smMatches.length,
        sportscore: fallbackMatches.length,
      },
      fetched_at:
        (usingSm ? this.smListCache?.fetchedAtIso : null) ??
        ssResult.fetchedAt ??
        new Date().toISOString(),
      poll_interval_seconds: usingSm
        ? Math.round(this.getPollIntervalMs() / 1000)
        : ssResult.pollIntervalSeconds,
      budget_used: usingSm
        ? this.requestsThisHour
        : sportScoreService.getHealthSummary()["budget_used"],
      budget_limit: usingSm
        ? this.getHourlyBudget()
        : sportScoreService.getHealthSummary()["budget_limit"],
      budget_remaining: usingSm
        ? Math.max(0, this.getHourlyBudget() - this.requestsThisHour)
        : sportScoreService.getHealthSummary()["budget_remaining"],
      stale: !usingSm && ssResult.stale,
      next_refresh_at: new Date(Date.now() + this.getPollIntervalMs()).toISOString(),
    };
  }

  private async refreshSportmonksDetail(
    fixtureId: number,
    previous?: CachedDetailEntry,
  ): Promise<RealMatchDetail | null> {
    const include =
      "localteam,visitorteam,league,venue,runs,batting.batsman,batting.wicket,bowling.bowler,lineup,balls.batsman,balls.bowler,balls.score,tosswon,winnerteam,manofmatch";
    const res = await this.fetchSportmonks(`/fixtures/${fixtureId}?include=${include}`, 15_000);
    if (!res.ok || !res.data || typeof res.data !== "object") {
      return previous?.detail ?? null;
    }
    const raw = (res.data as { data?: SportmonksRawFixture }).data;
    if (!raw || typeof raw !== "object" || !raw.id) {
      return previous?.detail ?? null;
    }

    const fetchedAt = new Date().toISOString();
    const newHash = JSON.stringify({
      status: raw.status,
      note: raw.note,
      runs: raw.runs?.map((r) => `${r.inning}:${r.score}/${r.wickets}/${r.overs}`),
      balls: raw.balls?.length ?? 0,
    });
    const prevHash = previous?.lastScoreHash ?? "";
    const isCorrection =
      Boolean(previous) &&
      prevHash !== newHash &&
      (raw.balls?.length ?? 0) === (previous?.detail.deliveries.length ?? 0);
    const correctionCount = (previous?.correctionCount ?? 0) + (isCorrection ? 1 : 0);

    const rawDetail = buildSportmonksMatchDetail(raw, fetchedAt, correctionCount);
    let detail: RealMatchDetail = rawDetail;

    // 1. Merge & persist previously verified deliveries across restarts, stumps, breaks, or omissions
    const persisted = deliveryStore.mergeAndPersistMatch(
      rawDetail.match.id,
      "sportmonks",
      rawDetail.deliveries,
      rawDetail.overSummaries,
      rawDetail.worm,
      rawDetail.manhattan,
    );
    const prevDeliveries = previous?.detail.deliveries ?? [];
    const baseDeliveries =
      persisted.deliveries.length >= prevDeliveries.length ? persisted.deliveries : prevDeliveries;

    if (baseDeliveries.length > rawDetail.deliveries.length) {
      const mergedById = new Map<string, RealDeliveryEvent>();
      for (const d of baseDeliveries) mergedById.set(d.deliveryId, d);
      for (const d of rawDetail.deliveries) mergedById.set(d.deliveryId, d);
      const mergedDeliveries = [...mergedById.values()]
        .sort(
          (a, b) =>
            a.innings - b.innings ||
            a.over - b.over ||
            a.deliveryIndexInOver - b.deliveryIndexInOver ||
            a.ballInOver - b.ballInOver,
        )
        .map((d, idx) => ({ ...d, seq: idx + 1 }));
      detail = {
        ...rawDetail,
        match: { ...rawDetail.match, hasBallByBall: mergedDeliveries.length > 0 },
        deliveries: mergedDeliveries,
        overSummaries:
          rawDetail.overSummaries.length >= persisted.overSummaries.length
            ? rawDetail.overSummaries
            : persisted.overSummaries,
        worm: rawDetail.worm.length > 0 ? rawDetail.worm : persisted.worm,
        manhattan: rawDetail.manhattan.length > 0 ? rawDetail.manhattan : persisted.manhattan,
        fieldAvailability: {
          ...rawDetail.fieldAvailability,
          ballByBall: mergedDeliveries.length > 0,
        },
        lastSeq: mergedDeliveries[mergedDeliveries.length - 1]?.seq ?? rawDetail.lastSeq,
      };
    }

    // 2. Automatic cross-provider best-source selection:
    // Match exact same fixture (normalized team pair + calendar day or active live/break status)
    // across configured free providers and select the source with the highest verified delivery
    // completeness score (delivery count, player names, wickets, commentary text, timestamps).
    try {
      const ssList = await sportScoreService.getMatches();
      const smPair = matchPairKey(detail.match.home, detail.match.away);
      const smDay = (detail.match.scheduledTime ?? "").slice(0, 10);
      const matched = ssList.matches.find((cand) => {
        if (matchPairKey(cand.home, cand.away) !== smPair) return false;
        const candDay = (cand.scheduledTime ?? "").slice(0, 10);
        if (smDay && candDay && smDay === candDay) return true;
        return (
          (detail.match.status === "Live" || detail.match.status === "Innings Break") &&
          (cand.status === "Live" || cand.status === "Innings Break")
        );
      });
      if (matched) {
        const ssDetail = await sportScoreService.getMatchDetail(matched.slug);
        if (
          ssDetail &&
          ssDetail.deliveries.length > 0 &&
          scoreDeliveryCompleteness(ssDetail) > scoreDeliveryCompleteness(detail)
        ) {
          const adoptedDeliveries = ssDetail.deliveries.map((d, idx) => ({
            ...d,
            matchId: detail.match.id,
            seq: idx + 1,
          }));
          deliveryStore.mergeAndPersistMatch(
            detail.match.id,
            "sportscore",
            adoptedDeliveries,
            ssDetail.overSummaries,
            detail.worm.length > 0 ? detail.worm : ssDetail.worm,
            detail.manhattan.length > 0 ? detail.manhattan : ssDetail.manhattan,
          );
          detail = {
            ...detail,
            match: { ...detail.match, hasBallByBall: true },
            deliveries: adoptedDeliveries,
            overSummaries: ssDetail.overSummaries,
            worm: detail.worm.length > 0 ? detail.worm : ssDetail.worm,
            manhattan: detail.manhattan.length > 0 ? detail.manhattan : ssDetail.manhattan,
            fieldAvailability: {
              ...detail.fieldAvailability,
              ballByBall: true,
              worm: detail.worm.length > 0 || ssDetail.worm.length > 0,
              manhattan: detail.manhattan.length > 0 || ssDetail.manhattan.length > 0,
            },
            lastSeq: adoptedDeliveries.length,
            analytics: {
              ...detail.analytics,
              totalDeliveriesLogged: adoptedDeliveries.length,
              boundariesFour: ssDetail.analytics.boundariesFour,
              boundariesSix: ssDetail.analytics.boundariesSix,
              dotBalls: ssDetail.analytics.dotBalls,
              wides: ssDetail.analytics.wides,
              noBalls: ssDetail.analytics.noBalls,
              byes: ssDetail.analytics.byes,
              legByes: ssDetail.analytics.legByes,
              totalExtrasCount: ssDetail.analytics.totalExtrasCount,
              keyOverHighlights:
                detail.analytics.keyOverHighlights.length > 0
                  ? detail.analytics.keyOverHighlights
                  : ssDetail.analytics.keyOverHighlights,
            },
            unavailableNotes: [
              ...detail.unavailableNotes.filter((n) => !n.toLowerCase().includes("ball-by-ball")),
              "Ball-by-ball deliveries automatically selected from SportScore (most complete verified source for this fixture).",
            ],
          };
        }
      }
    } catch {
      // Non-fatal: keep primary Sportmonks detail without fabricating deliveries
    }

    const prevIds = previous?.deliveredIds ?? new Set<string>();
    const newDeliveries: RealDeliveryEvent[] = [];
    const nextIds = new Set<string>();
    for (const d of detail.deliveries) {
      nextIds.add(d.deliveryId);
      if (!prevIds.has(d.deliveryId)) newDeliveries.push(d);
    }

    this.smDetailCache.set(fixtureId, {
      detail,
      fetchedAtMs: Date.now(),
      lastScoreHash: newHash,
      correctionCount,
      deliveredIds: nextIds,
    });

    const key = detail.match.id;
    if (previous) {
      if (newDeliveries.length > 0) {
        this.broadcast(key, "deliveries", {
          matchId: key,
          matchSource: "REAL_LIVE",
          deliveries: newDeliveries,
          lastSeq: detail.lastSeq,
          updatedAt: fetchedAt,
        });
      }
      if (prevHash !== newHash || newDeliveries.length > 0) {
        this.broadcast(key, "score_update", {
          matchId: key,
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

  async getMatchDetail(rawId: string, forceRefresh = false): Promise<RealMatchDetail | null> {
    const smId = parseSportmonksFixtureId(rawId);
    if (smId !== null) {
      if (!this.isSportmonksEnabled()) return null;
      const now = Date.now();
      const existing = this.smDetailCache.get(smId);
      const ttlMs =
        existing && existing.detail.match.status === "Completed"
          ? COMPLETED_DETAIL_TTL_MS
          : this.getPollIntervalMs();

      if (!forceRefresh && existing && now - existing.fetchedAtMs < ttlMs) {
        return existing.detail;
      }
      const inFlight = this.smDetailInFlight.get(smId);
      if (inFlight) return inFlight;

      const promise = this.refreshSportmonksDetail(smId, existing).finally(() => {
        this.smDetailInFlight.delete(smId);
      });
      this.smDetailInFlight.set(smId, promise);
      return promise;
    }

    return sportScoreService.getMatchDetail(rawId, forceRefresh);
  }

  async getDeliveriesSince(rawId: string, since = 0) {
    const smId = parseSportmonksFixtureId(rawId);
    if (smId !== null) {
      const detail = await this.getMatchDetail(rawId);
      if (!detail) return null;
      const minSeq = Math.max(0, Math.floor(since));
      return {
        matchId: detail.match.id,
        matchSource: "REAL_LIVE" as const,
        available: detail.fieldAvailability.ballByBall,
        lastSeq: detail.lastSeq,
        deliveries: detail.deliveries.filter((d) => d.seq > minSeq),
        unavailableReason: detail.fieldAvailability.ballByBall
          ? null
          : "Sportmonks has not published ball-by-ball deliveries for this fixture yet.",
        attribution: SPORTMONKS_ATTRIBUTION_TEXT,
        attributionUrl: SPORTMONKS_ATTRIBUTION_URL,
      };
    }

    return sportScoreService.getDeliveriesSince(rawId, since);
  }

  subscribe(
    rawId: string,
    send: (event: string, data: unknown) => void,
    close: () => void,
  ): () => void {
    const smId = parseSportmonksFixtureId(rawId);
    if (smId === null) {
      return sportScoreService.subscribe(rawId, send, close);
    }
    const key = `real:sm-${smId}`;
    const sub: Subscriber = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      send,
      close,
    };
    let set = this.subscribers.get(key);
    if (!set) {
      set = new Set();
      this.subscribers.set(key, set);
    }
    set.add(sub);
    return () => {
      const cur = this.subscribers.get(key);
      if (cur) {
        cur.delete(sub);
        if (cur.size === 0) this.subscribers.delete(key);
      }
    };
  }

  private broadcast(key: string, event: string, data: unknown): void {
    const set = this.subscribers.get(key);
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
    this.rollHourIfNeeded();
    const smEnabled = this.isSportmonksEnabled();
    return {
      primary_provider: smEnabled ? "sportmonks" : "sportscore",
      fallback_providers: ["sportscore", "cricapi"],
      sportmonks: {
        configured: Boolean(this.getApiKey()),
        enabled: smEnabled,
        status: !smEnabled
          ? "not_configured"
          : this.lastStatus === "idle"
            ? "ready"
            : this.lastStatus,
        fallback_reason: this.getSportmonksSkipReason() ?? this.lastError,
        poll_interval_seconds: Math.round(this.getPollIntervalMs() / 1000),
        hourly_budget_used: this.requestsThisHour,
        hourly_budget_limit: this.getHourlyBudget(),
        hourly_budget_remaining: Math.max(0, this.getHourlyBudget() - this.requestsThisHour),
        provider_rate_remaining: this.lastRateLimitRemaining,
        cached_matches: this.smListCache?.matches.length ?? 0,
        cached_details: this.smDetailCache.size,
        active_subscribers: [...this.subscribers.values()].reduce((acc, s) => acc + s.size, 0),
        last_fetched_at: this.lastSuccessfulFetchIso,
        consecutive_failures: this.consecutiveFailures,
        total_errors: this.totalErrors,
        last_error: this.lastError,
      },
      sportscore: sportScoreService.getHealthSummary(),
    };
  }
}

export const cricketDataService = new UnifiedCricketDataService();
