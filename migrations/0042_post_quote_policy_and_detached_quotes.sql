-- Incremental migration to add per-post quote policy ('everyone' | 'followers' | 'nobody')
-- and detached_quotes table for post-hoc single-quote detachment.
-- Existing posts default to 'everyone' to preserve current behavior.

ALTER TABLE posts
  ADD COLUMN quote_policy TEXT NOT NULL DEFAULT 'everyone'
  CHECK (quote_policy IN ('everyone', 'followers', 'nobody'));

CREATE TABLE IF NOT EXISTS detached_quotes (
  quoted_post_id TEXT NOT NULL,
  quoting_post_id TEXT NOT NULL,
  detached_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (quoted_post_id, quoting_post_id)
);

CREATE INDEX IF NOT EXISTS idx_detached_quotes_quoting_post
  ON detached_quotes (quoting_post_id);

CREATE INDEX IF NOT EXISTS idx_detached_quotes_quoted_post
  ON detached_quotes (quoted_post_id, created_at DESC);
