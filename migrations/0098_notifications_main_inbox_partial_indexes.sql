-- Main-inbox partial indexes for default grouped and ungrouped notification queries.
-- Covers n.recipient_id = ? AND n.filtered_reason IS NULL (type=all) and
-- n.recipient_id = ? AND n.type = ? AND n.filtered_reason IS NULL (single type),
-- ordered by (created_at DESC, id DESC) to enable sort-free bounded keyset window scans
-- without falling back to idx_notifications_recipient_unread or temp B-trees.

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_main_created_id
  ON notifications (recipient_id, created_at DESC, id DESC)
  WHERE filtered_reason IS NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_type_main_created_id
  ON notifications (recipient_id, type, created_at DESC, id DESC)
  WHERE filtered_reason IS NULL;
