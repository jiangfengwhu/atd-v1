-- Incremental migration to add profile banner image URL and structured external links JSON
-- Existing user_profiles rows default to '' and '[]' for zero-cost backward compatibility.

ALTER TABLE user_profiles
  ADD COLUMN banner_url TEXT NOT NULL DEFAULT '';

ALTER TABLE user_profiles
  ADD COLUMN links_json TEXT NOT NULL DEFAULT '[]';
