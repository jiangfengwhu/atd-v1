-- Incremental migration to add per-scheduled-post quote policy ('everyone' | 'followers' | 'nobody')
-- Existing scheduled_posts default to 'everyone' to preserve current behavior.

ALTER TABLE scheduled_posts
  ADD COLUMN quote_policy TEXT NOT NULL DEFAULT 'everyone'
  CHECK (quote_policy IN ('everyone', 'followers', 'nobody'));
