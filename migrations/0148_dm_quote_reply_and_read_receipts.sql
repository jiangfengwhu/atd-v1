-- Incremental migration for DM single-message quote replies and global reciprocal read receipts:
-- 1. Add nullable reply_to_message_id on direct_messages with a partial index for reply lookups.
-- 2. Add dm_read_receipts on user_profiles (default 1 = enabled for backward compatibility).

ALTER TABLE direct_messages
  ADD COLUMN reply_to_message_id TEXT DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_dm_reply_to_message_id
  ON direct_messages (reply_to_message_id)
  WHERE reply_to_message_id IS NOT NULL;

ALTER TABLE user_profiles
  ADD COLUMN dm_read_receipts INTEGER NOT NULL DEFAULT 1;
