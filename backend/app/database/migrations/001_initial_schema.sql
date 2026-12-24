-- =============================================================================
-- KRIKBUZZ LIVE — Initial Normalized PostgreSQL Schema (Supabase Compatible)
-- Migration: 001_initial_schema.sql
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Automatic updated_at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- 1. USER MANAGEMENT & RBAC
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY, -- Matches auth.users(id) in Supabase
  username VARCHAR(40) NOT NULL UNIQUE,
  display_name VARCHAR(80) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  bio TEXT NOT NULL DEFAULT '',
  avatar_initials VARCHAR(4) NOT NULL DEFAULT 'KB',
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'warned', 'suspended')),
  favourite_teams TEXT[] NOT NULL DEFAULT '{}',
  favourite_players TEXT[] NOT NULL DEFAULT '{}',
  points_balance INTEGER NOT NULL DEFAULT 0 CHECK (points_balance >= 0),
  total_earned INTEGER NOT NULL DEFAULT 0 CHECK (total_earned >= 0),
  total_redeemed INTEGER NOT NULL DEFAULT 0 CHECK (total_redeemed >= 0),
  prediction_accuracy NUMERIC(5,2) NOT NULL DEFAULT 0,
  winning_streak INTEGER NOT NULL DEFAULT 0,
  quizzes_completed INTEGER NOT NULL DEFAULT 0,
  level VARCHAR(32) NOT NULL DEFAULT 'Rookie',
  verified_email BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role VARCHAR(24) NOT NULL CHECK (role IN ('USER', 'MODERATOR', 'ADMIN', 'SUPER_ADMIN')),
  granted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, role)
);

CREATE TABLE IF NOT EXISTS public.user_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  spoiler_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  hide_live_scores BOOLEAN NOT NULL DEFAULT TRUE,
  hide_wickets BOOLEAN NOT NULL DEFAULT TRUE,
  hide_results BOOLEAN NOT NULL DEFAULT TRUE,
  hide_boundaries BOOLEAN NOT NULL DEFAULT TRUE,
  hide_summaries BOOLEAN NOT NULL DEFAULT TRUE,
  spoiler_delay_minutes INTEGER NOT NULL DEFAULT 0 CHECK (spoiler_delay_minutes BETWEEN 0 AND 120),
  commentary_style VARCHAR(24) NOT NULL DEFAULT 'expert',
  commentary_language VARCHAR(8) NOT NULL DEFAULT 'en',
  explanation_level VARCHAR(20) NOT NULL DEFAULT 'beginner',
  connectivity_mode VARCHAR(20) NOT NULL DEFAULT 'NORMAL' CHECK (connectivity_mode IN ('NORMAL', 'DATA_SAVER', 'EMERGENCY')),
  timeline_delay_seconds INTEGER NOT NULL DEFAULT 0 CHECK (timeline_delay_seconds BETWEEN 0 AND 180),
  quiet_mode BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 2. CRICKET MANAGEMENT & LIVE SCORING ENGINE
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.tournaments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  season VARCHAR(40) NOT NULL,
  format VARCHAR(10) NOT NULL CHECK (format IN ('T20', 'ODI', 'TEST')),
  is_simulation BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.venues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  city VARCHAR(80) NOT NULL,
  country VARCHAR(80) NOT NULL DEFAULT '',
  pitch_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(8) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  hue INTEGER NOT NULL DEFAULT 220 CHECK (hue BETWEEN 0 AND 360),
  logo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID REFERENCES public.teams(id) ON DELETE SET NULL,
  name VARCHAR(120) NOT NULL,
  role VARCHAR(30) NOT NULL CHECK (role IN ('Batter', 'Bowler', 'All-rounder', 'Wicketkeeper')),
  batting_style VARCHAR(60) NOT NULL DEFAULT '',
  bowling_style VARCHAR(60) NOT NULL DEFAULT '',
  image_url TEXT,
  matches_played INTEGER NOT NULL DEFAULT 0,
  runs INTEGER NOT NULL DEFAULT 0,
  balls_faced INTEGER NOT NULL DEFAULT 0,
  fours INTEGER NOT NULL DEFAULT 0,
  sixes INTEGER NOT NULL DEFAULT 0,
  wickets INTEGER NOT NULL DEFAULT 0,
  legal_balls_bowled INTEGER NOT NULL DEFAULT 0,
  runs_conceded INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_ref VARCHAR(64) UNIQUE,
  tournament_id UUID REFERENCES public.tournaments(id) ON DELETE SET NULL,
  venue_id UUID REFERENCES public.venues(id) ON DELETE SET NULL,
  home_team_id UUID NOT NULL REFERENCES public.teams(id),
  away_team_id UUID NOT NULL REFERENCES public.teams(id),
  series_label VARCHAR(160) NOT NULL,
  format VARCHAR(10) NOT NULL DEFAULT 'T20' CHECK (format IN ('T20', 'ODI', 'TEST')),
  max_overs INTEGER NOT NULL DEFAULT 20 CHECK (max_overs > 0),
  status VARCHAR(24) NOT NULL DEFAULT 'UPCOMING' CHECK (
    status IN ('UPCOMING', 'LIVE', 'INNINGS_BREAK', 'RAIN_DELAY', 'SUSPENDED', 'COMPLETED', 'ABANDONED', 'OFFLINE')
  ),
  status_note TEXT NOT NULL DEFAULT '',
  toss_note TEXT NOT NULL DEFAULT '',
  pitch_report TEXT NOT NULL DEFAULT '',
  weather TEXT NOT NULL DEFAULT '',
  umpires TEXT[] NOT NULL DEFAULT '{}',
  target INTEGER,
  scheduled_at TIMESTAMPTZ,
  result_summary TEXT,
  is_simulation BOOLEAN NOT NULL DEFAULT FALSE,
  last_sequence INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (home_team_id <> away_team_id)
);

CREATE INDEX IF NOT EXISTS idx_matches_status ON public.matches(status);
CREATE INDEX IF NOT EXISTS idx_matches_is_simulation ON public.matches(is_simulation);

CREATE TABLE IF NOT EXISTS public.innings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  innings_number SMALLINT NOT NULL CHECK (innings_number IN (1, 2, 3, 4)),
  batting_team_id UUID NOT NULL REFERENCES public.teams(id),
  bowling_team_id UUID NOT NULL REFERENCES public.teams(id),
  total_runs INTEGER NOT NULL DEFAULT 0,
  wickets INTEGER NOT NULL DEFAULT 0 CHECK (wickets BETWEEN 0 AND 10),
  legal_balls INTEGER NOT NULL DEFAULT 0,
  extras_total INTEGER NOT NULL DEFAULT 0,
  extras_wides INTEGER NOT NULL DEFAULT 0,
  extras_no_balls INTEGER NOT NULL DEFAULT 0,
  extras_byes INTEGER NOT NULL DEFAULT 0,
  extras_leg_byes INTEGER NOT NULL DEFAULT 0,
  extras_penalty INTEGER NOT NULL DEFAULT 0,
  target INTEGER,
  striker_name VARCHAR(120) NOT NULL DEFAULT '',
  non_striker_name VARCHAR(120) NOT NULL DEFAULT '',
  current_bowler_name VARCHAR(120) NOT NULL DEFAULT '',
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, innings_number)
);

CREATE TABLE IF NOT EXISTS public.deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  innings_id UUID NOT NULL REFERENCES public.innings(id) ON DELETE CASCADE,
  sequence_number INTEGER NOT NULL,
  client_idempotency_key VARCHAR(120),
  over_number INTEGER NOT NULL CHECK (over_number >= 0),
  ball_in_over SMALLINT NOT NULL CHECK (ball_in_over BETWEEN 1 AND 6),
  over_label VARCHAR(10) NOT NULL,
  batter_name VARCHAR(120) NOT NULL,
  non_striker_name VARCHAR(120) NOT NULL,
  bowler_name VARCHAR(120) NOT NULL,
  runs_off_bat SMALLINT NOT NULL DEFAULT 0 CHECK (runs_off_bat BETWEEN 0 AND 6),
  extras SMALLINT NOT NULL DEFAULT 0 CHECK (extras >= 0),
  extra_type VARCHAR(16) NOT NULL DEFAULT 'none' CHECK (extra_type IN ('none', 'wide', 'no-ball', 'bye', 'leg-bye', 'penalty')),
  is_legal BOOLEAN NOT NULL DEFAULT TRUE,
  is_wicket BOOLEAN NOT NULL DEFAULT FALSE,
  dismissal_type VARCHAR(24),
  dismissed_batter VARCHAR(120),
  outcome VARCHAR(10) NOT NULL,
  speed_kmh NUMERIC(5,1),
  line VARCHAR(20),
  length VARCHAR(20),
  shot_zone NUMERIC(5,1),
  shot_distance NUMERIC(4,2),
  shot_type VARCHAR(60),
  variation VARCHAR(60),
  recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, sequence_number),
  UNIQUE (match_id, client_idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_deliveries_match_seq ON public.deliveries(match_id, sequence_number);
CREATE INDEX IF NOT EXISTS idx_deliveries_innings_over ON public.deliveries(innings_id, over_number);

CREATE TABLE IF NOT EXISTS public.batting_scorecards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  innings_id UUID NOT NULL REFERENCES public.innings(id) ON DELETE CASCADE,
  batter_name VARCHAR(120) NOT NULL,
  batting_order SMALLINT NOT NULL DEFAULT 1,
  runs INTEGER NOT NULL DEFAULT 0,
  balls INTEGER NOT NULL DEFAULT 0,
  fours INTEGER NOT NULL DEFAULT 0,
  sixes INTEGER NOT NULL DEFAULT 0,
  strike_rate NUMERIC(6,2) NOT NULL DEFAULT 0,
  dismissal TEXT NOT NULL DEFAULT 'not out',
  is_out BOOLEAN NOT NULL DEFAULT FALSE,
  on_strike BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (innings_id, batter_name)
);

CREATE TABLE IF NOT EXISTS public.bowling_scorecards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  innings_id UUID NOT NULL REFERENCES public.innings(id) ON DELETE CASCADE,
  bowler_name VARCHAR(120) NOT NULL,
  legal_balls INTEGER NOT NULL DEFAULT 0,
  overs_label VARCHAR(10) NOT NULL DEFAULT '0.0',
  maidens INTEGER NOT NULL DEFAULT 0,
  runs INTEGER NOT NULL DEFAULT 0,
  wickets INTEGER NOT NULL DEFAULT 0,
  economy NUMERIC(5,2) NOT NULL DEFAULT 0,
  wides INTEGER NOT NULL DEFAULT 0,
  no_balls INTEGER NOT NULL DEFAULT 0,
  UNIQUE (innings_id, bowler_name)
);

CREATE TABLE IF NOT EXISTS public.partnerships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  innings_id UUID NOT NULL REFERENCES public.innings(id) ON DELETE CASCADE,
  wickets_down SMALLINT NOT NULL,
  batter1_name VARCHAR(120) NOT NULL,
  batter1_runs INTEGER NOT NULL DEFAULT 0,
  batter1_balls INTEGER NOT NULL DEFAULT 0,
  batter2_name VARCHAR(120) NOT NULL,
  batter2_runs INTEGER NOT NULL DEFAULT 0,
  batter2_balls INTEGER NOT NULL DEFAULT 0,
  runs INTEGER NOT NULL DEFAULT 0,
  balls INTEGER NOT NULL DEFAULT 0,
  run_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.fall_of_wickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  innings_id UUID NOT NULL REFERENCES public.innings(id) ON DELETE CASCADE,
  wicket_number SMALLINT NOT NULL CHECK (wicket_number BETWEEN 1 AND 10),
  team_score INTEGER NOT NULL,
  over_label VARCHAR(10) NOT NULL,
  batter_name VARCHAR(120) NOT NULL,
  dismissal TEXT NOT NULL,
  UNIQUE (innings_id, wicket_number)
);

CREATE TABLE IF NOT EXISTS public.commentary (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  innings_number SMALLINT NOT NULL DEFAULT 1,
  delivery_id UUID REFERENCES public.deliveries(id) ON DELETE SET NULL,
  sequence_number INTEGER NOT NULL DEFAULT 0,
  over_label VARCHAR(10) NOT NULL DEFAULT '',
  style VARCHAR(24) NOT NULL DEFAULT 'expert',
  language VARCHAR(8) NOT NULL DEFAULT 'en',
  body TEXT NOT NULL,
  tactical_note TEXT,
  source VARCHAR(24) NOT NULL DEFAULT 'template' CHECK (source IN ('template', 'manual', 'ai_grounded')),
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_commentary_match_seq ON public.commentary(match_id, sequence_number DESC);

CREATE TABLE IF NOT EXISTS public.match_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  sequence_number INTEGER NOT NULL,
  event_type VARCHAR(40) NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, sequence_number)
);

-- =============================================================================
-- 3. FAN ENGAGEMENT: PREDICTIONS, POLLS, QUIZZES, COMMUNITY
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.predictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  over_number INTEGER NOT NULL CHECK (over_number >= 1),
  predicted_bucket VARCHAR(8) NOT NULL CHECK (predicted_bucket IN ('0-5', '6-10', '11+')),
  locked BOOLEAN NOT NULL DEFAULT TRUE,
  status VARCHAR(16) NOT NULL DEFAULT 'LOCKED' CHECK (status IN ('OPEN', 'LOCKED', 'CORRECT', 'ADJACENT', 'INCORRECT')),
  actual_runs INTEGER,
  actual_bucket VARCHAR(8),
  points_awarded SMALLINT CHECK (points_awarded IN (0, 3, 10)),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ,
  UNIQUE (user_id, match_id, over_number)
);

CREATE INDEX IF NOT EXISTS idx_predictions_match_over ON public.predictions(match_id, over_number);

CREATE TABLE IF NOT EXISTS public.polls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID REFERENCES public.matches(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  closes_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.poll_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id UUID NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  label VARCHAR(160) NOT NULL,
  vote_count INTEGER NOT NULL DEFAULT 0 CHECK (vote_count >= 0)
);

CREATE TABLE IF NOT EXISTS public.poll_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id UUID NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  option_id UUID NOT NULL REFERENCES public.poll_options(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (poll_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.quizzes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID REFERENCES public.matches(id) ON DELETE SET NULL,
  title VARCHAR(160) NOT NULL,
  category VARCHAR(24) NOT NULL DEFAULT 'match' CHECK (category IN ('match', 'general', 'daily')),
  status VARCHAR(20) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('live', 'scheduled', 'completed')),
  scheduled_for TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.quiz_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL,
  options JSONB NOT NULL,
  correct_index SMALLINT NOT NULL CHECK (correct_index >= 0),
  time_limit_sec SMALLINT NOT NULL DEFAULT 15 CHECK (time_limit_sec BETWEEN 5 AND 120),
  points SMALLINT NOT NULL DEFAULT 20 CHECK (points > 0),
  explanation TEXT NOT NULL DEFAULT '',
  sort_order SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.quiz_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  score INTEGER NOT NULL DEFAULT 0,
  correct_count SMALLINT NOT NULL DEFAULT 0,
  total_questions SMALLINT NOT NULL DEFAULT 0,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (quiz_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.community_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id VARCHAR(64) NOT NULL,
  match_id UUID REFERENCES public.matches(id) ON DELETE SET NULL,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES public.community_posts(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  flagged BOOLEAN NOT NULL DEFAULT FALSE,
  flag_reason TEXT,
  is_removed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_community_posts_room ON public.community_posts(room_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.post_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reaction VARCHAR(24) NOT NULL CHECK (reaction IN ('fire', 'clap', 'love', 'wow')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (post_id, user_id, reaction)
);

-- =============================================================================
-- 4. REWARDS, POINTS LEDGER & LEADERBOARDS
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.reward_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category VARCHAR(24) NOT NULL,
  points_cost INTEGER NOT NULL CHECK (points_cost > 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  rarity VARCHAR(20) NOT NULL DEFAULT 'common' CHECK (rarity IN ('common', 'rare', 'epic', 'legendary')),
  image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.points_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reward_id UUID REFERENCES public.reward_catalog(id) ON DELETE SET NULL,
  tx_type VARCHAR(12) NOT NULL CHECK (tx_type IN ('earn', 'redeem')),
  points INTEGER NOT NULL CHECK (points > 0),
  reason VARCHAR(160) NOT NULL,
  verification_status VARCHAR(16) NOT NULL DEFAULT 'verified' CHECK (
    verification_status IN ('verified', 'pending', 'approved', 'rejected')
  ),
  admin_notes TEXT,
  idempotency_key VARCHAR(120) UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_points_tx_user ON public.points_transactions(user_id, created_at DESC);

-- Prevent duplicate active redemptions of the same reward by the same user
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_reward_claim
  ON public.points_transactions(user_id, reward_id)
  WHERE tx_type = 'redeem' AND reward_id IS NOT NULL AND verification_status <> 'rejected';

CREATE TABLE IF NOT EXISTS public.achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(48) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  target INTEGER NOT NULL DEFAULT 1,
  icon_key VARCHAR(40) NOT NULL DEFAULT 'award'
);

CREATE TABLE IF NOT EXISTS public.user_achievements (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  achievement_id UUID NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  progress INTEGER NOT NULL DEFAULT 0,
  unlocked_at TIMESTAMPTZ,
  PRIMARY KEY (user_id, achievement_id)
);

-- =============================================================================
-- 5. NOTIFICATIONS
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE, -- NULL = broadcast
  match_id UUID REFERENCES public.matches(id) ON DELETE SET NULL,
  category VARCHAR(24) NOT NULL,
  title VARCHAR(160) NOT NULL,
  body TEXT NOT NULL,
  spoiler_body TEXT NOT NULL DEFAULT 'Hidden by Spoiler Shield',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category VARCHAR(24) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (user_id, category)
);

-- =============================================================================
-- 6. MULTICAM & EXPERIENCES
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.camera_feeds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID REFERENCES public.matches(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  short_label VARCHAR(40) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  protocol VARCHAR(24) NOT NULL DEFAULT 'external-hls' CHECK (protocol IN ('external-hls', 'webrtc', 'still-preview')),
  stream_url TEXT,
  preview_image_url TEXT,
  status VARCHAR(24) NOT NULL DEFAULT 'provider-required' CHECK (status IN ('active', 'provider-required', 'offline')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 7. ADMINISTRATION, MODERATION, AI MONITORING & AUDIT LOGS
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.moderation_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  reporter_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'dismissed', 'removed', 'warned', 'suspended', 'escalated')
  ),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolution_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  match_id UUID REFERENCES public.matches(id) ON DELETE SET NULL,
  question TEXT NOT NULL,
  provider VARCHAR(40) NOT NULL,
  model VARCHAR(80) NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('answered', 'unanswered', 'flagged', 'failed')),
  grounded BOOLEAN NOT NULL DEFAULT TRUE,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  tokens_used INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.anomaly_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  severity VARCHAR(12) NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
  event_type VARCHAR(40) NOT NULL,
  title VARCHAR(160) NOT NULL,
  detail TEXT NOT NULL,
  rule_code VARCHAR(80) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved')),
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_label VARCHAR(120) NOT NULL,
  action VARCHAR(80) NOT NULL,
  resource VARCHAR(160) NOT NULL,
  previous_state JSONB,
  new_state JSONB,
  result VARCHAR(16) NOT NULL CHECK (result IN ('success', 'blocked', 'failed')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS public.system_settings (
  key VARCHAR(80) PRIMARY KEY,
  value JSONB NOT NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Attach updated_at triggers
DO $$
DECLARE tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'profiles', 'user_preferences', 'tournaments', 'players', 'matches',
    'innings', 'polls', 'quizzes', 'community_posts', 'reward_catalog',
    'camera_feeds', 'moderation_reports'
  ]
  LOOP
    EXECUTE format(
      'DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I; '
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I '
      'FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl, tbl, tbl, tbl
    );
  END LOOP;
END $$;
