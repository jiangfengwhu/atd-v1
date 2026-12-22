-- Covering indexes for GET /api/messages/share-recipients peer pre-aggregation and newest-user slice

CREATE INDEX IF NOT EXISTS idx_dm_sender_receiver_created
  ON direct_messages (sender_id, receiver_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_dm_receiver_sender_created
  ON direct_messages (receiver_id, sender_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_users_created_at
  ON users (created_at DESC, id);
