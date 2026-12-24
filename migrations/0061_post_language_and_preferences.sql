-- Incremental migration for post language tagging, preferred reading languages, and default post language

ALTER TABLE posts ADD COLUMN language TEXT DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_posts_language_created_at
  ON posts (language, created_at DESC);

ALTER TABLE scheduled_posts ADD COLUMN language TEXT DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_scheduled_posts_language_created_at
  ON scheduled_posts (language, created_at DESC);

ALTER TABLE users ADD COLUMN preferred_languages_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE users ADD COLUMN default_post_language TEXT DEFAULT NULL;
