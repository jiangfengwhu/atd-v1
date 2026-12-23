-- Add pinned_post_id column to user_profiles for single profile pinned post support

ALTER TABLE user_profiles
  ADD COLUMN pinned_post_id TEXT DEFAULT NULL REFERENCES posts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_user_profiles_pinned_post_id
  ON user_profiles (pinned_post_id);
