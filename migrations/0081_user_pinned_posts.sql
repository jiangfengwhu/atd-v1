-- Add user_pinned_posts table to support up to 5 ordered pinned posts per user profile
-- Keeps user_profiles.pinned_post_id synced to pin_order = 0 for backward compatibility.

CREATE TABLE IF NOT EXISTS user_pinned_posts (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  pin_order INTEGER NOT NULL DEFAULT 0,
  pinned_at TEXT NOT NULL,
  PRIMARY KEY (user_id, post_id)
);

CREATE INDEX IF NOT EXISTS idx_user_pinned_posts_user_order
  ON user_pinned_posts (user_id, pin_order ASC, pinned_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_pinned_posts_post_id
  ON user_pinned_posts (post_id);

-- Backfill existing valid single pinned posts from user_profiles
INSERT OR IGNORE INTO user_pinned_posts (user_id, post_id, pin_order, pinned_at)
SELECT up.user_id,
       up.pinned_post_id,
       0,
       COALESCE(
         NULLIF(up.updated_at, ''),
         p.created_at,
         strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       )
FROM user_profiles up
JOIN posts p
  ON p.id = up.pinned_post_id
 AND p.author_id = up.user_id
WHERE up.pinned_post_id IS NOT NULL
  AND TRIM(up.pinned_post_id) != '';
