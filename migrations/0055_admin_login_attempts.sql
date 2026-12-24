-- Per-IP admin login rate-limiting table to isolate lockouts by client IP
-- and support resetting expired lockout windows atomically.
CREATE TABLE IF NOT EXISTS admin_login_attempts (
  ip_key TEXT PRIMARY KEY,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_login_attempts_updated_at
  ON admin_login_attempts (updated_at);
