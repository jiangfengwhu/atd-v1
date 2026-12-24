-- Idempotent cleanup migration for historical Cron English template posts and dirty numeric/symbol-only tags
-- Strictly targets legacy Cron auto-published template posts (author_id = 'official_trends' AND id NOT LIKE 'trend_%')
-- Never deletes curated migration posts (id LIKE 'trend_%')

-- 1. Cascade-delete all dependent rows referencing historical Cron template posts
DELETE FROM post_tags
WHERE post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

DELETE FROM post_poll_votes
WHERE poll_id IN (
  SELECT id FROM post_polls
  WHERE post_id IN (
    SELECT id FROM posts
    WHERE author_id = 'official_trends'
      AND id NOT LIKE 'trend_%'
      AND content LIKE '【热点观察】%'
      AND content LIKE '%官方热点观察自动同步%'
  )
);

DELETE FROM post_poll_options
WHERE poll_id IN (
  SELECT id FROM post_polls
  WHERE post_id IN (
    SELECT id FROM posts
    WHERE author_id = 'official_trends'
      AND id NOT LIKE 'trend_%'
      AND content LIKE '【热点观察】%'
      AND content LIKE '%官方热点观察自动同步%'
  )
);

DELETE FROM post_polls
WHERE post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

DELETE FROM notifications
WHERE post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

DELETE FROM user_muted_threads
WHERE root_post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

DELETE FROM comment_ticket_events
WHERE post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

DELETE FROM feedback_tickets
WHERE post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

DELETE FROM comment_mentions
WHERE post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

DELETE FROM post_edit_history
WHERE post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

DELETE FROM post_mentions
WHERE post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

DELETE FROM bookmark_collection_items
WHERE post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

DELETE FROM post_bookmarks
WHERE post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

DELETE FROM post_reposts
WHERE post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

DELETE FROM detached_quotes
WHERE quoted_post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
)
OR quoting_post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

DELETE FROM direct_message_post_shares
WHERE post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

DELETE FROM post_metrics
WHERE post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

DELETE FROM post_likes
WHERE post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

DELETE FROM comment_replies
WHERE post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

DELETE FROM comments
WHERE post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

UPDATE user_profiles
SET pinned_post_id = NULL,
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE pinned_post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

-- 2. Mark linked trend_topics as removed and unlink post_id so discover trendFallback won't surface them
UPDATE trend_topics
SET status = 'removed',
    post_id = NULL,
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE post_id IN (
  SELECT id FROM posts
  WHERE author_id = 'official_trends'
    AND id NOT LIKE 'trend_%'
    AND content LIKE '【热点观察】%'
    AND content LIKE '%官方热点观察自动同步%'
);

-- 3. Delete the historical Cron template posts themselves
DELETE FROM posts
WHERE author_id = 'official_trends'
  AND id NOT LIKE 'trend_%'
  AND content LIKE '【热点观察】%'
  AND content LIKE '%官方热点观察自动同步%';

-- 4. Recompute official_trends posts_count idempotently
UPDATE users
SET posts_count = (
  SELECT COUNT(*) FROM posts WHERE author_id = 'official_trends'
)
WHERE id = 'official_trends';

-- 5. Remove residual pure-numeric / symbol-only dirty tags (e.g. 106, 2026) and orphaned post_tags
DELETE FROM post_tags
WHERE post_id NOT IN (SELECT id FROM posts)
   OR trim(tag) = ''
   OR tag NOT GLOB '*[^0-9_-]*';

-- 6. Idempotent full rebuild of topic_stats from remaining valid posts and post_tags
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
