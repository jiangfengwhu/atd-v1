-- Incremental idempotent migration for structured post links, media search index,
-- and extended cloud-saved search filter columns.

CREATE TABLE IF NOT EXISTS post_links (
  post_id TEXT NOT NULL,
  domain_lower TEXT NOT NULL,
  url TEXT NOT NULL,
  PRIMARY KEY (post_id, url)
);

CREATE INDEX IF NOT EXISTS idx_post_links_domain_post
  ON post_links (domain_lower, post_id);

CREATE INDEX IF NOT EXISTS idx_post_links_post
  ON post_links (post_id);

CREATE INDEX IF NOT EXISTS idx_posts_has_media_created
  ON posts (created_at DESC, id DESC)
  WHERE COALESCE(image_url, '') != ''
     OR (COALESCE(images_json, '') != '' AND images_json != '[]');

-- Idempotent backfill of existing post external links into post_links.
-- Normalizes whitespace/angle/quote delimiters to spaces first, then iteratively
-- extracts http:// and https:// tokens without nested recursive subqueries.
WITH RECURSIVE
  normalized_posts(post_id, norm) AS (
    SELECT
      id,
      replace(
        replace(
          replace(
            replace(
              replace(
                replace(
                  replace(
                    replace(content, char(10), ' '),
                    char(13), ' '
                  ),
                  char(9), ' '
                ),
                '<', ' '
              ),
              '>', ' '
            ),
            '"', ' '
          ),
          '''', ' '
        ),
        '`', ' '
      ) || ' '
    FROM posts
    WHERE lower(content) LIKE '%http://%'
       OR lower(content) LIKE '%https://%'
  ),
  extracted(post_id, raw_url, rest, depth) AS (
    SELECT
      post_id,
      '' AS raw_url,
      norm AS rest,
      0 AS depth
    FROM normalized_posts
    UNION ALL
    SELECT
      post_id,
      CASE
        WHEN instr(lower(rest), 'http://') > 0
          AND (instr(lower(rest), 'https://') = 0 OR instr(lower(rest), 'http://') < instr(lower(rest), 'https://'))
        THEN substr(
          substr(rest, instr(lower(rest), 'http://')),
          1,
          instr(substr(rest, instr(lower(rest), 'http://')), ' ') - 1
        )
        ELSE substr(
          substr(rest, instr(lower(rest), 'https://')),
          1,
          instr(substr(rest, instr(lower(rest), 'https://')), ' ') - 1
        )
      END AS raw_url,
      CASE
        WHEN instr(lower(rest), 'http://') > 0
          AND (instr(lower(rest), 'https://') = 0 OR instr(lower(rest), 'http://') < instr(lower(rest), 'https://'))
        THEN substr(
          substr(rest, instr(lower(rest), 'http://')),
          instr(substr(rest, instr(lower(rest), 'http://')), ' ')
        )
        ELSE substr(
          substr(rest, instr(lower(rest), 'https://')),
          instr(substr(rest, instr(lower(rest), 'https://')), ' ')
        )
      END AS rest,
      depth + 1
    FROM extracted
    WHERE depth < 12
      AND (instr(lower(rest), 'http://') > 0 OR instr(lower(rest), 'https://') > 0)
  ),
  cleaned AS (
    SELECT
      post_id,
      rtrim(raw_url, '.,;:!?''"`]}>)') AS url
    FROM extracted
    WHERE raw_url != ''
      AND length(raw_url) <= 1024
  ),
  parsed AS (
    SELECT
      post_id,
      url,
      CASE
        WHEN lower(url) LIKE 'https://%' THEN substr(url, 9)
        WHEN lower(url) LIKE 'http://%' THEN substr(url, 8)
        ELSE ''
      END AS after_scheme
    FROM cleaned
    WHERE url != ''
  ),
  hosts AS (
    SELECT
      post_id,
      url,
      lower(
        CASE
          WHEN instr(replace(replace(after_scheme, '?', '/'), '#', '/'), '/') > 0
          THEN substr(after_scheme, 1, instr(replace(replace(after_scheme, '?', '/'), '#', '/'), '/') - 1)
          ELSE after_scheme
        END
      ) AS host_with_port
    FROM parsed
    WHERE after_scheme != ''
  ),
  domains AS (
    SELECT
      post_id,
      url,
      rtrim(
        CASE
          WHEN instr(host_with_port, '@') > 0 THEN substr(host_with_port, instr(host_with_port, '@') + 1)
          ELSE host_with_port
        END,
        '.'
      ) AS host_clean
    FROM hosts
    WHERE host_with_port != ''
  ),
  final_domains AS (
    SELECT
      post_id,
      url,
      CASE
        WHEN instr(host_clean, ':') > 0 THEN substr(host_clean, 1, instr(host_clean, ':') - 1)
        ELSE host_clean
      END AS domain_lower
    FROM domains
  )
INSERT OR IGNORE INTO post_links (post_id, domain_lower, url)
SELECT post_id, domain_lower, url
FROM final_domains
WHERE domain_lower != ''
  AND (instr(domain_lower, '.') > 0 OR domain_lower = 'localhost');

-- Extend user_saved_searches with new structured filter columns
ALTER TABLE user_saved_searches ADD COLUMN has_filter TEXT NOT NULL DEFAULT '';
ALTER TABLE user_saved_searches ADD COLUMN exclude_filter TEXT NOT NULL DEFAULT '';
ALTER TABLE user_saved_searches ADD COLUMN mentions_filter TEXT NOT NULL DEFAULT '';
ALTER TABLE user_saved_searches ADD COLUMN domain_filter TEXT NOT NULL DEFAULT '';
