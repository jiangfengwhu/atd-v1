ALTER TABLE posts ADD COLUMN thread_root_id TEXT DEFAULT NULL;
ALTER TABLE posts ADD COLUMN parent_post_id TEXT DEFAULT NULL;
ALTER TABLE posts ADD COLUMN thread_position INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_posts_thread_root_pos
  ON posts (thread_root_id, thread_position ASC);

CREATE INDEX IF NOT EXISTS idx_posts_parent_post_id
  ON posts (parent_post_id);
