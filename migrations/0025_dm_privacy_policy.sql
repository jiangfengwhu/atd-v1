-- Incremental migration to add per-user DM privacy policy ('everyone' | 'following' | 'none')
-- Existing user_profiles rows default to 'everyone' to preserve current behavior.

ALTER TABLE user_profiles
  ADD COLUMN dm_policy TEXT NOT NULL DEFAULT 'everyone'
  CHECK (dm_policy IN ('everyone', 'following', 'none'));
