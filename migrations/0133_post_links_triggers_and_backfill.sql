-- Incremental idempotent triggers and backfill for post_links.
-- Keeps post_links (including domain_lower and domain_reversed) synchronized
-- automatically across runtime writes and offline trend seed migrations
-- (both local node:sqlite and Cloudflare D1).

CREATE TRIGGER IF NOT EXISTS trg_post_links_ai
AFTER INSERT ON posts
WHEN lower(NEW.content) LIKE '%http://%'
  OR lower(NEW.content) LIKE '%https://%'
BEGIN
  INSERT OR IGNORE INTO post_links (post_id, domain_lower, domain_reversed, url)
  SELECT post_id, domain_lower, domain_reversed, url
  FROM (
    WITH RECURSIVE
      normalized_post(post_id, norm) AS (
        SELECT
          NEW.id,
          replace(
            replace(
              replace(
                replace(
                  replace(
                    replace(
                      replace(
                        replace(
                          replace(
                            replace(
                              replace(
                                replace(
                                  replace(
                                    replace(
                                      replace(
                                        replace(
                                          replace(
                                            replace(
                                              replace(
                                                replace(
                                                  replace(
                                                    replace(
                                                      replace(
                                                        replace(
                                                          replace(
                                                            replace(
                                                              replace(
                                                                replace(
                                                                  replace(
                                                                    replace(NEW.content, char(10), ' '),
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
                                                      ),
                                                      '　', ' '
                                                    ),
                                                    '，', ' '
                                                  ),
                                                  '。', ' '
                                                ),
                                                '、', ' '
                                              ),
                                              '；', ' '
                                            ),
                                            '：', ' '
                                          ),
                                          '！', ' '
                                        ),
                                        '？', ' '
                                      ),
                                      '（', ' '
                                    ),
                                    '）', ' '
                                  ),
                                  '【', ' '
                                ),
                                '】', ' '
                              ),
                              '《', ' '
                            ),
                            '》', ' '
                          ),
                          '「', ' '
                        ),
                        '」', ' '
                      ),
                      '『', ' '
                    ),
                    '』', ' '
                  ),
                  '“', ' '
                ),
                '”', ' '
              ),
              '‘', ' '
            ),
            '’', ' '
          ) || ' '
      ),
      extracted(post_id, raw_url, rest, depth) AS (
        SELECT
          post_id,
          '' AS raw_url,
          norm AS rest,
          0 AS depth
        FROM normalized_post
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
        WHERE depth < 16
          AND (instr(lower(rest), 'http://') > 0 OR instr(lower(rest), 'https://') > 0)
      ),
      cleaned AS (
        SELECT
          post_id,
          rtrim(raw_url, '.,;:!?''"`]}>)') AS url,
          depth
        FROM extracted
        WHERE raw_url != ''
          AND length(raw_url) <= 1024
      ),
      parsed AS (
        SELECT
          post_id,
          url,
          depth,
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
          depth,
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
          depth,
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
          END AS domain_lower,
          MIN(depth) AS first_depth
        FROM domains
        GROUP BY post_id, url
      ),
      valid_domains AS (
        SELECT
          post_id,
          domain_lower,
          url,
          first_depth
        FROM final_domains
        WHERE domain_lower != ''
          AND instr(domain_lower, '..') = 0
          AND substr(domain_lower, 1, 1) != '.'
          AND (instr(domain_lower, '.') > 0 OR domain_lower = 'localhost')
        ORDER BY first_depth ASC, url ASC
        LIMIT 8
      ),
      reversed(post_id, domain_lower, url, rest, rev) AS (
        SELECT
          post_id,
          domain_lower,
          url,
          domain_lower || '.',
          ''
        FROM valid_domains
        UNION ALL
        SELECT
          post_id,
          domain_lower,
          url,
          substr(rest, instr(rest, '.') + 1),
          CASE
            WHEN rev = '' THEN substr(rest, 1, instr(rest, '.') - 1)
            ELSE substr(rest, 1, instr(rest, '.') - 1) || '.' || rev
          END
        FROM reversed
        WHERE instr(rest, '.') > 0
      )
    SELECT
      post_id,
      domain_lower,
      rev AS domain_reversed,
      url
    FROM reversed
    WHERE rest = ''
      AND rev != ''
  );
END;

CREATE TRIGGER IF NOT EXISTS trg_post_links_au
AFTER UPDATE OF content ON posts
WHEN OLD.content IS NOT NEW.content
  AND (
    lower(OLD.content) LIKE '%http://%'
    OR lower(OLD.content) LIKE '%https://%'
    OR lower(NEW.content) LIKE '%http://%'
    OR lower(NEW.content) LIKE '%https://%'
  )
BEGIN
  DELETE FROM post_links WHERE post_id = NEW.id;

  INSERT OR IGNORE INTO post_links (post_id, domain_lower, domain_reversed, url)
  SELECT post_id, domain_lower, domain_reversed, url
  FROM (
    WITH RECURSIVE
      normalized_post(post_id, norm) AS (
        SELECT
          NEW.id,
          replace(
            replace(
              replace(
                replace(
                  replace(
                    replace(
                      replace(
                        replace(
                          replace(
                            replace(
                              replace(
                                replace(
                                  replace(
                                    replace(
                                      replace(
                                        replace(
                                          replace(
                                            replace(
                                              replace(
                                                replace(
                                                  replace(
                                                    replace(
                                                      replace(
                                                        replace(
                                                          replace(
                                                            replace(
                                                              replace(
                                                                replace(
                                                                  replace(
                                                                    replace(NEW.content, char(10), ' '),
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
                                                      ),
                                                      '　', ' '
                                                    ),
                                                    '，', ' '
                                                  ),
                                                  '。', ' '
                                                ),
                                                '、', ' '
                                              ),
                                              '；', ' '
                                            ),
                                            '：', ' '
                                          ),
                                          '！', ' '
                                        ),
                                        '？', ' '
                                      ),
                                      '（', ' '
                                    ),
                                    '）', ' '
                                  ),
                                  '【', ' '
                                ),
                                '】', ' '
                              ),
                              '《', ' '
                            ),
                            '》', ' '
                          ),
                          '「', ' '
                        ),
                        '」', ' '
                      ),
                      '『', ' '
                    ),
                    '』', ' '
                  ),
                  '“', ' '
                ),
                '”', ' '
              ),
              '‘', ' '
            ),
            '’', ' '
          ) || ' '
        WHERE lower(NEW.content) LIKE '%http://%'
           OR lower(NEW.content) LIKE '%https://%'
      ),
      extracted(post_id, raw_url, rest, depth) AS (
        SELECT
          post_id,
          '' AS raw_url,
          norm AS rest,
          0 AS depth
        FROM normalized_post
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
        WHERE depth < 16
          AND (instr(lower(rest), 'http://') > 0 OR instr(lower(rest), 'https://') > 0)
      ),
      cleaned AS (
        SELECT
          post_id,
          rtrim(raw_url, '.,;:!?''"`]}>)') AS url,
          depth
        FROM extracted
        WHERE raw_url != ''
          AND length(raw_url) <= 1024
      ),
      parsed AS (
        SELECT
          post_id,
          url,
          depth,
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
          depth,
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
          depth,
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
          END AS domain_lower,
          MIN(depth) AS first_depth
        FROM domains
        GROUP BY post_id, url
      ),
      valid_domains AS (
        SELECT
          post_id,
          domain_lower,
          url,
          first_depth
        FROM final_domains
        WHERE domain_lower != ''
          AND instr(domain_lower, '..') = 0
          AND substr(domain_lower, 1, 1) != '.'
          AND (instr(domain_lower, '.') > 0 OR domain_lower = 'localhost')
        ORDER BY first_depth ASC, url ASC
        LIMIT 8
      ),
      reversed(post_id, domain_lower, url, rest, rev) AS (
        SELECT
          post_id,
          domain_lower,
          url,
          domain_lower || '.',
          ''
        FROM valid_domains
        UNION ALL
        SELECT
          post_id,
          domain_lower,
          url,
          substr(rest, instr(rest, '.') + 1),
          CASE
            WHEN rev = '' THEN substr(rest, 1, instr(rest, '.') - 1)
            ELSE substr(rest, 1, instr(rest, '.') - 1) || '.' || rev
          END
        FROM reversed
        WHERE instr(rest, '.') > 0
      )
    SELECT
      post_id,
      domain_lower,
      rev AS domain_reversed,
      url
    FROM reversed
    WHERE rest = ''
      AND rev != ''
  );
END;

CREATE TRIGGER IF NOT EXISTS trg_post_links_ad
AFTER DELETE ON posts
BEGIN
  DELETE FROM post_links WHERE post_id = OLD.id;
END;

-- Idempotent backfill of missing post_links rows for existing posts containing http(s):// URLs
INSERT OR IGNORE INTO post_links (post_id, domain_lower, domain_reversed, url)
SELECT post_id, domain_lower, domain_reversed, url
FROM (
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
                      replace(
                        replace(
                          replace(
                            replace(
                              replace(
                                replace(
                                  replace(
                                    replace(
                                      replace(
                                        replace(
                                          replace(
                                            replace(
                                              replace(
                                                replace(
                                                  replace(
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
                                                    ),
                                                    '　', ' '
                                                  ),
                                                  '，', ' '
                                                ),
                                                '。', ' '
                                              ),
                                              '、', ' '
                                            ),
                                            '；', ' '
                                          ),
                                          '：', ' '
                                        ),
                                        '！', ' '
                                      ),
                                      '？', ' '
                                    ),
                                    '（', ' '
                                  ),
                                  '）', ' '
                                ),
                                '【', ' '
                              ),
                              '】', ' '
                            ),
                            '《', ' '
                          ),
                          '》', ' '
                        ),
                        '「', ' '
                      ),
                      '」', ' '
                    ),
                    '『', ' '
                  ),
                  '』', ' '
                ),
                '“', ' '
              ),
              '”', ' '
            ),
            '‘', ' '
          ),
          '’', ' '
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
      WHERE depth < 16
        AND (instr(lower(rest), 'http://') > 0 OR instr(lower(rest), 'https://') > 0)
    ),
    cleaned AS (
      SELECT
        post_id,
        rtrim(raw_url, '.,;:!?''"`]}>)') AS url,
        depth
      FROM extracted
      WHERE raw_url != ''
        AND length(raw_url) <= 1024
    ),
    parsed AS (
      SELECT
        post_id,
        url,
        depth,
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
        depth,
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
        depth,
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
        END AS domain_lower,
        MIN(depth) AS first_depth
      FROM domains
      GROUP BY post_id, url
    ),
    ranked_domains AS (
      SELECT
        post_id,
        domain_lower,
        url,
        ROW_NUMBER() OVER (PARTITION BY post_id ORDER BY first_depth ASC, url ASC) AS rn
      FROM final_domains
      WHERE domain_lower != ''
        AND instr(domain_lower, '..') = 0
        AND substr(domain_lower, 1, 1) != '.'
        AND (instr(domain_lower, '.') > 0 OR domain_lower = 'localhost')
    ),
    reversed(post_id, domain_lower, url, rest, rev) AS (
      SELECT
        post_id,
        domain_lower,
        url,
        domain_lower || '.',
        ''
      FROM ranked_domains
      WHERE rn <= 8
      UNION ALL
      SELECT
        post_id,
        domain_lower,
        url,
        substr(rest, instr(rest, '.') + 1),
        CASE
          WHEN rev = '' THEN substr(rest, 1, instr(rest, '.') - 1)
          ELSE substr(rest, 1, instr(rest, '.') - 1) || '.' || rev
        END
      FROM reversed
      WHERE instr(rest, '.') > 0
    )
  SELECT
    post_id,
    domain_lower,
    rev AS domain_reversed,
    url
  FROM reversed
  WHERE rest = ''
    AND rev != ''
);

-- Idempotent repair for any existing post_links rows with empty domain_reversed
WITH RECURSIVE split(post_id, url, rest, rev) AS (
  SELECT
    post_id,
    url,
    lower(rtrim(trim(domain_lower), '.')) || '.',
    ''
  FROM post_links
  WHERE domain_reversed = ''
    AND trim(domain_lower) != ''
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

-- Prune any orphan post_links rows pointing to deleted posts
DELETE FROM post_links
WHERE NOT EXISTS (
  SELECT 1
  FROM posts p
  WHERE p.id = post_links.post_id
);
