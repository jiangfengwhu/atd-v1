-- Global sort index for public starter packs directory, Edge SEO directory,
-- and sitemap shard queries ordered by (updated_at DESC, created_at DESC, id DESC).
-- Paired with CROSS JOIN users u, this fixes starter_packs as the outer driving table
-- and eliminates full active-user scans (idx_users_status) and temp B-tree sorting.

CREATE INDEX IF NOT EXISTS idx_starter_packs_updated_created_id
  ON starter_packs (updated_at DESC, created_at DESC, id DESC);
