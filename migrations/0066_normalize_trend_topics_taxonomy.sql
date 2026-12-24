-- Idempotent migration to normalize historical trend topic taxonomy:
-- 1. Merge deprecated bilingual/synonym topic aliases into canonical tags across
--    post_tags, posts.tags_json (deduplicated), and user_followed_tags.
-- 2. Backfill at least 1 indexable canonical pillar topic for historical official_trends
--    posts that previously had zero indexable topics (posts_count < 2).
-- 3. Rebuild topic_stats using the exact 0059 public + active reconciliation formula.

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
    ('零信任安全', '零信任')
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
    ('零信任安全', '零信任')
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
    ('零信任安全', '零信任')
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
    ('零信任安全', '零信任')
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
    ('零信任安全', '零信任')
)
DELETE FROM user_followed_tags
WHERE EXISTS (
  SELECT 1
  FROM alias_map am
  WHERE LOWER(user_followed_tags.tag) = LOWER(am.alias_tag)
);

-- 2a. Backfill indexable canonical pillar topics into post_tags for historical orphan-only official_trends posts
WITH orphan_pillar_backfill(post_id, pillar_tag) AS (
  VALUES
    ('trend_20261222_1700_tokenized_stocks_solana_rwa', '金融科技'),
    ('trend_20261222_1700_us_hospital_ai_nurse_backlash', 'AI应用'),
    ('trend_20261222_1800_eu_infringement_germany_heating_law', '绿色能源'),
    ('trend_20261222_1800_youtube_books_audiobooks_hub', '内容生态'),
    ('trend_20261222_1900_denmark_aula_school_platform_maintenance', '数字政务'),
    ('trend_20261222_1900_intel_china_ai_chip_crescent_island', 'AI芯片'),
    ('trend_20261222_2100_bbc_2026_scientific_breakthroughs_artemis', '硬科技'),
    ('trend_20261222_2200_korea_ftc_approves_daou_cj_joongang_acquisition', '内容生态'),
    ('trend_20261222_2200_mexico_approves_volaris_viva_aerobus_merger', '航空出行'),
    ('trend_20261223_0400_clint_eastwood_dies_96_hollywood_legacy', '影视工业'),
    ('trend_20261223_0400_hd_hyundai_aegis_destroyer_ai_usv_alpha', '人工智能'),
    ('trend_20261223_0600_apple_tv_foundation_asimov_scifi_streaming', '流媒体'),
    ('trend_20261223_0600_australia_2b_wind_battery_project_fast_approval', '绿色能源'),
    ('trend_20261223_0600_germany_agnes_grid_fees_industrial_battery_storage', '能源电网'),
    ('trend_20261223_0600_south_australia_preventive_power_shutoff_fire_risk', '电网韧性'),
    ('trend_20261223_0600_space_vacuum_temperature_thermal_engineering', '商业航天'),
    ('trend_20261223_0600_taiwan_central_bank_year_of_goat_coin_set', '高可用架构'),
    ('trend_20261223_0800_chiikawa_japan_anime_industry_record_4_45_trillion_yen', '内容生态'),
    ('trend_20261223_0800_ecommerce_oversized_parcels_bin_packing_tradeoffs', '数字化转型'),
    ('trend_20261223_0800_gold_silver_2027_price_outlook_macro_forces', '全球经济'),
    ('trend_20261223_0800_netherlands_150_households_unauthorized_energy_switch', '网络安全'),
    ('trend_20261223_0800_norad_santa_tracker_71st_anniversary_web_satellite', '高可用架构'),
    ('trend_20261223_0800_ocean_floor_strange_spheres_interstellar_strontium_chemistry', '硬科技'),
    ('trend_20261223_0800_ps5_slim_vs_original_ps5_hardware_comparison', '主机游戏'),
    ('trend_20261223_0800_sekiro_anime_movie_tv_edit_fromsoftware_apology', '游戏IP'),
    ('trend_20261223_0800_singapore_bank_shares_retreat_2027_10k_allocation', '新加坡'),
    ('trend_20261223_0800_us_new_car_monthly_payment_record_855_dollars', '汽车产业'),
    ('trend_20261223_0800_worlds_first_357k_ton_wind_methanol_ore_carrier', '绿色能源'),
    ('trend_20261223_1000_taiwan_abf_substrate_trio_pcb_morgan_stanley_warning', '半导体'),
    ('trend_20261223_1200_christmas_eve_239_year_closest_super_supermoon', '超级月亮'),
    ('trend_20261223_1200_nature_study_tropical_clouds_accelerating_global_warming', '气候科技'),
    ('trend_20261223_1200_shenzhou_23_hong_kong_astronaut_lai_ka_ying_briefing', '商业航天'),
    ('trend_20261223_1200_valencia_new_years_eve_250_drones_pyrotechnics_show', '无人机'),
    ('trend_20261223_1400_finland_air_force_intercepts_suspected_drone_airspace', '无人机'),
    ('trend_20261223_1600_liebherr_china_a320_comac_c909_heat_exchanger_mro', '航空出行'),
    ('trend_20261224_0000_samsung_display_ces_2027_5200_nit_qd_oled', '消费电子'),
    ('trend_20261224_0600_kddi_softbank_docomo_5g_sa_2_6ghz_spectrum_divide', '基础设施')
)
INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
SELECT
  p.id,
  b.pillar_tag,
  p.created_at
FROM orphan_pillar_backfill b
JOIN posts p ON p.id = b.post_id;

-- 2b. Sync backfilled pillar topics into posts.tags_json idempotently
WITH orphan_pillar_backfill(post_id, pillar_tag) AS (
  VALUES
    ('trend_20261222_1700_tokenized_stocks_solana_rwa', '金融科技'),
    ('trend_20261222_1700_us_hospital_ai_nurse_backlash', 'AI应用'),
    ('trend_20261222_1800_eu_infringement_germany_heating_law', '绿色能源'),
    ('trend_20261222_1800_youtube_books_audiobooks_hub', '内容生态'),
    ('trend_20261222_1900_denmark_aula_school_platform_maintenance', '数字政务'),
    ('trend_20261222_1900_intel_china_ai_chip_crescent_island', 'AI芯片'),
    ('trend_20261222_2100_bbc_2026_scientific_breakthroughs_artemis', '硬科技'),
    ('trend_20261222_2200_korea_ftc_approves_daou_cj_joongang_acquisition', '内容生态'),
    ('trend_20261222_2200_mexico_approves_volaris_viva_aerobus_merger', '航空出行'),
    ('trend_20261223_0400_clint_eastwood_dies_96_hollywood_legacy', '影视工业'),
    ('trend_20261223_0400_hd_hyundai_aegis_destroyer_ai_usv_alpha', '人工智能'),
    ('trend_20261223_0600_apple_tv_foundation_asimov_scifi_streaming', '流媒体'),
    ('trend_20261223_0600_australia_2b_wind_battery_project_fast_approval', '绿色能源'),
    ('trend_20261223_0600_germany_agnes_grid_fees_industrial_battery_storage', '能源电网'),
    ('trend_20261223_0600_south_australia_preventive_power_shutoff_fire_risk', '电网韧性'),
    ('trend_20261223_0600_space_vacuum_temperature_thermal_engineering', '商业航天'),
    ('trend_20261223_0600_taiwan_central_bank_year_of_goat_coin_set', '高可用架构'),
    ('trend_20261223_0800_chiikawa_japan_anime_industry_record_4_45_trillion_yen', '内容生态'),
    ('trend_20261223_0800_ecommerce_oversized_parcels_bin_packing_tradeoffs', '数字化转型'),
    ('trend_20261223_0800_gold_silver_2027_price_outlook_macro_forces', '全球经济'),
    ('trend_20261223_0800_netherlands_150_households_unauthorized_energy_switch', '网络安全'),
    ('trend_20261223_0800_norad_santa_tracker_71st_anniversary_web_satellite', '高可用架构'),
    ('trend_20261223_0800_ocean_floor_strange_spheres_interstellar_strontium_chemistry', '硬科技'),
    ('trend_20261223_0800_ps5_slim_vs_original_ps5_hardware_comparison', '主机游戏'),
    ('trend_20261223_0800_sekiro_anime_movie_tv_edit_fromsoftware_apology', '游戏IP'),
    ('trend_20261223_0800_singapore_bank_shares_retreat_2027_10k_allocation', '新加坡'),
    ('trend_20261223_0800_us_new_car_monthly_payment_record_855_dollars', '汽车产业'),
    ('trend_20261223_0800_worlds_first_357k_ton_wind_methanol_ore_carrier', '绿色能源'),
    ('trend_20261223_1000_taiwan_abf_substrate_trio_pcb_morgan_stanley_warning', '半导体'),
    ('trend_20261223_1200_christmas_eve_239_year_closest_super_supermoon', '超级月亮'),
    ('trend_20261223_1200_nature_study_tropical_clouds_accelerating_global_warming', '气候科技'),
    ('trend_20261223_1200_shenzhou_23_hong_kong_astronaut_lai_ka_ying_briefing', '商业航天'),
    ('trend_20261223_1200_valencia_new_years_eve_250_drones_pyrotechnics_show', '无人机'),
    ('trend_20261223_1400_finland_air_force_intercepts_suspected_drone_airspace', '无人机'),
    ('trend_20261223_1600_liebherr_china_a320_comac_c909_heat_exchanger_mro', '航空出行'),
    ('trend_20261224_0000_samsung_display_ces_2027_5200_nit_qd_oled', '消费电子'),
    ('trend_20261224_0600_kddi_softbank_docomo_5g_sa_2_6ghz_spectrum_divide', '基础设施')
)
UPDATE posts
SET tags_json = json_insert(
  CASE WHEN json_valid(tags_json) THEN tags_json ELSE '[]' END,
  '$[#]',
  (
    SELECT b.pillar_tag
    FROM orphan_pillar_backfill b
    WHERE b.post_id = posts.id
    LIMIT 1
  )
)
WHERE id IN (SELECT post_id FROM orphan_pillar_backfill)
  AND NOT EXISTS (
    SELECT 1
    FROM json_each(
      CASE WHEN json_valid(posts.tags_json) THEN posts.tags_json ELSE '[]' END
    ) je
    JOIN orphan_pillar_backfill b ON b.post_id = posts.id
    WHERE je.type = 'text'
      AND LOWER(TRIM(je.value)) = LOWER(b.pillar_tag)
  );

-- 3. Idempotent rebuild of topic_stats strictly following 0059_reconcile_public_topic_stats.sql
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
