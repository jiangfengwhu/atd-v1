-- Incremental migration for User Accessibility Preferences:
-- Add require_alt_text flag to users (default 0 = optional alt text before posting)

ALTER TABLE users ADD COLUMN require_alt_text INTEGER NOT NULL DEFAULT 0;
