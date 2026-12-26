-- Incremental migration for User Accessibility Preferences:
-- Add autoplay_gifs (default 1 = autoplay enabled) and reduce_motion (default 'system') to users

ALTER TABLE users ADD COLUMN autoplay_gifs INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN reduce_motion TEXT NOT NULL DEFAULT 'system';
