-- Incremental migration for logged-out visibility isolation:
-- Add hide_from_logged_out (default 0 = visible to logged-out visitors) to users
-- and update sitemap indexable partial composite indexes to include hide_from_logged_out.

ALTER TABLE users ADD COLUMN hide_from_logged_out INTEGER NOT NULL DEFAULT 0;

DROP INDEX IF EXISTS idx_users_sitemap_indexable_created_at;
DROP INDEX IF EXISTS idx_users_sitemap_indexable_updated_at;

CREATE INDEX IF NOT EXISTS idx_users_sitemap_indexable_created_at
  ON users (status, is_private, noindex, hide_from_logged_out, created_at DESC, id DESC, updated_at)
  WHERE posts_count > 0;

CREATE INDEX IF NOT EXISTS idx_users_sitemap_indexable_updated_at
  ON users (status, is_private, noindex, hide_from_logged_out, updated_at DESC)
  WHERE posts_count > 0;
