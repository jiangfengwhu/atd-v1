-- Add user_post_cleanup_policies table for Mastodon-parity scheduled post auto-cleanup
-- Supports 8 standard retention tiers (1 week to 2 years) and multi-dimensional keep exceptions.

CREATE TABLE IF NOT EXISTS user_post_cleanup_policies (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  min_post_age_seconds INTEGER NOT NULL DEFAULT 1209600 CHECK (
    min_post_age_seconds IN (
      604800,
      1209600,
      2592000,
      5184000,
      7776000,
      15552000,
      31536000,
      63072000
    )
  ),
  keep_pinned INTEGER NOT NULL DEFAULT 1 CHECK (keep_pinned IN (0, 1)),
  keep_polls INTEGER NOT NULL DEFAULT 0 CHECK (keep_polls IN (0, 1)),
  keep_media INTEGER NOT NULL DEFAULT 0 CHECK (keep_media IN (0, 1)),
  keep_self_liked INTEGER NOT NULL DEFAULT 0 CHECK (keep_self_liked IN (0, 1)),
  keep_self_bookmarked INTEGER NOT NULL DEFAULT 0 CHECK (keep_self_bookmarked IN (0, 1)),
  min_likes INTEGER DEFAULT NULL CHECK (min_likes IS NULL OR min_likes >= 0),
  min_reposts INTEGER DEFAULT NULL CHECK (min_reposts IS NULL OR min_reposts >= 0),
  last_run_at TEXT DEFAULT NULL,
  last_deleted_count INTEGER NOT NULL DEFAULT 0 CHECK (last_deleted_count >= 0),
  total_deleted_count INTEGER NOT NULL DEFAULT 0 CHECK (total_deleted_count >= 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_post_cleanup_policies_enabled_run
  ON user_post_cleanup_policies (enabled, last_run_at ASC, user_id ASC)
  WHERE enabled = 1;
