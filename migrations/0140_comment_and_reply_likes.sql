-- Comment and reply likes, counts, user indexes, and most_liked hot pagination index

ALTER TABLE comments ADD COLUMN likes_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE comment_replies ADD COLUMN likes_count INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS comment_likes (
  comment_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (comment_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_comment_likes_user_created
  ON comment_likes (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS comment_reply_likes (
  reply_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (reply_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_comment_reply_likes_user_created
  ON comment_reply_likes (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_comments_post_hidden_likes_desc
  ON comments (post_id, hidden_by_author, likes_count DESC, created_at DESC, id DESC);
