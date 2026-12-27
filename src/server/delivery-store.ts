/**
 * Atomic, deduplicated persistence store for verified real-match deliveries,
 * over summaries, worm/manhattan series, and grounded commentary entries.
 *
 * Ensures verified ball-by-ball history survives stumps, lunch/tea breaks,
 * innings breaks, transient upstream omissions, and server restarts —
 * even when an external PostgreSQL instance is temporarily unreachable.
 *
 * Never stores credentials, secrets, or fabricated deliveries.
 */

import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { rename, writeFile } from "node:fs/promises";
import path from "node:path";

import type { RealDeliveryEvent, RealMatchDetail, RealOverSummary } from "../lib/sportscore";

export interface PersistedCommentaryEntry {
  deliveryId: string;
  matchId: string;
  text: string;
  isAiGenerated: boolean;
  source: "gemini-grounded" | "deterministic-facts";
  label: string;
  model: string;
  generatedAt: string;
}

export interface PersistedMatchHistory {
  matchId: string;
  provider: "sportmonks" | "sportscore" | "cricapi";
  deliveries: RealDeliveryEvent[];
  overSummaries: RealOverSummary[];
  worm: RealMatchDetail["worm"];
  manhattan: RealMatchDetail["manhattan"];
  updatedAt: string;
}

interface DiskStoreSnapshot {
  version: 1;
  matches: Record<string, PersistedMatchHistory>;
  commentary: Record<string, PersistedCommentaryEntry>;
}

const MAX_PERSISTED_MATCHES = 60;
const MAX_PERSISTED_COMMENTARY = 6000;
const FLUSH_DEBOUNCE_MS = 1200;

function resolveStorePath(): string {
  const configured = (process.env["KRIKBUZZ_DELIVERY_STORE_PATH"] ?? "").trim();
  if (configured) return configured;
  return path.join(process.cwd(), ".data", "cricket-delivery-store.json");
}

function mergeDeliveriesById(
  existing: RealDeliveryEvent[],
  incoming: RealDeliveryEvent[],
): RealDeliveryEvent[] {
  if (existing.length === 0 && incoming.length === 0) return [];
  const byId = new Map<string, RealDeliveryEvent>();
  for (const d of existing) {
    if (d && d.deliveryId) byId.set(d.deliveryId, d);
  }
  for (const d of incoming) {
    if (!d || !d.deliveryId) continue;
    const prev = byId.get(d.deliveryId);
    if (!prev) {
      byId.set(d.deliveryId, d);
    } else {
      // Preserve richer metadata when merging identical verified delivery IDs
      const resolvedDisplayOutcome = d.displayOutcome ?? prev.displayOutcome;
      byId.set(d.deliveryId, {
        ...prev,
        ...d,
        batsman: d.batsman ?? prev.batsman,
        bowler: d.bowler ?? prev.bowler,
        nonStriker: d.nonStriker ?? prev.nonStriker,
        isWicket: d.isWicket !== null ? d.isWicket : prev.isWicket,
        dismissalType: d.dismissalType ?? prev.dismissalType,
        commentary: d.commentary ?? prev.commentary,
        timestamp: d.timestamp ?? prev.timestamp,
        ...(resolvedDisplayOutcome !== undefined ? { displayOutcome: resolvedDisplayOutcome } : {}),
      });
    }
  }
  return [...byId.values()]
    .sort(
      (a, b) =>
        a.innings - b.innings ||
        a.over - b.over ||
        a.deliveryIndexInOver - b.deliveryIndexInOver ||
        a.ballInOver - b.ballInOver,
    )
    .map((d, idx) => ({ ...d, seq: idx + 1 }));
}

function rebuildOverSummaries(
  deliveries: RealDeliveryEvent[],
  existing: RealOverSummary[],
  incoming: RealOverSummary[],
): RealOverSummary[] {
  const byKey = new Map<string, RealOverSummary>();
  for (const ov of existing) {
    byKey.set(`${ov.innings}:${ov.over}`, { ...ov, deliveries: [] });
  }
  for (const ov of incoming) {
    byKey.set(`${ov.innings}:${ov.over}`, { ...ov, deliveries: [] });
  }
  for (const d of deliveries) {
    const key = `${d.innings}:${d.over}`;
    let ov = byKey.get(key);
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
      byKey.set(key, ov);
    }
    ov.deliveries.push(d);
    if (!ov.teamSide && d.teamSide) ov.teamSide = d.teamSide;
  }
  return [...byKey.values()]
    .map((ov) => ({
      ...ov,
      runs: ov.deliveries.length > 0 ? ov.deliveries.reduce((sum, d) => sum + d.runs, 0) : ov.runs,
      legalBalls: ov.deliveries.filter((d) => d.isLegal).length,
      extrasCount: ov.deliveries.filter((d) => d.extraType !== "").length,
    }))
    .sort((a, b) => a.innings - b.innings || a.over - b.over);
}

/**
 * Ranks how complete a match's verified ball-by-ball feed is.
 * Used for automatic cross-provider selection with zero hardcoded fixtures.
 */
export function scoreDeliveryCompleteness(
  detail: Pick<
    RealMatchDetail,
    "deliveries" | "overSummaries" | "fieldAvailability" | "manhattan" | "worm"
  >,
): number {
  const ballCount = detail.deliveries.length;
  let score = ballCount * 10;
  if (ballCount > 0) {
    const withPlayers = detail.deliveries.filter((d) => Boolean(d.batsman || d.bowler)).length;
    const withWickets = detail.deliveries.filter((d) => d.isWicket !== null).length;
    const withText = detail.deliveries.filter((d) => Boolean(d.commentary)).length;
    const withTs = detail.deliveries.filter((d) => Boolean(d.timestamp)).length;
    score += withPlayers * 3 + withWickets * 2 + withText * 2 + withTs;
  }
  score += detail.overSummaries.length * 4;
  score += detail.manhattan.length * 5;
  score += detail.worm.length * 3;
  return score;
}

class CricketDeliveryStore {
  private matches = new Map<string, PersistedMatchHistory>();
  private commentary = new Map<string, PersistedCommentaryEntry>();
  private loaded = false;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private writing = false;
  private dirty = false;
  private readonly storePath = resolveStorePath();

  private ensureLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;
    try {
      if (!existsSync(this.storePath)) return;
      const raw = readFileSync(this.storePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<DiskStoreSnapshot>;
      if (parsed.matches && typeof parsed.matches === "object") {
        for (const [id, entry] of Object.entries(parsed.matches)) {
          if (entry && Array.isArray(entry.deliveries)) {
            this.matches.set(id, entry);
          }
        }
      }
      if (parsed.commentary && typeof parsed.commentary === "object") {
        for (const [id, entry] of Object.entries(parsed.commentary)) {
          if (entry && typeof entry.text === "string" && entry.deliveryId) {
            this.commentary.set(id, entry);
          }
        }
      }
    } catch {
      // Corrupt or unreadable cache file: start clean without crashing server
    }
  }

  private scheduleFlush(): void {
    this.dirty = true;
    if (this.flushTimer || this.writing) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flushNow();
    }, FLUSH_DEBOUNCE_MS);
  }

  private async flushNow(): Promise<void> {
    if (this.writing || !this.dirty) return;
    this.writing = true;
    this.dirty = false;
    try {
      // Evict oldest matches if store exceeds cap
      if (this.matches.size > MAX_PERSISTED_MATCHES) {
        const sorted = [...this.matches.entries()].sort((a, b) =>
          b[1].updatedAt.localeCompare(a[1].updatedAt),
        );
        this.matches = new Map(sorted.slice(0, MAX_PERSISTED_MATCHES));
      }
      if (this.commentary.size > MAX_PERSISTED_COMMENTARY) {
        const sorted = [...this.commentary.entries()].sort((a, b) =>
          b[1].generatedAt.localeCompare(a[1].generatedAt),
        );
        this.commentary = new Map(sorted.slice(0, MAX_PERSISTED_COMMENTARY));
      }

      const dir = path.dirname(this.storePath);
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
      }
      const snapshot: DiskStoreSnapshot = {
        version: 1,
        matches: Object.fromEntries(this.matches.entries()),
        commentary: Object.fromEntries(this.commentary.entries()),
      };
      const tmpPath = `${this.storePath}.tmp-${process.pid}-${Date.now()}`;
      await writeFile(tmpPath, JSON.stringify(snapshot), "utf8");
      await rename(tmpPath, this.storePath);
    } catch {
      // Gracefully ignore read-only filesystems; in-memory store stays active
    } finally {
      this.writing = false;
      if (this.dirty) {
        this.scheduleFlush();
      }
    }
  }

  getMatchHistory(matchId: string): PersistedMatchHistory | null {
    this.ensureLoaded();
    return this.matches.get(matchId) ?? null;
  }

  hasVerifiedBallByBall(matchId: string): boolean | null {
    this.ensureLoaded();
    const entry = this.matches.get(matchId);
    if (!entry) return null;
    return entry.deliveries.length > 0;
  }

  mergeAndPersistMatch(
    matchId: string,
    provider: "sportmonks" | "sportscore" | "cricapi",
    incomingDeliveries: RealDeliveryEvent[],
    incomingOverSummaries: RealOverSummary[],
    incomingWorm: RealMatchDetail["worm"],
    incomingManhattan: RealMatchDetail["manhattan"],
  ): PersistedMatchHistory {
    this.ensureLoaded();
    const existing = this.matches.get(matchId);
    if (
      !existing &&
      incomingDeliveries.length === 0 &&
      incomingOverSummaries.length === 0 &&
      incomingWorm.length === 0 &&
      incomingManhattan.length === 0
    ) {
      return {
        matchId,
        provider,
        deliveries: [],
        overSummaries: [],
        worm: [],
        manhattan: [],
        updatedAt: new Date().toISOString(),
      };
    }

    const mergedDeliveries = mergeDeliveriesById(existing?.deliveries ?? [], incomingDeliveries);
    const mergedOverSummaries = rebuildOverSummaries(
      mergedDeliveries,
      existing?.overSummaries ?? [],
      incomingOverSummaries,
    );
    const mergedWorm =
      incomingWorm.length >= (existing?.worm.length ?? 0)
        ? incomingWorm
        : (existing?.worm ?? incomingWorm);
    const mergedManhattan =
      incomingManhattan.length >= (existing?.manhattan.length ?? 0)
        ? incomingManhattan
        : (existing?.manhattan ?? incomingManhattan);

    const changed =
      !existing ||
      mergedDeliveries.length !== existing.deliveries.length ||
      mergedOverSummaries.length !== existing.overSummaries.length ||
      mergedWorm.length !== existing.worm.length ||
      mergedManhattan.length !== existing.manhattan.length;

    const record: PersistedMatchHistory = {
      matchId,
      provider:
        incomingDeliveries.length >= (existing?.deliveries.length ?? 0)
          ? provider
          : (existing?.provider ?? provider),
      deliveries: mergedDeliveries,
      overSummaries: mergedOverSummaries,
      worm: mergedWorm,
      manhattan: mergedManhattan,
      updatedAt: changed
        ? new Date().toISOString()
        : (existing?.updatedAt ?? new Date().toISOString()),
    };

    if (mergedDeliveries.length > 0 || mergedManhattan.length > 0 || mergedWorm.length > 0) {
      this.matches.set(matchId, record);
      if (changed) this.scheduleFlush();
    }
    return record;
  }

  getCommentary(deliveryId: string): PersistedCommentaryEntry | null {
    this.ensureLoaded();
    return this.commentary.get(deliveryId) ?? null;
  }

  getCommentaryForMatch(matchId: string): Record<string, PersistedCommentaryEntry> {
    this.ensureLoaded();
    const out: Record<string, PersistedCommentaryEntry> = {};
    for (const [id, entry] of this.commentary.entries()) {
      if (entry.matchId === matchId) {
        out[id] = entry;
      }
    }
    return out;
  }

  setCommentary(entry: PersistedCommentaryEntry): void {
    this.ensureLoaded();
    const existing = this.commentary.get(entry.deliveryId);
    // Never overwrite a Gemini-grounded entry with a deterministic fallback
    if (existing && existing.isAiGenerated && !entry.isAiGenerated) {
      return;
    }
    this.commentary.set(entry.deliveryId, entry);
    this.scheduleFlush();
  }
}

export const deliveryStore = new CricketDeliveryStore();
