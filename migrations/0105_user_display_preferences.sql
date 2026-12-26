-- Incremental migration for User Display Preferences:
-- Persist account-level content warning auto-expand and media display strategy on users

ALTER TABLE users ADD COLUMN always_expand_cw INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN media_display_mode TEXT NOT NULL DEFAULT 'hide_sensitive';
