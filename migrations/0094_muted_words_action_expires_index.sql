-- Incremental idempotent composite index for action-scoped active muted word checks and SQL warn pushdown

CREATE INDEX IF NOT EXISTS idx_user_muted_words_user_action_expires
  ON user_muted_words (user_id, action, expires_at);
