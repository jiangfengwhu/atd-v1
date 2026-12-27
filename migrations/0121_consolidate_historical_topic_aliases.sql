-- Idempotent migration to consolidate unambiguous historical topic synonym fragments
-- added to shared/topic-taxonomy.json aliasMap:
-- 1. Merge historical synonym aliases into canonical pillar topics across post_tags,
--    posts.tags_json (deduplicated & order-preserving; posts.content is untouched),
--    and user_followed_tags.
-- 2. Rebuild topic_stats using the 0059/0096 public + active reconciliation formula.
-- 3. Rebuild user_tag_stats using the 0117/0119 full reconciliation formula so
--    counts and last_used_at remain strictly consistent across triggers and reruns.

-- 1a. Merge alias tags in post_tags -> canonical pillar topic
WITH alias_map(alias_tag, canonical_tag) AS (
  VALUES
    ('硬件安全', '网络安全'),
    ('固件安全', '网络安全'),
    ('移动安全', '网络安全'),
    ('Web安全', '网络安全'),
    ('云安全', '网络安全'),
    ('前端安全', '网络安全'),
    ('零日漏洞', '网络安全'),
    ('勒索软件', '网络安全'),
    ('恶意软件', '网络安全'),
    ('反钓鱼', '网络安全'),
    ('DevSecOps', '网络安全'),
    ('苹果安全', '网络安全'),
    ('智能汽车', '新能源汽车'),
    ('汽车架构', '汽车产业'),
    ('出口管制', '芯片管制'),
    ('金融风控', '金融安全'),
    ('反欺诈', '金融安全'),
    ('系统宕机', '高可用架构'),
    ('系统架构', '高可用架构'),
    ('具身智能', '机器人'),
    ('黄仁勋', '英伟达'),
    ('SamAltman', 'OpenAI'),
    ('iPhone', '苹果'),
    ('iOS更新', '苹果'),
    ('macOS', '苹果'),
    ('AppleSilicon', '苹果'),
    ('SiriAI', '苹果'),
    ('PS5', 'PlayStation'),
    ('科技财经', '资本市场'),
    ('游戏生态', '游戏开发'),
    ('移动支付', '金融科技'),
    ('数字银行', '金融科技'),
    ('开源内核', '开源生态')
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
    ('硬件安全', '网络安全'),
    ('固件安全', '网络安全'),
    ('移动安全', '网络安全'),
    ('Web安全', '网络安全'),
    ('云安全', '网络安全'),
    ('前端安全', '网络安全'),
    ('零日漏洞', '网络安全'),
    ('勒索软件', '网络安全'),
    ('恶意软件', '网络安全'),
    ('反钓鱼', '网络安全'),
    ('DevSecOps', '网络安全'),
    ('苹果安全', '网络安全'),
    ('智能汽车', '新能源汽车'),
    ('汽车架构', '汽车产业'),
    ('出口管制', '芯片管制'),
    ('金融风控', '金融安全'),
    ('反欺诈', '金融安全'),
    ('系统宕机', '高可用架构'),
    ('系统架构', '高可用架构'),
    ('具身智能', '机器人'),
    ('黄仁勋', '英伟达'),
    ('SamAltman', 'OpenAI'),
    ('iPhone', '苹果'),
    ('iOS更新', '苹果'),
    ('macOS', '苹果'),
    ('AppleSilicon', '苹果'),
    ('SiriAI', '苹果'),
    ('PS5', 'PlayStation'),
    ('科技财经', '资本市场'),
    ('游戏生态', '游戏开发'),
    ('移动支付', '金融科技'),
    ('数字银行', '金融科技'),
    ('开源内核', '开源生态')
)
DELETE FROM post_tags
WHERE EXISTS (
  SELECT 1
  FROM alias_map am
  WHERE LOWER(post_tags.tag) = LOWER(am.alias_tag)
);

-- 1c. Normalize and deduplicate posts.tags_json (order-preserving; posts.content is untouched)
WITH alias_map(alias_tag, canonical_tag) AS (
  VALUES
    ('硬件安全', '网络安全'),
    ('固件安全', '网络安全'),
    ('移动安全', '网络安全'),
    ('Web安全', '网络安全'),
    ('云安全', '网络安全'),
    ('前端安全', '网络安全'),
    ('零日漏洞', '网络安全'),
    ('勒索软件', '网络安全'),
    ('恶意软件', '网络安全'),
    ('反钓鱼', '网络安全'),
    ('DevSecOps', '网络安全'),
    ('苹果安全', '网络安全'),
    ('智能汽车', '新能源汽车'),
    ('汽车架构', '汽车产业'),
    ('出口管制', '芯片管制'),
    ('金融风控', '金融安全'),
    ('反欺诈', '金融安全'),
    ('系统宕机', '高可用架构'),
    ('系统架构', '高可用架构'),
    ('具身智能', '机器人'),
    ('黄仁勋', '英伟达'),
    ('SamAltman', 'OpenAI'),
    ('iPhone', '苹果'),
    ('iOS更新', '苹果'),
    ('macOS', '苹果'),
    ('AppleSilicon', '苹果'),
    ('SiriAI', '苹果'),
    ('PS5', 'PlayStation'),
    ('科技财经', '资本市场'),
    ('游戏生态', '游戏开发'),
    ('移动支付', '金融科技'),
    ('数字银行', '金融科技'),
    ('开源内核', '开源生态')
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

-- 1d. Merge deprecated alias subscriptions in user_followed_tags -> canonical pillar topic
WITH alias_map(alias_tag, canonical_tag) AS (
  VALUES
    ('硬件安全', '网络安全'),
    ('固件安全', '网络安全'),
    ('移动安全', '网络安全'),
    ('Web安全', '网络安全'),
    ('云安全', '网络安全'),
    ('前端安全', '网络安全'),
    ('零日漏洞', '网络安全'),
    ('勒索软件', '网络安全'),
    ('恶意软件', '网络安全'),
    ('反钓鱼', '网络安全'),
    ('DevSecOps', '网络安全'),
    ('苹果安全', '网络安全'),
    ('智能汽车', '新能源汽车'),
    ('汽车架构', '汽车产业'),
    ('出口管制', '芯片管制'),
    ('金融风控', '金融安全'),
    ('反欺诈', '金融安全'),
    ('系统宕机', '高可用架构'),
    ('系统架构', '高可用架构'),
    ('具身智能', '机器人'),
    ('黄仁勋', '英伟达'),
    ('SamAltman', 'OpenAI'),
    ('iPhone', '苹果'),
    ('iOS更新', '苹果'),
    ('macOS', '苹果'),
    ('AppleSilicon', '苹果'),
    ('SiriAI', '苹果'),
    ('PS5', 'PlayStation'),
    ('科技财经', '资本市场'),
    ('游戏生态', '游戏开发'),
    ('移动支付', '金融科技'),
    ('数字银行', '金融科技'),
    ('开源内核', '开源生态')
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
    ('硬件安全', '网络安全'),
    ('固件安全', '网络安全'),
    ('移动安全', '网络安全'),
    ('Web安全', '网络安全'),
    ('云安全', '网络安全'),
    ('前端安全', '网络安全'),
    ('零日漏洞', '网络安全'),
    ('勒索软件', '网络安全'),
    ('恶意软件', '网络安全'),
    ('反钓鱼', '网络安全'),
    ('DevSecOps', '网络安全'),
    ('苹果安全', '网络安全'),
    ('智能汽车', '新能源汽车'),
    ('汽车架构', '汽车产业'),
    ('出口管制', '芯片管制'),
    ('金融风控', '金融安全'),
    ('反欺诈', '金融安全'),
    ('系统宕机', '高可用架构'),
    ('系统架构', '高可用架构'),
    ('具身智能', '机器人'),
    ('黄仁勋', '英伟达'),
    ('SamAltman', 'OpenAI'),
    ('iPhone', '苹果'),
    ('iOS更新', '苹果'),
    ('macOS', '苹果'),
    ('AppleSilicon', '苹果'),
    ('SiriAI', '苹果'),
    ('PS5', 'PlayStation'),
    ('科技财经', '资本市场'),
    ('游戏生态', '游戏开发'),
    ('移动支付', '金融科技'),
    ('数字银行', '金融科技'),
    ('开源内核', '开源生态')
)
DELETE FROM user_followed_tags
WHERE EXISTS (
  SELECT 1
  FROM alias_map am
  WHERE LOWER(user_followed_tags.tag) = LOWER(am.alias_tag)
);

-- 2. Idempotent rebuild of topic_stats strictly following 0059/0096 reconciliation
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

-- 3. Idempotent rebuild of user_tag_stats strictly following 0117/0119 reconciliation
DELETE FROM user_tag_stats;

INSERT INTO user_tag_stats (
  author_id,
  tag,
  public_unlisted_posts_count,
  total_posts_count,
  last_used_at
)
SELECT
  p.author_id,
  pt.tag,
  SUM(CASE WHEN p.visibility IN ('public', 'unlisted') THEN 1 ELSE 0 END) AS public_unlisted_posts_count,
  COUNT(*) AS total_posts_count,
  MAX(pt.post_created_at) AS last_used_at
FROM post_tags pt
JOIN posts p ON p.id = pt.post_id
WHERE TRIM(pt.tag) != ''
GROUP BY p.author_id, pt.tag;
