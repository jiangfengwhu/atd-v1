-- Incremental idempotent schema for cross-device timeline & notifications reading markers (Mastodon Markers API)

CREATE TABLE IF NOT EXISTS user_reading_markers (
  user_id TEXT NOT NULL,
  timeline TEXT NOT NULL,
  last_read_id TEXT NOT NULL,
  last_read_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, timeline)
);

CREATE INDEX IF NOT EXISTS idx_user_reading_markers_user_updated
  ON user_reading_markers (user_id, updated_at DESC);
