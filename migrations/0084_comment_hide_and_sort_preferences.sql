-- Reversible author comment/reply hiding and persistent user comment sort preferences
-- 1. Add hidden_by_author and hidden_at columns to comments and comment_replies
-- 2. Add composite indexes for hidden-aware ascending/descending comment pagination and reply loading
-- 3. Add default_comment_sort column to users

ALTER TABLE comments ADD COLUMN hidden_by_author INTEGER NOT NULL DEFAULT 0;
ALTER TABLE comments ADD COLUMN hidden_at TEXT;

ALTER TABLE comment_replies ADD COLUMN hidden_by_author INTEGER NOT NULL DEFAULT 0;
ALTER TABLE comment_replies ADD COLUMN hidden_at TEXT;

CREATE INDEX IF NOT EXISTS idx_comments_post_hidden_created_desc
  ON comments (post_id, hidden_by_author, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_comments_post_hidden_created_asc
  ON comments (post_id, hidden_by_author, created_at ASC, id ASC);

CREATE INDEX IF NOT EXISTS idx_comment_replies_comment_hidden_created_asc
  ON comment_replies (comment_id, hidden_by_author, created_at ASC, id ASC);

ALTER TABLE users ADD COLUMN default_comment_sort TEXT NOT NULL DEFAULT 'oldest';
