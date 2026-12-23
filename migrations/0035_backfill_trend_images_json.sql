-- Idempotent backfill of structured images_json for official_trends posts
-- that have a non-empty image_url but still have empty images_json ('[]').

UPDATE posts
SET images_json = json_array(
  json_object(
    'url',
    trim(image_url),
    'alt',
    CASE
      WHEN length(
        trim(
          CASE
            WHEN instr(trim(content, char(10) || char(13) || ' '), char(10)) > 0
              THEN substr(
                trim(content, char(10) || char(13) || ' '),
                1,
                instr(trim(content, char(10) || char(13) || ' '), char(10)) - 1
              )
            ELSE trim(content, char(10) || char(13) || ' ')
          END,
          char(10) || char(13) || ' '
        )
      ) > 0
        THEN substr(
          trim(
            CASE
              WHEN instr(trim(content, char(10) || char(13) || ' '), char(10)) > 0
                THEN substr(
                  trim(content, char(10) || char(13) || ' '),
                  1,
                  instr(trim(content, char(10) || char(13) || ' '), char(10)) - 1
                )
              ELSE trim(content, char(10) || char(13) || ' ')
            END,
            char(10) || char(13) || ' '
          ),
          1,
          120
        ) || '相关配图'
      ELSE '热点观察相关新闻配图'
    END
  )
)
WHERE author_id = 'official_trends'
  AND trim(COALESCE(image_url, '')) != ''
  AND (
    images_json IS NULL
    OR trim(images_json) = ''
    OR trim(images_json) = '[]'
  );
