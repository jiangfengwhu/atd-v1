-- Incremental migration for Poll Expiration Notifications:
-- 1. Add expired_notified_at tracking column & partial index to post_polls,
--    and backfill historical expired polls to prevent a rollout notification storm.
-- 2. Add notify_poll toggle to user_notification_preferences (default 1 = enabled).
-- 3. Rebuild notifications table to extend type CHECK constraint with 'poll',
--    preserving all existing rows and indexes (including 0077 covering index).

-- 1. Track expiration notification dispatch on post_polls
ALTER TABLE post_polls
  ADD COLUMN expired_notified_at TEXT DEFAULT NULL;

UPDATE post_polls
SET expired_notified_at = expires_at
WHERE expired_notified_at IS NULL
  AND expires_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now');

CREATE INDEX IF NOT EXISTS idx_post_polls_pending_expiration_notify
  ON post_polls (expires_at)
  WHERE expired_notified_at IS NULL;

-- 2. Add poll expiration notification preference toggle
ALTER TABLE user_notification_preferences
  ADD COLUMN notify_poll INTEGER NOT NULL DEFAULT 1;

-- 3. Extend notifications.type CHECK constraint to include 'poll'
DROP TABLE IF EXISTS notifications_new;

CREATE TABLE notifications_new (
  id TEXT PRIMARY KEY,
  recipient_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('comment', 'like', 'follow', 'follow_request', 'mention', 'repost', 'quote', 'new_post', 'poll')),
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
