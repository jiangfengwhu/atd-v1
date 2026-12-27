-- Idempotent migration to add partial composite indexes on users including noindex
-- for SEO user sitemap sharding and sitemap index lastmod aggregation.

CREATE INDEX IF NOT EXISTS idx_users_sitemap_indexable_created_at
  ON users (status, is_private, noindex, created_at DESC, id DESC, updated_at)
  WHERE posts_count > 0;

CREATE INDEX IF NOT EXISTS idx_users_sitemap_indexable_updated_at
  ON users (status, is_private, noindex, updated_at DESC)
  WHERE posts_count > 0;
