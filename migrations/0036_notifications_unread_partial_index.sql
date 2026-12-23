-- Partial covering index for unread notification counts grouped by type
-- Eliminates full-history table scans over read notifications and temp B-tree sorts
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread_type_actor
  ON notifications (recipient_id, type, actor_id, post_id)
  WHERE is_read = 0;
