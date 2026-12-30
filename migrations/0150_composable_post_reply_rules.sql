-- Incremental non-destructive migration to support composable post reply rules
-- (followers, following, mentioned, and up to 5 author-owned user lists).
-- Preserves posts.reply_policy and its CHECK constraint for full backward compatibility.
-- NULL reply_rules_json falls back to the legacy reply_policy column; '[]' means comments closed.

ALTER TABLE posts ADD COLUMN reply_rules_json TEXT DEFAULT NULL;

ALTER TABLE users ADD COLUMN default_reply_rules_json TEXT DEFAULT NULL;

ALTER TABLE scheduled_posts ADD COLUMN reply_rules_json TEXT DEFAULT NULL;
