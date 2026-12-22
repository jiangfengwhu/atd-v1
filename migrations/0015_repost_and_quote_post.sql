-- Repost and Quote Post support: post_reposts table, posts.quoted_post_id, post_metrics repost/quote counts, and notification types

CREATE TABLE IF NOT EXISTS post_reposts (
  post_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (post_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_post_reposts_user_created
  ON post_reposts (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_post_reposts_post
  ON post_reposts (post_id);

ALTER TABLE posts ADD COLUMN quoted_post_id TEXT;

CREATE INDEX IF NOT EXISTS idx_posts_quoted_post_id
  ON posts (quoted_post_id);

ALTER TABLE post_metrics ADD COLUMN reposts_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE post_metrics ADD COLUMN quotes_count INTEGER NOT NULL DEFAULT 0;

-- Extend notifications.type CHECK constraint to include 'repost' and 'quote'
DROP TABLE IF EXISTS notifications_new;

CREATE TABLE notifications_new (
  id TEXT PRIMARY KEY,
  recipient_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('comment', 'like', 'follow', 'mention', 'repost', 'quote')),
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
