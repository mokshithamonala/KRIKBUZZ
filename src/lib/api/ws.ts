/**
 * Resilient WebSocket client for `/api/v1/ws/matches/{match_id}` with exponential backoff,
 * heartbeat pings, and sequence deduplication.
 */

import { WS_BASE_URL, isBackendConfigured } from "./client";
import type { WsMatchEvent } from "./types";

export interface MatchSocketOptions {
  matchId: string;
  sinceSeq?: number;
  onEvent: (event: WsMatchEvent) => void;
  onStatusChange?: (status: "connecting" | "connected" | "disconnected" | "error") => void;
}

export class MatchWebSocketClient {
  private socket: WebSocket | null = null;
  private closedManually = false;
  private reconnectAttempts = 0;
  private lastSequence: number;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly options: MatchSocketOptions;

  constructor(options: MatchSocketOptions) {
    this.options = options;
    this.lastSequence = options.sinceSeq ?? 0;
  }

  connect(): void {
    if (typeof window === "undefined" || !isBackendConfigured() || !WS_BASE_URL) {
      return;
    }
    this.closedManually = false;
    this.options.onStatusChange?.("connecting");

    const url = `${WS_BASE_URL}/api/v1/ws/matches/${encodeURIComponent(this.options.matchId)}?since_seq=${this.lastSequence}`;
    try {
      this.socket = new WebSocket(url);
    } catch {
      this.options.onStatusChange?.("error");
      this.scheduleReconnect();
      return;
    }

    this.socket.onopen = () => {
      this.reconnectAttempts = 0;
      this.options.onStatusChange?.("connected");
      this.startHeartbeat();
    };

    this.socket.onmessage = (msg) => {
      try {
        const event = JSON.parse(String(msg.data)) as WsMatchEvent;
        if (event.type === "PONG") return;
        if (event.sequence > 0 && event.sequence <= this.lastSequence) {
          return;
        }
        if (event.sequence > this.lastSequence) {
          this.lastSequence = event.sequence;
        }
        this.options.onEvent(event);
      } catch {
        // Ignore malformed messages safely
      }
    };

    this.socket.onerror = () => {
      this.options.onStatusChange?.("error");
    };

    this.socket.onclose = () => {
      this.stopHeartbeat();
      if (!this.closedManually) {
        this.options.onStatusChange?.("disconnected");
        this.scheduleReconnect();
      }
    };
  }

  requestSync(): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type: "sync", since_seq: this.lastSequence }));
    }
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
    this.options.onStatusChange?.("disconnected");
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
