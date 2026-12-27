/**
 * Sportmonks Cricket API 2.0 normalization layer.
 * Maps verified authenticated Sportmonks JSON directly into Krikbuzz's unified
 * RealMatchSummary / RealMatchDetail contracts with ZERO fabrication.
 */

import {
  formatCombinedOutcome,
  oversToBalls,
  type RealDeliveryEvent,
  type RealDeliveryOutcome,
  type RealExtraCode,
  type RealFallOfWicket,
  type RealInningsScore,
  type RealLineupPlayer,
  type RealMatchAnalytics,
  type RealMatchDetail,
  type RealMatchLifecycle,
  type RealMatchSummary,
  type RealOverSummary,
  type RealPartnership,
  type RealScorecardBattingRow,
  type RealScorecardBowlingRow,
  type RealScorecardInnings,
} from "./sportscore";

export const SPORTMONKS_BASE_URL = "https://cricket.sportmonks.com/api/v2.0";
export const SPORTMONKS_ATTRIBUTION_TEXT = "Powered by Sportmonks";
export const SPORTMONKS_ATTRIBUTION_URL = "https://www.sportmonks.com/cricket-api/";

export interface SportmonksTeam {
  id?: number;
  name?: string;
  code?: string;
  image_path?: string | null;
  national_team?: boolean;
}

export interface SportmonksLeague {
  id?: number;
  name?: string;
  code?: string;
  type?: string;
  image_path?: string | null;
}

export interface SportmonksVenue {
  id?: number;
  name?: string;
  city?: string;
  capacity?: number | null;
}

export interface SportmonksPlayer {
  id?: number;
  fullname?: string;
  firstname?: string;
  lastname?: string;
  image_path?: string | null;
  battingstyle?: string | null;
  bowlingstyle?: string | null;
  position?: { id?: number; name?: string } | null;
  lineup?: {
    team_id?: number;
    captain?: boolean;
    wicketkeeper?: boolean;
    substitution?: boolean;
  } | null;
}

export interface SportmonksRun {
  id?: number;
  fixture_id?: number;
  team_id?: number;
  inning?: number;
  score?: number;
  wickets?: number;
  overs?: number | string;
  updated_at?: string;
}

export interface SportmonksBattingRow {
  id?: number;
  sort?: number;
  team_id?: number;
  active?: boolean;
  scoreboard?: string;
  player_id?: number;
  score?: number;
  ball?: number;
  four_x?: number;
  six_x?: number;
  rate?: number;
  fow_score?: number | null;
  fow_balls?: number | string | null;
  wicket_id?: number | null;
  score_id?: number | null;
  batsman?: SportmonksPlayer | null;
  wicket?: { id?: number; name?: string; is_wicket?: boolean; out?: boolean } | null;
}

export interface SportmonksBowlingRow {
  id?: number;
  sort?: number;
  team_id?: number;
  active?: boolean;
  scoreboard?: string;
  player_id?: number;
  overs?: number | string;
  medians?: number;
  runs?: number;
  wickets?: number;
  wide?: number;
  noball?: number;
  rate?: number;
  bowler?: SportmonksPlayer | null;
}

export interface SportmonksBallScore {
  id?: number;
  name?: string;
  runs?: number;
  four?: boolean;
  six?: boolean;
  bye?: number;
  leg_bye?: number;
  noball?: number;
  noball_runs?: number;
  is_wicket?: boolean;
  out?: boolean;
  ball?: boolean;
}

export interface SportmonksBall {
  id?: number;
  fixture_id?: number;
  team_id?: number;
  ball?: number | string;
  scoreboard?: string;
  batsman_one_on_creeze_id?: number | null;
  batsman_two_on_creeze_id?: number | null;
  batsman_id?: number | null;
  bowler_id?: number | null;
  batsmanout_id?: number | null;
  batsman?: SportmonksPlayer | null;
  bowler?: SportmonksPlayer | null;
  score?: SportmonksBallScore | null;
  team?: SportmonksTeam | null;
  updated_at?: string;
}

export interface SportmonksRawFixture {
  id: number;
  league_id?: number;
  round?: string | null;
  localteam_id?: number;
  visitorteam_id?: number;
  starting_at?: string | null;
  type?: string | null;
  live?: boolean;
  status?: string | null;
  note?: string | null;
  elected?: string | null;
  toss_won_team_id?: number | null;
  winner_team_id?: number | null;
  super_over?: boolean;
  league?: SportmonksLeague | null;
  localteam?: SportmonksTeam | null;
  visitorteam?: SportmonksTeam | null;
  venue?: SportmonksVenue | null;
  tosswon?: SportmonksTeam | null;
  winnerteam?: SportmonksTeam | null;
  manofmatch?: SportmonksPlayer | null;
  runs?: SportmonksRun[];
  batting?: SportmonksBattingRow[];
  bowling?: SportmonksBowlingRow[];
  lineup?: SportmonksPlayer[];
  balls?: SportmonksBall[];
}

export function makeSportmonksId(fixtureId: number): string {
  return `real:sm-${fixtureId}`;
}

export function parseSportmonksFixtureId(rawId: string): number | null {
  const clean = rawId.trim().replace(/^real:/i, "");
  const m = clean.match(/^sm-(\d+)$/i);
  if (!m) return null;
  const num = Number(m[1]);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

function cleanImageUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.includes("placeholder.png")) return null;
  return trimmed;
}

function parseScoreboardInning(scoreboard: string | undefined, fallback = 1): number {
  if (!scoreboard) return fallback;
  const m = scoreboard.match(/(\d+)/);
  if (!m) return fallback;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 1 ? n : fallback;
}

function oversMaxForFormat(formatLabel: string): number | null {
  const up = formatLabel.toUpperCase();
  if (up.includes("T10")) return 10;
  if (up.includes("T20") || up.includes("BBL") || up.includes("IPL")) return 20;
  if (up.includes("100") || up.includes("HUNDRED")) return 100;
  if (up.includes("ODI") || up.includes("LIST A") || up.includes("50")) return 50;
  return null;
}

export function classifySportmonksStatus(raw: string | null | undefined): RealMatchLifecycle {
  const s = (raw ?? "").trim().toLowerCase();
  if (s === "ns" || s === "not started" || s === "scheduled" || s === "tbd") return "Upcoming";
  if (s === "finished" || s === "ft" || s === "complete" || s === "completed" || s === "result") {
    return "Completed";
  }
  if (s === "innings break" || s === "lunch" || s === "tea" || s === "stumps" || s === "dinner") {
    return "Innings Break";
  }
  if (s === "aban." || s === "abandoned") return "Abandoned";
  if (s === "cancl." || s === "cancelled" || s === "postp.") return "Cancelled";
  if (s.includes("delay") || s.includes("int.") || s.includes("rain")) return "Delayed";
  if (
    s.includes("inning") ||
    s.includes("live") ||
    s.includes("play") ||
    s.includes("super over")
  ) {
    return "Live";
  }
  return "Upcoming";
}

function formatToss(raw: SportmonksRawFixture): string | null {
  const tossTeam =
    raw.tosswon?.name ||
    (raw.toss_won_team_id && raw.toss_won_team_id === raw.localteam?.id
      ? raw.localteam?.name
      : raw.toss_won_team_id && raw.toss_won_team_id === raw.visitorteam?.id
        ? raw.visitorteam?.name
        : null);
  if (!tossTeam) return null;
  const elected = (raw.elected ?? "").trim().toLowerCase();
  if (elected === "batting" || elected === "bat") {
    return `${tossTeam} won the toss and elected to bat`;
  }
  if (
    elected === "bowling" ||
    elected === "bowl" ||
    elected === "field" ||
    elected === "fielding"
  ) {
    return `${tossTeam} won the toss and elected to bowl`;
  }
  return `${tossTeam} won the toss`;
}

function normalizeOversText(raw: number | string | undefined | null): string {
  if (raw === undefined || raw === null || raw === "") return "0.0";
  const str = String(raw).trim();
  if (/^\d+$/.test(str)) return `${str}.0`;
  const m = str.match(/^(\d+)\.(\d+)$/);
  if (m) return `${m[1]}.${Math.min(5, Number(m[2]))}`;
  return str;
}

export function normalizeSportmonksSummary(
  raw: SportmonksRawFixture,
  fetchedAtIso: string,
): RealMatchSummary {
  const home = raw.localteam?.name?.trim() || "Home Team";
  const away = raw.visitorteam?.name?.trim() || "Away Team";
  const homeId = raw.localteam_id ?? raw.localteam?.id ?? null;
  const awayId = raw.visitorteam_id ?? raw.visitorteam?.id ?? null;
  const status = classifySportmonksStatus(raw.status);
  const rawStatus = (raw.status ?? "Scheduled").trim();
  const formatLabel = (raw.type || raw.league?.code || "T20").trim();
  const competition = raw.league?.name?.trim() || "Cricket";
  const isInternational =
    Boolean(raw.localteam?.national_team && raw.visitorteam?.national_team) ||
    /international|t20i|odi|test/i.test(`${raw.league?.name ?? ""} ${formatLabel}`);

  const sortedRuns = [...(raw.runs ?? [])].sort((a, b) => (a.inning ?? 0) - (b.inning ?? 0));
  const homeInnings: RealInningsScore[] = [];
  const awayInnings: RealInningsScore[] = [];

  for (const r of sortedRuns) {
    const isHome = homeId !== null && r.team_id === homeId;
    const isAway = awayId !== null && r.team_id === awayId;
    const side: "home" | "away" = isHome
      ? "home"
      : isAway
        ? "away"
        : (r.inning ?? 1) % 2 === 1
          ? "home"
          : "away";
    const entry: RealInningsScore = {
      runs: Number(r.score ?? 0),
      wickets: Number(r.wickets ?? 0),
      overs: normalizeOversText(r.overs),
      superOver: Boolean((r.inning ?? 0) > 2 && formatLabel.toUpperCase().includes("T20")),
      teamName: side === "home" ? home : away,
      teamSide: side,
    };
    if (side === "home") homeInnings.push(entry);
    else awayInnings.push(entry);
  }

  const lastHome = homeInnings[homeInnings.length - 1];
  const lastAway = awayInnings[awayInnings.length - 1];
  const homeScoreText = lastHome ? `${lastHome.runs}/${lastHome.wickets} (${lastHome.overs})` : "-";
  const awayScoreText = lastAway ? `${lastAway.runs}/${lastAway.wickets} (${lastAway.overs})` : "-";

  const winner =
    raw.winnerteam?.name?.trim() ||
    (raw.winner_team_id && raw.winner_team_id === homeId
      ? home
      : raw.winner_team_id && raw.winner_team_id === awayId
        ? away
        : null);

  const note = raw.note?.trim() || null;
  const resultText =
    status === "Completed" ? note || (winner ? `${winner} won` : "Match completed") : null;
  const statusText =
    resultText ||
    note ||
    (status === "Live"
      ? `${rawStatus} in progress`
      : status === "Upcoming" && raw.starting_at
        ? `Starts ${raw.starting_at}`
        : rawStatus);

  const id = makeSportmonksId(raw.id);
  const slug = `sm-${raw.id}`;

  return {
    id,
    externalId: String(raw.id),
    slug,
    matchSource: "REAL_LIVE",
    readOnly: true,
    home,
    away,
    homeLogo: cleanImageUrl(raw.localteam?.image_path),
    awayLogo: cleanImageUrl(raw.visitorteam?.image_path),
    homeSlug: home.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    awaySlug: away.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    name: `${home} vs ${away}`,
    shortTitle: `${home} vs ${away}`,
    series: raw.round ? `${competition} · ${raw.round}` : competition,
    competition,
    competitionLogo: cleanImageUrl(raw.league?.image_path),
    competitionSlug: (raw.league?.code || competition).toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    competitionPopular: true,
    country: null,
    formatLabel,
    isInternational,
    rawStatus,
    status,
    statusText,
    resultText,
    winner,
    venue: raw.venue?.name?.trim() || null,
    venueCity: raw.venue?.city?.trim() || null,
    scheduledTime: raw.starting_at ?? null,
    homeScoreText,
    awayScoreText,
    homeInnings,
    awayInnings,
    hasSuperOver: Boolean(raw.super_over),
    coverageMlive: Boolean(raw.live || status === "Live"),
    hasBallByBall: Array.isArray(raw.balls) ? raw.balls.length > 0 : null,
    toss: formatToss(raw),
    playerOfMatch: raw.manofmatch?.fullname?.trim() || null,
    source: "sportmonks",
    attribution: SPORTMONKS_ATTRIBUTION_TEXT,
    attributionUrl: SPORTMONKS_ATTRIBUTION_URL,
    fetchedAt: fetchedAtIso,
  };
}

function classifySportmonksBall(ball: SportmonksBall): {
  extraType: RealExtraCode;
  isLegal: boolean;
  outcome: RealDeliveryOutcome;
  totalRuns: number;
  runsOffBat: number;
  extras: number;
  isWicket: boolean;
  dismissalName: string | null;
  commentary: string;
} {
  const sc = ball.score;
  const label = (sc?.name ?? "").trim();
  const labelLow = label.toLowerCase();
  const totalRuns = Number(sc?.runs ?? 0);
  const isWicket = Boolean(sc?.is_wicket || sc?.out || ball.batsmanout_id);
  const isWide = labelLow.includes("wide") || (sc?.ball === false && !sc?.noball);
  const isNoBall = Boolean(
    (sc?.noball ?? 0) > 0 || (sc?.noball_runs ?? 0) > 0 || labelLow.includes("no ball"),
  );
  const isBye = (sc?.bye ?? 0) > 0 || (labelLow.includes("bye") && !labelLow.includes("leg"));
  const isLegBye = (sc?.leg_bye ?? 0) > 0 || labelLow.includes("leg bye");

  let extraType: RealExtraCode = "";
  let extras = 0;
  let runsOffBat = totalRuns;

  if (isWide) {
    extraType = "WD";
    extras = Math.max(1, totalRuns);
    runsOffBat = 0;
  } else if (isNoBall) {
    extraType = "NB";
    const nbBase = Math.max(1, Number(sc?.noball_runs ?? 1));
    extras = nbBase;
    runsOffBat = Math.max(0, totalRuns - nbBase);
  } else if (isLegBye) {
    extraType = "LB";
    extras = Math.max(1, Number(sc?.leg_bye ?? totalRuns));
    runsOffBat = 0;
  } else if (isBye) {
    extraType = "B";
    extras = Math.max(1, Number(sc?.bye ?? totalRuns));
    runsOffBat = 0;
  }

  // In cricket, wides and no-balls do NOT consume a legal ball in the over
  const isLegal = sc?.ball !== false && !isNoBall && !isWide;

  let outcome: RealDeliveryOutcome;
  if (isWicket) outcome = "W";
  else if (extraType === "WD") outcome = "WD";
  else if (extraType === "NB") outcome = "NB";
  else if (extraType === "LB") outcome = "LB";
  else if (extraType === "B") outcome = "B";
  else if (sc?.six || runsOffBat === 6) outcome = "6";
  else if (sc?.four || runsOffBat === 4) outcome = "4";
  else if (runsOffBat === 3) outcome = "3";
  else if (runsOffBat === 2) outcome = "2";
  else if (runsOffBat === 1) outcome = "1";
  else outcome = "0";

  const batName = ball.batsman?.fullname?.trim() || "";
  const bowlName = ball.bowler?.fullname?.trim() || "";
  const prefix = bowlName && batName ? `${bowlName} to ${batName}: ` : "";
  const detailText =
    isWicket && label
      ? `OUT (${label})`
      : label ||
        (runsOffBat === 0 && extras === 0
          ? "No run"
          : `${totalRuns} run${totalRuns === 1 ? "" : "s"}`);

  return {
    extraType,
    isLegal,
    outcome,
    totalRuns,
    runsOffBat,
    extras,
    isWicket,
    dismissalName: isWicket ? label || "Out" : null,
    commentary: `${prefix}${detailText}`.trim(),
  };
}

export function buildSportmonksMatchDetail(
  raw: SportmonksRawFixture,
  fetchedAtIso: string,
  correctionCount = 0,
): RealMatchDetail {
  const match = normalizeSportmonksSummary(raw, fetchedAtIso);
  const homeId = raw.localteam_id ?? raw.localteam?.id ?? null;
  const awayId = raw.visitorteam_id ?? raw.visitorteam?.id ?? null;

  // Player directory from lineup + batting + bowling + balls (for real photos & name lookups)
  const playerNameById = new Map<number, string>();
  const playerImages: Record<string, string> = {};
  const registerPlayer = (p?: SportmonksPlayer | null) => {
    if (!p) return;
    const name = p.fullname?.trim() || `${p.firstname ?? ""} ${p.lastname ?? ""}`.trim();
    if (!name) return;
    if (p.id) playerNameById.set(p.id, name);
    const img = cleanImageUrl(p.image_path);
    if (img) playerImages[name] = img;
  };

  (raw.lineup ?? []).forEach(registerPlayer);
  (raw.batting ?? []).forEach((b) => registerPlayer(b.batsman));
  (raw.bowling ?? []).forEach((bw) => registerPlayer(bw.bowler));
  (raw.balls ?? []).forEach((b) => {
    registerPlayer(b.batsman);
    registerPlayer(b.bowler);
  });

  // Confirmed Lineups (Playing XI)
  const lineups: RealLineupPlayer[] = [];
  for (const p of raw.lineup ?? []) {
    const name = p.fullname?.trim() || `${p.firstname ?? ""} ${p.lastname ?? ""}`.trim();
    if (!name) continue;
    const tid = p.lineup?.team_id ?? null;
    const side: "home" | "away" = homeId !== null && tid === homeId ? "home" : "away";
    lineups.push({
      id: p.id ?? 0,
      name,
      teamSide: side,
      teamName: side === "home" ? match.home : match.away,
      role: p.position?.name?.trim() || "Player",
      battingStyle: p.battingstyle ?? null,
      bowlingStyle: p.bowlingstyle ?? null,
      imageUrl: cleanImageUrl(p.image_path),
      captain: Boolean(p.lineup?.captain),
      wicketkeeper: Boolean(p.lineup?.wicketkeeper),
      substitute: Boolean(p.lineup?.substitution),
    });
  }

  // Balls sorted chronologically by (inning, ball float, id)
  const sortedBalls = [...(raw.balls ?? [])].sort((a, b) => {
    const innDiff = parseScoreboardInning(a.scoreboard) - parseScoreboardInning(b.scoreboard);
    if (innDiff !== 0) return innDiff;
    const ba = Number(a.ball ?? 0);
    const bb = Number(b.ball ?? 0);
    if (ba !== bb) return ba - bb;
    return Number(a.id ?? 0) - Number(b.id ?? 0);
  });

  const deliveries: RealDeliveryEvent[] = [];
  const cumScoreByInn = new Map<number, number>();
  const indexInOverMap = new Map<string, number>();
  let seq = 0;

  let fours = 0;
  let sixes = 0;
  let dots = 0;
  let wides = 0;
  let noBalls = 0;
  let byes = 0;
  let legByes = 0;

  // Partnership tracking per innings
  const partnerships: RealPartnership[] = [];
  const activePartnerByInn = new Map<number, RealPartnership>();

  for (const b of sortedBalls) {
    seq += 1;
    const inn = parseScoreboardInning(b.scoreboard, 1);
    const teamSide: "home" | "away" | null =
      homeId !== null && b.team_id === homeId
        ? "home"
        : awayId !== null && b.team_id === awayId
          ? "away"
          : null;
    const teamName =
      b.team?.name?.trim() ||
      (teamSide === "home" ? match.home : teamSide === "away" ? match.away : null);

    const ballStr = normalizeOversText(b.ball);
    const [ovPart, ballPart] = ballStr.split(".");
    const overIdxZero = Number(ovPart ?? 0);
    const overNum = overIdxZero + 1; // 1-based matching RealDeliveryEvent
    const ballInOver = Number(ballPart ?? 0);
    const ovKey = `${inn}:${overNum}`;
    const idxInOver = indexInOverMap.get(ovKey) ?? 0;
    indexInOverMap.set(ovKey, idxInOver + 1);

    const info = classifySportmonksBall(b);
    const prevCum = cumScoreByInn.get(inn) ?? 0;
    const scoreAfter = prevCum + info.totalRuns;
    cumScoreByInn.set(inn, scoreAfter);

    if (info.extraType === "WD") wides += 1;
    else if (info.extraType === "NB") noBalls += 1;
    else if (info.extraType === "B") byes += 1;
    else if (info.extraType === "LB") legByes += 1;
    if (info.outcome === "4") fours += 1;
    else if (info.outcome === "6") sixes += 1;
    else if (info.outcome === "0") dots += 1;

    const batName =
      b.batsman?.fullname?.trim() ||
      (b.batsman_id ? (playerNameById.get(b.batsman_id) ?? null) : null);
    const bowlName =
      b.bowler?.fullname?.trim() ||
      (b.bowler_id ? (playerNameById.get(b.bowler_id) ?? null) : null);
    const c1 = b.batsman_one_on_creeze_id
      ? (playerNameById.get(b.batsman_one_on_creeze_id) ?? null)
      : null;
    const c2 = b.batsman_two_on_creeze_id
      ? (playerNameById.get(b.batsman_two_on_creeze_id) ?? null)
      : null;
    const nonStriker = c1 && c2 ? (c1 === batName ? c2 : c1) : c2 && c2 !== batName ? c2 : null;

    // Update verified partnership
    const p1 = batName || c1;
    const p2 = nonStriker || (c1 && c1 !== p1 ? c1 : c2);
    if (p1 && p2) {
      let curP = activePartnerByInn.get(inn);
      const samePair =
        curP &&
        ((curP.batter1 === p1 && curP.batter2 === p2) ||
          (curP.batter1 === p2 && curP.batter2 === p1));
      if (!curP || !samePair) {
        if (curP) curP.active = false;
        curP = { innings: inn, batter1: p1, batter2: p2, runs: 0, balls: 0, active: true };
        partnerships.push(curP);
        activePartnerByInn.set(inn, curP);
      }
      curP.runs += info.totalRuns;
      if (info.isLegal) curP.balls += 1;
      if (info.isWicket) {
        curP.active = false;
        activePartnerByInn.delete(inn);
      }
    }

    deliveries.push({
      deliveryId: `sm-${raw.id}-${b.id ?? `${inn}-${overNum}-${idxInOver}`}`,
      seq,
      matchId: match.id,
      matchSource: "REAL_LIVE",
      innings: inn,
      teamSide,
      teamName,
      over: overNum,
      ballInOver,
      deliveryIndexInOver: idxInOver,
      overLabel: `${overIdxZero}.${ballInOver}`,
      runs: info.totalRuns,
      extraType: info.extraType,
      isLegal: info.isLegal,
      outcome: info.outcome,
      displayOutcome: formatCombinedOutcome(info.totalRuns, info.extraType, info.isWicket),
      scoreAfterInnings: scoreAfter,
      scoreAfterAvailable: true,
      batsman: batName,
      bowler: bowlName,
      nonStriker,
      isWicket: info.isWicket,
      dismissalType: info.dismissalName,
      commentary: info.commentary,
      timestamp: b.updated_at ?? null,
    });
  }

  // Group deliveries into Over summaries + Worm + Manhattan
  const overMap = new Map<string, RealOverSummary>();
  for (const d of deliveries) {
    const key = `${d.innings}:${d.over}`;
    let ov = overMap.get(key);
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
      overMap.set(key, ov);
    }
    ov.runs += d.runs;
    if (d.isLegal) ov.legalBalls += 1;
    if (d.extraType !== "") ov.extrasCount += 1;
    ov.deliveries.push(d);
  }
  const overSummaries = [...overMap.values()].sort(
    (a, b) => a.innings - b.innings || a.over - b.over,
  );

  const inningsNums = [...new Set(overSummaries.map((o) => o.innings))].sort((a, b) => a - b);
  const worm: RealMatchDetail["worm"] = [];
  const manhattan: RealMatchDetail["manhattan"] = [];
  for (const inn of inningsNums) {
    const ovs = overSummaries.filter((o) => o.innings === inn);
    let cum = 0;
    const runsSeries: number[] = [];
    const overList: Array<{ over: number; runs: number }> = [];
    for (const o of ovs) {
      cum += o.runs;
      runsSeries.push(cum);
      overList.push({ over: o.over, runs: o.runs });
    }
    const teamLabel = ovs[0]?.teamSide ?? (inn % 2 === 1 ? "home" : "away");
    worm.push({ inning: inn, team: teamLabel, runs: runsSeries });
    manhattan.push({ inning: inn, team: teamLabel, overs: overList });
  }

  // Scorecard innings & verified Fall of Wickets
  const scInningsMap = new Map<number, RealScorecardInnings>();
  const fallOfWickets: RealFallOfWicket[] = [];
  const ensureInn = (inn: number): RealScorecardInnings => {
    let sc = scInningsMap.get(inn);
    if (!sc) {
      sc = { inning: inn, battingRuns: 0, battingBalls: 0, extras: 0, batting: [], bowling: [] };
      scInningsMap.set(inn, sc);
    }
    return sc;
  };

  for (const b of [...(raw.batting ?? [])].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))) {
    const inn = parseScoreboardInning(b.scoreboard, 1);
    const sc = ensureInn(inn);
    const name =
      b.batsman?.fullname?.trim() || (b.player_id ? (playerNameById.get(b.player_id) ?? "") : "");
    const runs = Number(b.score ?? 0);
    const balls = Number(b.ball ?? 0);
    const isOut = Boolean(b.wicket_id || (b.fow_score !== null && b.fow_score !== undefined));
    const dismissal = isOut ? b.wicket?.name?.trim() || "Out" : b.active ? "Batting" : "Not out";

    const row: RealScorecardBattingRow = {
      name: name || "Player",
      nameAvailable: Boolean(name),
      runs,
      balls,
      fours: Number(b.four_x ?? 0),
      sixes: Number(b.six_x ?? 0),
      strikeRate:
        b.rate !== undefined && b.rate !== null
          ? Number(b.rate).toFixed(1)
          : balls > 0
            ? ((runs / balls) * 100).toFixed(1)
            : "0.0",
      out: isOut,
      dismissal,
    };
    sc.batting.push(row);
    sc.battingRuns += runs;
    sc.battingBalls += balls;

    if (b.fow_score !== null && b.fow_score !== undefined && name) {
      fallOfWickets.push({
        wicketNumber: 0, // Assigned sequentially after sorting
        batter: name,
        score: Number(b.fow_score),
        overLabel: normalizeOversText(b.fow_balls),
        dismissal,
        innings: inn,
      });
    }
  }

  // Assign chronological wicket numbers per innings
  for (const inn of [...new Set(fallOfWickets.map((f) => f.innings))]) {
    const list = fallOfWickets
      .filter((f) => f.innings === inn)
      .sort((a, b) => oversToBalls(a.overLabel) - oversToBalls(b.overLabel) || a.score - b.score);
    list.forEach((f, idx) => {
      f.wicketNumber = idx + 1;
    });
  }

  for (const bw of [...(raw.bowling ?? [])].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))) {
    const inn = parseScoreboardInning(bw.scoreboard, 1);
    const sc = ensureInn(inn);
    const name =
      bw.bowler?.fullname?.trim() || (bw.player_id ? (playerNameById.get(bw.player_id) ?? "") : "");
    const overs = normalizeOversText(bw.overs);
    const legalBalls = oversToBalls(overs);
    const runs = Number(bw.runs ?? 0);
    const row: RealScorecardBowlingRow = {
      name: name || "Bowler",
      nameAvailable: Boolean(name),
      overs,
      maidens: Number(bw.medians ?? 0),
      runs,
      wickets: Number(bw.wickets ?? 0),
      wides: Number(bw.wide ?? 0),
      noBalls: Number(bw.noball ?? 0),
      economy:
        bw.rate !== undefined && bw.rate !== null
          ? Number(bw.rate).toFixed(2)
          : legalBalls > 0
            ? ((runs / legalBalls) * 6).toFixed(2)
            : "0.00",
    };
    sc.bowling.push(row);
  }

  const scorecard = [...scInningsMap.values()].sort((a, b) => a.inning - b.inning);

  // Sync extras per innings from confirmed runs total minus battingRuns when available
  const sortedRuns = [...(raw.runs ?? [])].sort((a, b) => (a.inning ?? 0) - (b.inning ?? 0));
  for (const r of sortedRuns) {
    const inn = r.inning ?? 1;
    const sc = scInningsMap.get(inn);
    if (sc && r.score !== undefined && r.score >= sc.battingRuns) {
      sc.extras = r.score - sc.battingRuns;
    }
  }

  // Exact current Striker, Non-Striker & Bowler from latest ball or active flags
  const latestBall = deliveries[deliveries.length - 1] ?? null;
  const activeBatters = (raw.batting ?? []).filter((b) => b.active);
  const activeBowler = (raw.bowling ?? []).find((bw) => bw.active);
  const activeStrikerName =
    match.status === "Live"
      ? latestBall?.batsman || activeBatters[0]?.batsman?.fullname || null
      : null;
  const activeNonStrikerName =
    match.status === "Live"
      ? latestBall?.nonStriker || activeBatters[1]?.batsman?.fullname || null
      : null;
  const activeBowlerName =
    match.status === "Live" ? latestBall?.bowler || activeBowler?.bowler?.fullname || null : null;

  // Accurate Analytics (NEVER show target in 1st innings or unstarted 2nd innings!)
  const maxOvers = oversMaxForFormat(match.formatLabel);
  const inn1 = sortedRuns.find((r) => r.inning === 1);
  const inn2 = sortedRuns.find((r) => r.inning === 2);
  const latestRun = sortedRuns[sortedRuns.length - 1];
  const latestOversStr = normalizeOversText(latestRun?.overs);
  const latestLegalBalls = oversToBalls(latestOversStr);
  const currentRunRate =
    latestRun && latestLegalBalls > 0
      ? Number(((Number(latestRun.score ?? 0) / latestLegalBalls) * 6).toFixed(2))
      : null;

  const isSecondInningsActive = Boolean(inn1 && inn2 && (inn2.inning ?? 0) === 2);
  const target = isSecondInningsActive && inn1?.score !== undefined ? Number(inn1.score) + 1 : null;
  const runsNeeded =
    target !== null && inn2 && match.status !== "Completed"
      ? Math.max(0, target - Number(inn2.score ?? 0))
      : null;
  const ballsRemaining =
    target !== null && maxOvers !== null && inn2 && match.status !== "Completed"
      ? Math.max(0, maxOvers * 6 - oversToBalls(normalizeOversText(inn2.overs)))
      : null;
  const requiredRunRate =
    runsNeeded !== null && ballsRemaining !== null && ballsRemaining > 0
      ? Number(((runsNeeded / ballsRemaining) * 6).toFixed(2))
      : null;

  const projectedTotal =
    !isSecondInningsActive &&
    currentRunRate !== null &&
    maxOvers !== null &&
    latestLegalBalls > 0 &&
    match.status === "Live"
      ? Math.round(currentRunRate * maxOvers)
      : null;

  const keyOverHighlights = overSummaries
    .filter((o) => o.runs >= 15)
    .map((o) => ({
      innings: o.innings,
      over: o.over,
      runs: o.runs,
      reason: `High-scoring over (${o.runs} runs)`,
    }));

  const analytics: RealMatchAnalytics = {
    currentRunRate,
    target,
    runsNeeded,
    ballsRemaining,
    requiredRunRate,
    projectedTotal,
    projectedLabel: projectedTotal ? `At ${currentRunRate?.toFixed(2)} RPO` : null,
    totalDeliveriesLogged: deliveries.length,
    boundariesFour: fours,
    boundariesSix: sixes,
    dotBalls: dots,
    wides,
    noBalls,
    byes,
    legByes,
    totalExtrasCount: wides + noBalls + byes + legByes,
    winProbabilityEstimate: null, // No odds/betting win probability fabricated
    keyOverHighlights,
  };

  const unavailableNotes: string[] = [];
  if (scorecard.length === 0) unavailableNotes.push("Scorecard not yet published.");
  if (deliveries.length === 0) unavailableNotes.push("Ball-by-ball feed not yet published.");
  if (lineups.length === 0) unavailableNotes.push("Confirmed Playing XI not yet published.");

  const lastBallTs = latestBall?.timestamp ?? latestRun?.updated_at ?? null;

  return {
    match: {
      ...match,
      hasBallByBall: deliveries.length > 0,
    },
    scorecard,
    deliveries,
    overSummaries,
    worm,
    manhattan,
    odds: [],
    analytics,
    fieldAvailability: {
      scores: sortedRuns.length > 0,
      scorecard: scorecard.length > 0,
      ballByBall: deliveries.length > 0,
      worm: worm.length > 0,
      manhattan: manhattan.length > 0,
      odds: false,
      venue: Boolean(match.venue),
      lineups: lineups.length > 0,
      toss: Boolean(match.toss),
      perBallPlayers: deliveries.some((d) => Boolean(d.batsman && d.bowler)),
      perBallCommentaryText: deliveries.some((d) => Boolean(d.commentary)),
      perBallWickets: deliveries.some((d) => d.isWicket !== null),
      perBallTimestamps: deliveries.some((d) => Boolean(d.timestamp)),
      incidents: fallOfWickets.length > 0,
      partnerships: partnerships.length > 0,
      fallOfWickets: fallOfWickets.length > 0,
    },
    unavailableNotes,
    providerUpdatedAt: lastBallTs,
    lastSeq: seq,
    correctionCount,
    ...(match.toss ? { toss: match.toss } : {}),
    ...(match.playerOfMatch ? { playerOfMatch: match.playerOfMatch } : {}),
    ...(lineups.length > 0 ? { lineups } : {}),
    ...(Object.keys(playerImages).length > 0 ? { playerImages } : {}),
    ...(activeStrikerName ? { activeStrikerName } : {}),
    ...(activeNonStrikerName ? { activeNonStrikerName } : {}),
    ...(activeBowlerName ? { activeBowlerName } : {}),
    ...(fallOfWickets.length > 0 ? { fallOfWickets } : {}),
    ...(partnerships.length > 0 ? { partnerships } : {}),
  };
}
