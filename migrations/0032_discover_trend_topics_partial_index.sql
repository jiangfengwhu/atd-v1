-- Partial index for active trend_topics fallback query in GET /api/discover/topics
-- Replaces unusable leading-column status index scan under status != 'removed' predicate
CREATE INDEX IF NOT EXISTS idx_trend_topics_active_seen
  ON trend_topics (last_seen_at DESC, approx_traffic_num DESC)
  WHERE status != 'removed' AND normalized_tag != '';
