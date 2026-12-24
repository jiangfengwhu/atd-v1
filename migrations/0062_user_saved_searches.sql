-- Incremental idempotent schema for user_saved_searches (cloud-synced saved search queries)

CREATE TABLE IF NOT EXISTS user_saved_searches (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  query TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  since TEXT NOT NULL DEFAULT '',
  until TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT '',
  label TEXT NOT NULL DEFAULT '',
  normalized_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_saved_searches_user_normalized_key
  ON user_saved_searches (user_id, normalized_key);

CREATE INDEX IF NOT EXISTS idx_user_saved_searches_user_updated_at
  ON user_saved_searches (user_id, updated_at DESC);
