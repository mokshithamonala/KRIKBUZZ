-- =============================================================================
-- KRIKBUZZ LIVE — Supabase Auth Profile Sync, RLS Hardening & Atomic Fan RPCs
-- Migration: 004_supabase_auth_sync_and_rls.sql
-- Safe & idempotent: never deletes or overwrites existing records.
-- =============================================================================

-- 1. Activity log table for per-user real-time timelines
CREATE TABLE IF NOT EXISTS public.user_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  activity_type VARCHAR(24) NOT NULL CHECK (
    activity_type IN ('prediction', 'quiz', 'reward', 'poll', 'account', 'notification')
  ),
  title VARCHAR(160) NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  xp_delta INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_activities_user_created
  ON public.user_activities(user_id, created_at DESC);

ALTER TABLE public.user_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;

-- 2. Safe RLS policies (idempotent via DROP IF EXISTS)
DROP POLICY IF EXISTS "public_read_achievements" ON public.achievements;
CREATE POLICY "public_read_achievements" ON public.achievements
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "user_achievements_own" ON public.user_achievements;
CREATE POLICY "user_achievements_own" ON public.user_achievements
  FOR SELECT USING (user_id = auth.uid() OR public.has_role(ARRAY['ADMIN', 'SUPER_ADMIN']));

DROP POLICY IF EXISTS "user_activities_own" ON public.user_activities;
CREATE POLICY "user_activities_own" ON public.user_activities
  FOR SELECT USING (user_id = auth.uid() OR public.has_role(ARRAY['ADMIN', 'SUPER_ADMIN']));

DROP POLICY IF EXISTS "user_activities_insert_own" ON public.user_activities;
CREATE POLICY "user_activities_insert_own" ON public.user_activities
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "profiles_insert_self_zero" ON public.profiles;
CREATE POLICY "profiles_insert_self_zero" ON public.profiles
  FOR INSERT WITH CHECK (
    auth.uid() = id
    AND points_balance = 0
    AND total_earned = 0
    AND total_redeemed = 0
    AND quizzes_completed = 0
  );

DROP POLICY IF EXISTS "quiz_questions_public_safe" ON public.quiz_questions;
CREATE POLICY "quiz_questions_public_safe" ON public.quiz_questions
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "notifications_insert_own" ON public.notifications;
CREATE POLICY "notifications_insert_own" ON public.notifications
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "notifications_delete_own" ON public.notifications;
CREATE POLICY "notifications_delete_own" ON public.notifications
  FOR DELETE USING (user_id = auth.uid());

-- 3. Automatic profile + default USER role + preferences on Supabase Auth signup
CREATE OR REPLACE FUNCTION public.compute_avatar_initials(p_name TEXT)
RETURNS VARCHAR(4) AS $$
DECLARE
  parts TEXT[];
BEGIN
  parts := regexp_split_to_array(trim(coalesce(p_name, '')), '\s+');
  IF array_length(parts, 1) IS NULL OR coalesce(parts[1], '') = '' THEN
    RETURN 'KB';
  END IF;
  IF array_length(parts, 1) = 1 THEN
    RETURN upper(left(parts[1], 2));
  END IF;
  RETURN upper(left(parts[1], 1) || left(parts[array_length(parts, 1)], 1));
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.handle_supabase_auth_user()
RETURNS TRIGGER AS $$
DECLARE
  v_email TEXT;
  v_display_name TEXT;
  v_raw_username TEXT;
  v_username TEXT;
  v_verified BOOLEAN;
BEGIN
  v_email := lower(trim(coalesce(NEW.email, '')));
  IF v_email = '' THEN
    RETURN NEW;
  END IF;

  v_display_name := left(trim(coalesce(
    NEW.raw_user_meta_data->>'display_name',
    NEW.raw_user_meta_data->>'full_name',
    split_part(v_email, '@', 1),
    'Cricket Fan'
  )), 80);

  v_raw_username := lower(regexp_replace(
    coalesce(NEW.raw_user_meta_data->>'username', split_part(v_email, '@', 1), 'fan'),
    '[^a-zA-Z0-9_]', '_', 'g'
  ));
  v_raw_username := left(coalesce(nullif(v_raw_username, ''), 'fan'), 32);
  v_username := v_raw_username;

  IF EXISTS (SELECT 1 FROM public.profiles p WHERE p.username = v_username AND p.id <> NEW.id) THEN
    v_username := left(v_raw_username, 26) || '_' || left(replace(NEW.id::text, '-', ''), 5);
  END IF;

  v_verified := (NEW.email_confirmed_at IS NOT NULL);

  INSERT INTO public.profiles (
    id, username, display_name, email, avatar_initials, verified_email,
    points_balance, total_earned, total_redeemed, prediction_accuracy, winning_streak, quizzes_completed, level
  ) VALUES (
    NEW.id, v_username, v_display_name, v_email,
    public.compute_avatar_initials(v_display_name), v_verified,
    0, 0, 0, 0, 0, 0, 'Rookie'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    verified_email = public.profiles.verified_email OR EXCLUDED.verified_email;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'USER')
  ON CONFLICT (user_id, role) DO NOTHING;

  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created_krikbuzz ON auth.users;
CREATE TRIGGER on_auth_user_created_krikbuzz
  AFTER INSERT OR UPDATE OF email_confirmed_at, email ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_supabase_auth_user();

-- Backfill any existing auth.users rows safely without overwriting existing progress
DO $$
DECLARE
  u RECORD;
  v_email TEXT;
  v_display TEXT;
  v_uname TEXT;
BEGIN
  FOR u IN SELECT id, email, raw_user_meta_data, email_confirmed_at FROM auth.users LOOP
    v_email := lower(trim(coalesce(u.email, '')));
    IF v_email <> '' THEN
      v_display := left(trim(coalesce(
        u.raw_user_meta_data->>'display_name',
        u.raw_user_meta_data->>'full_name',
        split_part(v_email, '@', 1),
        'Cricket Fan'
      )), 80);
      v_uname := left(coalesce(nullif(lower(regexp_replace(
        coalesce(u.raw_user_meta_data->>'username', split_part(v_email, '@', 1), 'fan'),
        '[^a-zA-Z0-9_]', '_', 'g'
      )), ''), 'fan'), 32);
      IF EXISTS (SELECT 1 FROM public.profiles p WHERE p.username = v_uname AND p.id <> u.id) THEN
        v_uname := left(v_uname, 26) || '_' || left(replace(u.id::text, '-', ''), 5);
      END IF;
      INSERT INTO public.profiles (
        id, username, display_name, email, avatar_initials, verified_email,
        points_balance, total_earned, total_redeemed, prediction_accuracy, winning_streak, quizzes_completed, level
      ) VALUES (
        u.id, v_uname, v_display, v_email,
        public.compute_avatar_initials(v_display), (u.email_confirmed_at IS NOT NULL),
        0, 0, 0, 0, 0, 0, 'Rookie'
      )
      ON CONFLICT (id) DO UPDATE SET
        verified_email = public.profiles.verified_email OR EXCLUDED.verified_email;

      INSERT INTO public.user_roles (user_id, role) VALUES (u.id, 'USER') ON CONFLICT DO NOTHING;
      INSERT INTO public.user_preferences (user_id) VALUES (u.id) ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;
END $$;

-- 4. Seed Demo Fixture, Quizzes & Achievements idempotently so foreign keys succeed
INSERT INTO public.teams (code, name, hue) VALUES
  ('HBH', 'Harbour Hurricanes', 252),
  ('CPC', 'Capital Chargers', 25)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.matches (
  id, external_ref, home_team_id, away_team_id, series_label, format, max_overs, status,
  status_note, toss_note, is_simulation
)
SELECT
  '11111111-1111-4111-8111-111111111124'::uuid,
  'm1',
  (SELECT id FROM public.teams WHERE code = 'HBH' LIMIT 1),
  (SELECT id FROM public.teams WHERE code = 'CPC' LIMIT 1),
  'Demo Premier League · Match 24',
  'T20',
  20,
  'LIVE',
  'HBH vs CPC live simulated fixture',
  'Harbour Hurricanes won the toss and elected to bat first',
  TRUE
WHERE EXISTS (SELECT 1 FROM public.teams WHERE code = 'HBH')
  AND EXISTS (SELECT 1 FROM public.teams WHERE code = 'CPC')
ON CONFLICT (external_ref) DO NOTHING;

INSERT INTO public.quizzes (id, match_id, title, category, status) VALUES
  ('22222222-2222-4222-8222-222222222001'::uuid, '11111111-1111-4111-8111-111111111124'::uuid, 'Death Overs Blitz: CPC vs HBH', 'match', 'live'),
  ('22222222-2222-4222-8222-222222222002'::uuid, NULL, 'Daily Cricket Laws & Tactics', 'daily', 'live'),
  ('22222222-2222-4222-8222-222222222003'::uuid, NULL, 'Bowling Variations Masterclass', 'general', 'scheduled')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.achievements (code, name, description, target, icon_key) VALUES
  ('first_prediction', 'First Prediction', 'Lock in your first over prediction', 1, 'target'),
  ('prediction_streak', 'Prediction Streak', 'Hit 3 correct predictions in a row', 3, 'flame'),
  ('quiz_champion', 'Quiz Champion', 'Score 100% in a live quiz', 1, 'trophy'),
  ('match_explorer', 'Match Explorer', 'Inspect 5 Match Centre tabs', 5, 'compass'),
  ('boundary_hunter', 'Boundary Hunter', 'Catch 10 boundaries via Never Miss a Ball', 10, 'zap'),
  ('community_voice', 'Community Contributor', 'Post 10 constructive fan messages', 10, 'message'),
  ('loyal_supporter', 'Loyal Supporter', 'Return on 7 consecutive match days', 7, 'shield')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.reward_catalog (id, name, description, category, points_cost, stock, rarity) VALUES
  ('33333333-3333-4333-8333-333333333004'::uuid, 'Prediction Streak Boost Badge', 'Showcase badge for fans hitting 3+ consecutive accurate calls.', 'prediction', 500, 60, 'rare'),
  ('33333333-3333-4333-8333-333333333005'::uuid, 'Quiz Champion Crown', 'Gold profile border awarded for Daily Challenge victories.', 'quiz', 450, 40, 'common')
ON CONFLICT (id) DO NOTHING;

-- 5. SECURITY DEFINER RPCs for authenticated users via Supabase PostgREST (zero PII leak)
CREATE OR REPLACE FUNCTION public.check_username_available(p_username TEXT)
RETURNS BOOLEAN AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE lower(username) = lower(trim(p_username))
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.ensure_my_profile(
  p_display_name TEXT DEFAULT NULL,
  p_username TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_meta JSONB;
  v_display TEXT;
  v_uname TEXT;
  v_verified BOOLEAN;
  v_prof public.profiles%ROWTYPE;
  v_roles TEXT[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED';
  END IF;

  SELECT email, raw_user_meta_data, (email_confirmed_at IS NOT NULL)
  INTO v_email, v_meta, v_verified
  FROM auth.users WHERE id = v_uid;

  v_email := lower(trim(coalesce(v_email, '')));
  v_display := left(trim(coalesce(
    nullif(p_display_name, ''),
    v_meta->>'display_name',
    v_meta->>'full_name',
    split_part(v_email, '@', 1),
    'Cricket Fan'
  )), 80);

  v_uname := left(coalesce(nullif(lower(regexp_replace(
    coalesce(nullif(p_username, ''), v_meta->>'username', split_part(v_email, '@', 1), 'fan'),
    '[^a-zA-Z0-9_]', '_', 'g'
  )), ''), 'fan'), 32);

  IF EXISTS (SELECT 1 FROM public.profiles p WHERE p.username = v_uname AND p.id <> v_uid) THEN
    v_uname := left(v_uname, 26) || '_' || left(replace(v_uid::text, '-', ''), 5);
  END IF;

  INSERT INTO public.profiles (
    id, username, display_name, email, avatar_initials, verified_email,
    points_balance, total_earned, total_redeemed, prediction_accuracy, winning_streak, quizzes_completed, level
  ) VALUES (
    v_uid, v_uname, v_display, v_email,
    public.compute_avatar_initials(v_display), coalesce(v_verified, FALSE),
    0, 0, 0, 0, 0, 0, 'Rookie'
  )
  ON CONFLICT (id) DO UPDATE SET
    verified_email = public.profiles.verified_email OR coalesce(v_verified, FALSE)
  RETURNING * INTO v_prof;

  INSERT INTO public.user_roles (user_id, role) VALUES (v_uid, 'USER') ON CONFLICT DO NOTHING;
  INSERT INTO public.user_preferences (user_id) VALUES (v_uid) ON CONFLICT DO NOTHING;

  SELECT array_agg(role) INTO v_roles FROM public.user_roles WHERE user_id = v_uid;

  RETURN jsonb_build_object(
    'id', v_prof.id,
    'email', v_prof.email,
    'username', v_prof.username,
    'display_name', v_prof.display_name,
    'bio', v_prof.bio,
    'avatar_initials', v_prof.avatar_initials,
    'status', v_prof.status,
    'roles', coalesce(v_roles, ARRAY['USER']),
    'points_balance', v_prof.points_balance,
    'total_earned', v_prof.total_earned,
    'total_redeemed', v_prof.total_redeemed,
    'prediction_accuracy', v_prof.prediction_accuracy,
    'winning_streak', v_prof.winning_streak,
    'quizzes_completed', v_prof.quizzes_completed,
    'level', v_prof.level,
    'favourite_teams', v_prof.favourite_teams,
    'favourite_players', v_prof.favourite_players,
    'verified_email', v_prof.verified_email,
    'created_at', v_prof.created_at
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.submit_and_settle_prediction(
  p_match_ref TEXT,
  p_over_number INT,
  p_bucket TEXT,
  p_actual_runs INT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_match_id UUID;
  v_pred public.predictions%ROWTYPE;
  v_actual_bucket TEXT;
  v_status TEXT := 'LOCKED';
  v_points INT := NULL;
  v_total_preds INT;
  v_correct_preds INT;
  v_new_balance INT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED';
  END IF;
  IF p_bucket NOT IN ('0-5', '6-10', '11+') THEN
    RAISE EXCEPTION 'INVALID_BUCKET';
  END IF;

  PERFORM public.ensure_my_profile();

  SELECT id INTO v_match_id FROM public.matches
  WHERE external_ref = p_match_ref OR id::text = p_match_ref
  LIMIT 1;
  IF v_match_id IS NULL THEN
    SELECT id INTO v_match_id FROM public.matches ORDER BY created_at ASC LIMIT 1;
  END IF;
  IF v_match_id IS NULL THEN
    RAISE EXCEPTION 'MATCH_NOT_FOUND';
  END IF;

  SELECT * INTO v_pred FROM public.predictions
  WHERE user_id = v_uid AND match_id = v_match_id AND over_number = p_over_number;

  IF NOT FOUND THEN
    INSERT INTO public.predictions (user_id, match_id, over_number, predicted_bucket, locked, status)
    VALUES (v_uid, v_match_id, p_over_number, p_bucket, TRUE, 'LOCKED')
    RETURNING * INTO v_pred;

    INSERT INTO public.user_activities (user_id, activity_type, title, detail, xp_delta)
    VALUES (v_uid, 'prediction', format('Locked Over %s Prediction', p_over_number), format('Picked %s runs', p_bucket), 0);
  END IF;

  IF p_actual_runs IS NOT NULL AND v_pred.settled_at IS NULL THEN
    v_actual_bucket := CASE
      WHEN p_actual_runs <= 5 THEN '0-5'
      WHEN p_actual_runs <= 10 THEN '6-10'
      ELSE '11+'
    END;
    IF p_bucket = v_actual_bucket THEN
      v_status := 'CORRECT'; v_points := 10;
    ELSIF (p_bucket = '6-10') OR (v_actual_bucket = '6-10') THEN
      v_status := 'ADJACENT'; v_points := 3;
    ELSE
      v_status := 'INCORRECT'; v_points := 0;
    END IF;

    UPDATE public.predictions
    SET actual_runs = p_actual_runs, actual_bucket = v_actual_bucket,
        points_awarded = v_points, status = v_status, settled_at = NOW()
    WHERE id = v_pred.id
    RETURNING * INTO v_pred;

    SELECT count(*), count(*) FILTER (WHERE status = 'CORRECT')
    INTO v_total_preds, v_correct_preds
    FROM public.predictions WHERE user_id = v_uid AND settled_at IS NOT NULL;

    IF v_points > 0 THEN
      INSERT INTO public.points_transactions (user_id, tx_type, points, reason, verification_status, idempotency_key)
      VALUES (v_uid, 'earn', v_points, format('Over %s Prediction (%s)', p_over_number, v_status), 'verified',
              format('pred:%s:%s:%s', v_uid, v_match_id, p_over_number))
      ON CONFLICT (idempotency_key) DO NOTHING;

      UPDATE public.profiles
      SET points_balance = points_balance + v_points,
          total_earned = total_earned + v_points,
          prediction_accuracy = CASE WHEN v_total_preds > 0 THEN round((v_correct_preds::numeric / v_total_preds) * 100, 2) ELSE 0 END,
          winning_streak = CASE WHEN v_status = 'CORRECT' THEN winning_streak + 1 ELSE 0 END
      WHERE id = v_uid
      RETURNING points_balance INTO v_new_balance;

      INSERT INTO public.user_activities (user_id, activity_type, title, detail, xp_delta)
      VALUES (v_uid, 'prediction', format('Over %s Prediction Settled (+%s pts)', p_over_number, v_points),
              format('Pick %s · Actual %s runs (%s)', p_bucket, p_actual_runs, v_status), v_points);
    ELSE
      UPDATE public.profiles
      SET prediction_accuracy = CASE WHEN v_total_preds > 0 THEN round((v_correct_preds::numeric / v_total_preds) * 100, 2) ELSE 0 END,
          winning_streak = 0
      WHERE id = v_uid
      RETURNING points_balance INTO v_new_balance;
    END IF;
  END IF;

  RETURN to_jsonb(v_pred);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.submit_user_quiz_attempt(
  p_quiz_ref TEXT,
  p_score INT,
  p_correct_count INT,
  p_total_questions INT
)
RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_quiz_id UUID;
  v_quiz_title TEXT;
  v_attempt public.quiz_attempts%ROWTYPE;
  v_safe_score INT := greatest(0, least(coalesce(p_score, 0), 200));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED';
  END IF;

  PERFORM public.ensure_my_profile();

  v_quiz_id := CASE
    WHEN p_quiz_ref = 'quiz-live-1' THEN '22222222-2222-4222-8222-222222222001'::uuid
    WHEN p_quiz_ref = 'quiz-daily-1' THEN '22222222-2222-4222-8222-222222222002'::uuid
    WHEN p_quiz_ref = 'quiz-gen-1' THEN '22222222-2222-4222-8222-222222222003'::uuid
    ELSE p_quiz_ref::uuid
  END;

  SELECT title INTO v_quiz_title FROM public.quizzes WHERE id = v_quiz_id;
  IF v_quiz_title IS NULL THEN
    RAISE EXCEPTION 'QUIZ_NOT_FOUND';
  END IF;

  IF EXISTS (SELECT 1 FROM public.quiz_attempts WHERE quiz_id = v_quiz_id AND user_id = v_uid) THEN
    RAISE EXCEPTION 'ALREADY_COMPLETED';
  END IF;

  INSERT INTO public.quiz_attempts (quiz_id, user_id, score, correct_count, total_questions)
  VALUES (v_quiz_id, v_uid, v_safe_score, greatest(0, p_correct_count), greatest(1, p_total_questions))
  RETURNING * INTO v_attempt;

  UPDATE public.profiles
  SET points_balance = points_balance + v_safe_score,
      total_earned = total_earned + v_safe_score,
      quizzes_completed = quizzes_completed + 1
  WHERE id = v_uid;

  IF v_safe_score > 0 THEN
    INSERT INTO public.points_transactions (user_id, tx_type, points, reason, verification_status, idempotency_key)
    VALUES (v_uid, 'earn', v_safe_score, format('Quiz completed: %s', v_quiz_title), 'verified',
            format('quiz:%s:user:%s', v_quiz_id, v_uid))
    ON CONFLICT (idempotency_key) DO NOTHING;
  END IF;

  INSERT INTO public.user_activities (user_id, activity_type, title, detail, xp_delta)
  VALUES (v_uid, 'quiz', format('Completed %s', v_quiz_title), format('Earned +%s XP', v_safe_score), v_safe_score);

  RETURN to_jsonb(v_attempt);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.redeem_user_reward(
  p_reward_ref TEXT,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_reward public.reward_catalog%ROWTYPE;
  v_prof public.profiles%ROWTYPE;
  v_tx public.points_transactions%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED';
  END IF;

  PERFORM public.ensure_my_profile();

  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_tx FROM public.points_transactions WHERE idempotency_key = p_idempotency_key;
    IF FOUND THEN
      RETURN jsonb_build_object('duplicate', TRUE, 'transaction_id', v_tx.id, 'verification_status', v_tx.verification_status);
    END IF;
  END IF;

  SELECT * INTO v_reward FROM public.reward_catalog
  WHERE id::text = p_reward_ref OR (
    (p_reward_ref = 'rw-1' AND name = 'Hurricanes Night Jersey') OR
    (p_reward_ref = 'rw-2' AND name = 'Skyline Oval Founder Badge') OR
    (p_reward_ref = 'rw-3' AND name = 'Signed Demo Match Ball') OR
    (p_reward_ref = 'rw-4' AND name = 'Prediction Streak Boost Badge') OR
    (p_reward_ref = 'rw-5' AND name = 'Quiz Champion Crown') OR
    (p_reward_ref = 'rw-6' AND name = 'Death Overs Cap')
  )
  LIMIT 1;

  IF NOT FOUND OR NOT v_reward.is_active THEN
    RAISE EXCEPTION 'REWARD_NOT_FOUND';
  END IF;
  IF v_reward.stock <= 0 THEN
    RAISE EXCEPTION 'OUT_OF_STOCK';
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF v_prof.points_balance < v_reward.points_cost THEN
    RAISE EXCEPTION 'INSUFFICIENT_POINTS';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.points_transactions
    WHERE user_id = v_uid AND reward_id = v_reward.id AND tx_type = 'redeem' AND verification_status <> 'rejected'
  ) THEN
    RAISE EXCEPTION 'ALREADY_REDEEMED';
  END IF;

  UPDATE public.profiles
  SET points_balance = points_balance - v_reward.points_cost,
      total_redeemed = total_redeemed + v_reward.points_cost
  WHERE id = v_uid
  RETURNING * INTO v_prof;

  UPDATE public.reward_catalog SET stock = stock - 1 WHERE id = v_reward.id;

  INSERT INTO public.points_transactions (user_id, reward_id, tx_type, points, reason, verification_status, idempotency_key)
  VALUES (v_uid, v_reward.id, 'redeem', v_reward.points_cost, format('Redeemed %s', v_reward.name), 'approved', p_idempotency_key)
  RETURNING * INTO v_tx;

  INSERT INTO public.user_activities (user_id, activity_type, title, detail, xp_delta)
  VALUES (v_uid, 'reward', format('Unlocked %s', v_reward.name), format('Spent %s pts', v_reward.points_cost), 0);

  RETURN jsonb_build_object(
    'duplicate', FALSE,
    'transaction_id', v_tx.id,
    'reward_name', v_reward.name,
    'points_spent', v_reward.points_cost,
    'remaining_balance', v_prof.points_balance,
    'verification_status', v_tx.verification_status
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.get_leaderboard(p_limit INT DEFAULT 50)
RETURNS TABLE (
  rank BIGINT,
  user_id UUID,
  username VARCHAR,
  display_name VARCHAR,
  avatar_initials VARCHAR,
  points INTEGER,
  accuracy NUMERIC,
  streak INTEGER,
  level VARCHAR
) AS $$
  SELECT
    row_number() OVER (ORDER BY p.points_balance DESC, p.total_earned DESC, p.created_at ASC) AS rank,
    p.id AS user_id,
    p.username,
    p.display_name,
    p.avatar_initials,
    p.points_balance AS points,
    p.prediction_accuracy AS accuracy,
    p.winning_streak AS streak,
    p.level
  FROM public.profiles p
  WHERE p.status = 'active' AND (p.total_earned > 0 OR p.points_balance > 0)
  ORDER BY p.points_balance DESC, p.total_earned DESC, p.created_at ASC
  LIMIT least(100, greatest(1, p_limit));
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.check_username_available(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_my_profile(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_and_settle_prediction(TEXT, INT, TEXT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_user_quiz_attempt(TEXT, INT, INT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_user_reward(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_leaderboard(INT) TO anon, authenticated;
