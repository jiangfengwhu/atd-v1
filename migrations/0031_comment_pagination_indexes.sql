-- Composite tie-breaker indexes for comment pagination and comment reply listing

CREATE INDEX IF NOT EXISTS idx_comments_post_created_id
  ON comments (post_id, created_at ASC, id ASC);

CREATE INDEX IF NOT EXISTS idx_comment_replies_comment_created_id
  ON comment_replies (comment_id, created_at ASC, id ASC);
