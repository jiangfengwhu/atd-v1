-- Independent scheduled posts queue table for deferred publishing
CREATE TABLE IF NOT EXISTS scheduled_posts (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  content TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '',
  images_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  content_warning TEXT NOT NULL DEFAULT '',
  is_sensitive INTEGER NOT NULL DEFAULT 0,
  quoted_post_id TEXT DEFAULT NULL,
  reply_policy TEXT NOT NULL DEFAULT 'everyone',
  visibility TEXT NOT NULL DEFAULT 'public',
  poll_json TEXT DEFAULT NULL,
  scheduled_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  published_post_id TEXT DEFAULT NULL,
  error_message TEXT NOT NULL DEFAULT '',
  retry_count INTEGER NOT NULL DEFAULT 0,
  publishing_started_at TEXT DEFAULT NULL,
  published_at TEXT DEFAULT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Composite index for 5-minute Cron due-post scanning and stuck-publishing recovery
CREATE INDEX IF NOT EXISTS idx_scheduled_posts_status_scheduled_at
  ON scheduled_posts (status, scheduled_at);

-- Composite index for per-user queue listing and pending quota checks
CREATE INDEX IF NOT EXISTS idx_scheduled_posts_author_status_scheduled_at
  ON scheduled_posts (author_id, status, scheduled_at);
