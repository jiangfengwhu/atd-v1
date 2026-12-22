-- Incremental idempotent schema for Google Trends RSS auto-collection and official trends account

CREATE TABLE IF NOT EXISTS trend_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled INTEGER NOT NULL DEFAULT 1,
  geo TEXT NOT NULL DEFAULT 'US',
  max_posts_per_run INTEGER NOT NULL DEFAULT 3,
  filter_mode TEXT NOT NULL DEFAULT 'tech_only',
  dedup_window_hours INTEGER NOT NULL DEFAULT 72,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trend_runs (
  id TEXT PRIMARY KEY,
  trigger_source TEXT NOT NULL,
  geo TEXT NOT NULL,
  status TEXT NOT NULL,
  fetched_count INTEGER NOT NULL DEFAULT 0,
  matched_count INTEGER NOT NULL DEFAULT 0,
  published_count INTEGER NOT NULL DEFAULT 0,
  updated_count INTEGER NOT NULL DEFAULT 0,
  error_message TEXT NOT NULL DEFAULT '',
  started_at TEXT NOT NULL,
  finished_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_trend_runs_started_at
  ON trend_runs (started_at DESC);

CREATE TABLE IF NOT EXISTS trend_topics (
  id TEXT PRIMARY KEY,
  trend_key TEXT NOT NULL UNIQUE,
  geo TEXT NOT NULL,
  normalized_slug TEXT NOT NULL,
  raw_title TEXT NOT NULL,
  normalized_tag TEXT NOT NULL DEFAULT '',
  approx_traffic TEXT NOT NULL DEFAULT '',
  approx_traffic_num INTEGER NOT NULL DEFAULT 0,
  relevance_score INTEGER NOT NULL DEFAULT 0,
  news_items_json TEXT NOT NULL DEFAULT '[]',
  source_attribution TEXT NOT NULL DEFAULT 'Google Trends RSS',
  status TEXT NOT NULL DEFAULT 'published',
  post_id TEXT,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_trend_topics_geo_slug_seen
  ON trend_topics (geo, normalized_slug, last_seen_at DESC);

CREATE INDEX IF NOT EXISTS idx_trend_topics_status_seen
  ON trend_topics (status, last_seen_at DESC, approx_traffic_num DESC);

CREATE INDEX IF NOT EXISTS idx_trend_topics_post_id
  ON trend_topics (post_id);

-- Idempotent seed for dedicated official trends account (is_feedback_account = 0)
INSERT OR IGNORE INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
VALUES (
  'official_trends',
  'official_trends@system.local',
  '热点观察',
  'official_trends',
  '2025-01-02T00:00:00.000Z',
  '2025-01-02T00:00:00.000Z'
);

INSERT OR IGNORE INTO user_profiles (user_id, avatar_url, bio, updated_at)
VALUES (
  'official_trends',
  '',
  'dev社区官方热点趋势观察账号，定期同步全球开发者与科技热点讨论。',
  '2025-01-02T00:00:00.000Z'
);

INSERT OR IGNORE INTO official_accounts (user_id, handle, badge_label, description, is_feedback_account, created_at)
VALUES (
  'official_trends',
  'official_trends',
  '官方',
  'dev社区官方热点观察账号',
  0,
  '2025-01-02T00:00:00.000Z'
);

-- Idempotent seed for trend_config singleton
INSERT OR IGNORE INTO trend_config (id, enabled, geo, max_posts_per_run, filter_mode, dedup_window_hours, updated_at)
VALUES (
  1,
  1,
  'US',
  3,
  'tech_only',
  72,
  '2025-01-02T00:00:00.000Z'
);
