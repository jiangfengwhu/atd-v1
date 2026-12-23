-- Idempotent migration: update official_trends ("热点观察") avatar_url to new brand SVG asset

INSERT OR IGNORE INTO user_profiles (user_id, avatar_url, bio, updated_at)
VALUES (
  'official_trends',
  '/avatars/official-trends.svg',
  'dev社区官方热点趋势观察账号，定期同步全球开发者与科技热点讨论。',
  '2026-12-23T02:00:00.000Z'
);

UPDATE user_profiles
SET avatar_url = '/avatars/official-trends.svg',
    updated_at = '2026-12-23T02:00:00.000Z'
WHERE user_id = 'official_trends'
  AND avatar_url != '/avatars/official-trends.svg';
