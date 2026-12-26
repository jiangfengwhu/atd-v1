-- Incremental idempotent schema for per-user hidden posts

CREATE TABLE IF NOT EXISTS user_hidden_posts (
  user_id TEXT NOT NULL,
  post_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, post_id)
);

CREATE INDEX IF NOT EXISTS idx_user_hidden_posts_user_created
  ON user_hidden_posts (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_hidden_posts_post_user
  ON user_hidden_posts (post_id, user_id);
