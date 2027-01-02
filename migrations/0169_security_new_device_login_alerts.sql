-- Incremental idempotent migration for New-Device Login In-App Security Alerts:
-- 1. Rebuild notifications table to extend type CHECK constraint with
--    'security_new_device_login', preserving all existing rows and all 15 indexes
--    (13 from 0108 + 2 unread main partial indexes from 0142).
-- 2. Rebuild user_login_history table to add alert_acknowledged_at TEXT column,
--    preserving all existing rows and indexes, plus an index for unacknowledged
--    new-device login alerts.

DROP TABLE IF EXISTS notifications_new;

CREATE TABLE notifications_new (
  id TEXT PRIMARY KEY,
  recipient_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('comment', 'like', 'follow', 'follow_request', 'mention', 'repost', 'quote', 'new_post', 'poll', 'post_edit', 'report_resolved', 'security_new_device_login')),
  post_id TEXT,
  comment_id TEXT,
  content_preview TEXT NOT NULL DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  filtered_reason TEXT DEFAULT NULL
);

INSERT OR IGNORE INTO notifications_new (
  id,
  recipient_id,
  actor_id,
  type,
  post_id,
  comment_id,
  content_preview,
  is_read,
  created_at,
  filtered_reason
)
SELECT
  id,
  recipient_id,
  actor_id,
  type,
  post_id,
  comment_id,
  content_preview,
  is_read,
  created_at,
  filtered_reason
FROM notifications;

DROP TABLE notifications;
ALTER TABLE notifications_new RENAME TO notifications;

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
  ON notifications (recipient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_type_created
  ON notifications (recipient_id, type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread
  ON notifications (recipient_id, is_read);

CREATE INDEX IF NOT EXISTS idx_notifications_post_id
  ON notifications (post_id);

CREATE INDEX IF NOT EXISTS idx_notifications_dedup
  ON notifications (recipient_id, actor_id, type, post_id, is_read);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_type_post_created
  ON notifications (recipient_id, type, post_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_filtered_created
  ON notifications (recipient_id, created_at DESC)
  WHERE filtered_reason IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread_type_actor
  ON notifications (recipient_id, filtered_reason, type, actor_id, post_id)
  WHERE is_read = 0;

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_filtered_covering
  ON notifications (recipient_id, filtered_reason, actor_id, post_id, created_at DESC)
  WHERE filtered_reason IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_comment_id
  ON notifications (comment_id);

CREATE INDEX IF NOT EXISTS idx_notifications_actor_id
  ON notifications (actor_id);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_main_created_id
  ON notifications (recipient_id, created_at DESC, id DESC)
  WHERE filtered_reason IS NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_type_main_created_id
  ON notifications (recipient_id, type, created_at DESC, id DESC)
  WHERE filtered_reason IS NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread_main_created_id
  ON notifications (recipient_id, created_at DESC, id DESC)
  WHERE filtered_reason IS NULL AND is_read = 0;

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_type_unread_main_created_id
  ON notifications (recipient_id, type, created_at DESC, id DESC)
  WHERE filtered_reason IS NULL AND is_read = 0;

DROP TABLE IF EXISTS user_login_history_new;

CREATE TABLE user_login_history_new (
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
  alert_acknowledged_at TEXT,
  ended_at TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

INSERT OR IGNORE INTO user_login_history_new (
  id,
  user_id,
  session_id,
  device_label,
  client_type,
  auth_method,
  is_new_device,
  status,
  alert_email_status,
  alert_email_sent_at,
  alert_acknowledged_at,
  ended_at,
  expires_at,
  created_at
)
SELECT
  id,
  user_id,
  session_id,
  device_label,
  client_type,
  auth_method,
  is_new_device,
  status,
  alert_email_status,
  alert_email_sent_at,
  NULL,
  ended_at,
  expires_at,
  created_at
FROM user_login_history;

DROP TABLE user_login_history;
ALTER TABLE user_login_history_new RENAME TO user_login_history;

CREATE INDEX IF NOT EXISTS idx_user_login_history_user_created
  ON user_login_history (user_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_user_login_history_user_device_created
  ON user_login_history (user_id, device_label, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_login_history_session_id
  ON user_login_history (session_id);

CREATE INDEX IF NOT EXISTS idx_user_login_history_unack_alerts
  ON user_login_history (user_id, is_new_device, alert_acknowledged_at, created_at DESC);
