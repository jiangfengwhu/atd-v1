-- Incremental idempotent schema for public subscribable moderation lists
-- Completely decoupled from private user_lists tables.

CREATE TABLE IF NOT EXISTS moderation_lists (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  recommended_mode TEXT NOT NULL DEFAULT 'mute',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_moderation_lists_owner_updated
  ON moderation_lists (owner_id, updated_at DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS moderation_list_members (
  list_id TEXT NOT NULL,
  member_user_id TEXT NOT NULL,
  added_at TEXT NOT NULL,
  PRIMARY KEY (list_id, member_user_id)
);

CREATE INDEX IF NOT EXISTS idx_moderation_list_members_list_added
  ON moderation_list_members (list_id, added_at DESC);

CREATE INDEX IF NOT EXISTS idx_moderation_list_members_member_list
  ON moderation_list_members (member_user_id, list_id);

CREATE TABLE IF NOT EXISTS moderation_list_subscriptions (
  subscriber_id TEXT NOT NULL,
  list_id TEXT NOT NULL,
  action_mode TEXT NOT NULL DEFAULT 'mute',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (subscriber_id, list_id)
);

CREATE INDEX IF NOT EXISTS idx_moderation_list_subscriptions_sub_mode_list
  ON moderation_list_subscriptions (subscriber_id, action_mode, list_id);

CREATE INDEX IF NOT EXISTS idx_moderation_list_subscriptions_list_sub
  ON moderation_list_subscriptions (list_id, subscriber_id);
