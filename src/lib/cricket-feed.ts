/**
 * Shared normalization utilities for real-world CricketData API matches.
 * Fixes malformed innings labels (e.g. "Thailand,Uzbekistan Inning 1"),
 * distinguishes domestic List A from international ODI, and enforces honest
 * match lifecycle statuses so completed/abandoned matches never show as Live.
 */

export type NormalizedMatchStatus =
  "Upcoming" | "Live" | "Innings Break" | "Delayed" | "Completed" | "Abandoned" | "Cancelled";

export interface RawCricketScoreEntry {
  r?: number;
  w?: number;
  o?: number;
  inning?: string;
}

export interface NormalizedScoreEntry {
  runs: number;
  wickets: number;
  overs: string;
  inningLabel: string;
  teamName: string;
}

export interface RawCricketMatch {
  id?: string;
  external_id?: string;
  name?: string;
  match_type?: string;
  matchType?: string;
  status?: string;
  venue?: string;
  date?: string;
  teams?: string[];
  score?: RawCricketScoreEntry[];
  match_started?: boolean;
  matchStarted?: boolean;
  match_ended?: boolean;
  matchEnded?: boolean;
  source?: string;
  fetched_at?: string | null;
}

export interface NormalizedCricketMatch {
  id: string;
  name: string;
  shortTitle: string;
  series: string;
  formatLabel: string;
  isInternational: boolean;
  status: NormalizedMatchStatus;
  statusText: string;
  winner: string | null;
  margin: string | null;
  venue: string;
  date: string;
  teams: string[];
  scores: NormalizedScoreEntry[];
  hasBallByBall: boolean;
  source: string;
  fetchedAt: string | null;
}

const DOMESTIC_LIST_A_PATTERNS = [
  /vijay hazare/i,
  /deodhar trophy/i,
  /one-?day cup/i,
  /ford trophy/i,
  /marsh cup/i,
  /metro bank/i,
  /royal london/i,
  /momentum one day/i,
  /csa provincial/i,
  /pro50/i,
  /super50/i,
  /pakistan cup/i,
  /dhaka premier/i,
];

const DOMESTIC_T20_PATTERNS = [
  /syed mushtaq/i,
  /ipl|indian premier league/i,
  /bbl|big bash/i,
  /psl|pakistan super league/i,
  /cpl|caribbean premier/i,
  /sa20/i,
  /ilt20/i,
  /the hundred/i,
  /vitality blast/i,
  /lanka premier/i,
  /bpl|bangladesh premier/i,
  /super smash/i,
  /wpl|women's premier/i,
  /wbbl/i,
];

function titleCaseWord(word: string): string {
  const lower = word.toLowerCase();
  if (lower === "and" || lower === "of" || lower === "the") return lower;
  if (word.length <= 3 && word === word.toUpperCase() && /^[A-Z]+$/.test(word)) return word;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

export function normalizeTeamName(raw: string): string {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  return cleaned
    .split(" ")
    .map((w, idx) => (idx === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : titleCaseWord(w)))
    .join(" ");
}

function matchTeamInList(candidate: string, teams: string[]): string | null {
  const needle = candidate.trim().toLowerCase();
  if (!needle) return null;
  for (const t of teams) {
    if (t.toLowerCase() === needle) return t;
  }
  for (const t of teams) {
    if (t.toLowerCase().includes(needle) || needle.includes(t.toLowerCase())) return t;
  }
  return null;
}

export function classifyMatchFormat(
  rawType: string,
  matchName: string,
): { formatLabel: string; isInternational: boolean } {
  const type = rawType.trim().toLowerCase();
  const isDomesticListA = DOMESTIC_LIST_A_PATTERNS.some((p) => p.test(matchName));
  const isDomesticT20 = DOMESTIC_T20_PATTERNS.some((p) => p.test(matchName));
  const hasIntlToken = /\b(t20i|odi|test)\b/i.test(matchName) && !isDomesticListA && !isDomesticT20;

  if (type === "odi" || isDomesticListA) {
    if (isDomesticListA) return { formatLabel: "List A", isInternational: false };
    return { formatLabel: "ODI", isInternational: true };
  }
  if (type === "t20" || type === "t20i" || isDomesticT20) {
    if (/\bt20i\b/i.test(matchName) || (hasIntlToken && !isDomesticT20)) {
      return { formatLabel: "T20I", isInternational: true };
    }
    return { formatLabel: "T20", isInternational: false };
  }
  if (type === "test") return { formatLabel: "Test", isInternational: true };
  if (type === "first class" || type === "fc")
    return { formatLabel: "First-Class", isInternational: false };
  if (type === "list a") return { formatLabel: "List A", isInternational: false };
  return { formatLabel: rawType ? rawType.toUpperCase() : "Match", isInternational: hasIntlToken };
}

export function classifyMatchStatus(
  statusText: string,
  matchStarted: boolean,
  matchEnded: boolean,
): NormalizedMatchStatus {
  const s = statusText.trim().toLowerCase();

  if (/\bcancell?ed\b/.test(s)) return "Cancelled";
  if (/\babandoned\b|\bno result\b|\bmatch washed out\b/.test(s)) return "Abandoned";
  if (
    matchEnded ||
    /\bwon by\b|\bbeat\b|\bmatch tied\b|\btied\b|\bmatch drawn\b|\bdrawn\b|\bcompleted\b|\bresult\b|\bdls method\b/.test(
      s,
    )
  ) {
    return "Completed";
  }
  if (/\bdelayed\b|\brain\b|\bwet outfield\b|\bbad light\b|\binterrupted\b|\bpostponed\b/.test(s)) {
    return "Delayed";
  }
  if (
    /\binnings break\b|\btea break\b|\blunch break\b|\bstumps\b|\bdrinks\b|\bmid-innings\b/.test(s)
  ) {
    return "Innings Break";
  }
  if (
    matchStarted ||
    /\bneed\b|\btrail by\b|\blead by\b|\bopt to\b|\belected to\b|\bchoose to\b|\bchose to\b|\blive\b|\bbatting\b|\bday \d+\b/.test(
      s,
    )
  ) {
    return "Live";
  }
  return "Upcoming";
}

function parseWinnerAndMargin(
  statusText: string,
  status: NormalizedMatchStatus,
): { winner: string | null; margin: string | null } {
  if (status !== "Completed") return { winner: null, margin: null };
  const wonMatch = statusText.match(/^(.+?)\s+won by\s+(.+)$/i);
  if (wonMatch) {
    return {
      winner: normalizeTeamName(wonMatch[1] ?? ""),
      margin: (wonMatch[2] ?? "").replace(/\bwkts?\b/gi, (m) =>
        m.toLowerCase() === "wkt" ? "wicket" : "wickets",
      ),
    };
  }
  if (/\btied\b/i.test(statusText)) return { winner: null, margin: "Match tied" };
  if (/\bdrawn\b/i.test(statusText)) return { winner: null, margin: "Match drawn" };
  return { winner: null, margin: null };
}

function normalizeOvers(o: number | undefined): string {
  if (typeof o !== "number" || !Number.isFinite(o)) return "0.0";
  return Number.isInteger(o) ? `${o}.0` : String(o);
}

/**
 * Fixes malformed provider innings strings like:
 *   "uzbekistan Inning 1" -> "Uzbekistan"
 *   "Thailand,Uzbekistan Inning 1" -> "Thailand" (the team not already used in prior inning)
 */
export function normalizeInningsScores(
  rawScores: RawCricketScoreEntry[] | undefined,
  teams: string[],
): NormalizedScoreEntry[] {
  if (!Array.isArray(rawScores) || rawScores.length === 0) return [];
  const usedTeams = new Set<string>();
  const normalized: NormalizedScoreEntry[] = [];

  for (let idx = 0; idx < rawScores.length; idx += 1) {
    const sc = rawScores[idx]!;
    const rawInning = String(sc.inning ?? "").trim();
    const withoutSuffix = rawInning.replace(/\s+inning\s*\d*$/i, "").trim();

    let resolvedTeam = "";
    if (withoutSuffix.includes(",")) {
      const parts = withoutSuffix
        .split(",")
        .map((p) => matchTeamInList(p, teams) ?? normalizeTeamName(p))
        .filter(Boolean);
      const unused = parts.find((p) => !usedTeams.has(p.toLowerCase()));
      resolvedTeam = unused ?? parts[parts.length - 1] ?? `Innings ${idx + 1}`;
    } else if (withoutSuffix) {
      resolvedTeam = matchTeamInList(withoutSuffix, teams) ?? normalizeTeamName(withoutSuffix);
    } else if (teams[idx]) {
      resolvedTeam = teams[idx]!;
    } else {
      resolvedTeam = `Innings ${idx + 1}`;
    }

    if (resolvedTeam) usedTeams.add(resolvedTeam.toLowerCase());

    normalized.push({
      runs: typeof sc.r === "number" && Number.isFinite(sc.r) ? sc.r : 0,
      wickets: typeof sc.w === "number" && Number.isFinite(sc.w) ? sc.w : 0,
      overs: normalizeOvers(sc.o),
      inningLabel: resolvedTeam,
      teamName: resolvedTeam,
    });
  }

  return normalized;
}

export function normalizeCricketMatch(raw: RawCricketMatch): NormalizedCricketMatch {
  const rawName = String(raw.name ?? "Cricket Match").trim();
  const segments = rawName
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const shortTitle = segments[0] ?? rawName;
  const series = segments.length > 1 ? segments.slice(1).join(", ") : "Cricket Fixture";

  const rawTeams = Array.isArray(raw.teams)
    ? raw.teams.map((t) => normalizeTeamName(String(t))).filter(Boolean)
    : [];

  const statusText = String(raw.status ?? "").trim();
  const status = classifyMatchStatus(
    statusText,
    Boolean(raw.match_started ?? raw.matchStarted),
    Boolean(raw.match_ended ?? raw.matchEnded),
  );
  const { winner, margin } = parseWinnerAndMargin(statusText, status);
  const { formatLabel, isInternational } = classifyMatchFormat(
    String(raw.match_type ?? raw.matchType ?? ""),
    rawName,
  );
  const scores = normalizeInningsScores(raw.score, rawTeams);

  return {
    id: String(raw.id ?? raw.external_id ?? rawName),
    name: rawName,
    shortTitle,
    series,
    formatLabel,
    isInternational,
    status,
    statusText:
      status === "Completed" && winner && margin
        ? `${winner} won by ${margin}`
        : statusText || status,
    winner,
    margin,
    venue: String(raw.venue ?? "Venue TBA").trim(),
    date: String(raw.date ?? ""),
    teams: rawTeams,
    scores,
    // CricAPI free plan /currentMatches provides snapshots only, never live ball-by-ball deliveries.
    hasBallByBall: false,
    source: String(raw.source ?? "cricketdata"),
    fetchedAt: raw.fetched_at ?? null,
  };
}

export function getFreshnessLabel(
  feed: {
    available?: boolean;
    status?: string;
    stale?: boolean;
    fetched_at?: string | null;
    matches?: unknown[];
  } | null,
): string {
  if (!feed) return "Temporarily unavailable";
  if (feed.status === "rate_limited") return "Rate limited";
  if (!feed.available) return "Temporarily unavailable";
  if (!feed.matches || feed.matches.length === 0) return "No ongoing matches";
  if (feed.stale) return "Cached data";
  if (feed.fetched_at) {
    const ageMs = Date.now() - Date.parse(feed.fetched_at);
    if (Number.isFinite(ageMs) && ageMs > 20 * 60_000) return "Delayed data";
  }
  return "Fresh live data";
}
