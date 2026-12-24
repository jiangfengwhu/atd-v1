-- Incremental idempotent schema for user CSV batch import audit logs and rate limiting

CREATE TABLE IF NOT EXISTS user_import_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN (
      'follows',
      'blocks',
      'mutes',
      'muted_words',
      'lists'
    )
  ),
  mode TEXT NOT NULL CHECK (mode IN ('merge', 'overwrite')),
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'failed')),
  total_rows INTEGER NOT NULL DEFAULT 0,
  imported_count INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  removed_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_import_logs_user_category_created
  ON user_import_logs (user_id, category, created_at DESC);
