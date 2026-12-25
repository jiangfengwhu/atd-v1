-- Incremental migration for Following Feed Preferences and per-account hide reposts:
-- 1. Add hide_reposts flag to user_follows (default 0 = show reposts from followed user)
-- 2. Add global following feed filter flags to users (default 0 = show all)

ALTER TABLE user_follows ADD COLUMN hide_reposts INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_user_follows_follower_hide_reposts
  ON user_follows (follower_id, created_at DESC)
  WHERE hide_reposts = 1;

ALTER TABLE users ADD COLUMN following_hide_reposts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN following_hide_replies INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN following_hide_quotes INTEGER NOT NULL DEFAULT 0;
