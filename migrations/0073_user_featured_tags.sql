-- Incremental idempotent schema for user_featured_tags (profile featured hashtags)

CREATE TABLE IF NOT EXISTS user_featured_tags (
  user_id TEXT NOT NULL,
  tag TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, tag)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_featured_tags_user_tag_lower
  ON user_featured_tags (user_id, LOWER(tag));

CREATE INDEX IF NOT EXISTS idx_user_featured_tags_user_order
  ON user_featured_tags (user_id, position ASC, created_at ASC, tag ASC);
