-- Incremental migration for User Reading Accessibility Preferences:
-- Add font_scale (default 'md'), font_family (default 'default'), and contrast_mode (default 'system') to users

ALTER TABLE users ADD COLUMN font_scale TEXT NOT NULL DEFAULT 'md';
ALTER TABLE users ADD COLUMN font_family TEXT NOT NULL DEFAULT 'default';
ALTER TABLE users ADD COLUMN contrast_mode TEXT NOT NULL DEFAULT 'system';
