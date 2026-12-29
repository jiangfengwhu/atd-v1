-- Add automated/bot account flag to users table.
ALTER TABLE users ADD COLUMN is_bot INTEGER NOT NULL DEFAULT 0;
