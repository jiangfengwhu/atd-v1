-- Incremental migration to add server-persisted pinned list state and custom pin order
-- Existing user_lists rows default to is_pinned = 0 and pin_order = 0 for zero-cost backward compatibility.

ALTER TABLE user_lists
  ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0;

ALTER TABLE user_lists
  ADD COLUMN pin_order INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_user_lists_owner_pinned
  ON user_lists (owner_id, is_pinned DESC, pin_order ASC, updated_at DESC);
