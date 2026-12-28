-- Composite index for public curated lists sitemap ordering and aggregation
-- Eliminates idx_users_status full scans and USE TEMP B-TREE FOR ORDER BY

CREATE INDEX IF NOT EXISTS idx_user_lists_visibility_updated_created_id
  ON user_lists (visibility, updated_at DESC, created_at DESC, id DESC);
