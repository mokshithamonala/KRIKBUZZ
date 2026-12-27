/**
 * Shared TypeScript contracts for the FastAPI `/api/v1` backend.
 */

export interface HealthDependency {
  configured: boolean;
  status: string;
}

export interface BackendHealth {
  status: "ok" | "degraded";
  environment: string;
  database: HealthDependency;
  supabase_auth: HealthDependency;
  redis: HealthDependency;
  llm_provider: HealthDependency;
  cricket_provider: HealthDependency;
}

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_initials: string;
  status: string;
  roles: string[];
  points_balance: number;
  level: string;
  favourite_teams: string[];
  favourite_players: string[];
  verified_email: boolean;
  created_at?: string | null;
}

export interface AuthSession {
  access_token: string;
  refresh_token?: string | null;
  token_type: string;
  expires_in?: number | null;
  user: AuthUser;
}

export interface RegisterResponse {
  ok?: boolean;
  verification_required?: boolean;
  message?: string;
  access_token?: string;
  refresh_token?: string | null;
  expires_in?: number | null;
  user: AuthUser;
}

export interface BackendTeam {
  id: string;
  code: string;
  name: string;
  hue: number;
  logo_url?: string | null;
}

export interface BackendMatchSummary {
  id: string;
  external_ref?: string | null;
  series_label: string;
  format: string;
  max_overs: number;
  status: string;
  status_note: string;
  toss_note: string;
  pitch_report: string;
  weather: string;
  umpires: string[];
  target?: number | null;
  scheduled_at?: string | null;
  result_summary?: string | null;
  is_simulation: boolean;
  last_sequence: number;
  home_team: BackendTeam | null;
  away_team: BackendTeam | null;
  venue: { id: string; name: string; city: string; country: string } | null;
  score: {
    innings_number: number;
    runs: number;
    wickets: number;
    overs: string;
    run_rate: number;
    required_run_rate: number | null;
    striker: string;
    non_striker: string;
    current_bowler: string;
  } | null;
}

export interface WsMatchEvent {
  type:
    | "CONNECTED"
    | "PONG"
    | "BALL_RECORDED"
    | "STATUS_CHANGED"
    | "COMMENTARY_ADDED"
    | "PREDICTION_SETTLED"
    | "POLL_UPDATED"
    | "ERROR";
  match_id: string;
  sequence: number;
  timestamp: string;
  payload: Record<string, unknown>;
}

export interface AIAskPayload {
  question: string;
  match_id?: string;
  level?: "beginner" | "intermediate" | "expert";
  language?: string;
  action_type?: string;
  matchSnapshot?: Record<string, unknown>;
  personalSnapshot?: Record<string, unknown>;
}

export interface AIAskResult {
  id: string;
  answer: string;
  verified_facts: string[];
  tactical_interpretation: string;
  follow_ups: string[];
  grounded: boolean;
  provider: string;
  model: string;
  latency_ms: number;
  tokens_used: number;
  cached?: boolean;
}

export interface DemoActivityEntry {
  id: string;
  type: "prediction" | "quiz" | "reward" | "voice" | "navigation" | "session";
  title: string;
  detail: string;
  timestamp: string;
}

export interface DemoSessionResponse {
  sessionId: string;
  createdAt: string;
  lastActiveAt: string;
  name: string;
  username: string;
  badge: string;
  xpPoints: number;
  leaderboardPosition: number;
  predictions: unknown[];
  quizScores: Record<string, number>;
  rewards: unknown[];
  recentActivity: DemoActivityEntry[];
}

export interface DashboardAchievement {
  id: string;
  code: string;
  name: string;
  description: string;
  icon_key: string;
  progress: number;
  target: number;
  unlocked: boolean;
  unlocked_at?: string | null;
}

export interface DashboardActivity {
  id: string;
  type: "prediction" | "quiz" | "reward" | "poll" | "account" | "notification";
  title: string;
  detail: string;
  xp_delta?: number;
  timestamp: string;
}

export interface DashboardStats {
  total_xp: number;
  leaderboard_rank: number | null;
  predictions_count: number;
  settled_predictions_count: number;
  correct_predictions: number;
  prediction_accuracy: number | null;
  prediction_points: number;
  quiz_attempts_count: number;
  quiz_xp: number;
  goodies_collected: number;
  rewards_unlocked: number;
  achievements_unlocked: number;
  total_earned: number;
  total_redeemed: number;
  unread_notifications: number;
}

export interface UserDashboardResponse {
  user?: AuthUser;
  profile?: AuthUser;
  xp_points?: number;
  leaderboard_rank?: number | null;
  stats?: Partial<DashboardStats>;
  predictions: Record<string, unknown>[];
  quiz_attempts: Record<string, unknown>[];
  transactions: Record<string, unknown>[];
  notifications: Record<string, unknown>[];
  achievements?: DashboardAchievement[];
  activities?: DashboardActivity[];
  schema_notice?: string;
}

export interface LeaderboardRowResponse {
  rank: number;
  user_id: string;
  username: string;
  display_name: string;
  avatar_initials: string;
  points: number;
  accuracy: number;
  streak: number;
  level: string;
}
