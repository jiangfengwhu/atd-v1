-- Incremental idempotent schema for user_followed_tags (topic subscriptions)

CREATE TABLE IF NOT EXISTS user_followed_tags (
  user_id TEXT NOT NULL,
  tag TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, tag)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_followed_tags_user_tag_lower
  ON user_followed_tags (user_id, LOWER(tag));

CREATE INDEX IF NOT EXISTS idx_user_followed_tags_user_created
  ON user_followed_tags (user_id, created_at DESC, tag ASC);

CREATE INDEX IF NOT EXISTS idx_user_followed_tags_tag
  ON user_followed_tags (tag, user_id);
