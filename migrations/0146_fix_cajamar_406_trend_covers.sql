-- Idempotent migration to fix the HTTP 406 broken cover image on historical trend post
-- trend_20261222_2000_cajamar_bank_security_incident (origin: 0019_seed_trends_20261222_2000.sql).
-- Replacement URL is a live-verified official Grupo Cooperativo Cajamar (bcc.es) HTTPS JPEG cover
-- (1200x627, HTTP 200, image/jpeg, no hotlink block).
-- Preserves original Chinese alt text and includes an exact original image_url guard so manual edits are never overwritten.

UPDATE posts
SET
  image_url = 'https://www.bcc.es/frontend/img/inicial/facebook/dispositivos-nueva-web.jpg',
  images_json = '[{"url":"https://www.bcc.es/frontend/img/inicial/facebook/dispositivos-nueva-web.jpg","alt":"西班牙 Cajamar 银行集团确认遭遇网络安全事件：紧急启动隔离协议并上报监管，核心账户未受波及相关配图"}]',
  updated_at = '2026-12-29T18:00:00.000Z'
WHERE id = 'trend_20261222_2000_cajamar_bank_security_incident'
  AND image_url = 'https://s3.ppllstatics.com/ideal/www/multimedia/local/2026/12/22/1521850818.jpg';
