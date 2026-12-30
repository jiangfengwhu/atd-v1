-- Incremental migration for confirmation dialog preferences:
-- Persist optional confirmation prompts before unfollowing an account or reposting a post on users.

ALTER TABLE users ADD COLUMN confirm_before_unfollow INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN confirm_before_repost INTEGER NOT NULL DEFAULT 0;
