-- Composite index for grouped notifications queries and group-level mark-as-read updates
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_type_post_created
  ON notifications (recipient_id, type, post_id, created_at DESC);
