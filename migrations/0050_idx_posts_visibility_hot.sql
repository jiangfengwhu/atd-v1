-- Incremental idempotent composite index for public hot feed ordering (GET /api/posts?sort=hot).
-- Aligns with WHERE p.visibility = 'public' AND ORDER BY p.likes_count DESC, p.comments_count DESC, p.created_at DESC.
-- Preserves legacy idx_posts_hot in 0001_init.sql for queries without a visibility predicate.

CREATE INDEX IF NOT EXISTS idx_posts_visibility_hot
  ON posts (visibility, likes_count DESC, comments_count DESC, created_at DESC);
