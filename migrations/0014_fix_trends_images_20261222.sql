-- Idempotent migration to upgrade the 5 seeded 2026-12-22 trend posts
-- from low-resolution Google Trends encrypted-tbn thumbnails to verified HD og:image covers.
-- Only updates rows whose image_url is NULL, empty, or contains 'encrypted-tbn',
-- preserving any manually curated cover images.

-- 1. trend_20261222_chatgpt_indie_dev (Tom's Hardware og:image)
UPDATE posts
SET
  image_url = 'https://cdn.mos.cms.futurecdn.net/4he2kBJWB8G4nS2s7bg8Db-1920-80.jpg',
  updated_at = '2026-12-22T13:00:00.000Z'
WHERE id = 'trend_20261222_chatgpt_indie_dev'
  AND (
    image_url IS NULL
    OR trim(image_url) = ''
    OR lower(image_url) LIKE '%encrypted-tbn%'
  );

-- 2. trend_20261222_nvidia_jensen_letter (CNBC og:image)
UPDATE posts
SET
  image_url = 'https://image.cnbcfm.com/api/v1/image/108569131-1796998073680-gettyimages-2308658002-NVIDIA_CONGRESS.jpeg?v=1796998094&w=1920&h=1080',
  updated_at = '2026-12-22T13:00:00.000Z'
WHERE id = 'trend_20261222_nvidia_jensen_letter'
  AND (
    image_url IS NULL
    OR trim(image_url) = ''
    OR lower(image_url) LIKE '%encrypted-tbn%'
  );

-- 3. trend_20261222_samsung_exynos_2700 (GSMArena og:image)
UPDATE posts
SET
  image_url = 'https://fdn.gsmarena.com/imgroot/news/26/12/samsung-exynos-2700-official/-952x498w6/gsmarena_001.jpg',
  updated_at = '2026-12-22T13:00:00.000Z'
WHERE id = 'trend_20261222_samsung_exynos_2700'
  AND (
    image_url IS NULL
    OR trim(image_url) = ''
    OR lower(image_url) LIKE '%encrypted-tbn%'
  );

-- 4. trend_20261222_redmi_note18_promax (手机新浪网 og:image)
UPDATE posts
SET
  image_url = 'https://k.sinaimg.cn/n/sinakd/sni/664/w1440h824/20261222/7d2b-73df4275a842eba5fd4b72dd1b367987.jpg/w700d1q75cms.jpg',
  updated_at = '2026-12-22T13:00:00.000Z'
WHERE id = 'trend_20261222_redmi_note18_promax'
  AND (
    image_url IS NULL
    OR trim(image_url) = ''
    OR lower(image_url) LIKE '%encrypted-tbn%'
  );

-- 5. trend_20261222_ps_physical_games (Tom's Hardware og:image)
UPDATE posts
SET
  image_url = 'https://cdn.mos.cms.futurecdn.net/QJ7BGnw9aPPtrYmWgRFpK7-1999-80.jpg',
  updated_at = '2026-12-22T13:00:00.000Z'
WHERE id = 'trend_20261222_ps_physical_games'
  AND (
    image_url IS NULL
    OR trim(image_url) = ''
    OR lower(image_url) LIKE '%encrypted-tbn%'
  );
