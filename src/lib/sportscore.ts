/**
 * SportScore Cricket API normalization, validation, deduplication, and analytics helpers.
 *
 * Verified live against https://sportscore.com on 2026-12-27:
 *  - GET /api/v1/cricket/live/
 *  - GET /api/widget/matches/?sport=cricket&limit=N
 *  - GET /api/widget/match/?sport=cricket&slug=<slug> (or id=<id>)
 *  - GET /api/widget/team/?sport=cricket&slug=<team-slug>
 *
 * Free tier: key-free, Access-Control-Allow-Origin: *, edge Cache-Control: max-age=60,
 * requires visible "Powered by SportScore" attribution linking to https://sportscore.com.
 *
 * Never fabricates missing fields (batsman/bowler/non-striker per ball, textual commentary,
 * wicket flags per delivery, toss, lineups, or timestamps).
 */

export const SPORTSCORE_ATTRIBUTION_TEXT = "Powered by SportScore";
export const SPORTSCORE_ATTRIBUTION_URL = "https://sportscore.com";
export const SPORTSCORE_BASE_URL = "https://sportscore.com";

export type RealMatchLifecycle =
  "Live" | "Innings Break" | "Delayed" | "Upcoming" | "Completed" | "Abandoned" | "Cancelled";

export type RealExtraCode = "" | "WD" | "NB" | "B" | "LB";

export type RealDeliveryOutcome =
  "0" | "1" | "2" | "3" | "4" | "6" | "W" | "WD" | "NB" | "B" | "LB";

export interface SportScoreRawInningsScore {
  runs?: number;
  wickets?: number;
  overs?: string | number;
  super_over?: boolean;
}

export interface SportScoreRawBattingRow {
  name?: string;
  runs?: number;
  balls?: number;
  fours?: number;
  sixes?: number;
  sr?: string | number;
  out?: boolean;
  dismissal?: string;
}

export interface SportScoreRawBowlingRow {
  name?: string;
  overs?: string | number;
  maidens?: number;
  runs?: number;
  wickets?: number;
  econ?: string | number;
}

export interface SportScoreRawScorecardInnings {
  inning?: number;
  batting_runs?: number;
  batting_balls?: number;
  extras?: number;
  batting?: SportScoreRawBattingRow[];
  bowling?: SportScoreRawBowlingRow[];
}

export interface SportScoreRawCommentaryBall {
  ball?: number;
  runs?: number;
  extra?: string;
}

export interface SportScoreRawCommentaryOver {
  over?: number;
  runs?: number;
  balls?: SportScoreRawCommentaryBall[];
}

export interface SportScoreRawCommentaryInnings {
  inning?: number;
  team?: string;
  overs?: SportScoreRawCommentaryOver[];
}

export interface SportScoreRawMatch {
  id?: string;
  home?: string;
  away?: string;
  home_logo?: string;
  away_logo?: string;
  home_score?: string;
  away_score?: string;
  home_score_text?: string;
  away_score_text?: string;
  status?: string;
  status_text?: string;
  coverage_mlive?: boolean;
  live_minute?: number | null;
  time?: string;
  competition?: string;
  competition_logo?: string;
  url?: string;
  home_slug?: string;
  away_slug?: string;
  competition_slug?: string;
  competition_popular?: boolean;
  country?: string;
  country_slug?: string;
  country_logo?: string;
  home_innings?: SportScoreRawInningsScore[];
  away_innings?: SportScoreRawInningsScore[];
  result_text?: string;
  winner?: string;
  venue?: string | null;
  venue_city?: string | null;
  cricket?: {
    home?: { runs?: number; wickets?: number; overs?: string | number };
    away?: { runs?: number; wickets?: number; overs?: string | number };
  };
  scorecard?: {
    innings?: SportScoreRawScorecardInnings[];
  } | null;
  cricket_commentary?: {
    innings?: SportScoreRawCommentaryInnings[];
  } | null;
  cricket_worm?: {
    innings?: Array<{ inning?: number; team?: string; runs?: number[] }>;
  } | null;
  cricket_manhattan?: {
    innings?: Array<{
      inning?: number;
      team?: string;
      overs?: Array<{ over?: number; runs?: number }>;
    }>;
  } | null;
  odds?: {
    markets?: Array<{
      key?: string;
      label?: string;
      type?: string;
      rows?: Array<{ company?: string; home?: number; away?: number }>;
    }>;
  } | null;
  lineups?: unknown;
  incidents?: unknown[];
  stats?: unknown[];
  tracker?: { id?: string; profile?: string; sport?: string } | null;
}

export interface RealInningsScore {
  runs: number;
  wickets: number;
  overs: string;
  superOver: boolean;
  teamName: string;
  teamSide: "home" | "away";
}

export interface RealMatchSummary {
  id: string; // Always prefixed `real:<slug>` for strict separation from `demo`
  externalId: string;
  slug: string;
  matchSource: "REAL_LIVE";
  readOnly: true;
  home: string;
  away: string;
  homeLogo: string | null;
  awayLogo: string | null;
  homeSlug: string;
  awaySlug: string;
  name: string;
  shortTitle: string;
  series: string;
  competition: string;
  competitionLogo: string | null;
  competitionSlug: string;
  competitionPopular: boolean;
  country: string | null;
  formatLabel: string;
  isInternational: boolean;
  rawStatus: string;
  status: RealMatchLifecycle;
  statusText: string;
  resultText: string | null;
  winner: string | null;
  venue: string | null;
  venueCity: string | null;
  scheduledTime: string | null;
  homeScoreText: string;
  awayScoreText: string;
  homeInnings: RealInningsScore[];
  awayInnings: RealInningsScore[];
  hasSuperOver: boolean;
  coverageMlive: boolean;
  hasBallByBall: boolean | null; // null until match detail is checked
  toss?: string | null;
  playerOfMatch?: string | null;
  source: "sportmonks" | "sportscore" | "cricapi";
  attribution: string;
  attributionUrl: string;
  fetchedAt: string;
}

export interface RealLineupPlayer {
  id: number;
  name: string;
  teamSide: "home" | "away";
  teamName: string;
  role: string;
  battingStyle: string | null;
  bowlingStyle: string | null;
  imageUrl: string | null;
  captain: boolean;
  wicketkeeper: boolean;
  substitute: boolean;
}

export interface RealFallOfWicket {
  wicketNumber: number;
  batter: string;
  score: number;
  overLabel: string;
  dismissal: string;
  innings: number;
}

export interface RealPartnership {
  innings: number;
  batter1: string;
  batter2: string;
  runs: number;
  balls: number;
  active: boolean;
}

export interface RealScorecardBattingRow {
  name: string;
  nameAvailable: boolean;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: string;
  out: boolean;
  dismissal: string;
}

export interface RealScorecardBowlingRow {
  name: string;
  nameAvailable: boolean;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  wides?: number;
  noBalls?: number;
  economy: string;
}

export interface RealScorecardInnings {
  inning: number;
  battingRuns: number;
  battingBalls: number;
  extras: number;
  batting: RealScorecardBattingRow[];
  bowling: RealScorecardBowlingRow[];
}

export interface RealDeliveryEvent {
  deliveryId: string; // Idempotent unique key including index-in-over
  seq: number;
  matchId: string;
  matchSource: "REAL_LIVE";
  innings: number;
  teamSide: "home" | "away" | null;
  teamName: string | null;
  over: number;
  ballInOver: number;
  deliveryIndexInOver: number;
  overLabel: string; // e.g. "6.6" (for extra+rebowled balls, uniquely keyed by deliveryId)
  runs: number;
  extraType: RealExtraCode;
  isLegal: boolean;
  outcome: RealDeliveryOutcome;
  displayOutcome?: string;
  scoreAfterInnings: number; // Derived from cumulative sum of verified SportScore balls
  scoreAfterAvailable: true;
  // Explicitly null when provider does not supply them (never fabricated):
  batsman: string | null;
  bowler: string | null;
  nonStriker: string | null;
  isWicket: boolean | null;
  dismissalType: string | null;
  commentary: string | null;
  timestamp: string | null;
}

export interface RealOverSummary {
  innings: number;
  teamSide: "home" | "away" | null;
  over: number;
  runs: number;
  legalBalls: number;
  extrasCount: number;
  deliveries: RealDeliveryEvent[];
}

export interface RealFieldAvailability {
  scores: boolean;
  scorecard: boolean;
  ballByBall: boolean;
  worm: boolean;
  manhattan: boolean;
  odds: boolean;
  venue: boolean;
  lineups: boolean;
  toss: boolean;
  perBallPlayers: boolean;
  perBallCommentaryText: boolean;
  perBallWickets: boolean;
  perBallTimestamps: boolean;
  incidents: boolean;
  partnerships?: boolean;
  fallOfWickets?: boolean;
}

export interface RealMatchAnalytics {
  currentRunRate: number | null;
  target: number | null;
  runsNeeded: number | null;
  ballsRemaining: number | null;
  requiredRunRate: number | null;
  projectedTotal: number | null;
  projectedLabel: string | null;
  totalDeliveriesLogged: number;
  boundariesFour: number;
  boundariesSix: number;
  dotBalls: number;
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
  totalExtrasCount: number;
  winProbabilityEstimate: {
    homePct: number;
    awayPct: number;
    basis: string;
    isEstimate: true;
  } | null;
  keyOverHighlights: Array<{
    innings: number;
    over: number;
    runs: number;
    reason: string;
  }>;
}

export interface RealMatchDetail {
  match: RealMatchSummary;
  scorecard: RealScorecardInnings[];
  deliveries: RealDeliveryEvent[];
  overSummaries: RealOverSummary[];
  worm: Array<{ inning: number; team: string; runs: number[] }>;
  manhattan: Array<{ inning: number; team: string; overs: Array<{ over: number; runs: number }> }>;
  odds: Array<{
    key: string;
    label: string;
    rows: Array<{ company: string; home: number; away: number }>;
  }>;
  fieldAvailability: RealFieldAvailability;
  analytics: RealMatchAnalytics;
  providerUpdatedAt: string | null;
  lastSeq: number;
  correctionCount: number;
  unavailableNotes: string[];
  toss?: string | null;
  playerOfMatch?: string | null;
  lineups?: RealLineupPlayer[];
  playerImages?: Record<string, string>;
  activeStrikerName?: string | null;
  activeNonStrikerName?: string | null;
  activeBowlerName?: string | null;
  fallOfWickets?: RealFallOfWicket[];
  partnerships?: RealPartnership[];
}

export function sanitizeSlug(raw: string): string {
  const withoutPrefix = raw.startsWith("real:") ? raw.slice(5) : raw;
  const cleaned = withoutPrefix
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, "");
  const parts = cleaned.split("/");
  const candidate = parts[parts.length - 1] ?? "";
  return candidate.replace(/[^a-z0-9-]/g, "").slice(0, 120);
}

export function extractSlugFromMatch(raw: SportScoreRawMatch): string {
  if (typeof raw.url === "string" && raw.url.trim()) {
    const cleaned = sanitizeSlug(raw.url);
    if (cleaned) return cleaned;
  }
  const home = sanitizeSlug(raw.home_slug ?? raw.home ?? "home");
  const away = sanitizeSlug(raw.away_slug ?? raw.away ?? "away");
  if (raw.id) {
    const cleanId = raw.id.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (cleanId) return `${away}-vs-${home}-${cleanId.slice(0, 8)}`;
  }
  return `${away}-vs-${home}`;
}

export function classifySportScoreFormat(competition: string): {
  formatLabel: string;
  isInternational: boolean;
} {
  const c = competition.toLowerCase();
  if (/\btest\b|4-day|four-day|ranji|sheffield shield|county championship/.test(c)) {
    const isIntl = /\btest\b/.test(c) && !/4-day|franchise|ranji|county|shield/.test(c);
    return { formatLabel: isIntl ? "Test" : "First-Class", isInternational: isIntl };
  }
  if (
    /vijay hazare|deodhar|ford trophy|one-day cup|metro bank|royal london|list a|pro50|super50/.test(
      c,
    )
  ) {
    return { formatLabel: "List A", isInternational: false };
  }
  if (/\bodi\b|one day international|world cup/.test(c)) {
    return { formatLabel: "ODI", isInternational: true };
  }
  if (
    /ipl|indian premier|bbl|big bash|psl|pakistan super|super smash|cpl|sa20|ilt20|bpl|lpl|afghanistan premier|melbourne super|the hundred|blast|wpl|wbbl/.test(
      c,
    )
  ) {
    return { formatLabel: "T20", isInternational: false };
  }
  if (/\bt20i\b|\bt20 series\b|\bt20 international\b/.test(c)) {
    return { formatLabel: "T20I", isInternational: true };
  }
  if (/\bt20\b/.test(c)) {
    return { formatLabel: "T20", isInternational: false };
  }
  return { formatLabel: "Cricket", isInternational: false };
}

export function classifySportScoreStatus(
  rawStatus: string,
  statusText: string,
): RealMatchLifecycle {
  const s = (rawStatus || "").trim().toLowerCase();
  const t = (statusText || "").trim().toLowerCase();

  if (s === "cancelled" || s === "canceled" || /\bcancell?ed\b/.test(t)) return "Cancelled";
  if (s === "abandoned" || /\babandoned\b|\bno result\b|\bwashed out\b/.test(t)) return "Abandoned";
  if (
    s === "finished" ||
    s === "ended" ||
    s === "completed" ||
    /\bfinished\b|\bwon by\b|\bmatch tied\b|\bmatch drawn\b|\bresult\b/.test(t)
  ) {
    return "Completed";
  }
  if (
    s === "postponed" ||
    s === "delayed" ||
    /\bdelayed\b|\brain\b|\bpostponed\b|\bbad light\b/.test(t)
  ) {
    return "Delayed";
  }
  if (/\bend of day\b|\bstumps\b|\binnings break\b|\blunch\b|\btea\b|\bdrinks\b/.test(t)) {
    return "Innings Break";
  }
  if (s === "live" || s === "inprogress" || /\bin progress\b|\binnings\b|\blive\b/.test(t)) {
    return "Live";
  }
  return "Upcoming";
}

function safeImageUrl(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function oversToBalls(overs: string | number | undefined | null): number {
  if (overs === undefined || overs === null) return 0;
  const s = String(overs).trim();
  if (!s || s === "-") return 0;
  const num = Number(s);
  if (!Number.isFinite(num) || num < 0) return 0;
  const [wholePart = "0", fracPart = "0"] = s.split(".");
  const whole = Math.max(0, parseInt(wholePart, 10) || 0);
  const balls = Math.max(0, Math.min(5, parseInt(fracPart.charAt(0) || "0", 10) || 0));
  return whole * 6 + balls;
}

export function inferMaxOversFromFormat(formatLabel: string): number | null {
  if (formatLabel === "T20" || formatLabel === "T20I") return 20;
  if (formatLabel === "ODI" || formatLabel === "List A") return 50;
  return null; // Test / First-Class do not have a fixed innings over limit
}

export function normalizeSportScoreSummary(
  raw: SportScoreRawMatch,
  fetchedAt: string,
  knownHasBallByBall?: boolean | null,
): RealMatchSummary {
  const home = String(raw.home ?? "Home Team").trim() || "Home Team";
  const away = String(raw.away ?? "Away Team").trim() || "Away Team";
  const competition = String(raw.competition ?? "Cricket").trim() || "Cricket";
  const slug = extractSlugFromMatch(raw);
  const rawStatus = String(raw.status ?? "").trim();
  const statusText = String(raw.status_text ?? "").trim() || rawStatus || "Scheduled";
  const status = classifySportScoreStatus(rawStatus, statusText);
  const { formatLabel, isInternational } = classifySportScoreFormat(competition);

  const homeInnings: RealInningsScore[] = Array.isArray(raw.home_innings)
    ? raw.home_innings.map((inn) => ({
        runs: typeof inn.runs === "number" && Number.isFinite(inn.runs) ? inn.runs : 0,
        wickets: typeof inn.wickets === "number" && Number.isFinite(inn.wickets) ? inn.wickets : 0,
        overs: String(inn.overs ?? "0"),
        superOver: Boolean(inn.super_over),
        teamName: home,
        teamSide: "home",
      }))
    : [];

  const awayInnings: RealInningsScore[] = Array.isArray(raw.away_innings)
    ? raw.away_innings.map((inn) => ({
        runs: typeof inn.runs === "number" && Number.isFinite(inn.runs) ? inn.runs : 0,
        wickets: typeof inn.wickets === "number" && Number.isFinite(inn.wickets) ? inn.wickets : 0,
        overs: String(inn.overs ?? "0"),
        superOver: Boolean(inn.super_over),
        teamName: away,
        teamSide: "away",
      }))
    : [];

  const hasSuperOver = homeInnings.some((i) => i.superOver) || awayInnings.some((i) => i.superOver);

  const winnerSide = String(raw.winner ?? "")
    .trim()
    .toLowerCase();
  const winner =
    winnerSide === "home"
      ? home
      : winnerSide === "away"
        ? away
        : winnerSide && winnerSide !== "draw" && winnerSide !== "tie"
          ? raw.winner?.trim() || null
          : null;

  const hasDetailCommentary = Boolean(raw.cricket_commentary?.innings?.length);

  return {
    id: `real:${slug}`,
    externalId: String(raw.id || slug),
    slug,
    matchSource: "REAL_LIVE",
    readOnly: true,
    home,
    away,
    homeLogo: safeImageUrl(raw.home_logo),
    awayLogo: safeImageUrl(raw.away_logo),
    homeSlug: sanitizeSlug(raw.home_slug ?? home),
    awaySlug: sanitizeSlug(raw.away_slug ?? away),
    name: `${home} vs ${away}, ${competition}`,
    shortTitle: `${home} vs ${away}`,
    series: competition,
    competition,
    competitionLogo: safeImageUrl(raw.competition_logo),
    competitionSlug: sanitizeSlug(raw.competition_slug ?? competition),
    competitionPopular: Boolean(raw.competition_popular),
    country: raw.country?.trim() || null,
    formatLabel,
    isInternational,
    rawStatus,
    status,
    statusText,
    resultText: raw.result_text?.trim() || null,
    winner,
    venue: raw.venue?.trim() || null,
    venueCity: raw.venue_city?.trim() || null,
    scheduledTime: raw.time?.trim() || null,
    homeScoreText: String(raw.home_score_text ?? raw.home_score ?? "-").trim() || "-",
    awayScoreText: String(raw.away_score_text ?? raw.away_score ?? "-").trim() || "-",
    homeInnings,
    awayInnings,
    hasSuperOver,
    coverageMlive: Boolean(raw.coverage_mlive),
    hasBallByBall: hasDetailCommentary ? true : (knownHasBallByBall ?? null),
    source: "sportscore",
    attribution: SPORTSCORE_ATTRIBUTION_TEXT,
    attributionUrl: SPORTSCORE_ATTRIBUTION_URL,
    fetchedAt,
  };
}

function normalizeExtraCode(rawExtra: string | undefined): RealExtraCode {
  const code = String(rawExtra ?? "")
    .trim()
    .toUpperCase();
  if (code === "WD" || code === "W") return "WD";
  if (code === "NB") return "NB";
  if (code === "B") return "B";
  if (code === "LB") return "LB";
  return "";
}

export function formatCombinedOutcome(
  runs: number,
  extra: RealExtraCode,
  isWicket = false,
): string {
  const safeRuns = Math.max(0, Math.floor(runs));
  if (extra === "WD") {
    const suffix = safeRuns > 1 ? `+${safeRuns - 1}` : "";
    return isWicket ? `W+WD${suffix}` : `WD${suffix}`;
  }
  if (extra === "NB") {
    const suffix = safeRuns > 1 ? `+${safeRuns - 1}` : "";
    return isWicket ? `W+NB${suffix}` : `NB${suffix}`;
  }
  if (extra === "LB") {
    const base = safeRuns > 1 ? `${safeRuns}LB` : "LB";
    return isWicket ? `W+${base}` : base;
  }
  if (extra === "B") {
    const base = safeRuns > 1 ? `${safeRuns}B` : "B";
    return isWicket ? `W+${base}` : base;
  }
  if (isWicket) return "W";
  return String(safeRuns);
}

function deliveryOutcomeBadge(runs: number, extra: RealExtraCode): RealDeliveryOutcome {
  if (extra === "WD") return "WD";
  if (extra === "NB") return "NB";
  if (extra === "B") return "B";
  if (extra === "LB") return "LB";
  if (runs >= 6) return "6";
  if (runs === 4) return "4";
  if (runs === 3) return "3";
  if (runs === 2) return "2";
  if (runs === 1) return "1";
  return "0";
}

export function normalizeSportScoreDeliveries(
  raw: SportScoreRawMatch,
  slug: string,
): { deliveries: RealDeliveryEvent[]; overSummaries: RealOverSummary[] } {
  const inningsList = raw.cricket_commentary?.innings;
  if (!Array.isArray(inningsList) || inningsList.length === 0) {
    return { deliveries: [], overSummaries: [] };
  }

  const home = String(raw.home ?? "Home").trim() || "Home";
  const away = String(raw.away ?? "Away").trim() || "Away";
  const matchId = `real:${slug}`;

  const seenIds = new Set<string>();
  const deliveries: RealDeliveryEvent[] = [];
  const overSummaries: RealOverSummary[] = [];
  let seq = 0;

  // Sort innings deterministically by inning number
  const sortedInnings = [...inningsList].sort((a, b) => (a.inning ?? 0) - (b.inning ?? 0));

  for (const inn of sortedInnings) {
    const inningNum = typeof inn.inning === "number" && inn.inning > 0 ? inn.inning : 1;
    const rawSide = String(inn.team ?? "")
      .trim()
      .toLowerCase();
    const teamSide: "home" | "away" | null =
      rawSide === "home" ? "home" : rawSide === "away" ? "away" : null;
    const teamName = teamSide === "home" ? home : teamSide === "away" ? away : null;

    const overs = Array.isArray(inn.overs)
      ? [...inn.overs].sort((a, b) => (a.over ?? 0) - (b.over ?? 0))
      : [];

    let cumulativeRuns = 0;

    for (const ov of overs) {
      const overNum = typeof ov.over === "number" && ov.over > 0 ? ov.over : 1;
      const rawBalls = Array.isArray(ov.balls) ? ov.balls : [];
      const overDeliveries: RealDeliveryEvent[] = [];
      let legalBalls = 0;
      let extrasCount = 0;
      let overRunsSum = 0;

      for (let idx = 0; idx < rawBalls.length; idx += 1) {
        const b = rawBalls[idx]!;
        const ballInOver = typeof b.ball === "number" && b.ball > 0 ? b.ball : idx + 1;
        const runs =
          typeof b.runs === "number" && Number.isFinite(b.runs) ? Math.max(0, b.runs) : 0;
        const extraType = normalizeExtraCode(b.extra);
        const isLegal = extraType !== "WD" && extraType !== "NB";

        // Unique ID includes deliveryIndexInOver so repeated ball numbers on WD/NB never collide
        const deliveryId = `${matchId}:inn${inningNum}:ov${overNum}:idx${idx + 1}`;
        if (seenIds.has(deliveryId)) continue;
        seenIds.add(deliveryId);

        seq += 1;
        cumulativeRuns += runs;
        overRunsSum += runs;
        if (isLegal) legalBalls += 1;
        if (extraType) extrasCount += 1;

        const ev: RealDeliveryEvent = {
          deliveryId,
          seq,
          matchId,
          matchSource: "REAL_LIVE",
          innings: inningNum,
          teamSide,
          teamName,
          over: overNum,
          ballInOver,
          deliveryIndexInOver: idx + 1,
          overLabel: `${Math.max(0, overNum - 1)}.${ballInOver}`,
          runs,
          extraType,
          isLegal,
          outcome: deliveryOutcomeBadge(runs, extraType),
          displayOutcome: formatCombinedOutcome(runs, extraType, false),
          scoreAfterInnings: cumulativeRuns,
          scoreAfterAvailable: true,
          batsman: null,
          bowler: null,
          nonStriker: null,
          isWicket: null,
          dismissalType: null,
          commentary: null,
          timestamp: null,
        };
        deliveries.push(ev);
        overDeliveries.push(ev);
      }

      overSummaries.push({
        innings: inningNum,
        teamSide,
        over: overNum,
        runs: typeof ov.runs === "number" && Number.isFinite(ov.runs) ? ov.runs : overRunsSum,
        legalBalls,
        extrasCount,
        deliveries: overDeliveries,
      });
    }
  }

  return { deliveries, overSummaries };
}

export function normalizeSportScoreScorecard(raw: SportScoreRawMatch): RealScorecardInnings[] {
  const inningsList = raw.scorecard?.innings;
  if (!Array.isArray(inningsList) || inningsList.length === 0) return [];

  return inningsList.map((inn, idx) => ({
    inning: typeof inn.inning === "number" && inn.inning > 0 ? inn.inning : idx + 1,
    battingRuns: typeof inn.batting_runs === "number" ? inn.batting_runs : 0,
    battingBalls: typeof inn.batting_balls === "number" ? inn.batting_balls : 0,
    extras: typeof inn.extras === "number" ? inn.extras : 0,
    batting: Array.isArray(inn.batting)
      ? inn.batting.map((b) => {
          const cleanName = String(b.name ?? "").trim() || "Unknown";
          return {
            name: cleanName,
            nameAvailable: cleanName.toLowerCase() !== "unknown",
            runs: typeof b.runs === "number" ? b.runs : 0,
            balls: typeof b.balls === "number" ? b.balls : 0,
            fours: typeof b.fours === "number" ? b.fours : 0,
            sixes: typeof b.sixes === "number" ? b.sixes : 0,
            strikeRate: String(b.sr ?? "0.0"),
            out: Boolean(b.out),
            dismissal: String(b.dismissal ?? (b.out ? "out" : "not out")).trim() || "not out",
          };
        })
      : [],
    bowling: Array.isArray(inn.bowling)
      ? inn.bowling.map((bw) => {
          const cleanName = String(bw.name ?? "").trim() || "Unknown";
          return {
            name: cleanName,
            nameAvailable: cleanName.toLowerCase() !== "unknown",
            overs: String(bw.overs ?? "0"),
            maidens: typeof bw.maidens === "number" ? bw.maidens : 0,
            runs: typeof bw.runs === "number" ? bw.runs : 0,
            wickets: typeof bw.wickets === "number" ? bw.wickets : 0,
            economy: String(bw.econ ?? "0.0"),
          };
        })
      : [],
  }));
}

export function computeRealMatchAnalytics(
  summary: RealMatchSummary,
  deliveries: RealDeliveryEvent[],
  overSummaries: RealOverSummary[],
  odds: RealMatchDetail["odds"],
): RealMatchAnalytics {
  let boundariesFour = 0;
  let boundariesSix = 0;
  let dotBalls = 0;
  let wides = 0;
  let noBalls = 0;
  let byes = 0;
  let legByes = 0;

  for (const d of deliveries) {
    if (d.extraType === "WD") wides += 1;
    else if (d.extraType === "NB") noBalls += 1;
    else if (d.extraType === "B") byes += 1;
    else if (d.extraType === "LB") legByes += 1;
    else if (d.runs === 4) boundariesFour += 1;
    else if (d.runs >= 6) boundariesSix += 1;
    else if (d.runs === 0) dotBalls += 1;
  }

  // Compute run rate / chase metrics strictly from verified innings scores (skip super overs)
  const homeMain = summary.homeInnings.filter((i) => !i.superOver);
  const awayMain = summary.awayInnings.filter((i) => !i.superOver);
  const maxOvers = inferMaxOversFromFormat(summary.formatLabel);

  let currentRunRate: number | null = null;
  let target: number | null = null;
  let runsNeeded: number | null = null;
  let ballsRemaining: number | null = null;
  let requiredRunRate: number | null = null;
  let projectedTotal: number | null = null;
  let projectedLabel: string | null = null;

  // Limited overs: home bats 1st -> away chases (or vice versa when only one has batted)
  const homeLast = homeMain[homeMain.length - 1];
  const awayLast = awayMain[awayMain.length - 1];

  if (homeMain.length === 1 && awayMain.length === 0 && homeLast) {
    const balls = oversToBalls(homeLast.overs);
    if (balls > 0) {
      currentRunRate = Number(((homeLast.runs * 6) / balls).toFixed(2));
      if (maxOvers && summary.status === "Live") {
        projectedTotal = Math.round((homeLast.runs * maxOvers * 6) / balls);
        projectedLabel = `Projected ${maxOvers}-over total at current RR (estimate)`;
      }
    }
  } else if (homeMain.length === 0 && awayMain.length === 1 && awayLast) {
    const balls = oversToBalls(awayLast.overs);
    if (balls > 0) {
      currentRunRate = Number(((awayLast.runs * 6) / balls).toFixed(2));
      if (maxOvers && summary.status === "Live") {
        projectedTotal = Math.round((awayLast.runs * maxOvers * 6) / balls);
        projectedLabel = `Projected ${maxOvers}-over total at current RR (estimate)`;
      }
    }
  } else if (homeMain.length === 1 && awayMain.length === 1 && homeLast && awayLast) {
    const awayBalls = oversToBalls(awayLast.overs);
    const homeBalls = oversToBalls(homeLast.overs);
    const activeInn =
      summary.formatLabel === "Test" || summary.formatLabel === "First-Class"
        ? awayLast.wickets >= 10 && homeLast.wickets < 10
          ? homeLast
          : awayLast
        : awayLast;
    const activeBalls = oversToBalls(activeInn.overs);
    if (activeBalls > 0) {
      currentRunRate = Number(((activeInn.runs * 6) / activeBalls).toFixed(2));
    } else if (homeBalls > 0) {
      currentRunRate = Number(((homeLast.runs * 6) / homeBalls).toFixed(2));
    }
    if (maxOvers && summary.status !== "Completed") {
      // Only compute chase target when 1st innings has concluded
      target = homeLast.runs + 1;
      runsNeeded = Math.max(0, target - awayLast.runs);
      ballsRemaining = Math.max(0, maxOvers * 6 - awayBalls);
      if (ballsRemaining > 0 && runsNeeded > 0) {
        requiredRunRate = Number(((runsNeeded * 6) / ballsRemaining).toFixed(2));
      } else if (runsNeeded === 0) {
        requiredRunRate = 0;
      }
    }
  } else if (homeMain.length + awayMain.length >= 3) {
    // Test / First-Class 3rd or 4th innings: pick the latest active innings for CRR
    const latestInn =
      homeMain.length > awayMain.length
        ? homeLast
        : awayMain.length > homeMain.length
          ? awayLast
          : awayLast && awayLast.wickets < 10
            ? awayLast
            : homeLast;
    if (latestInn) {
      const balls = oversToBalls(latestInn.overs);
      if (balls > 0) {
        currentRunRate = Number(((latestInn.runs * 6) / balls).toFixed(2));
      }
    }
  }

  // Derive market-implied win probability estimate ONLY when SportScore supplies verified 2-way odds
  let winProbabilityEstimate: RealMatchAnalytics["winProbabilityEstimate"] = null;
  const mlMarket = odds.find((m) => m.key === "ml" && m.rows.length > 0);
  const firstRow = mlMarket?.rows[0];
  if (firstRow && firstRow.home > 1 && firstRow.away > 1) {
    const impHome = 1 / firstRow.home;
    const impAway = 1 / firstRow.away;
    const total = impHome + impAway;
    if (total > 0) {
      const homePct = Math.round((impHome / total) * 100);
      winProbabilityEstimate = {
        homePct,
        awayPct: 100 - homePct,
        basis: `Implied from ${firstRow.company} odds supplied by SportScore (estimate)`,
        isEstimate: true,
      };
    }
  }

  // Key high-scoring / maiden overs derived solely from real over summaries
  const keyOverHighlights = overSummaries
    .filter((ov) => ov.runs >= 15 || (ov.runs === 0 && ov.legalBalls >= 6))
    .sort((a, b) => b.runs - a.runs)
    .slice(0, 6)
    .map((ov) => ({
      innings: ov.innings,
      over: ov.over,
      runs: ov.runs,
      reason: ov.runs === 0 ? "Maiden over" : `Big over (${ov.runs} runs)`,
    }));

  return {
    currentRunRate,
    target,
    runsNeeded,
    ballsRemaining,
    requiredRunRate,
    projectedTotal,
    projectedLabel,
    totalDeliveriesLogged: deliveries.length,
    boundariesFour,
    boundariesSix,
    dotBalls,
    wides,
    noBalls,
    byes,
    legByes,
    totalExtrasCount: wides + noBalls + byes + legByes,
    winProbabilityEstimate,
    keyOverHighlights,
  };
}

export function buildRealMatchDetail(
  raw: SportScoreRawMatch,
  fetchedAt: string,
  providerUpdatedAt: string | null,
  slugOverride?: string,
  correctionCount = 0,
): RealMatchDetail {
  const slug = slugOverride ? sanitizeSlug(slugOverride) : extractSlugFromMatch(raw);
  const scorecard = normalizeSportScoreScorecard(raw);
  const { deliveries, overSummaries } = normalizeSportScoreDeliveries(raw, slug);
  const summary = normalizeSportScoreSummary(raw, fetchedAt, deliveries.length > 0);
  const worm = Array.isArray(raw.cricket_worm?.innings)
    ? raw.cricket_worm!.innings.map((w, idx) => ({
        inning: typeof w.inning === "number" ? w.inning : idx + 1,
        team: String(w.team ?? ""),
        runs: Array.isArray(w.runs) ? w.runs.filter((n) => typeof n === "number") : [],
      }))
    : [];
  const manhattan = Array.isArray(raw.cricket_manhattan?.innings)
    ? raw.cricket_manhattan!.innings.map((m, idx) => ({
        inning: typeof m.inning === "number" ? m.inning : idx + 1,
        team: String(m.team ?? ""),
        overs: Array.isArray(m.overs)
          ? m.overs
              .filter((o) => typeof o.over === "number" && typeof o.runs === "number")
              .map((o) => ({ over: o.over!, runs: o.runs! }))
          : [],
      }))
    : [];
  const odds = Array.isArray(raw.odds?.markets)
    ? raw
        .odds!.markets.filter((mk) => Array.isArray(mk.rows) && mk.rows.length > 0)
        .map((mk) => ({
          key: String(mk.key ?? "market"),
          label: String(mk.label ?? "Odds"),
          rows: (mk.rows ?? [])
            .filter((r) => typeof r.home === "number" && typeof r.away === "number")
            .map((r) => ({
              company: String(r.company ?? "Provider"),
              home: r.home!,
              away: r.away!,
            })),
        }))
    : [];

  const fieldAvailability: RealFieldAvailability = {
    scores: summary.homeInnings.length > 0 || summary.awayInnings.length > 0,
    scorecard: scorecard.length > 0,
    ballByBall: deliveries.length > 0,
    worm: worm.length > 0,
    manhattan: manhattan.length > 0,
    odds: odds.length > 0,
    venue: Boolean(summary.venue),
    lineups: Boolean(raw.lineups),
    toss: false,
    perBallPlayers: false,
    perBallCommentaryText: false,
    perBallWickets: false,
    perBallTimestamps: false,
    incidents: Array.isArray(raw.incidents) && raw.incidents.length > 0,
  };

  const unavailableNotes: string[] = [];
  if (!fieldAvailability.ballByBall) {
    unavailableNotes.push(
      "Ball-by-ball delivery data has not been published by SportScore for this match yet.",
    );
  } else {
    unavailableNotes.push(
      "SportScore ball-by-ball includes over, ball number, runs, and extras (WD/NB/B/LB), but does not include per-ball batter/bowler names, wicket flags, commentary text, or timestamps.",
    );
  }
  if (!fieldAvailability.scorecard) {
    unavailableNotes.push(
      "Batting and bowling scorecards are not currently supplied by SportScore for this fixture.",
    );
  }
  if (!fieldAvailability.lineups) {
    unavailableNotes.push("Playing XI / lineups are not supplied by SportScore for this fixture.");
  }
  unavailableNotes.push("Toss information is not exposed by the SportScore Cricket API.");

  const analytics = computeRealMatchAnalytics(summary, deliveries, overSummaries, odds);

  return {
    match: summary,
    scorecard,
    deliveries,
    overSummaries,
    worm,
    manhattan,
    odds,
    fieldAvailability,
    analytics,
    providerUpdatedAt,
    lastSeq: deliveries.length > 0 ? deliveries[deliveries.length - 1]!.seq : 0,
    correctionCount,
    unavailableNotes,
  };
}

/**
 * Adapts a RealMatchSummary into the backward-compatible shape returned by GET /api/live/cricket.
 */
export function toLegacyLiveCricketMatch(m: RealMatchSummary): Record<string, unknown> {
  const scores = [...m.homeInnings, ...m.awayInnings].map((inn) => ({
    runs: inn.runs,
    wickets: inn.wickets,
    overs: inn.overs,
    inningLabel: inn.superOver ? `${inn.teamName} (Super Over)` : inn.teamName,
    teamName: inn.teamName,
    superOver: inn.superOver,
  }));

  const legacyScoreArray = scores.map((s) => ({
    r: s.runs,
    w: s.wickets,
    o: Number(s.overs) || 0,
    inning: s.inningLabel,
  }));

  return {
    id: m.id,
    external_id: m.slug,
    slug: m.slug,
    match_source: "REAL_LIVE",
    read_only: true,
    name: m.name,
    short_title: m.shortTitle,
    series: m.series,
    competition: m.competition,
    competition_logo: m.competitionLogo,
    competition_popular: m.competitionPopular,
    country: m.country,
    match_type: m.formatLabel.toUpperCase(),
    format_label: m.formatLabel,
    is_international: m.isInternational,
    status: m.resultText || m.statusText,
    status_text: m.statusText,
    normalized_status: m.status,
    result_text: m.resultText,
    winner: m.winner,
    margin: null,
    venue: m.venue || "Venue not supplied",
    venue_city: m.venueCity,
    date: m.scheduledTime || "",
    teams: [m.home, m.away],
    home: m.home,
    away: m.away,
    home_logo: m.homeLogo,
    away_logo: m.awayLogo,
    home_score_text: m.homeScoreText,
    away_score_text: m.awayScoreText,
    home_innings: m.homeInnings,
    away_innings: m.awayInnings,
    has_super_over: m.hasSuperOver,
    coverage_mlive: m.coverageMlive,
    score: legacyScoreArray,
    scores,
    match_started:
      m.status === "Live" ||
      m.status === "Innings Break" ||
      m.status === "Delayed" ||
      m.status === "Completed",
    match_ended: m.status === "Completed" || m.status === "Abandoned" || m.status === "Cancelled",
    has_ball_by_ball: m.hasBallByBall === true,
    source: m.source,
    attribution: m.attribution,
    attribution_url: m.attributionUrl,
    fetched_at: m.fetchedAt,
  };
}
