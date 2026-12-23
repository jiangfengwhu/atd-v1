-- Incremental idempotent schema for private personal bookmark collections and post-collection memberships

CREATE TABLE IF NOT EXISTS bookmark_collections (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bookmark_collections_owner_updated
  ON bookmark_collections (owner_id, updated_at DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS bookmark_collection_items (
  collection_id TEXT NOT NULL,
  post_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  added_at TEXT NOT NULL,
  PRIMARY KEY (collection_id, post_id)
);

CREATE INDEX IF NOT EXISTS idx_bookmark_collection_items_collection_added
  ON bookmark_collection_items (collection_id, added_at DESC);

CREATE INDEX IF NOT EXISTS idx_bookmark_collection_items_user_post
  ON bookmark_collection_items (user_id, post_id, collection_id);

CREATE INDEX IF NOT EXISTS idx_bookmark_collection_items_post
  ON bookmark_collection_items (post_id);
