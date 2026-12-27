/**
 * Centralized typed HTTP client for the KRIKBUZZ LIVE FastAPI backend.
 *
 * Security notes:
 * - Reads only public `VITE_API_URL` (no secrets ever enter browser bundles).
 * - Holds Bearer access token strictly in JS memory (never localStorage/sessionStorage).
 * - Never fabricates mock responses when a configured backend fails.
 */

const rawBaseUrl =
  (import.meta.env["VITE_API_BASE_URL"] as string | undefined) ??
  (import.meta.env["VITE_API_URL"] as string | undefined) ??
  "";
export const API_BASE_URL = rawBaseUrl.replace(/\/+$/, "");

const rawWsUrl =
  (import.meta.env["VITE_WS_BASE_URL"] as string | undefined) ??
  (import.meta.env["VITE_WS_URL"] as string | undefined) ??
  "";
export const WS_BASE_URL = rawWsUrl
  ? rawWsUrl.replace(/\/+$/, "")
  : API_BASE_URL
    ? API_BASE_URL.replace(/^http/i, "ws")
    : "";

export function isBackendConfigured(): boolean {
  return API_BASE_URL.length > 0;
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
}

export async function executeRequest<T>(
  url: string,
  options: RequestOptions = {},
  includeCredentials = false,
): Promise<T> {
  const { body, timeoutMs, idempotencyKey, headers: rawHeaders, ...fetchInit } = options;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs ?? 12_000);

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

  try {
    const res = await fetch(url, {
      ...fetchInit,
      headers,
      signal: controller.signal,
      ...(includeCredentials ? { credentials: "include" } : {}),
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

    const contentType = res.headers.get("content-type") ?? "";
    const isJson = contentType.includes("application/json");
    const payload = isJson ? ((await res.json()) as unknown) : await res.text();

    if (!res.ok) {
      let message = `Request failed (${res.status})`;
      let code = "HTTP_ERROR";
      if (isJson && payload && typeof payload === "object") {
        const errObj = payload as { error?: { code?: string; message?: string }; detail?: string };
        if (errObj.error?.message) {
          message = errObj.error.message;
          code = errObj.error.code ?? code;
        } else if (typeof errObj.detail === "string") {
          message = errObj.detail;
        }
      }
      throw new ApiError(message, res.status, code);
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
  } finally {
    clearTimeout(timeout);
  }
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!isBackendConfigured()) {
    throw new ApiError(
      "Backend API is not configured. Set VITE_API_URL to connect to the FastAPI server.",
      0,
      "BACKEND_NOT_CONFIGURED",
    );
  }
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return executeRequest<T>(`${API_BASE_URL}${normalizedPath}`, options, false);
}

/**
 * Calls external FastAPI if VITE_API_URL is configured; otherwise calls the
 * same-origin Node SSR `/api/*` gateway (which works out-of-the-box on port 3000).
 */
export async function gatewayRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (isBackendConfigured()) {
    return executeRequest<T>(`${API_BASE_URL}${normalizedPath}`, options, false);
  }
  return executeRequest<T>(normalizedPath, options, true);
}
