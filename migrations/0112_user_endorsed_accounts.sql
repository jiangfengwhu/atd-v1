-- Incremental idempotent schema for user_endorsed_accounts (profile endorsed/featured accounts)

CREATE TABLE IF NOT EXISTS user_endorsed_accounts (
  user_id TEXT NOT NULL,
  target_user_id TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, target_user_id)
);

CREATE INDEX IF NOT EXISTS idx_user_endorsed_accounts_user_order
  ON user_endorsed_accounts (user_id, position ASC, created_at ASC, target_user_id ASC);

CREATE INDEX IF NOT EXISTS idx_user_endorsed_accounts_target
  ON user_endorsed_accounts (target_user_id, user_id);
