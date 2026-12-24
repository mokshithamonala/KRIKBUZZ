-- =============================================================================
-- KRIKBUZZ LIVE — Supabase Row Level Security (RLS) Policies
-- Migration: 002_rls_policies.sql
-- =============================================================================

-- Helper function: verify role directly from DB user_roles (never from JWT metadata!)
CREATE OR REPLACE FUNCTION public.has_role(required_roles TEXT[])
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role = ANY(required_roles)
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Enable RLS on all user-facing and admin tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.innings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batting_scorecards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bowling_scorecards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partnerships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fall_of_wickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commentary ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reward_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.points_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.camera_feeds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.moderation_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anomaly_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

-- Public read policies for cricket match data
CREATE POLICY "public_read_matches" ON public.matches FOR SELECT USING (TRUE);
CREATE POLICY "public_read_innings" ON public.innings FOR SELECT USING (TRUE);
CREATE POLICY "public_read_deliveries" ON public.deliveries FOR SELECT USING (TRUE);
CREATE POLICY "public_read_batting" ON public.batting_scorecards FOR SELECT USING (TRUE);
CREATE POLICY "public_read_bowling" ON public.bowling_scorecards FOR SELECT USING (TRUE);
CREATE POLICY "public_read_partnerships" ON public.partnerships FOR SELECT USING (TRUE);
CREATE POLICY "public_read_fow" ON public.fall_of_wickets FOR SELECT USING (TRUE);
CREATE POLICY "public_read_commentary" ON public.commentary FOR SELECT USING (TRUE);
CREATE POLICY "public_read_polls" ON public.polls FOR SELECT USING (TRUE);
CREATE POLICY "public_read_poll_options" ON public.poll_options FOR SELECT USING (TRUE);
CREATE POLICY "public_read_quizzes" ON public.quizzes FOR SELECT USING (TRUE);
CREATE POLICY "public_read_rewards" ON public.reward_catalog FOR SELECT USING (is_active = TRUE);
CREATE POLICY "public_read_cameras" ON public.camera_feeds FOR SELECT USING (is_active = TRUE);
CREATE POLICY "public_read_posts" ON public.community_posts FOR SELECT USING (is_removed = FALSE);

-- User isolation policies
CREATE POLICY "profiles_select_self_or_admin" ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.has_role(ARRAY['MODERATOR', 'ADMIN', 'SUPER_ADMIN']));
CREATE POLICY "profiles_update_self" ON public.profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE POLICY "prefs_own" ON public.user_preferences
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "notif_prefs_own" ON public.notification_preferences
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "notifications_own_or_broadcast" ON public.notifications
  FOR SELECT USING (user_id IS NULL OR user_id = auth.uid());
CREATE POLICY "notifications_update_own" ON public.notifications
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "predictions_own_or_admin" ON public.predictions
  FOR SELECT USING (user_id = auth.uid() OR public.has_role(ARRAY['ADMIN', 'SUPER_ADMIN']));
CREATE POLICY "predictions_insert_own" ON public.predictions
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY "poll_votes_insert_own" ON public.poll_votes
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "poll_votes_select_own" ON public.poll_votes
  FOR SELECT USING (user_id = auth.uid() OR public.has_role(ARRAY['ADMIN', 'SUPER_ADMIN']));

CREATE POLICY "quiz_attempts_own" ON public.quiz_attempts
  FOR SELECT USING (user_id = auth.uid() OR public.has_role(ARRAY['ADMIN', 'SUPER_ADMIN']));

CREATE POLICY "posts_insert_auth" ON public.community_posts
  FOR INSERT WITH CHECK (auth.uid() = author_id);
CREATE POLICY "posts_update_own_or_mod" ON public.community_posts
  FOR UPDATE USING (auth.uid() = author_id OR public.has_role(ARRAY['MODERATOR', 'ADMIN', 'SUPER_ADMIN']));

CREATE POLICY "reactions_own" ON public.post_reactions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "points_tx_own_or_admin" ON public.points_transactions
  FOR SELECT USING (user_id = auth.uid() OR public.has_role(ARRAY['ADMIN', 'SUPER_ADMIN']));

-- Admin / Moderator restricted tables
CREATE POLICY "admin_manage_roles" ON public.user_roles
  FOR ALL USING (public.has_role(ARRAY['SUPER_ADMIN']));
CREATE POLICY "roles_read_own" ON public.user_roles
  FOR SELECT USING (user_id = auth.uid() OR public.has_role(ARRAY['ADMIN', 'SUPER_ADMIN']));

CREATE POLICY "admin_manage_matches" ON public.matches
  FOR ALL USING (public.has_role(ARRAY['ADMIN', 'SUPER_ADMIN']));
CREATE POLICY "admin_manage_deliveries" ON public.deliveries
  FOR ALL USING (public.has_role(ARRAY['ADMIN', 'SUPER_ADMIN']));
CREATE POLICY "admin_manage_polls" ON public.polls
  FOR ALL USING (public.has_role(ARRAY['ADMIN', 'SUPER_ADMIN']));
CREATE POLICY "admin_manage_quizzes" ON public.quizzes
  FOR ALL USING (public.has_role(ARRAY['ADMIN', 'SUPER_ADMIN']));
CREATE POLICY "admin_read_quiz_questions" ON public.quiz_questions
  FOR SELECT USING (public.has_role(ARRAY['ADMIN', 'SUPER_ADMIN']));
CREATE POLICY "admin_manage_rewards" ON public.reward_catalog
  FOR ALL USING (public.has_role(ARRAY['ADMIN', 'SUPER_ADMIN']));
CREATE POLICY "admin_manage_cameras" ON public.camera_feeds
  FOR ALL USING (public.has_role(ARRAY['ADMIN', 'SUPER_ADMIN']));

CREATE POLICY "reports_insert_auth" ON public.moderation_reports
  FOR INSERT WITH CHECK (auth.uid() = reporter_id);
CREATE POLICY "reports_mod_access" ON public.moderation_reports
  FOR SELECT USING (public.has_role(ARRAY['MODERATOR', 'ADMIN', 'SUPER_ADMIN']));
CREATE POLICY "reports_mod_update" ON public.moderation_reports
  FOR UPDATE USING (public.has_role(ARRAY['MODERATOR', 'ADMIN', 'SUPER_ADMIN']));

CREATE POLICY "admin_read_ai_logs" ON public.ai_usage_logs
  FOR SELECT USING (public.has_role(ARRAY['ADMIN', 'SUPER_ADMIN']));
CREATE POLICY "admin_manage_anomalies" ON public.anomaly_events
  FOR ALL USING (public.has_role(ARRAY['ADMIN', 'SUPER_ADMIN']));

-- Append-only audit logs: admins can read, NO update/delete policy for ordinary admins
CREATE POLICY "audit_logs_read_admin" ON public.audit_logs
  FOR SELECT USING (public.has_role(ARRAY['ADMIN', 'SUPER_ADMIN']));
CREATE POLICY "audit_logs_insert_service_only" ON public.audit_logs
  FOR INSERT WITH CHECK (public.has_role(ARRAY['ADMIN', 'SUPER_ADMIN']));

CREATE POLICY "settings_admin_all" ON public.system_settings
  FOR ALL USING (public.has_role(ARRAY['SUPER_ADMIN']));
