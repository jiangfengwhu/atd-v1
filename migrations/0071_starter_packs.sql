-- Incremental idempotent schema for public shareable user starter packs and memberships
-- Completely isolated from private user_lists / user_list_members.

CREATE TABLE IF NOT EXISTS starter_packs (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_starter_packs_owner_updated
  ON starter_packs (owner_id, updated_at DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS starter_pack_members (
  pack_id TEXT NOT NULL,
  member_user_id TEXT NOT NULL,
  added_at TEXT NOT NULL,
  PRIMARY KEY (pack_id, member_user_id)
);

CREATE INDEX IF NOT EXISTS idx_starter_pack_members_pack_added
  ON starter_pack_members (pack_id, added_at ASC);

CREATE INDEX IF NOT EXISTS idx_starter_pack_members_member
  ON starter_pack_members (member_user_id, pack_id);
