-- Lightweight indexes for index-friendly sitemap MAX(updated_at / created_at) aggregations
-- Note: idx_posts_created_at ON posts (created_at DESC) already exists in 0001_init.sql

CREATE INDEX IF NOT EXISTS idx_posts_updated_at
  ON posts (updated_at);

CREATE INDEX IF NOT EXISTS idx_users_updated_at
  ON users (updated_at);

CREATE INDEX IF NOT EXISTS idx_users_created_at
  ON users (created_at);

CREATE INDEX IF NOT EXISTS idx_topic_stats_updated_at
  ON topic_stats (updated_at)
  WHERE posts_count > 0 AND TRIM(tag) != '';
