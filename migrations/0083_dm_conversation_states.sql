-- Incremental idempotent schema for per-conversation DM request status and muting

CREATE TABLE IF NOT EXISTS dm_conversation_states (
  user_id TEXT NOT NULL,
  peer_id TEXT NOT NULL,
  request_status TEXT NOT NULL DEFAULT 'accepted'
    CHECK (request_status IN ('accepted', 'request', 'declined')),
  muted_at TEXT DEFAULT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, peer_id)
);

CREATE INDEX IF NOT EXISTS idx_dm_conversation_states_user_status_updated
  ON dm_conversation_states (user_id, request_status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_dm_conversation_states_user_muted
  ON dm_conversation_states (user_id, muted_at);
