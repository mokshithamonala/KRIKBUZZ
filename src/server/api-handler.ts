import { GoogleGenAI } from "@google/genai";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  getFreshnessLabel,
  normalizeCricketMatch,
  type RawCricketMatch,
} from "../lib/cricket-feed";
import { normalizeRealMatchDetail } from "../lib/real-match-adapter";
import {
  SPORTSCORE_ATTRIBUTION_TEXT,
  SPORTSCORE_ATTRIBUTION_URL,
  type RealMatchDetail,
} from "../lib/sportscore";
import { cricketDataService } from "./cricket-data-service";
import { deliveryStore, type PersistedCommentaryEntry } from "./delivery-store";

export interface DemoActivityEntry {
  id: string;
  type: "prediction" | "quiz" | "reward" | "voice" | "navigation" | "session";
  title: string;
  detail: string;
  timestamp: string;
}

export interface ServerDemoSession {
  sessionId: string;
  createdAt: string;
  lastActiveAt: string;
  name: string;
  username: string;
  badge: string;
  xpPoints: number;
  leaderboardPosition: number;
  predictions: unknown[];
  quizScores: Record<string, number>;
  rewards: unknown[];
  recentActivity: DemoActivityEntry[];
}

interface VoiceCacheEntry {
  answer: string;
  verifiedFacts: string[];
  tacticalInterpretation: string;
  followUps: string[];
  provider: string;
  model: string;
  expiresAt: number;
}

const demoSessions = new Map<string, ServerDemoSession>();
const voiceCache = new Map<string, VoiceCacheEntry>();
const MAX_DEMO_SESSIONS = 500;
const MAX_VOICE_CACHE = 300;
const VOICE_CACHE_TTL_MS = 15_000;
const SESSION_COOKIE_NAME = "krikbuzz_sb_session";
const REFRESH_COOKIE_NAME = "krikbuzz_sb_refresh";

function json(data: unknown, status = 200, extraHeaders?: HeadersInit): Response {
  const headers = new Headers(extraHeaders);
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "no-store");
  return new Response(JSON.stringify(data), { status, headers });
}

async function readJsonBody<T extends Record<string, unknown>>(request: Request): Promise<T> {
  try {
    const text = await request.text();
    if (!text) return {} as T;
    const parsed = JSON.parse(text) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as T) : ({} as T);
  } catch {
    return {} as T;
  }
}

function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get("cookie") ?? "";
  const out: Record<string, string> = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function isHttpsRequest(request: Request): boolean {
  const proto = (request.headers.get("x-forwarded-proto") ?? "")
    .split(",")[0]
    ?.trim()
    .toLowerCase();
  if (proto) return proto === "https";
  return request.url.startsWith("https://");
}

function cookieAttrs(request: Request, maxAgeSec: number): string {
  if (isHttpsRequest(request)) {
    return `Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`;
  }
  return `Path=/; Max-Age=${maxAgeSec}; HttpOnly; SameSite=Lax`;
}

function buildAuthCookieHeaders(
  request: Request,
  accessToken: string,
  refreshToken?: string | null,
  maxAgeSec = 3600,
): Headers {
  const headers = new Headers();
  headers.append(
    "set-cookie",
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(accessToken)}; ${cookieAttrs(request, maxAgeSec)}`,
  );
  if (refreshToken) {
    headers.append(
      "set-cookie",
      `${REFRESH_COOKIE_NAME}=${encodeURIComponent(refreshToken)}; ${cookieAttrs(request, 60 * 60 * 24 * 30)}`,
    );
  }
  return headers;
}

function clearAuthCookieHeaders(request: Request): Headers {
  const headers = new Headers();
  headers.append("set-cookie", `${SESSION_COOKIE_NAME}=; ${cookieAttrs(request, 0)}`);
  headers.append("set-cookie", `${REFRESH_COOKIE_NAME}=; ${cookieAttrs(request, 0)}`);
  return headers;
}

function hasValidCsrfForCookieMutation(request: Request): boolean {
  const auth = request.headers.get("authorization") ?? "";
  if (auth.toLowerCase().startsWith("bearer ") && auth.slice(7).trim()) return true;
  if (request.headers.get("x-requested-with")) return true;
  const origin = (request.headers.get("origin") ?? "").replace(/\/+$/, "");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  if (origin && host && origin.endsWith(`://${host}`)) return true;
  return false;
}

function getBearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization") ?? "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    const tok = auth.slice(7).trim();
    if (tok) return tok;
  }
  const cookies = parseCookies(request);
  return cookies[SESSION_COOKIE_NAME] ?? null;
}

function getRefreshCookie(request: Request): string | null {
  const cookies = parseCookies(request);
  return cookies[REFRESH_COOKIE_NAME] ?? null;
}

function resolveRequestOrigin(request: Request): string {
  const origin = (request.headers.get("origin") ?? "").trim().replace(/\/+$/, "");
  if (origin && /^https?:\/\//i.test(origin)) return origin;
  const proto =
    (request.headers.get("x-forwarded-proto") ?? "").split(",")[0]?.trim() ||
    (request.url.startsWith("https://") ? "https" : "http");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (host) return `${proto}://${host}`;
  return "";
}

function pruneMapIfNeeded<K, V>(map: Map<K, V>, max: number): void {
  if (map.size < max) return;
  const firstKey = map.keys().next().value;
  if (firstKey !== undefined) {
    map.delete(firstKey);
  }
}

function createServerDemoSession(requestedId?: string): ServerDemoSession {
  const now = new Date().toISOString();
  const cleanRequested =
    requestedId && /^demo-[a-zA-Z0-9-]{8,64}$/.test(requestedId) ? requestedId : null;
  const sessionId = cleanRequested ?? `demo-${randomUUID()}`;
  const existing = demoSessions.get(sessionId);
  if (existing) {
    existing.lastActiveAt = now;
    return existing;
  }
  pruneMapIfNeeded(demoSessions, MAX_DEMO_SESSIONS);
  const created: ServerDemoSession = {
    sessionId,
    createdAt: now,
    lastActiveAt: now,
    name: "Demo Fan",
    username: "demo_fan",
    badge: "Demo Account",
    xpPoints: 1875,
    leaderboardPosition: 4,
    predictions: [],
    quizScores: {},
    rewards: [],
    recentActivity: [
      {
        id: `act-${Date.now()}`,
        type: "session",
        title: "Isolated Demo Session Initialized",
        detail: "Explore live scoring, predictions, quizzes, rewards, and voice assistant.",
        timestamp: now,
      },
    ],
  };
  demoSessions.set(sessionId, created);
  return created;
}

function isConfiguredValue(raw: string): boolean {
  const val = raw.trim();
  if (!val) return false;
  const lower = val.toLowerCase();
  return !(
    lower.startsWith("your-") ||
    lower.startsWith("your_") ||
    lower.includes("placeholder") ||
    lower.includes("changeme") ||
    lower.includes("example.com") ||
    lower.includes("your-project")
  );
}

function isValidHttpUrl(raw: string): boolean {
  if (!isConfiguredValue(raw)) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

let cachedDotEnv: Record<string, string> | null = null;

function readDotEnv(): Record<string, string> {
  if (cachedDotEnv) return cachedDotEnv;
  const out: Record<string, string> = {};
  try {
    for (const candidate of [
      resolve(process.cwd(), ".env"),
      resolve(process.cwd(), ".env.local"),
    ]) {
      if (!existsSync(candidate)) continue;
      const content = readFileSync(candidate, "utf8");
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eq = trimmed.indexOf("=");
        if (eq <= 0) continue;
        const key = trimmed.slice(0, eq).trim();
        let val = trimmed.slice(eq + 1).trim();
        if (
          (val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))
        ) {
          val = val.slice(1, -1);
        }
        if (key && val) out[key] = val;
      }
    }
  } catch {
    // ignore filesystem read errors in constrained runtimes
  }
  cachedDotEnv = out;
  return out;
}

function firstValidUrl(candidates: Array<string | undefined>): string {
  for (const c of candidates) {
    const cleaned = (c || "").trim().replace(/\/+$/, "");
    if (isValidHttpUrl(cleaned)) return cleaned;
  }
  return "";
}

function firstValidKey(candidates: Array<string | undefined>, disallowPrefix?: string): string {
  for (const c of candidates) {
    const cleaned = (c || "").trim();
    if (!isConfiguredValue(cleaned)) continue;
    if (disallowPrefix && cleaned.startsWith(disallowPrefix)) continue;
    return cleaned;
  }
  return "";
}

const rejectedGeminiKeyCache = new Map<string, number>();
const REJECTED_KEY_TTL_MS = 5 * 60_000;

function extractGeminiKeys(): string[] {
  const dot = readDotEnv();
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [
    process.env.GEMINI_API_KEY,
    process.env.LLM_API_KEY,
    dot.GEMINI_API_KEY,
    dot.LLM_API_KEY,
  ]) {
    const cleaned = (raw || "").trim();
    if (!isConfiguredValue(cleaned) || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
  }
  return out;
}

function isInvalidGeminiKeyError(err: unknown): boolean {
  const sdkErr = err as { body?: string; message?: string; statusCode?: number; status?: number };
  const status = sdkErr?.statusCode ?? sdkErr?.status;
  if (status === 401 || status === 403) return true;
  const text = `${sdkErr?.body ?? ""} ${sdkErr?.message ?? ""}`;
  return /API_KEY_INVALID|API key not valid|invalid api key|PERMISSION_DENIED/i.test(text);
}

function fingerprintKey(key: string): string {
  // Fast non-reversible prefix+length fingerprint for short-lived in-memory cooldown cache
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${key.length}:${(hash >>> 0).toString(16)}`;
}

function getSupabaseEnv(): { url: string; anonKey: string; jwtSecret: string } {
  const dot = readDotEnv();
  const viteEnv = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
  return {
    url: firstValidUrl([
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.VITE_SUPABASE_URL,
      process.env.SUPABASE_URL,
      dot.NEXT_PUBLIC_SUPABASE_URL,
      dot.VITE_SUPABASE_URL,
      dot.SUPABASE_URL,
      viteEnv.VITE_SUPABASE_URL,
    ]),
    anonKey: firstValidKey(
      [
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
        process.env.SUPABASE_PUBLISHABLE_KEY,
        process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        process.env.SUPABASE_ANON_KEY,
        dot.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
        dot.SUPABASE_PUBLISHABLE_KEY,
        dot.VITE_SUPABASE_PUBLISHABLE_KEY,
        dot.SUPABASE_ANON_KEY,
        viteEnv.VITE_SUPABASE_PUBLISHABLE_KEY,
      ],
      "sb_secret_",
    ),
    jwtSecret: firstValidKey([process.env.SUPABASE_JWT_SECRET, dot.SUPABASE_JWT_SECRET]),
  };
}

function extractJwtRoles(token: string): string[] {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return [];
    const payload = JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8")) as {
      role?: string;
      app_metadata?: { roles?: string[]; role?: string };
      user_metadata?: { roles?: string[] };
    };
    const roles: string[] = [];
    if (Array.isArray(payload.app_metadata?.roles)) {
      roles.push(...payload.app_metadata.roles.map((r) => String(r).toUpperCase()));
    }
    if (typeof payload.app_metadata?.role === "string") {
      roles.push(payload.app_metadata.role.toUpperCase());
    }
    if (typeof payload.role === "string" && payload.role !== "authenticated") {
      roles.push(payload.role.toUpperCase());
    }
    return [...new Set(roles)];
  } catch {
    return [];
  }
}

const DEFAULT_UPSTREAM_BACKEND = "https://krikbuzz-d8nc.onrender.com";

function getUpstreamBackendBase(): string {
  const raw = (process.env.KRIKBUZZ_UPSTREAM_BACKEND_URL || "").trim().replace(/\/+$/, "");
  if (raw && isValidHttpUrl(raw)) return raw;
  return DEFAULT_UPSTREAM_BACKEND;
}

function getCricketConfig(): { baseUrl: string; apiKey: string; provider: string } | null {
  const rawKey = (process.env.CRICKET_API_KEY || "").trim();
  if (!isConfiguredValue(rawKey)) return null;
  const rawBase = (process.env.CRICKET_API_BASE_URL || process.env.CRICKET_API_URL || "")
    .trim()
    .replace(/\/+$/, "");
  const normalizedBase =
    rawBase && isValidHttpUrl(rawBase) ? rawBase : "https://api.cricapi.com/v1";
  const provider = (process.env.CRICKET_DATA_PROVIDER || "cricapi").trim().toLowerCase();
  return { baseUrl: normalizedBase, apiKey: rawKey, provider };
}

interface CachedEntry<T> {
  value: T;
  fetchedAtMs: number;
}

let cachedLiveCricket: CachedEntry<Record<string, unknown>> | null = null;
let inFlightLiveCricket: Promise<Record<string, unknown>> | null = null;
let cachedUpstreamHealth: CachedEntry<Record<string, unknown>> | null = null;
const LIVE_CRICKET_TTL_MS = 10 * 60 * 1000;
const UPSTREAM_HEALTH_TTL_MS = 30 * 1000;

async function fetchUpstreamJson(
  path: string,
  options: { method?: string; body?: unknown; authHeader?: string | null; timeoutMs?: number } = {},
): Promise<{ ok: boolean; status: number; data: unknown; error?: string }> {
  const base = getUpstreamBackendBase();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 10_000);
  const headers: Record<string, string> = { accept: "application/json" };
  if (options.body !== undefined) headers["content-type"] = "application/json";
  if (options.authHeader) headers.authorization = options.authHeader;
  try {
    const res = await fetch(`${base}${path}`, {
      method: options.method ?? "GET",
      headers,
      signal: controller.signal,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
    const text = await res.text();
    let parsed: unknown = {};
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { message: text };
    }
    return { ok: res.ok, status: res.status, data: parsed };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      data: null,
      error: err instanceof Error ? err.message : "Upstream unreachable",
    };
  } finally {
    clearTimeout(timer);
  }
}

async function getLiveCricketPayload(): Promise<Record<string, unknown>> {
  const providerPref = (process.env["CRICKET_DATA_PROVIDER"] || "sportscore").trim().toLowerCase();
  const explicitCricApi =
    (providerPref === "cricapi" || providerPref === "cricketdata") && Boolean(getCricketConfig());

  if (!explicitCricApi) {
    return cricketDataService.getLegacyLivePayload();
  }

  const now = Date.now();
  if (cachedLiveCricket && now - cachedLiveCricket.fetchedAtMs < LIVE_CRICKET_TTL_MS) {
    return cachedLiveCricket.value;
  }
  if (inFlightLiveCricket) return inFlightLiveCricket;

  inFlightLiveCricket = (async () => {
    // 1. Direct CricAPI request only when explicitly configured via CRICKET_DATA_PROVIDER=cricapi + CRICKET_API_KEY
    const cfg = getCricketConfig();
    if (cfg) {
      const endpoint = `${cfg.baseUrl}/currentMatches?apikey=${encodeURIComponent(cfg.apiKey)}&offset=0`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      try {
        const res = await fetch(endpoint, { signal: controller.signal });
        const payload = (await res.json()) as {
          status?: string;
          reason?: string;
          data?: Array<Record<string, unknown>>;
        };
        if (res.ok && payload.status === "success" && Array.isArray(payload.data)) {
          const fetchedAt = new Date().toISOString();
          const matches = payload.data.map((m) => {
            const norm = normalizeCricketMatch({
              ...(m as RawCricketMatch),
              source: cfg.provider,
              fetched_at: fetchedAt,
            });
            return {
              id: norm.id,
              external_id: norm.id,
              name: norm.name,
              short_title: norm.shortTitle,
              series: norm.series,
              match_type: String(m.matchType ?? "cricket").toUpperCase(),
              format_label: norm.formatLabel,
              is_international: norm.isInternational,
              status: norm.statusText,
              normalized_status: norm.status,
              winner: norm.winner,
              margin: norm.margin,
              venue: norm.venue,
              date: norm.date,
              teams: norm.teams,
              score: Array.isArray(m.score) ? m.score : [],
              scores: norm.scores,
              match_started:
                norm.status === "Live" ||
                norm.status === "Innings Break" ||
                norm.status === "Completed",
              match_ended:
                norm.status === "Completed" ||
                norm.status === "Abandoned" ||
                norm.status === "Cancelled",
              has_ball_by_ball: false,
              source: cfg.provider,
              fetched_at: fetchedAt,
            };
          });
          const value: Record<string, unknown> = {
            available: true,
            status: matches.length > 0 ? "connected" : "no_live_matches",
            freshness_label: matches.length > 0 ? "Fresh live data" : "No ongoing matches",
            reason: null,
            matches,
            fetched_at: fetchedAt,
            poll_interval_seconds: Math.round(LIVE_CRICKET_TTL_MS / 1000),
            stale: false,
            next_refresh_at: new Date(Date.now() + LIVE_CRICKET_TTL_MS).toISOString(),
          };
          cachedLiveCricket = { value, fetchedAtMs: Date.now() };
          return value;
        }
        const reasonText = String(payload.reason ?? "").toLowerCase();
        const statusLabel =
          res.status === 429 || reasonText.includes("limit") || reasonText.includes("hit")
            ? "rate_limited"
            : res.status === 401 || reasonText.includes("invalid") || reasonText.includes("key")
              ? "invalid_credentials"
              : "temporarily_unavailable";
        if (cachedLiveCricket) {
          return { ...cachedLiveCricket.value, stale: true, status: "cached_data" };
        }
        return {
          available: false,
          status: statusLabel,
          reason:
            statusLabel === "rate_limited"
              ? "Live cricket data quota temporarily reached."
              : statusLabel === "invalid_credentials"
                ? "Live cricket provider credentials were rejected."
                : "Live cricket provider is temporarily unavailable.",
          matches: [],
          fetched_at: null,
          stale: false,
        };
      } catch {
        if (cachedLiveCricket) {
          return { ...cachedLiveCricket.value, stale: true, status: "cached_data" };
        }
      } finally {
        clearTimeout(timer);
      }
    }

    // 2. Proxy server-side to KRIKBUZZ 2.0 FastAPI backend (eliminates browser CORS & exposes zero secrets)
    const upstream = await fetchUpstreamJson("/api/live/cricket", { timeoutMs: 12_000 });
    if (upstream.ok && upstream.data && typeof upstream.data === "object") {
      const dataObj = upstream.data as Record<string, unknown>;
      const rawMatches = Array.isArray(dataObj.matches)
        ? (dataObj.matches as RawCricketMatch[])
        : [];
      const normalizedMatches = rawMatches.map((m) => {
        const norm = normalizeCricketMatch(m);
        return {
          ...m,
          id: norm.id,
          external_id: String(m.external_id ?? norm.id),
          name: norm.name,
          short_title: norm.shortTitle,
          series: norm.series,
          format_label: norm.formatLabel,
          is_international: norm.isInternational,
          status: norm.statusText,
          normalized_status: norm.status,
          winner: norm.winner,
          margin: norm.margin,
          venue: norm.venue,
          teams: norm.teams,
          scores: norm.scores,
          match_started:
            norm.status === "Live" ||
            norm.status === "Innings Break" ||
            norm.status === "Delayed" ||
            norm.status === "Completed",
          match_ended:
            norm.status === "Completed" ||
            norm.status === "Abandoned" ||
            norm.status === "Cancelled",
          has_ball_by_ball: false,
        };
      });
      const enriched: Record<string, unknown> = {
        ...dataObj,
        matches: normalizedMatches,
        freshness_label: getFreshnessLabel({
          available: Boolean(dataObj.available),
          status: typeof dataObj.status === "string" ? dataObj.status : undefined,
          stale: Boolean(dataObj.stale),
          fetched_at: typeof dataObj.fetched_at === "string" ? dataObj.fetched_at : null,
          matches: normalizedMatches,
        }),
      };
      cachedLiveCricket = { value: enriched, fetchedAtMs: Date.now() };
      return enriched;
    }

    if (cachedLiveCricket) {
      return {
        ...cachedLiveCricket.value,
        stale: true,
        status: "cached_data",
        freshness_label: "Cached data",
      };
    }

    return {
      available: false,
      status: upstream.error ? "temporarily_unavailable" : "not_configured",
      reason: "Live cricket scores are temporarily unavailable.",
      matches: [],
      fetched_at: null,
      stale: false,
    };
  })().finally(() => {
    inFlightLiveCricket = null;
  });

  return inFlightLiveCricket;
}

const chatRateBuckets = new Map<string, number[]>();
const CHAT_RATE_LIMIT_MAX = 5;
const CHAT_RATE_WINDOW_MS = 10_000;

const VALID_REACTIONS = new Set(["six", "four", "wicket", "amazing", "pressure", "comeback"]);
const matchReactionCounts = new Map<string, Record<string, number>>();
const matchPulseActivity = new Map<
  string,
  Array<{ id: string; type: "reaction" | "vote" | "poll"; label: string; timestamp: string }>
>();
const reactionRateBuckets = new Map<string, number[]>();
const REACTION_RATE_LIMIT_MAX = 20;
const REACTION_RATE_WINDOW_MS = 10_000;

interface ServerMatchPoll {
  id: string;
  matchId: string;
  cycleId: string | null;
  question: string;
  status: "open" | "closed";
  trigger: string;
  closingCondition: string;
  options: Array<{ id: string; label: string; votes: number }>;
  voters: Map<string, string>; // voterKey -> optionId
  createdAt: string;
  closedAt: string | null;
}

const serverPollsByMatch = new Map<string, ServerMatchPoll[]>();

function scopeKey(matchId: string, cycleId?: string | null): string {
  return cycleId ? `${matchId}::${cycleId}` : matchId;
}

function getOrCreateReactionCounts(key: string): Record<string, number> {
  const existing = matchReactionCounts.get(key);
  if (existing) return existing;
  const fresh: Record<string, number> = {
    six: 0,
    four: 0,
    wicket: 0,
    amazing: 0,
    pressure: 0,
    comeback: 0,
  };
  matchReactionCounts.set(key, fresh);
  return fresh;
}

function pushPulseActivity(key: string, type: "reaction" | "vote" | "poll", label: string) {
  const list = matchPulseActivity.get(key) ?? [];
  list.unshift({
    id: randomUUID(),
    type,
    label,
    timestamp: new Date().toISOString(),
  });
  matchPulseActivity.set(key, list.slice(0, 15));
}

function buildPulseResponse(matchId: string, cycleId?: string | null) {
  const key = scopeKey(matchId, cycleId);
  const counts = getOrCreateReactionCounts(key);
  const totalReactions = Object.values(counts).reduce((sum, v) => sum + v, 0);
  return {
    matchId,
    cycleId: cycleId ?? null,
    isDemo: matchId === "demo",
    totalReactions,
    counts: { ...counts },
    recentActivity: (matchPulseActivity.get(key) ?? []).slice(0, 8),
    updatedAt: new Date().toISOString(),
    persisted: false,
  };
}

function getOrSeedPollsForMatch(matchId: string, cycleId?: string | null): ServerMatchPoll[] {
  const key = scopeKey(matchId, cycleId);
  const existing = serverPollsByMatch.get(key);
  if (existing && existing.length > 0) return existing;

  const isDemo = matchId === "demo";
  const initial: ServerMatchPoll[] = isDemo
    ? [
        {
          id: `${key}-winner`,
          matchId,
          cycleId: cycleId ?? null,
          question: "Who do you think will win this match?",
          status: "open",
          trigger: "Match start",
          closingCondition: "Closes at match completion",
          options: [
            { id: "opt-hbh", label: "Harbour Hurricanes", votes: 0 },
            { id: "opt-cpc", label: "Capital Chargers", votes: 0 },
          ],
          voters: new Map(),
          createdAt: new Date().toISOString(),
          closedAt: null,
        },
        {
          id: `${key}-momentum`,
          matchId,
          cycleId: cycleId ?? null,
          question: "Which team currently has the momentum?",
          status: "open",
          trigger: "Live contest",
          closingCondition: "Closes at innings break / match end",
          options: [
            { id: "opt-mom-hbh", label: "Harbour Hurricanes", votes: 0 },
            { id: "opt-mom-cpc", label: "Capital Chargers", votes: 0 },
            { id: "opt-mom-even", label: "Evenly poised", votes: 0 },
          ],
          voters: new Map(),
          createdAt: new Date().toISOString(),
          closedAt: null,
        },
      ]
    : [];

  serverPollsByMatch.set(key, initial);
  return initial;
}

async function ensureRealMatchPollsSeeded(
  matchId: string,
  cycleId?: string | null,
): Promise<ServerMatchPoll[]> {
  if (!matchId.startsWith("real:")) {
    return getOrSeedPollsForMatch(matchId, cycleId);
  }
  const key = scopeKey(matchId, cycleId);
  const existing = serverPollsByMatch.get(key) ?? [];

  const detail = await cricketDataService.getMatchDetail(matchId);
  if (!detail) {
    return existing;
  }

  const m = detail.match;
  const isCompleted =
    m.status === "Completed" || m.status === "Abandoned" || m.status === "Cancelled";
  const pollStatus: ServerMatchPoll["status"] = isCompleted ? "closed" : "open";
  const nowIso = new Date().toISOString();
  const next = [...existing];
  const hasId = (id: string) => next.some((p) => p.id === id);

  const winnerId = `${key}-real-winner`;
  if (!hasId(winnerId) && m.home && m.away) {
    next.push({
      id: winnerId,
      matchId,
      cycleId: cycleId ?? null,
      question: isCompleted
        ? "Who was your fan-favourite team in this match?"
        : "Which team are you backing to win this match?",
      status: pollStatus,
      trigger: m.competition || "Verified fixture",
      closingCondition: isCompleted
        ? "Match completed — poll closed"
        : "Closes at match completion",
      options: [
        { id: "opt-home", label: m.home, votes: 0 },
        { id: "opt-away", label: m.away, votes: 0 },
      ],
      voters: new Map(),
      createdAt: nowIso,
      closedAt: isCompleted ? nowIso : null,
    });
  }

  const momentumId = `${key}-real-momentum`;
  if (!hasId(momentumId) && m.home && m.away && !isCompleted) {
    next.push({
      id: momentumId,
      matchId,
      cycleId: cycleId ?? null,
      question: "Which team currently holds the momentum?",
      status: "open",
      trigger: m.statusText || "Live contest",
      closingCondition: "Closes at match completion",
      options: [
        { id: "opt-mom-home", label: m.home, votes: 0 },
        { id: "opt-mom-away", label: m.away, votes: 0 },
        { id: "opt-mom-even", label: "Evenly poised", votes: 0 },
      ],
      voters: new Map(),
      createdAt: nowIso,
      closedAt: null,
    });
  }

  const validName = (name: string, available: boolean) => {
    const clean = name.trim();
    return available && clean.length > 0 && clean.toLowerCase() !== "unknown";
  };

  const topBatters: Array<{ name: string; runs: number; balls: number }> = [];
  const seenBat = new Set<string>();
  for (const b of detail.scorecard
    .flatMap((inn) => inn.batting)
    .filter((row) => validName(row.name, row.nameAvailable))
    .sort((a, b) => b.runs - a.runs)) {
    const k = b.name.toLowerCase();
    if (!seenBat.has(k)) {
      seenBat.add(k);
      topBatters.push({ name: b.name, runs: b.runs, balls: b.balls });
    }
    if (topBatters.length === 4) break;
  }

  const batterPollId = `${key}-real-top-batter`;
  if (!hasId(batterPollId) && topBatters.length >= 2) {
    next.push({
      id: batterPollId,
      matchId,
      cycleId: cycleId ?? null,
      question: "Which batter has impressed most so far?",
      status: pollStatus,
      trigger: "Verified scorecard",
      closingCondition: isCompleted
        ? "Match completed — poll closed"
        : "Closes at match completion",
      options: topBatters.map((b, idx) => ({
        id: `opt-bat-${idx + 1}`,
        label: `${b.name} (${b.runs} off ${b.balls})`,
        votes: 0,
      })),
      voters: new Map(),
      createdAt: nowIso,
      closedAt: isCompleted ? nowIso : null,
    });
  }

  const topBowlers: Array<{ name: string; wickets: number; runs: number; overs: string }> = [];
  const seenBowl = new Set<string>();
  for (const bw of detail.scorecard
    .flatMap((inn) => inn.bowling)
    .filter((row) => validName(row.name, row.nameAvailable))
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)) {
    const k = bw.name.toLowerCase();
    if (!seenBowl.has(k)) {
      seenBowl.add(k);
      topBowlers.push({ name: bw.name, wickets: bw.wickets, runs: bw.runs, overs: bw.overs });
    }
    if (topBowlers.length === 4) break;
  }

  const bowlerPollId = `${key}-real-top-bowler`;
  if (!hasId(bowlerPollId) && topBowlers.length >= 2) {
    next.push({
      id: bowlerPollId,
      matchId,
      cycleId: cycleId ?? null,
      question: "Which bowler has stood out most?",
      status: pollStatus,
      trigger: "Verified scorecard",
      closingCondition: isCompleted
        ? "Match completed — poll closed"
        : "Closes at match completion",
      options: topBowlers.map((bw, idx) => ({
        id: `opt-bowl-${idx + 1}`,
        label: `${bw.name} (${bw.wickets}/${bw.runs})`,
        votes: 0,
      })),
      voters: new Map(),
      createdAt: nowIso,
      closedAt: isCompleted ? nowIso : null,
    });
  }

  // Sync poll open/closed state if a live match subsequently finishes
  for (const p of next) {
    if (isCompleted && p.status === "open") {
      p.status = "closed";
      p.closedAt = p.closedAt ?? nowIso;
    }
  }

  serverPollsByMatch.set(key, next);
  return next;
}

function serializePoll(poll: ServerMatchPoll, voterKey?: string | null) {
  const totalVotes = poll.options.reduce((sum, o) => sum + o.votes, 0);
  return {
    id: poll.id,
    matchId: poll.matchId,
    cycleId: poll.cycleId,
    question: poll.question,
    status: poll.status,
    trigger: poll.trigger,
    closingCondition: poll.closingCondition,
    totalVotes,
    options: poll.options.map((o) => ({
      id: o.id,
      label: o.label,
      votes: o.votes,
      percentage: totalVotes === 0 ? 0 : Math.round((o.votes / totalVotes) * 100),
    })),
    userVoteOptionId: voterKey ? (poll.voters.get(voterKey) ?? null) : null,
    createdAt: poll.createdAt,
    closedAt: poll.closedAt,
  };
}

const BLOCKED_CHAT_TERMS = [
  "fuck",
  "shit",
  "bitch",
  "asshole",
  "idiot",
  "kill yourself",
  "bastard",
  "slur",
  "hate you",
];

function checkChatRateLimit(userKey: string): boolean {
  const now = Date.now();
  const prev = chatRateBuckets.get(userKey) ?? [];
  const active = prev.filter((ts) => now - ts < CHAT_RATE_WINDOW_MS);
  if (active.length >= CHAT_RATE_LIMIT_MAX) {
    chatRateBuckets.set(userKey, active);
    return false;
  }
  active.push(now);
  chatRateBuckets.set(userKey, active);
  return true;
}

function passesFallbackModeration(text: string): { allowed: boolean; reason?: string } {
  const lower = text.toLowerCase();
  for (const term of BLOCKED_CHAT_TERMS) {
    if (lower.includes(term)) {
      return { allowed: false, reason: "Message blocked by safety moderation." };
    }
  }
  return { allowed: true };
}

function buildServicesHealth() {
  const sb = getSupabaseEnv();
  const geminiKey = extractGeminiKeys()[0] ?? "";
  const dbConfigured = isConfiguredValue(process.env.DATABASE_URL || "");
  const redisConfigured = isConfiguredValue(process.env.REDIS_URL || "");
  const cricketCfg = getCricketConfig();
  const videoUrl = (process.env.DEMO_VIDEO_URL || "").trim();
  const configuredModel = (process.env.LLM_MODEL || "").trim();
  const effectiveModel = isConfiguredValue(configuredModel) ? configuredModel : "gemini-2.5-flash";
  const allCoreOk = Boolean(sb.url && sb.anonKey && geminiKey);

  return {
    status: allCoreOk ? ("ok" as const) : ("degraded" as const),
    environment: process.env.NODE_ENV || "development",
    services: {
      database: {
        configured: dbConfigured || Boolean(sb.url && sb.anonKey),
        status: dbConfigured
          ? "configured"
          : sb.url && sb.anonKey
            ? "connected_via_https"
            : "not_configured",
      },
      supabase_auth: {
        configured: Boolean(sb.url && sb.anonKey),
        status: sb.url && sb.anonKey ? "configured" : "not_configured",
      },
      redis: {
        configured: redisConfigured,
        status: redisConfigured ? "configured" : "not_configured",
      },
      cricket_provider: (() => {
        const providerPref = (process.env["CRICKET_DATA_PROVIDER"] || "sportscore")
          .trim()
          .toLowerCase();
        if ((providerPref === "cricapi" || providerPref === "cricketdata") && cricketCfg) {
          return {
            configured: true,
            status: "configured",
            provider: cricketCfg.provider,
          };
        }
        return cricketDataService.getHealthSummary();
      })(),
      llm_provider: {
        configured: Boolean(geminiKey),
        status: geminiKey ? "configured" : "not_configured",
        provider: geminiKey ? process.env.LLM_PROVIDER || "gemini" : "deterministic-fallback",
        model: geminiKey ? effectiveModel : "match-grounded-rules",
      },
      video_provider: {
        configured: isValidHttpUrl(videoUrl),
        status: isValidHttpUrl(videoUrl) ? "configured" : "ecn_youtube_replay",
      },
    },
    timestamp: new Date().toISOString(),
  };
}

async function buildMergedServicesHealth() {
  const base = buildServicesHealth();
  const now = Date.now();
  let upstreamData: Record<string, unknown> | null =
    cachedUpstreamHealth && now - cachedUpstreamHealth.fetchedAtMs < UPSTREAM_HEALTH_TTL_MS
      ? cachedUpstreamHealth.value
      : null;

  if (!upstreamData) {
    let res = await fetchUpstreamJson("/api/health/services", { timeoutMs: 8_000 });
    // One quick retry to handle Render free-tier cold starts without falsely sticking on degraded state
    if (!res.ok) {
      await new Promise((r) => setTimeout(r, 600));
      res = await fetchUpstreamJson("/api/health/services", { timeoutMs: 10_000 });
    }
    if (res.ok && res.data && typeof res.data === "object") {
      upstreamData = res.data as Record<string, unknown>;
      cachedUpstreamHealth = { value: upstreamData, fetchedAtMs: Date.now() };
    }
  }

  const upstreamServices =
    upstreamData && typeof upstreamData.services === "object" && upstreamData.services
      ? (upstreamData.services as Record<string, Record<string, unknown>>)
      : null;

  if (upstreamServices) {
    const upAuth = upstreamServices.supabase_auth;
    if (upAuth && !base.services.supabase_auth.configured) {
      const upConfigured = Boolean(upAuth.configured) && !upAuth.keys_misconfigured;
      base.services.supabase_auth = {
        ...base.services.supabase_auth,
        ...upAuth,
        configured: upConfigured,
        status: upAuth.keys_misconfigured
          ? "misconfigured"
          : upConfigured
            ? String(upAuth.status ?? "configured")
            : String(upAuth.status ?? "not_configured"),
      } as typeof base.services.supabase_auth;
    }
    const upDb = upstreamServices.database;
    if (upDb && !base.services.database.configured) {
      base.services.database = {
        ...base.services.database,
        configured: Boolean(upDb.configured),
        status: String(upDb.status ?? "not_configured"),
      } as typeof base.services.database;
    }
    const upCricket = upstreamServices.cricket_provider;
    if (
      upCricket &&
      base.services.cricket_provider.provider !== "sportscore" &&
      (!base.services.cricket_provider.configured || upCricket.configured === true)
    ) {
      base.services.cricket_provider = {
        ...base.services.cricket_provider,
        ...upCricket,
        configured: Boolean(upCricket.configured),
        status: upCricket.configured
          ? upCricket.last_error
            ? "temporarily_unavailable"
            : "connected"
          : String(upCricket.status ?? "not_configured"),
      } as typeof base.services.cricket_provider;
    }
    const upRedis = upstreamServices.redis;
    if (upRedis && upRedis.status === "connected") {
      base.services.redis = { configured: true, status: "connected" };
    }
    if (
      base.services.supabase_auth.configured &&
      base.services.database.status === "connected" &&
      base.services.llm_provider.configured
    ) {
      base.status = "ok";
    }
  }

  return base;
}

function deterministicCricketVoiceAnswer(params: {
  question: string;
  matchSnapshot?: Record<string, unknown>;
  personalSnapshot?: Record<string, unknown>;
}): {
  answer: string;
  verifiedFacts: string[];
  tacticalInterpretation: string;
  followUps: string[];
} {
  const q = params.question.toLowerCase();
  const m = params.matchSnapshot ?? {};
  const p = params.personalSnapshot ?? {};

  const battingTeam = String(m.battingTeam || "HBH");
  const bowlingTeam = String(m.bowlingTeam || "CPC");
  const runs = typeof m.totalRuns === "number" ? m.totalRuns : 0;
  const wickets = typeof m.wickets === "number" ? m.wickets : 0;
  const overs = String(m.overs || "0.0");
  const striker = String(m.striker || "Arjun Mehra");
  const nonStriker = String(m.nonStriker || "Liam Carter");
  const bowler = String(m.currentBowler || "Dev Sandhu");
  const target = typeof m.target === "number" ? m.target : null;
  const status = String(m.status || "LIVE");
  const seq = typeof m.sequence === "number" ? m.sequence : 0;
  const lastDelivery = String(m.lastDelivery || "");
  const topScorer = String(m.topScorer || striker);
  const topBowler = String(m.topBowler || bowler);

  const facts: string[] = [
    `${battingTeam} ${runs}/${wickets} (${overs} ov, seq #${seq})`,
    `Crease: ${striker} & ${nonStriker} vs ${bowler}`,
  ];
  if (target !== null) {
    facts.push(`Target: ${target} (Need ${Math.max(0, target - runs)} runs)`);
  }
  if (lastDelivery) {
    facts.push(`Last ball: ${lastDelivery}`);
  }

  // Personal / demo user stats questions
  if (
    q.includes("my point") ||
    q.includes("my xp") ||
    q.includes("my score") ||
    q.includes("my rank") ||
    q.includes("my prediction") ||
    q.includes("my reward") ||
    q.includes("my quiz") ||
    q.includes("how many points")
  ) {
    const accountLabel = p.isDemoAccount
      ? "Demo Fan account"
      : String(p.displayName || "your account");
    const xp = typeof p.xpPoints === "number" ? p.xpPoints : 1875;
    const rank = typeof p.leaderboardRank === "number" ? p.leaderboardRank : 4;
    const predCount = typeof p.predictionCount === "number" ? p.predictionCount : 0;
    const quizCount = typeof p.quizCount === "number" ? p.quizCount : 0;
    const rewardCount = typeof p.rewardCount === "number" ? p.rewardCount : 0;
    const answer = `On your ${accountLabel}, you currently have ${xp} XP points, sit at rank #${rank}, have ${predCount} recorded predictions, ${quizCount} completed quizzes, and ${rewardCount} reward transactions.`;
    return {
      answer,
      verifiedFacts: [
        `Account: ${accountLabel}`,
        `XP: ${xp} pts · Rank #${rank}`,
        `Predictions: ${predCount} · Quizzes: ${quizCount}`,
      ],
      tacticalInterpretation:
        "Lock over-by-over predictions or complete live quizzes to boost your rank.",
      followUps: [
        "What is the current match score?",
        "Who is batting right now?",
        "Show my rewards",
      ],
    };
  }

  if (q.includes("score") || q.includes("winning") || q.includes("need") || q.includes("chase")) {
    const chaseText =
      target !== null
        ? ` Chasing ${target}, they need ${Math.max(0, target - runs)} more runs.`
        : "";
    return {
      answer: `${battingTeam} are ${runs} for ${wickets} after ${overs} overs against ${bowlingTeam} (${status}).${chaseText} ${striker} and ${nonStriker} are at the crease facing ${bowler}.`,
      verifiedFacts: facts,
      tacticalInterpretation:
        target !== null
          ? "Every boundary trims the required run rate while wickets in hand anchor the finish."
          : "Building wickets-in-hand through the middle overs sets up a strong finish.",
      followUps: ["Summarize the last ball", "Who is top scorer?", "How is the bowler performing?"],
    };
  }

  if (
    q.includes("top scorer") ||
    q.includes("batter") ||
    q.includes("batting") ||
    q.includes("crease")
  ) {
    return {
      answer: `Currently at the crease for ${battingTeam} are ${striker} (striker) and ${nonStriker} (non-striker), with ${topScorer} leading the batting chart. Team score stands at ${runs}/${wickets} in ${overs} overs.`,
      verifiedFacts: facts,
      tacticalInterpretation:
        "Rotating strike against tight lines keeps pressure off the boundary hitter.",
      followUps: ["Who is bowling?", "What is the required run rate?", "Summarize the last ball"],
    };
  }

  if (q.includes("bowl") || q.includes("economy") || q.includes("wicket")) {
    return {
      answer: `${bowler} is currently bowling for ${bowlingTeam}, with ${topBowler} leading the bowling figures. ${battingTeam} are ${runs}/${wickets} in ${overs} overs.`,
      verifiedFacts: facts,
      tacticalInterpretation:
        "Mixing pace-off cutters and wide yorkers restricts scoring into the deep pockets.",
      followUps: ["What is the score?", "Who is batting?", "Open Ball Vision"],
    };
  }

  if (
    q.includes("last ball") ||
    q.includes("last over") ||
    q.includes("happened") ||
    q.includes("summary")
  ) {
    return {
      answer: lastDelivery
        ? `Latest ball (${overs} ov, seq #${seq}): ${lastDelivery}. ${battingTeam} are now ${runs}/${wickets}.`
        : `${battingTeam} are ${runs}/${wickets} after ${overs} overs with ${striker} facing ${bowler}.`,
      verifiedFacts: facts,
      tacticalInterpretation: "Momentum swings quickly ball by ball in this phase of the innings.",
      followUps: ["What do they need to win?", "Who is the top scorer?", "Show Scorecard"],
    };
  }

  return {
    answer: `${battingTeam} are ${runs}/${wickets} in ${overs} overs against ${bowlingTeam}. ${striker} and ${nonStriker} are batting against ${bowler}.${lastDelivery ? ` Latest ball: ${lastDelivery}.` : ""}`,
    verifiedFacts: facts,
    tacticalInterpretation: "All figures come strictly from the current authoritative match state.",
    followUps: ["Who is batting right now?", "Summarize the last ball", "What are my XP points?"],
  };
}

async function answerRealMatchQuestion(
  detail: RealMatchDetail,
  question: string,
): Promise<Record<string, unknown>> {
  const m = detail.match;
  const a = detail.analytics;
  const verifiedFacts: string[] = [
    `${m.home} (${m.homeScoreText}) vs ${m.away} (${m.awayScoreText}) — ${m.resultText || m.statusText}`,
    `Competition: ${m.competition} (${m.formatLabel})`,
    m.venue
      ? `Venue: ${m.venue}${m.venueCity ? `, ${m.venueCity}` : ""}`
      : "Venue: Not supplied by SportScore",
  ];
  if (a.currentRunRate !== null) {
    verifiedFacts.push(`Current run rate: ${a.currentRunRate}`);
  }
  if (a.target !== null && a.runsNeeded !== null && a.ballsRemaining !== null) {
    verifiedFacts.push(
      `Target: ${a.target} | Need ${a.runsNeeded} off ${a.ballsRemaining} balls${a.requiredRunRate !== null ? ` (RRR ${a.requiredRunRate})` : ""}`,
    );
  }
  if (detail.fieldAvailability.ballByBall) {
    verifiedFacts.push(
      `Ball-by-ball logged: ${a.totalDeliveriesLogged} deliveries (${a.boundariesFour} fours, ${a.boundariesSix} sixes, ${a.dotBalls} dots, ${a.wides} WD, ${a.noBalls} NB, ${a.byes} B, ${a.legByes} LB)`,
    );
  } else {
    verifiedFacts.push("Ball-by-ball feed: Not yet published by SportScore for this match");
  }

  const topBatters = detail.scorecard
    .flatMap((inn) => inn.batting.filter((b) => b.nameAvailable))
    .sort((x, y) => y.runs - x.runs)
    .slice(0, 3);
  if (topBatters.length > 0) {
    verifiedFacts.push(
      `Top recorded scorers: ${topBatters.map((b) => `${b.name} ${b.runs} (${b.balls})`).join(", ")}`,
    );
  }

  const topBowlers = detail.scorecard
    .flatMap((inn) => inn.bowling.filter((b) => b.nameAvailable))
    .sort((x, y) => y.wickets - x.wickets)
    .slice(0, 3);
  if (topBowlers.length > 0) {
    verifiedFacts.push(
      `Top recorded bowlers: ${topBowlers.map((b) => `${b.name} ${b.wickets}/${b.runs} (${b.overs})`).join(", ")}`,
    );
  }

  const summaryContext = {
    match: m.shortTitle,
    competition: m.competition,
    status: m.resultText || m.statusText,
    homeScore: m.homeScoreText,
    awayScore: m.awayScoreText,
    venue: m.venue,
    analytics: a,
    topBatters,
    topBowlers,
    scorecardAvailable: detail.fieldAvailability.scorecard,
    ballByBallAvailable: detail.fieldAvailability.ballByBall,
    unavailableNotes: detail.unavailableNotes,
  };

  const geminiKeys = extractGeminiKeys();
  for (const key of geminiKeys) {
    const fp = fingerprintKey(key);
    if ((rejectedGeminiKeyCache.get(fp) ?? 0) > Date.now()) continue;
    try {
      const ai = new GoogleGenAI({
        apiKey: key,
        apiVersion: "v1beta",
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        system_instruction:
          "You are Krikbuzz AI Match Analyst. CRITICAL: Use ONLY the verified SportScore JSON facts provided. Never invent players, toss results, wickets, deliveries, or commentary. Clearly distinguish official SportScore data from your analytical estimate. Keep the answer concise (2-4 sentences).",
        input: `SPORTSCORE_VERIFIED_DATA: ${JSON.stringify(summaryContext)}\n\nQUESTION: ${question}`,
        store: false,
      });
      const anyRes = interaction as {
        output_text?: string;
        outputs?: Array<{ type?: string; text?: string }>;
      };
      const text =
        (typeof anyRes.output_text === "string" ? anyRes.output_text.trim() : "") ||
        (anyRes.outputs ?? [])
          .find((o) => o.type === "text" && typeof o.text === "string")
          ?.text?.trim() ||
        "";
      if (text) {
        return {
          answer: text,
          verifiedFacts,
          isAiGenerated: true,
          source: "gemini-grounded-sportscore",
          attribution: SPORTSCORE_ATTRIBUTION_TEXT,
          attributionUrl: SPORTSCORE_ATTRIBUTION_URL,
          generatedAt: new Date().toISOString(),
        };
      }
    } catch (err) {
      if (isInvalidGeminiKeyError(err)) {
        rejectedGeminiKeyCache.set(fp, Date.now() + REJECTED_KEY_TTL_MS);
      }
    }
  }

  // Deterministic grounded fallback (zero fabrication)
  const q = question.toLowerCase();
  let answer: string;
  if (q.includes("toss")) {
    answer = "Toss information is not supplied by the SportScore Cricket API for this match.";
  } else if (q.includes("lineup") || q.includes("playing xi") || q.includes("squad")) {
    answer = detail.fieldAvailability.lineups
      ? "Playing XI information is available in the scorecard view."
      : "Playing XI / lineups are not supplied by SportScore for this match.";
  } else if (q.includes("scorer") || q.includes("batter") || q.includes("bat")) {
    answer =
      topBatters.length > 0
        ? `Based on SportScore's scorecard, top recorded batters are ${topBatters.map((b) => `${b.name} (${b.runs} off ${b.balls})`).join(", ")}.`
        : "SportScore has not provided named batting scorecard rows for this fixture yet.";
  } else if (q.includes("bowl") || q.includes("wicket")) {
    answer =
      topBowlers.length > 0
        ? `Based on SportScore's scorecard, leading recorded bowlers are ${topBowlers.map((b) => `${b.name} (${b.wickets}/${b.runs} in ${b.overs} ov)`).join(", ")}.`
        : "SportScore has not provided named bowling scorecard rows for this fixture yet.";
  } else if (q.includes("prob") || q.includes("win") || q.includes("predict")) {
    answer = a.winProbabilityEstimate
      ? `Market-implied estimate from SportScore odds: ${m.home} ${a.winProbabilityEstimate.homePct}% vs ${m.away} ${a.winProbabilityEstimate.awayPct}%. (${a.winProbabilityEstimate.basis}.)`
      : `Match status: ${m.resultText || m.statusText}. Odds-based win probability is not currently supplied by SportScore for this fixture.`;
  } else if (q.includes("project") || q.includes("rate")) {
    answer =
      a.currentRunRate !== null
        ? `Current run rate is ${a.currentRunRate}.${a.projectedTotal !== null ? ` At this pace, projected total is ~${a.projectedTotal} (${a.projectedLabel}).` : ""}${a.requiredRunRate !== null ? ` Required run rate is ${a.requiredRunRate}.` : ""}`
        : "Run rate cannot be reliably calculated yet because innings overs data is unavailable.";
  } else {
    answer = `${m.home} (${m.homeScoreText}) vs ${m.away} (${m.awayScoreText}) — ${m.resultText || m.statusText}.${a.currentRunRate !== null ? ` Current RR: ${a.currentRunRate}.` : ""}${detail.fieldAvailability.ballByBall ? ` ${a.totalDeliveriesLogged} deliveries logged (${a.boundariesFour}×4, ${a.boundariesSix}×6).` : " Ball-by-ball feed not yet published by SportScore."}`;
  }

  return {
    answer,
    verifiedFacts,
    isAiGenerated: false,
    source: "deterministic-sportscore-facts",
    attribution: SPORTSCORE_ATTRIBUTION_TEXT,
    attributionUrl: SPORTSCORE_ATTRIBUTION_URL,
    generatedAt: new Date().toISOString(),
  };
}

interface CachedRealDeliveryCommentary {
  deliveryId: string;
  text: string;
  isAiGenerated: boolean;
  source: "gemini-grounded" | "deterministic-facts";
  label: string;
  model: string;
  generatedAt: string;
}

const realCommentaryCache = new Map<string, CachedRealDeliveryCommentary>();

function buildDeterministicDeliveryCommentary(
  detail: RealMatchDetail,
  d: RealMatchDetail["deliveries"][number],
): CachedRealDeliveryCommentary {
  const team = d.teamName ?? "Batting side";
  const prefix = d.bowler && d.batsman ? `${d.bowler} to ${d.batsman}: ` : "";
  const wicketNote = d.isWicket === true ? " Wicket recorded." : "";
  let action: string;
  if (d.extraType === "WD") {
    action =
      d.runs > 1
        ? `Wide plus ${d.runs - 1} run${d.runs - 1 === 1 ? "" : "s"} (${d.runs} total, re-bowled).`
        : "Wide ball (1 extra run, re-bowled).";
  } else if (d.extraType === "NB") {
    action =
      d.runs > 1
        ? `No-ball plus ${d.runs - 1} run${d.runs - 1 === 1 ? "" : "s"} (${d.runs} total, re-bowled).`
        : "No-ball (1 extra run, re-bowled).";
  } else if (d.extraType === "B") {
    action = `${d.runs} bye${d.runs === 1 ? "" : "s"} recorded.`;
  } else if (d.extraType === "LB") {
    action = `${d.runs} leg-bye${d.runs === 1 ? "" : "s"} recorded.`;
  } else if (d.isWicket === true && d.runs === 0) {
    action = "Wicket.";
  } else if (d.runs === 6) {
    action = "Six runs.";
  } else if (d.runs === 4) {
    action = "Four runs.";
  } else if (d.runs === 0) {
    action = "Dot ball (no run).";
  } else {
    action = `${d.runs} run${d.runs === 1 ? "" : "s"}.`;
  }
  const text = `${prefix}${team} (${d.overLabel}): ${action}${wicketNote} Innings total ${d.scoreAfterInnings}.`;
  return {
    deliveryId: d.deliveryId,
    text,
    isAiGenerated: false,
    source: "deterministic-facts",
    label: "Verified delivery fact (not official commentary)",
    model: "deterministic-grounding",
    generatedAt: new Date().toISOString(),
  };
}

function storeCommentaryEntry(matchId: string, entry: CachedRealDeliveryCommentary): void {
  const existing = realCommentaryCache.get(entry.deliveryId);
  if (existing && existing.isAiGenerated && !entry.isAiGenerated) return;
  realCommentaryCache.set(entry.deliveryId, entry);
  const persisted: PersistedCommentaryEntry = {
    deliveryId: entry.deliveryId,
    matchId,
    text: entry.text,
    isAiGenerated: entry.isAiGenerated,
    source: entry.source,
    label: entry.label,
    model: entry.model,
    generatedAt: entry.generatedAt,
  };
  deliveryStore.setCommentary(persisted);
}

function getPersistedMatchCommentary(
  matchId: string,
): Record<string, CachedRealDeliveryCommentary> {
  const persisted = deliveryStore.getCommentaryForMatch(matchId);
  const out: Record<string, CachedRealDeliveryCommentary> = {};
  for (const [id, p] of Object.entries(persisted)) {
    const entry: CachedRealDeliveryCommentary = {
      deliveryId: p.deliveryId,
      text: p.text,
      isAiGenerated: p.isAiGenerated,
      source: p.source,
      label: p.label,
      model: p.model,
      generatedAt: p.generatedAt,
    };
    realCommentaryCache.set(id, entry);
    out[id] = entry;
  }
  return out;
}

async function generateRealDeliveryCommentary(
  detail: RealMatchDetail,
  requestedIds: string[],
  options?: { allowFallback?: boolean },
): Promise<
  | {
      ok: true;
      entries: Record<string, CachedRealDeliveryCommentary>;
      cachedCount: number;
      generatedCount: number;
      fallbackCount: number;
      isAiGenerated: boolean;
      label: string;
    }
  | { ok: false; status: number; code: string; message: string }
> {
  const allowFallback = options?.allowFallback !== false;
  const uniqueIds = [...new Set(requestedIds.map((id) => id.trim()).filter(Boolean))].slice(0, 24);
  if (uniqueIds.length === 0) {
    return {
      ok: false,
      status: 400,
      code: "BAD_REQUEST",
      message: "Provide at least one valid deliveryId.",
    };
  }

  const byId = new Map(detail.deliveries.map((d) => [d.deliveryId, d]));
  const entries: Record<string, CachedRealDeliveryCommentary> = {};
  const missing: typeof detail.deliveries = [];
  let cachedCount = 0;

  for (const id of uniqueIds) {
    const cached = realCommentaryCache.get(id) ?? deliveryStore.getCommentary(id);
    if (cached) {
      const normalized: CachedRealDeliveryCommentary = {
        deliveryId: cached.deliveryId,
        text: cached.text,
        isAiGenerated: cached.isAiGenerated,
        source: cached.source,
        label: cached.label,
        model: cached.model,
        generatedAt: cached.generatedAt,
      };
      realCommentaryCache.set(id, normalized);
      // Only skip Gemini if already AI-generated or if we don't have Gemini keys
      if (normalized.isAiGenerated || extractGeminiKeys().length === 0) {
        entries[id] = normalized;
        cachedCount += 1;
        continue;
      }
      entries[id] = normalized;
    }
    const delivery = byId.get(id);
    if (delivery) {
      missing.push(delivery);
    }
  }

  if (missing.length === 0) {
    const anyAi = Object.values(entries).some((e) => e.isAiGenerated);
    return {
      ok: true,
      entries,
      cachedCount,
      generatedCount: 0,
      fallbackCount: 0,
      isAiGenerated: anyAi,
      label: anyAi
        ? "AI-grounded description (not official commentary)"
        : "Verified delivery fact (not official commentary)",
    };
  }

  const fillDeterministicFallback = () => {
    let fallbackCount = 0;
    for (const d of missing) {
      if (entries[d.deliveryId]) continue;
      const fb = buildDeterministicDeliveryCommentary(detail, d);
      storeCommentaryEntry(detail.match.id, fb);
      entries[d.deliveryId] = fb;
      fallbackCount += 1;
    }
    const anyAi = Object.values(entries).some((e) => e.isAiGenerated);
    return {
      ok: true as const,
      entries,
      cachedCount,
      generatedCount: 0,
      fallbackCount,
      isAiGenerated: anyAi,
      label: anyAi
        ? "AI-grounded description (not official commentary)"
        : "Verified delivery fact (not official commentary)",
    };
  };

  const geminiKeys = extractGeminiKeys();
  if (geminiKeys.length === 0) {
    if (allowFallback) return fillDeterministicFallback();
    return {
      ok: false,
      status: 503,
      code: "GEMINI_NOT_CONFIGURED",
      message:
        "Gemini API key is not configured on the server. Set GEMINI_API_KEY to enable AI-grounded delivery descriptions.",
    };
  }

  const payload = {
    match: `${detail.match.home} vs ${detail.match.away}`,
    competition: detail.match.competition,
    status: detail.match.resultText || detail.match.statusText,
    deliveries: missing.map((d) => ({
      deliveryId: d.deliveryId,
      innings: d.innings,
      battingTeam: d.teamName ?? "Batting side",
      overLabel: d.overLabel,
      outcome: d.displayOutcome ?? d.outcome,
      runs: d.runs,
      extraType: d.extraType,
      isLegal: d.isLegal,
      isWicket: d.isWicket,
      batsman: d.batsman,
      bowler: d.bowler,
      scoreAfterInnings: d.scoreAfterInnings,
    })),
  };

  const systemInstruction = [
    "You write brief, factual, broadcast-tone descriptions for verified cricket deliveries.",
    "STRICT GROUNDING RULES:",
    "1. Use ONLY the provided JSON fields (innings, battingTeam, overLabel, outcome, runs, extraType, isLegal, isWicket, batsman, bowler, scoreAfterInnings).",
    "2. If batsman, bowler, or isWicket is null, NEVER invent player names, shot types, fielders, wickets, pitch locations, or speeds.",
    "3. Keep each description to ONE crisp sentence (max 20 words).",
    '4. Return ONLY valid JSON with shape: {"entries":[{"deliveryId":"...","text":"..."}]} containing every requested deliveryId.',
  ].join("\n");

  let lastErrorMessage = "Gemini failed to generate delivery descriptions.";
  let triedUsableKey = false;

  for (const key of geminiKeys) {
    const fp = fingerprintKey(key);
    if ((rejectedGeminiKeyCache.get(fp) ?? 0) > Date.now()) continue;
    triedUsableKey = true;

    try {
      const ai = new GoogleGenAI({
        apiKey: key,
        apiVersion: "v1beta",
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        system_instruction: systemInstruction,
        input: JSON.stringify(payload),
        store: false,
        generation_config: { thinking_level: "minimal" },
      });

      const anyRes = interaction as {
        output_text?: string;
        outputs?: Array<{ type?: string; text?: string }>;
      };
      const rawText =
        (typeof anyRes.output_text === "string" ? anyRes.output_text.trim() : "") ||
        (anyRes.outputs ?? [])
          .find((o) => o.type === "text" && typeof o.text === "string")
          ?.text?.trim() ||
        "";

      const cleaned = rawText
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();

      if (!cleaned) {
        lastErrorMessage = "Gemini returned an empty response.";
        continue;
      }

      const parsed = JSON.parse(cleaned) as {
        entries?: Array<{ deliveryId?: unknown; text?: unknown }>;
      };
      const allowedIds = new Set(missing.map((d) => d.deliveryId));
      const nowIso = new Date().toISOString();
      let generatedCount = 0;

      for (const row of parsed.entries ?? []) {
        const id = typeof row.deliveryId === "string" ? row.deliveryId.trim() : "";
        const text = typeof row.text === "string" ? row.text.trim() : "";
        if (!id || !text || !allowedIds.has(id)) continue;
        const item: CachedRealDeliveryCommentary = {
          deliveryId: id,
          text,
          isAiGenerated: true,
          source: "gemini-grounded",
          label: "AI-grounded description (not official commentary)",
          model: "gemini-helium",
          generatedAt: nowIso,
        };
        storeCommentaryEntry(detail.match.id, item);
        entries[id] = item;
        generatedCount += 1;
      }

      let fallbackCount = 0;
      if (allowFallback) {
        for (const d of missing) {
          if (!entries[d.deliveryId]) {
            const fb = buildDeterministicDeliveryCommentary(detail, d);
            storeCommentaryEntry(detail.match.id, fb);
            entries[d.deliveryId] = fb;
            fallbackCount += 1;
          }
        }
      }

      if (generatedCount > 0 || fallbackCount > 0) {
        return {
          ok: true,
          entries,
          cachedCount,
          generatedCount,
          fallbackCount,
          isAiGenerated: generatedCount > 0,
          label:
            generatedCount > 0
              ? "AI-grounded description (not official commentary)"
              : "Verified delivery fact (not official commentary)",
        };
      }
      lastErrorMessage = "Gemini response did not match the requested delivery IDs.";
    } catch (err) {
      if (isInvalidGeminiKeyError(err)) {
        rejectedGeminiKeyCache.set(fp, Date.now() + REJECTED_KEY_TTL_MS);
        lastErrorMessage = "Configured Gemini API key was rejected by the provider.";
      } else {
        lastErrorMessage =
          err instanceof Error && err.message ? err.message : "Upstream Gemini request failed.";
      }
    }
  }

  if (allowFallback) {
    return fillDeterministicFallback();
  }

  if (!triedUsableKey) {
    return {
      ok: false,
      status: 503,
      code: "GEMINI_KEYS_REJECTED",
      message: "Configured Gemini API key(s) were rejected recently. Verify GEMINI_API_KEY.",
    };
  }

  return {
    ok: false,
    status: 502,
    code: "GEMINI_COMMENTARY_FAILED",
    message: lastErrorMessage,
  };
}

async function handleVoiceAsk(request: Request): Promise<Response> {
  const started = Date.now();
  const body = await readJsonBody<{
    question?: string;
    matchId?: string;
    level?: string;
    language?: string;
    matchSnapshot?: Record<string, unknown>;
    personalSnapshot?: Record<string, unknown>;
  }>(request);

  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!question) {
    return json({ error: { code: "BAD_REQUEST", message: "Question is required." } }, 400);
  }
  if (question.length > 500) {
    return json(
      { error: { code: "BAD_REQUEST", message: "Question exceeds 500 characters." } },
      400,
    );
  }

  const matchId = typeof body.matchId === "string" ? body.matchId : "demo";
  const level = typeof body.level === "string" ? body.level : "beginner";
  const language = typeof body.language === "string" ? body.language : "en";
  const matchSnapshot = body.matchSnapshot ?? {};
  const personalSnapshot = body.personalSnapshot ?? {};
  const seq = typeof matchSnapshot.sequence === "number" ? matchSnapshot.sequence : 0;

  const factsHash = createHash("sha256")
    .update(JSON.stringify({ matchSnapshot, personalSnapshot }))
    .digest("hex")
    .slice(0, 12);
  const cacheKey = `${question.toLowerCase()}|${matchId}|${seq}|${level}|${language}|${factsHash}`;
  const now = Date.now();
  const cached = voiceCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return json({
      id: `ai-${now}`,
      answer: cached.answer,
      verified_facts: cached.verifiedFacts,
      tactical_interpretation: cached.tacticalInterpretation,
      follow_ups: cached.followUps,
      grounded: true,
      provider: cached.provider,
      model: cached.model,
      latency_ms: Math.max(1, Date.now() - started),
      tokens_used: 0,
      cached: true,
    });
  }

  const fallback = deterministicCricketVoiceAnswer({
    question,
    matchSnapshot,
    personalSnapshot,
  });

  const geminiKeys = extractGeminiKeys();
  let fallbackReason: string | undefined;
  if (geminiKeys.length > 0) {
    const systemInstruction = [
      "You are KRIKBUZZ Voice, an intelligent live cricket assistant.",
      "CRITICAL GROUNDING RULE: Answer ONLY using the verified MATCH_STATE and USER_STATS JSON below.",
      "Never invent scores, wickets, overs, player stats, future deliveries, or unverified facts.",
      "If requested data is missing from MATCH_STATE, state clearly that it is not yet recorded.",
      `Explanation depth: ${level}. Language code: ${language}. Keep spoken answers concise (2-4 crisp sentences).`,
    ].join(" ");

    const prompt = [
      `MATCH_STATE: ${JSON.stringify(matchSnapshot)}`,
      `USER_STATS: ${JSON.stringify(personalSnapshot)}`,
      `USER_QUESTION: ${question}`,
    ].join("\n\n");

    const envModel = (process.env.LLM_MODEL || "").trim();
    const candidateModels = [
      "gemini-helium",
      ...(isConfiguredValue(envModel) ? [envModel] : []),
    ].filter((m, idx, arr) => arr.indexOf(m) === idx);

    const apiVersions: Array<"v1beta" | undefined> = ["v1beta", undefined];
    const checkNow = Date.now();

    for (const geminiKey of geminiKeys) {
      const fp = fingerprintKey(geminiKey);
      const cooldownUntil = rejectedGeminiKeyCache.get(fp) ?? 0;
      if (cooldownUntil > checkNow) {
        fallbackReason =
          "Configured Gemini API key was rejected as invalid; using grounded match engine.";
        continue;
      }

      let invalidKeyHit = false;
      for (const apiVersion of apiVersions) {
        if (invalidKeyHit) break;
        const ai = new GoogleGenAI({
          apiKey: geminiKey,
          ...(apiVersion ? { apiVersion } : {}),
          httpOptions: { headers: { "User-Agent": "aistudio-build" } },
        });

        for (const modelName of candidateModels) {
          try {
            const interaction = await ai.interactions.create({
              model: modelName,
              input: prompt,
              system_instruction: systemInstruction,
              store: false,
            });

            const interactionAny = interaction as {
              output_text?: string;
              outputs?: Array<{ type?: string; text?: string }>;
            };
            const textOutput = (interactionAny.outputs ?? []).find(
              (out) => out.type === "text" && typeof out.text === "string",
            );
            const answerText =
              (typeof interactionAny.output_text === "string"
                ? interactionAny.output_text.trim()
                : "") || (textOutput?.text ? textOutput.text.trim() : "");

            if (answerText) {
              rejectedGeminiKeyCache.delete(fp);
              pruneMapIfNeeded(voiceCache, MAX_VOICE_CACHE);
              voiceCache.set(cacheKey, {
                answer: answerText,
                verifiedFacts: fallback.verifiedFacts,
                tacticalInterpretation: fallback.tacticalInterpretation,
                followUps: fallback.followUps,
                provider: "gemini",
                model: modelName,
                expiresAt: now + VOICE_CACHE_TTL_MS,
              });

              return json({
                id: `ai-${Date.now()}`,
                answer: answerText,
                verified_facts: fallback.verifiedFacts,
                tactical_interpretation: fallback.tacticalInterpretation,
                follow_ups: fallback.followUps,
                grounded: true,
                provider: "gemini",
                model: modelName,
                latency_ms: Date.now() - started,
                tokens_used: 0,
              });
            }
          } catch (err) {
            if (isInvalidGeminiKeyError(err)) {
              rejectedGeminiKeyCache.set(fp, Date.now() + REJECTED_KEY_TTL_MS);
              fallbackReason =
                "Configured Gemini API key is invalid or expired; using grounded match engine.";
              invalidKeyHit = true;
              break;
            }
            const sdkErr = err as { body?: string; message?: string };
            fallbackReason = String(sdkErr?.message || sdkErr?.body || "Gemini request failed")
              .replace(/\s+/g, " ")
              .slice(0, 160);
          }
        }
      }
    }
  } else {
    fallbackReason = "GEMINI_API_KEY / LLM_API_KEY not configured; using grounded match engine.";
  }

  pruneMapIfNeeded(voiceCache, MAX_VOICE_CACHE);
  voiceCache.set(cacheKey, {
    answer: fallback.answer,
    verifiedFacts: fallback.verifiedFacts,
    tacticalInterpretation: fallback.tacticalInterpretation,
    followUps: fallback.followUps,
    provider: "deterministic-grounded",
    model: "match-state-engine",
    expiresAt: now + VOICE_CACHE_TTL_MS,
  });

  return json({
    id: `ai-${Date.now()}`,
    answer: fallback.answer,
    verified_facts: fallback.verifiedFacts,
    tactical_interpretation: fallback.tacticalInterpretation,
    follow_ups: fallback.followUps,
    grounded: true,
    provider: "deterministic-grounded",
    model: "match-state-engine",
    ...(fallbackReason ? { fallback_reason: fallbackReason.slice(0, 160) } : {}),
    latency_ms: Math.max(1, Date.now() - started),
    tokens_used: 0,
  });
}

function mapSupabaseUserPayload(sbUser: Record<string, unknown>) {
  const meta = (sbUser.user_metadata as Record<string, unknown> | undefined) ?? {};
  const appMeta = (sbUser.app_metadata as Record<string, unknown> | undefined) ?? {};
  const email = String(sbUser.email ?? "");
  const displayName = String(
    meta.display_name || meta.full_name || meta.name || email.split("@")[0] || "Cricket Fan",
  );
  const username = String(
    meta.username || email.split("@")[0]?.replace(/[^a-zA-Z0-9_]/g, "_") || "fan_user",
  );
  const rolesRaw = Array.isArray(appMeta.roles)
    ? appMeta.roles.map((r) => String(r).toUpperCase())
    : typeof appMeta.role === "string"
      ? [appMeta.role.toUpperCase()]
      : ["FAN"];
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? "")
    .join("");

  return {
    id: String(sbUser.id ?? randomUUID()),
    email,
    username,
    display_name: displayName,
    bio: String(meta.bio ?? "KRIKBUZZ LIVE supporter."),
    avatar_initials: initials || "KF",
    status: "active",
    roles: rolesRaw.length > 0 ? rolesRaw : ["FAN"],
    points_balance: typeof meta.points_balance === "number" ? meta.points_balance : 0,
    level: "Rookie",
    favourite_teams: Array.isArray(meta.favourite_teams) ? meta.favourite_teams : [],
    favourite_players: Array.isArray(meta.favourite_players) ? meta.favourite_players : [],
    verified_email: Boolean(sbUser.email_confirmed_at),
    created_at: sbUser.created_at ?? null,
  };
}

async function fetchJsonSafe(
  url: string,
  init: RequestInit,
): Promise<{ ok: boolean; status: number; data: Record<string, unknown>; networkError?: string }> {
  try {
    const res = await fetch(url, {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(10_000),
    });
    const text = await res.text();
    let data: Record<string, unknown> = {};
    if (text) {
      try {
        const parsed = JSON.parse(text) as unknown;
        if (parsed && typeof parsed === "object") {
          data = parsed as Record<string, unknown>;
        }
      } catch {
        data = { message: text.slice(0, 200) };
      }
    }
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Upstream authentication service unreachable.";
    return { ok: false, status: 502, data: {}, networkError: msg };
  }
}

async function sbRestFetch<T = unknown>(
  sb: { url: string; anonKey: string },
  pathWithQuery: string,
  token: string | null,
  init: RequestInit = {},
): Promise<{ ok: boolean; status: number; data: T | null; errorText: string; code?: string }> {
  try {
    const headers = new Headers(init.headers);
    headers.set("apikey", sb.anonKey);
    headers.set("Authorization", `Bearer ${token || sb.anonKey}`);
    if (init.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    const res = await fetch(`${sb.url}/rest/v1${pathWithQuery}`, {
      ...init,
      headers,
      signal: init.signal ?? AbortSignal.timeout(10_000),
    });
    const text = await res.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
    }
    const errObj =
      !res.ok && parsed && typeof parsed === "object"
        ? (parsed as { code?: string; message?: string })
        : undefined;
    return {
      ok: res.ok,
      status: res.status,
      data: res.ok ? (parsed as T) : null,
      errorText: !res.ok ? errObj?.message || text.slice(0, 240) : "",
      ...(errObj?.code ? { code: errObj.code } : {}),
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      data: null,
      errorText: err instanceof Error ? err.message : "Supabase REST unreachable.",
    };
  }
}

function normalizeUsername(raw: string, fallbackEmail: string): string {
  const base = raw.trim() || fallbackEmail.split("@")[0] || "fan";
  const cleaned = base
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
  return cleaned || "cricket_fan";
}

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "KB";
  if (parts.length === 1) return (parts[0] ?? "KB").slice(0, 2).toUpperCase();
  return `${parts[0]?.[0] ?? ""}${parts[parts.length - 1]?.[0] ?? ""}`.toUpperCase() || "KB";
}

function mapProfileRowToAuthUser(
  row: Record<string, unknown>,
  sbUser: Record<string, unknown>,
  roles: string[],
) {
  const base = mapSupabaseUserPayload(sbUser);
  const displayName = String(row["display_name"] || base.display_name);
  return {
    id: String(row["id"] || base.id),
    email: String(row["email"] || base.email),
    username: String(row["username"] || base.username),
    display_name: displayName,
    bio: String(row["bio"] ?? base.bio ?? ""),
    avatar_initials: String(row["avatar_initials"] || computeInitials(displayName)),
    status: String(row["status"] || "active"),
    roles: roles.length > 0 ? roles : ["FAN"],
    points_balance: Number(row["points_balance"] ?? 0),
    total_earned: Number(row["total_earned"] ?? 0),
    total_redeemed: Number(row["total_redeemed"] ?? 0),
    prediction_accuracy: Number(row["prediction_accuracy"] ?? 0),
    winning_streak: Number(row["winning_streak"] ?? 0),
    quizzes_completed: Number(row["quizzes_completed"] ?? 0),
    level: String(row["level"] || "Rookie"),
    favourite_teams: Array.isArray(row["favourite_teams"])
      ? (row["favourite_teams"] as string[])
      : base.favourite_teams,
    favourite_players: Array.isArray(row["favourite_players"])
      ? (row["favourite_players"] as string[])
      : base.favourite_players,
    verified_email: Boolean(row["verified_email"] ?? base.verified_email),
    created_at: (row["created_at"] ?? base.created_at) as string | null,
  };
}

async function resolveAuthenticatedUser(
  sb: { url: string; anonKey: string },
  token: string,
): Promise<{
  ok: boolean;
  status: number;
  sbUser?: Record<string, unknown>;
  user?: ReturnType<typeof mapSupabaseUserPayload>;
  roles?: string[];
  errorCode?: string;
  errorMessage?: string;
}> {
  const upstream = await fetchJsonSafe(`${sb.url}/auth/v1/user`, {
    headers: { apikey: sb.anonKey, authorization: `Bearer ${token}` },
  });
  if (upstream.networkError) {
    return {
      ok: false,
      status: 502,
      errorCode: "SUPABASE_UNREACHABLE",
      errorMessage: `Could not reach Supabase Auth: ${upstream.networkError}`,
    };
  }
  if (!upstream.ok) {
    return {
      ok: false,
      status: 401,
      errorCode: "INVALID_SESSION",
      errorMessage: "Invalid or expired session.",
    };
  }
  const sbUser = upstream.data;
  const uid = String(sbUser["id"] ?? "");
  const fallbackUser = mapSupabaseUserPayload(sbUser);

  // Fetch roles from DB (strictly authoritative; never grant admin from client metadata)
  let dbRoles: string[] = [];
  if (uid) {
    const rolesRes = await sbRestFetch<Array<{ role: string }>>(
      sb,
      `/user_roles?select=role&user_id=eq.${encodeURIComponent(uid)}`,
      token,
    );
    if (rolesRes.ok && Array.isArray(rolesRes.data) && rolesRes.data.length > 0) {
      dbRoles = rolesRes.data
        .map((r) => String(r.role).toUpperCase())
        .map((r) => (r === "USER" ? "FAN" : r));
    }
  }
  const finalRoles = dbRoles.length > 0 ? [...new Set(dbRoles)] : ["FAN"];

  // Ensure profile row exists in PostgreSQL via RPC first, else direct SELECT + INSERT
  const rpcRes = await sbRestFetch<Record<string, unknown>>(sb, "/rpc/ensure_my_profile", token, {
    method: "POST",
    body: JSON.stringify({
      p_display_name: fallbackUser.display_name,
      p_username: fallbackUser.username,
    }),
  });
  if (rpcRes.ok && rpcRes.data && typeof rpcRes.data === "object") {
    return {
      ok: true,
      status: 200,
      sbUser,
      roles: finalRoles,
      user: mapProfileRowToAuthUser(rpcRes.data, sbUser, finalRoles),
    };
  }

  // Fallback to direct RLS SELECT on public.profiles
  const profRes = await sbRestFetch<Array<Record<string, unknown>>>(
    sb,
    `/profiles?select=*&id=eq.${encodeURIComponent(uid)}&limit=1`,
    token,
  );
  if (profRes.ok && Array.isArray(profRes.data) && profRes.data[0]) {
    return {
      ok: true,
      status: 200,
      sbUser,
      roles: finalRoles,
      user: mapProfileRowToAuthUser(profRes.data[0], sbUser, finalRoles),
    };
  }

  // Try creating zero-initialized profile row directly (succeeds once profiles_insert_self_zero policy exists)
  const cleanUser = normalizeUsername(fallbackUser.username, fallbackUser.email);
  const insertRes = await sbRestFetch<Array<Record<string, unknown>>>(sb, "/profiles", token, {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      id: uid,
      username: cleanUser,
      display_name: fallbackUser.display_name,
      email: fallbackUser.email.toLowerCase(),
      avatar_initials: computeInitials(fallbackUser.display_name),
      verified_email: fallbackUser.verified_email,
      points_balance: 0,
      total_earned: 0,
      total_redeemed: 0,
      prediction_accuracy: 0,
      winning_streak: 0,
      quizzes_completed: 0,
      level: "Rookie",
    }),
  });
  if (insertRes.ok && Array.isArray(insertRes.data) && insertRes.data[0]) {
    return {
      ok: true,
      status: 200,
      sbUser,
      roles: finalRoles,
      user: mapProfileRowToAuthUser(insertRes.data[0], sbUser, finalRoles),
    };
  }

  return {
    ok: true,
    status: 200,
    sbUser,
    roles: finalRoles,
    user: { ...fallbackUser, roles: finalRoles, points_balance: 0 },
  };
}

async function resolveDefaultMatchUuid(
  sb: { url: string; anonKey: string },
  token: string,
  matchRef?: string,
): Promise<string | null> {
  if (matchRef && /^[0-9a-f-]{36}$/i.test(matchRef)) return matchRef;
  const ref = matchRef === "demo" || !matchRef ? "m1" : matchRef;
  const byRef = await sbRestFetch<Array<{ id: string }>>(
    sb,
    `/matches?select=id&external_ref=eq.${encodeURIComponent(ref)}&limit=1`,
    token,
  );
  if (byRef.ok && byRef.data?.[0]?.id) return byRef.data[0].id;
  const anyMatch = await sbRestFetch<Array<{ id: string }>>(
    sb,
    "/matches?select=id&order=created_at.asc&limit=1",
    token,
  );
  return anyMatch.ok && anyMatch.data?.[0]?.id ? anyMatch.data[0].id : null;
}

async function proxyAuthToUpstream(request: Request, subpath: string): Promise<Response> {
  // Enforce local CSRF & fail-closed checks before forwarding to upstream backend
  if (subpath === "/logout" && request.method === "POST") {
    const cookies = parseCookies(request);
    if (
      (cookies[SESSION_COOKIE_NAME] || cookies[REFRESH_COOKIE_NAME]) &&
      !hasValidCsrfForCookieMutation(request)
    ) {
      return json(
        { error: { code: "FORBIDDEN", message: "Missing CSRF header for cookie logout." } },
        403,
      );
    }
    const token = getBearerToken(request);
    if (token) {
      await fetchUpstreamJson("/api/v1/auth/logout", {
        method: "POST",
        authHeader: `Bearer ${token}`,
        timeoutMs: 8_000,
      });
    }
    return json({ ok: true, message: "Signed out." }, 200, clearAuthCookieHeaders(request));
  }

  if ((subpath === "/me" || subpath === "/session") && request.method === "GET") {
    const token = getBearerToken(request);
    const refreshTok = subpath === "/session" ? getRefreshCookie(request) : null;
    if (!token && !refreshTok) {
      return json(
        { error: { code: "INVALID_SESSION", message: "No active session." } },
        401,
        clearAuthCookieHeaders(request),
      );
    }
    const upstream = token
      ? await fetchUpstreamJson(`/api/v1/auth${subpath}`, {
          method: "GET",
          authHeader: `Bearer ${token}`,
          timeoutMs: 12_000,
        })
      : await fetchUpstreamJson("/api/v1/auth/refresh", {
          method: "POST",
          body: { refresh_token: refreshTok },
          timeoutMs: 12_000,
        });
    if (upstream.error) {
      return json(
        {
          error: {
            code: "AUTH_UPSTREAM_UNREACHABLE",
            message: "Authentication backend is temporarily unreachable. Please retry.",
          },
        },
        503,
      );
    }
    const data =
      upstream.data && typeof upstream.data === "object"
        ? (upstream.data as Record<string, unknown>)
        : {};
    if (upstream.ok && typeof data.access_token === "string" && data.access_token.length > 0) {
      const expiresIn = Number(data.expires_in) || 3600;
      const nextRefresh = typeof data.refresh_token === "string" ? data.refresh_token : refreshTok;
      return json(
        upstream.data,
        upstream.status,
        buildAuthCookieHeaders(request, data.access_token, nextRefresh, expiresIn),
      );
    }
    if (upstream.status === 401) {
      return json(upstream.data, 401, clearAuthCookieHeaders(request));
    }
    return json(upstream.data, upstream.status);
  }

  if (subpath === "/refresh" && request.method === "POST") {
    const body = await readJsonBody<{ refresh_token?: string }>(request);
    const bodyRefresh =
      typeof body.refresh_token === "string" && body.refresh_token.trim()
        ? body.refresh_token.trim()
        : null;
    const cookieRefresh = getRefreshCookie(request);
    if (!bodyRefresh && cookieRefresh && !hasValidCsrfForCookieMutation(request)) {
      return json(
        {
          error: {
            code: "FORBIDDEN",
            message: "Cross-site cookie refresh requires X-Requested-With or matching Origin.",
          },
        },
        403,
      );
    }
    const refreshTok = bodyRefresh || cookieRefresh;
    if (!refreshTok) {
      return json(
        { error: { code: "UNAUTHENTICATED", message: "No refresh token available." } },
        401,
      );
    }
    const upstream = await fetchUpstreamJson("/api/v1/auth/refresh", {
      method: "POST",
      body: { refresh_token: refreshTok },
      timeoutMs: 12_000,
    });
    if (upstream.error) {
      return json(
        {
          error: {
            code: "AUTH_UPSTREAM_UNREACHABLE",
            message: "Authentication backend is temporarily unreachable. Please retry.",
          },
        },
        503,
      );
    }
    const data =
      upstream.data && typeof upstream.data === "object"
        ? (upstream.data as Record<string, unknown>)
        : {};
    if (upstream.ok && typeof data.access_token === "string") {
      const expiresIn = Number(data.expires_in) || 3600;
      const nextRefresh = typeof data.refresh_token === "string" ? data.refresh_token : refreshTok;
      return json(
        upstream.data,
        upstream.status,
        buildAuthCookieHeaders(request, data.access_token, nextRefresh, expiresIn),
      );
    }
    return json(
      upstream.data ?? { error: { code: "INVALID_SESSION", message: "Session expired." } },
      upstream.status,
      upstream.status === 401 ? clearAuthCookieHeaders(request) : undefined,
    );
  }

  if (subpath === "/check-username" && request.method === "GET") {
    const url = new URL(request.url);
    const rawUsername = url.searchParams.get("username") ?? "";
    const normalized = normalizeUsername(rawUsername, "");
    return json({ available: true, checked: false, username: normalized });
  }

  if (request.method === "POST") {
    const body = await readJsonBody<Record<string, unknown>>(request);
    const token = getBearerToken(request);
    const upstream = await fetchUpstreamJson(`/api/v1/auth${subpath}`, {
      method: "POST",
      body,
      authHeader: token ? `Bearer ${token}` : null,
      timeoutMs: 15_000,
    });
    if (upstream.error) {
      return json(
        {
          error: {
            code: "AUTH_UPSTREAM_UNREACHABLE",
            message: "Authentication backend is temporarily unreachable. Please retry.",
          },
        },
        503,
      );
    }
    const data =
      upstream.data && typeof upstream.data === "object"
        ? (upstream.data as Record<string, unknown>)
        : {};
    if (upstream.ok && typeof data.access_token === "string" && data.access_token.length > 0) {
      const expiresIn = Number(data.expires_in) || 3600;
      const refreshTok = typeof data.refresh_token === "string" ? data.refresh_token : null;
      return json(
        upstream.data,
        upstream.status,
        buildAuthCookieHeaders(request, data.access_token, refreshTok, expiresIn),
      );
    }
    return json(upstream.data, upstream.status);
  }

  return json(
    {
      error: {
        code: "SUPABASE_NOT_CONFIGURED",
        message:
          "Authentication requires valid SUPABASE_URL and SUPABASE_ANON_KEY to be configured on the server.",
      },
    },
    503,
  );
}

async function handleSupabaseAuth(request: Request, subpath: string): Promise<Response> {
  const sb = getSupabaseEnv();
  if (!sb.url || !sb.anonKey) {
    return await proxyAuthToUpstream(request, subpath);
  }

  const sbHeaders = {
    apikey: sb.anonKey,
    "content-type": "application/json",
  };

  const requestOrigin = resolveRequestOrigin(request);
  const authRedirect = requestOrigin ? `${requestOrigin}/auth` : undefined;

  if (subpath === "/check-username" && request.method === "GET") {
    const url = new URL(request.url);
    const rawUsername = url.searchParams.get("username") ?? "";
    const normalized = normalizeUsername(rawUsername, "");
    if (!rawUsername.trim() || normalized.length < 2) {
      return json({ available: false, checked: true, username: normalized });
    }
    const rpc = await sbRestFetch<boolean>(sb, "/rpc/check_username_available", null, {
      method: "POST",
      body: JSON.stringify({ p_username: normalized }),
    });
    if (rpc.ok && typeof rpc.data === "boolean") {
      return json({ available: rpc.data, checked: true, username: normalized });
    }
    return json({ available: true, checked: false, username: normalized });
  }

  if (subpath === "/register" && request.method === "POST") {
    const body = await readJsonBody<{
      email?: string;
      password?: string;
      username?: string;
      display_name?: string;
    }>(request);
    const email = String(body.email ?? "")
      .trim()
      .toLowerCase();
    const password = String(body.password ?? "");
    const displayName = String(body.display_name ?? "").trim();
    const username = normalizeUsername(String(body.username ?? ""), email);

    if (!email || !password || password.length < 8 || !displayName) {
      return json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Full name, valid email, and 8+ character password are required.",
          },
        },
        400,
      );
    }

    // Check duplicate username cleanly when the check_username_available RPC is deployed
    const unameCheck = await sbRestFetch<boolean>(sb, "/rpc/check_username_available", null, {
      method: "POST",
      body: JSON.stringify({ p_username: username }),
    });
    if (unameCheck.ok && unameCheck.data === false) {
      return json(
        {
          error: {
            code: "USERNAME_EXISTS",
            message: `Username "@${username}" is already taken. Please choose a different username.`,
          },
        },
        409,
      );
    }

    const signupUrl = authRedirect
      ? `${sb.url}/auth/v1/signup?redirect_to=${encodeURIComponent(authRedirect)}`
      : `${sb.url}/auth/v1/signup`;
    const upstream = await fetchJsonSafe(signupUrl, {
      method: "POST",
      headers: sbHeaders,
      body: JSON.stringify({
        email,
        password,
        data: {
          display_name: displayName,
          full_name: displayName,
          username,
        },
      }),
    });
    if (upstream.networkError) {
      return json(
        {
          error: {
            code: "SUPABASE_UNREACHABLE",
            message: `Could not reach Supabase Auth: ${upstream.networkError}`,
          },
        },
        502,
      );
    }
    const data = upstream.data;
    if (!upstream.ok) {
      const rawErr = String(
        data.msg || data.error_description || data.message || "Unable to create account.",
      );
      const isConflict =
        upstream.status === 422 ||
        rawErr.toLowerCase().includes("already registered") ||
        rawErr.toLowerCase().includes("already exists");
      return json(
        {
          error: {
            code: isConflict ? "EMAIL_EXISTS" : "AUTH_SIGNUP_FAILED",
            message: isConflict
              ? "An account with this email already exists. Please sign in instead."
              : rawErr,
          },
        },
        isConflict ? 409 : upstream.status >= 400 ? upstream.status : 400,
      );
    }

    const sbUser = (data.user as Record<string, unknown> | undefined) ?? data;
    if (Array.isArray(sbUser.identities) && sbUser.identities.length === 0) {
      return json(
        {
          error: {
            code: "EMAIL_EXISTS",
            message: "An account with this email already exists. Please sign in instead.",
          },
        },
        409,
      );
    }
    const accessToken = typeof data.access_token === "string" ? data.access_token : undefined;
    const refreshToken = typeof data.refresh_token === "string" ? data.refresh_token : null;
    const expiresIn = Number(data.expires_in) || 3600;
    const verificationRequired = !accessToken;

    let profileUser = { ...mapSupabaseUserPayload(sbUser), points_balance: 0, roles: ["FAN"] };
    if (accessToken) {
      const resolved = await resolveAuthenticatedUser(sb, accessToken);
      if (resolved.ok && resolved.user) {
        profileUser = { ...resolved.user, points_balance: resolved.user.points_balance ?? 0 };
      }
    }

    return json(
      {
        ok: true,
        verification_required: verificationRequired,
        message: verificationRequired
          ? "Check your email inbox to confirm your account before signing in."
          : "Account created successfully.",
        ...(accessToken ? { access_token: accessToken, expires_in: expiresIn } : {}),
        ...(refreshToken ? { refresh_token: refreshToken } : {}),
        user: profileUser,
      },
      201,
      accessToken
        ? buildAuthCookieHeaders(request, accessToken, refreshToken, expiresIn)
        : undefined,
    );
  }

  if (subpath === "/login" && request.method === "POST") {
    const body = await readJsonBody<{ email?: string; password?: string }>(request);
    const email = String(body.email ?? "")
      .trim()
      .toLowerCase();
    const password = String(body.password ?? "");
    if (!email || !password) {
      return json(
        { error: { code: "VALIDATION_ERROR", message: "Email and password are required." } },
        400,
      );
    }

    const upstream = await fetchJsonSafe(`${sb.url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: sbHeaders,
      body: JSON.stringify({ email, password }),
    });
    if (upstream.networkError) {
      return json(
        {
          error: {
            code: "SUPABASE_UNREACHABLE",
            message: `Could not reach Supabase Auth: ${upstream.networkError}`,
          },
        },
        502,
      );
    }
    const data = upstream.data;
    if (!upstream.ok || typeof data.access_token !== "string") {
      const rawMsg = String(
        data.error_description || data.msg || data.message || "Invalid email or password.",
      );
      const lowerMsg = rawMsg.toLowerCase();
      if (lowerMsg.includes("email not confirmed") || lowerMsg.includes("confirm your email")) {
        return json(
          {
            error: {
              code: "EMAIL_NOT_CONFIRMED",
              message:
                "Please confirm your email address using the verification link sent to your inbox before signing in.",
            },
          },
          403,
        );
      }
      if (upstream.status === 429 || lowerMsg.includes("rate limit")) {
        return json(
          {
            error: {
              code: "RATE_LIMITED",
              message: "Too many sign-in attempts. Please wait a moment and try again.",
            },
          },
          429,
        );
      }
      return json(
        {
          error: {
            code: "INVALID_CREDENTIALS",
            message: "Incorrect email or password. Please try again.",
          },
        },
        401,
      );
    }

    const expiresIn = Number(data.expires_in) || 3600;
    const refreshToken = typeof data.refresh_token === "string" ? data.refresh_token : null;
    const resolved = await resolveAuthenticatedUser(sb, data.access_token);
    const sbUser = (data.user as Record<string, unknown> | undefined) ?? {};
    const mappedUser =
      resolved.ok && resolved.user
        ? resolved.user
        : { ...mapSupabaseUserPayload(sbUser), points_balance: 0, roles: ["FAN"] };

    return json(
      {
        access_token: data.access_token,
        refresh_token: refreshToken,
        token_type: "bearer",
        expires_in: expiresIn,
        user: mappedUser,
      },
      200,
      buildAuthCookieHeaders(request, data.access_token, refreshToken, expiresIn),
    );
  }

  if (subpath === "/refresh" && request.method === "POST") {
    const body = await readJsonBody<{ refresh_token?: string }>(request);
    const bodyRefresh =
      typeof body.refresh_token === "string" && body.refresh_token.trim()
        ? body.refresh_token.trim()
        : null;
    const cookieRefresh = getRefreshCookie(request);
    if (!bodyRefresh && cookieRefresh && !hasValidCsrfForCookieMutation(request)) {
      return json(
        {
          error: {
            code: "FORBIDDEN",
            message: "Cross-site cookie refresh requires X-Requested-With or matching Origin.",
          },
        },
        403,
      );
    }
    const refreshTok = bodyRefresh || cookieRefresh;
    if (!refreshTok) {
      return json(
        { error: { code: "UNAUTHENTICATED", message: "No refresh token available." } },
        401,
      );
    }
    const upstream = await fetchJsonSafe(`${sb.url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: sbHeaders,
      body: JSON.stringify({ refresh_token: refreshTok }),
    });
    if (upstream.networkError) {
      return json({ error: { code: "SUPABASE_UNREACHABLE", message: upstream.networkError } }, 502);
    }
    const data = upstream.data;
    if (!upstream.ok || typeof data.access_token !== "string") {
      return json(
        { error: { code: "INVALID_SESSION", message: "Session expired. Please sign in again." } },
        401,
        clearAuthCookieHeaders(request),
      );
    }
    const sbUser = (data.user as Record<string, unknown> | undefined) ?? {};
    const expiresIn = Number(data.expires_in) || 3600;
    const nextRefresh = typeof data.refresh_token === "string" ? data.refresh_token : refreshTok;
    return json(
      {
        access_token: data.access_token,
        refresh_token: nextRefresh,
        token_type: "bearer",
        expires_in: expiresIn,
        user: mapSupabaseUserPayload(sbUser),
      },
      200,
      buildAuthCookieHeaders(request, data.access_token, nextRefresh, expiresIn),
    );
  }

  if (subpath === "/callback" && request.method === "POST") {
    const body = await readJsonBody<{ access_token?: string; refresh_token?: string }>(request);
    const accessToken = typeof body.access_token === "string" ? body.access_token.trim() : "";
    const refreshToken = typeof body.refresh_token === "string" ? body.refresh_token.trim() : null;
    if (!accessToken) {
      return json(
        { error: { code: "VALIDATION_ERROR", message: "Access token is required." } },
        400,
      );
    }
    const upstream = await fetchJsonSafe(`${sb.url}/auth/v1/user`, {
      headers: { apikey: sb.anonKey, authorization: `Bearer ${accessToken}` },
    });
    if (upstream.networkError) {
      return json({ error: { code: "SUPABASE_UNREACHABLE", message: upstream.networkError } }, 502);
    }
    if (!upstream.ok) {
      return json(
        { error: { code: "INVALID_SESSION", message: "Verification link expired or invalid." } },
        401,
        clearAuthCookieHeaders(request),
      );
    }
    const user = mapSupabaseUserPayload(upstream.data);
    return json(
      {
        access_token: accessToken,
        refresh_token: refreshToken,
        token_type: "bearer",
        expires_in: 3600,
        user,
      },
      200,
      buildAuthCookieHeaders(request, accessToken, refreshToken, 3600),
    );
  }

  if (subpath === "/password-reset" && request.method === "POST") {
    const body = await readJsonBody<{ email?: string }>(request);
    const email = String(body.email ?? "")
      .trim()
      .toLowerCase();
    if (!email) {
      return json({ error: { code: "VALIDATION_ERROR", message: "Email is required." } }, 400);
    }
    const recoverUrl = authRedirect
      ? `${sb.url}/auth/v1/recover?redirect_to=${encodeURIComponent(authRedirect)}`
      : `${sb.url}/auth/v1/recover`;
    const upstream = await fetchJsonSafe(recoverUrl, {
      method: "POST",
      headers: sbHeaders,
      body: JSON.stringify({ email }),
    });
    if (upstream.networkError) {
      return json(
        {
          error: {
            code: "SUPABASE_UNREACHABLE",
            message: `Could not reach Supabase Auth: ${upstream.networkError}`,
          },
        },
        502,
      );
    }
    return json({
      ok: true,
      message: "If an account exists for that email, password reset instructions have been sent.",
    });
  }

  if (subpath === "/resend-verification" && request.method === "POST") {
    const body = await readJsonBody<{ email?: string }>(request);
    const email = String(body.email ?? "")
      .trim()
      .toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json(
        { error: { code: "VALIDATION_ERROR", message: "Enter a valid email address." } },
        400,
      );
    }
    const resendUrl = authRedirect
      ? `${sb.url}/auth/v1/resend?redirect_to=${encodeURIComponent(authRedirect)}`
      : `${sb.url}/auth/v1/resend`;
    const upstream = await fetchJsonSafe(resendUrl, {
      method: "POST",
      headers: sbHeaders,
      body: JSON.stringify({
        type: "signup",
        email,
      }),
    });
    if (upstream.networkError) {
      return json(
        {
          error: {
            code: "SUPABASE_UNREACHABLE",
            message: `Could not reach Supabase Auth: ${upstream.networkError}`,
          },
        },
        502,
      );
    }
    if (!upstream.ok) {
      const rawMsg = String(
        upstream.data.error_description || upstream.data.msg || upstream.data.message || "",
      );
      if (upstream.status === 429 || rawMsg.toLowerCase().includes("rate limit")) {
        return json(
          {
            error: {
              code: "RATE_LIMITED",
              message: "Please wait a minute before requesting another verification email.",
            },
          },
          429,
        );
      }
      return json({
        ok: true,
        message:
          "If that email is registered and unverified, a fresh confirmation link has been sent.",
      });
    }
    return json({
      ok: true,
      message:
        "If that email is registered and unverified, a fresh confirmation link has been sent. Please check your inbox and spam folder.",
    });
  }

  if (subpath === "/update-password" && request.method === "POST") {
    const token = getBearerToken(request);
    if (!token) {
      return json({ error: { code: "UNAUTHENTICATED", message: "No active session." } }, 401);
    }
    const hasCookieSession = Boolean(parseCookies(request)[SESSION_COOKIE_NAME]);
    if (hasCookieSession && !hasValidCsrfForCookieMutation(request)) {
      return json(
        { error: { code: "FORBIDDEN", message: "Missing CSRF header for cookie mutation." } },
        403,
      );
    }
    const body = await readJsonBody<{ new_password?: string }>(request);
    const newPassword = typeof body.new_password === "string" ? body.new_password : "";
    if (newPassword.length < 8) {
      return json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "New password must be at least 8 characters.",
          },
        },
        400,
      );
    }
    const upstream = await fetchJsonSafe(`${sb.url}/auth/v1/user`, {
      method: "PUT",
      headers: { ...sbHeaders, authorization: `Bearer ${token}` },
      body: JSON.stringify({ password: newPassword }),
    });
    if (upstream.networkError) {
      return json({ error: { code: "SUPABASE_UNREACHABLE", message: upstream.networkError } }, 502);
    }
    if (!upstream.ok) {
      return json(
        {
          error: {
            code: "PASSWORD_UPDATE_FAILED",
            message: String(
              upstream.data.msg ||
                upstream.data.error_description ||
                upstream.data.message ||
                "Unable to update password.",
            ),
          },
        },
        upstream.status >= 400 ? upstream.status : 400,
      );
    }
    return json({ ok: true, message: "Password updated successfully." });
  }

  if (subpath === "/logout" && request.method === "POST") {
    const cookies = parseCookies(request);
    if (
      (cookies[SESSION_COOKIE_NAME] || cookies[REFRESH_COOKIE_NAME]) &&
      !hasValidCsrfForCookieMutation(request)
    ) {
      return json(
        { error: { code: "FORBIDDEN", message: "Missing CSRF header for cookie logout." } },
        403,
      );
    }
    const token = getBearerToken(request);
    if (token) {
      await fetchJsonSafe(`${sb.url}/auth/v1/logout`, {
        method: "POST",
        headers: { ...sbHeaders, authorization: `Bearer ${token}` },
      });
    }
    return json({ ok: true, message: "Signed out." }, 200, clearAuthCookieHeaders(request));
  }

  if ((subpath === "/me" || subpath === "/session") && request.method === "GET") {
    const token = getBearerToken(request);
    if (token) {
      const upstream = await fetchJsonSafe(`${sb.url}/auth/v1/user`, {
        headers: { apikey: sb.anonKey, authorization: `Bearer ${token}` },
      });
      if (upstream.networkError) {
        return json(
          {
            error: {
              code: "SUPABASE_UNREACHABLE",
              message: `Could not verify session with Supabase Auth: ${upstream.networkError}`,
            },
          },
          502,
        );
      }
      if (upstream.ok) {
        const mapped = mapSupabaseUserPayload(upstream.data);
        return json(
          subpath === "/session"
            ? { access_token: token, token_type: "bearer", user: mapped }
            : mapped,
        );
      }
    }

    const refreshTok = subpath === "/session" ? getRefreshCookie(request) : null;
    if (refreshTok) {
      const refreshed = await fetchJsonSafe(`${sb.url}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: sbHeaders,
        body: JSON.stringify({ refresh_token: refreshTok }),
      });
      if (refreshed.ok && typeof refreshed.data.access_token === "string") {
        const sbUser = (refreshed.data.user as Record<string, unknown> | undefined) ?? {};
        const expiresIn = Number(refreshed.data.expires_in) || 3600;
        const nextRefresh =
          typeof refreshed.data.refresh_token === "string"
            ? refreshed.data.refresh_token
            : refreshTok;
        return json(
          {
            access_token: refreshed.data.access_token,
            refresh_token: nextRefresh,
            token_type: "bearer",
            expires_in: expiresIn,
            user: mapSupabaseUserPayload(sbUser),
          },
          200,
          buildAuthCookieHeaders(request, refreshed.data.access_token, nextRefresh, expiresIn),
        );
      }
    }

    return json(
      { error: { code: "INVALID_SESSION", message: "No active session." } },
      401,
      clearAuthCookieHeaders(request),
    );
  }

  return json({ error: { code: "NOT_FOUND", message: "Auth route not found." } }, 404);
}

export async function handleApiRequest(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api(?=\/api\/)/, "");

    // Health & Readiness (strict hackathon contract: GET /api/health -> { status: "ok" })
    if (path === "/api/health" && request.method === "GET") {
      return json({ status: "ok" });
    }
    if (path === "/api/health/services" && request.method === "GET") {
      return json(await buildMergedServicesHealth());
    }

    // Strict Hackathon Auth Contract Aliases (backed by real Supabase Auth)
    if (path === "/api/auth/signup" && request.method === "POST") {
      const body = await readJsonBody<{
        email?: string;
        password?: string;
        name?: string;
        username?: string;
      }>(request);
      const mappedReq = new Request(request.url, {
        method: "POST",
        headers: request.headers,
        body: JSON.stringify({
          email: body.email,
          password: body.password,
          display_name: body.name || body.username || "Cricket Fan",
          username: body.username || undefined,
        }),
      });
      const res = await handleSupabaseAuth(mappedReq, "/register");
      const raw = (await res.json()) as Record<string, unknown>;
      if (!res.ok) return json(raw, res.status);
      return json(
        {
          token: raw.access_token ?? null,
          user: raw.user ?? null,
          verification_required: Boolean(raw.verification_required),
          message: raw.message,
        },
        res.status,
      );
    }
    if (path === "/api/auth/login" && request.method === "POST") {
      const res = await handleSupabaseAuth(request, "/login");
      const raw = (await res.json()) as Record<string, unknown>;
      if (!res.ok) return json(raw, res.status);
      return json({ token: raw.access_token, user: raw.user }, res.status);
    }

    // Real Cricket Provider Feed (SportScore by default; CricAPI only if explicitly configured)
    if (path === "/api/live/cricket" && request.method === "GET") {
      return json(await getLiveCricketPayload());
    }
    const extBallsMatch = path.match(/^\/api\/live\/cricket\/([^/]+)\/balls$/);
    if (extBallsMatch && request.method === "GET") {
      const id = decodeURIComponent(extBallsMatch[1]!);
      const since = Number(url.searchParams.get("since") ?? "0");
      const result = await cricketDataService.getDeliveriesSince(
        id,
        Number.isFinite(since) ? since : 0,
      );
      if (!result) {
        return json({ error: { code: "NOT_FOUND", message: "SportScore match not found." } }, 404);
      }
      return json(result);
    }
    const extEventsMatch = path.match(/^\/api\/live\/cricket\/([^/]+)\/events$/);
    if (extEventsMatch && request.method === "GET") {
      const id = decodeURIComponent(extEventsMatch[1]!);
      const encoder = new TextEncoder();
      let cleanup: (() => void) | null = null;
      let pollTimer: ReturnType<typeof setInterval> | null = null;
      let pingTimer: ReturnType<typeof setInterval> | null = null;

      const stream = new ReadableStream({
        async start(controller) {
          const send = (event: string, data: unknown) => {
            try {
              controller.enqueue(
                encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
              );
            } catch {
              // stream closed
            }
          };

          const closeStream = () => {
            if (pollTimer) clearInterval(pollTimer);
            if (pingTimer) clearInterval(pingTimer);
            if (cleanup) cleanup();
            try {
              controller.close();
            } catch {
              // already closed
            }
          };

          cleanup = cricketDataService.subscribe(id, send, closeStream);
          request.signal.addEventListener("abort", closeStream, { once: true });

          const initial = await cricketDataService.getMatchDetail(id);
          if (initial) {
            send("snapshot", {
              matchId: initial.match.id,
              matchSource: "REAL_LIVE",
              detail: initial,
              attribution: initial.match.attribution,
              attributionUrl: initial.match.attributionUrl,
            });
          } else {
            send("unavailable", {
              message: "Live match details are temporarily unavailable.",
            });
          }

          pollTimer = setInterval(() => {
            void cricketDataService.getMatchDetail(id);
          }, 15_000);
          pingTimer = setInterval(() => {
            send("ping", { ts: new Date().toISOString() });
          }, 25_000);
        },
        cancel() {
          if (pollTimer) clearInterval(pollTimer);
          if (pingTimer) clearInterval(pingTimer);
          if (cleanup) cleanup();
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache, no-transform",
          connection: "keep-alive",
        },
      });
    }
    const extAskMatch = path.match(/^\/api\/live\/cricket\/([^/]+)\/ask$/);
    if (extAskMatch && request.method === "POST") {
      const id = decodeURIComponent(extAskMatch[1]!);
      const body = await readJsonBody<{ question?: string }>(request);
      const question = String(body.question ?? "").trim();
      if (!question) {
        return json({ error: { code: "BAD_REQUEST", message: "Question is required." } }, 400);
      }
      if (question.length > 500) {
        return json(
          { error: { code: "BAD_REQUEST", message: "Question exceeds 500 characters." } },
          400,
        );
      }
      const detail = await cricketDataService.getMatchDetail(id);
      if (!detail) {
        return json(
          { error: { code: "NOT_FOUND", message: "Real cricket match not found." } },
          404,
        );
      }
      return json(await answerRealMatchQuestion(detail, question));
    }
    const extCommentaryMatch = path.match(/^\/api\/live\/cricket\/([^/]+)\/commentary$/);
    if (extCommentaryMatch && request.method === "GET") {
      const id = decodeURIComponent(extCommentaryMatch[1]!);
      const detail = await cricketDataService.getMatchDetail(id);
      const resolvedId = detail?.match.id ?? (id.startsWith("real:") ? id : `real:${id}`);
      const entries = getPersistedMatchCommentary(resolvedId);
      const anyAi = Object.values(entries).some((e) => e.isAiGenerated);
      return json({
        matchId: resolvedId,
        matchSource: "REAL_LIVE",
        isAiGenerated: anyAi,
        label: anyAi
          ? "AI-grounded description (not official commentary)"
          : "Verified delivery fact (not official commentary)",
        cachedCount: Object.keys(entries).length,
        generatedCount: 0,
        entries,
        attribution: detail?.match.attribution ?? SPORTSCORE_ATTRIBUTION_TEXT,
        attributionUrl: detail?.match.attributionUrl ?? SPORTSCORE_ATTRIBUTION_URL,
      });
    }
    if (extCommentaryMatch && request.method === "POST") {
      const id = decodeURIComponent(extCommentaryMatch[1]!);
      const body = await readJsonBody<{ deliveryIds?: unknown; allowFallback?: boolean }>(request);
      const rawIds = Array.isArray(body?.deliveryIds)
        ? body.deliveryIds.filter((item): item is string => typeof item === "string")
        : [];
      const detail = await cricketDataService.getMatchDetail(id);
      if (!detail) {
        return json(
          { error: { code: "NOT_FOUND", message: "Real cricket match not found." } },
          404,
        );
      }
      if (!detail.fieldAvailability.ballByBall || detail.deliveries.length === 0) {
        return json(
          {
            error: {
              code: "NO_VERIFIED_DELIVERIES",
              message: "The provider has not published ball-by-ball deliveries for this match.",
            },
          },
          404,
        );
      }
      const result = await generateRealDeliveryCommentary(detail, rawIds, {
        allowFallback: body?.allowFallback !== false,
      });
      if (!result.ok) {
        return json({ error: { code: result.code, message: result.message } }, result.status);
      }
      return json({
        matchId: detail.match.id,
        matchSource: "REAL_LIVE",
        isAiGenerated: result.isAiGenerated,
        label: result.label,
        cachedCount: result.cachedCount,
        generatedCount: result.generatedCount,
        fallbackCount: result.fallbackCount,
        entries: result.entries,
        attribution: detail.match.attribution,
        attributionUrl: detail.match.attributionUrl,
      });
    }
    const extDetailMatch = path.match(/^\/api\/live\/cricket\/([^/]+)$/);
    if (extDetailMatch && request.method === "GET") {
      const id = decodeURIComponent(extDetailMatch[1]!);
      const detail = await cricketDataService.getMatchDetail(id);
      if (detail) {
        return json({
          available: true,
          status: "connected",
          ...detail,
          attribution: detail.match.attribution,
          attributionUrl: detail.match.attributionUrl,
        });
      }
      const upstream = await fetchUpstreamJson(`/api/live/cricket/${encodeURIComponent(id)}`);
      if (upstream.ok) {
        const normalized = normalizeRealMatchDetail(upstream.data);
        if (normalized) {
          return json({
            available: true,
            status: "connected",
            ...normalized,
            attribution: normalized.match.attribution,
            attributionUrl: normalized.match.attributionUrl,
          });
        }
        return json(upstream.data);
      }
      return json({ error: { code: "NOT_FOUND", message: "Real cricket match not found." } }, 404);
    }

    // Authorized Video Config & Historical Replays (proxied to KRIKBUZZ 2.0 backend)
    if (path === "/api/video-config" && request.method === "GET") {
      const upstream = await fetchUpstreamJson(`/api/video-config${url.search}`);
      if (upstream.ok) return json(upstream.data);
      return json({
        provider: "none",
        stream_type: "none",
        playback_status: "unavailable",
        embed_url: null,
        watch_url: null,
        synchronized: false,
        feeds: [],
      });
    }
    if (path === "/api/replays" && request.method === "GET") {
      const upstream = await fetchUpstreamJson("/api/replays");
      return json(upstream.ok && Array.isArray(upstream.data) ? upstream.data : []);
    }
    const replayBallsMatch = path.match(/^\/api\/replays\/([^/]+)\/balls$/);
    if (replayBallsMatch && request.method === "GET") {
      const upstream = await fetchUpstreamJson(
        `/api/replays/${encodeURIComponent(decodeURIComponent(replayBallsMatch[1]!))}/balls${url.search}`,
      );
      return json(upstream.ok && Array.isArray(upstream.data) ? upstream.data : []);
    }
    const replayControlMatch = path.match(/^\/api\/replays\/([^/]+)\/control$/);
    if (replayControlMatch && request.method === "POST") {
      const body = await readJsonBody<Record<string, unknown>>(request);
      const upstream = await fetchUpstreamJson(
        `/api/replays/${encodeURIComponent(decodeURIComponent(replayControlMatch[1]!))}/control`,
        { method: "POST", body, authHeader: request.headers.get("authorization") },
      );
      return json(
        upstream.data ?? { error: { code: "UPSTREAM_ERROR", message: "Unavailable" } },
        upstream.status,
      );
    }
    const replayGetMatch = path.match(/^\/api\/replays\/([^/]+)$/);
    if (replayGetMatch && request.method === "GET") {
      const upstream = await fetchUpstreamJson(
        `/api/replays/${encodeURIComponent(decodeURIComponent(replayGetMatch[1]!))}`,
      );
      if (upstream.ok) return json(upstream.data);
      return json({ error: { code: "NOT_FOUND", message: "Replay not found." } }, 404);
    }

    // Strict Hackathon Match Contract Routes (proxied server-side, zero CORS issues)
    if (path === "/api/matches" && request.method === "GET") {
      const upstream = await fetchUpstreamJson("/api/matches");
      if (upstream.ok && Array.isArray(upstream.data)) {
        return json(upstream.data);
      }
      return json([]);
    }

    // Match Pulse, Recorded Reactions & Match-Specific Live Fan Voting (zero fabricated counts, cycle-scoped, rate-limited)
    const matchPulseRoute = path.match(/^\/api\/matches\/([^/]+)\/pulse$/);
    if (matchPulseRoute && request.method === "GET") {
      const matchId = decodeURIComponent(matchPulseRoute[1]!);
      const cycleId = url.searchParams.get("cycleId") || null;
      return json(buildPulseResponse(matchId, cycleId));
    }
    const matchReactionsRoute = path.match(/^\/api\/matches\/([^/]+)\/reactions$/);
    if (matchReactionsRoute && request.method === "POST") {
      const matchId = decodeURIComponent(matchReactionsRoute[1]!);
      const body = await readJsonBody<{
        reaction?: string;
        cycleId?: string | null;
        matchStatus?: string | null;
      }>(request);
      const reaction = String(body?.reaction ?? "")
        .trim()
        .toLowerCase();
      const cycleId = body?.cycleId ? String(body.cycleId).trim() : null;
      const matchStatus = body?.matchStatus ? String(body.matchStatus).trim().toUpperCase() : "";
      if (matchStatus === "COMPLETED") {
        return json(
          {
            error: {
              code: "MATCH_COMPLETED",
              message: "Reactions are closed because this match has ended.",
            },
          },
          409,
        );
      }
      if (!VALID_REACTIONS.has(reaction)) {
        return json(
          { error: { code: "INVALID_REACTION", message: "Unsupported reaction type." } },
          400,
        );
      }
      const clientIp =
        request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        request.headers.get("x-real-ip") ||
        "local";
      const rateKey = `${clientIp}:${matchId}`;
      const now = Date.now();
      const recent = (reactionRateBuckets.get(rateKey) ?? []).filter(
        (ts) => now - ts < REACTION_RATE_WINDOW_MS,
      );
      if (recent.length >= REACTION_RATE_LIMIT_MAX) {
        return json(
          {
            error: {
              code: "RATE_LIMITED",
              message: "Reaction rate limit reached. Please wait a few seconds.",
            },
          },
          429,
        );
      }
      recent.push(now);
      reactionRateBuckets.set(rateKey, recent);
      const key = scopeKey(matchId, cycleId);
      const counts = getOrCreateReactionCounts(key);
      counts[reaction] = (counts[reaction] ?? 0) + 1;
      const labelMap: Record<string, string> = {
        six: "Fan reacted SIX!",
        four: "Fan reacted FOUR!",
        wicket: "Fan reacted WICKET!",
        amazing: "Fan reacted AMAZING!",
        pressure: "Fan reacted PRESSURE!",
        comeback: "Fan reacted COMEBACK!",
      };
      pushPulseActivity(key, "reaction", labelMap[reaction] ?? `Fan reacted ${reaction}`);
      return json(buildPulseResponse(matchId, cycleId));
    }

    const matchPollsRoute = path.match(/^\/api\/matches\/([^/]+)\/polls$/);
    if (matchPollsRoute && request.method === "GET") {
      const matchId = decodeURIComponent(matchPollsRoute[1]!);
      const cycleId = url.searchParams.get("cycleId") || null;
      const token = getBearerToken(request);
      let voterKey: string | null = null;
      if (token) {
        const sb = getSupabaseEnv();
        if (sb.url && sb.anonKey) {
          const resolved = await resolveAuthenticatedUser(sb, token);
          if (resolved.ok && resolved.user?.id) voterKey = resolved.user.id;
        }
      }
      const list = await ensureRealMatchPollsSeeded(matchId, cycleId);
      return json({
        matchId,
        cycleId,
        persisted: false,
        polls: list.map((p) => serializePoll(p, voterKey)),
      });
    }

    const matchPollVoteRoute = path.match(/^\/api\/matches\/([^/]+)\/polls\/([^/]+)\/vote$/);
    if (matchPollVoteRoute && request.method === "POST") {
      const token = getBearerToken(request);
      if (!token) {
        return json(
          { error: { code: "UNAUTHENTICATED", message: "Sign in to vote in live polls." } },
          401,
        );
      }
      const sb = getSupabaseEnv();
      if (!sb.url || !sb.anonKey) {
        return json(
          { error: { code: "AUTH_UNAVAILABLE", message: "Authentication service unavailable." } },
          503,
        );
      }
      const resolved = await resolveAuthenticatedUser(sb, token);
      if (!resolved.ok || !resolved.user?.id) {
        return json(
          { error: { code: "UNAUTHENTICATED", message: "Valid session required to vote." } },
          401,
        );
      }
      const matchId = decodeURIComponent(matchPollVoteRoute[1]!);
      const pollId = decodeURIComponent(matchPollVoteRoute[2]!);
      const body = await readJsonBody<{
        optionId?: string;
        cycleId?: string | null;
        matchStatus?: string | null;
      }>(request);
      const cycleId = body?.cycleId ? String(body.cycleId).trim() : null;
      const matchStatus = body?.matchStatus ? String(body.matchStatus).trim().toUpperCase() : "";
      if (matchStatus === "COMPLETED") {
        return json(
          { error: { code: "POLL_CLOSED", message: "Voting closes when the match completes." } },
          409,
        );
      }
      const list = await ensureRealMatchPollsSeeded(matchId, cycleId);
      const poll = list.find((p) => p.id === pollId);
      if (!poll) {
        return json({ error: { code: "NOT_FOUND", message: "Poll not found." } }, 404);
      }
      if (poll.status !== "open") {
        return json(
          { error: { code: "POLL_CLOSED", message: "This poll is already closed." } },
          409,
        );
      }
      const optionId = String(body?.optionId ?? "").trim();
      const option = poll.options.find((o) => o.id === optionId);
      if (!option) {
        return json({ error: { code: "VALIDATION_ERROR", message: "Invalid poll option." } }, 400);
      }
      if (poll.voters.has(resolved.user.id)) {
        return json(
          { error: { code: "ALREADY_VOTED", message: "You have already voted in this poll." } },
          409,
        );
      }
      poll.voters.set(resolved.user.id, optionId);
      option.votes += 1;
      pushPulseActivity(
        scopeKey(matchId, cycleId),
        "vote",
        `Vote cast for "${option.label}" in live poll`,
      );
      return json({
        ok: true,
        persisted: false,
        poll: serializePoll(poll, resolved.user.id),
      });
    }

    if (path === "/api/v1/admin/polls" && request.method === "POST") {
      const sb = getSupabaseEnv();
      const token = getBearerToken(request);
      if (!token) {
        return json(
          { error: { code: "UNAUTHENTICATED", message: "Administrator authentication required." } },
          401,
        );
      }
      const resolved = sb.url && sb.anonKey ? await resolveAuthenticatedUser(sb, token) : null;
      const isAdmin = Boolean(
        resolved?.ok && resolved.user?.roles.some((r) => r === "ADMIN" || r === "SUPER_ADMIN"),
      );
      if (!isAdmin) {
        return json(
          { error: { code: "FORBIDDEN", message: "Administrator privileges required." } },
          403,
        );
      }
      const body = await readJsonBody<{
        matchId?: string;
        cycleId?: string | null;
        question?: string;
        options?: string[];
        trigger?: string;
        closingCondition?: string;
      }>(request);
      const matchId = String(body?.matchId ?? "demo").trim() || "demo";
      const cycleId = body?.cycleId ? String(body.cycleId).trim() : null;
      const question = String(body?.question ?? "").trim();
      const rawOptions = Array.isArray(body?.options)
        ? body.options.map((o) => String(o ?? "").trim()).filter(Boolean)
        : [];
      if (question.length < 5 || question.length > 200) {
        return json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "Poll question must be 5–200 characters.",
            },
          },
          400,
        );
      }
      if (rawOptions.length < 2 || rawOptions.length > 6) {
        return json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "Provide between 2 and 6 poll options.",
            },
          },
          400,
        );
      }
      const key = scopeKey(matchId, cycleId);
      const list = getOrSeedPollsForMatch(matchId, cycleId);
      const newPoll: ServerMatchPoll = {
        id: `poll-${randomUUID().slice(0, 8)}`,
        matchId,
        cycleId,
        question,
        status: "open",
        trigger: String(body?.trigger ?? "Admin live poll").trim() || "Admin live poll",
        closingCondition:
          String(body?.closingCondition ?? "Closes by admin or match end").trim() ||
          "Closes by admin or match end",
        options: rawOptions.map((label, idx) => ({
          id: `opt-${idx + 1}-${randomUUID().slice(0, 4)}`,
          label,
          votes: 0,
        })),
        voters: new Map(),
        createdAt: new Date().toISOString(),
        closedAt: null,
      };
      list.unshift(newPoll);
      serverPollsByMatch.set(key, list);
      pushPulseActivity(key, "poll", `New live poll opened: "${question}"`);
      return json({ ok: true, persisted: false, poll: serializePoll(newPoll, null) }, 201);
    }

    const adminClosePollRoute = path.match(/^\/api\/v1\/admin\/polls\/([^/]+)\/close$/);
    if (adminClosePollRoute && request.method === "POST") {
      const sb = getSupabaseEnv();
      const token = getBearerToken(request);
      if (!token) {
        return json(
          { error: { code: "UNAUTHENTICATED", message: "Administrator authentication required." } },
          401,
        );
      }
      const resolved = sb.url && sb.anonKey ? await resolveAuthenticatedUser(sb, token) : null;
      const isAdmin = Boolean(
        resolved?.ok && resolved.user?.roles.some((r) => r === "ADMIN" || r === "SUPER_ADMIN"),
      );
      if (!isAdmin) {
        return json(
          { error: { code: "FORBIDDEN", message: "Administrator privileges required." } },
          403,
        );
      }
      const targetPollId = decodeURIComponent(adminClosePollRoute[1]!);
      let found: ServerMatchPoll | null = null;
      for (const pollsList of serverPollsByMatch.values()) {
        const matchPoll = pollsList.find((p) => p.id === targetPollId);
        if (matchPoll) {
          matchPoll.status = "closed";
          matchPoll.closedAt = new Date().toISOString();
          found = matchPoll;
          break;
        }
      }
      if (!found) {
        return json({ error: { code: "NOT_FOUND", message: "Poll not found." } }, 404);
      }
      return json({ ok: true, persisted: false, poll: serializePoll(found, null) });
    }

    const matchBallsRoute = path.match(/^\/api\/matches\/([^/]+)\/balls$/);
    if (matchBallsRoute && request.method === "GET") {
      const matchId = decodeURIComponent(matchBallsRoute[1]!);
      const since = Math.max(0, Number.parseInt(url.searchParams.get("since") || "0", 10) || 0);
      const upstream = await fetchUpstreamJson(
        `/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`,
      );
      const rawBalls = Array.isArray(upstream.data)
        ? upstream.data
        : upstream.data &&
            typeof upstream.data === "object" &&
            Array.isArray((upstream.data as { balls?: unknown[] }).balls)
          ? (upstream.data as { balls: unknown[] }).balls
          : [];
      const sorted = [...rawBalls]
        .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === "object"))
        .filter((b) => Number(b.seq ?? 0) > since)
        .sort((a, b) => Number(a.seq ?? 0) - Number(b.seq ?? 0));
      return json({ balls: sorted });
    }
    const matchLeaderboardRoute = path.match(/^\/api\/matches\/([^/]+)\/leaderboard$/);
    if (matchLeaderboardRoute && request.method === "GET") {
      const matchId = decodeURIComponent(matchLeaderboardRoute[1]!);
      const upstream = await fetchUpstreamJson(
        `/api/matches/${encodeURIComponent(matchId)}/leaderboard`,
      );
      if (upstream.ok && Array.isArray(upstream.data)) return json(upstream.data);
      return json([]);
    }
    const matchAskRoute = path.match(/^\/api\/matches\/([^/]+)\/ask$/);
    if (matchAskRoute && request.method === "POST") {
      const matchId = decodeURIComponent(matchAskRoute[1]!);
      const body = await readJsonBody<{ question?: string }>(request);
      const question = String(body.question ?? "").trim();
      if (!question) {
        return json({ error: { code: "VALIDATION_ERROR", message: "Question is required." } }, 400);
      }
      const upstream = await fetchUpstreamJson(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
        method: "POST",
        body: { question },
        timeoutMs: 15_000,
      });
      if (upstream.ok && upstream.data && typeof upstream.data === "object") {
        const upObj = upstream.data as Record<string, unknown>;
        const rawAnswer = String(upObj.answer ?? "");
        // Clean up technical upstream error phrasing if LLM provider threw UnsupportedProtocol
        const cleaned = rawAnswer.includes("UnsupportedProtocol")
          ? rawAnswer.replace(/^AI provider unavailable \(UnsupportedProtocol\)\.\s*/i, "")
          : rawAnswer;
        return json({
          answer: cleaned || "Match details are temporarily unavailable.",
          grounded: true,
          source: String(upObj.source ?? "match-grounded"),
        });
      }
      const fallback = deterministicCricketVoiceAnswer({ question });
      return json({
        answer: fallback.answer,
        grounded: true,
        source: "deterministic-fallback",
      });
    }
    const matchPredictRoute = path.match(/^\/api\/matches\/([^/]+)\/predictions$/);
    if (matchPredictRoute && request.method === "POST") {
      const token = getBearerToken(request);
      if (!token) {
        return json(
          { error: { code: "UNAUTHENTICATED", message: "Sign in to submit predictions." } },
          401,
        );
      }
      const body = await readJsonBody<{ innings?: number; over?: number; bucket?: string }>(
        request,
      );
      if (!["0-5", "6-10", "11+"].includes(String(body.bucket ?? ""))) {
        return json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "Bucket must be one of: 0-5, 6-10, 11+.",
            },
          },
          400,
        );
      }
      const matchId = decodeURIComponent(matchPredictRoute[1]!);
      const upstream = await fetchUpstreamJson(
        `/api/matches/${encodeURIComponent(matchId)}/predictions`,
        { method: "POST", body, authHeader: `Bearer ${token}` },
      );
      return json(
        upstream.data ?? { error: { code: "UPSTREAM_ERROR", message: "Prediction unavailable." } },
        upstream.status,
      );
    }
    const matchChatRoute = path.match(/^\/api\/matches\/([^/]+)\/chat$/);
    if (matchChatRoute && request.method === "POST") {
      const token = getBearerToken(request);
      if (!token) {
        return json(
          { error: { code: "UNAUTHENTICATED", message: "Sign in to send chat messages." } },
          401,
        );
      }
      const body = await readJsonBody<{ text?: string; message?: string }>(request);
      const text = String(body.text ?? body.message ?? "").trim();
      if (!text || text.length > 500) {
        return json(
          { error: { code: "VALIDATION_ERROR", message: "Message must be 1–500 characters." } },
          400,
        );
      }
      const mod = passesFallbackModeration(text);
      if (!mod.allowed) {
        return json({ error: { code: "MODERATION_BLOCKED", message: mod.reason } }, 422);
      }
      if (!checkChatRateLimit(token.slice(-16))) {
        return json(
          {
            error: {
              code: "RATE_LIMITED",
              message: "Rate limit exceeded: maximum 5 messages per 10 seconds.",
            },
          },
          429,
        );
      }
      const matchId = decodeURIComponent(matchChatRoute[1]!);
      const upstream = await fetchUpstreamJson(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
        method: "POST",
        body: { text, message: text },
        authHeader: `Bearer ${token}`,
      });
      return json(
        upstream.data ?? { error: { code: "UPSTREAM_ERROR", message: "Chat unavailable." } },
        upstream.status,
      );
    }
    const matchSimulateRoute = path.match(/^\/api\/matches\/([^/]+)\/simulate$/);
    if (matchSimulateRoute && request.method === "POST") {
      const requestedMatchId = decodeURIComponent(matchSimulateRoute[1]!);
      if (requestedMatchId.startsWith("real:")) {
        return json(
          {
            error: {
              code: "READ_ONLY_REAL_MATCH",
              message: "Simulator actions cannot modify REAL_LIVE SportScore matches.",
            },
          },
          403,
        );
      }
      const sb = getSupabaseEnv();
      const token = getBearerToken(request);
      if (!token) {
        return json(
          { error: { code: "UNAUTHENTICATED", message: "Administrator authentication required." } },
          401,
        );
      }
      const resolved = sb.url && sb.anonKey ? await resolveAuthenticatedUser(sb, token) : null;
      const isAdmin = Boolean(
        resolved?.ok && resolved.user?.roles.some((r) => r === "ADMIN" || r === "SUPER_ADMIN"),
      );
      if (!isAdmin) {
        return json(
          { error: { code: "FORBIDDEN", message: "Administrator privileges required." } },
          403,
        );
      }
      const body = await readJsonBody<Record<string, unknown>>(request);
      const matchId = decodeURIComponent(matchSimulateRoute[1]!);
      const upstream = await fetchUpstreamJson(
        `/api/matches/${encodeURIComponent(matchId)}/simulate`,
        { method: "POST", body, authHeader: `Bearer ${token}` },
      );
      return json(
        upstream.data ?? { error: { code: "UPSTREAM_ERROR", message: "Simulation unavailable." } },
        upstream.status,
      );
    }

    // Restart Match & Simulation (Role-aware: admin global / fan personal practice / visitor sandbox)
    const matchRestartRoute = path.match(/^\/api\/matches\/([^/]+)\/restart$/);
    if (matchRestartRoute && request.method === "POST") {
      const matchId = decodeURIComponent(matchRestartRoute[1]!);
      if (matchId.startsWith("real:")) {
        return json(
          {
            error: {
              code: "READ_ONLY_REAL_MATCH",
              message: "Restart is disabled for REAL_LIVE SportScore matches.",
            },
          },
          403,
        );
      }
      const body = await readJsonBody<{ scope?: string }>(request);
      const requestedScope = String(body?.scope ?? "auto")
        .trim()
        .toLowerCase();
      const token = getBearerToken(request);
      const sb = getSupabaseEnv();
      const resolved =
        token && sb.url && sb.anonKey ? await resolveAuthenticatedUser(sb, token) : null;
      const isAuthenticatedUser = Boolean(resolved?.ok && resolved.user?.id);
      const isAdmin = Boolean(
        resolved?.ok && resolved.user?.roles.some((r) => r === "ADMIN" || r === "SUPER_ADMIN"),
      );

      // Strict RBAC if global restart is explicitly requested
      if (requestedScope === "global" && !isAdmin) {
        return json(
          {
            error: {
              code: isAuthenticatedUser ? "FORBIDDEN" : "UNAUTHENTICATED",
              message: isAuthenticatedUser
                ? "Administrator privileges are required to restart the shared global demo match."
                : "Sign in as an administrator to restart the shared global demo match.",
            },
          },
          isAuthenticatedUser ? 403 : 401,
        );
      }

      const restartedAt = new Date().toISOString();

      // Authorized admin global restart: attempt upstream Render restart, honestly report sync status
      if (isAdmin && (requestedScope === "global" || requestedScope === "auto")) {
        let upstreamSynced = false;
        let matchCycleId = `cycle-${randomUUID()}`;
        let cycleNumber: number | undefined;
        let lastSeq = 0;
        let message = "Global demo match restarted to 0/0 (0.0 overs).";

        const upstream = await fetchUpstreamJson(
          `/api/matches/${encodeURIComponent(matchId)}/restart`,
          { method: "POST", authHeader: token ? `Bearer ${token}` : null, timeoutMs: 10_000 },
        );
        if (upstream.ok && upstream.data && typeof upstream.data === "object") {
          const data = upstream.data as Record<string, unknown>;
          upstreamSynced = true;
          if (typeof data.matchCycleId === "string" && data.matchCycleId) {
            matchCycleId = data.matchCycleId;
          }
          if (typeof data.cycleNumber === "number") cycleNumber = data.cycleNumber;
          if (typeof data.lastSeq === "number") lastSeq = data.lastSeq;
        } else {
          message =
            "Restarted local simulation cycle to 0/0. Shared Render backend has not yet deployed /api/matches/demo/restart.";
        }

        const key = scopeKey(matchId, matchCycleId);
        getOrCreateReactionCounts(key);
        getOrSeedPollsForMatch(matchId, matchCycleId);
        pushPulseActivity(key, "poll", "New match cycle started (0/0 · 0.0 overs)");

        return json({
          ok: true,
          mode: "global",
          matchId,
          matchCycleId,
          ...(cycleNumber !== undefined ? { cycleNumber } : {}),
          status: "LIVE",
          innings: 1,
          score: 0,
          wickets: 0,
          overs: "0.0",
          lastSeq,
          upstreamSynced,
          message,
          restartedAt,
        });
      }

      // Public demo visitor OR normal registered fan -> isolated personal/sandbox cycle reset
      const mode = isAuthenticatedUser ? "personal_practice" : "sandbox";
      const matchCycleId = `${isAuthenticatedUser ? "prac" : "sbx"}-${randomUUID()}`;
      const key = scopeKey(matchId, matchCycleId);
      getOrCreateReactionCounts(key);
      getOrSeedPollsForMatch(matchId, matchCycleId);
      pushPulseActivity(
        key,
        "poll",
        mode === "personal_practice"
          ? "Personal practice match restarted (0/0 · 0.0 overs)"
          : "Isolated demo sandbox restarted (0/0 · 0.0 overs)",
      );

      return json({
        ok: true,
        mode,
        matchId,
        matchCycleId,
        status: "LIVE",
        innings: 1,
        score: 0,
        wickets: 0,
        overs: "0.0",
        lastSeq: 0,
        upstreamSynced: false,
        message:
          mode === "personal_practice"
            ? "Your personal practice simulation has restarted at 0/0 (0.0 overs). Shared global match and your earned points remain untouched."
            : "Your isolated demo sandbox has restarted at 0/0 (0.0 overs). Live updates resume immediately.",
        restartedAt,
      });
    }

    // Isolated Demo Fan Sessions
    if (path === "/api/demo/session" && request.method === "POST") {
      const body = await readJsonBody<{ session_id?: string }>(request);
      const session = createServerDemoSession(body.session_id);
      return json(session);
    }

    const demoGetMatch = path.match(/^\/api\/demo\/session\/([^/]+)$/);
    if (demoGetMatch && request.method === "GET") {
      const sessionId = decodeURIComponent(demoGetMatch[1]!);
      const existing = demoSessions.get(sessionId);
      if (!existing) {
        return json({ error: { code: "NOT_FOUND", message: "Demo session not found." } }, 404);
      }
      existing.lastActiveAt = new Date().toISOString();
      return json(existing);
    }

    const demoActionMatch = path.match(/^\/api\/demo\/session\/([^/]+)\/action$/);
    if (demoActionMatch && request.method === "POST") {
      const sessionId = decodeURIComponent(demoActionMatch[1]!);
      const session = demoSessions.get(sessionId) ?? createServerDemoSession(sessionId);
      const body = await readJsonBody<{
        action_type?: string;
        title?: string;
        detail?: string;
        xp_delta?: number;
        prediction?: Record<string, unknown>;
        quiz_id?: string;
        quiz_score?: number;
        reward?: Record<string, unknown>;
      }>(request);

      session.lastActiveAt = new Date().toISOString();
      if (typeof body.xp_delta === "number" && Number.isFinite(body.xp_delta)) {
        session.xpPoints = Math.max(0, session.xpPoints + Math.round(body.xp_delta));
      }
      if (body.prediction && typeof body.prediction === "object") {
        session.predictions = [body.prediction, ...session.predictions.slice(0, 49)];
      }
      if (typeof body.quiz_id === "string" && typeof body.quiz_score === "number") {
        session.quizScores[body.quiz_id] = body.quiz_score;
      }
      if (body.reward && typeof body.reward === "object") {
        session.rewards = [body.reward, ...session.rewards.slice(0, 49)];
      }
      session.recentActivity = [
        {
          id: `act-${Date.now()}`,
          type:
            body.action_type === "prediction" ||
            body.action_type === "quiz" ||
            body.action_type === "reward" ||
            body.action_type === "voice" ||
            body.action_type === "navigation"
              ? body.action_type
              : "session",
          title: String(body.title || "Demo Action"),
          detail: String(body.detail || "Recorded in isolated demo session."),
          timestamp: session.lastActiveAt,
        },
        ...session.recentActivity.slice(0, 49),
      ];
      return json(session);
    }

    // Global Voice Assistant & Match AI
    if ((path === "/api/voice/ask" || path === "/api/v1/ai/ask") && request.method === "POST") {
      return await handleVoiceAsk(request);
    }

    // Supabase Auth Endpoints
    if (path.startsWith("/api/v1/auth/")) {
      return await handleSupabaseAuth(request, path.slice("/api/v1/auth".length));
    }

    // Production Admin RBAC guard (server-verified via Supabase Auth + DB user_roles)
    if (path.startsWith("/api/v1/admin/")) {
      const sb = getSupabaseEnv();
      const token = getBearerToken(request);
      if (!token) {
        return json(
          { error: { code: "UNAUTHORIZED", message: "Admin authentication required." } },
          401,
        );
      }
      if (!sb.url || !sb.anonKey) {
        return json(
          {
            error: { code: "SERVICE_UNAVAILABLE", message: "Authentication service unavailable." },
          },
          503,
        );
      }
      const resolved = await resolveAuthenticatedUser(sb, token);
      if (!resolved.ok || !resolved.user) {
        return json(
          { error: { code: "UNAUTHORIZED", message: "Invalid or expired session." } },
          401,
        );
      }
      if (
        !resolved.user.roles.some((r) => r === "ADMIN" || r === "SUPER_ADMIN" || r === "MODERATOR")
      ) {
        return json(
          { error: { code: "FORBIDDEN", message: "Administrator privileges required." } },
          403,
        );
      }

      if (path === "/api/v1/admin/users" && request.method === "GET") {
        const profilesRes = await sbRestFetch<Array<Record<string, unknown>>>(
          sb,
          "/profiles?select=id,email,username,display_name,avatar_initials,bio,level,points_balance,verified_email,status,created_at,updated_at&order=created_at.desc&limit=200",
          token,
        );
        const rows = profilesRes.ok && Array.isArray(profilesRes.data) ? profilesRes.data : [];
        const rolesRes = await sbRestFetch<Array<Record<string, unknown>>>(
          sb,
          "/user_roles?select=user_id,role",
          token,
        );
        const roleMap = new Map<string, string[]>();
        if (rolesRes.ok && Array.isArray(rolesRes.data)) {
          for (const rr of rolesRes.data) {
            const uidKey = String(rr.user_id ?? "");
            const existing = roleMap.get(uidKey) ?? [];
            existing.push(String(rr.role ?? "FAN").toUpperCase());
            roleMap.set(uidKey, existing);
          }
        }
        return json(
          rows.map((r) => ({
            ...r,
            roles: roleMap.get(String(r.id ?? "")) ?? ["FAN"],
          })),
        );
      }

      if (
        (path === "/api/v1/admin/analytics" || path === "/api/v1/admin/overview") &&
        request.method === "GET"
      ) {
        const [profilesRes, predsRes, quizzesRes, rewardsRes] = await Promise.all([
          sbRestFetch<Array<Record<string, unknown>>>(
            sb,
            "/profiles?select=id,created_at,points_balance,status&limit=500",
            token,
          ),
          sbRestFetch<Array<Record<string, unknown>>>(
            sb,
            "/predictions?select=id,status,points_awarded,created_at&limit=1000",
            token,
          ),
          sbRestFetch<Array<Record<string, unknown>>>(
            sb,
            "/quiz_attempts?select=id,score,completed_at&limit=1000",
            token,
          ),
          sbRestFetch<Array<Record<string, unknown>>>(
            sb,
            "/points_transactions?select=id,tx_type,points_delta,created_at&limit=1000",
            token,
          ),
        ]);
        const profiles = profilesRes.ok && Array.isArray(profilesRes.data) ? profilesRes.data : [];
        const preds = predsRes.ok && Array.isArray(predsRes.data) ? predsRes.data : [];
        const quizzes = quizzesRes.ok && Array.isArray(quizzesRes.data) ? quizzesRes.data : [];
        const txs = rewardsRes.ok && Array.isArray(rewardsRes.data) ? rewardsRes.data : [];
        const todayIso = new Date().toISOString().slice(0, 10);
        const weekAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
        const resolvedPreds = preds.filter(
          (p) => p.status === "CORRECT" || p.status === "ADJACENT" || p.status === "INCORRECT",
        );
        const correctPreds = preds.filter((p) => p.status === "CORRECT");
        return json({
          total_users: profiles.length,
          new_users_today: profiles.filter((p) => String(p.created_at ?? "").startsWith(todayIso))
            .length,
          new_users_week: profiles.filter((p) => {
            const ts = Date.parse(String(p.created_at ?? ""));
            return Number.isFinite(ts) && ts >= weekAgoMs;
          }).length,
          total_predictions: preds.length,
          resolved_predictions: resolvedPreds.length,
          prediction_accuracy:
            resolvedPreds.length > 0
              ? Math.round((correctPreds.length / resolvedPreds.length) * 100)
              : null,
          quiz_attempts: quizzes.length,
          rewards_redeemed: txs.filter((t) => String(t.tx_type ?? "").includes("REDEEM")).length,
          active_demo_sessions: demoSessions.size,
          timestamp: new Date().toISOString(),
        });
      }
    }

    // Sandbox System Overview for Admin Demo Console (never exposes secrets)
    if (path === "/api/admin/system-overview" && request.method === "GET") {
      const merged = await buildMergedServicesHealth();
      return json({
        active_demo_sessions: demoSessions.size,
        services: merged.services,
        voice_cache_entries: voiceCache.size,
        timestamp: new Date().toISOString(),
      });
    }

    // Current user profile, dashboard & preferences (real Supabase PostgreSQL via RLS)
    if (
      (path === "/api/v1/users/me" ||
        path === "/api/v1/users/me/dashboard" ||
        path === "/api/v1/users/me/preferences") &&
      (request.method === "GET" || request.method === "PATCH")
    ) {
      const sb = getSupabaseEnv();
      const token = getBearerToken(request);
      if (!token) {
        return json(
          { error: { code: "UNAUTHENTICATED", message: "Authentication required." } },
          401,
        );
      }
      if (!sb.url || !sb.anonKey) {
        return json(
          {
            error: { code: "SUPABASE_NOT_CONFIGURED", message: "Supabase Auth is not configured." },
          },
          503,
        );
      }
      const hasCookieSession = Boolean(parseCookies(request)[SESSION_COOKIE_NAME]);
      if (
        request.method === "PATCH" &&
        hasCookieSession &&
        !hasValidCsrfForCookieMutation(request)
      ) {
        return json(
          { error: { code: "FORBIDDEN", message: "Missing CSRF header for cookie mutation." } },
          403,
        );
      }

      const resolved = await resolveAuthenticatedUser(sb, token);
      if (!resolved.ok || !resolved.user || !resolved.sbUser) {
        return json(
          {
            error: {
              code: resolved.errorCode ?? "INVALID_SESSION",
              message: resolved.errorMessage ?? "Invalid or expired session.",
            },
          },
          resolved.status,
        );
      }
      const authUser = resolved.user;
      const uid = authUser.id;

      if (path === "/api/v1/users/me/preferences") {
        if (request.method === "GET") {
          const prefRes = await sbRestFetch<Array<Record<string, unknown>>>(
            sb,
            `/user_preferences?select=*&user_id=eq.${encodeURIComponent(uid)}&limit=1`,
            token,
          );
          return json(prefRes.ok && prefRes.data?.[0] ? prefRes.data[0] : {});
        }
        const body = await readJsonBody<Record<string, unknown>>(request);
        const allowedKeys = [
          "spoiler_enabled",
          "hide_live_scores",
          "hide_wickets",
          "hide_results",
          "hide_boundaries",
          "hide_summaries",
          "spoiler_delay_minutes",
          "commentary_style",
          "commentary_language",
          "explanation_level",
          "connectivity_mode",
          "timeline_delay_seconds",
          "quiet_mode",
        ];
        const patch: Record<string, unknown> = { user_id: uid };
        for (const key of allowedKeys) {
          if (body[key] !== undefined) patch[key] = body[key];
        }
        const upsertRes = await sbRestFetch<Array<Record<string, unknown>>>(
          sb,
          "/user_preferences?on_conflict=user_id",
          token,
          {
            method: "POST",
            headers: { Prefer: "resolution=merge-duplicates,return=representation" },
            body: JSON.stringify(patch),
          },
        );
        if (!upsertRes.ok) {
          return json(
            {
              error: {
                code: "PREFERENCES_SAVE_FAILED",
                message: upsertRes.errorText || "Unable to save preferences.",
              },
            },
            upsertRes.status >= 400 ? upsertRes.status : 400,
          );
        }
        return json(upsertRes.data?.[0] ?? patch);
      }

      if (path === "/api/v1/users/me" && request.method === "PATCH") {
        const body = await readJsonBody<{
          display_name?: string;
          username?: string;
          bio?: string;
          favourite_teams?: string[];
          favourite_players?: string[];
        }>(request);
        const nextDisplay = body.display_name?.trim();
        const nextUsername = body.username
          ? normalizeUsername(body.username, authUser.email)
          : undefined;
        const dbPatch: Record<string, unknown> = {};
        if (nextDisplay) {
          dbPatch["display_name"] = nextDisplay.slice(0, 80);
          dbPatch["avatar_initials"] = computeInitials(nextDisplay);
        }
        if (nextUsername) dbPatch["username"] = nextUsername;
        if (body.bio !== undefined) dbPatch["bio"] = String(body.bio).slice(0, 300);
        if (Array.isArray(body.favourite_teams)) dbPatch["favourite_teams"] = body.favourite_teams;
        if (Array.isArray(body.favourite_players)) {
          dbPatch["favourite_players"] = body.favourite_players;
        }

        // Update PostgreSQL public.profiles under RLS
        const profPatchRes = await sbRestFetch<Array<Record<string, unknown>>>(
          sb,
          `/profiles?id=eq.${encodeURIComponent(uid)}`,
          token,
          {
            method: "PATCH",
            headers: { Prefer: "return=representation" },
            body: JSON.stringify(dbPatch),
          },
        );
        if (!profPatchRes.ok && (profPatchRes.code === "23505" || profPatchRes.status === 409)) {
          return json(
            {
              error: {
                code: "USERNAME_EXISTS",
                message: `Username "@${nextUsername}" is already taken. Please choose another.`,
              },
            },
            409,
          );
        }

        // Also sync Supabase Auth user_metadata
        const metaSync = await fetchJsonSafe(`${sb.url}/auth/v1/user`, {
          method: "PUT",
          headers: {
            apikey: sb.anonKey,
            authorization: `Bearer ${token}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            data: {
              ...(nextDisplay ? { display_name: nextDisplay, full_name: nextDisplay } : {}),
              ...(nextUsername ? { username: nextUsername } : {}),
              ...(body.bio !== undefined ? { bio: String(body.bio).slice(0, 300) } : {}),
              ...(Array.isArray(body.favourite_teams)
                ? { favourite_teams: body.favourite_teams }
                : {}),
              ...(Array.isArray(body.favourite_players)
                ? { favourite_players: body.favourite_players }
                : {}),
            },
          }),
        });
        if (!metaSync.ok) {
          return json(
            { error: { code: "PROFILE_UPDATE_FAILED", message: "Unable to save profile." } },
            metaSync.status >= 400 ? metaSync.status : 400,
          );
        }

        if (profPatchRes.ok && profPatchRes.data?.[0]) {
          return json(
            mapProfileRowToAuthUser(profPatchRes.data[0], metaSync.data, resolved.roles ?? ["FAN"]),
          );
        }
        return json({
          ...mapSupabaseUserPayload(metaSync.data),
          roles: resolved.roles ?? ["FAN"],
          points_balance: authUser.points_balance,
        });
      }

      if (path === "/api/v1/users/me") {
        return json(authUser);
      }

      // Full real-time PostgreSQL dashboard scoped to auth.uid() via RLS
      const [
        predsRes,
        attemptsRes,
        quizzesRes,
        txRes,
        notifsRes,
        achCatalogRes,
        userAchRes,
        actRes,
        lbRes,
      ] = await Promise.all([
        sbRestFetch<Array<Record<string, unknown>>>(
          sb,
          `/predictions?select=*&user_id=eq.${encodeURIComponent(uid)}&order=submitted_at.desc`,
          token,
        ),
        sbRestFetch<Array<Record<string, unknown>>>(
          sb,
          `/quiz_attempts?select=*&user_id=eq.${encodeURIComponent(uid)}&order=completed_at.desc`,
          token,
        ),
        sbRestFetch<Array<Record<string, unknown>>>(sb, "/quizzes?select=id,title,category", token),
        sbRestFetch<Array<Record<string, unknown>>>(
          sb,
          `/points_transactions?select=*&user_id=eq.${encodeURIComponent(uid)}&order=created_at.desc`,
          token,
        ),
        sbRestFetch<Array<Record<string, unknown>>>(
          sb,
          `/notifications?select=*&or=(user_id.eq.${encodeURIComponent(uid)},user_id.is.null)&order=created_at.desc&limit=50`,
          token,
        ),
        sbRestFetch<Array<Record<string, unknown>>>(sb, "/achievements?select=*", token),
        sbRestFetch<Array<Record<string, unknown>>>(
          sb,
          `/user_achievements?select=*&user_id=eq.${encodeURIComponent(uid)}`,
          token,
        ),
        sbRestFetch<Array<Record<string, unknown>>>(
          sb,
          `/user_activities?select=*&user_id=eq.${encodeURIComponent(uid)}&order=created_at.desc&limit=40`,
          token,
        ),
        sbRestFetch<Array<Record<string, unknown>>>(sb, "/rpc/get_leaderboard", token, {
          method: "POST",
          body: JSON.stringify({ p_limit: 100 }),
        }),
      ]);

      const quizMap = new Map<string, { title: string; category: string }>();
      if (quizzesRes.ok && Array.isArray(quizzesRes.data)) {
        for (const q of quizzesRes.data) {
          quizMap.set(String(q["id"]), {
            title: String(q["title"] ?? "Quiz"),
            category: String(q["category"] ?? "quiz"),
          });
        }
      }

      const rawPredictions = predsRes.ok && Array.isArray(predsRes.data) ? predsRes.data : [];
      const predictions = rawPredictions.map((p) => ({
        id: String(p["id"]),
        matchId: String(p["match_id"]),
        matchLabel: "HBH vs CPC",
        over: Number(p["over_number"] ?? 1),
        bucket: String(p["predicted_bucket"] ?? "6-10"),
        locked: Boolean(p["locked"] ?? true),
        status: String(p["status"] ?? "LOCKED"),
        ...(p["actual_runs"] !== null && p["actual_runs"] !== undefined
          ? { actualRuns: Number(p["actual_runs"]) }
          : {}),
        ...(p["actual_bucket"] ? { actualBucket: String(p["actual_bucket"]) } : {}),
        ...(p["points_awarded"] !== null && p["points_awarded"] !== undefined
          ? { pointsAwarded: Number(p["points_awarded"]) }
          : {}),
        submittedAt: String(p["submitted_at"] ?? new Date().toISOString()),
      }));

      const rawAttempts = attemptsRes.ok && Array.isArray(attemptsRes.data) ? attemptsRes.data : [];
      const quizAttempts = rawAttempts.map((a) => {
        const meta = quizMap.get(String(a["quiz_id"]));
        return {
          id: String(a["id"]),
          quiz_id: String(a["quiz_id"]),
          title: meta?.title ?? String(a["quiz_id"]),
          category: meta?.category ?? "quiz",
          score: Number(a["score"] ?? 0),
          correct_count: Number(a["correct_count"] ?? 0),
          total_questions: Number(a["total_questions"] ?? 0),
          completed_at: String(a["completed_at"] ?? new Date().toISOString()),
        };
      });

      const rawTxs = txRes.ok && Array.isArray(txRes.data) ? txRes.data : [];
      const transactions = rawTxs.map((t) => ({
        id: String(t["id"]),
        userId: String(t["user_id"]),
        username: authUser.username,
        ...(t["reward_id"] ? { rewardId: String(t["reward_id"]) } : {}),
        rewardName: String(t["reason"] ?? "XP Transaction"),
        type: t["tx_type"] === "redeem" ? "redeem" : "earn",
        points: Number(t["points"] ?? 0),
        date: String(t["created_at"] ?? new Date().toISOString()).slice(0, 10),
        verificationStatus: String(t["verification_status"] ?? "verified"),
        ...(t["admin_notes"] ? { notes: String(t["admin_notes"]) } : {}),
      }));

      const rawNotifs = notifsRes.ok && Array.isArray(notifsRes.data) ? notifsRes.data : [];
      const notifications = rawNotifs.map((n) => ({
        id: String(n["id"]),
        category: String(n["category"] ?? "match"),
        title: String(n["title"] ?? "Update"),
        body: String(n["body"] ?? ""),
        spoilerBody: String(n["spoiler_body"] ?? "Hidden by Spoiler Shield"),
        read: Boolean(n["is_read"]),
        timestamp: String(n["created_at"] ?? new Date().toISOString()),
        ...(n["match_id"] ? { matchId: String(n["match_id"]) } : {}),
      }));

      const userAchMap = new Map<string, { progress: number; unlocked_at: string | null }>();
      if (userAchRes.ok && Array.isArray(userAchRes.data)) {
        for (const ua of userAchRes.data) {
          userAchMap.set(String(ua["achievement_id"]), {
            progress: Number(ua["progress"] ?? 0),
            unlocked_at: (ua["unlocked_at"] ?? null) as string | null,
          });
        }
      }
      const rawCatalog =
        achCatalogRes.ok && Array.isArray(achCatalogRes.data) ? achCatalogRes.data : [];
      const settledPredictions = rawPredictions.filter(
        (p) => p["settled_at"] !== null && p["settled_at"] !== undefined,
      );
      const correctPredictions = settledPredictions.filter((p) => p["status"] === "CORRECT");
      const predictionPoints = rawPredictions.reduce(
        (sum, p) => sum + Number(p["points_awarded"] ?? 0),
        0,
      );
      const quizXp = rawAttempts.reduce((sum, a) => sum + Number(a["score"] ?? 0), 0);
      const redeemedTxs = rawTxs.filter(
        (t) => t["tx_type"] === "redeem" && t["verification_status"] !== "rejected",
      );

      const achievements = rawCatalog.map((a) => {
        const ua = userAchMap.get(String(a["id"]));
        const code = String(a["code"] ?? "");
        const target = Math.max(1, Number(a["target"] ?? 1));
        let computedProgress = ua?.progress ?? 0;
        if (code === "first_prediction")
          computedProgress = Math.max(computedProgress, rawPredictions.length);
        if (code === "quiz_champion") {
          const perfectQuiz = rawAttempts.some(
            (at) =>
              Number(at["total_questions"] ?? 0) > 0 &&
              Number(at["correct_count"] ?? 0) >= Number(at["total_questions"]),
          );
          if (perfectQuiz) computedProgress = Math.max(computedProgress, 1);
        }
        const unlocked =
          Boolean(ua?.unlocked_at) || (ua !== undefined && computedProgress >= target);
        return {
          id: String(a["id"]),
          code,
          name: String(a["name"] ?? ""),
          description: String(a["description"] ?? ""),
          icon_key: String(a["icon_key"] ?? "award"),
          progress: Math.min(target, computedProgress),
          target,
          unlocked,
          unlocked_at: ua?.unlocked_at ?? null,
        };
      });

      const rawActivities = actRes.ok && Array.isArray(actRes.data) ? actRes.data : [];
      const activities = rawActivities.map((act) => ({
        id: String(act["id"]),
        type: String(act["activity_type"] ?? "account"),
        title: String(act["title"] ?? "Activity"),
        detail: String(act["detail"] ?? ""),
        xp_delta: Number(act["xp_delta"] ?? 0),
        timestamp: String(act["created_at"] ?? new Date().toISOString()),
      }));

      let leaderboardRank: number | null = null;
      if (lbRes.ok && Array.isArray(lbRes.data)) {
        const meRow = lbRes.data.find((r) => String(r["user_id"]) === uid);
        if (meRow && Number(meRow["rank"]) > 0) leaderboardRank = Number(meRow["rank"]);
      }

      const authExtra = authUser as Record<string, unknown>;
      const totalEarned = Number(authExtra["total_earned"] ?? authUser.points_balance ?? 0);
      const totalRedeemed = Number(authExtra["total_redeemed"] ?? 0);
      const totalXp = Number(authUser.points_balance ?? 0);
      const accuracyPct =
        settledPredictions.length > 0
          ? Math.round((correctPredictions.length / settledPredictions.length) * 1000) / 10
          : null;

      const schemaNotice =
        actRes.status === 404 || lbRes.status === 404
          ? "Apply backend/app/database/migrations/004_supabase_auth_sync_and_rls.sql in Supabase SQL Editor to enable atomic XP/reward RPCs, activity timelines, and auto-profile triggers."
          : undefined;

      return json({
        user: authUser,
        profile: authUser,
        xp_points: totalXp,
        leaderboard_rank: leaderboardRank,
        stats: {
          total_xp: totalXp,
          leaderboard_rank: leaderboardRank,
          predictions_count: rawPredictions.length,
          settled_predictions_count: settledPredictions.length,
          correct_predictions: correctPredictions.length,
          prediction_accuracy: accuracyPct,
          prediction_points: predictionPoints,
          quiz_attempts_count: rawAttempts.length,
          quiz_xp: quizXp,
          goodies_collected: redeemedTxs.length,
          rewards_unlocked: redeemedTxs.length,
          achievements_unlocked: achievements.filter((a) => a.unlocked).length,
          total_earned: totalEarned,
          total_redeemed: totalRedeemed,
          unread_notifications: notifications.filter((n) => !n.read).length,
        },
        predictions,
        quiz_attempts: quizAttempts,
        transactions,
        notifications,
        achievements,
        activities,
        ...(schemaNotice ? { schema_notice: schemaNotice } : {}),
      });
    }

    // Authenticated Predictions (persisted in Supabase PostgreSQL via RLS / RPC)
    if (
      (path === "/api/v1/predictions" ||
        path === "/api/v1/predictions/me" ||
        path === "/api/v1/predictions/settle") &&
      (request.method === "GET" || request.method === "POST")
    ) {
      const sb = getSupabaseEnv();
      const token = getBearerToken(request);
      if (!sb.url || !sb.anonKey) {
        return json(
          { error: { code: "SUPABASE_NOT_CONFIGURED", message: "Supabase not configured." } },
          503,
        );
      }
      if (!token) {
        return json(
          { error: { code: "UNAUTHENTICATED", message: "Sign in to save predictions." } },
          401,
        );
      }
      const resolved = await resolveAuthenticatedUser(sb, token);
      if (!resolved.ok || !resolved.user) {
        return json({ error: { code: "INVALID_SESSION", message: "Session expired." } }, 401);
      }
      const uid = resolved.user.id;
      if (path === "/api/v1/predictions/me" && request.method === "GET") {
        const res = await sbRestFetch<Array<Record<string, unknown>>>(
          sb,
          `/predictions?select=*&user_id=eq.${encodeURIComponent(uid)}&order=submitted_at.desc`,
          token,
        );
        return json(res.ok && Array.isArray(res.data) ? res.data : []);
      }
      if (request.method === "POST") {
        const hasCookieSession = Boolean(parseCookies(request)[SESSION_COOKIE_NAME]);
        if (hasCookieSession && !hasValidCsrfForCookieMutation(request)) {
          return json({ error: { code: "FORBIDDEN", message: "Missing CSRF header." } }, 403);
        }
        const body = await readJsonBody<{
          match_id?: string;
          over_number?: number;
          bucket?: string;
          actual_runs?: number;
        }>(request);
        const overNumber = Number(body.over_number);
        const bucket = String(body.bucket ?? "");
        if (
          !Number.isInteger(overNumber) ||
          overNumber < 1 ||
          !["0-5", "6-10", "11+"].includes(bucket)
        ) {
          return json(
            {
              error: {
                code: "VALIDATION_ERROR",
                message: "Valid over number and bucket are required.",
              },
            },
            400,
          );
        }
        const rpcPayload: Record<string, unknown> = {
          p_match_ref: String(body.match_id ?? "m1"),
          p_over_number: overNumber,
          p_bucket: bucket,
          ...(typeof body.actual_runs === "number"
            ? { p_actual_runs: Math.max(0, Math.round(body.actual_runs)) }
            : {}),
        };
        const rpc = await sbRestFetch<Record<string, unknown>>(
          sb,
          "/rpc/submit_and_settle_prediction",
          token,
          { method: "POST", body: JSON.stringify(rpcPayload) },
        );
        if (rpc.ok && rpc.data) {
          return json(rpc.data, path.endsWith("/settle") ? 200 : 201);
        }
        if (path.endsWith("/settle")) {
          return json(
            {
              error: {
                code: "MIGRATION_REQUIRED",
                message:
                  "Run 004_supabase_auth_sync_and_rls.sql in Supabase SQL Editor to enable atomic prediction settlement.",
              },
            },
            503,
          );
        }
        const matchId = await resolveDefaultMatchUuid(sb, token, body.match_id);
        if (!matchId) {
          return json(
            {
              error: {
                code: "MATCH_NOT_FOUND",
                message:
                  "No active match found in Supabase. Run migration 004_supabase_auth_sync_and_rls.sql to seed demo match m1.",
              },
            },
            404,
          );
        }
        const insertRes = await sbRestFetch<Array<Record<string, unknown>>>(
          sb,
          "/predictions",
          token,
          {
            method: "POST",
            headers: { Prefer: "return=representation" },
            body: JSON.stringify({
              user_id: uid,
              match_id: matchId,
              over_number: overNumber,
              predicted_bucket: bucket,
              locked: true,
              status: "LOCKED",
            }),
          },
        );
        if (insertRes.ok && insertRes.data?.[0]) return json(insertRes.data[0], 201);
        if (insertRes.code === "23505" || insertRes.status === 409) {
          return json(
            {
              error: {
                code: "DUPLICATE_PREDICTION",
                message: `Prediction already locked for over ${overNumber}.`,
              },
            },
            409,
          );
        }
        return json(
          {
            error: {
              code: "PREDICTION_SAVE_FAILED",
              message: insertRes.errorText || "Unable to save prediction.",
            },
          },
          400,
        );
      }
    }

    // Quizzes & Quiz Attempts (persisted atomically via RPC)
    if (path === "/api/v1/quizzes" && request.method === "GET") {
      const sb = getSupabaseEnv();
      if (!sb.url || !sb.anonKey) return json([]);
      const res = await sbRestFetch<Array<Record<string, unknown>>>(
        sb,
        "/quizzes?select=*",
        getBearerToken(request),
      );
      return json(res.ok && Array.isArray(res.data) ? res.data : []);
    }
    const quizAttemptMatch = path.match(/^\/api\/v1\/quizzes\/([^/]+)\/attempt$/);
    if (quizAttemptMatch && request.method === "POST") {
      const sb = getSupabaseEnv();
      const token = getBearerToken(request);
      if (!sb.url || !sb.anonKey)
        return json(
          { error: { code: "SUPABASE_NOT_CONFIGURED", message: "Supabase not configured." } },
          503,
        );
      if (!token)
        return json(
          { error: { code: "UNAUTHENTICATED", message: "Sign in to save quiz history." } },
          401,
        );
      const hasCookieSession = Boolean(parseCookies(request)[SESSION_COOKIE_NAME]);
      if (hasCookieSession && !hasValidCsrfForCookieMutation(request)) {
        return json({ error: { code: "FORBIDDEN", message: "Missing CSRF header." } }, 403);
      }
      const quizRef = decodeURIComponent(quizAttemptMatch[1]!);
      const body = await readJsonBody<{
        score?: number;
        correct_count?: number;
        total_questions?: number;
      }>(request);
      const rpc = await sbRestFetch<Record<string, unknown>>(
        sb,
        "/rpc/submit_user_quiz_attempt",
        token,
        {
          method: "POST",
          body: JSON.stringify({
            p_quiz_ref: quizRef,
            p_score: Number(body.score ?? 0),
            p_correct_count: Number(body.correct_count ?? 0),
            p_total_questions: Math.max(1, Number(body.total_questions ?? 1)),
          }),
        },
      );
      if (rpc.ok && rpc.data) return json(rpc.data, 201);
      if ((rpc.errorText || "").includes("ALREADY_COMPLETED")) {
        return json(
          {
            error: { code: "ALREADY_COMPLETED", message: "You have already completed this quiz." },
          },
          409,
        );
      }
      if (rpc.status === 404) {
        return json(
          {
            error: {
              code: "MIGRATION_REQUIRED",
              message:
                "Run 004_supabase_auth_sync_and_rls.sql in Supabase SQL Editor to enable atomic quiz XP recording.",
            },
          },
          503,
        );
      }
      return json(
        {
          error: {
            code: "QUIZ_SAVE_FAILED",
            message: rpc.errorText || "Unable to save quiz attempt.",
          },
        },
        400,
      );
    }

    // Polls & Votes
    if (path === "/api/v1/polls" && request.method === "GET") {
      const sb = getSupabaseEnv();
      if (!sb.url || !sb.anonKey) return json([]);
      const res = await sbRestFetch<Array<Record<string, unknown>>>(
        sb,
        "/polls?select=*,poll_options(*)",
        getBearerToken(request),
      );
      return json(res.ok && Array.isArray(res.data) ? res.data : []);
    }
    const pollVoteMatch = path.match(/^\/api\/v1\/polls\/([^/]+)\/vote$/);
    if (pollVoteMatch && request.method === "POST") {
      const sb = getSupabaseEnv();
      const token = getBearerToken(request);
      if (!sb.url || !sb.anonKey)
        return json(
          { error: { code: "SUPABASE_NOT_CONFIGURED", message: "Supabase not configured." } },
          503,
        );
      if (!token)
        return json(
          { error: { code: "UNAUTHENTICATED", message: "Sign in to record poll votes." } },
          401,
        );
      const hasCookieSession = Boolean(parseCookies(request)[SESSION_COOKIE_NAME]);
      if (hasCookieSession && !hasValidCsrfForCookieMutation(request)) {
        return json({ error: { code: "FORBIDDEN", message: "Missing CSRF header." } }, 403);
      }
      const resolved = await resolveAuthenticatedUser(sb, token);
      if (!resolved.ok || !resolved.user)
        return json({ error: { code: "INVALID_SESSION", message: "Session expired." } }, 401);
      const pollId = decodeURIComponent(pollVoteMatch[1]!);
      const body = await readJsonBody<{ option_id?: string }>(request);
      if (
        !body.option_id ||
        !/^[0-9a-f-]{36}$/i.test(pollId) ||
        !/^[0-9a-f-]{36}$/i.test(body.option_id)
      ) {
        return json(
          {
            error: { code: "DEMO_POLL", message: "Poll vote recorded locally for demo poll." },
            local_only: true,
          },
          200,
        );
      }
      const ins = await sbRestFetch<Array<Record<string, unknown>>>(sb, "/poll_votes", token, {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          poll_id: pollId,
          option_id: body.option_id,
          user_id: resolved.user.id,
        }),
      });
      if (ins.ok) return json(ins.data?.[0] ?? { ok: true }, 201);
      if (ins.code === "23505" || ins.status === 409) {
        return json(
          { error: { code: "ALREADY_VOTED", message: "You have already voted in this poll." } },
          409,
        );
      }
      return json(
        { error: { code: "POLL_VOTE_FAILED", message: ins.errorText || "Unable to save vote." } },
        400,
      );
    }

    // Rewards Catalog, Transactions & Atomic Redemption
    if (path === "/api/v1/rewards" && request.method === "GET") {
      const sb = getSupabaseEnv();
      if (!sb.url || !sb.anonKey) return json([]);
      const res = await sbRestFetch<Array<Record<string, unknown>>>(
        sb,
        "/reward_catalog?select=*&is_active=eq.true",
        getBearerToken(request),
      );
      return json(res.ok && Array.isArray(res.data) ? res.data : []);
    }
    if (path === "/api/v1/rewards/transactions/me" && request.method === "GET") {
      const sb = getSupabaseEnv();
      const token = getBearerToken(request);
      if (!token || !sb.url || !sb.anonKey)
        return json(
          { error: { code: "UNAUTHENTICATED", message: "Authentication required." } },
          401,
        );
      const resolved = await resolveAuthenticatedUser(sb, token);
      if (!resolved.ok || !resolved.user)
        return json({ error: { code: "INVALID_SESSION", message: "Session expired." } }, 401);
      const res = await sbRestFetch<Array<Record<string, unknown>>>(
        sb,
        `/points_transactions?select=*&user_id=eq.${encodeURIComponent(resolved.user.id)}&order=created_at.desc`,
        token,
      );
      return json(res.ok && Array.isArray(res.data) ? res.data : []);
    }
    if (path === "/api/v1/rewards/redeem" && request.method === "POST") {
      const sb = getSupabaseEnv();
      const token = getBearerToken(request);
      if (!sb.url || !sb.anonKey)
        return json(
          { error: { code: "SUPABASE_NOT_CONFIGURED", message: "Supabase not configured." } },
          503,
        );
      if (!token)
        return json(
          { error: { code: "UNAUTHENTICATED", message: "Sign in to claim rewards." } },
          401,
        );
      const hasCookieSession = Boolean(parseCookies(request)[SESSION_COOKIE_NAME]);
      if (hasCookieSession && !hasValidCsrfForCookieMutation(request)) {
        return json({ error: { code: "FORBIDDEN", message: "Missing CSRF header." } }, 403);
      }
      const body = await readJsonBody<{ reward_id?: string; idempotency_key?: string }>(request);
      const idemKey =
        request.headers.get("x-idempotency-key") ||
        (typeof body.idempotency_key === "string" ? body.idempotency_key : null);
      const rpc = await sbRestFetch<Record<string, unknown>>(sb, "/rpc/redeem_user_reward", token, {
        method: "POST",
        body: JSON.stringify({
          p_reward_ref: String(body.reward_id ?? ""),
          p_idempotency_key: idemKey,
        }),
      });
      if (rpc.ok && rpc.data) return json(rpc.data, 200);
      const msg = rpc.errorText || "Unable to redeem reward.";
      if (msg.includes("INSUFFICIENT_POINTS"))
        return json(
          {
            error: {
              code: "INSUFFICIENT_POINTS",
              message: "Insufficient points balance for this reward.",
            },
          },
          400,
        );
      if (msg.includes("ALREADY_REDEEMED"))
        return json(
          {
            error: { code: "ALREADY_REDEEMED", message: "You have already redeemed this reward." },
          },
          409,
        );
      if (msg.includes("OUT_OF_STOCK"))
        return json(
          { error: { code: "OUT_OF_STOCK", message: "This reward is out of stock." } },
          409,
        );
      if (rpc.status === 404) {
        return json(
          {
            error: {
              code: "MIGRATION_REQUIRED",
              message:
                "Run 004_supabase_auth_sync_and_rls.sql in Supabase SQL Editor to enable atomic reward redemptions.",
            },
          },
          503,
        );
      }
      return json({ error: { code: "REDEEM_FAILED", message: msg } }, 400);
    }

    // Notifications (RLS scoped)
    if (path === "/api/v1/notifications" && request.method === "GET") {
      const sb = getSupabaseEnv();
      const token = getBearerToken(request);
      if (!token || !sb.url || !sb.anonKey)
        return json(
          { error: { code: "UNAUTHENTICATED", message: "Authentication required." } },
          401,
        );
      const resolved = await resolveAuthenticatedUser(sb, token);
      if (!resolved.ok || !resolved.user)
        return json({ error: { code: "INVALID_SESSION", message: "Session expired." } }, 401);
      const res = await sbRestFetch<Array<Record<string, unknown>>>(
        sb,
        `/notifications?select=*&or=(user_id.eq.${encodeURIComponent(resolved.user.id)},user_id.is.null)&order=created_at.desc&limit=50`,
        token,
      );
      return json(res.ok && Array.isArray(res.data) ? res.data : []);
    }
    const notifReadMatch = path.match(/^\/api\/v1\/notifications\/([^/]+)\/read$/);
    if (notifReadMatch && request.method === "POST") {
      const sb = getSupabaseEnv();
      const token = getBearerToken(request);
      if (!token || !sb.url || !sb.anonKey)
        return json(
          { error: { code: "UNAUTHENTICATED", message: "Authentication required." } },
          401,
        );
      const notifId = decodeURIComponent(notifReadMatch[1]!);
      if (!/^[0-9a-f-]{36}$/i.test(notifId)) return json({ ok: true, message: "Marked read." });
      await sbRestFetch(sb, `/notifications?id=eq.${encodeURIComponent(notifId)}`, token, {
        method: "PATCH",
        body: JSON.stringify({ is_read: true }),
      });
      return json({ ok: true, message: "Marked read." });
    }
    const notifDelMatch = path.match(/^\/api\/v1\/notifications\/([^/]+)$/);
    if (notifDelMatch && request.method === "DELETE") {
      const sb = getSupabaseEnv();
      const token = getBearerToken(request);
      if (!token || !sb.url || !sb.anonKey)
        return json(
          { error: { code: "UNAUTHENTICATED", message: "Authentication required." } },
          401,
        );
      const notifId = decodeURIComponent(notifDelMatch[1]!);
      if (/^[0-9a-f-]{36}$/i.test(notifId)) {
        await sbRestFetch(sb, `/notifications?id=eq.${encodeURIComponent(notifId)}`, token, {
          method: "DELETE",
        });
      }
      return json({ ok: true });
    }

    // Public Leaderboard (non-PII rankings from Supabase PostgreSQL RPC)
    if (path === "/api/v1/leaderboard" && request.method === "GET") {
      const sb = getSupabaseEnv();
      if (!sb.url || !sb.anonKey) return json([]);
      const url = new URL(request.url);
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? 50) || 50));
      const rpc = await sbRestFetch<Array<Record<string, unknown>>>(
        sb,
        "/rpc/get_leaderboard",
        null,
        {
          method: "POST",
          body: JSON.stringify({ p_limit: limit }),
        },
      );
      return json(rpc.ok && Array.isArray(rpc.data) ? rpc.data : []);
    }

    return json(
      {
        error: {
          code: "NOT_FOUND",
          message: `Endpoint ${path} is not handled by the Node SSR gateway. Configure VITE_API_URL to route directly to FastAPI.`,
        },
      },
      404,
    );
  } catch (err) {
    console.error(
      "[KRIKBUZZ API] Unexpected handler error:",
      err instanceof Error ? err.message : err,
    );
    return json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "An unexpected server error occurred while processing the API request.",
        },
      },
      500,
    );
  }
}
