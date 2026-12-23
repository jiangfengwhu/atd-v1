-- Incremental idempotent schema for user muted words and topic filters

CREATE TABLE IF NOT EXISTS user_muted_words (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  keyword TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT 'both' CHECK (target IN ('content', 'tag', 'both')),
  actor_scope TEXT NOT NULL DEFAULT 'all' CHECK (actor_scope IN ('all', 'exclude_following')),
  mute_notifications INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, keyword)
);

CREATE INDEX IF NOT EXISTS idx_user_muted_words_user_created
  ON user_muted_words (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_muted_words_user_expires
  ON user_muted_words (user_id, expires_at);
