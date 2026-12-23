-- Upgrade direct_messages for image attachments, recall, and per-user soft delete,
-- and add direct_message_reactions for per-message emoji reactions.

ALTER TABLE direct_messages ADD COLUMN images_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE direct_messages ADD COLUMN recalled_at TEXT;
ALTER TABLE direct_messages ADD COLUMN deleted_by_sender INTEGER NOT NULL DEFAULT 0;
ALTER TABLE direct_messages ADD COLUMN deleted_by_receiver INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS direct_message_reactions (
  message_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  emoji TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (message_id, user_id, emoji)
);

CREATE INDEX IF NOT EXISTS idx_dm_reactions_message
  ON direct_message_reactions (message_id, created_at ASC);
