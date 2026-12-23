-- Incremental idempotent schema for per-user global notification preferences

CREATE TABLE IF NOT EXISTS user_notification_preferences (
  user_id TEXT PRIMARY KEY,
  allow_like INTEGER NOT NULL DEFAULT 1,
  allow_comment INTEGER NOT NULL DEFAULT 1,
  allow_mention INTEGER NOT NULL DEFAULT 1,
  allow_repost INTEGER NOT NULL DEFAULT 1,
  allow_quote INTEGER NOT NULL DEFAULT 1,
  allow_follow INTEGER NOT NULL DEFAULT 1,
  only_from_following INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
