-- Idempotent backfill migration for historical official_trends Chinese trend posts missing posts.language
-- Only fills NULL or blank language values for official_trends; preserves all existing non-empty values and non-trend user posts.

UPDATE posts
SET language = 'zh'
WHERE author_id = 'official_trends'
  AND (language IS NULL OR TRIM(language) = '');
