-- Incremental migration adding reversed-domain indexing to post_links
-- so exact and subdomain searches (e.g. domain:example.com -> com.example / com.example.*)
-- can drive queries via covering B-Tree equality + prefix range scans without leading wildcards.

ALTER TABLE post_links ADD COLUMN domain_reversed TEXT NOT NULL DEFAULT '';

-- Idempotent backfill of existing post_links rows (e.g. sub.example.com -> com.example.sub).
WITH RECURSIVE split(post_id, url, rest, rev) AS (
  SELECT
    post_id,
    url,
    domain_lower || '.',
    ''
  FROM post_links
  WHERE domain_reversed = ''
    AND domain_lower != ''
  UNION ALL
  SELECT
    post_id,
    url,
    substr(rest, instr(rest, '.') + 1),
    CASE
      WHEN rev = '' THEN substr(rest, 1, instr(rest, '.') - 1)
      ELSE substr(rest, 1, instr(rest, '.') - 1) || '.' || rev
    END
  FROM split
  WHERE instr(rest, '.') > 0
)
UPDATE post_links
SET domain_reversed = split.rev
FROM split
WHERE post_links.post_id = split.post_id
  AND post_links.url = split.url
  AND split.rest = ''
  AND post_links.domain_reversed = '';

CREATE INDEX IF NOT EXISTS idx_post_links_domain_rev_post
  ON post_links (domain_reversed, post_id);
