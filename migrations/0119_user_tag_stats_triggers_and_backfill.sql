-- Incremental idempotent triggers and full backfill for user_tag_stats.
-- Keeps user_tag_stats synchronized automatically across runtime writes and
-- offline trend seed migrations (both local node:sqlite and Cloudflare D1).

CREATE TRIGGER IF NOT EXISTS trg_user_tag_stats_ai
AFTER INSERT ON post_tags
WHEN TRIM(NEW.tag) != ''
BEGIN
  INSERT INTO user_tag_stats (
    author_id,
    tag,
    public_unlisted_posts_count,
    total_posts_count,
    last_used_at
  )
  SELECT
    p.author_id,
    NEW.tag,
    CASE WHEN p.visibility IN ('public', 'unlisted') THEN 1 ELSE 0 END,
    1,
    NEW.post_created_at
  FROM posts p
  WHERE p.id = NEW.post_id
  ON CONFLICT(author_id, tag) DO UPDATE SET
    public_unlisted_posts_count = user_tag_stats.public_unlisted_posts_count + excluded.public_unlisted_posts_count,
    total_posts_count = user_tag_stats.total_posts_count + 1,
    last_used_at = MAX(user_tag_stats.last_used_at, excluded.last_used_at);
END;

CREATE TRIGGER IF NOT EXISTS trg_user_tag_stats_ad
AFTER DELETE ON post_tags
WHEN TRIM(OLD.tag) != ''
BEGIN
  UPDATE user_tag_stats
  SET
    public_unlisted_posts_count = MAX(
      0,
      public_unlisted_posts_count - COALESCE(
        (
          SELECT CASE WHEN p.visibility IN ('public', 'unlisted') THEN 1 ELSE 0 END
          FROM posts p
          WHERE p.id = OLD.post_id
        ),
        0
      )
    ),
    total_posts_count = MAX(0, total_posts_count - 1),
    last_used_at = COALESCE(
      (
        SELECT MAX(pt.post_created_at)
        FROM post_tags pt
        JOIN posts p ON p.id = pt.post_id
        WHERE p.author_id = user_tag_stats.author_id
          AND pt.tag = OLD.tag
      ),
      last_used_at
    )
  WHERE author_id = (SELECT p.author_id FROM posts p WHERE p.id = OLD.post_id)
    AND tag = OLD.tag;

  DELETE FROM user_tag_stats
  WHERE author_id = (SELECT p.author_id FROM posts p WHERE p.id = OLD.post_id)
    AND tag = OLD.tag
    AND total_posts_count <= 0;
END;

CREATE TRIGGER IF NOT EXISTS trg_user_tag_stats_post_visibility_au
AFTER UPDATE OF visibility ON posts
WHEN (CASE WHEN OLD.visibility IN ('public', 'unlisted') THEN 1 ELSE 0 END)
  != (CASE WHEN NEW.visibility IN ('public', 'unlisted') THEN 1 ELSE 0 END)
BEGIN
  UPDATE user_tag_stats
  SET public_unlisted_posts_count = CASE
    WHEN NEW.visibility IN ('public', 'unlisted')
      THEN MIN(total_posts_count, public_unlisted_posts_count + 1)
    ELSE MAX(0, public_unlisted_posts_count - 1)
  END
  WHERE author_id = NEW.author_id
    AND tag IN (
      SELECT pt.tag
      FROM post_tags pt
      WHERE pt.post_id = NEW.id
        AND TRIM(pt.tag) != ''
    );
END;

-- Idempotent full backfill of user_tag_stats from post_tags and posts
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
