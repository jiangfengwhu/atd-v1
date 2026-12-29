-- Incremental migration for manual DM conversation unread markers:
-- Add nullable marked_unread_at timestamp on dm_conversation_states and composite index for unread aggregation/filtering.

ALTER TABLE dm_conversation_states
  ADD COLUMN marked_unread_at TEXT DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_dm_conversation_states_user_marked_unread
  ON dm_conversation_states (user_id, marked_unread_at);
