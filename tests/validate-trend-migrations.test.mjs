import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  isLowQualityCoverUrl,
  normalizeUrl,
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
});
