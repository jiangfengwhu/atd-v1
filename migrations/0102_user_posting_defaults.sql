-- Persist account-level default posting policies on users for cross-device sync
ALTER TABLE users ADD COLUMN default_post_visibility TEXT NOT NULL DEFAULT 'public';
ALTER TABLE users ADD COLUMN default_reply_policy TEXT NOT NULL DEFAULT 'everyone';
ALTER TABLE users ADD COLUMN default_quote_policy TEXT NOT NULL DEFAULT 'everyone';
ALTER TABLE users ADD COLUMN default_sensitive_media INTEGER NOT NULL DEFAULT 0;
