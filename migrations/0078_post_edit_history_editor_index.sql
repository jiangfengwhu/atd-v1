-- Add composite index on post_edit_history(editor_id, edited_at DESC, id DESC)
-- to optimize personal data archive keyset pagination without full table scan or TEMP B-TREE.

CREATE INDEX IF NOT EXISTS idx_post_edit_history_editor_edited_id
  ON post_edit_history (editor_id, edited_at DESC, id DESC);
