-- Incremental migration for Private Account & Follow Requests:
-- 1. Add is_private flag to users (default 0 = public)
-- 2. Create follow_requests table and indexes
-- 3. Extend notifications.type CHECK constraint to include 'follow_request'

ALTER TABLE users ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS follow_requests (
  requester_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (requester_id, target_id)
);

CREATE INDEX IF NOT EXISTS idx_follow_requests_target_created
  ON follow_requests (target_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_follow_requests_requester_created
  ON follow_requests (requester_id, created_at DESC);

-- Extend notifications.type CHECK constraint to include 'follow_request'
DROP TABLE IF EXISTS notifications_new;

CREATE TABLE notifications_new (
  id TEXT PRIMARY KEY,
  recipient_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('comment', 'like', 'follow', 'follow_request', 'mention', 'repost', 'quote')),
  post_id TEXT,
  comment_id TEXT,
  content_preview TEXT NOT NULL DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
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
  created_at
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
  created_at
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

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread_type_actor
  ON notifications (recipient_id, type, actor_id, post_id)
  WHERE is_read = 0;
