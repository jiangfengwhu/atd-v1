-- Covering partial index for filtered-box notification counts and queries.
-- Covers recipient_id, filtered_reason, actor_id, post_id, and created_at DESC
-- so filteredCount queries in GET /api/notifications and
-- GET /api/notifications/unread-count hit this sparse partial index instead of
-- falling back to idx_notifications_recipient_unread.
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_filtered_covering
  ON notifications (recipient_id, filtered_reason, actor_id, post_id, created_at DESC)
  WHERE filtered_reason IS NOT NULL;
