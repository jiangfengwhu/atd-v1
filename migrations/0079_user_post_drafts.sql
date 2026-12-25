-- Incremental idempotent schema for cloud-synced per-user post drafts

CREATE TABLE IF NOT EXISTS user_post_drafts (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  device_label TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE INDEX IF NOT EXISTS idx_user_post_drafts_user_updated
  ON user_post_drafts (user_id, updated_at DESC);
