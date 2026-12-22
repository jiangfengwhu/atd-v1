-- Incremental idempotent schema for mention notifications and comment/reply mentions

DROP TABLE IF EXISTS notifications_new;

CREATE TABLE notifications_new (
  id TEXT PRIMARY KEY,
  recipient_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('comment', 'like', 'follow', 'mention')),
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

CREATE TABLE IF NOT EXISTS comment_mentions (
  target_type TEXT NOT NULL CHECK (target_type IN ('comment', 'reply')),
  target_id TEXT NOT NULL,
  post_id TEXT NOT NULL,
  mentioned_user_id TEXT NOT NULL,
  matched_text TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  PRIMARY KEY (target_type, target_id, mentioned_user_id)
);

CREATE INDEX IF NOT EXISTS idx_comment_mentions_post
  ON comment_mentions (post_id);

CREATE INDEX IF NOT EXISTS idx_comment_mentions_target
  ON comment_mentions (target_type, target_id);

CREATE INDEX IF NOT EXISTS idx_comment_mentions_user_created
  ON comment_mentions (mentioned_user_id, created_at DESC);
