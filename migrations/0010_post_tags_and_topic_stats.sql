-- Incremental idempotent schema for normalized post_tags index and pre-aggregated topic_stats rollup

CREATE TABLE IF NOT EXISTS post_tags (
  post_id TEXT NOT NULL,
  tag TEXT NOT NULL,
  post_created_at TEXT NOT NULL,
  PRIMARY KEY (post_id, tag)
);

CREATE INDEX IF NOT EXISTS idx_post_tags_tag_created
  ON post_tags (tag, post_created_at DESC, post_id);

CREATE TABLE IF NOT EXISTS topic_stats (
  tag TEXT PRIMARY KEY,
  posts_count INTEGER NOT NULL DEFAULT 0,
  heat_score INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_topic_stats_rank
  ON topic_stats (heat_score DESC, posts_count DESC, tag ASC);

-- Idempotent backfill of post_tags from existing posts.tags_json
INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
SELECT DISTINCT
  p.id,
  je.value,
  p.created_at
FROM posts p
JOIN json_each(CASE WHEN json_valid(p.tags_json) THEN p.tags_json ELSE '[]' END) je
WHERE je.type = 'text'
  AND trim(je.value) != '';

-- Idempotent rebuild of topic_stats from post_tags, posts, and post_metrics
DELETE FROM topic_stats;

INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
SELECT
  pt.tag,
  COUNT(DISTINCT pt.post_id) AS posts_count,
  SUM(
    10
    + COALESCE(p.likes_count, 0) * 3
    + COALESCE(p.comments_count, 0) * 4
    + COALESCE(pm.views_count, 0)
    + COALESCE(pm.bookmarks_count, 0) * 3
    + COALESCE(pm.shares_count, 0) * 3
  ) AS heat_score,
  MAX(COALESCE(pm.updated_at, p.updated_at, p.created_at)) AS updated_at
FROM post_tags pt
JOIN posts p ON p.id = pt.post_id
LEFT JOIN post_metrics pm ON pm.post_id = p.id
GROUP BY pt.tag;
