-- Composite indexes for scheduled posts batch publishing:
-- 1. Enable index range pruning when recovering stuck 'publishing' rows without COALESCE.
-- 2. Satisfy due 'pending' scan ORDER BY (scheduled_at ASC, created_at ASC) without TEMP B-TREE.
CREATE INDEX IF NOT EXISTS idx_scheduled_posts_status_publishing_started
  ON scheduled_posts (status, publishing_started_at);

CREATE INDEX IF NOT EXISTS idx_scheduled_posts_status_scheduled_created
  ON scheduled_posts (status, scheduled_at, created_at);
