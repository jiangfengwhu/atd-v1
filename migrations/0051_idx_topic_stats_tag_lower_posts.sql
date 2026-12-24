-- Incremental idempotent expression index for case-insensitive topic_stats canonical lookup
-- Supports POST /api/topics/:tag/follow WHERE LOWER(tag) = LOWER(?) without full index scan.

CREATE INDEX IF NOT EXISTS idx_topic_stats_tag_lower_posts
  ON topic_stats (LOWER(tag), posts_count DESC, tag ASC);
