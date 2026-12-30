-- Incremental idempotent migration for unified home pinned tabs
-- Supports curated lists (owned & subscribed), followed topics, and saved searches
-- with a single global pin_order sequence per user, and backfills existing pinned lists.

CREATE TABLE IF NOT EXISTS user_home_pinned_tabs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('list', 'topic', 'saved_search')),
  target_id TEXT NOT NULL,
  pin_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_home_pinned_tabs_user_target
  ON user_home_pinned_tabs (user_id, target_type, target_id);

CREATE INDEX IF NOT EXISTS idx_user_home_pinned_tabs_user_order
  ON user_home_pinned_tabs (user_id, pin_order ASC, created_at ASC, id ASC);

CREATE INDEX IF NOT EXISTS idx_user_home_pinned_tabs_target
  ON user_home_pinned_tabs (target_type, target_id);

-- Backfill existing pinned owned lists and accessible pinned subscribed lists idempotently
WITH legacy_pinned_lists AS (
  SELECT
    ul.owner_id AS user_id,
    ul.id AS target_id,
    ul.pin_order AS raw_order,
    ul.created_at AS created_at,
    ul.updated_at AS updated_at
  FROM user_lists ul
  WHERE ul.is_pinned = 1

  UNION ALL

  SELECT
    sub.subscriber_id AS user_id,
    sub.list_id AS target_id,
    sub.pinned_order AS raw_order,
    sub.created_at AS created_at,
    sub.updated_at AS updated_at
  FROM user_list_subscriptions sub
  JOIN user_lists ul ON ul.id = sub.list_id
  WHERE sub.is_pinned = 1
    AND ul.owner_id != sub.subscriber_id
    AND ul.visibility IN ('public', 'unlisted')
),
ordered_legacy AS (
  SELECT
    user_id,
    target_id,
    ROW_NUMBER() OVER (
      PARTITION BY user_id
      ORDER BY raw_order ASC, updated_at ASC, target_id ASC
    ) AS seq_order,
    created_at,
    updated_at
  FROM legacy_pinned_lists
)
INSERT OR IGNORE INTO user_home_pinned_tabs (
  id,
  user_id,
  target_type,
  target_id,
  pin_order,
  created_at,
  updated_at
)
SELECT
  'list:' || user_id || ':' || target_id,
  user_id,
  'list',
  target_id,
  seq_order,
  created_at,
  updated_at
FROM ordered_legacy;
