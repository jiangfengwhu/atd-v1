-- Add six missing secondary and expression indexes across five core tables
-- to eliminate full table scans during moderation comment deletion, account
-- deletion cleanup, email change uniqueness checks, and OTP cleanup.

-- 1. Moderation comment deletion: DELETE FROM notifications WHERE comment_id = ?
--    Plain (non-partial) index ensures parameterized equality lookups hit the index.
CREATE INDEX IF NOT EXISTS idx_notifications_comment_id
  ON notifications (comment_id);

-- 2. Account deletion cleanup: DELETE FROM notifications WHERE recipient_id = ? OR actor_id = ?
--    Pairs with idx_notifications_recipient_created for MULTI-INDEX OR.
CREATE INDEX IF NOT EXISTS idx_notifications_actor_id
  ON notifications (actor_id);

-- 3. Account deletion cleanup: DELETE FROM content_reports WHERE reporter_id = ? OR target_author_id = ?
--    Pairs with idx_content_reports_reporter_created for MULTI-INDEX OR.
CREATE INDEX IF NOT EXISTS idx_content_reports_target_author_id
  ON content_reports (target_author_id);

-- 4. Account deletion cleanup: DELETE FROM direct_message_reactions WHERE user_id = ? OR message_id IN (...)
--    Pairs with primary key / message_id index for MULTI-INDEX OR.
CREATE INDEX IF NOT EXISTS idx_dm_reactions_user_id
  ON direct_message_reactions (user_id);

-- 5. Email change uniqueness check: SELECT id FROM users WHERE LOWER(email) = ? AND id != ? LIMIT 1
--    Non-unique expression index avoids failing if historical mixed-case duplicates exist.
CREATE INDEX IF NOT EXISTS idx_users_email_lower
  ON users (LOWER(email));

-- 6. OTP cleanup:
--    - DELETE FROM email_otps WHERE (user_id = ? OR LOWER(email) = ?) AND consumed = 0
--    - DELETE FROM email_otps WHERE user_id = ? OR LOWER(email) = ?
--    Pairs with idx_email_otps_user_purpose for MULTI-INDEX OR.
CREATE INDEX IF NOT EXISTS idx_email_otps_email_lower
  ON email_otps (LOWER(email));
