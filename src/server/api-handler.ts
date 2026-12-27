import { GoogleGenAI } from "@google/genai";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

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

function extractGeminiKey(): string {
  const dot = readDotEnv();
  return firstValidKey([
    process.env.GEMINI_API_KEY,
    process.env.LLM_API_KEY,
    dot.GEMINI_API_KEY,
    dot.LLM_API_KEY,
  ]);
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

function buildServicesHealth() {
  const sb = getSupabaseEnv();
  const geminiKey = extractGeminiKey();
  const dbConfigured = isConfiguredValue(process.env.DATABASE_URL || "");
  const redisConfigured = isConfiguredValue(process.env.REDIS_URL || "");
  const cricketConfigured = isConfiguredValue(process.env.CRICKET_API_KEY || "");
  const videoUrl = (process.env.DEMO_VIDEO_URL || "").trim();
  const configuredModel = (process.env.LLM_MODEL || "").trim();
  const effectiveModel = isConfiguredValue(configuredModel) ? configuredModel : "gemini-helium";
  const allCoreOk = Boolean(sb.url && sb.anonKey && geminiKey);

  return {
    status: allCoreOk ? ("ok" as const) : ("degraded" as const),
    environment: process.env.NODE_ENV || "development",
    services: {
      database: {
        configured: dbConfigured,
        status: dbConfigured ? "configured" : "not_configured",
      },
      supabase_auth: {
        configured: Boolean(sb.url && sb.anonKey),
        status: sb.url && sb.anonKey ? "configured" : "not_configured",
      },
      redis: {
        configured: redisConfigured,
        status: redisConfigured ? "configured" : "not_configured",
      },
      cricket_provider: {
        configured: cricketConfigured,
        status: cricketConfigured ? "configured" : "not_configured",
      },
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

  const geminiKey = extractGeminiKey();
  let fallbackReason: string | undefined;
  if (geminiKey) {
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
    for (const apiVersion of apiVersions) {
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
          const sdkErr = err as { body?: string; message?: string; statusCode?: number };
          const detail = sdkErr?.body || sdkErr?.message || "Gemini request failed";
          fallbackReason = String(detail).replace(/\s+/g, " ").slice(0, 180);
          console.warn(
            `[KRIKBUZZ Voice] Gemini (${apiVersion ?? "v1"}/${modelName}) failed:`,
            fallbackReason,
          );
        }
      }
    }
  } else {
    fallbackReason = "GEMINI_API_KEY / LLM_API_KEY not configured";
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

async function handleSupabaseAuth(request: Request, subpath: string): Promise<Response> {
  const sb = getSupabaseEnv();
  if (!sb.url || !sb.anonKey) {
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

  const sbHeaders = {
    apikey: sb.anonKey,
    "content-type": "application/json",
  };

  const requestOrigin = resolveRequestOrigin(request);
  const authRedirect = requestOrigin ? `${requestOrigin}/auth` : undefined;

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
    const username = String(body.username ?? "").trim();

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
          username: username || email.split("@")[0],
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
            message: rawErr,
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

    return json(
      {
        ok: true,
        verification_required: verificationRequired,
        message: verificationRequired
          ? "Check your email inbox to confirm your account before signing in."
          : "Account created successfully.",
        ...(accessToken ? { access_token: accessToken, expires_in: expiresIn } : {}),
        ...(refreshToken ? { refresh_token: refreshToken } : {}),
        user: mapSupabaseUserPayload(sbUser),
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
            message: rawMsg,
          },
        },
        401,
      );
    }

    const sbUser = (data.user as Record<string, unknown> | undefined) ?? {};
    const expiresIn = Number(data.expires_in) || 3600;
    const refreshToken = typeof data.refresh_token === "string" ? data.refresh_token : null;
    return json(
      {
        access_token: data.access_token,
        refresh_token: refreshToken,
        token_type: "bearer",
        expires_in: expiresIn,
        user: mapSupabaseUserPayload(sbUser),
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

    // Health & Readiness
    if (path === "/api/health" && request.method === "GET") {
      return json({ status: "ok", timestamp: new Date().toISOString() });
    }
    if (path === "/api/health/services" && request.method === "GET") {
      return json(buildServicesHealth());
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

    // Production Admin RBAC guard (always fail closed unless valid admin JWT)
    if (path.startsWith("/api/v1/admin/")) {
      const token = getBearerToken(request);
      if (!token) {
        return json(
          { error: { code: "UNAUTHORIZED", message: "Admin authentication required." } },
          401,
        );
      }
      const roles = extractJwtRoles(token);
      if (!roles.some((r) => r === "ADMIN" || r === "SUPER_ADMIN" || r === "MODERATOR")) {
        return json(
          { error: { code: "FORBIDDEN", message: "Administrator privileges required." } },
          403,
        );
      }
    }

    // Sandbox System Overview for Admin Demo Console (never exposes secrets)
    if (path === "/api/admin/system-overview" && request.method === "GET") {
      return json({
        active_demo_sessions: demoSessions.size,
        services: buildServicesHealth().services,
        voice_cache_entries: voiceCache.size,
        timestamp: new Date().toISOString(),
      });
    }

    // Current user profile & dashboard when authenticated via Supabase
    if (
      (path === "/api/v1/users/me" || path === "/api/v1/users/me/dashboard") &&
      (request.method === "GET" || (path === "/api/v1/users/me" && request.method === "PATCH"))
    ) {
      const sb = getSupabaseEnv();
      const token = getBearerToken(request);
      if (!sb.url || !sb.anonKey) {
        return json(
          {
            error: { code: "SUPABASE_NOT_CONFIGURED", message: "Supabase Auth is not configured." },
          },
          503,
        );
      }
      if (!token) {
        return json(
          { error: { code: "UNAUTHENTICATED", message: "Authentication required." } },
          401,
        );
      }
      if (request.method === "PATCH") {
        const body = await readJsonBody<{
          display_name?: string;
          username?: string;
          bio?: string;
        }>(request);
        const upstream = await fetchJsonSafe(`${sb.url}/auth/v1/user`, {
          method: "PUT",
          headers: {
            apikey: sb.anonKey,
            authorization: `Bearer ${token}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            data: {
              ...(body.display_name
                ? { display_name: body.display_name, full_name: body.display_name }
                : {}),
              ...(body.username ? { username: body.username } : {}),
              ...(body.bio !== undefined ? { bio: body.bio } : {}),
            },
          }),
        });
        if (!upstream.ok) {
          return json(
            { error: { code: "PROFILE_UPDATE_FAILED", message: "Unable to save profile." } },
            upstream.status >= 400 ? upstream.status : 400,
          );
        }
        return json(mapSupabaseUserPayload(upstream.data));
      }
      const upstream = await fetchJsonSafe(`${sb.url}/auth/v1/user`, {
        headers: { apikey: sb.anonKey, authorization: `Bearer ${token}` },
      });
      if (upstream.networkError) {
        return json(
          {
            error: {
              code: "SUPABASE_UNREACHABLE",
              message: `Could not load authenticated dashboard: ${upstream.networkError}`,
            },
          },
          502,
        );
      }
      if (!upstream.ok) {
        return json(
          { error: { code: "INVALID_SESSION", message: "Invalid or expired session." } },
          401,
        );
      }
      const user = mapSupabaseUserPayload(upstream.data);
      if (path === "/api/v1/users/me") {
        return json(user);
      }
      return json({
        user,
        profile: user,
        xp_points: user.points_balance,
        leaderboard_rank: null,
        stats: {
          total_xp: user.points_balance,
          leaderboard_rank: null,
          predictions_count: 0,
          correct_predictions: 0,
          quiz_attempts_count: 0,
          rewards_redeemed_count: 0,
          unread_notifications: 0,
        },
        predictions: [],
        quiz_attempts: [],
        transactions: [],
        notifications: [],
      });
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
