-- Incremental migration for Account Security Center:
-- 1. Cross-device session metadata (device label, client type, last active timestamp)
-- 2. Purpose-isolated and user-scoped email OTPs
-- 3. Account deactivation lifecycle status on users

ALTER TABLE sessions ADD COLUMN device_label TEXT NOT NULL DEFAULT '';
ALTER TABLE sessions ADD COLUMN client_type TEXT NOT NULL DEFAULT 'web';
ALTER TABLE sessions ADD COLUMN last_active_at TEXT NOT NULL DEFAULT '';

UPDATE sessions
SET last_active_at = created_at
WHERE last_active_at = '';

CREATE INDEX IF NOT EXISTS idx_sessions_user_active
  ON sessions (user_id, last_active_at DESC, created_at DESC);

ALTER TABLE email_otps ADD COLUMN purpose TEXT NOT NULL DEFAULT 'login';
ALTER TABLE email_otps ADD COLUMN user_id TEXT;

CREATE INDEX IF NOT EXISTS idx_email_otps_purpose_lookup
  ON email_otps (email, purpose, consumed, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_email_otps_user_purpose
  ON email_otps (user_id, purpose, created_at DESC);

ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE users ADD COLUMN deactivated_at TEXT;

CREATE INDEX IF NOT EXISTS idx_users_status
  ON users (status);
