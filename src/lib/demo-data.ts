// All data in this file is invented sample data for the frontend preview.
// Teams, players, scores and fixtures are fictional.

export type TeamCode = "HBH" | "CPC" | "DSF" | "NTW" | "CMR" | "RYT";

export type Team = { code: TeamCode; name: string; hue: number };

export const teams: Record<TeamCode, Team> = {
  HBH: { code: "HBH", name: "Harbour Hurricanes", hue: 252 },
  CPC: { code: "CPC", name: "Capital Chargers", hue: 25 },
  DSF: { code: "DSF", name: "Desert Falcons", hue: 75 },
  NTW: { code: "NTW", name: "Northern Wolves", hue: 300 },
  CMR: { code: "CMR", name: "Coastal Mariners", hue: 195 },
  RYT: { code: "RYT", name: "Royal Titans", hue: 148 },
};

export type MatchStatus = "live" | "upcoming" | "result";

export type MatchSummary = {
  id: string;
  series: string;
  venue: string;
  status: MatchStatus;
  note: string;
  home: TeamCode;
  away: TeamCode;
  homeScore?: string;
  homeOvers?: string;
  awayScore?: string;
  awayOvers?: string;
  when?: string;
};

export const liveMatches: MatchSummary[] = [
  {
    id: "m1",
    series: "Demo Premier League · Match 24",
    venue: "Skyline Oval",
    status: "live",
    note: "Hurricanes need 16 runs from 10 balls",
    home: "CPC",
    away: "HBH",
    homeScore: "201/6",
    homeOvers: "20.0",
    awayScore: "186/4",
    awayOvers: "18.2",
  },
  {
    id: "m2",
    series: "Demo Premier League · Match 25",
    venue: "Dune Park Arena",
    status: "live",
    note: "Falcons chose to bat first",
    home: "DSF",
    away: "NTW",
    homeScore: "94/2",
    homeOvers: "11.4",
  },
];

export const upcomingMatches: MatchSummary[] = [
  {
    id: "u1",
    series: "Match 26",
    venue: "Mariner Bay Ground",
    status: "upcoming",
    note: "Starts in 1 day",
    home: "CMR",
    away: "RYT",
    when: "Tomorrow · 7:30 PM",
  },
  {
    id: "u2",
    series: "Match 27",
    venue: "Skyline Oval",
    status: "upcoming",
    note: "Starts in 2 days",
    home: "HBH",
    away: "DSF",
    when: "Sat · 3:30 PM",
  },
  {
    id: "u3",
    series: "Match 28",
    venue: "Wolf Den Stadium",
    status: "upcoming",
    note: "Starts in 3 days",
    home: "NTW",
    away: "CPC",
    when: "Sun · 7:30 PM",
  },
];

export const recentMatches: MatchSummary[] = [
  {
    id: "r1",
    series: "Match 23",
    venue: "Titan Fields",
    status: "result",
    note: "Titans won by 22 runs",
    home: "RYT",
    away: "NTW",
    homeScore: "178/7",
    homeOvers: "20.0",
    awayScore: "156/9",
    awayOvers: "20.0",
  },
  {
    id: "r2",
    series: "Match 22",
    venue: "Mariner Bay Ground",
    status: "result",
    note: "Mariners won by 6 wickets",
    home: "DSF",
    away: "CMR",
    homeScore: "149/8",
    homeOvers: "20.0",
    awayScore: "153/4",
    awayOvers: "18.1",
  },
  {
    id: "r3",
    series: "Match 21",
    venue: "Skyline Oval",
    status: "result",
    note: "Chargers won by 3 runs",
    home: "CPC",
    away: "RYT",
    homeScore: "192/5",
    homeOvers: "20.0",
    awayScore: "189/8",
    awayOvers: "20.0",
  },
];

// ---- Featured match (Match Centre) ----

export const featured = {
  series: "Demo Premier League · Match 24",
  venue: "Skyline Oval",
  batting: "HBH" as TeamCode,
  bowling: "CPC" as TeamCode,
  runs: 186,
  wickets: 4,
  overs: "18.2",
  target: 202,
  firstInnings: { runs: 201, wickets: 6, overs: "20.0" },
  need: { runs: 16, balls: 10 },
  runRate: 10.15,
  requiredRate: 9.6,
  winChance: 64,
  thisOver: ["4", "1"],
  lastOver: ["6", "1", "4", "1", "0", "0"],
  batters: [
    { name: "Arjun Mehra", runs: 78, balls: 44, fours: 6, sixes: 5, sr: 177.27, onStrike: false },
    { name: "Liam Carter", runs: 23, balls: 12, fours: 2, sixes: 1, sr: 191.67, onStrike: true },
  ],
  bowler: { name: "Dev Sandhu", overs: "3.2", maidens: 0, runs: 34, wickets: 2, econ: 10.2 },
};

export const battingCard = [
  { name: "Ravi Fernando", how: "c Naidoo b Sandhu", runs: 31, balls: 21, fours: 4, sixes: 1 },
  { name: "Theo Blake", how: "b Naidoo", runs: 12, balls: 11, fours: 2, sixes: 0 },
  { name: "Arjun Mehra", how: "not out", runs: 78, balls: 44, fours: 6, sixes: 5 },
  { name: "Sami Qureshi", how: "c Whitlock b Sandhu", runs: 24, balls: 15, fours: 2, sixes: 2 },
  { name: "Nico Okafor", how: "lbw b Rahim", runs: 9, balls: 7, fours: 0, sixes: 1 },
  { name: "Liam Carter", how: "not out", runs: 23, balls: 12, fours: 2, sixes: 1 },
];

export const bowlingCard = [
  { name: "Dev Sandhu", overs: "3.2", maidens: 0, runs: 34, wickets: 2 },
  { name: "Imran Rahim", overs: "4.0", maidens: 0, runs: 41, wickets: 1 },
  { name: "Jack Whitlock", overs: "4.0", maidens: 0, runs: 38, wickets: 0 },
  { name: "Pravin Naidoo", overs: "4.0", maidens: 0, runs: 36, wickets: 1 },
  { name: "Kofi Adeyemi", overs: "3.0", maidens: 0, runs: 31, wickets: 0 },
];

export type BallKind = "run" | "four" | "six" | "wicket" | "dot";

export const commentary: {
  over: string;
  kind: BallKind;
  result: string;
  title: string;
  text: string;
}[] = [
  {
    over: "18.2",
    kind: "run",
    result: "1",
    title: "Sandhu to Mehra, 1 run",
    text: "Slower ball into the pitch, worked calmly to deep midwicket. Carter back on strike.",
  },
  {
    over: "18.1",
    kind: "four",
    result: "4",
    title: "Sandhu to Mehra, FOUR",
    text: "Full and wide, and Mehra carves it over point. One bounce into the boards.",
  },
  {
    over: "17.6",
    kind: "dot",
    result: "0",
    title: "Rahim to Carter, no run",
    text: "Yorker on the base of off stump, dug out back to the bowler.",
  },
  {
    over: "17.5",
    kind: "dot",
    result: "0",
    title: "Rahim to Carter, no run",
    text: "Beaten outside off. Good change of pace, Carter swings and misses.",
  },
  {
    over: "17.4",
    kind: "run",
    result: "1",
    title: "Rahim to Mehra, 1 run",
    text: "Pushed down to long-on for an easy single.",
  },
  {
    over: "17.3",
    kind: "four",
    result: "4",
    title: "Rahim to Mehra, FOUR",
    text: "Short and it sits up. Pulled hard in front of square, no chance for the sweeper.",
  },
  {
    over: "17.2",
    kind: "run",
    result: "1",
    title: "Rahim to Carter, 1 run",
    text: "Tapped into the off side and they scamper through.",
  },
  {
    over: "17.1",
    kind: "six",
    result: "6",
    title: "Rahim to Carter, SIX",
    text: "Length ball in the slot and Carter launches it straight back over the sight screen.",
  },
];

export const oversHBH = [8, 11, 6, 14, 9, 12, 7, 10, 5, 13, 9, 11, 8, 15, 12, 10, 9, 12, 5];
export const oversCPC = [7, 9, 12, 6, 10, 13, 8, 7, 11, 9, 6, 12, 10, 14, 8, 11, 13, 9, 12, 14];

export const matchStats = [
  { label: "Fours", a: 16, b: 18 },
  { label: "Sixes", a: 11, b: 9 },
  { label: "Powerplay runs", a: 60, b: 57 },
  { label: "Dot balls", a: 31, b: 38 },
  { label: "Best partnership", a: 68, b: 74 },
];

export const journey = [
  {
    over: "Toss",
    title: "Chargers bat first",
    text: "Capital Chargers win the toss and choose to bat under lights.",
  },
  {
    over: "20.0",
    title: "Chargers post 201/6",
    text: "A late surge of 26 from the last two overs sets a target of 202.",
  },
  {
    over: "6.0",
    title: "Powerplay: 60/1",
    text: "Hurricanes stay three runs ahead of the Chargers at the same stage.",
  },
  {
    over: "11.2",
    title: "Mehra reaches fifty",
    text: "Fifty from 29 balls, brought up with a six over long-off.",
  },
  {
    over: "14.3",
    title: "Okafor falls, 144/4",
    text: "Trapped in front by Rahim. Carter walks in with 58 still needed.",
  },
  {
    over: "18.2",
    title: "16 needed from 10",
    text: "Mehra and Carter have added 42 from 23 balls.",
  },
];

export const leaderboard = [
  { name: "SixHitter_Sana", points: 2480 },
  { name: "YorkerKing", points: 2310 },
  { name: "CoverDriveDan", points: 2195 },
  { name: "GullyGuru", points: 2040 },
  { name: "You (demo)", points: 1875 },
];
