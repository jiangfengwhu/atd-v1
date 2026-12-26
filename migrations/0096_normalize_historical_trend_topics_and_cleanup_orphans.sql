-- Idempotent migration to normalize historical trend topic synonyms and clean up
-- single-post orphan tags on official_trends posts:
-- 1. Merge all deprecated synonym aliases from shared/topic-taxonomy.json into
--    canonical pillar topics across post_tags, posts.tags_json (deduplicated &
--    order-preserving), and user_followed_tags.
-- 2. Rebuild topic_stats using the 0059/0066 public + active reconciliation formula
--    so post counts reflect merged aliases.
-- 3. Converge single-post orphan tags (posts_count < 2) on official_trends posts
--    without modifying posts.content:
--    - If any public official_trends post has zero indexable tags (posts_count >= 2),
--      backfill canonical pillar tag '行业观察' first.
--    - Remove posts_count < 2 orphan tags from official_trends post_tags when the
--      post has at least 1 indexable tag.
--    - Sync posts.tags_json for official_trends posts to match remaining post_tags
--      (deduplicated & order-preserving).
-- 4. Final idempotent rebuild of topic_stats.

-- 1a. Merge alias tags in post_tags -> canonical tag
WITH alias_map(alias_tag, canonical_tag) AS (
  VALUES
    ('AI智能体', 'AIAgent'),
    ('AgenticAI', 'AIAgent'),
    ('Agent架构', 'AIAgent'),
    ('多智能体', 'AIAgent'),
    ('多智能体协作', 'AIAgent'),
    ('NVIDIA', '英伟达'),
    ('Apple', '苹果'),
    ('苹果生态', '苹果'),
    ('谷歌', 'Google'),
    ('航天工程', '商业航天'),
    ('航天科技', '商业航天'),
    ('航空航天', '商业航天'),
    ('信息安全', '网络安全'),
    ('Intel', '英特尔'),
    ('后量子加密', '后量子密码'),
    ('人工智能安全', 'AI安全'),
    ('芯片出口管制', '芯片管制'),
    ('芯片供应链', '半导体供应链'),
    ('三星电子', '三星'),
    ('开源社区', '开源生态'),
    ('开源安全', '开源生态'),
    ('零信任安全', '零信任'),
    ('信息泄露', '数据泄露'),
    ('凭证泄露', '数据泄露'),
    ('隐私泄露', '数据泄露'),
    ('数据合规', '数据安全'),
    ('隐私合规', '隐私保护'),
    ('隐私安全', '隐私保护'),
    ('AI隐私', '隐私保护'),
    ('AI基础设施', '基础设施'),
    ('算力基础设施', '基础设施'),
    ('算力基建', '基础设施'),
    ('基础架构', '基础设施'),
    ('关键基础设施', '基础设施'),
    ('基础设施韧性', '基础设施'),
    ('AI攻防', 'AI安全'),
    ('大模型安全', 'AI安全'),
    ('企业防护', '网络安全'),
    ('企业安全', '网络安全'),
    ('生成式AI', '人工智能'),
    ('企业级AI', 'AI应用'),
    ('政务数字化', '数字政务'),
    ('汽车工业', '汽车产业'),
    ('游戏产业', '游戏开发'),
    ('游戏行业', '游戏开发'),
    ('云原生运维', '企业运维'),
    ('安全运维', '企业运维'),
    ('硬件芯片', '半导体'),
    ('供应链合规', '供应链安全'),
    ('科技股估值', '科技股')
)
INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
SELECT
  pt.post_id,
  am.canonical_tag,
  MIN(pt.post_created_at)
FROM post_tags pt
JOIN alias_map am ON LOWER(pt.tag) = LOWER(am.alias_tag)
GROUP BY pt.post_id, am.canonical_tag;

-- 1b. Remove deprecated alias rows from post_tags
WITH alias_map(alias_tag, canonical_tag) AS (
  VALUES
    ('AI智能体', 'AIAgent'),
    ('AgenticAI', 'AIAgent'),
    ('Agent架构', 'AIAgent'),
    ('多智能体', 'AIAgent'),
    ('多智能体协作', 'AIAgent'),
    ('NVIDIA', '英伟达'),
    ('Apple', '苹果'),
    ('苹果生态', '苹果'),
    ('谷歌', 'Google'),
    ('航天工程', '商业航天'),
    ('航天科技', '商业航天'),
    ('航空航天', '商业航天'),
    ('信息安全', '网络安全'),
    ('Intel', '英特尔'),
    ('后量子加密', '后量子密码'),
    ('人工智能安全', 'AI安全'),
    ('芯片出口管制', '芯片管制'),
    ('芯片供应链', '半导体供应链'),
    ('三星电子', '三星'),
    ('开源社区', '开源生态'),
    ('开源安全', '开源生态'),
    ('零信任安全', '零信任'),
    ('信息泄露', '数据泄露'),
    ('凭证泄露', '数据泄露'),
    ('隐私泄露', '数据泄露'),
    ('数据合规', '数据安全'),
    ('隐私合规', '隐私保护'),
    ('隐私安全', '隐私保护'),
    ('AI隐私', '隐私保护'),
    ('AI基础设施', '基础设施'),
    ('算力基础设施', '基础设施'),
    ('算力基建', '基础设施'),
    ('基础架构', '基础设施'),
    ('关键基础设施', '基础设施'),
    ('基础设施韧性', '基础设施'),
    ('AI攻防', 'AI安全'),
    ('大模型安全', 'AI安全'),
    ('企业防护', '网络安全'),
    ('企业安全', '网络安全'),
    ('生成式AI', '人工智能'),
    ('企业级AI', 'AI应用'),
    ('政务数字化', '数字政务'),
    ('汽车工业', '汽车产业'),
    ('游戏产业', '游戏开发'),
    ('游戏行业', '游戏开发'),
    ('云原生运维', '企业运维'),
    ('安全运维', '企业运维'),
    ('硬件芯片', '半导体'),
    ('供应链合规', '供应链安全'),
    ('科技股估值', '科技股')
)
DELETE FROM post_tags
WHERE EXISTS (
  SELECT 1
  FROM alias_map am
  WHERE LOWER(post_tags.tag) = LOWER(am.alias_tag)
);

-- 1c. Normalize and deduplicate posts.tags_json for posts referencing deprecated aliases
WITH alias_map(alias_tag, canonical_tag) AS (
  VALUES
    ('AI智能体', 'AIAgent'),
    ('AgenticAI', 'AIAgent'),
    ('Agent架构', 'AIAgent'),
    ('多智能体', 'AIAgent'),
    ('多智能体协作', 'AIAgent'),
    ('NVIDIA', '英伟达'),
    ('Apple', '苹果'),
    ('苹果生态', '苹果'),
    ('谷歌', 'Google'),
    ('航天工程', '商业航天'),
    ('航天科技', '商业航天'),
    ('航空航天', '商业航天'),
    ('信息安全', '网络安全'),
    ('Intel', '英特尔'),
    ('后量子加密', '后量子密码'),
    ('人工智能安全', 'AI安全'),
    ('芯片出口管制', '芯片管制'),
    ('芯片供应链', '半导体供应链'),
    ('三星电子', '三星'),
    ('开源社区', '开源生态'),
    ('开源安全', '开源生态'),
    ('零信任安全', '零信任'),
    ('信息泄露', '数据泄露'),
    ('凭证泄露', '数据泄露'),
    ('隐私泄露', '数据泄露'),
    ('数据合规', '数据安全'),
    ('隐私合规', '隐私保护'),
    ('隐私安全', '隐私保护'),
    ('AI隐私', '隐私保护'),
    ('AI基础设施', '基础设施'),
    ('算力基础设施', '基础设施'),
    ('算力基建', '基础设施'),
    ('基础架构', '基础设施'),
    ('关键基础设施', '基础设施'),
    ('基础设施韧性', '基础设施'),
    ('AI攻防', 'AI安全'),
    ('大模型安全', 'AI安全'),
    ('企业防护', '网络安全'),
    ('企业安全', '网络安全'),
    ('生成式AI', '人工智能'),
    ('企业级AI', 'AI应用'),
    ('政务数字化', '数字政务'),
    ('汽车工业', '汽车产业'),
    ('游戏产业', '游戏开发'),
    ('游戏行业', '游戏开发'),
    ('云原生运维', '企业运维'),
    ('安全运维', '企业运维'),
    ('硬件芯片', '半导体'),
    ('供应链合规', '供应链安全'),
    ('科技股估值', '科技股')
)
UPDATE posts
SET tags_json = (
  SELECT COALESCE(json_group_array(tag), '[]')
  FROM (
    SELECT mapped_tag AS tag
    FROM (
      SELECT
        je.key AS ord,
        COALESCE(
          (
            SELECT am.canonical_tag
            FROM alias_map am
            WHERE LOWER(am.alias_tag) = LOWER(TRIM(je.value))
            LIMIT 1
          ),
          TRIM(je.value)
        ) AS mapped_tag
      FROM json_each(
        CASE WHEN json_valid(posts.tags_json) THEN posts.tags_json ELSE '[]' END
      ) je
      WHERE je.type = 'text'
        AND TRIM(je.value) != ''
    )
    GROUP BY mapped_tag
    ORDER BY MIN(ord)
  )
)
WHERE EXISTS (
  SELECT 1
  FROM json_each(
    CASE WHEN json_valid(posts.tags_json) THEN posts.tags_json ELSE '[]' END
  ) je
  JOIN alias_map am ON LOWER(am.alias_tag) = LOWER(TRIM(je.value))
  WHERE je.type = 'text'
);

-- 1d. Merge deprecated alias subscriptions in user_followed_tags -> canonical tag
WITH alias_map(alias_tag, canonical_tag) AS (
  VALUES
    ('AI智能体', 'AIAgent'),
    ('AgenticAI', 'AIAgent'),
    ('Agent架构', 'AIAgent'),
    ('多智能体', 'AIAgent'),
    ('多智能体协作', 'AIAgent'),
    ('NVIDIA', '英伟达'),
    ('Apple', '苹果'),
    ('苹果生态', '苹果'),
    ('谷歌', 'Google'),
    ('航天工程', '商业航天'),
    ('航天科技', '商业航天'),
    ('航空航天', '商业航天'),
    ('信息安全', '网络安全'),
    ('Intel', '英特尔'),
    ('后量子加密', '后量子密码'),
    ('人工智能安全', 'AI安全'),
    ('芯片出口管制', '芯片管制'),
    ('芯片供应链', '半导体供应链'),
    ('三星电子', '三星'),
    ('开源社区', '开源生态'),
    ('开源安全', '开源生态'),
    ('零信任安全', '零信任'),
    ('信息泄露', '数据泄露'),
    ('凭证泄露', '数据泄露'),
    ('隐私泄露', '数据泄露'),
    ('数据合规', '数据安全'),
    ('隐私合规', '隐私保护'),
    ('隐私安全', '隐私保护'),
    ('AI隐私', '隐私保护'),
    ('AI基础设施', '基础设施'),
    ('算力基础设施', '基础设施'),
    ('算力基建', '基础设施'),
    ('基础架构', '基础设施'),
    ('关键基础设施', '基础设施'),
    ('基础设施韧性', '基础设施'),
    ('AI攻防', 'AI安全'),
    ('大模型安全', 'AI安全'),
    ('企业防护', '网络安全'),
    ('企业安全', '网络安全'),
    ('生成式AI', '人工智能'),
    ('企业级AI', 'AI应用'),
    ('政务数字化', '数字政务'),
    ('汽车工业', '汽车产业'),
    ('游戏产业', '游戏开发'),
    ('游戏行业', '游戏开发'),
    ('云原生运维', '企业运维'),
    ('安全运维', '企业运维'),
    ('硬件芯片', '半导体'),
    ('供应链合规', '供应链安全'),
    ('科技股估值', '科技股')
)
INSERT OR IGNORE INTO user_followed_tags (user_id, tag, created_at)
SELECT
  uft.user_id,
  am.canonical_tag,
  MIN(uft.created_at)
FROM user_followed_tags uft
JOIN alias_map am ON LOWER(uft.tag) = LOWER(am.alias_tag)
GROUP BY uft.user_id, am.canonical_tag;

WITH alias_map(alias_tag, canonical_tag) AS (
  VALUES
    ('AI智能体', 'AIAgent'),
    ('AgenticAI', 'AIAgent'),
    ('Agent架构', 'AIAgent'),
    ('多智能体', 'AIAgent'),
    ('多智能体协作', 'AIAgent'),
    ('NVIDIA', '英伟达'),
    ('Apple', '苹果'),
    ('苹果生态', '苹果'),
    ('谷歌', 'Google'),
    ('航天工程', '商业航天'),
    ('航天科技', '商业航天'),
    ('航空航天', '商业航天'),
    ('信息安全', '网络安全'),
    ('Intel', '英特尔'),
    ('后量子加密', '后量子密码'),
    ('人工智能安全', 'AI安全'),
    ('芯片出口管制', '芯片管制'),
    ('芯片供应链', '半导体供应链'),
    ('三星电子', '三星'),
    ('开源社区', '开源生态'),
    ('开源安全', '开源生态'),
    ('零信任安全', '零信任'),
    ('信息泄露', '数据泄露'),
    ('凭证泄露', '数据泄露'),
    ('隐私泄露', '数据泄露'),
    ('数据合规', '数据安全'),
    ('隐私合规', '隐私保护'),
    ('隐私安全', '隐私保护'),
    ('AI隐私', '隐私保护'),
    ('AI基础设施', '基础设施'),
    ('算力基础设施', '基础设施'),
    ('算力基建', '基础设施'),
    ('基础架构', '基础设施'),
    ('关键基础设施', '基础设施'),
    ('基础设施韧性', '基础设施'),
    ('AI攻防', 'AI安全'),
    ('大模型安全', 'AI安全'),
    ('企业防护', '网络安全'),
    ('企业安全', '网络安全'),
    ('生成式AI', '人工智能'),
    ('企业级AI', 'AI应用'),
    ('政务数字化', '数字政务'),
    ('汽车工业', '汽车产业'),
    ('游戏产业', '游戏开发'),
    ('游戏行业', '游戏开发'),
    ('云原生运维', '企业运维'),
    ('安全运维', '企业运维'),
    ('硬件芯片', '半导体'),
    ('供应链合规', '供应链安全'),
    ('科技股估值', '科技股')
)
DELETE FROM user_followed_tags
WHERE EXISTS (
  SELECT 1
  FROM alias_map am
  WHERE LOWER(user_followed_tags.tag) = LOWER(am.alias_tag)
);

-- 2. Intermediate rebuild of topic_stats so posts_count reflects merged aliases
DELETE FROM topic_stats;

INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
SELECT
  pt.tag,
  COUNT(DISTINCT pt.post_id) AS posts_count,
  SUM(
    10
    + COALESCE(p.likes_count, 0) * 3
    + COALESCE(p.comments_count, 0) * 4
    + COALESCE(pm.views_count, 0)
    + COALESCE(pm.bookmarks_count, 0) * 3
    + COALESCE(pm.shares_count, 0) * 3
    + COALESCE(pm.reposts_count, 0) * 4
    + COALESCE(pm.quotes_count, 0) * 5
  ) AS heat_score,
  MAX(COALESCE(pm.updated_at, p.updated_at, p.created_at)) AS updated_at
FROM post_tags pt
JOIN posts p ON p.id = pt.post_id
JOIN users u ON u.id = p.author_id
LEFT JOIN post_metrics pm ON pm.post_id = p.id
WHERE p.visibility = 'public'
  AND u.status = 'active'
  AND TRIM(pt.tag) != ''
GROUP BY pt.tag;

-- 3a. Safety backfill: ensure every public official_trends post has at least 1
--     indexable canonical pillar topic before removing single-post orphan tags
INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
SELECT
  p.id,
  '行业观察',
  p.created_at
FROM posts p
WHERE p.author_id = 'official_trends'
  AND p.visibility = 'public'
  AND NOT EXISTS (
    SELECT 1
    FROM post_tags pt
    JOIN topic_stats ts ON ts.tag = pt.tag
    WHERE pt.post_id = p.id
      AND ts.posts_count >= 2
  );

UPDATE posts
SET tags_json = json_insert(
  CASE WHEN json_valid(tags_json) THEN tags_json ELSE '[]' END,
  '$[#]',
  '行业观察'
)
WHERE author_id = 'official_trends'
  AND visibility = 'public'
  AND EXISTS (
    SELECT 1
    FROM post_tags pt
    WHERE pt.post_id = posts.id
      AND pt.tag = '行业观察'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM json_each(
      CASE WHEN json_valid(posts.tags_json) THEN posts.tags_json ELSE '[]' END
    ) je
    WHERE je.type = 'text'
      AND TRIM(je.value) = '行业观察'
  );

-- Refresh topic_stats in case 3a inserted fallback tags
DELETE FROM topic_stats;

INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
SELECT
  pt.tag,
  COUNT(DISTINCT pt.post_id) AS posts_count,
  SUM(
    10
    + COALESCE(p.likes_count, 0) * 3
    + COALESCE(p.comments_count, 0) * 4
    + COALESCE(pm.views_count, 0)
    + COALESCE(pm.bookmarks_count, 0) * 3
    + COALESCE(pm.shares_count, 0) * 3
    + COALESCE(pm.reposts_count, 0) * 4
    + COALESCE(pm.quotes_count, 0) * 5
  ) AS heat_score,
  MAX(COALESCE(pm.updated_at, p.updated_at, p.created_at)) AS updated_at
FROM post_tags pt
JOIN posts p ON p.id = pt.post_id
JOIN users u ON u.id = p.author_id
LEFT JOIN post_metrics pm ON pm.post_id = p.id
WHERE p.visibility = 'public'
  AND u.status = 'active'
  AND TRIM(pt.tag) != ''
GROUP BY pt.tag;

-- 3b. Remove single-post orphan tags (posts_count < 2) from official_trends posts
--     that already have at least 1 indexable topic (posts_count >= 2)
DELETE FROM post_tags
WHERE post_id IN (
  SELECT p.id
  FROM posts p
  WHERE p.author_id = 'official_trends'
    AND EXISTS (
      SELECT 1
      FROM post_tags pt2
      JOIN topic_stats ts2 ON ts2.tag = pt2.tag
      WHERE pt2.post_id = p.id
        AND ts2.posts_count >= 2
    )
)
AND COALESCE(
  (SELECT ts.posts_count FROM topic_stats ts WHERE ts.tag = post_tags.tag),
  0
) < 2;

-- 3c. Sync posts.tags_json for official_trends posts with remaining post_tags
--     (deduplicated & order-preserving; posts.content is untouched)
UPDATE posts
SET tags_json = (
  SELECT COALESCE(json_group_array(tag), '[]')
  FROM (
    SELECT trimmed_tag AS tag
    FROM (
      SELECT
        je.key AS ord,
        TRIM(je.value) AS trimmed_tag
      FROM json_each(
        CASE WHEN json_valid(posts.tags_json) THEN posts.tags_json ELSE '[]' END
      ) je
      WHERE je.type = 'text'
        AND TRIM(je.value) != ''
        AND EXISTS (
          SELECT 1
          FROM post_tags pt
          WHERE pt.post_id = posts.id
            AND pt.tag = TRIM(je.value)
        )
    )
    GROUP BY trimmed_tag
    ORDER BY MIN(ord)
  )
)
WHERE author_id = 'official_trends'
  AND EXISTS (
    SELECT 1
    FROM json_each(
      CASE WHEN json_valid(posts.tags_json) THEN posts.tags_json ELSE '[]' END
    ) je
    WHERE je.type = 'text'
      AND TRIM(je.value) != ''
      AND NOT EXISTS (
        SELECT 1
        FROM post_tags pt
        WHERE pt.post_id = posts.id
          AND pt.tag = TRIM(je.value)
      )
  );

-- 4. Final idempotent rebuild of topic_stats strictly following 0059_reconcile_public_topic_stats.sql
DELETE FROM topic_stats;

INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
SELECT
  pt.tag,
  COUNT(DISTINCT pt.post_id) AS posts_count,
  SUM(
    10
    + COALESCE(p.likes_count, 0) * 3
    + COALESCE(p.comments_count, 0) * 4
    + COALESCE(pm.views_count, 0)
    + COALESCE(pm.bookmarks_count, 0) * 3
    + COALESCE(pm.shares_count, 0) * 3
    + COALESCE(pm.reposts_count, 0) * 4
    + COALESCE(pm.quotes_count, 0) * 5
  ) AS heat_score,
  MAX(COALESCE(pm.updated_at, p.updated_at, p.created_at)) AS updated_at
FROM post_tags pt
JOIN posts p ON p.id = pt.post_id
JOIN users u ON u.id = p.author_id
LEFT JOIN post_metrics pm ON pm.post_id = p.id
WHERE p.visibility = 'public'
  AND u.status = 'active'
  AND TRIM(pt.tag) != ''
GROUP BY pt.tag;
