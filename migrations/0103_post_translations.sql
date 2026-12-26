-- Incremental migration for post translation cache and sliding-window rate limits

CREATE TABLE IF NOT EXISTS post_translations (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  source_lang TEXT DEFAULT NULL,
  target_lang TEXT NOT NULL,
  translated_content TEXT NOT NULL,
  provider TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(post_id, content_hash, target_lang)
);

CREATE INDEX IF NOT EXISTS idx_post_translations_post_id
  ON post_translations (post_id);

CREATE TABLE IF NOT EXISTS post_translation_rate_limits (
  id TEXT PRIMARY KEY,
  actor_key TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_post_translation_rate_limits_actor_created
  ON post_translation_rate_limits (actor_key, created_at ASC);
