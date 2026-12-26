-- Incremental migration for Post Poll Hide Totals:
-- Add hide_totals flag on post_polls so authors can hide option vote counts until poll expiration.

ALTER TABLE post_polls
  ADD COLUMN hide_totals INTEGER NOT NULL DEFAULT 0;
