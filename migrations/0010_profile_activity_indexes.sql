-- Composite indexes for user profile counts and activity tabs

CREATE INDEX IF NOT EXISTS idx_post_likes_user_created
  ON post_likes (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_comments_author_created
  ON comments (author_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_posts_author_created
  ON posts (author_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_comment_replies_reply_to_created
  ON comment_replies (reply_to_user_id, created_at DESC);
