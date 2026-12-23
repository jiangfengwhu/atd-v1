-- Incremental idempotent schema for private personal user lists and list memberships

CREATE TABLE IF NOT EXISTS user_lists (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_lists_owner_updated
  ON user_lists (owner_id, updated_at DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS user_list_members (
  list_id TEXT NOT NULL,
  member_user_id TEXT NOT NULL,
  added_at TEXT NOT NULL,
  PRIMARY KEY (list_id, member_user_id)
);

CREATE INDEX IF NOT EXISTS idx_user_list_members_list_added
  ON user_list_members (list_id, added_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_list_members_member
  ON user_list_members (member_user_id, list_id);
