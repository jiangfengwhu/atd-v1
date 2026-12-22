-- Covering indexes for SQL-level direct message conversation aggregation

CREATE INDEX IF NOT EXISTS idx_dm_sender_conv_created
  ON direct_messages (sender_id, conversation_key, created_at DESC, id);

CREATE INDEX IF NOT EXISTS idx_dm_receiver_conv_created
  ON direct_messages (receiver_id, conversation_key, created_at DESC, is_read, id);
