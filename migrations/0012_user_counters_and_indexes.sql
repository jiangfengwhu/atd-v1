-- Incremental migration to materialize user followers_count, posts_count, and nickname_lower
-- with composite indexes for GET /api/discover/recommended-users and GET /api/users/mention-candidates.

ALTER TABLE users ADD COLUMN followers_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN posts_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN nickname_lower TEXT NOT NULL DEFAULT '';

-- Idempotent backfill of normalized lowercase nickname for existing users
UPDATE users
SET nickname_lower = LOWER(nickname)
WHERE nickname_lower = '' OR nickname_lower != LOWER(nickname);

-- Idempotent backfill of materialized followers_count and posts_count for existing users
UPDATE users
SET
  followers_count = COALESCE((
    SELECT COUNT(*)
    FROM user_follows uf
    WHERE uf.following_id = users.id
  ), 0),
  posts_count = COALESCE((
    SELECT COUNT(*)
    FROM posts p
    WHERE p.author_id = users.id
  ), 0);

-- Composite index for GET /api/discover/recommended-users ordered scan with early-stop LIMIT
CREATE INDEX IF NOT EXISTS idx_users_discover_rank
  ON users (followers_count DESC, posts_count DESC, created_at DESC, id);

-- Composite index for GET /api/users/mention-candidates empty query and bounded infix fallback
CREATE INDEX IF NOT EXISTS idx_users_followers_created
  ON users (followers_count DESC, created_at DESC, id);

-- Composite index for GET /api/users/mention-candidates prefix range SEARCH on nickname_lower
CREATE INDEX IF NOT EXISTS idx_users_nickname_lower_rank
  ON users (nickname_lower, followers_count DESC, created_at DESC, id);
