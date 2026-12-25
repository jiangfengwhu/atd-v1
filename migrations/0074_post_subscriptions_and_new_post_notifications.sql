-- Incremental migration for Post Subscriptions (per-follow bell notifications)
-- and async fan-out `new_post` notifications.
-- Note: 0073 is reserved for a parallel PR to avoid migration numbering conflicts.

-- 1. Add notify_on_post flag to user_follows (default 0 = off) and query indexes
ALTER TABLE user_follows
  ADD COLUMN notify_on_post INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_user_follows_following_notify_on_post
  ON user_follows (following_id, notify_on_post, follower_id)
  WHERE notify_on_post = 1;

CREATE INDEX IF NOT EXISTS idx_user_follows_follower_notify_on_post
  ON user_follows (follower_id, created_at DESC)
  WHERE notify_on_post = 1;

-- 2. Add author-side post subscription privacy policy to users
ALTER TABLE users
  ADD COLUMN post_subscription_policy TEXT NOT NULL DEFAULT 'followers'
  CHECK (post_subscription_policy IN ('everyone', 'followers', 'none'));

-- 3. Add global new_post notification toggle to user_notification_preferences
ALTER TABLE user_notification_preferences
  ADD COLUMN notify_new_post INTEGER NOT NULL DEFAULT 1;

-- 4. Extend notifications.type CHECK constraint to include 'new_post'
--    Preserves filtered_reason (from 0069), all existing rows, and all existing indexes.
DROP TABLE IF EXISTS notifications_new;

CREATE TABLE notifications_new (
  id TEXT PRIMARY KEY,
  recipient_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('comment', 'like', 'follow', 'follow_request', 'mention', 'repost', 'quote', 'new_post')),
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
