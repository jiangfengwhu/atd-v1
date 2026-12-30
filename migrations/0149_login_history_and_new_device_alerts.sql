-- Independent login history audit table and new-device login email alert preference.

ALTER TABLE users ADD COLUMN login_alert_new_device_email INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS user_login_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  session_id TEXT,
  device_label TEXT NOT NULL DEFAULT '未知设备',
  client_type TEXT NOT NULL DEFAULT 'web',
  auth_method TEXT NOT NULL DEFAULT 'email_otp',
  is_new_device INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  alert_email_status TEXT NOT NULL DEFAULT 'not_needed',
  alert_email_sent_at TEXT,
  ended_at TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_login_history_user_created
  ON user_login_history (user_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_user_login_history_user_device_created
  ON user_login_history (user_id, device_label, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_login_history_session_id
  ON user_login_history (session_id);
