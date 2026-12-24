-- Incremental idempotent schema for per-thread notification muting

CREATE TABLE IF NOT EXISTS user_muted_threads (
  user_id TEXT NOT NULL,
  root_post_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, root_post_id)
);

CREATE INDEX IF NOT EXISTS idx_user_muted_threads_user_created
  ON user_muted_threads (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_muted_threads_root_user
  ON user_muted_threads (root_post_id, user_id);
