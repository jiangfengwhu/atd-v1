-- Incremental idempotent schema and backfill for per-author pre-aggregated user_tag_stats

CREATE TABLE IF NOT EXISTS user_tag_stats (
  author_id TEXT NOT NULL,
  tag TEXT NOT NULL,
  public_unlisted_posts_count INTEGER NOT NULL DEFAULT 0,
  total_posts_count INTEGER NOT NULL DEFAULT 0,
  last_used_at TEXT NOT NULL,
  PRIMARY KEY (author_id, tag)
);

CREATE INDEX IF NOT EXISTS idx_user_tag_stats_author_rank
  ON user_tag_stats (author_id, total_posts_count DESC, last_used_at DESC, tag ASC);

CREATE INDEX IF NOT EXISTS idx_user_tag_stats_author_lower_tag
  ON user_tag_stats (author_id, LOWER(tag), total_posts_count DESC, last_used_at DESC, tag ASC);

-- Idempotent full rebuild of user_tag_stats from post_tags and posts
DELETE FROM user_tag_stats;

INSERT INTO user_tag_stats (
  author_id,
  tag,
  public_unlisted_posts_count,
  total_posts_count,
  last_used_at
)
SELECT
  p.author_id,
  pt.tag,
  SUM(CASE WHEN p.visibility IN ('public', 'unlisted') THEN 1 ELSE 0 END) AS public_unlisted_posts_count,
  COUNT(*) AS total_posts_count,
  MAX(pt.post_created_at) AS last_used_at
FROM post_tags pt
JOIN posts p ON p.id = pt.post_id
WHERE TRIM(pt.tag) != ''
GROUP BY p.author_id, pt.tag;
