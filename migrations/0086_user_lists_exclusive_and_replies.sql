-- Incremental migration to add Mastodon-parity exclusive list flag and replies policy
-- Existing user_lists rows default to is_exclusive = 0 and replies_policy = 'list' for backward compatibility.

ALTER TABLE user_lists
  ADD COLUMN is_exclusive INTEGER NOT NULL DEFAULT 0;

ALTER TABLE user_lists
  ADD COLUMN replies_policy TEXT NOT NULL DEFAULT 'list'
  CHECK (replies_policy IN ('followed', 'list', 'none'));

CREATE INDEX IF NOT EXISTS idx_user_lists_owner_exclusive
  ON user_lists (owner_id, is_exclusive, id);
