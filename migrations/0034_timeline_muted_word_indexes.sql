-- Incremental idempotent index for case-insensitive muted-word tag lookup on post_tags

CREATE INDEX IF NOT EXISTS idx_post_tags_post_lower_tag
  ON post_tags (post_id, LOWER(tag));
