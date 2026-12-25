-- Incremental idempotent schema for private per-user notes (visible only to author)

CREATE TABLE IF NOT EXISTS user_private_notes (
  author_id TEXT NOT NULL,
  target_user_id TEXT NOT NULL,
  note TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (author_id, target_user_id)
);

CREATE INDEX IF NOT EXISTS idx_user_private_notes_target
  ON user_private_notes (target_user_id, author_id);
