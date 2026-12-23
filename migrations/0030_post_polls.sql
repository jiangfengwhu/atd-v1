-- Idempotent D1 schema for native post polls (single/multi-choice)

CREATE TABLE IF NOT EXISTS post_polls (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL UNIQUE,
  multiple INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  voters_count INTEGER NOT NULL DEFAULT 0,
  votes_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_post_polls_expires_at
  ON post_polls (expires_at);

CREATE TABLE IF NOT EXISTS post_poll_options (
  id TEXT PRIMARY KEY,
  poll_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  label TEXT NOT NULL,
  votes_count INTEGER NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_post_poll_options_poll_pos
  ON post_poll_options (poll_id, position);

CREATE TABLE IF NOT EXISTS post_poll_votes (
  poll_id TEXT NOT NULL,
  option_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (poll_id, option_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_post_poll_votes_poll_user
  ON post_poll_votes (poll_id, user_id);
