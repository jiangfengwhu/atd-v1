-- Incremental migration to add visibility tiers to user_lists and support user list subscriptions with home pinning.
-- Existing user_lists rows default to visibility = 'private' for strict backward compatibility.

ALTER TABLE user_lists
  ADD COLUMN visibility TEXT NOT NULL DEFAULT 'private'
  CHECK (visibility IN ('private', 'unlisted', 'public'));

CREATE INDEX IF NOT EXISTS idx_user_lists_owner_visibility_updated
  ON user_lists (owner_id, visibility, updated_at DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS user_list_subscriptions (
  subscriber_id TEXT NOT NULL,
  list_id TEXT NOT NULL,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  pinned_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (subscriber_id, list_id),
  FOREIGN KEY (list_id) REFERENCES user_lists(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_user_list_subscriptions_subscriber_pinned
  ON user_list_subscriptions (subscriber_id, is_pinned DESC, pinned_order ASC, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_list_subscriptions_list_subscriber
  ON user_list_subscriptions (list_id, subscriber_id);
