-- Unread main-inbox partial indexes for grouped and ungrouped unreadOnly notification queries.
-- Covers n.recipient_id = ? AND n.filtered_reason IS NULL AND n.is_read = 0 (type=all) and
-- n.recipient_id = ? AND n.type = ? AND n.filtered_reason IS NULL AND n.is_read = 0 (single type),
-- ordered by (created_at DESC, id DESC) to enable sort-free bounded keyset window scans
-- without scanning historical read notifications or falling back to temp B-trees.

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread_main_created_id
  ON notifications (recipient_id, created_at DESC, id DESC)
  WHERE filtered_reason IS NULL AND is_read = 0;

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_type_unread_main_created_id
  ON notifications (recipient_id, type, created_at DESC, id DESC)
  WHERE filtered_reason IS NULL AND is_read = 0;
