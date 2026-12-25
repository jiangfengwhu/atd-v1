-- Incremental migration for tiered notification anti-harassment policies
-- and auditable "filtered notifications" quarantine box.
-- Note: 0068 is reserved for a parallel task.

ALTER TABLE user_notification_preferences
  ADD COLUMN for_not_following TEXT NOT NULL DEFAULT 'accept'
  CHECK (for_not_following IN ('accept', 'filter', 'drop'));

ALTER TABLE user_notification_preferences
  ADD COLUMN for_not_followers TEXT NOT NULL DEFAULT 'accept'
  CHECK (for_not_followers IN ('accept', 'filter', 'drop'));

ALTER TABLE user_notification_preferences
  ADD COLUMN for_new_accounts TEXT NOT NULL DEFAULT 'accept'
  CHECK (for_new_accounts IN ('accept', 'filter', 'drop'));

ALTER TABLE user_notification_preferences
  ADD COLUMN for_no_avatar TEXT NOT NULL DEFAULT 'accept'
  CHECK (for_no_avatar IN ('accept', 'filter', 'drop'));

-- Smoothly migrate legacy only_from_following = 1 users to for_not_following = 'drop'
UPDATE user_notification_preferences
SET for_not_following = 'drop'
WHERE only_from_following = 1 AND for_not_following = 'accept';

-- Add filtered_reason column to notifications (NULL = normal main notification)
ALTER TABLE notifications
  ADD COLUMN filtered_reason TEXT DEFAULT NULL;

-- Partial index for fast filtered-box queries and filteredCount aggregation
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_filtered_created
  ON notifications (recipient_id, created_at DESC)
  WHERE filtered_reason IS NOT NULL;

-- Preserve pure covering-index performance for unread counts excluding filtered notifications
DROP INDEX IF EXISTS idx_notifications_recipient_unread_type_actor;
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread_type_actor
  ON notifications (recipient_id, filtered_reason, type, actor_id, post_id)
  WHERE is_read = 0;
