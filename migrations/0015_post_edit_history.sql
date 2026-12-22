-- Add edited_at column to posts and create post_edit_history table

ALTER TABLE posts ADD COLUMN edited_at TEXT;

CREATE TABLE IF NOT EXISTS post_edit_history (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  editor_id TEXT NOT NULL,
  previous_content TEXT NOT NULL,
  previous_image_url TEXT NOT NULL DEFAULT '',
  previous_tags_json TEXT NOT NULL DEFAULT '[]',
  edited_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_post_edit_history_post_edited
  ON post_edit_history (post_id, edited_at DESC);
