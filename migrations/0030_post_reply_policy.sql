-- Incremental migration to add per-post reply policy ('everyone' | 'following' | 'mentioned' | 'none')
-- Existing posts default to 'everyone' to preserve current behavior.

ALTER TABLE posts
  ADD COLUMN reply_policy TEXT NOT NULL DEFAULT 'everyone'
  CHECK (reply_policy IN ('everyone', 'following', 'mentioned', 'none'));
