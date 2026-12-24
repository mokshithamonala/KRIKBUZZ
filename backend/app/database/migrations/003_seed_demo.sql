-- =============================================================================
-- KRIKBUZZ LIVE — Optional Fictional Development Seed Data
-- Run ONLY in development/staging environments. Marked is_simulation = TRUE.
-- =============================================================================

INSERT INTO public.teams (code, name, hue) VALUES
  ('HBH', 'Harbour Hurricanes', 252),
  ('CPC', 'Capital Chargers', 25),
  ('DSF', 'Desert Falcons', 75),
  ('NTW', 'Northern Wolves', 300),
  ('CMR', 'Coastal Mariners', 195),
  ('RYT', 'Royal Titans', 148)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.tournaments (name, season, format, is_simulation)
VALUES ('Demo Premier League', '2026', 'T20', TRUE);

INSERT INTO public.venues (name, city, country, pitch_notes) VALUES
  ('Skyline Oval', 'Harbour City', 'Demo', 'True bounce; shorter leg-side boundary (62 m).'),
  ('Dune Park Arena', 'Mirage Bay', 'Demo', 'Dry surface assisting wrist spin in middle overs.'),
  ('Mariner Bay Ground', 'Mariner Bay', 'Demo', 'Evening coastal dew expected.');

INSERT INTO public.reward_catalog (name, description, category, points_cost, stock, rarity) VALUES
  ('Hurricanes Night Jersey', 'Collector fan jersey (demo catalog item).', 'merchandise', 1500, 12, 'epic'),
  ('Skyline Oval Founder Badge', 'Limited edition glowing profile crest.', 'badges', 350, 99, 'rare'),
  ('Signed Demo Match Ball', 'Collectible leather ball replica.', 'special', 2200, 4, 'legendary'),
  ('Death Overs Cap', 'Midnight navy cap with electric blue seam stitch.', 'merchandise', 900, 25, 'common');

INSERT INTO public.achievements (code, name, description, target, icon_key) VALUES
  ('first_prediction', 'First Prediction', 'Lock in your first over prediction', 1, 'target'),
  ('prediction_streak', 'Prediction Streak', 'Hit 3 correct predictions in a row', 3, 'flame'),
  ('quiz_champion', 'Quiz Champion', 'Score 100% in a live quiz', 1, 'trophy'),
  ('community_voice', 'Community Contributor', 'Post 10 constructive fan messages', 10, 'message')
ON CONFLICT (code) DO NOTHING;
