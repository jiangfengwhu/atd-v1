-- Incremental idempotent schema for scheduled site-wide announcements and per-user dismissals

CREATE TABLE IF NOT EXISTS site_announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  tone TEXT NOT NULL DEFAULT 'info',
  starts_at TEXT,
  ends_at TEXT,
  is_published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_site_announcements_active_window
  ON site_announcements (is_published, starts_at, ends_at);

CREATE INDEX IF NOT EXISTS idx_site_announcements_created_at
  ON site_announcements (created_at DESC);

CREATE TABLE IF NOT EXISTS user_announcement_dismissals (
  user_id TEXT NOT NULL,
  announcement_id TEXT NOT NULL,
  dismissed_at TEXT NOT NULL,
  PRIMARY KEY (user_id, announcement_id)
);

CREATE INDEX IF NOT EXISTS idx_user_announcement_dismissals_user
  ON user_announcement_dismissals (user_id, dismissed_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_announcement_dismissals_announcement
  ON user_announcement_dismissals (announcement_id);
