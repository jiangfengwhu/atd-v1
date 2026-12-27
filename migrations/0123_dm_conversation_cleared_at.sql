-- Incremental migration for DM conversation leave/clear watermark:
-- Add nullable cleared_at timestamp on dm_conversation_states to record when a user last cleared/left a conversation.

ALTER TABLE dm_conversation_states
  ADD COLUMN cleared_at TEXT DEFAULT NULL;
