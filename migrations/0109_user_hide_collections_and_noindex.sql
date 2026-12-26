-- Incremental migration for independent social graph hiding and search engine opt-out:
-- Add hide_collections (default 0 = visible) and noindex (default 0 = indexable) to users

ALTER TABLE users ADD COLUMN hide_collections INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN noindex INTEGER NOT NULL DEFAULT 0;
