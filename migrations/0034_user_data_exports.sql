CREATE TABLE IF NOT EXISTS user_export_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  export_type TEXT NOT NULL CHECK (
    export_type IN (
      'full_json',
      'csv_follows',
      'csv_blocks',
      'csv_mutes',
      'csv_muted_words',
      'csv_lists'
    )
  ),
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'failed')),
  record_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_export_logs_user_type_created
  ON user_export_logs(user_id, export_type, created_at DESC);
