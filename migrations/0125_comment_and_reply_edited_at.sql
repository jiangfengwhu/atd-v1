-- Support inline editing for comments and second-level replies
-- Add nullable edited_at columns to comments and comment_replies (existing rows default to NULL)

ALTER TABLE comments ADD COLUMN edited_at TEXT;
ALTER TABLE comment_replies ADD COLUMN edited_at TEXT;
