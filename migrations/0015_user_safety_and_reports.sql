-- Incremental idempotent schema for user blocks, mutes, and content moderation reports

CREATE TABLE IF NOT EXISTS user_blocks (
  blocker_id TEXT NOT NULL,
  blocked_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (blocker_id, blocked_id)
);

CREATE INDEX IF NOT EXISTS idx_user_blocks_blocker_created
  ON user_blocks (blocker_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_blocks_blocked
  ON user_blocks (blocked_id, blocker_id);

CREATE TABLE IF NOT EXISTS user_mutes (
  muter_id TEXT NOT NULL,
  muted_id TEXT NOT NULL,
  mute_notifications INTEGER NOT NULL DEFAULT 1,
  expires_at TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (muter_id, muted_id)
);

CREATE INDEX IF NOT EXISTS idx_user_mutes_muter_created
  ON user_mutes (muter_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_mutes_muter_expires
  ON user_mutes (muter_id, muted_id, expires_at);

CREATE INDEX IF NOT EXISTS idx_user_mutes_muted_notif
  ON user_mutes (muted_id, muter_id, mute_notifications, expires_at);

CREATE TABLE IF NOT EXISTS content_reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  target_author_id TEXT NOT NULL,
  reason_category TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  content_snapshot TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  resolution_note TEXT NOT NULL DEFAULT '',
  handled_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_content_reports_status_created
  ON content_reports (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_content_reports_target_type_status
  ON content_reports (target_type, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_content_reports_reporter_target
  ON content_reports (reporter_id, target_type, target_id, status);

CREATE INDEX IF NOT EXISTS idx_content_reports_reporter_created
  ON content_reports (reporter_id, created_at DESC);
