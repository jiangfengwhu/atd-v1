import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_LIVE_COVER_ACCEPT,
  DEFAULT_LIVE_COVER_USER_AGENT,
  DEFAULT_PROD_REFERER,
  extractExplicitWidthParam,
  isLowQualityCoverUrl,
  MAX_TREND_HEADLINE_LENGTH,
  normalizeUrl,
  parseCliArgs,
  parseImageDimensions,
  probeLiveCoverUrl,
  validateLiveTrendCovers,
  validateTrendMigrations,
} from '../scripts/validate-trend-migrations.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_MIGRATIONS_DIR = path.resolve(__dirname, '..', 'migrations');

const BASE_SCHEMA_SQL = `
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  posts_count INTEGER NOT NULL DEFAULT 0
);
INSERT INTO users (id, posts_count) VALUES ('official_trends', 0);

CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  content TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '',
  images_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  likes_count INTEGER NOT NULL DEFAULT 0,
  comments_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE post_tags (
  post_id TEXT NOT NULL,
  tag TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (post_id, tag)
);

CREATE TABLE post_metrics (
  post_id TEXT PRIMARY KEY,
  views_count INTEGER NOT NULL DEFAULT 0,
  bookmarks_count INTEGER NOT NULL DEFAULT 0,
  shares_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
);

CREATE TABLE topic_stats (
  tag TEXT PRIMARY KEY,
  posts_count INTEGER NOT NULL DEFAULT 0,
  heat_score INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
);

CREATE TABLE trend_topics (
  id TEXT PRIMARY KEY,
  post_id TEXT,
  news_items_json TEXT NOT NULL DEFAULT '[]'
);
`;

function buildTrendSeedSql({
  postId,
  topicId,
  refUrl,
  newsItemUrl = refUrl,
  imageUrl,
  imagesJson = '[]',
  tag = 'AI安全',
  extraHeader = '',
  idempotentCounter = true,
}) {
  const escapedImagesJson = imagesJson.replace(/'/g, "''");
  const newsJson = JSON.stringify([
    { title: 'News title', url: newsItemUrl, source: 'Example' },
  ]).replace(/'/g, "''");
  const counterSql = idempotentCounter
    ? `UPDATE users SET posts_count = (SELECT COUNT(*) FROM posts WHERE author_id = users.id) WHERE id = 'official_trends';`
    : `UPDATE users SET posts_count = posts_count + 1 WHERE id = 'official_trends';`;

  return `${extraHeader}
INSERT OR IGNORE INTO posts (
  id, author_id, content, image_url, images_json, tags_json, likes_count, comments_count, created_at, updated_at
) VALUES (
  '${postId}',
  'official_trends',
  '测试热点标题' || char(10) || char(10) || '参考出处：' || char(10) || '- Example: ${refUrl}',
  '${imageUrl}',
  '${escapedImagesJson}',
  '["${tag}"]',
  0,
  0,
  '2026-12-24T00:00:00.000Z',
  '2026-12-24T00:00:00.000Z'
);

INSERT OR IGNORE INTO post_tags (post_id, tag, created_at)
VALUES ('${postId}', '${tag}', '2026-12-24T00:00:00.000Z');

INSERT OR IGNORE INTO trend_topics (id, post_id, news_items_json)
VALUES ('${topicId}', '${postId}', '${newsJson}');

DELETE FROM topic_stats;
INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
SELECT pt.tag, COUNT(DISTINCT pt.post_id), COUNT(DISTINCT pt.post_id) * 10, MAX(p.updated_at)
FROM post_tags pt
JOIN posts p ON p.id = pt.post_id
GROUP BY pt.tag;

${counterSql}
`;
}

const tempDirs = [];

function createFixtureDir(filesMap) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trend-validator-test-'));
  tempDirs.push(dir);
  for (const [name, content] of Object.entries(filesMap)) {
    fs.writeFileSync(path.join(dir, name), content, 'utf8');
  }
  return dir;
}

after(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('validate-trend-migrations helpers', () => {
  test('normalizeUrl strips tracking params, hash, and trailing slash', () => {
    assert.equal(
      normalizeUrl(
        'https://Example.com/news/post-1/?utm_source=x&utm_medium=social&id=42&fbclid=abc#section',
      ),
      'https://example.com/news/post-1?id=42',
    );
    assert.equal(normalizeUrl('https://example.com/'), 'https://example.com/');
  });

  test('isLowQualityCoverUrl detects boundary matches without false positives on normal words', () => {
    assert.equal(
      isLowQualityCoverUrl('https://cdn.example.com/thumb/cover.jpg'),
      true,
    );
    assert.equal(
      isLowQualityCoverUrl('https://cdn.example.com/images/thumbnail_hero.png'),
      true,
    );
    assert.equal(
      isLowQualityCoverUrl('https://cdn.example.com/thumbs/1200x630.webp'),
      true,
    );
    assert.equal(
      isLowQualityCoverUrl('https://cdn.example.com/brand/site-logo.png'),
      true,
    );
    assert.equal(
      isLowQualityCoverUrl('https://cdn.example.com/favicon.ico'),
      true,
    );
    assert.equal(
      isLowQualityCoverUrl(
        'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTest',
      ),
      true,
    );
    assert.equal(
      isLowQualityCoverUrl('http://cdn.example.com/highres/cover.jpg'),
      true,
    );
    // Legitimate words containing "logo" or "thumb" inside a longer word should not be flagged
    assert.equal(
      isLowQualityCoverUrl(
        'https://cdn.example.com/blog/technology-dialog/cover-1600x900.jpg',
      ),
      false,
    );
  });

  test('isLowQualityCoverUrl blocks narrow width query params (< 1200) and allows >= 1200', () => {
    assert.equal(
      extractExplicitWidthParam(
        'https://techcrunch.com/wp-content/uploads/2026/11/hero.jpg?w=594',
      ),
      594,
    );
    assert.equal(
      isLowQualityCoverUrl(
        'https://techcrunch.com/wp-content/uploads/2026/11/hero.jpg?w=594',
      ),
      true,
    );
    assert.equal(
      isLowQualityCoverUrl('https://cdn.example.com/hero.jpg?width=800'),
      true,
    );
    assert.equal(
      isLowQualityCoverUrl('https://cdn.example.com/hero.jpg?resize=1000,600'),
      true,
    );
    assert.equal(
      isLowQualityCoverUrl('https://cdn.example.com/hero.jpg?w=1200'),
      false,
    );
    assert.equal(
      isLowQualityCoverUrl('https://cdn.example.com/hero.jpg?resize=1200,628'),
      false,
    );
    assert.equal(
      isLowQualityCoverUrl('https://cdn.example.com/hero.jpg?width=1920'),
      false,
    );
  });

  test('parseCliArgs parses --check-live-covers and --files options', () => {
    const parsed = parseCliArgs([
      '--check-live-covers',
      '--files',
      'migrations/0049_seed_trends_20261224_1200.sql,migrations/0054_fix_broken_trend_covers.sql',
      '--concurrency',
      '6',
      '--timeout-ms',
      '8000',
      '--retries',
      '1',
    ]);
    assert.equal(parsed.checkLiveCovers, true);
    assert.deepEqual(parsed.files, [
      'migrations/0049_seed_trends_20261224_1200.sql',
      'migrations/0054_fix_broken_trend_covers.sql',
    ]);
    assert.equal(parsed.concurrency, 6);
    assert.equal(parsed.timeoutMs, 8000);
    assert.equal(parsed.maxRetries, 1);
  });
});

function makePngBytes(width, height) {
  const buf = new Uint8Array(24);
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  // IHDR length = 13
  buf.set([0x00, 0x00, 0x00, 0x0d], 8);
  // 'IHDR'
  buf.set([0x49, 0x48, 0x44, 0x52], 12);
  const view = new DataView(buf.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return buf;
}

function makeJpegBytes(width, height) {
  // SOI + APP0 (length 4) + SOF0 (length 11) + EOI
  const buf = new Uint8Array(2 + 6 + 13 + 2);
  let i = 0;
  buf[i++] = 0xff;
  buf[i++] = 0xd8;
  // APP0
  buf[i++] = 0xff;
  buf[i++] = 0xe0;
  buf[i++] = 0x00;
  buf[i++] = 0x04;
  buf[i++] = 0x00;
  buf[i++] = 0x00;
  // SOF0
  buf[i++] = 0xff;
  buf[i++] = 0xc0;
  buf[i++] = 0x00;
  buf[i++] = 0x0b;
  buf[i++] = 0x08; // precision
  buf[i++] = (height >> 8) & 0xff;
  buf[i++] = height & 0xff;
  buf[i++] = (width >> 8) & 0xff;
  buf[i++] = width & 0xff;
  buf[i++] = 0x03; // components
  buf[i++] = 0x01;
  buf[i++] = 0x11;
  buf[i++] = 0x00;
  // EOI
  buf[i++] = 0xff;
  buf[i++] = 0xd9;
  return buf;
}

function makeWebpVp8xBytes(width, height) {
  const buf = new Uint8Array(30);
  // 'RIFF'
  buf.set([0x52, 0x49, 0x46, 0x46], 0);
  // 'WEBP'
  buf.set([0x57, 0x45, 0x42, 0x50], 8);
  // 'VP8X'
  buf.set([0x56, 0x50, 0x38, 0x58], 12);
  const wMinus1 = width - 1;
  const hMinus1 = height - 1;
  buf[24] = wMinus1 & 0xff;
  buf[25] = (wMinus1 >> 8) & 0xff;
  buf[26] = (wMinus1 >> 16) & 0xff;
  buf[27] = hMinus1 & 0xff;
  buf[28] = (hMinus1 >> 8) & 0xff;
  buf[29] = (hMinus1 >> 16) & 0xff;
  return buf;
}

function makeAvifBytes(width, height) {
  const ascii = (s) => [...s].map((c) => c.charCodeAt(0));
  const box = (type, payload) => {
    const out = new Uint8Array(8 + payload.length);
    const view = new DataView(out.buffer);
    view.setUint32(0, out.length, false);
    out.set(ascii(type), 4);
    out.set(payload, 8);
    return out;
  };
  const ftyp = box('ftyp', new Uint8Array([...ascii('avif'), 0, 0, 0, 0]));
  const ispePayload = new Uint8Array(12);
  const ispeView = new DataView(ispePayload.buffer);
  ispeView.setUint32(4, width, false);
  ispeView.setUint32(8, height, false);
  const ispe = box('ispe', ispePayload);
  const ipco = box('ipco', ispe);
  const iprp = box('iprp', ipco);
  const metaPayload = new Uint8Array(4 + iprp.length);
  metaPayload.set(iprp, 4);
  const meta = box('meta', metaPayload);
  const full = new Uint8Array(ftyp.length + meta.length);
  full.set(ftyp, 0);
  full.set(meta, ftyp.length);
  return full;
}

describe('parseImageDimensions', () => {
  test('parses PNG, JPEG, WebP (VP8X), and AVIF dimensions', () => {
    assert.deepEqual(parseImageDimensions(makePngBytes(1600, 900)), {
      width: 1600,
      height: 900,
      format: 'png',
    });
    assert.deepEqual(parseImageDimensions(makeJpegBytes(1440, 810)), {
      width: 1440,
      height: 810,
      format: 'jpeg',
    });
    assert.deepEqual(parseImageDimensions(makeWebpVp8xBytes(1280, 720)), {
      width: 1280,
      height: 720,
      format: 'webp',
    });
    assert.deepEqual(parseImageDimensions(makeAvifBytes(1200, 675)), {
      width: 1200,
      height: 675,
      format: 'avif',
    });
  });
});

describe('validateTrendMigrations', () => {
  test('real repository migrations/ baseline passes cleanly', () => {
    const result = validateTrendMigrations({
      migrationsDir: REPO_MIGRATIONS_DIR,
    });
    assert.equal(
      result.ok,
      true,
      `Expected repo baseline to pass, got errors: ${JSON.stringify(result.errors, null, 2)}`,
    );
    assert.equal(result.summary.totalMigrations >= 50, true);
    assert.equal(result.summary.trendMigrations >= 16, true);
    assert.equal(result.summary.totalPosts >= 305, true);
  });

  test('valid new trend migration (> 0033) passes all checks', () => {
    const dir = createFixtureDir({
      '0001_init.sql': BASE_SCHEMA_SQL,
      '0033_seed_trends_legacy.sql': buildTrendSeedSql({
        postId: 'trend_legacy_1',
        topicId: 'tt_legacy_1',
        refUrl: 'https://news.example.com/legacy-story',
        imageUrl: 'https://cdn.example.com/legacy/thumbnail.jpg',
        imagesJson: '[]',
      }),
      '0034_seed_trends_20261224_0000.sql': buildTrendSeedSql({
        postId: 'trend_new_1',
        topicId: 'tt_new_1',
        refUrl: 'https://news.example.com/new-story',
        imageUrl: 'https://cdn.example.com/2026/12/hero-1600x900.jpg',
        imagesJson: JSON.stringify([
          {
            url: 'https://cdn.example.com/2026/12/hero-1600x900.jpg',
            alt: 'AI 安全峰会主视觉封面图',
          },
        ]),
      }),
    });

    const result = validateTrendMigrations({
      migrationsDir: dir,
      legacyBaselinePrefix: 33,
      legacyBaselineFiles: new Set([
        '0001_init.sql',
        '0033_seed_trends_legacy.sql',
      ]),
      legacyConflictPrefixes: new Set(),
      legacyDuplicateRefAllowlist: new Map(),
      legacyDuplicateImageAllowlist: new Map(),
    });

    assert.equal(
      result.ok,
      true,
      `Expected valid fixture to pass, got: ${JSON.stringify(result.errors)}`,
    );
  });

  test('rejects Pass 2 idempotency count drift', () => {
    const dir = createFixtureDir({
      '0001_init.sql': BASE_SCHEMA_SQL,
      '0034_seed_trends_non_idempotent.sql': buildTrendSeedSql({
        postId: 'trend_drift_1',
        topicId: 'tt_drift_1',
        refUrl: 'https://news.example.com/drift-story',
        imageUrl: 'https://cdn.example.com/2026/12/drift-cover.jpg',
        imagesJson: JSON.stringify([
          {
            url: 'https://cdn.example.com/2026/12/drift-cover.jpg',
            alt: '幂等校验测试封面图',
          },
        ]),
        idempotentCounter: false,
      }),
    });

    const result = validateTrendMigrations({
      migrationsDir: dir,
      legacyBaselinePrefix: 33,
      legacyBaselineFiles: new Set(['0001_init.sql']),
      legacyConflictPrefixes: new Set(),
      legacyDuplicateRefAllowlist: new Map(),
      legacyDuplicateImageAllowlist: new Map(),
    });

    assert.equal(result.ok, false);
    assert.ok(
      result.errors.some(
        (e) =>
          e.rule === 'idempotency' &&
          e.file === '0034_seed_trends_non_idempotent.sql' &&
          e.message.includes('official_trends_posts_count'),
      ),
    );
  });

  test('rejects cross-batch duplicate reference URLs (including tracking params) and image URLs', () => {
    const dir = createFixtureDir({
      '0001_init.sql': BASE_SCHEMA_SQL,
      '0033_seed_trends_legacy.sql': buildTrendSeedSql({
        postId: 'trend_legacy_1',
        topicId: 'tt_legacy_1',
        refUrl: 'https://news.example.com/shared-article/',
        imageUrl: 'https://cdn.example.com/2026/12/shared-cover.jpg',
        imagesJson: '[]',
      }),
      '0034_seed_trends_dup.sql': buildTrendSeedSql({
        postId: 'trend_new_dup',
        topicId: 'tt_new_dup',
        refUrl: 'https://news.example.com/shared-article?utm_source=rss',
        imageUrl:
          'https://cdn.example.com/2026/12/shared-cover.jpg?utm_campaign=1',
        imagesJson: JSON.stringify([
          {
            url: 'https://cdn.example.com/2026/12/shared-cover.jpg',
            alt: '重复封面测试图',
          },
        ]),
      }),
    });

    const result = validateTrendMigrations({
      migrationsDir: dir,
      legacyBaselinePrefix: 33,
      legacyBaselineFiles: new Set([
        '0001_init.sql',
        '0033_seed_trends_legacy.sql',
      ]),
      legacyConflictPrefixes: new Set(),
      legacyDuplicateRefAllowlist: new Map(),
      legacyDuplicateImageAllowlist: new Map(),
    });

    assert.equal(result.ok, false);
    assert.ok(
      result.errors.some(
        (e) =>
          e.rule === 'duplicate-reference-url' &&
          e.file === '0034_seed_trends_dup.sql' &&
          e.postId === 'trend_new_dup',
      ),
    );
    assert.ok(
      result.errors.some(
        (e) =>
          e.rule === 'duplicate-image-url' &&
          e.file === '0034_seed_trends_dup.sql' &&
          e.postId === 'trend_new_dup',
      ),
    );
  });

  test('rejects low-quality cover images and supports controlled allowlist comment', () => {
    const lowQualityUrl = 'https://cdn.example.com/uploads/thumbnail/cover.jpg';

    const blockedDir = createFixtureDir({
      '0001_init.sql': BASE_SCHEMA_SQL,
      '0034_seed_trends_bad_cover.sql': buildTrendSeedSql({
        postId: 'trend_bad_cover',
        topicId: 'tt_bad_cover',
        refUrl: 'https://news.example.com/bad-cover',
        imageUrl: lowQualityUrl,
        imagesJson: JSON.stringify([
          {
            url: lowQualityUrl,
            alt: '缩略图封面测试',
          },
        ]),
      }),
    });

    const blockedResult = validateTrendMigrations({
      migrationsDir: blockedDir,
      legacyBaselinePrefix: 33,
      legacyBaselineFiles: new Set(['0001_init.sql']),
      legacyConflictPrefixes: new Set(),
      legacyDuplicateRefAllowlist: new Map(),
      legacyDuplicateImageAllowlist: new Map(),
    });

    assert.equal(blockedResult.ok, false);
    assert.ok(
      blockedResult.errors.some(
        (e) =>
          e.rule === 'cover-quality' &&
          e.file === '0034_seed_trends_bad_cover.sql' &&
          e.postId === 'trend_bad_cover',
      ),
    );

    const allowedDir = createFixtureDir({
      '0001_init.sql': BASE_SCHEMA_SQL,
      '0034_seed_trends_allowlisted_cover.sql': buildTrendSeedSql({
        extraHeader: `-- allow-cover-url: ${lowQualityUrl}\n`,
        postId: 'trend_allowed_cover',
        topicId: 'tt_allowed_cover',
        refUrl: 'https://news.example.com/allowed-cover',
        imageUrl: lowQualityUrl,
        imagesJson: JSON.stringify([
          {
            url: lowQualityUrl,
            alt: '白名单放行的高清封面图',
          },
        ]),
      }),
    });

    const allowedResult = validateTrendMigrations({
      migrationsDir: allowedDir,
      legacyBaselinePrefix: 33,
      legacyBaselineFiles: new Set(['0001_init.sql']),
      legacyConflictPrefixes: new Set(),
      legacyDuplicateRefAllowlist: new Map(),
      legacyDuplicateImageAllowlist: new Map(),
    });

    assert.equal(
      allowedResult.ok,
      true,
      `Expected allowlisted cover to pass, got: ${JSON.stringify(allowedResult.errors)}`,
    );
  });

  test('rejects missing images_json or images_json without Chinese alt text', () => {
    const missingDir = createFixtureDir({
      '0001_init.sql': BASE_SCHEMA_SQL,
      '0034_seed_trends_no_images_json.sql': buildTrendSeedSql({
        postId: 'trend_no_images',
        topicId: 'tt_no_images',
        refUrl: 'https://news.example.com/no-images',
        imageUrl: 'https://cdn.example.com/2026/12/clean-1.jpg',
        imagesJson: '[]',
      }),
    });

    const missingResult = validateTrendMigrations({
      migrationsDir: missingDir,
      legacyBaselinePrefix: 33,
      legacyBaselineFiles: new Set(['0001_init.sql']),
      legacyConflictPrefixes: new Set(),
      legacyDuplicateRefAllowlist: new Map(),
      legacyDuplicateImageAllowlist: new Map(),
    });

    assert.equal(missingResult.ok, false);
    assert.ok(
      missingResult.errors.some(
        (e) => e.rule === 'images-json' && e.postId === 'trend_no_images',
      ),
    );

    const englishAltDir = createFixtureDir({
      '0001_init.sql': BASE_SCHEMA_SQL,
      '0034_seed_trends_en_alt.sql': buildTrendSeedSql({
        postId: 'trend_en_alt',
        topicId: 'tt_en_alt',
        refUrl: 'https://news.example.com/en-alt',
        imageUrl: 'https://cdn.example.com/2026/12/clean-2.jpg',
        imagesJson: JSON.stringify([
          {
            url: 'https://cdn.example.com/2026/12/clean-2.jpg',
            alt: 'English only alt text',
          },
        ]),
      }),
    });

    const englishAltResult = validateTrendMigrations({
      migrationsDir: englishAltDir,
      legacyBaselinePrefix: 33,
      legacyBaselineFiles: new Set(['0001_init.sql']),
      legacyConflictPrefixes: new Set(),
      legacyDuplicateRefAllowlist: new Map(),
      legacyDuplicateImageAllowlist: new Map(),
    });

    assert.equal(englishAltResult.ok, false);
    assert.ok(
      englishAltResult.errors.some(
        (e) =>
          e.rule === 'images-json' &&
          e.postId === 'trend_en_alt' &&
          e.message.includes('Chinese alt'),
      ),
    );
  });

  test('rejects duplicate new migration prefixes and non-monotonic prefixes (<= legacy baseline)', () => {
    const dupPrefixDir = createFixtureDir({
      '0001_init.sql': BASE_SCHEMA_SQL,
      '0034_feature_a.sql': 'SELECT 1;',
      '0034_feature_b.sql': 'SELECT 1;',
    });

    const dupResult = validateTrendMigrations({
      migrationsDir: dupPrefixDir,
      legacyBaselinePrefix: 33,
      legacyBaselineFiles: new Set(['0001_init.sql']),
      legacyConflictPrefixes: new Set(),
      legacyDuplicateRefAllowlist: new Map(),
      legacyDuplicateImageAllowlist: new Map(),
    });

    assert.equal(dupResult.ok, false);
    assert.ok(dupResult.errors.some((e) => e.rule === 'prefix-uniqueness'));

    const nonMonotonicDir = createFixtureDir({
      '0001_init.sql': BASE_SCHEMA_SQL,
      '0033_unexpected_new.sql': 'SELECT 1;',
    });

    const nonMonotonicResult = validateTrendMigrations({
      migrationsDir: nonMonotonicDir,
      legacyBaselinePrefix: 33,
      legacyBaselineFiles: new Set(['0001_init.sql']),
      legacyConflictPrefixes: new Set(),
      legacyDuplicateRefAllowlist: new Map(),
      legacyDuplicateImageAllowlist: new Map(),
    });

    assert.equal(nonMonotonicResult.ok, false);
    assert.ok(
      nonMonotonicResult.errors.some((e) => e.rule === 'prefix-monotonicity'),
    );
  });

  test('rejects narrow width query param (?w=594) in new trend migration', () => {
    const dir = createFixtureDir({
      '0001_init.sql': BASE_SCHEMA_SQL,
      '0034_seed_trends_narrow_cover.sql': buildTrendSeedSql({
        postId: 'trend_narrow_1',
        topicId: 'tt_narrow_1',
        refUrl: 'https://news.example.com/narrow-cover',
        imageUrl: 'https://cdn.example.com/2026/12/hero.jpg?w=594',
        imagesJson: JSON.stringify([
          {
            url: 'https://cdn.example.com/2026/12/hero.jpg?w=594',
            alt: '窄宽度封面图拦截测试',
          },
        ]),
      }),
    });

    const result = validateTrendMigrations({
      migrationsDir: dir,
      legacyBaselinePrefix: 33,
      legacyBaselineFiles: new Set(['0001_init.sql']),
      legacyConflictPrefixes: new Set(),
      legacyDuplicateRefAllowlist: new Map(),
      legacyDuplicateImageAllowlist: new Map(),
      legacyNarrowCoverAllowlist: new Map(),
    });

    assert.equal(result.ok, false);
    assert.ok(
      result.errors.some(
        (e) => e.rule === 'cover-quality' && e.postId === 'trend_narrow_1',
      ),
    );
  });

  test('backfills all official_trends posts (>= 445) to zh with 0 NULLs and remains idempotent across reruns without overwriting non-empty languages', () => {
    const db = new DatabaseSync(':memory:');
    try {
      const files = fs
        .readdirSync(REPO_MIGRATIONS_DIR)
        .filter((name) => name.endsWith('.sql'))
        .sort();
      for (const file of files) {
        db.exec(fs.readFileSync(path.join(REPO_MIGRATIONS_DIR, file), 'utf8'));
      }

      const summaryAfterPass1 = db
        .prepare(
          `SELECT
             COUNT(*) AS total,
             SUM(CASE WHEN language = 'zh' THEN 1 ELSE 0 END) AS zh_count,
             SUM(CASE WHEN language IS NULL OR TRIM(language) = '' THEN 1 ELSE 0 END) AS empty_count
           FROM posts
           WHERE author_id = 'official_trends'`,
        )
        .get();
      assert.ok(
        summaryAfterPass1.total >= 445,
        `expected at least 445 official_trends posts, got ${summaryAfterPass1.total}`,
      );
      assert.equal(summaryAfterPass1.zh_count, summaryAfterPass1.total);
      assert.equal(summaryAfterPass1.empty_count, 0);

      // Insert a non-Chinese official_trends post and an untagged regular user post to verify 0065 preserves them
      db.exec(`
        INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
        VALUES ('regular_user_1', 'reg@example.com', 'Regular', 'seed-reg', '2026-12-24T00:00:00.000Z', '2026-12-24T00:00:00.000Z');
        INSERT INTO posts (id, author_id, content, tags_json, language, created_at, updated_at)
        VALUES
          ('trend_en_preserve', 'official_trends', 'English trend post', '[]', 'en', '2026-12-24T19:00:00.000Z', '2026-12-24T19:00:00.000Z'),
          ('user_untagged_preserve', 'regular_user_1', 'Untagged user post', '[]', NULL, '2026-12-24T19:00:00.000Z', '2026-12-24T19:00:00.000Z');
      `);

      const backfillSql = fs.readFileSync(
        path.join(
          REPO_MIGRATIONS_DIR,
          '0065_backfill_official_trends_language.sql',
        ),
        'utf8',
      );
      db.exec(backfillSql);

      const enRow = db
        .prepare("SELECT language FROM posts WHERE id = 'trend_en_preserve'")
        .get();
      assert.equal(enRow.language, 'en');

      const userRow = db
        .prepare(
          "SELECT language FROM posts WHERE id = 'user_untagged_preserve'",
        )
        .get();
      assert.equal(userRow.language, null);

      const summaryAfterPass2 = db
        .prepare(
          `SELECT
             COUNT(*) AS total,
             SUM(CASE WHEN language = 'zh' THEN 1 ELSE 0 END) AS zh_count,
             SUM(CASE WHEN language IS NULL OR TRIM(language) = '' THEN 1 ELSE 0 END) AS empty_count
           FROM posts
           WHERE author_id = 'official_trends'`,
        )
        .get();
      assert.equal(summaryAfterPass2.total, summaryAfterPass1.total + 1);
      assert.equal(summaryAfterPass2.zh_count, summaryAfterPass1.zh_count);
      assert.equal(summaryAfterPass2.empty_count, 0);
    } finally {
      db.close();
    }
  });

  test('rejects missing, blank, or unsupported language in post-0061 trend migrations and accepts valid language codes', () => {
    const schemaWithLanguage = `${BASE_SCHEMA_SQL}\nALTER TABLE posts ADD COLUMN language TEXT DEFAULT NULL;\n`;

    const buildSeedWithLang = ({
      postId,
      topicId,
      refUrl,
      imageUrl,
      langSql,
    }) => `
INSERT OR IGNORE INTO posts (
  id, author_id, content, image_url, images_json, tags_json, language, likes_count, comments_count, created_at, updated_at
) VALUES (
  '${postId}',
  'official_trends',
  '多语言校验测试标题' || char(10) || char(10) || '参考出处：' || char(10) || '- Example: ${refUrl}',
  '${imageUrl}',
  '[{"url":"${imageUrl}","alt":"多语言测试封面图"}]',
  '["AI"]',
  ${langSql},
  0,
  0,
  '2026-12-24T20:00:00.000Z',
  '2026-12-24T20:00:00.000Z'
);
INSERT OR IGNORE INTO post_tags (post_id, tag, created_at) VALUES ('${postId}', 'AI', '2026-12-24T20:00:00.000Z');
INSERT OR IGNORE INTO trend_topics (id, post_id, news_items_json)
VALUES ('${topicId}', '${postId}', '[{"title":"News","url":"${refUrl}","source":"Example"}]');
UPDATE users SET posts_count = (SELECT COUNT(*) FROM posts WHERE author_id = users.id) WHERE id = 'official_trends';
`;

    // 1. Reject NULL, blank, and unsupported language
    const badDir = createFixtureDir({
      '0001_init.sql': schemaWithLanguage,
      '0062_seed_trends_bad_lang.sql': [
        buildSeedWithLang({
          postId: 'trend_lang_null',
          topicId: 'tt_lang_null',
          refUrl: 'https://news.example.com/lang-null',
          imageUrl: 'https://cdn.example.com/lang-null-1600.jpg',
          langSql: 'NULL',
        }),
        buildSeedWithLang({
          postId: 'trend_lang_blank',
          topicId: 'tt_lang_blank',
          refUrl: 'https://news.example.com/lang-blank',
          imageUrl: 'https://cdn.example.com/lang-blank-1600.jpg',
          langSql: "'   '",
        }),
        buildSeedWithLang({
          postId: 'trend_lang_invalid',
          topicId: 'tt_lang_invalid',
          refUrl: 'https://news.example.com/lang-invalid',
          imageUrl: 'https://cdn.example.com/lang-invalid-1600.jpg',
          langSql: "'xx'",
        }),
      ].join('\n'),
    });

    const badResult = validateTrendMigrations({
      migrationsDir: badDir,
      legacyBaselinePrefix: 37,
      legacyBaselineFiles: new Set(['0001_init.sql']),
      legacyConflictPrefixes: new Set(),
      legacyDuplicateRefAllowlist: new Map(),
      legacyDuplicateImageAllowlist: new Map(),
      legacyNarrowCoverAllowlist: new Map(),
    });
    assert.equal(badResult.ok, false);
    assert.ok(
      badResult.errors.some(
        (e) => e.rule === 'post-language' && e.postId === 'trend_lang_null',
      ),
    );
    assert.ok(
      badResult.errors.some(
        (e) => e.rule === 'post-language' && e.postId === 'trend_lang_blank',
      ),
    );
    assert.ok(
      badResult.errors.some(
        (e) => e.rule === 'post-language' && e.postId === 'trend_lang_invalid',
      ),
    );

    // 2. Accept valid supported languages (zh, en)
    const okDir = createFixtureDir({
      '0001_init.sql': schemaWithLanguage,
      '0062_seed_trends_ok_lang.sql': [
        buildSeedWithLang({
          postId: 'trend_lang_zh',
          topicId: 'tt_lang_zh',
          refUrl: 'https://news.example.com/lang-zh',
          imageUrl: 'https://cdn.example.com/lang-zh-1600.jpg',
          langSql: "'zh'",
        }),
        buildSeedWithLang({
          postId: 'trend_lang_en',
          topicId: 'tt_lang_en',
          refUrl: 'https://news.example.com/lang-en',
          imageUrl: 'https://cdn.example.com/lang-en-1600.jpg',
          langSql: "'en'",
        }),
      ].join('\n'),
    });

    const okResult = validateTrendMigrations({
      migrationsDir: okDir,
      legacyBaselinePrefix: 37,
      legacyBaselineFiles: new Set(['0001_init.sql']),
      legacyConflictPrefixes: new Set(),
      legacyDuplicateRefAllowlist: new Map(),
      legacyDuplicateImageAllowlist: new Map(),
      legacyNarrowCoverAllowlist: new Map(),
    });
    assert.equal(
      okResult.ok,
      true,
      `Expected valid language fixture to pass, got: ${JSON.stringify(okResult.errors)}`,
    );
  });

  test('enforces tags-parity, topic-linkage, and editorial-structure for new batches above strictTrendContentAfterPrefix while exempting legacy batches', () => {
    const schemaWithLanguage = `${BASE_SCHEMA_SQL}\nALTER TABLE posts ADD COLUMN language TEXT DEFAULT NULL;\n`;

    const buildStrictSeed = ({
      postId,
      topicId,
      refUrl,
      imageUrl,
      contentSql,
      tagsJson = '["AI工程","开源"]',
      postTags = ['AI工程', '开源'],
      includeTopic = true,
    }) => {
      const postTagsSql = postTags
        .map(
          (tag) =>
            `INSERT OR IGNORE INTO post_tags (post_id, tag, created_at) VALUES ('${postId}', '${tag}', '2026-12-25T00:00:00.000Z');`,
        )
        .join('\n');
      const topicSql = includeTopic
        ? `INSERT OR IGNORE INTO trend_topics (id, post_id, news_items_json) VALUES ('${topicId}', '${postId}', '[{"title":"News","url":"${refUrl}","source":"Example"}]');`
        : '';

      return `
INSERT OR IGNORE INTO posts (
  id, author_id, content, image_url, images_json, tags_json, language, likes_count, comments_count, created_at, updated_at
) VALUES (
  '${postId}',
  'official_trends',
  ${contentSql},
  '${imageUrl}',
  '[{"url":"${imageUrl}","alt":"严格校验测试封面图"}]',
  '${tagsJson}',
  'zh',
  0,
  0,
  '2026-12-25T00:00:00.000Z',
  '2026-12-25T00:00:00.000Z'
);
${postTagsSql}
${topicSql}
UPDATE users SET posts_count = (SELECT COUNT(*) FROM posts WHERE author_id = users.id) WHERE id = 'official_trends';
`;
    };

    const validContentSql = (refUrl) =>
      `'严格校验测试标题' || char(10) || char(10) || '深度观察：这是一段深度观察分析。' || char(10) || char(10) || '讨论引导：你怎么看？' || char(10) || char(10) || '参考出处：' || char(10) || '- Example: ${refUrl}'`;

    // 1. Valid new batch (> 0064) passes all strict gates, while legacy batch (<= 0064) without editorial markers is exempted
    const okDir = createFixtureDir({
      '0001_init.sql': schemaWithLanguage,
      '0064_seed_trends_legacy_ok.sql': buildStrictSeed({
        postId: 'trend_legacy_64',
        topicId: 'tt_legacy_64',
        refUrl: 'https://news.example.com/legacy-64',
        imageUrl: 'https://cdn.example.com/legacy-64-1600.jpg',
        contentSql: `'旧批次无结构标记' || char(10) || '参考出处：https://news.example.com/legacy-64'`,
        tagsJson: '["LegacyOnly"]',
        postTags: [],
        includeTopic: false,
      }),
      '0066_seed_trends_strict_ok.sql': buildStrictSeed({
        postId: 'trend_strict_ok',
        topicId: 'tt_strict_ok',
        refUrl: 'https://news.example.com/strict-ok',
        imageUrl: 'https://cdn.example.com/strict-ok-1600.jpg',
        contentSql: validContentSql('https://news.example.com/strict-ok'),
      }),
    });

    const okResult = validateTrendMigrations({
      migrationsDir: okDir,
      legacyBaselinePrefix: 37,
      strictTrendContentAfterPrefix: 64,
      legacyBaselineFiles: new Set(['0001_init.sql']),
      legacyConflictPrefixes: new Set(),
      legacyDuplicateRefAllowlist: new Map(),
      legacyDuplicateImageAllowlist: new Map(),
      legacyNarrowCoverAllowlist: new Map(),
    });
    assert.equal(
      okResult.ok,
      true,
      `Expected valid strict batch + exempted legacy batch to pass, got: ${JSON.stringify(okResult.errors)}`,
    );

    // 2. Rejects tags-parity mismatch, missing topic-linkage, and missing editorial-structure sections / https ref
    const badDir = createFixtureDir({
      '0001_init.sql': schemaWithLanguage,
      '0066_seed_trends_strict_bad.sql': [
        buildStrictSeed({
          postId: 'trend_bad_tags',
          topicId: 'tt_bad_tags',
          refUrl: 'https://news.example.com/bad-tags',
          imageUrl: 'https://cdn.example.com/bad-tags-1600.jpg',
          contentSql: validContentSql('https://news.example.com/bad-tags'),
          tagsJson: '["AI工程","安全"]',
          postTags: ['AI工程'],
        }),
        buildStrictSeed({
          postId: 'trend_no_topic',
          topicId: 'tt_no_topic',
          refUrl: 'https://news.example.com/no-topic',
          imageUrl: 'https://cdn.example.com/no-topic-1600.jpg',
          contentSql: validContentSql('https://news.example.com/no-topic'),
          includeTopic: false,
        }),
        buildStrictSeed({
          postId: 'trend_missing_sections',
          topicId: 'tt_missing_sections',
          refUrl: 'https://news.example.com/missing-sections',
          imageUrl: 'https://cdn.example.com/missing-sections-1600.jpg',
          contentSql: `'缺少深度观察与讨论引导' || char(10) || '参考出处：' || char(10) || '- Example: https://news.example.com/missing-sections'`,
        }),
        buildStrictSeed({
          postId: 'trend_no_https_ref',
          topicId: 'tt_no_https_ref',
          refUrl: 'https://news.example.com/no-https-ref',
          imageUrl: 'https://cdn.example.com/no-https-ref-1600.jpg',
          contentSql: `'缺少有效HTTPS出处' || char(10) || '深度观察：分析内容。' || char(10) || '讨论引导：欢迎讨论。' || char(10) || '参考出处：' || char(10) || '- Insecure: http://insecure.example.com/post'`,
        }),
      ].join('\n'),
    });

    const badResult = validateTrendMigrations({
      migrationsDir: badDir,
      legacyBaselinePrefix: 37,
      strictTrendContentAfterPrefix: 64,
      legacyBaselineFiles: new Set(['0001_init.sql']),
      legacyConflictPrefixes: new Set(),
      legacyDuplicateRefAllowlist: new Map(),
      legacyDuplicateImageAllowlist: new Map(),
      legacyNarrowCoverAllowlist: new Map(),
    });

    assert.equal(badResult.ok, false);
    assert.ok(
      badResult.errors.some(
        (e) => e.rule === 'tags-parity' && e.postId === 'trend_bad_tags',
      ),
      `Expected tags-parity error, got: ${JSON.stringify(badResult.errors)}`,
    );
    assert.ok(
      badResult.errors.some(
        (e) => e.rule === 'topic-linkage' && e.postId === 'trend_no_topic',
      ),
      `Expected topic-linkage error, got: ${JSON.stringify(badResult.errors)}`,
    );
    assert.ok(
      badResult.errors.some(
        (e) =>
          e.rule === 'editorial-structure' &&
          e.postId === 'trend_missing_sections' &&
          e.message.includes('深度观察：') &&
          e.message.includes('讨论引导：'),
      ),
      `Expected editorial-structure missing markers error, got: ${JSON.stringify(badResult.errors)}`,
    );
    assert.ok(
      badResult.errors.some(
        (e) =>
          e.rule === 'editorial-structure' &&
          e.postId === 'trend_no_https_ref' &&
          e.message.includes('https://'),
      ),
      `Expected editorial-structure https:// ref error, got: ${JSON.stringify(badResult.errors)}`,
    );
  });
});

describe('validateLiveTrendCovers', () => {
  test('enforces HTTP 200, image/* MIME, width >= 1200px, Referer hotlink warning, and allow-cover-url exemption', async () => {
    const okPngUrl = 'https://cdn.example.com/live/ok-1600x900.png';
    const hotlinkUrl = 'https://hotlink.example.com/live/hero-1440x810.jpg';
    const forbiddenUrl = 'https://blocked.example.com/live/403.jpg';
    const notFoundUrl = 'https://missing.example.com/live/404.jpg';
    const badMimeUrl = 'https://cdn.example.com/live/binary.webp';
    const smallWidthUrl = 'https://cdn.example.com/live/small-800x600.png';
    const allowlistedUrl =
      'https://exempt.example.com/live/allowlisted-403.jpg';
    const transientUrl = 'https://flaky.example.com/live/timeout.jpg';

    const dir = createFixtureDir({
      '0001_init.sql': BASE_SCHEMA_SQL,
      '0034_seed_trends_live_ok.sql': buildTrendSeedSql({
        extraHeader: `-- allow-cover-url: ${allowlistedUrl}\n`,
        postId: 'trend_live_ok',
        topicId: 'tt_live_ok',
        refUrl: 'https://news.example.com/live-ok',
        imageUrl: okPngUrl,
        imagesJson: JSON.stringify([
          { url: okPngUrl, alt: '高清封面图测试' },
          { url: hotlinkUrl, alt: '防盗链域名封面图测试' },
          { url: allowlistedUrl, alt: '白名单豁免封面图测试' },
          { url: transientUrl, alt: '瞬时抖动封面图测试' },
        ]),
      }),
      '0035_seed_trends_live_bad.sql': buildTrendSeedSql({
        postId: 'trend_live_bad',
        topicId: 'tt_live_bad',
        refUrl: 'https://news.example.com/live-bad',
        imageUrl: forbiddenUrl,
        imagesJson: JSON.stringify([
          { url: forbiddenUrl, alt: '403 封面图测试' },
          { url: notFoundUrl, alt: '404 封面图测试' },
          { url: badMimeUrl, alt: '非图片类型测试' },
          { url: smallWidthUrl, alt: '低宽封面图测试' },
        ]),
      }),
    });

    const mockFetch = async (input, init = {}) => {
      const url = typeof input === 'string' ? input : input.toString();
      const headers = new Headers(init.headers);
      const hasReferer = Boolean(headers.get('referer'));

      if (url === okPngUrl) {
        return new Response(makePngBytes(1600, 900), {
          status: 200,
          headers: { 'content-type': 'image/png' },
        });
      }
      if (url === hotlinkUrl) {
        if (hasReferer) {
          return new Response('Forbidden', { status: 403 });
        }
        return new Response(makeJpegBytes(1440, 810), {
          status: 200,
          headers: { 'content-type': 'image/jpeg' },
        });
      }
      if (url === forbiddenUrl || url === allowlistedUrl) {
        return new Response('Forbidden', { status: 403 });
      }
      if (url === notFoundUrl) {
        return new Response('Not Found', { status: 404 });
      }
      if (url === badMimeUrl) {
        return new Response(makeWebpVp8xBytes(1600, 900), {
          status: 200,
          headers: { 'content-type': 'application/octet-stream' },
        });
      }
      if (url === smallWidthUrl) {
        return new Response(makePngBytes(800, 600), {
          status: 200,
          headers: { 'content-type': 'image/png' },
        });
      }
      if (url === transientUrl) {
        return new Response('Service Unavailable', { status: 503 });
      }
      return new Response('Not Found', { status: 404 });
    };

    // 1. Passing file with >=1200px image, hotlink Referer warning, allow-cover-url exemption, and transient 503
    const okRes = await validateLiveTrendCovers({
      migrationsDir: dir,
      files: ['migrations/0034_seed_trends_live_ok.sql'],
      fetchImpl: mockFetch,
      maxRetries: 1,
      retryDelayMs: 0,
    });

    assert.equal(
      okRes.ok,
      true,
      `Expected live ok fixture to pass, got errors: ${JSON.stringify(okRes.errors)}`,
    );
    assert.equal(okRes.allowlistedUrls, 1);
    assert.equal(okRes.checkedUrls, 3);
    assert.ok(
      okRes.warnings.some(
        (w) => w.rule === 'live-cover-hotlink-referer' && w.url === hotlinkUrl,
      ),
      'Expected hotlink Referer warning for hotlinkUrl',
    );
    assert.ok(
      okRes.warnings.some(
        (w) => w.rule === 'live-cover-transient' && w.url === transientUrl,
      ),
      'Expected transient warning for 503 URL without hard failure',
    );

    // 2. Failing file with 403, 404, application/octet-stream, and width < 1200px
    const badRes = await validateLiveTrendCovers({
      migrationsDir: dir,
      files: ['0035_seed_trends_live_bad.sql'],
      fetchImpl: mockFetch,
      maxRetries: 0,
      retryDelayMs: 0,
    });

    assert.equal(badRes.ok, false);
    assert.ok(
      badRes.errors.some(
        (e) => e.rule === 'live-cover-unreachable' && e.url === forbiddenUrl,
      ),
    );
    assert.ok(
      badRes.errors.some(
        (e) => e.rule === 'live-cover-unreachable' && e.url === notFoundUrl,
      ),
    );
    assert.ok(
      badRes.errors.some(
        (e) => e.rule === 'live-cover-content-type' && e.url === badMimeUrl,
      ),
    );
    assert.ok(
      badRes.errors.some(
        (e) => e.rule === 'live-cover-width' && e.url === smallWidthUrl,
      ),
    );

    // 3. Direct probeLiveCoverUrl with AVIF >= 1200px passes cleanly
    const avifRes = await probeLiveCoverUrl('https://cdn.example.com/a.avif', {
      fetchImpl: async () =>
        new Response(makeAvifBytes(1200, 675), {
          status: 200,
          headers: { 'content-type': 'image/avif' },
        }),
      retryDelayMs: 0,
    });
    assert.equal(avifRes.ok, true);
    assert.equal(avifRes.width, 1200);
    assert.equal(avifRes.format, 'avif');
  });
});

describe('0066 topic taxonomy normalization & CI taxonomy gates', () => {
  test('0066 merges aliases, eliminates orphan-only official_trends posts, syncs user_followed_tags, and is strictly two-pass idempotent', () => {
    const files = fs
      .readdirSync(REPO_MIGRATIONS_DIR)
      .filter((name) => name.endsWith('.sql'))
      .sort();
    const taxonomy = JSON.parse(
      fs.readFileSync(
        path.resolve(__dirname, '..', 'shared', 'topic-taxonomy.json'),
        'utf8',
      ),
    );

    const db = new DatabaseSync(':memory:');
    try {
      for (const file of files) {
        if (file === '0066_normalize_trend_topics_taxonomy.sql') {
          db.exec(`
            INSERT OR IGNORE INTO user_followed_tags (user_id, tag, created_at)
            VALUES
              ('tax_user_1', 'NVIDIA', '2026-12-20T00:00:00.000Z'),
              ('tax_user_1', '英伟达', '2026-12-21T00:00:00.000Z'),
              ('tax_user_2', 'AI智能体', '2026-12-20T00:00:00.000Z'),
              ('tax_user_2', '谷歌', '2026-12-20T00:00:00.000Z');
          `);
        }
        db.exec(fs.readFileSync(path.join(REPO_MIGRATIONS_DIR, file), 'utf8'));
      }

      const readCounts = () => ({
        posts: Number(db.prepare('SELECT COUNT(*) AS c FROM posts').get().c),
        post_tags: Number(
          db.prepare('SELECT COUNT(*) AS c FROM post_tags').get().c,
        ),
        topic_stats: Number(
          db.prepare('SELECT COUNT(*) AS c FROM topic_stats').get().c,
        ),
        user_followed_tags: Number(
          db.prepare('SELECT COUNT(*) AS c FROM user_followed_tags').get().c,
        ),
      });

      const pass1Counts = readCounts();

      // Re-run 0066 a second time to assert strict two-pass idempotency
      db.exec(
        fs.readFileSync(
          path.join(
            REPO_MIGRATIONS_DIR,
            '0066_normalize_trend_topics_taxonomy.sql',
          ),
          'utf8',
        ),
      );
      const pass2Counts = readCounts();
      assert.deepEqual(pass2Counts, pass1Counts);

      // Zero orphan-only official_trends public posts
      const orphanCount = Number(
        db
          .prepare(
            `SELECT COUNT(*) AS c
             FROM posts p
             WHERE p.author_id = 'official_trends'
               AND p.visibility = 'public'
               AND NOT EXISTS (
                 SELECT 1
                 FROM post_tags pt
                 JOIN topic_stats ts ON ts.tag = pt.tag
                 WHERE pt.post_id = p.id
                   AND ts.posts_count >= 2
               )`,
          )
          .get().c,
      );
      assert.equal(orphanCount, 0);

      // Deprecated aliases no longer exist in post_tags
      const aliasSet = new Set(
        Object.keys(taxonomy.aliasMap).map((a) => a.toLowerCase()),
      );
      const activeTags = db
        .prepare('SELECT DISTINCT tag FROM post_tags')
        .all()
        .map((r) => String(r.tag));
      const remainingAliases = activeTags.filter((t) =>
        aliasSet.has(t.toLowerCase()),
      );
      assert.deepEqual(remainingAliases, []);

      // Canonical tags aggregated in topic_stats
      const statRows = db
        .prepare(
          `SELECT tag, posts_count FROM topic_stats
           WHERE tag IN ('AIAgent', '英伟达', '苹果', 'Google', '商业航天', '网络安全')`,
        )
        .all();
      const statMap = new Map(
        statRows.map((r) => [String(r.tag), Number(r.posts_count)]),
      );
      assert.ok((statMap.get('AIAgent') ?? 0) >= 14);
      assert.ok((statMap.get('英伟达') ?? 0) >= 10);
      assert.ok((statMap.get('苹果') ?? 0) >= 8);
      assert.ok((statMap.get('Google') ?? 0) >= 3);
      assert.ok((statMap.get('商业航天') ?? 0) >= 11);
      assert.ok((statMap.get('网络安全') ?? 0) >= 56);

      // user_followed_tags merged & deduplicated without duplicate alias rows
      const followedRows = db
        .prepare(
          `SELECT user_id, tag FROM user_followed_tags
           WHERE user_id IN ('tax_user_1', 'tax_user_2')
           ORDER BY user_id, tag`,
        )
        .all();
      assert.deepEqual(
        followedRows.map((r) => [r.user_id, r.tag]),
        [
          ['tax_user_1', '英伟达'],
          ['tax_user_2', 'AIAgent'],
          ['tax_user_2', 'Google'],
        ],
      );
    } finally {
      db.close();
    }
  });

  test('rejects deprecated aliases, tags_json/post_tags mismatch, and orphan-only posts in post-0065 trend migrations', () => {
    const schemaWithLangAndVisibility = `
${BASE_SCHEMA_SQL}
ALTER TABLE posts ADD COLUMN language TEXT DEFAULT 'zh';
ALTER TABLE posts ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public';
`;

    // 1. Seed a baseline post with AIAgent so AIAgent has >= 2 when reused
    const baselineSeedSql = `
INSERT OR IGNORE INTO posts (
  id, author_id, content, image_url, images_json, tags_json, visibility, language, likes_count, comments_count, created_at, updated_at
) VALUES (
  'post_base_1',
  'official_trends',
  '基线趋势帖' || char(10) || char(10) || '参考出处：' || char(10) || '- Example: https://example.com/base-1',
  'https://cdn.example.com/base-1.jpg',
  '[{"url":"https://cdn.example.com/base-1.jpg","alt":"基线封面图"}]',
  '["AIAgent"]',
  'public',
  'zh',
  0,
  0,
  '2026-12-24T00:00:00.000Z',
  '2026-12-24T00:00:00.000Z'
);
INSERT OR IGNORE INTO post_tags (post_id, tag, created_at)
VALUES ('post_base_1', 'AIAgent', '2026-12-24T00:00:00.000Z');
UPDATE users SET posts_count = (SELECT COUNT(*) FROM posts WHERE author_id = users.id) WHERE id = 'official_trends';
`;

    // 2. Bad post-0065 migration with deprecated alias, tags_json mismatch, and orphan-only post
    const badSeedSql = `
INSERT OR IGNORE INTO posts (
  id, author_id, content, image_url, images_json, tags_json, visibility, language, likes_count, comments_count, created_at, updated_at
) VALUES
(
  'post_alias_bad',
  'official_trends',
  '别名测试帖' || char(10) || char(10) || '参考出处：' || char(10) || '- Example: https://example.com/alias-bad',
  'https://cdn.example.com/alias-bad.jpg',
  '[{"url":"https://cdn.example.com/alias-bad.jpg","alt":"别名测试封面"}]',
  '["AI智能体","AIAgent"]',
  'public',
  'zh',
  0,
  0,
  '2026-12-25T00:00:00.000Z',
  '2026-12-25T00:00:00.000Z'
),
(
  'post_mismatch_bad',
  'official_trends',
  '不一致测试帖' || char(10) || char(10) || '参考出处：' || char(10) || '- Example: https://example.com/mismatch-bad',
  'https://cdn.example.com/mismatch-bad.jpg',
  '[{"url":"https://cdn.example.com/mismatch-bad.jpg","alt":"不一致测试封面"}]',
  '["AIAgent","未同步标签"]',
  'public',
  'zh',
  0,
  0,
  '2026-12-25T00:00:00.000Z',
  '2026-12-25T00:00:00.000Z'
),
(
  'post_orphan_bad',
  'official_trends',
  '孤立标签测试帖' || char(10) || char(10) || '参考出处：' || char(10) || '- Example: https://example.com/orphan-bad',
  'https://cdn.example.com/orphan-bad.jpg',
  '[{"url":"https://cdn.example.com/orphan-bad.jpg","alt":"孤立标签封面"}]',
  '["唯一孤立标签甲","唯一孤立标签乙"]',
  'public',
  'zh',
  0,
  0,
  '2026-12-25T00:00:00.000Z',
  '2026-12-25T00:00:00.000Z'
);

INSERT OR IGNORE INTO post_tags (post_id, tag, created_at) VALUES
  ('post_alias_bad', 'AI智能体', '2026-12-25T00:00:00.000Z'),
  ('post_alias_bad', 'AIAgent', '2026-12-25T00:00:00.000Z'),
  ('post_mismatch_bad', 'AIAgent', '2026-12-25T00:00:00.000Z'),
  ('post_orphan_bad', '唯一孤立标签甲', '2026-12-25T00:00:00.000Z'),
  ('post_orphan_bad', '唯一孤立标签乙', '2026-12-25T00:00:00.000Z');

DELETE FROM topic_stats;
INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
SELECT pt.tag, COUNT(DISTINCT pt.post_id), COUNT(DISTINCT pt.post_id) * 10, MAX(p.updated_at)
FROM post_tags pt
JOIN posts p ON p.id = pt.post_id
GROUP BY pt.tag;

UPDATE users SET posts_count = (SELECT COUNT(*) FROM posts WHERE author_id = users.id) WHERE id = 'official_trends';
`;

    const badDir = createFixtureDir({
      '0001_schema.sql': schemaWithLangAndVisibility,
      '0064_seed_trends_base.sql': baselineSeedSql,
      '0067_seed_trends_bad_taxonomy.sql': badSeedSql,
    });

    const badRes = validateTrendMigrations({
      migrationsDir: badDir,
      legacyBaselineFiles: null,
    });
    assert.equal(badRes.ok, false);
    assert.ok(
      badRes.errors.some(
        (e) =>
          e.rule === 'deprecated-topic-alias' &&
          e.postId === 'post_alias_bad' &&
          e.message.includes('AIAgent'),
      ),
      `Expected deprecated-topic-alias error, got: ${JSON.stringify(badRes.errors)}`,
    );
    assert.ok(
      badRes.errors.some(
        (e) =>
          e.rule === 'tags-json-consistency' &&
          e.postId === 'post_mismatch_bad',
      ),
      `Expected tags-json-consistency error, got: ${JSON.stringify(badRes.errors)}`,
    );
    assert.ok(
      badRes.errors.some(
        (e) =>
          e.rule === 'orphan-only-topic-post' && e.postId === 'post_orphan_bad',
      ),
      `Expected orphan-only-topic-post error, got: ${JSON.stringify(badRes.errors)}`,
    );

    // 3. Valid post-0066 migration with canonical reused pillar topic passes cleanly
    const goodSeedSql = `
INSERT OR IGNORE INTO posts (
  id, author_id, content, image_url, images_json, tags_json, visibility, language, likes_count, comments_count, created_at, updated_at
) VALUES (
  'post_good_tax',
  'official_trends',
  '规范标签测试帖' || char(10) || char(10) || '深度观察：规范标签体系有助于主题聚合。' || char(10) || char(10) || '讨论引导：你怎么看待这一趋势？' || char(10) || char(10) || '参考出处：' || char(10) || '- Example: https://example.com/good-tax',
  'https://cdn.example.com/good-tax.jpg',
  '[{"url":"https://cdn.example.com/good-tax.jpg","alt":"规范标签封面"}]',
  '["AIAgent","新细分议题"]',
  'public',
  'zh',
  0,
  0,
  '2026-12-25T00:00:00.000Z',
  '2026-12-25T00:00:00.000Z'
);

INSERT OR IGNORE INTO post_tags (post_id, tag, created_at) VALUES
  ('post_good_tax', 'AIAgent', '2026-12-25T00:00:00.000Z'),
  ('post_good_tax', '新细分议题', '2026-12-25T00:00:00.000Z');

INSERT OR IGNORE INTO trend_topics (id, post_id, news_items_json) VALUES
  ('tt_good_tax', 'post_good_tax', '[{"title":"Good Tax","url":"https://example.com/good-tax","source":"Example"}]');

DELETE FROM topic_stats;
INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
SELECT pt.tag, COUNT(DISTINCT pt.post_id), COUNT(DISTINCT pt.post_id) * 10, MAX(p.updated_at)
FROM post_tags pt
JOIN posts p ON p.id = pt.post_id
GROUP BY pt.tag;

UPDATE users SET posts_count = (SELECT COUNT(*) FROM posts WHERE author_id = users.id) WHERE id = 'official_trends';
`;

    const goodDir = createFixtureDir({
      '0001_schema.sql': schemaWithLangAndVisibility,
      '0064_seed_trends_base.sql': baselineSeedSql,
      '0067_seed_trends_good_taxonomy.sql': goodSeedSql,
    });

    const goodRes = validateTrendMigrations({
      migrationsDir: goodDir,
      legacyBaselineFiles: null,
    });
    assert.equal(
      goodRes.ok,
      true,
      `Expected valid post-0065 taxonomy fixture to pass, got: ${JSON.stringify(goodRes.errors)}`,
    );
  });

  test('DEFAULT_PROD_REFERER points to current workers.dev host and supports PROD_REFERER env & explicit overrides', async () => {
    assert.equal(
      DEFAULT_PROD_REFERER,
      'https://atd-v1-community.809740942.workers.dev/',
    );
    assert.equal(MAX_TREND_HEADLINE_LENGTH, 80);

    // Build minimal valid 1200x630 PNG header bytes
    const png1200 = Buffer.alloc(24);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(
      png1200,
      0,
    );
    png1200.writeUInt32BE(13, 8);
    png1200.write('IHDR', 12, 'ascii');
    png1200.writeUInt32BE(1200, 16);
    png1200.writeUInt32BE(630, 20);

    const observedReferers = [];
    const mockFetch = async (_url, init = {}) => {
      const headers = init.headers ?? {};
      const ref = headers.Referer ?? headers.referer;
      if (ref !== undefined) {
        observedReferers.push(ref);
      }
      return new Response(png1200, {
        status: 200,
        headers: { 'content-type': 'image/png' },
      });
    };

    const prevProdReferer = process.env.PROD_REFERER;
    try {
      delete process.env.PROD_REFERER;
      const defaultRes = await probeLiveCoverUrl(
        'https://cdn.example.com/default-ref.png',
        { fetchImpl: mockFetch, retryDelayMs: 0 },
      );
      assert.equal(defaultRes.ok, true);
      assert.equal(observedReferers.at(-1), DEFAULT_PROD_REFERER);

      process.env.PROD_REFERER = 'https://custom-env.example.com/';
      const envRes = await probeLiveCoverUrl(
        'https://cdn.example.com/env-ref.png',
        { fetchImpl: mockFetch, retryDelayMs: 0 },
      );
      assert.equal(envRes.ok, true);
      assert.equal(observedReferers.at(-1), 'https://custom-env.example.com/');

      const explicitRes = await probeLiveCoverUrl(
        'https://cdn.example.com/explicit-ref.png',
        {
          fetchImpl: mockFetch,
          retryDelayMs: 0,
          prodReferer: 'https://explicit-opt.example.com/',
        },
      );
      assert.equal(explicitRes.ok, true);
      assert.equal(
        observedReferers.at(-1),
        'https://explicit-opt.example.com/',
      );
    } finally {
      if (prevProdReferer === undefined) {
        delete process.env.PROD_REFERER;
      } else {
        process.env.PROD_REFERER = prevProdReferer;
      }
    }
  });

  test('enforces MAX_TREND_HEADLINE_LENGTH (80 chars) on first non-empty line for batches > 0064 while exempting <= 0064', () => {
    const schemaWithLangAndVisibility = `
${BASE_SCHEMA_SQL}
ALTER TABLE posts ADD COLUMN language TEXT DEFAULT 'zh';
ALTER TABLE posts ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public';
`;

    const headline80 = '测'.repeat(80);
    const headline81 = '测'.repeat(81);
    const headline83Legacy = '旧'.repeat(83);

    const makeSeedPostSql = (postId, topicId, headline, refUrl, imageUrl) => `
INSERT OR IGNORE INTO posts (
  id, author_id, content, image_url, images_json, tags_json, visibility, language, likes_count, comments_count, created_at, updated_at
) VALUES (
  '${postId}',
  'official_trends',
  char(10) || '${headline}' || char(10) || char(10) || '深度观察：聚焦核心技术演进。' || char(10) || char(10) || '讨论引导：你怎么看？' || char(10) || char(10) || '参考出处：' || char(10) || '- Example: ${refUrl}',
  '${imageUrl}',
  '[{"url":"${imageUrl}","alt":"测试封面图"}]',
  '["AIAgent"]',
  'public',
  'zh',
  0,
  0,
  '2026-12-25T00:00:00.000Z',
  '2026-12-25T00:00:00.000Z'
);
INSERT OR IGNORE INTO post_tags (post_id, tag, created_at)
VALUES ('${postId}', 'AIAgent', '2026-12-25T00:00:00.000Z');
INSERT OR IGNORE INTO trend_topics (id, post_id, news_items_json)
VALUES ('${topicId}', '${postId}', '[{"title":"News","url":"${refUrl}","source":"Example"}]');
DELETE FROM topic_stats;
INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
SELECT pt.tag, COUNT(DISTINCT pt.post_id), COUNT(DISTINCT pt.post_id) * 10, MAX(p.updated_at)
FROM post_tags pt
JOIN posts p ON p.id = pt.post_id
GROUP BY pt.tag;
UPDATE users SET posts_count = (SELECT COUNT(*) FROM posts WHERE author_id = users.id) WHERE id = 'official_trends';
`;

    // 80-char headline in batch > 0064 AND 83-char headline in legacy batch 0064 both pass
    const passDir = createFixtureDir({
      '0001_schema.sql': schemaWithLangAndVisibility,
      '0064_seed_trends_legacy.sql': makeSeedPostSql(
        'post_legacy_83',
        'tt_legacy_83',
        headline83Legacy,
        'https://example.com/legacy-83',
        'https://cdn.example.com/legacy-83.jpg',
      ),
      '0067_seed_trends_ok_80.sql': makeSeedPostSql(
        'post_ok_80',
        'tt_ok_80',
        headline80,
        'https://example.com/ok-80',
        'https://cdn.example.com/ok-80.jpg',
      ),
    });
    const passRes = validateTrendMigrations({
      migrationsDir: passDir,
      legacyBaselineFiles: null,
    });
    assert.equal(
      passRes.ok,
      true,
      `Expected 80-char headline (> 0064) and 83-char legacy headline (<= 0064) to pass, got: ${JSON.stringify(passRes.errors)}`,
    );

    // 81-char headline in batch > 0064 must fail with editorial-structure error
    const failDir = createFixtureDir({
      '0001_schema.sql': schemaWithLangAndVisibility,
      '0064_seed_trends_legacy.sql': makeSeedPostSql(
        'post_legacy_83',
        'tt_legacy_83',
        headline83Legacy,
        'https://example.com/legacy-83',
        'https://cdn.example.com/legacy-83.jpg',
      ),
      '0067_seed_trends_bad_81.sql': makeSeedPostSql(
        'post_bad_81',
        'tt_bad_81',
        headline81,
        'https://example.com/bad-81',
        'https://cdn.example.com/bad-81.jpg',
      ),
    });
    const failRes = validateTrendMigrations({
      migrationsDir: failDir,
      legacyBaselineFiles: null,
    });
    assert.equal(failRes.ok, false);
    assert.ok(
      failRes.errors.some(
        (e) =>
          e.rule === 'editorial-structure' &&
          e.postId === 'post_bad_81' &&
          e.message.includes('81') &&
          e.message.includes('80'),
      ),
      `Expected editorial-structure headline length error for 81-char title, got: ${JSON.stringify(failRes.errors)}`,
    );
  });
});

describe('0096 historical trend topic normalization and orphan cleanup', () => {
  test('0096 merges expanded aliases, removes official_trends orphan tags without altering posts.content, reconciles topic_stats, and is strictly two-pass idempotent', () => {
    const files = fs
      .readdirSync(REPO_MIGRATIONS_DIR)
      .filter((name) => name.endsWith('.sql'))
      .sort();
    const taxonomy = JSON.parse(
      fs.readFileSync(
        path.resolve(__dirname, '..', 'shared', 'topic-taxonomy.json'),
        'utf8',
      ),
    );

    const db = new DatabaseSync(':memory:');
    try {
      let contentBefore0096 = null;
      let contentAfter0096 = null;
      for (const file of files) {
        const is0096 =
          file ===
          '0096_normalize_historical_trend_topics_and_cleanup_orphans.sql';
        if (is0096) {
          contentBefore0096 = db
            .prepare('SELECT id, content FROM posts ORDER BY id')
            .all();
          db.exec(`
            INSERT OR IGNORE INTO user_followed_tags (user_id, tag, created_at)
            VALUES
              ('hist_user_1', '信息泄露', '2026-12-20T00:00:00.000Z'),
              ('hist_user_1', '数据泄露', '2026-12-21T00:00:00.000Z'),
              ('hist_user_2', 'AI基础设施', '2026-12-20T00:00:00.000Z'),
              ('hist_user_2', '隐私合规', '2026-12-20T00:00:00.000Z');
          `);
        }
        db.exec(fs.readFileSync(path.join(REPO_MIGRATIONS_DIR, file), 'utf8'));
        if (is0096) {
          contentAfter0096 = db
            .prepare('SELECT id, content FROM posts ORDER BY id')
            .all();
        }
      }

      assert.deepEqual(contentAfter0096, contentBefore0096);

      const readSnapshot = () => ({
        posts: Number(db.prepare('SELECT COUNT(*) AS c FROM posts').get().c),
        post_tags: Number(
          db.prepare('SELECT COUNT(*) AS c FROM post_tags').get().c,
        ),
        topic_stats: Number(
          db.prepare('SELECT COUNT(*) AS c FROM topic_stats').get().c,
        ),
        user_followed_tags: Number(
          db.prepare('SELECT COUNT(*) AS c FROM user_followed_tags').get().c,
        ),
      });

      const pass1 = readSnapshot();
      db.exec(
        fs.readFileSync(
          path.join(
            REPO_MIGRATIONS_DIR,
            '0096_normalize_historical_trend_topics_and_cleanup_orphans.sql',
          ),
          'utf8',
        ),
      );
      const pass2 = readSnapshot();
      assert.deepEqual(pass2, pass1);

      // Zero single-post orphan tags remain on official_trends public posts
      const orphanLinks = Number(
        db
          .prepare(
            `SELECT COUNT(*) AS c
             FROM post_tags pt
             JOIN posts p ON p.id = pt.post_id
             LEFT JOIN topic_stats ts ON ts.tag = pt.tag
             WHERE p.author_id = 'official_trends'
               AND p.visibility = 'public'
               AND COALESCE(ts.posts_count, 0) < 2`,
          )
          .get().c,
      );
      assert.equal(orphanLinks, 0);

      // Zero deprecated aliases remain in post_tags
      const aliasSet = new Set(
        Object.keys(taxonomy.aliasMap).map((a) => a.toLowerCase()),
      );
      const remainingAliases = db
        .prepare('SELECT DISTINCT tag FROM post_tags')
        .all()
        .map((r) => String(r.tag))
        .filter((t) => aliasSet.has(t.toLowerCase()));
      assert.deepEqual(remainingAliases, []);

      // Exact topic_stats reconciliation against public active post_tags
      const mismatches = db
        .prepare(
          `SELECT ts.tag, ts.posts_count AS stat_cnt,
                  (SELECT COUNT(DISTINCT pt.post_id)
                   FROM post_tags pt
                   JOIN posts p ON p.id = pt.post_id
                   JOIN users u ON u.id = p.author_id
                   WHERE pt.tag = ts.tag
                     AND p.visibility = 'public'
                     AND u.status = 'active') AS actual_cnt
           FROM topic_stats ts
           WHERE ts.posts_count != actual_cnt`,
        )
        .all();
      assert.deepEqual(mismatches, []);

      // user_followed_tags merged & deduplicated for new aliases
      const followedRows = db
        .prepare(
          `SELECT user_id, tag FROM user_followed_tags
           WHERE user_id IN ('hist_user_1', 'hist_user_2')
           ORDER BY user_id, tag`,
        )
        .all();
      assert.deepEqual(
        followedRows.map((r) => [r.user_id, r.tag]),
        [
          ['hist_user_1', '数据泄露'],
          ['hist_user_2', '基础设施'],
          ['hist_user_2', '隐私保护'],
        ],
      );
    } finally {
      db.close();
    }
  });

  test('validateTrendMigrations rejects orphan-topic-tag regressions when a cleanup_orphans migration is present', () => {
    const schemaWithVisibility = `
${BASE_SCHEMA_SQL}
ALTER TABLE posts ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public';
ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
`;

    const dir = createFixtureDir({
      '0001_schema.sql': schemaWithVisibility,
      '0038_seed_trends_a.sql': buildTrendSeedSql({
        postId: 'post_a',
        topicId: 'tt_a',
        refUrl: 'https://example.com/a',
        imageUrl: 'https://cdn.example.com/a.jpg',
        tag: 'AI安全',
      }),
      '0039_seed_trends_b.sql': `${buildTrendSeedSql({
        postId: 'post_b',
        topicId: 'tt_b',
        refUrl: 'https://example.com/b',
        imageUrl: 'https://cdn.example.com/b.jpg',
        tag: 'AI安全',
      })}
INSERT OR IGNORE INTO post_tags (post_id, tag, created_at)
VALUES ('post_b', '单帖孤立回归标签', '2026-12-24T00:00:00.000Z');
UPDATE posts SET tags_json = '["AI安全","单帖孤立回归标签"]' WHERE id = 'post_b';
DELETE FROM topic_stats;
INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
SELECT pt.tag, COUNT(DISTINCT pt.post_id), COUNT(DISTINCT pt.post_id) * 10, MAX(p.updated_at)
FROM post_tags pt JOIN posts p ON p.id = pt.post_id GROUP BY pt.tag;
`,
      '0096_normalize_historical_trend_topics_and_cleanup_orphans.sql':
        '-- no-op stub to trigger orphan-cleanup post-replay gate\nSELECT 1;',
    });

    const res = validateTrendMigrations({
      migrationsDir: dir,
      legacyBaselineFiles: null,
    });
    assert.equal(res.ok, false);
    assert.ok(
      res.errors.some(
        (e) =>
          e.rule === 'orphan-topic-tag' &&
          e.postId === 'post_b' &&
          e.message.includes('单帖孤立回归标签'),
      ),
      `Expected orphan-topic-tag error, got: ${JSON.stringify(res.errors)}`,
    );
  });
});

describe('0097 trend cover remediation and browser-like probe headers', () => {
  test('probeLiveCoverUrl sends standard desktop browser User-Agent and Accept headers instead of bot UA', async () => {
    const observedHeaders = [];
    const png1200 = makePngBytes(1200, 630);
    const mockFetch = async (_url, init) => {
      observedHeaders.push(init?.headers ?? {});
      return new Response(png1200, {
        status: 200,
        headers: { 'content-type': 'image/png' },
      });
    };

    const res = await probeLiveCoverUrl(
      'https://cdn.example.com/browser-ua.png',
      {
        fetchImpl: mockFetch,
        retryDelayMs: 0,
        checkReferer: false,
      },
    );
    assert.equal(res.ok, true);
    assert.equal(observedHeaders.length, 1);
    assert.equal(
      observedHeaders[0]['User-Agent'],
      DEFAULT_LIVE_COVER_USER_AGENT,
    );
    assert.equal(observedHeaders[0].Accept, DEFAULT_LIVE_COVER_ACCEPT);
    assert.equal(
      observedHeaders[0]['User-Agent'].includes('ATD-TrendCoverValidator'),
      false,
    );
    assert.match(observedHeaders[0]['User-Agent'], /Chrome\/\d+/);
  });

  test('validateLiveTrendCovers --files targets posts modified by non-seed cover-fix migrations', async () => {
    const dir = createFixtureDir({
      '0001_schema.sql': BASE_SCHEMA_SQL,
      '0038_seed_trends_initial.sql': buildTrendSeedSql({
        postId: 'post_fix_target',
        topicId: 'tt_fix_target',
        refUrl: 'https://example.com/fix-target',
        imageUrl: 'https://cdn.example.com/old-broken.jpg',
        tag: 'AI',
      }),
      '0097_fix_broken_and_lowres_trend_covers.sql': `
UPDATE posts
SET
  image_url = 'https://cdn.example.com/new-hd-1600.png',
  images_json = '[{"url":"https://cdn.example.com/new-hd-1600.png","alt":"修复后高清配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'post_fix_target'
  AND image_url = 'https://cdn.example.com/old-broken.jpg';
`,
    });

    const probedUrls = [];
    const png1600 = makePngBytes(1600, 900);
    const mockFetch = async (url) => {
      probedUrls.push(String(url));
      return new Response(png1600, {
        status: 200,
        headers: { 'content-type': 'image/png' },
      });
    };

    const res = await validateLiveTrendCovers({
      migrationsDir: dir,
      files: ['migrations/0097_fix_broken_and_lowres_trend_covers.sql'],
      fetchImpl: mockFetch,
      retryDelayMs: 0,
      checkReferer: false,
    });
    assert.equal(res.ok, true);
    assert.equal(res.checkedUrls, 1);
    assert.deepEqual(probedUrls, ['https://cdn.example.com/new-hd-1600.png']);
  });

  test('0097 fixes 404 cover, backfills 5 coverless 0054 posts, preserves manual edits, and is two-pass idempotent', () => {
    const files = fs
      .readdirSync(REPO_MIGRATIONS_DIR)
      .filter((name) => name.endsWith('.sql'))
      .sort();
    const fixFile = '0097_fix_broken_and_lowres_trend_covers.sql';
    assert.ok(files.includes(fixFile), `Expected ${fixFile} in migrations/`);

    const db = new DatabaseSync(':memory:');
    try {
      const manualId = 'trend_20261222_redmi_note18_promax';
      const manualUrl = 'https://cdn.example.com/manual-curated-redmi.jpg';

      for (const file of files) {
        const sql = fs.readFileSync(
          path.join(REPO_MIGRATIONS_DIR, file),
          'utf8',
        );
        if (file === fixFile) {
          // Simulate a manual edit on one targeted post before 0097 runs
          db.prepare('UPDATE posts SET image_url = ? WHERE id = ?').run(
            manualUrl,
            manualId,
          );
        }
        db.exec(sql);
      }

      const snapshotPass1 = db
        .prepare('SELECT id, image_url, images_json FROM posts ORDER BY id')
        .all();

      // Re-run 0097 to confirm strict idempotency
      db.exec(fs.readFileSync(path.join(REPO_MIGRATIONS_DIR, fixFile), 'utf8'));
      const snapshotPass2 = db
        .prepare('SELECT id, image_url, images_json FROM posts ORDER BY id')
        .all();
      assert.deepEqual(snapshotPass2, snapshotPass1);

      // Manual edit must remain untouched
      const manualRow = db
        .prepare('SELECT image_url FROM posts WHERE id = ?')
        .get(manualId);
      assert.equal(manualRow?.image_url, manualUrl);

      // 404 post must no longer point to the broken URL
      const emtechRow = db
        .prepare('SELECT image_url, images_json FROM posts WHERE id = ?')
        .get('trend_20261222_2000_emtech_predics_rcs_stealth_sim');
      assert.ok(emtechRow?.image_url?.startsWith('https://'));
      assert.equal(
        emtechRow.image_url.includes('ssbulten.com.tr/gundem/kart/33809.jpg'),
        false,
      );

      // All 5 posts emptied by 0054 must now have non-empty HTTPS covers + Chinese alt
      const five0054Ids = [
        'trend_20261222_2300_zcash_jumps_22pct_anthropic_privacy_catalyst',
        'trend_20261223_0100_keisei_oshiage_line_train_derailment_halt',
        'trend_20261223_0800_nexus_mods_warns_unofficial_gta6_pc_malware',
        'trend_20261223_1600_mainly_miles_singapore_airlines_lounge_eligibility_finder',
        'trend_20261224_0000_samsung_display_ces_2027_5200_nit_qd_oled',
      ];
      for (const id of five0054Ids) {
        const row = db
          .prepare('SELECT image_url, images_json FROM posts WHERE id = ?')
          .get(id);
        assert.ok(
          row?.image_url?.startsWith('https://'),
          `Expected ${id} to have non-empty HTTPS cover`,
        );
        const imgs = JSON.parse(row.images_json);
        assert.equal(imgs.length, 1);
        assert.equal(imgs[0].url, row.image_url);
        assert.match(imgs[0].alt, /[\u4e00-\u9fff]/);
      }
    } finally {
      db.close();
    }
  });
});

describe('user_tag_stats triggers and reconciliation gate', () => {
  test('0119 installs triggers, eliminates 0118 drift on official_trends, and is two-pass idempotent', () => {
    const files = fs
      .readdirSync(REPO_MIGRATIONS_DIR)
      .filter((name) => name.endsWith('.sql'))
      .sort();
    const triggerMigration = '0119_user_tag_stats_triggers_and_backfill.sql';
    const latestSeedMigration = '0118_seed_trends_20261227_1200.sql';
    assert.ok(
      files.includes(triggerMigration),
      `Expected ${triggerMigration} in migrations/`,
    );

    const db = new DatabaseSync(':memory:');
    try {
      for (const file of files) {
        db.exec(fs.readFileSync(path.join(REPO_MIGRATIONS_DIR, file), 'utf8'));
      }

      const officialStatsSum = db
        .prepare(
          `SELECT
             COALESCE(SUM(total_posts_count), 0) AS total_sum,
             COALESCE(SUM(public_unlisted_posts_count), 0) AS public_sum,
             MAX(last_used_at) AS max_last_used_at
           FROM user_tag_stats
           WHERE author_id = 'official_trends'`,
        )
        .get();
      const officialActual = db
        .prepare(
          `SELECT
             COUNT(*) AS total_cnt,
             SUM(CASE WHEN p.visibility IN ('public', 'unlisted') THEN 1 ELSE 0 END) AS public_cnt,
             MAX(pt.post_created_at) AS max_created_at
           FROM post_tags pt
           JOIN posts p ON p.id = pt.post_id
           WHERE p.author_id = 'official_trends'
             AND TRIM(pt.tag) != ''`,
        )
        .get();

      assert.equal(
        Number(officialStatsSum.total_sum),
        Number(officialActual.total_cnt),
      );
      assert.equal(
        Number(officialStatsSum.public_sum),
        Number(officialActual.public_cnt),
      );
      assert.equal(
        officialStatsSum.max_last_used_at,
        officialActual.max_created_at,
      );

      const snapshotPass1 = db
        .prepare(
          `SELECT author_id, tag, public_unlisted_posts_count, total_posts_count, last_used_at
           FROM user_tag_stats
           ORDER BY author_id, tag`,
        )
        .all();

      // Re-run both 0119 and 0118 twice to confirm strict idempotency
      const triggerSql = fs.readFileSync(
        path.join(REPO_MIGRATIONS_DIR, triggerMigration),
        'utf8',
      );
      const seedSql = fs.readFileSync(
        path.join(REPO_MIGRATIONS_DIR, latestSeedMigration),
        'utf8',
      );
      db.exec(triggerSql);
      db.exec(seedSql);
      db.exec(triggerSql);
      db.exec(seedSql);

      const snapshotPass2 = db
        .prepare(
          `SELECT author_id, tag, public_unlisted_posts_count, total_posts_count, last_used_at
           FROM user_tag_stats
           ORDER BY author_id, tag`,
        )
        .all();
      assert.deepEqual(snapshotPass2, snapshotPass1);

      // Verify triggers keep user_tag_stats accurate across insert, visibility toggle, and delete
      db.exec(`
        INSERT INTO posts (
          id, author_id, content, image_url, images_json, tags_json, visibility, created_at, updated_at
        ) VALUES
          ('test_uts_p1', 'official_trends', 'p1', '', '[]', '["TriggerTestTag"]', 'public', '2026-12-28T01:00:00.000Z', '2026-12-28T01:00:00.000Z'),
          ('test_uts_p2', 'official_trends', 'p2', '', '[]', '["TriggerTestTag"]', 'followers', '2026-12-28T02:00:00.000Z', '2026-12-28T02:00:00.000Z');
        INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at) VALUES
          ('test_uts_p1', 'TriggerTestTag', '2026-12-28T01:00:00.000Z'),
          ('test_uts_p2', 'TriggerTestTag', '2026-12-28T02:00:00.000Z');
      `);

      const afterInsert = db
        .prepare(
          `SELECT public_unlisted_posts_count, total_posts_count, last_used_at
           FROM user_tag_stats
           WHERE author_id = 'official_trends' AND tag = 'TriggerTestTag'`,
        )
        .get();
      assert.equal(Number(afterInsert.total_posts_count), 2);
      assert.equal(Number(afterInsert.public_unlisted_posts_count), 1);
      assert.equal(afterInsert.last_used_at, '2026-12-28T02:00:00.000Z');

      // Duplicate INSERT OR IGNORE must not double-count
      db.exec(`
        INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
        VALUES ('test_uts_p2', 'TriggerTestTag', '2026-12-28T02:00:00.000Z');
      `);
      const afterIgnore = db
        .prepare(
          `SELECT public_unlisted_posts_count, total_posts_count, last_used_at
           FROM user_tag_stats
           WHERE author_id = 'official_trends' AND tag = 'TriggerTestTag'`,
        )
        .get();
      assert.equal(Number(afterIgnore.total_posts_count), 2);
      assert.equal(Number(afterIgnore.public_unlisted_posts_count), 1);

      // Visibility update followers -> unlisted increments public_unlisted_posts_count
      db.exec(`
        UPDATE posts SET visibility = 'unlisted' WHERE id = 'test_uts_p2';
      `);
      const afterVisUp = db
        .prepare(
          `SELECT public_unlisted_posts_count, total_posts_count
           FROM user_tag_stats
           WHERE author_id = 'official_trends' AND tag = 'TriggerTestTag'`,
        )
        .get();
      assert.equal(Number(afterVisUp.total_posts_count), 2);
      assert.equal(Number(afterVisUp.public_unlisted_posts_count), 2);

      // Deleting newer post rolls back last_used_at and decrements counts
      db.exec(`
        DELETE FROM post_tags WHERE post_id = 'test_uts_p2';
        DELETE FROM posts WHERE id = 'test_uts_p2';
      `);
      const afterDeleteNewer = db
        .prepare(
          `SELECT public_unlisted_posts_count, total_posts_count, last_used_at
           FROM user_tag_stats
           WHERE author_id = 'official_trends' AND tag = 'TriggerTestTag'`,
        )
        .get();
      assert.equal(Number(afterDeleteNewer.total_posts_count), 1);
      assert.equal(Number(afterDeleteNewer.public_unlisted_posts_count), 1);
      assert.equal(afterDeleteNewer.last_used_at, '2026-12-28T01:00:00.000Z');

      // Deleting last post prunes user_tag_stats row
      db.exec(`
        DELETE FROM post_tags WHERE post_id = 'test_uts_p1';
        DELETE FROM posts WHERE id = 'test_uts_p1';
      `);
      const afterDeleteAll = db
        .prepare(
          `SELECT total_posts_count
           FROM user_tag_stats
           WHERE author_id = 'official_trends' AND tag = 'TriggerTestTag'`,
        )
        .get();
      assert.equal(afterDeleteAll, undefined);
    } finally {
      db.close();
    }
  });

  test('new trend seed migration without manual user_tag_stats SQL passes via triggers and two-pass idempotency', () => {
    const schemaWithUserTagStats = `
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  posts_count INTEGER NOT NULL DEFAULT 0
);
INSERT INTO users (id, posts_count) VALUES ('official_trends', 0);

CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  content TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '',
  images_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  visibility TEXT NOT NULL DEFAULT 'public',
  likes_count INTEGER NOT NULL DEFAULT 0,
  comments_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE post_tags (
  post_id TEXT NOT NULL,
  tag TEXT NOT NULL,
  post_created_at TEXT NOT NULL,
  PRIMARY KEY (post_id, tag)
);

CREATE TABLE topic_stats (
  tag TEXT PRIMARY KEY,
  posts_count INTEGER NOT NULL DEFAULT 0,
  heat_score INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
);

CREATE TABLE trend_topics (
  id TEXT PRIMARY KEY,
  post_id TEXT,
  news_items_json TEXT NOT NULL DEFAULT '[]'
);
`;
    const migration0117 = fs.readFileSync(
      path.join(REPO_MIGRATIONS_DIR, '0117_user_tag_stats.sql'),
      'utf8',
    );
    const migration0119 = fs.readFileSync(
      path.join(
        REPO_MIGRATIONS_DIR,
        '0119_user_tag_stats_triggers_and_backfill.sql',
      ),
      'utf8',
    );
    const futureSeedSql = `
INSERT OR IGNORE INTO posts (
  id, author_id, content, image_url, images_json, tags_json, visibility, likes_count, comments_count, created_at, updated_at
) VALUES (
  'trend_future_auto_sync_1',
  'official_trends',
  '未来热点自动同步测试' || char(10) || char(10) || '参考出处：' || char(10) || '- Example: https://example.com/future-sync-1',
  'https://cdn.example.com/future-sync-1-1600x900.jpg',
  '[{"url":"https://cdn.example.com/future-sync-1-1600x900.jpg","alt":"未来热点配图"}]',
  '["AI安全"]',
  'public',
  0,
  0,
  '2026-12-27T18:00:00.000Z',
  '2026-12-27T18:00:00.000Z'
);

INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
VALUES ('trend_future_auto_sync_1', 'AI安全', '2026-12-27T18:00:00.000Z');

INSERT OR IGNORE INTO trend_topics (id, post_id, news_items_json)
VALUES ('tt_future_auto_sync_1', 'trend_future_auto_sync_1', '[{"title":"Future","url":"https://example.com/future-sync-1","source":"Example"}]');

DELETE FROM topic_stats;
INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
SELECT pt.tag, COUNT(DISTINCT pt.post_id), COUNT(DISTINCT pt.post_id) * 10, MAX(p.updated_at)
FROM post_tags pt
JOIN posts p ON p.id = pt.post_id
GROUP BY pt.tag;

UPDATE users SET posts_count = (SELECT COUNT(*) FROM posts WHERE author_id = users.id) WHERE id = 'official_trends';
`;

    const dir = createFixtureDir({
      '0001_schema.sql': schemaWithUserTagStats,
      '0117_user_tag_stats.sql': migration0117,
      '0119_user_tag_stats_triggers_and_backfill.sql': migration0119,
      '0120_seed_trends_20261227_1800.sql': futureSeedSql,
    });

    const result = validateTrendMigrations({
      migrationsDir: dir,
      legacyBaselinePrefix: 0,
      languageRequiredAfterPrefix: 9999,
      taxonomyRequiredAfterPrefix: 9999,
      strictTrendContentAfterPrefix: 9999,
    });
    assert.equal(result.ok, true, JSON.stringify(result.errors, null, 2));
  });

  test('user-tag-stats-reconciliation blocks missing triggers and tampered counts or timestamps', () => {
    const schemaWithUserTagStats = `
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  posts_count INTEGER NOT NULL DEFAULT 0
);
INSERT INTO users (id, posts_count) VALUES ('official_trends', 0);

CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  content TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '',
  images_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  visibility TEXT NOT NULL DEFAULT 'public',
  likes_count INTEGER NOT NULL DEFAULT 0,
  comments_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE post_tags (
  post_id TEXT NOT NULL,
  tag TEXT NOT NULL,
  post_created_at TEXT NOT NULL,
  PRIMARY KEY (post_id, tag)
);

CREATE TABLE topic_stats (
  tag TEXT PRIMARY KEY,
  posts_count INTEGER NOT NULL DEFAULT 0,
  heat_score INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
);

CREATE TABLE trend_topics (
  id TEXT PRIMARY KEY,
  post_id TEXT,
  news_items_json TEXT NOT NULL DEFAULT '[]'
);
`;
    const migration0117 = fs.readFileSync(
      path.join(REPO_MIGRATIONS_DIR, '0117_user_tag_stats.sql'),
      'utf8',
    );
    const migration0119 = fs.readFileSync(
      path.join(
        REPO_MIGRATIONS_DIR,
        '0119_user_tag_stats_triggers_and_backfill.sql',
      ),
      'utf8',
    );
    const seedWithoutUserTagStats = `
INSERT OR IGNORE INTO posts (
  id, author_id, content, image_url, images_json, tags_json, visibility, likes_count, comments_count, created_at, updated_at
) VALUES (
  'trend_drift_test_1',
  'official_trends',
  '漂移拦截测试' || char(10) || char(10) || '参考出处：' || char(10) || '- Example: https://example.com/drift-1',
  'https://cdn.example.com/drift-1-1600x900.jpg',
  '[{"url":"https://cdn.example.com/drift-1-1600x900.jpg","alt":"漂移拦截配图"}]',
  '["漂移标签"]',
  'public',
  0,
  0,
  '2026-12-27T18:00:00.000Z',
  '2026-12-27T18:00:00.000Z'
);

INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
VALUES ('trend_drift_test_1', '漂移标签', '2026-12-27T18:00:00.000Z');

INSERT OR IGNORE INTO trend_topics (id, post_id, news_items_json)
VALUES ('tt_drift_test_1', 'trend_drift_test_1', '[{"title":"Drift","url":"https://example.com/drift-1","source":"Example"}]');

DELETE FROM topic_stats;
INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
SELECT pt.tag, COUNT(DISTINCT pt.post_id), COUNT(DISTINCT pt.post_id) * 10, MAX(p.updated_at)
FROM post_tags pt
JOIN posts p ON p.id = pt.post_id
GROUP BY pt.tag;

UPDATE users SET posts_count = (SELECT COUNT(*) FROM posts WHERE author_id = users.id) WHERE id = 'official_trends';
`;

    // Case 1: Missing trigger migration causes drift on new seed batch
    const dirMissingTrigger = createFixtureDir({
      '0001_schema.sql': schemaWithUserTagStats,
      '0117_user_tag_stats.sql': migration0117,
      '0118_seed_trends_20261227_1200.sql': seedWithoutUserTagStats,
    });
    const missingTriggerRes = validateTrendMigrations({
      migrationsDir: dirMissingTrigger,
      legacyBaselinePrefix: 120,
      languageRequiredAfterPrefix: 9999,
      taxonomyRequiredAfterPrefix: 9999,
    });
    assert.equal(missingTriggerRes.ok, false);
    assert.ok(
      missingTriggerRes.errors.some(
        (e) =>
          e.rule === 'user-tag-stats-reconciliation' &&
          e.message.includes('漂移标签'),
      ),
      `Expected user-tag-stats-reconciliation error, got: ${JSON.stringify(missingTriggerRes.errors)}`,
    );

    // Case 2: Tampered count and last_used_at in user_tag_stats is caught
    const dirTampered = createFixtureDir({
      '0001_schema.sql': schemaWithUserTagStats,
      '0117_user_tag_stats.sql': migration0117,
      '0119_user_tag_stats_triggers_and_backfill.sql': migration0119,
      '0120_seed_trends_20261227_1800.sql': seedWithoutUserTagStats,
      '0121_tamper_user_tag_stats.sql': `
UPDATE user_tag_stats
SET total_posts_count = total_posts_count + 1,
    last_used_at = '2026-12-20T00:00:00.000Z'
WHERE author_id = 'official_trends' AND tag = '漂移标签';
`,
    });
    const tamperedRes = validateTrendMigrations({
      migrationsDir: dirTampered,
      legacyBaselinePrefix: 121,
      languageRequiredAfterPrefix: 9999,
      taxonomyRequiredAfterPrefix: 9999,
    });
    assert.equal(tamperedRes.ok, false);
    assert.ok(
      tamperedRes.errors.some(
        (e) =>
          e.rule === 'user-tag-stats-reconciliation' &&
          e.message.includes('漂移标签') &&
          e.message.includes('2026-12-20T00:00:00.000Z'),
      ),
      `Expected user-tag-stats-reconciliation error for tampered stats, got: ${JSON.stringify(tamperedRes.errors)}`,
    );
  });
});

describe('post_links triggers and reconciliation gate', () => {
  test('0133 installs triggers, backfills 0128/0129/0132 drift to 100% coverage, supports search queries, and is two-pass idempotent', () => {
    const files = fs
      .readdirSync(REPO_MIGRATIONS_DIR)
      .filter((name) => name.endsWith('.sql'))
      .sort();
    const triggerMigration = '0133_post_links_triggers_and_backfill.sql';
    const latestSeedMigration = '0132_seed_trends_20261228_1200.sql';
    assert.ok(
      files.includes(triggerMigration),
      `Expected ${triggerMigration} in migrations/`,
    );

    const db = new DatabaseSync(':memory:');
    try {
      for (const file of files) {
        db.exec(fs.readFileSync(path.join(REPO_MIGRATIONS_DIR, file), 'utf8'));
      }

      const linkPostsCount = Number(
        db
          .prepare(
            `SELECT COUNT(*) AS c
             FROM posts
             WHERE lower(content) LIKE '%http://%'
                OR lower(content) LIKE '%https://%'`,
          )
          .get().c,
      );
      const hasLinkCount = Number(
        db
          .prepare(
            `SELECT COUNT(*) AS c
             FROM posts p
             WHERE p.id IN (SELECT post_id FROM post_links)`,
          )
          .get().c,
      );
      const excludeLinkFalsePositives = Number(
        db
          .prepare(
            `SELECT COUNT(*) AS c
             FROM posts p
             WHERE (lower(p.content) LIKE '%http://%' OR lower(p.content) LIKE '%https://%')
               AND NOT EXISTS (SELECT 1 FROM post_links pl WHERE pl.post_id = p.id)`,
          )
          .get().c,
      );
      const emptyDomainReversedCount = Number(
        db
          .prepare(
            `SELECT COUNT(*) AS c
             FROM post_links
             WHERE domain_lower = '' OR domain_reversed = ''`,
          )
          .get().c,
      );
      const orphanPostLinksCount = Number(
        db
          .prepare(
            `SELECT COUNT(*) AS c
             FROM post_links pl
             WHERE NOT EXISTS (SELECT 1 FROM posts p WHERE p.id = pl.post_id)`,
          )
          .get().c,
      );

      assert.ok(
        linkPostsCount >= 745,
        `Expected >= 745 link-bearing posts, got ${linkPostsCount}`,
      );
      assert.equal(hasLinkCount, linkPostsCount);
      assert.equal(excludeLinkFalsePositives, 0);
      assert.equal(emptyDomainReversedCount, 0);
      assert.equal(orphanPostLinksCount, 0);

      // Verify domain: search query hits backfilled 0128/0129/0132 posts via domain_reversed
      const itmediaMatches = db
        .prepare(
          `SELECT id FROM posts
           WHERE id IN (
             SELECT post_id FROM post_links WHERE domain_reversed = 'jp.co.itmedia'
             UNION
             SELECT post_id FROM post_links WHERE domain_reversed >= 'jp.co.itmedia.' AND domain_reversed < 'jp.co.itmedia/'
           )`,
        )
        .all();
      assert.ok(
        itmediaMatches.some(
          (r) =>
            r.id ===
            'trend_20261228_0000_benesse_unauthorized_access_digital_services_suspended',
        ),
        'Expected domain:itmedia.co.jp search to match backfilled 0128 post',
      );

      // Snapshot post_links and verify strict two-pass idempotency of 0133 + 0132
      const snapshotPass1 = db
        .prepare(
          `SELECT post_id, domain_lower, domain_reversed, url
           FROM post_links
           ORDER BY post_id, url`,
        )
        .all();

      const triggerSql = fs.readFileSync(
        path.join(REPO_MIGRATIONS_DIR, triggerMigration),
        'utf8',
      );
      const seedSql = fs.readFileSync(
        path.join(REPO_MIGRATIONS_DIR, latestSeedMigration),
        'utf8',
      );
      db.exec(triggerSql);
      db.exec(seedSql);
      db.exec(triggerSql);
      db.exec(seedSql);

      const snapshotPass2 = db
        .prepare(
          `SELECT post_id, domain_lower, domain_reversed, url
           FROM post_links
           ORDER BY post_id, url`,
        )
        .all();
      assert.deepEqual(snapshotPass2, snapshotPass1);

      // Verify trg_post_links_ai: multi-URL, subdomain reversal, fullwidth punctuation, and pure-text skip
      db.exec(`
        INSERT INTO posts (
          id, author_id, content, image_url, images_json, tags_json, visibility, created_at, updated_at
        ) VALUES
          (
            'test_pl_plain',
            'official_trends',
            '纯文字讨论，没有任何外链。',
            '', '[]', '[]', 'public',
            '2026-12-28T13:00:00.000Z', '2026-12-28T13:00:00.000Z'
          ),
          (
            'test_pl_multi',
            'official_trends',
            '参考报道：https://sub.news.example.com/story/1，以及（http://blog.org.uk/post?id=2）和 https://sub.news.example.com/story/1。',
            '', '[]', '[]', 'public',
            '2026-12-28T13:01:00.000Z', '2026-12-28T13:01:00.000Z'
          ),
          (
            'test_pl_cap',
            'official_trends',
            'https://a1.example.com/1 https://a2.example.com/2 https://a3.example.com/3 https://a4.example.com/4 https://a5.example.com/5 https://a6.example.com/6 https://a7.example.com/7 https://a8.example.com/8 https://a9.example.com/9 https://a10.example.com/10',
            '', '[]', '[]', 'public',
            '2026-12-28T13:02:00.000Z', '2026-12-28T13:02:00.000Z'
          );
      `);

      const plainRows = db
        .prepare('SELECT * FROM post_links WHERE post_id = ?')
        .all('test_pl_plain');
      assert.equal(plainRows.length, 0);

      const multiRows = db
        .prepare(
          'SELECT domain_lower, domain_reversed, url FROM post_links WHERE post_id = ? ORDER BY url',
        )
        .all('test_pl_multi')
        .map((r) => ({ ...r }));
      assert.deepEqual(multiRows, [
        {
          domain_lower: 'blog.org.uk',
          domain_reversed: 'uk.org.blog',
          url: 'http://blog.org.uk/post?id=2',
        },
        {
          domain_lower: 'sub.news.example.com',
          domain_reversed: 'com.example.news.sub',
          url: 'https://sub.news.example.com/story/1',
        },
      ]);

      const capRows = db
        .prepare('SELECT url FROM post_links WHERE post_id = ?')
        .all('test_pl_cap');
      assert.equal(capRows.length, 8);

      // Verify trg_post_links_au: updating content replaces old links
      db.exec(`
        UPDATE posts
        SET content = '更新出处：https://docs.reuters.com/tech/new-item'
        WHERE id = 'test_pl_multi';
      `);
      const afterUpdateRows = db
        .prepare(
          'SELECT domain_lower, domain_reversed, url FROM post_links WHERE post_id = ?',
        )
        .all('test_pl_multi')
        .map((r) => ({ ...r }));
      assert.deepEqual(afterUpdateRows, [
        {
          domain_lower: 'docs.reuters.com',
          domain_reversed: 'com.reuters.docs',
          url: 'https://docs.reuters.com/tech/new-item',
        },
      ]);

      // Verify trg_post_links_au: removing all links clears post_links
      db.exec(`
        UPDATE posts
        SET content = '已移除所有外部链接'
        WHERE id = 'test_pl_multi';
      `);
      const afterClearRows = db
        .prepare('SELECT * FROM post_links WHERE post_id = ?')
        .all('test_pl_multi');
      assert.equal(afterClearRows.length, 0);

      // Verify trg_post_links_ad: deleting post removes post_links rows
      db.exec(`DELETE FROM posts WHERE id = 'test_pl_cap';`);
      const afterDeleteRows = db
        .prepare('SELECT * FROM post_links WHERE post_id = ?')
        .all('test_pl_cap');
      assert.equal(afterDeleteRows.length, 0);
    } finally {
      db.close();
    }
  });

  test('new trend seed migration without manual post_links SQL passes via triggers and two-pass idempotency', () => {
    const baseSchema = `
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  posts_count INTEGER NOT NULL DEFAULT 0
);
INSERT INTO users (id, posts_count) VALUES ('official_trends', 0);

CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  content TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '',
  images_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  visibility TEXT NOT NULL DEFAULT 'public',
  likes_count INTEGER NOT NULL DEFAULT 0,
  comments_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE post_tags (
  post_id TEXT NOT NULL,
  tag TEXT NOT NULL,
  post_created_at TEXT NOT NULL,
  PRIMARY KEY (post_id, tag)
);

CREATE TABLE topic_stats (
  tag TEXT PRIMARY KEY,
  posts_count INTEGER NOT NULL DEFAULT 0,
  heat_score INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
);

CREATE TABLE trend_topics (
  id TEXT PRIMARY KEY,
  post_id TEXT,
  news_items_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE user_saved_searches (
  id TEXT PRIMARY KEY
);
`;
    const migration0126 = fs.readFileSync(
      path.join(
        REPO_MIGRATIONS_DIR,
        '0126_post_links_and_media_search_index.sql',
      ),
      'utf8',
    );
    const migration0130 = fs.readFileSync(
      path.join(REPO_MIGRATIONS_DIR, '0130_post_links_domain_reversed.sql'),
      'utf8',
    );
    const migration0133 = fs.readFileSync(
      path.join(
        REPO_MIGRATIONS_DIR,
        '0133_post_links_triggers_and_backfill.sql',
      ),
      'utf8',
    );
    const futureSeedSql = `
INSERT OR IGNORE INTO posts (
  id, author_id, content, image_url, images_json, tags_json, visibility, likes_count, comments_count, created_at, updated_at
) VALUES (
  'trend_future_post_links_1',
  'official_trends',
  '未来热点外链自动同步测试' || char(10) || char(10) || '参考出处：' || char(10) || '- Reuters: https://www.reuters.com/technology/future-link-1',
  'https://cdn.example.com/future-link-1-1600x900.jpg',
  '[{"url":"https://cdn.example.com/future-link-1-1600x900.jpg","alt":"未来热点外链配图"}]',
  '["AI安全"]',
  'public',
  0,
  0,
  '2026-12-28T18:00:00.000Z',
  '2026-12-28T18:00:00.000Z'
);

INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
VALUES ('trend_future_post_links_1', 'AI安全', '2026-12-28T18:00:00.000Z');

INSERT OR IGNORE INTO trend_topics (id, post_id, news_items_json)
VALUES ('tt_future_post_links_1', 'trend_future_post_links_1', '[{"title":"Future","url":"https://www.reuters.com/technology/future-link-1","source":"Reuters"}]');

DELETE FROM topic_stats;
INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
SELECT pt.tag, COUNT(DISTINCT pt.post_id), COUNT(DISTINCT pt.post_id) * 10, MAX(p.updated_at)
FROM post_tags pt
JOIN posts p ON p.id = pt.post_id
GROUP BY pt.tag;

UPDATE users SET posts_count = (SELECT COUNT(*) FROM posts WHERE author_id = users.id) WHERE id = 'official_trends';
`;

    const dir = createFixtureDir({
      '0001_schema.sql': baseSchema,
      '0126_post_links_and_media_search_index.sql': migration0126,
      '0130_post_links_domain_reversed.sql': migration0130,
      '0133_post_links_triggers_and_backfill.sql': migration0133,
      '0134_seed_trends_20261228_1800.sql': futureSeedSql,
    });

    const result = validateTrendMigrations({
      migrationsDir: dir,
      legacyBaselinePrefix: 0,
      languageRequiredAfterPrefix: 9999,
      taxonomyRequiredAfterPrefix: 9999,
      strictTrendContentAfterPrefix: 9999,
    });
    assert.equal(result.ok, true, JSON.stringify(result.errors, null, 2));
  });

  test('post-links-reconciliation blocks missing post_links, empty/wrong domain_reversed, and orphan post_id', () => {
    const baseSchema = `
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  posts_count INTEGER NOT NULL DEFAULT 0
);
INSERT INTO users (id, posts_count) VALUES ('official_trends', 0);

CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  content TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '',
  images_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  visibility TEXT NOT NULL DEFAULT 'public',
  likes_count INTEGER NOT NULL DEFAULT 0,
  comments_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE post_tags (
  post_id TEXT NOT NULL,
  tag TEXT NOT NULL,
  post_created_at TEXT NOT NULL,
  PRIMARY KEY (post_id, tag)
);

CREATE TABLE topic_stats (
  tag TEXT PRIMARY KEY,
  posts_count INTEGER NOT NULL DEFAULT 0,
  heat_score INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
);

CREATE TABLE trend_topics (
  id TEXT PRIMARY KEY,
  post_id TEXT,
  news_items_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE user_saved_searches (
  id TEXT PRIMARY KEY
);
`;
    const migration0126 = fs.readFileSync(
      path.join(
        REPO_MIGRATIONS_DIR,
        '0126_post_links_and_media_search_index.sql',
      ),
      'utf8',
    );
    const migration0130 = fs.readFileSync(
      path.join(REPO_MIGRATIONS_DIR, '0130_post_links_domain_reversed.sql'),
      'utf8',
    );
    const migration0133 = fs.readFileSync(
      path.join(
        REPO_MIGRATIONS_DIR,
        '0133_post_links_triggers_and_backfill.sql',
      ),
      'utf8',
    );
    const seedSql = `
INSERT OR IGNORE INTO posts (
  id, author_id, content, image_url, images_json, tags_json, visibility, likes_count, comments_count, created_at, updated_at
) VALUES (
  'trend_pl_gate_1',
  'official_trends',
  '门禁拦截测试' || char(10) || char(10) || '参考出处：' || char(10) || '- Example: https://sub.example.com/gate-1',
  'https://cdn.example.com/gate-1-1600x900.jpg',
  '[{"url":"https://cdn.example.com/gate-1-1600x900.jpg","alt":"门禁拦截配图"}]',
  '["AI安全"]',
  'public',
  0,
  0,
  '2026-12-28T18:00:00.000Z',
  '2026-12-28T18:00:00.000Z'
);

INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
VALUES ('trend_pl_gate_1', 'AI安全', '2026-12-28T18:00:00.000Z');

INSERT OR IGNORE INTO trend_topics (id, post_id, news_items_json)
VALUES ('tt_pl_gate_1', 'trend_pl_gate_1', '[{"title":"Gate","url":"https://sub.example.com/gate-1","source":"Example"}]');

DELETE FROM topic_stats;
INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
SELECT pt.tag, COUNT(DISTINCT pt.post_id), COUNT(DISTINCT pt.post_id) * 10, MAX(p.updated_at)
FROM post_tags pt
JOIN posts p ON p.id = pt.post_id
GROUP BY pt.tag;

UPDATE users SET posts_count = (SELECT COUNT(*) FROM posts WHERE author_id = users.id) WHERE id = 'official_trends';
`;

    // Case 1: Missing post_links row (deleted after seed)
    const dirDeleted = createFixtureDir({
      '0001_schema.sql': baseSchema,
      '0126_post_links_and_media_search_index.sql': migration0126,
      '0130_post_links_domain_reversed.sql': migration0130,
      '0133_post_links_triggers_and_backfill.sql': migration0133,
      '0134_seed_trends_20261228_1800.sql': seedSql,
      '0135_delete_post_links.sql':
        "DELETE FROM post_links WHERE post_id = 'trend_pl_gate_1';",
    });
    const deletedRes = validateTrendMigrations({
      migrationsDir: dirDeleted,
      legacyBaselinePrefix: 0,
      languageRequiredAfterPrefix: 9999,
      taxonomyRequiredAfterPrefix: 9999,
      strictTrendContentAfterPrefix: 9999,
    });
    assert.equal(deletedRes.ok, false);
    assert.ok(
      deletedRes.errors.some(
        (e) =>
          e.rule === 'post-links-reconciliation' &&
          e.postId === 'trend_pl_gate_1',
      ),
      `Expected post-links-reconciliation error for missing post_links, got: ${JSON.stringify(deletedRes.errors)}`,
    );

    // Case 2: Empty domain_reversed and orphan post_id
    const dirCorrupted = createFixtureDir({
      '0001_schema.sql': baseSchema,
      '0126_post_links_and_media_search_index.sql': migration0126,
      '0130_post_links_domain_reversed.sql': migration0130,
      '0133_post_links_triggers_and_backfill.sql': migration0133,
      '0134_seed_trends_20261228_1800.sql': seedSql,
      '0135_corrupt_post_links.sql': `
UPDATE post_links SET domain_reversed = '' WHERE post_id = 'trend_pl_gate_1';
INSERT INTO post_links (post_id, domain_lower, domain_reversed, url)
VALUES ('ghost_deleted_post', 'example.com', 'com.example', 'https://example.com/orphan');
`,
    });
    const corruptedRes = validateTrendMigrations({
      migrationsDir: dirCorrupted,
      legacyBaselinePrefix: 0,
      languageRequiredAfterPrefix: 9999,
      taxonomyRequiredAfterPrefix: 9999,
      strictTrendContentAfterPrefix: 9999,
    });
    assert.equal(corruptedRes.ok, false);
    assert.ok(
      corruptedRes.errors.some(
        (e) =>
          e.rule === 'post-links-reconciliation' &&
          e.postId === 'trend_pl_gate_1' &&
          e.message.includes('domain_reversed'),
      ),
      `Expected domain_reversed error, got: ${JSON.stringify(corruptedRes.errors)}`,
    );
    assert.ok(
      corruptedRes.errors.some(
        (e) =>
          e.rule === 'post-links-reconciliation' &&
          e.postId === 'ghost_deleted_post' &&
          e.message.includes('Orphan'),
      ),
      `Expected orphan post_id error, got: ${JSON.stringify(corruptedRes.errors)}`,
    );
  });
});

describe('0145 historical non-pillar topic consolidation, 0146 Cajamar 406 cover fix, and canonical pillar CI gate', () => {
  test('0145 consolidates all 104 non-pillar topics, eliminates zero-pillar official_trends posts without touching posts.content, and is strictly two-pass idempotent', () => {
    const files = fs
      .readdirSync(REPO_MIGRATIONS_DIR)
      .filter((name) => name.endsWith('.sql'))
      .sort();
    const taxonomy = JSON.parse(
      fs.readFileSync(
        path.resolve(__dirname, '..', 'shared', 'topic-taxonomy.json'),
        'utf8',
      ),
    );
    const pillarSet = new Set(taxonomy.pillarTopics);

    const db = new DatabaseSync(':memory:');
    try {
      let contentBefore0145 = null;
      let contentAfter0145 = null;
      for (const file of files) {
        const is0145 =
          file === '0145_consolidate_historical_non_pillar_topics.sql';
        if (is0145) {
          contentBefore0145 = db
            .prepare('SELECT id, content FROM posts ORDER BY id')
            .all();
          db.exec(`
            INSERT OR IGNORE INTO user_followed_tags (user_id, tag, created_at)
            VALUES
              ('cons_user_1', '数据中心', '2026-12-20T00:00:00.000Z'),
              ('cons_user_1', 'AI算力', '2026-12-21T00:00:00.000Z'),
              ('cons_user_2', '沙丘3', '2026-12-20T00:00:00.000Z'),
              ('cons_user_2', '迪士尼', '2026-12-20T00:00:00.000Z');
          `);
        }
        db.exec(fs.readFileSync(path.join(REPO_MIGRATIONS_DIR, file), 'utf8'));
        if (is0145) {
          contentAfter0145 = db
            .prepare('SELECT id, content FROM posts ORDER BY id')
            .all();
        }
      }

      assert.deepEqual(contentAfter0145, contentBefore0145);

      const readSnapshot = () => ({
        posts: Number(db.prepare('SELECT COUNT(*) AS c FROM posts').get().c),
        post_tags: Number(
          db.prepare('SELECT COUNT(*) AS c FROM post_tags').get().c,
        ),
        topic_stats: db
          .prepare(
            'SELECT tag, posts_count, heat_score, updated_at FROM topic_stats ORDER BY tag',
          )
          .all(),
        user_tag_stats: db
          .prepare(
            'SELECT author_id, tag, public_unlisted_posts_count, total_posts_count, last_used_at FROM user_tag_stats ORDER BY author_id, tag',
          )
          .all(),
        user_followed_tags: db
          .prepare(
            'SELECT user_id, tag, created_at FROM user_followed_tags ORDER BY user_id, tag',
          )
          .all(),
      });

      const pass1 = readSnapshot();
      const nonPillarStats = pass1.topic_stats.filter(
        (row) => !pillarSet.has(row.tag),
      );
      assert.equal(
        nonPillarStats.length,
        0,
        `Expected 0 non-pillar topic_stats rows, got: ${JSON.stringify(nonPillarStats)}`,
      );

      const publicTrendPosts = db
        .prepare(
          `SELECT id, tags_json FROM posts WHERE author_id = 'official_trends' AND visibility = 'public'`,
        )
        .all();
      const zeroPillarPosts = publicTrendPosts.filter((row) => {
        const tags = JSON.parse(row.tags_json || '[]');
        return !tags.some((t) => pillarSet.has(t));
      });
      assert.equal(
        zeroPillarPosts.length,
        0,
        `Expected 0 zero-pillar official_trends posts, got: ${JSON.stringify(zeroPillarPosts)}`,
      );

      // Verify user_followed_tags consolidation preserved earliest created_at on conflict
      const consUser1Row = db
        .prepare(
          `SELECT created_at FROM user_followed_tags WHERE user_id = 'cons_user_1' AND tag = 'AI算力'`,
        )
        .get();
      assert.equal(consUser1Row?.created_at, '2026-12-21T00:00:00.000Z');
      const consUser2Tags = db
        .prepare(
          `SELECT tag FROM user_followed_tags WHERE user_id = 'cons_user_2' ORDER BY tag`,
        )
        .all()
        .map((r) => r.tag);
      assert.deepEqual(consUser2Tags, ['影视工业', '流媒体']);

      // Re-run 0145 a second time to assert strict two-pass idempotency
      db.exec(
        fs.readFileSync(
          path.join(
            REPO_MIGRATIONS_DIR,
            '0145_consolidate_historical_non_pillar_topics.sql',
          ),
          'utf8',
        ),
      );
      const pass2 = readSnapshot();
      assert.deepEqual(pass2, pass1);
    } finally {
      db.close();
    }
  });

  test('0146 replaces the HTTP 406 Cajamar cover, preserves alt and manual edits, and is two-pass idempotent', () => {
    const files = fs
      .readdirSync(REPO_MIGRATIONS_DIR)
      .filter((name) => name.endsWith('.sql'))
      .sort();
    const sql0146 = fs.readFileSync(
      path.join(REPO_MIGRATIONS_DIR, '0146_fix_cajamar_406_trend_covers.sql'),
      'utf8',
    );
    const db = new DatabaseSync(':memory:');
    try {
      for (const file of files) {
        db.exec(fs.readFileSync(path.join(REPO_MIGRATIONS_DIR, file), 'utf8'));
      }
      const post1 = db
        .prepare(
          `SELECT image_url, images_json, updated_at FROM posts WHERE id = 'trend_20261222_2000_cajamar_bank_security_incident'`,
        )
        .get();
      assert.equal(
        post1.image_url,
        'https://www.bcc.es/frontend/img/inicial/facebook/dispositivos-nueva-web.jpg',
      );
      const imgs = JSON.parse(post1.images_json);
      assert.equal(imgs.length, 1);
      assert.equal(imgs[0].url, post1.image_url);
      assert.equal(
        imgs[0].alt,
        '西班牙 Cajamar 银行集团确认遭遇网络安全事件：紧急启动隔离协议并上报监管，核心账户未受波及相关配图',
      );

      // Pass 2 idempotency
      db.exec(sql0146);
      const post2 = db
        .prepare(
          `SELECT image_url, images_json, updated_at FROM posts WHERE id = 'trend_20261222_2000_cajamar_bank_security_incident'`,
        )
        .get();
      assert.deepEqual(post2, post1);

      // Manual edit guard: changing image_url should NOT be overwritten by 0146
      db.exec(`
        UPDATE posts
        SET image_url = 'https://cdn.example.com/manual-override.jpg'
        WHERE id = 'trend_20261222_2000_cajamar_bank_security_incident';
      `);
      db.exec(sql0146);
      const postManual = db
        .prepare(
          `SELECT image_url FROM posts WHERE id = 'trend_20261222_2000_cajamar_bank_security_incident'`,
        )
        .get();
      assert.equal(
        postManual.image_url,
        'https://cdn.example.com/manual-override.jpg',
      );
    } finally {
      db.close();
    }
  });

  test('validateTrendMigrations rejects public official_trends posts with zero canonical pillar topics', () => {
    const baseSql = `
${BASE_SCHEMA_SQL}
ALTER TABLE posts ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public';
ALTER TABLE posts ADD COLUMN language TEXT NOT NULL DEFAULT 'zh';
`;
    const nonPillarSeed1 = buildTrendSeedSql({
      postId: 'trend_no_pillar_1',
      topicId: 'tt_no_pillar_1',
      refUrl: 'https://example.com/no-pillar-1',
      imageUrl: 'https://cdn.example.com/no-pillar-1-1600x900.jpg',
      imagesJson:
        '[{"url":"https://cdn.example.com/no-pillar-1-1600x900.jpg","alt":"无核心支柱测试图一"}]',
      tag: '临时冷门话题',
    });
    const nonPillarSeed2 = buildTrendSeedSql({
      postId: 'trend_no_pillar_2',
      topicId: 'tt_no_pillar_2',
      refUrl: 'https://example.com/no-pillar-2',
      imageUrl: 'https://cdn.example.com/no-pillar-2-1600x900.jpg',
      imagesJson:
        '[{"url":"https://cdn.example.com/no-pillar-2-1600x900.jpg","alt":"无核心支柱测试图二"}]',
      tag: '临时冷门话题',
    });

    const badDir = createFixtureDir({
      '0001_schema.sql': baseSql,
      '0067_seed_trends_no_pillar_1.sql': nonPillarSeed1,
      '0068_seed_trends_no_pillar_2.sql': nonPillarSeed2,
    });
    const badRes = validateTrendMigrations({
      migrationsDir: badDir,
      legacyBaselinePrefix: 0,
      languageRequiredAfterPrefix: 9999,
      taxonomyRequiredAfterPrefix: 66,
      strictTrendContentAfterPrefix: 9999,
    });
    assert.equal(badRes.ok, false);
    assert.ok(
      badRes.errors.some(
        (e) =>
          e.rule === 'missing-canonical-pillar-topic' &&
          e.postId === 'trend_no_pillar_1',
      ),
      `Expected missing-canonical-pillar-topic for trend_no_pillar_1, got: ${JSON.stringify(badRes.errors)}`,
    );
    assert.ok(
      badRes.errors.some(
        (e) =>
          e.rule === 'missing-canonical-pillar-topic' &&
          e.postId === 'trend_no_pillar_2',
      ),
      `Expected missing-canonical-pillar-topic for trend_no_pillar_2, got: ${JSON.stringify(badRes.errors)}`,
    );

    const goodSeed = buildTrendSeedSql({
      postId: 'trend_with_pillar_1',
      topicId: 'tt_with_pillar_1',
      refUrl: 'https://example.com/with-pillar-1',
      imageUrl: 'https://cdn.example.com/with-pillar-1-1600x900.jpg',
      imagesJson:
        '[{"url":"https://cdn.example.com/with-pillar-1-1600x900.jpg","alt":"含核心支柱测试图"}]',
      tag: '网络安全',
    });
    const goodSeed2 = buildTrendSeedSql({
      postId: 'trend_with_pillar_2',
      topicId: 'tt_with_pillar_2',
      refUrl: 'https://example.com/with-pillar-2',
      imageUrl: 'https://cdn.example.com/with-pillar-2-1600x900.jpg',
      imagesJson:
        '[{"url":"https://cdn.example.com/with-pillar-2-1600x900.jpg","alt":"含核心支柱测试图二"}]',
      tag: '网络安全',
    });
    const goodDir = createFixtureDir({
      '0001_schema.sql': baseSql,
      '0067_seed_trends_with_pillar_1.sql': goodSeed,
      '0068_seed_trends_with_pillar_2.sql': goodSeed2,
    });
    const goodRes = validateTrendMigrations({
      migrationsDir: goodDir,
      legacyBaselinePrefix: 0,
      languageRequiredAfterPrefix: 9999,
      taxonomyRequiredAfterPrefix: 66,
      strictTrendContentAfterPrefix: 9999,
    });
    assert.equal(
      goodRes.ok,
      true,
      `Expected pillar-tagged batch to pass, got: ${JSON.stringify(goodRes.errors)}`,
    );
  });
});
