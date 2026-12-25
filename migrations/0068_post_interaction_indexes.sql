-- Composite indexes for paginated post interaction queries (likes, reposts, quotes)
-- ordered by newest interaction first.

CREATE INDEX IF NOT EXISTS idx_post_likes_post_created
  ON post_likes (post_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_post_reposts_post_created
  ON post_reposts (post_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_posts_quoted_post_created
  ON posts (quoted_post_id, created_at DESC);
