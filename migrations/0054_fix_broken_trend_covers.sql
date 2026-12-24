-- Idempotent migration to clear 5 hard-broken trend post cover images
-- identified by the full cover image audit (403/404/non-image MIME even without Referer).
-- Clearing both image_url and images_json triggers clean coverless card fallback
-- while preserving any manually curated cover images if already replaced.

-- 1. trend_20261222_2300_zcash_jumps_22pct_anthropic_privacy_catalyst (newsbit.nl 403)
UPDATE posts
SET
  image_url = '',
  images_json = '[]',
  updated_at = '2026-12-24T12:00:00.000Z'
WHERE id = 'trend_20261222_2300_zcash_jumps_22pct_anthropic_privacy_catalyst'
  AND (
    image_url = 'https://newsbit.nl/app/uploads/2025/05/AdobeStock_1055254738-scaled-1200x675.jpeg'
    OR instr(COALESCE(images_json, ''), 'https://newsbit.nl/app/uploads/2025/05/AdobeStock_1055254738-scaled-1200x675.jpeg') > 0
  );

-- 2. trend_20261223_0100_keisei_oshiage_line_train_derailment_halt (imgu.web.nhk 404)
UPDATE posts
SET
  image_url = '',
  images_json = '[]',
  updated_at = '2026-12-24T12:00:00.000Z'
WHERE id = 'trend_20261223_0100_keisei_oshiage_line_train_derailment_halt'
  AND (
    image_url = 'https://imgu.web.nhk/news/u/news/nd/kiji/20261223de96046/20261223de96046_E0000303869_1_l.jpg'
    OR instr(COALESCE(images_json, ''), 'https://imgu.web.nhk/news/u/news/nd/kiji/20261223de96046/20261223de96046_E0000303869_1_l.jpg') > 0
  );

-- 3. trend_20261223_0800_nexus_mods_warns_unofficial_gta6_pc_malware (cdn.gamemeca.com non-image MIME)
UPDATE posts
SET
  image_url = '',
  images_json = '[]',
  updated_at = '2026-12-24T12:00:00.000Z'
WHERE id = 'trend_20261223_0800_nexus_mods_warns_unofficial_gta6_pc_malware'
  AND (
    image_url = 'https://cdn.gamemeca.com/gmdata/0001/786/008/gm417782_thumb___GTA6__.webp'
    OR instr(COALESCE(images_json, ''), 'https://cdn.gamemeca.com/gmdata/0001/786/008/gm417782_thumb___GTA6__.webp') > 0
  );

-- 4. trend_20261223_1600_mainly_miles_singapore_airlines_lounge_eligibility_finder (mainlymiles.com 403)
UPDATE posts
SET
  image_url = '',
  images_json = '[]',
  updated_at = '2026-12-24T12:00:00.000Z'
WHERE id = 'trend_20261223_1600_mainly_miles_singapore_airlines_lounge_eligibility_finder'
  AND (
    image_url = 'https://mainlymiles.com/wp-content/uploads/2026/12/Entrance-Sign-4.jpg'
    OR instr(COALESCE(images_json, ''), 'https://mainlymiles.com/wp-content/uploads/2026/12/Entrance-Sign-4.jpg') > 0
  );

-- 5. trend_20261224_0000_samsung_display_ces_2027_5200_nit_qd_oled (www.engadget.com 403)
UPDATE posts
SET
  image_url = '',
  images_json = '[]',
  updated_at = '2026-12-24T12:00:00.000Z'
WHERE id = 'trend_20261224_0000_samsung_display_ces_2027_5200_nit_qd_oled'
  AND (
    image_url = 'https://www.engadget.com/img/gallery/samsung-display-teases-bigger-and-brighter-qd-oled-ces-2027/l-intro-1798026288.jpg'
    OR instr(COALESCE(images_json, ''), 'https://www.engadget.com/img/gallery/samsung-display-teases-bigger-and-brighter-qd-oled-ces-2027/l-intro-1798026288.jpg') > 0
  );
