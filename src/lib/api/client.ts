/**
 * Centralized typed HTTP client for the KRIKBUZZ LIVE FastAPI backend.
 *
 * Security notes:
 * - Reads only public `VITE_API_URL` (no secrets ever enter browser bundles).
 * - Holds Bearer access token strictly in JS memory (never localStorage/sessionStorage).
 * - Never fabricates mock responses when a configured backend fails.
 */

const rawBaseUrl = (
  (import.meta.env["VITE_API_BASE_URL"] as string | undefined) ??
  (import.meta.env["VITE_API_URL"] as string | undefined) ??
  ""
)
  .trim()
  .replace(/\/+$/, "");

function isPlaceholderUrl(raw: string): boolean {
  const lower = raw.toLowerCase();
  if (
    lower.includes("your-") ||
    lower.includes("your_") ||
    lower.includes("placeholder") ||
    lower.includes("example.com") ||
    lower.includes("your-project")
  ) {
    return true;
  }
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    if (
      host === "your-backend.onrender.com" ||
      host.startsWith("your-") ||
      host.includes("your-api") ||
      host.includes("your-fastapi") ||
      host.includes("your-backend")
    ) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

function normalizeApiBaseUrl(raw: string): string {
  if (!raw || raw === "/api" || raw.startsWith("/")) {
    return "";
  }
  if (isPlaceholderUrl(raw)) {
    return "";
  }
  // Ignore the legacy incompatible Node backend host so HTTP routes go through the
  // unified same-origin /api gateway (which connects to Supabase + KRIKBUZZ 2.0 FastAPI).
  try {
    const parsed = new URL(raw);
    if (parsed.hostname.toLowerCase() === "krikbuzz-backend.onrender.com") {
      return "";
    }
  } catch {
    return "";
  }
  return raw.replace(/\/api$/i, "").replace(/\/+$/, "");
}

export const API_BASE_URL = normalizeApiBaseUrl(rawBaseUrl);

const rawWsUrl = (
  (import.meta.env["VITE_WS_BASE_URL"] as string | undefined) ??
  (import.meta.env["VITE_WS_URL"] as string | undefined) ??
  ""
)
  .trim()
  .replace(/\/+$/, "");
export const WS_BASE_URL =
  rawWsUrl &&
  /^wss?:\/\//i.test(rawWsUrl) &&
  !/your-|your_|placeholder|example\.com/i.test(rawWsUrl)
    ? rawWsUrl
    : /^https?:\/\//i.test(API_BASE_URL)
      ? API_BASE_URL.replace(/^http/i, "ws")
      : "";

export function isBackendConfigured(): boolean {
  return API_BASE_URL.length > 0;
}

export function isWsConfigured(): boolean {
  return WS_BASE_URL.length > 0;
}

let inMemoryAccessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code = "API_ERROR") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  timeoutMs?: number;
  idempotencyKey?: string;
  includeCredentials?: boolean;
  skipAuthRefresh?: boolean;
}

type TokenRefresher = () => Promise<string | null>;
let registeredRefresher: TokenRefresher | null = null;
let inFlightRefresh: Promise<string | null> | null = null;

export function registerTokenRefresher(fn: TokenRefresher | null): void {
  registeredRefresher = fn;
}

function parseApiErrorPayload(
  payload: unknown,
  status: number,
  isJson: boolean,
): { message: string; code: string } {
  const message = `Request failed (${status})`;
  const code = "HTTP_ERROR";
  if (!isJson || !payload || typeof payload !== "object") {
    return { message, code };
  }
  const errObj = payload as {
    error?: { code?: string; message?: string };
    detail?: string | Array<{ msg?: string; loc?: Array<string | number> }>;
    message?: string;
  };
  if (errObj.error?.message) {
    return { message: errObj.error.message, code: errObj.error.code ?? code };
  }
  if (typeof errObj.detail === "string" && errObj.detail.trim()) {
    return { message: errObj.detail, code };
  }
  if (Array.isArray(errObj.detail) && errObj.detail.length > 0) {
    const formatted = errObj.detail
      .map((item) => {
        const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : undefined;
        return field ? `${String(field)}: ${item.msg ?? "invalid"}` : (item.msg ?? "Invalid input");
      })
      .join("; ");
    if (formatted) return { message: formatted, code: "VALIDATION_ERROR" };
  }
  if (typeof errObj.message === "string" && errObj.message.trim()) {
    return { message: errObj.message, code };
  }
  return { message, code };
}

export async function executeRequest<T>(
  url: string,
  options: RequestOptions = {},
  defaultIncludeCredentials = false,
): Promise<T> {
  const {
    body,
    timeoutMs,
    idempotencyKey,
    includeCredentials,
    skipAuthRefresh,
    headers: rawHeaders,
    ...fetchInit
  } = options;
  const shouldIncludeCreds = includeCredentials ?? defaultIncludeCredentials;

  const runFetch = async (): Promise<Response> => {
    const externalSignal = fetchInit.signal;
    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener("abort", onExternalAbort, { once: true });
      }
    }
    const timeout = setTimeout(() => controller.abort(), timeoutMs ?? 15_000);

    const headers = new Headers(rawHeaders);
    if (body !== undefined && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    if (inMemoryAccessToken && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${inMemoryAccessToken}`);
    }
    if (idempotencyKey) {
      headers.set("X-Idempotency-Key", idempotencyKey);
    }
    if (shouldIncludeCreds && !headers.has("X-Requested-With")) {
      headers.set("X-Requested-With", "XMLHttpRequest");
    }

    try {
      return await fetch(url, {
        ...fetchInit,
        headers,
        signal: controller.signal,
        ...(shouldIncludeCreds ? { credentials: "include" } : {}),
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    } finally {
      clearTimeout(timeout);
      externalSignal?.removeEventListener("abort", onExternalAbort);
    }
  };

  try {
    let res = await runFetch();

    const isAuthRoute = /\/api\/v1\/auth\/(login|register|refresh|session|callback|logout)/.test(
      url,
    );
    if (res.status === 401 && !skipAuthRefresh && !isAuthRoute && registeredRefresher) {
      if (!inFlightRefresh) {
        inFlightRefresh = registeredRefresher().finally(() => {
          inFlightRefresh = null;
        });
      }
      const nextToken = await inFlightRefresh;
      if (nextToken) {
        res = await runFetch();
      }
    }

    const contentType = res.headers.get("content-type") ?? "";
    const isJson = contentType.includes("application/json");
    const payload = isJson ? ((await res.json()) as unknown) : await res.text();

    if (!res.ok) {
      const parsed = parseApiErrorPayload(payload, res.status, isJson);
      throw new ApiError(parsed.message, res.status, parsed.code);
    }

    return payload as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new ApiError("Backend request timed out", 408, "TIMEOUT");
    }
    throw new ApiError(
      err instanceof Error ? err.message : "Network error while contacting backend",
      0,
      "NETWORK_ERROR",
    );
  }
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!isBackendConfigured()) {
    throw new ApiError(
      "Backend API is not configured. Set VITE_API_BASE_URL to connect to the FastAPI server.",
      0,
      "BACKEND_NOT_CONFIGURED",
    );
  }
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return executeRequest<T>(`${API_BASE_URL}${normalizedPath}`, options, false);
}

/**
 * Calls external FastAPI if VITE_API_BASE_URL is configured and reachable;
 * otherwise calls the same-origin Node SSR `/api/*` gateway (which works out-of-the-box on port 3000).
 */
export async function gatewayRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (isBackendConfigured()) {
    try {
      return await executeRequest<T>(`${API_BASE_URL}${normalizedPath}`, options, false);
    } catch (err) {
      if (err instanceof ApiError && err.code === "NETWORK_ERROR") {
        return executeRequest<T>(normalizedPath, options, true);
      }
      throw err;
    }
  }
  return executeRequest<T>(normalizedPath, options, true);
}
