-- Incremental migration for Post Hide Link Preview:
-- Add hide_link_preview flag on posts so authors can disable automatic link preview cards while keeping URLs in content.

ALTER TABLE posts
  ADD COLUMN hide_link_preview INTEGER NOT NULL DEFAULT 0;
