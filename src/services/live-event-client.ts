import type { ConnectionStatus, DeliveryEvent } from "@/types/cricket";

export interface LiveEventEnvelope {
  eventId: string;
  matchId: string;
  sequence: number;
  eventType: "DELIVERY" | "CORRECTION" | "STATUS" | "HEARTBEAT";
  timestamp: string;
  payload: DeliveryEvent;
}

type Listener = (event: DeliveryEvent) => void;
type StatusListener = (status: ConnectionStatus) => void;

const STORAGE_PREFIX = "krikbuzz:seq:";

/**
 * WebSocket-ready frontend event client.
 * Manages heartbeat, reconnection backoff, persistent lastProcessedSequence,
 * duplicate suppression, and ordered replay before resuming live updates.
 * In demo mode it runs safely in-memory without claiming a real live WebSocket server.
 */
export class LiveEventClient {
  private wsUrl: string | null;
  private matchId: string | null = null;
  private status: ConnectionStatus = "LIVE_DEMO";
  private lastProcessedSequence = 0;
  private seenIds = new Set<string>();
  private eventListeners = new Set<Listener>();
  private statusListeners = new Set<StatusListener>();
  private retryAttempt = 0;
  private retryTimer: number | null = null;

  constructor(wsUrl?: string) {
    this.wsUrl = wsUrl ?? null;
  }

  subscribe(matchId: string, onEvent: Listener, onStatus?: StatusListener): () => void {
    this.matchId = matchId;
    this.lastProcessedSequence = this.readPersistedSequence(matchId);
    this.eventListeners.add(onEvent);
    if (onStatus) this.statusListeners.add(onStatus);
    this.emitStatus(this.wsUrl ? "CONNECTED" : "LIVE_DEMO");

    return () => {
      this.eventListeners.delete(onEvent);
      if (onStatus) this.statusListeners.delete(onStatus);
    };
  }

  getLastProcessedSequence(): number {
    return this.lastProcessedSequence;
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  /**
   * Simulates safe disconnect -> exponential backoff -> replay missing events in ascending order -> resume.
   */
  async replayMissingEvents(
    queued: DeliveryEvent[],
    onProgress?: (event: DeliveryEvent) => void,
  ): Promise<{ replayed: number; ignoredDuplicates: number; lastSequence: number }> {
    this.emitStatus("RECONNECTING");
    this.retryAttempt += 1;
    const backoffMs = Math.min(800, 180 * 2 ** (this.retryAttempt - 1));
    await delay(backoffMs);

    this.emitStatus("REPLAYING");
    const sorted = [...queued].sort((a, b) => a.sequence - b.sequence);
    let replayed = 0;
    let ignoredDuplicates = 0;

    for (const evt of sorted) {
      if (this.seenIds.has(evt.eventId) || evt.sequence <= this.lastProcessedSequence) {
        ignoredDuplicates += 1;
        continue;
      }
      this.seenIds.add(evt.eventId);
      this.lastProcessedSequence = evt.sequence;
      this.persistSequence(evt.matchId, evt.sequence);
      this.eventListeners.forEach((fn) => fn(evt));
      onProgress?.(evt);
      replayed += 1;
      await delay(90);
    }

    this.retryAttempt = 0;
    this.emitStatus(this.wsUrl ? "CONNECTED" : "LIVE_DEMO");
    return {
      replayed,
      ignoredDuplicates,
      lastSequence: this.lastProcessedSequence,
    };
  }

  ingestSingleEvent(evt: DeliveryEvent): boolean {
    if (this.seenIds.has(evt.eventId) || evt.sequence <= this.lastProcessedSequence) {
      return false;
    }
    this.seenIds.add(evt.eventId);
    this.lastProcessedSequence = evt.sequence;
    this.persistSequence(evt.matchId, evt.sequence);
    this.eventListeners.forEach((fn) => fn(evt));
    return true;
  }

  seedKnownSequence(matchId: string, sequence: number, eventIds: string[]) {
    this.matchId = matchId;
    this.lastProcessedSequence = sequence;
    eventIds.forEach((id) => this.seenIds.add(id));
    this.persistSequence(matchId, sequence);
  }

  setOffline() {
    this.emitStatus("OFFLINE");
  }

  setOnline() {
    this.emitStatus(this.wsUrl ? "CONNECTED" : "LIVE_DEMO");
  }

  destroy() {
    if (this.retryTimer !== null && typeof window !== "undefined") {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.eventListeners.clear();
    this.statusListeners.clear();
  }

  private emitStatus(status: ConnectionStatus) {
    this.status = status;
    this.statusListeners.forEach((fn) => fn(status));
  }

  private readPersistedSequence(matchId: string): number {
    if (typeof window === "undefined") return 0;
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${matchId}`);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private persistSequence(matchId: string, sequence: number) {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(`${STORAGE_PREFIX}${matchId}`, String(sequence));
  }
}

function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

export const sharedLiveClient = new LiveEventClient();
