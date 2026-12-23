-- Incremental migration to add per-post visibility ('public' | 'unlisted' | 'followers')
-- Existing posts default to 'public' to preserve current behavior.

ALTER TABLE posts
  ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public'
  CHECK (visibility IN ('public', 'unlisted', 'followers'));

CREATE INDEX IF NOT EXISTS idx_posts_visibility_created_at
  ON posts (visibility, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_posts_visibility_updated_at
  ON posts (visibility, updated_at);

CREATE INDEX IF NOT EXISTS idx_posts_author_visibility_created_at
  ON posts (author_id, visibility, created_at DESC);
