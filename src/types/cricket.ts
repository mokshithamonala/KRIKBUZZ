import type { TeamCode } from "@/lib/demo-data";

export type Role = "FAN" | "ADMIN";

export type DetailedMatchStatus =
  | "UPCOMING"
  | "LIVE"
  | "INNINGS_BREAK"
  | "RAIN_DELAY"
  | "SUSPENDED"
  | "COMPLETED"
  | "ABANDONED"
  | "OFFLINE";

export type MatchFormat = "T20" | "ODI" | "TEST";

export type ExtraType = "none" | "wide" | "no-ball" | "bye" | "leg-bye" | "penalty";

export type DismissalType =
  | "bowled"
  | "caught"
  | "lbw"
  | "run-out"
  | "stumped"
  | "hit-wicket";

export type DeliveryOutcome =
  | "dot"
  | "1"
  | "2"
  | "3"
  | "4"
  | "6"
  | "W"
  | "WD"
  | "NB"
  | "B"
  | "LB";

export type CommentaryStyle =
  | "beginner"
  | "expert"
  | "exciting"
  | "statistical"
  | "simple"
  | "tactical";

export type CommentaryLanguage =
  | "en"
  | "hi"
  | "te"
  | "ta"
  | "ml"
  | "kn";

export type ConnectivityMode = "NORMAL" | "DATA_SAVER" | "EMERGENCY";

export type ExplanationLevel = "beginner" | "intermediate" | "expert";

export type ConnectionStatus =
  | "LIVE_DEMO"
  | "CONNECTED"
  | "RECONNECTING"
  | "REPLAYING"
  | "OFFLINE";

export interface User {
  id: string;
  username: string;
  displayName: string;
  email: string;
  role: Role;
  bio: string;
  avatarInitials: string;
  status: "active" | "suspended" | "warned";
  joinedAt: string;
  lastActive: string;
  favouriteTeams: TeamCode[];
  favouritePlayers: string[];
  predictionPoints: number;
  predictionAccuracy: number;
  winningStreak: number;
  quizzesCompleted: number;
  messagesPosted: number;
  level: FanLevelName;
  verifiedEmail: boolean;
}

export type FanLevelName =
  | "Rookie"
  | "Rising Fan"
  | "Super Fan"
  | "Cricket Expert"
  | "Elite Supporter"
  | "Legend";

export interface PlayerProfile {
  id: string;
  name: string;
  team: TeamCode;
  role: "Batter" | "Bowler" | "All-rounder" | "Wicketkeeper";
  image: string;
  battingStyle: string;
  bowlingStyle: string;
  matches: number;
  runs: number;
  ballsFaced: number;
  average: number;
  strikeRate: number;
  fours: number;
  sixes: number;
  boundaryPct: number;
  dotBallPct: number;
  wickets: number;
  oversBowled: string;
  runsConceded: number;
  economy: number;
  recentForm: number[];
  milestones: string[];
  vsPaceScore: number;
  vsSpinScore: number;
}

export interface DeliveryEvent {
  eventId: string;
  matchId: string;
  sequence: number;
  innings: 1 | 2;
  over: number;
  ballInOver: number;
  overLabel: string;
  timestamp: string;
  batter: string;
  nonStriker: string;
  bowler: string;
  runsOffBat: number;
  extras: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  dismissalType?: DismissalType;
  dismissedBatter?: string;
  outcome: DeliveryOutcome;
  commentary: string;
  tacticalNote?: string;
  speedKmh?: number;
  line?: "wide-off" | "off" | "middle" | "leg" | "wide-leg";
  length?: "yorker" | "full" | "good" | "short" | "bouncer";
  swingDeg?: number;
  seamDeg?: number;
  bounceM?: number;
  shotZone?: number; // 0..359 deg angle on field
  shotDistance?: number; // 0..1 fraction of boundary
  shotType?: string;
  variation?: string;
  isDemoData: true;
}

export interface BatterInningsStat {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  dismissal: string;
  isOut: boolean;
  onStrike?: boolean;
}

export interface BowlerInningsStat {
  name: string;
  legalBalls: number;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  economy: number;
  wides: number;
  noBalls: number;
}

export interface Partnership {
  wicketsDown: number;
  batter1: string;
  batter1Runs: number;
  batter1Balls: number;
  batter2: string;
  batter2Runs: number;
  batter2Balls: number;
  runs: number;
  balls: number;
  runRate: number;
  active: boolean;
}

export interface FallOfWicket {
  wicketNumber: number;
  score: number;
  overLabel: string;
  batter: string;
  dismissal: string;
}

export interface EngineMatchState {
  matchId: string;
  format: MatchFormat;
  maxOvers: number;
  innings: 1 | 2;
  target: number | null;
  status: DetailedMatchStatus;
  battingTeam: TeamCode;
  bowlingTeam: TeamCode;
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  extras: {
    total: number;
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
    penalty: number;
  };
  striker: string;
  nonStriker: string;
  currentBowler: string;
  currentOverBalls: string[];
  sequence: number;
  batters: Record<string, BatterInningsStat>;
  bowlers: Record<string, BowlerInningsStat>;
  partnerships: Partnership[];
  fallOfWickets: FallOfWicket[];
  events: DeliveryEvent[];
  overTotals: number[];
}

export interface MatchInfo {
  id: string;
  series: string;
  format: MatchFormat;
  venue: string;
  city: string;
  dateLabel: string;
  toss: string;
  status: DetailedMatchStatus;
  statusNote: string;
  home: TeamCode;
  away: TeamCode;
  homeScore?: string;
  homeOvers?: string;
  awayScore?: string;
  awayOvers?: string;
  maxOvers: number;
  target?: number;
  umpires: string[];
  pitchReport: string;
  weather: string;
  isDemoData: true;
}

export type PredictionBucket = "0-5" | "6-10" | "11+";

export interface PredictionRecord {
  id: string;
  matchId: string;
  matchLabel: string;
  over: number;
  bucket: PredictionBucket;
  locked: boolean;
  actualRuns?: number;
  actualBucket?: PredictionBucket;
  pointsAwarded?: 0 | 3 | 10;
  status: "OPEN" | "LOCKED" | "CORRECT" | "ADJACENT" | "INCORRECT";
  submittedAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  initials: string;
  points: number;
  accuracy: number;
  streak: number;
  badge: string;
  scope: "global" | "friends" | "match" | "weekly" | "monthly" | "all-time";
  isCurrentUser?: boolean;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  timeLimitSec: number;
  points: number;
  explanation: string;
}

export interface Quiz {
  id: string;
  title: string;
  category: "match" | "general" | "daily";
  matchId?: string;
  status: "live" | "scheduled" | "completed";
  participants: number;
  scheduledFor: string;
  questions: QuizQuestion[];
}

export interface ChatMessage {
  id: string;
  roomId: string;
  authorId: string;
  authorName: string;
  initials: string;
  text: string;
  timestamp: string;
  replyTo?: { id: string; authorName: string; text: string };
  reactions: Record<string, number>;
  flagged?: boolean;
  flagReason?: string;
  reportedCount: number;
}

export interface ChatReport {
  id: string;
  messageId: string;
  roomId: string;
  authorId: string;
  authorName: string;
  messageText: string;
  reason: string;
  reportedBy: string;
  reportedAt: string;
  status: "pending" | "dismissed" | "removed" | "warned" | "suspended" | "escalated";
  priorWarnings: number;
}

export interface PollOption {
  id: string;
  label: string;
  votes: number;
}

export interface Poll {
  id: string;
  matchId: string;
  question: string;
  status: "open" | "closed";
  closesInLabel: string;
  options: PollOption[];
  allowMultiple?: false;
}

export type RewardCategory =
  | "merchandise"
  | "badges"
  | "participation"
  | "daily"
  | "prediction"
  | "quiz"
  | "loyalty"
  | "special";

export interface RewardItem {
  id: string;
  name: string;
  description: string;
  category: RewardCategory;
  pointsCost: number;
  stock: number;
  image: string;
  rarity: "common" | "rare" | "epic" | "legendary";
}

export interface RewardTransaction {
  id: string;
  userId: string;
  username: string;
  rewardId?: string;
  rewardName: string;
  type: "earn" | "redeem";
  points: number;
  date: string;
  verificationStatus: "verified" | "pending" | "approved" | "rejected";
  notes?: string;
}

export interface AchievementBadge {
  id: string;
  name: string;
  description: string;
  unlocked: boolean;
  progress: number;
  target: number;
  iconKey: string;
}

export type NotificationCategory =
  | "wicket"
  | "boundary"
  | "milestone"
  | "match-start"
  | "match-result"
  | "prediction"
  | "quiz"
  | "reward"
  | "community"
  | "team";

export interface NotificationItem {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  spoilerBody: string;
  timestamp: string;
  read: boolean;
  matchId?: string;
}

export interface CameraSource {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  provider: "demo-still" | "hls-placeholder" | "webrtc-placeholder";
  status: "demo-preview" | "provider-required" | "offline";
  active: boolean;
  previewImage: string;
  latencyLabel: string;
  resolutionLabel: string;
  endpointConfigured: boolean;
}

export interface AIRequest {
  question: string;
  matchId: string;
  level: ExplanationLevel;
  language: CommentaryLanguage;
  actionType?:
    | "ask"
    | "explain-ball"
    | "explain-over"
    | "explain-decision"
    | "explain-field"
    | "explain-bowling"
    | "explain-shot"
    | "explain-partnership"
    | "explain-situation"
    | "explain-rule";
}

export interface AIResponse {
  id: string;
  answer: string;
  verifiedFacts: string[];
  tacticalInterpretation: string;
  followUps: string[];
  grounded: boolean;
  sourceLabel: "Demo grounded engine (no LLM API connected)";
  latencyMs: number;
  timestamp: string;
}

export interface AIMonitorRecord {
  id: string;
  question: string;
  matchId: string;
  status: "answered" | "unanswered" | "flagged" | "failed";
  grounded: boolean;
  latencyMs: number;
  tokensUsed: number;
  timestamp: string;
  model: string;
}

export interface AnomalyAlert {
  id: string;
  severity: "low" | "medium" | "high";
  type:
    | "prediction-burst"
    | "duplicate-submission"
    | "multi-account"
    | "reward-spike"
    | "chat-spam"
    | "event-rate"
    | "connection-anomaly";
  title: string;
  detail: string;
  rule: string;
  detectedAt: string;
  status: "open" | "investigating" | "resolved";
  isSimulated: true;
}

export interface AdminAuditLog {
  id: string;
  actor: string;
  action: string;
  resource: string;
  timestamp: string;
  previousState?: string;
  newState?: string;
  result: "success" | "blocked" | "failed";
  note?: string;
}

export interface SpoilerSettings {
  enabled: boolean;
  hideLiveScores: boolean;
  hideWickets: boolean;
  hideResults: boolean;
  hideBoundaries: boolean;
  hideSummaries: boolean;
  delayMinutes: number;
}

export interface UserPreferences {
  spoiler: SpoilerSettings;
  commentaryStyle: CommentaryStyle;
  commentaryLanguage: CommentaryLanguage;
  explanationLevel: ExplanationLevel;
  connectivityMode: ConnectivityMode;
  timelineDelaySeconds: number;
  quietMode: boolean;
  notificationCategories: Record<NotificationCategory, boolean>;
}

export interface ReplayState {
  lastProcessedSequence: number;
  lastViewedOver: string;
  lastViewedDeliveryId: string;
  unseenCount: number;
  catchUpRead: boolean;
  status: ConnectionStatus;
}
