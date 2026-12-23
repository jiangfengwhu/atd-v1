import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_MIGRATIONS_DIR = path.resolve(__dirname, '..', 'migrations');

export const LEGACY_BASELINE_PREFIX = 37;
export const MAX_POST_IMAGES = 4;

/**
 * Frozen historical migration files (<= 0037).
 * Any new migration must use a globally unique 4-digit prefix strictly greater than 0037.
 */
export const LEGACY_BASELINE_FILES = new Set([
  '0001_init.sql',
  '0002_social_profile_dm.sql',
  '0003_notifications.sql',
  '0004_feed_revamp_bookmarks_accounts.sql',
  '0005_publish_redesign_and_brand.sql',
  '0006_signals_buffer.sql',
  '0007_mentions_and_official_account.sql',
  '0008_feedback_tickets.sql',
  '0009_dm_post_shares.sql',
  '0010_dm_conversation_indexes.sql',
  '0010_post_tags_and_topic_stats.sql',
  '0010_profile_activity_indexes.sql',
  '0010_share_recipients_indexes.sql',
  '0011_google_trends_autopost.sql',
  '0011_mention_notifications_and_comment_mentions.sql',
  '0012_user_counters_and_indexes.sql',
  '0013_seed_trends_20261222.sql',
  '0014_fix_trends_images_20261222.sql',
  '0015_post_edit_history.sql',
  '0015_user_safety_and_reports.sql',
  '0016_seed_trends_20261222_1700.sql',
  '0017_repost_and_quote_post.sql',
  '0017_seed_trends_20261222_1800.sql',
  '0018_seed_trends_20261222_1900.sql',
  '0019_seed_trends_20261222_2000.sql',
  '0020_seed_trends_20261222_2100.sql',
  '0021_seed_trends_20261222_2200.sql',
  '0022_seed_trends_20261222_2300.sql',
  '0023_seed_trends_20261223_0000.sql',
  '0024_seed_trends_20261223_0100.sql',
  '0025_dm_privacy_policy.sql',
  '0025_post_images_json.sql',
  '0025_update_official_trends_avatar.sql',
  '0026_seed_trends_20261223_0200.sql',
  '0027_seed_trends_20261223_0400.sql',
  '0027_user_notification_preferences.sql',
  '0028_seed_trends_20261223_0600.sql',
  '0029_seed_trends_20261223_0800.sql',
  '0030_post_content_warning_sensitive.sql',
  '0030_post_edit_history_images_json.sql',
  '0030_post_polls.sql',
  '0030_post_reply_policy.sql',
  '0030_user_lists.sql',
  '0030_user_muted_words.sql',
  '0030_user_pinned_post.sql',
  '0031_comment_pagination_indexes.sql',
  '0031_seed_trends_20261223_1000.sql',
  '0032_discover_trend_topics_partial_index.sql',
  '0032_sitemap_indexes.sql',
  '0033_seed_trends_20261223_1200.sql',
  '0034_bookmark_collections.sql',
  '0034_dm_rich_interactions.sql',
  '0034_post_threads.sql',
  '0034_seed_trends_20261223_1400.sql',
  '0034_user_data_exports.sql',
  '0035_backfill_trend_images_json.sql',
  '0035_user_profile_banner_links.sql',
  '0036_notifications_unread_partial_index.sql',
  '0037_account_security_center.sql',
  '0037_post_visibility.sql',
]);

/**
 * Frozen historical 12 prefix conflict groups (<= 0037).
 */
export const LEGACY_CONFLICT_PREFIXES = new Set([
  10, 11, 15, 17, 25, 27, 30, 31, 32, 34, 35, 37,
]);

/**
 * Explicit historical allowlist for the known 0016/0017 Unit 42 duplicate.
 * Any new migration reusing these URLs will still be rejected.
 */
export const LEGACY_DUPLICATE_REF_ALLOWLIST = new Map([
  [
    'https://unit42.paloaltonetworks.com/defense-against-agentic-offensive-frameworks',
    new Set([
      '0016_seed_trends_20261222_1700.sql',
      '0017_seed_trends_20261222_1800.sql',
    ]),
  ],
]);

export const LEGACY_DUPLICATE_IMAGE_ALLOWLIST = new Map([
  [
    'https://unit42.paloaltonetworks.com/wp-content/uploads/2026/12/03_Opinion_Category_1505x922-2.jpg',
    new Set([
      '0016_seed_trends_20261222_1700.sql',
      '0017_seed_trends_20261222_1800.sql',
    ]),
  ],
]);

const MIGRATION_PREFIX_RE = /^(\d{4})_.+\.sql$/;
const TREND_MIGRATION_RE = /seed_trends/i;
const TRACKING_PARAM_RE =
  /^(utm_[a-z0-9_]+|fbclid|gclid|mc_cid|mc_eid|igshid|spm|ref|ref_src|from|si)$/i;
const URL_IN_TEXT_RE = /https?:\/\/[^\s<>"')\]`]+/gi;
const LOW_QUALITY_HOST_RE = /(?:^|[.-])(encrypted-tbn\d*|favicon)(?:$|[.-])/i;
const LOW_QUALITY_PATH_RE =
  /(?:^|[/._-])(thumb|thumbnail|thumbs|logo|favicon|encrypted-tbn\d*)(?:$|[/._-])/i;
const CHINESE_CHAR_RE = /[\u4e00-\u9fff]/;
const ALLOW_COVER_COMMENT_RE =
  /^\s*--\s*(?:allow-cover-url|trend-validator-allow-image)\s*:\s*(\S+)/gim;

/**
 * Normalize a URL for cross-batch duplicate detection.
 * Strips common tracking query params, URL hash, and trailing slashes on non-root paths.
 */
export function normalizeUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  const cleaned = rawUrl.trim().replace(/[),.;]+$/, '');
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    for (const key of [...parsed.searchParams.keys()]) {
      if (TRACKING_PARAM_RE.test(key)) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.searchParams.sort();
    parsed.hash = '';
    if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, '');
    }
    return parsed.toString();
  } catch {
    return cleaned;
  }
}

/**
 * Parse the 4-digit numeric prefix of a migration filename.
 * Returns null if the filename does not match `/^(\d{4})_.+\.sql$/`.
 */
export function parseMigrationPrefix(filename) {
  const match = MIGRATION_PREFIX_RE.exec(filename);
  if (!match) return null;
  return {
    raw: match[1],
    num: Number.parseInt(match[1], 10),
  };
}

/**
 * Check whether a URL is a valid https:// URL.
 */
export function isValidHttpsUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('https://')) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Check whether an image URL matches low-quality cover patterns
 * (thumb, thumbnail, thumbs, logo, favicon, encrypted-tbn) at host/path/filename boundaries.
 */
export function isLowQualityCoverUrl(rawUrl) {
  if (!isValidHttpsUrl(rawUrl)) return true;
  const parsed = new URL(rawUrl.trim());
  if (LOW_QUALITY_HOST_RE.test(parsed.hostname)) {
    return true;
  }
  if (LOW_QUALITY_PATH_RE.test(parsed.pathname)) {
    return true;
  }
  return false;
}

/**
 * Extract controlled allowlist image URLs from SQL comments:
 *   -- allow-cover-url: https://example.com/...
 *   -- trend-validator-allow-image: https://example.com/...
 */
export function extractAllowedCoverUrls(sql) {
  const allowed = new Set();
  if (typeof sql !== 'string') return allowed;
  for (const match of sql.matchAll(ALLOW_COVER_COMMENT_RE)) {
    const raw = match[1]?.trim();
    if (!raw) continue;
    allowed.add(raw);
    const normalized = normalizeUrl(raw);
    if (normalized) allowed.add(normalized);
  }
  return allowed;
}

/**
 * Extract reference URLs from a trend post's content (preferring the `参考出处` section).
 */
export function extractReferenceUrls(content) {
  if (typeof content !== 'string' || !content.trim()) return [];
  const refIdx = content.indexOf('参考出处');
  const slice = refIdx >= 0 ? content.slice(refIdx) : content;
  const matches = slice.match(URL_IN_TEXT_RE) ?? [];
  return matches.map((raw) => raw.replace(/[),.;]+$/, '')).filter(Boolean);
}

/**
 * Validate 4-digit migration numeric prefix uniqueness and strict monotonicity.
 */
export function validateMigrationPrefixes(files, options = {}) {
  const {
    legacyBaselinePrefix = LEGACY_BASELINE_PREFIX,
    legacyBaselineFiles = LEGACY_BASELINE_FILES,
    legacyConflictPrefixes = LEGACY_CONFLICT_PREFIXES,
  } = options;

  const errors = [];
  const prefixMap = new Map();

  for (const file of files) {
    const parsed = parseMigrationPrefix(file);
    if (!parsed) {
      errors.push({
        rule: 'prefix-format',
        file,
        message: `Migration filename must start with a 4-digit numeric prefix (e.g. 0035_name.sql): ${file}`,
      });
      continue;
    }

    if (
      parsed.num <= legacyBaselinePrefix &&
      legacyBaselineFiles &&
      !legacyBaselineFiles.has(file)
    ) {
      errors.push({
        rule: 'prefix-monotonicity',
        file,
        message: `New migration "${file}" uses prefix ${parsed.raw} <= legacy baseline ${String(legacyBaselinePrefix).padStart(4, '0')}; new migrations must use a strictly greater unique prefix.`,
      });
    }

    if (!prefixMap.has(parsed.num)) {
      prefixMap.set(parsed.num, []);
    }
    prefixMap.get(parsed.num).push({ file, raw: parsed.raw });
  }

  for (const [num, entries] of prefixMap.entries()) {
    if (entries.length <= 1) continue;
    const raw = entries[0].raw;
    const fileList = entries.map((e) => e.file);

    if (num > legacyBaselinePrefix) {
      errors.push({
        rule: 'prefix-uniqueness',
        file: fileList.join(', '),
        message: `Duplicate numeric prefix ${raw} (> ${String(legacyBaselinePrefix).padStart(4, '0')}) shared by: ${fileList.join(', ')}`,
      });
      continue;
    }

    // For historical prefixes <= legacyBaselinePrefix:
    // Allow frozen historical conflict groups only when all files belong to the frozen baseline.
    const isFrozenConflictGroup = legacyConflictPrefixes.has(num);
    const allInFrozenBaseline =
      !legacyBaselineFiles || fileList.every((f) => legacyBaselineFiles.has(f));
    if (!isFrozenConflictGroup || !allInFrozenBaseline) {
      errors.push({
        rule: 'prefix-uniqueness',
        file: fileList.join(', '),
        message: `Numeric prefix ${raw} has an unapproved collision across: ${fileList.join(', ')}`,
      });
    }
  }

  return errors;
}

function tableExists(db, tableName) {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(tableName);
  return Boolean(row);
}

function readIdempotencyCounts(db) {
  const posts = tableExists(db, 'posts')
    ? Number(db.prepare('SELECT COUNT(*) AS c FROM posts').get().c)
    : 0;
  const postTags = tableExists(db, 'post_tags')
    ? Number(db.prepare('SELECT COUNT(*) AS c FROM post_tags').get().c)
    : 0;
  const topicStats = tableExists(db, 'topic_stats')
    ? Number(db.prepare('SELECT COUNT(*) AS c FROM topic_stats').get().c)
    : 0;
  const officialRow = tableExists(db, 'users')
    ? db
        .prepare(
          "SELECT posts_count AS c FROM users WHERE id = 'official_trends'",
        )
        .get()
    : null;
  const officialPostsCount = officialRow ? Number(officialRow.c) : null;

  return {
    posts,
    post_tags: postTags,
    topic_stats: topicStats,
    official_trends_posts_count: officialPostsCount,
  };
}

function recordUrlOccurrence(map, normalizedUrl, file, postId) {
  if (!normalizedUrl) return;
  if (!map.has(normalizedUrl)) {
    map.set(normalizedUrl, new Map());
  }
  const byFile = map.get(normalizedUrl);
  if (!byFile.has(file)) {
    byFile.set(file, new Set());
  }
  byFile.get(file).add(postId);
}

function checkCrossBatchDuplicates(urlMap, allowlist, rule, label) {
  const errors = [];
  for (const [url, byFile] of urlMap.entries()) {
    const files = [...byFile.keys()].sort();
    if (files.length <= 1) continue;

    const allowedFiles = allowlist.get(url);
    if (allowedFiles && files.every((f) => allowedFiles.has(f))) {
      continue;
    }

    const firstFile = files[0];
    const firstPostId = [...byFile.get(firstFile)][0];
    for (let i = 1; i < files.length; i += 1) {
      const dupFile = files[i];
      if (allowedFiles?.has(dupFile) && allowedFiles.has(firstFile)) {
        continue;
      }
      const dupPostIds = [...byFile.get(dupFile)];
      for (const postId of dupPostIds) {
        errors.push({
          rule,
          file: dupFile,
          postId,
          message: `Duplicate ${label} "${url}" in ${dupFile} (post "${postId}"); already used in ${firstFile} (post "${firstPostId}")`,
        });
      }
    }
  }
  return errors;
}

function validatePostImagesJson(file, postId, imagesJson, allowedCoverUrls) {
  const errors = [];
  if (typeof imagesJson !== 'string' || !imagesJson.trim()) {
    errors.push({
      rule: 'images-json',
      file,
      postId,
      message: `Post "${postId}" in ${file} is missing a non-empty images_json array.`,
    });
    return errors;
  }

  let parsed;
  try {
    parsed = JSON.parse(imagesJson);
  } catch (err) {
    errors.push({
      rule: 'images-json',
      file,
      postId,
      message: `Post "${postId}" in ${file} has invalid JSON in images_json: ${err.message}`,
    });
    return errors;
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    errors.push({
      rule: 'images-json',
      file,
      postId,
      message: `Post "${postId}" in ${file} must have a non-empty JSON array in images_json.`,
    });
    return errors;
  }

  if (parsed.length > MAX_POST_IMAGES) {
    errors.push({
      rule: 'images-json',
      file,
      postId,
      message: `Post "${postId}" in ${file} has ${parsed.length} items in images_json (max ${MAX_POST_IMAGES}).`,
    });
  }

  for (let i = 0; i < parsed.length; i += 1) {
    const item = parsed[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push({
        rule: 'images-json',
        file,
        postId,
        message: `Post "${postId}" in ${file} has non-object entry at images_json[${i}].`,
      });
      continue;
    }

    const url = typeof item.url === 'string' ? item.url.trim() : '';
    const alt = typeof item.alt === 'string' ? item.alt.trim() : '';

    if (!isValidHttpsUrl(url)) {
      errors.push({
        rule: 'images-json',
        file,
        postId,
        message: `Post "${postId}" in ${file} has invalid https:// url at images_json[${i}]: "${url}"`,
      });
    } else if (
      isLowQualityCoverUrl(url) &&
      !allowedCoverUrls.has(url) &&
      !allowedCoverUrls.has(normalizeUrl(url))
    ) {
      errors.push({
        rule: 'cover-quality',
        file,
        postId,
        message: `Post "${postId}" in ${file} uses low-quality image URL at images_json[${i}]: "${url}"`,
      });
    }

    if (!alt || !CHINESE_CHAR_RE.test(alt)) {
      errors.push({
        rule: 'images-json',
        file,
        postId,
        message: `Post "${postId}" in ${file} must provide Chinese alt text at images_json[${i}] (got "${alt}").`,
      });
    }
  }

  return errors;
}

/**
 * Validate all migrations in `migrationsDir`.
 * Returns `{ ok, summary, errors }`.
 */
export function validateTrendMigrations(options = {}) {
  const {
    migrationsDir = DEFAULT_MIGRATIONS_DIR,
    legacyBaselinePrefix = LEGACY_BASELINE_PREFIX,
    legacyBaselineFiles = LEGACY_BASELINE_FILES,
    legacyConflictPrefixes = LEGACY_CONFLICT_PREFIXES,
    legacyDuplicateRefAllowlist = LEGACY_DUPLICATE_REF_ALLOWLIST,
    legacyDuplicateImageAllowlist = LEGACY_DUPLICATE_IMAGE_ALLOWLIST,
  } = options;

  const errors = [];

  if (!fs.existsSync(migrationsDir)) {
    return {
      ok: false,
      summary: { totalMigrations: 0, trendMigrations: 0, totalPosts: 0 },
      errors: [
        {
          rule: 'setup',
          file: migrationsDir,
          message: `Migrations directory not found: ${migrationsDir}`,
        },
      ],
    };
  }

  const files = fs
    .readdirSync(migrationsDir)
    .filter((name) => name.endsWith('.sql'))
    .sort();

  const trendFiles = files.filter((name) => TREND_MIGRATION_RE.test(name));

  // Rule 4: Migration prefix uniqueness & strict monotonicity
  errors.push(
    ...validateMigrationPrefixes(files, {
      legacyBaselinePrefix,
      legacyBaselineFiles,
      legacyConflictPrefixes,
    }),
  );

  const sqlByFile = new Map();
  const allowedCoverUrlsByFile = new Map();
  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    sqlByFile.set(file, sql);
    allowedCoverUrlsByFile.set(file, extractAllowedCoverUrls(sql));
  }

  const db = new DatabaseSync(':memory:');
  const postToFile = new Map();
  const topicToFile = new Map();
  let pass1Failed = false;

  try {
    // Pass 1: Execute all migrations in filename order
    for (const file of files) {
      const beforePosts = tableExists(db, 'posts')
        ? new Set(
            db
              .prepare('SELECT id FROM posts')
              .all()
              .map((r) => r.id),
          )
        : new Set();
      const beforeTopics = tableExists(db, 'trend_topics')
        ? new Set(
            db
              .prepare('SELECT id FROM trend_topics')
              .all()
              .map((r) => r.id),
          )
        : new Set();

      try {
        db.exec(sqlByFile.get(file));
      } catch (err) {
        pass1Failed = true;
        errors.push({
          rule: 'sql-exec',
          file,
          message: `Pass 1 SQL execution failed in ${file}: ${err.message}`,
        });
        break;
      }

      if (tableExists(db, 'posts')) {
        for (const row of db.prepare('SELECT id FROM posts').all()) {
          if (!beforePosts.has(row.id)) {
            postToFile.set(row.id, file);
          }
        }
      }
      if (tableExists(db, 'trend_topics')) {
        for (const row of db.prepare('SELECT id FROM trend_topics').all()) {
          if (!beforeTopics.has(row.id)) {
            topicToFile.set(row.id, file);
          }
        }
      }
    }

    if (pass1Failed) {
      return {
        ok: false,
        summary: {
          totalMigrations: files.length,
          trendMigrations: trendFiles.length,
          totalPosts: 0,
        },
        errors,
      };
    }

    const baselineCounts = readIdempotencyCounts(db);

    // Rule 1: Two-pass idempotency check for all *seed_trends*.sql migrations
    for (const file of trendFiles) {
      try {
        db.exec(sqlByFile.get(file));
      } catch (err) {
        errors.push({
          rule: 'idempotency',
          file,
          message: `Pass 2 execution failed in ${file}: ${err.message}`,
        });
        continue;
      }

      const afterCounts = readIdempotencyCounts(db);
      for (const key of Object.keys(baselineCounts)) {
        if (afterCounts[key] !== baselineCounts[key]) {
          errors.push({
            rule: 'idempotency',
            file,
            message: `Pass 2 count drift in ${file} for "${key}": expected ${baselineCounts[key]}, got ${afterCounts[key]}`,
          });
        }
      }
    }

    // Rule 2 & Rule 3: Cross-batch duplicates & cover/images_json quality
    const refUrlOccurrences = new Map();
    const imgUrlOccurrences = new Map();

    const posts = tableExists(db, 'posts')
      ? db
          .prepare('SELECT id, content, image_url, images_json FROM posts')
          .all()
      : [];

    for (const post of posts) {
      const originFile = postToFile.get(post.id);
      if (!originFile || !TREND_MIGRATION_RE.test(originFile)) continue;

      const parsedPrefix = parseMigrationPrefix(originFile);
      const isNewBatch =
        parsedPrefix !== null && parsedPrefix.num > legacyBaselinePrefix;
      const allowedCoverUrls =
        allowedCoverUrlsByFile.get(originFile) ?? new Set();

      // Extract reference URLs from post content
      for (const rawRef of extractReferenceUrls(post.content)) {
        recordUrlOccurrence(
          refUrlOccurrences,
          normalizeUrl(rawRef),
          originFile,
          post.id,
        );
      }

      // Extract image URLs from image_url
      if (typeof post.image_url === 'string' && post.image_url.trim()) {
        recordUrlOccurrence(
          imgUrlOccurrences,
          normalizeUrl(post.image_url),
          originFile,
          post.id,
        );
      }

      // Extract image URLs from images_json (for cross-batch dedupe)
      if (typeof post.images_json === 'string' && post.images_json.trim()) {
        try {
          const parsedImages = JSON.parse(post.images_json);
          if (Array.isArray(parsedImages)) {
            for (const item of parsedImages) {
              if (
                item &&
                typeof item === 'object' &&
                !Array.isArray(item) &&
                typeof item.url === 'string' &&
                item.url.trim()
              ) {
                recordUrlOccurrence(
                  imgUrlOccurrences,
                  normalizeUrl(item.url),
                  originFile,
                  post.id,
                );
              }
            }
          }
        } catch {
          // Malformed JSON is reported below for new batches.
        }
      }

      // Rule 3: Cover image & images_json quality gate for new batches (> legacyBaselinePrefix)
      if (isNewBatch) {
        const coverUrl =
          typeof post.image_url === 'string' ? post.image_url.trim() : '';
        if (!isValidHttpsUrl(coverUrl)) {
          errors.push({
            rule: 'cover-quality',
            file: originFile,
            postId: post.id,
            message: `Post "${post.id}" in ${originFile} must use a valid https:// cover image_url (got "${coverUrl}").`,
          });
        } else if (
          isLowQualityCoverUrl(coverUrl) &&
          !allowedCoverUrls.has(coverUrl) &&
          !allowedCoverUrls.has(normalizeUrl(coverUrl))
        ) {
          errors.push({
            rule: 'cover-quality',
            file: originFile,
            postId: post.id,
            message: `Post "${post.id}" in ${originFile} uses a low-quality cover image_url: "${coverUrl}".`,
          });
        }

        errors.push(
          ...validatePostImagesJson(
            originFile,
            post.id,
            post.images_json,
            allowedCoverUrls,
          ),
        );
      }
    }

    // Extract reference URLs from trend_topics.news_items_json
    const topics = tableExists(db, 'trend_topics')
      ? db
          .prepare('SELECT id, post_id, news_items_json FROM trend_topics')
          .all()
      : [];

    for (const topic of topics) {
      const originFile = topicToFile.get(topic.id);
      if (!originFile || !TREND_MIGRATION_RE.test(originFile)) continue;
      if (
        typeof topic.news_items_json !== 'string' ||
        !topic.news_items_json.trim()
      ) {
        continue;
      }
      try {
        const items = JSON.parse(topic.news_items_json);
        if (Array.isArray(items)) {
          for (const item of items) {
            if (item && typeof item.url === 'string' && item.url.trim()) {
              recordUrlOccurrence(
                refUrlOccurrences,
                normalizeUrl(item.url),
                originFile,
                topic.post_id || topic.id,
              );
            }
          }
        }
      } catch {
        // Ignore malformed historical news_items_json
      }
    }

    errors.push(
      ...checkCrossBatchDuplicates(
        refUrlOccurrences,
        legacyDuplicateRefAllowlist,
        'duplicate-reference-url',
        'reference URL',
      ),
    );
    errors.push(
      ...checkCrossBatchDuplicates(
        imgUrlOccurrences,
        legacyDuplicateImageAllowlist,
        'duplicate-image-url',
        'image URL',
      ),
    );

    return {
      ok: errors.length === 0,
      summary: {
        totalMigrations: files.length,
        trendMigrations: trendFiles.length,
        totalPosts: posts.length,
        baselineCounts,
      },
      errors,
    };
  } finally {
    db.close();
  }
}

function runCli() {
  const result = validateTrendMigrations();
  if (!result.ok) {
    console.error(
      `[validate-trend-migrations] FAILED with ${result.errors.length} violation(s):`,
    );
    for (const err of result.errors) {
      const postTag = err.postId ? ` [post=${err.postId}]` : '';
      console.error(`  - [${err.rule}] ${err.file}${postTag}: ${err.message}`);
    }
    process.exit(1);
  }

  const { totalMigrations, trendMigrations, totalPosts, baselineCounts } =
    result.summary;
  console.log('[validate-trend-migrations] PASSED');
  console.log(
    `  migrations: ${totalMigrations} total (${trendMigrations} trend seed batches)`,
  );
  console.log(
    `  idempotency baseline: posts=${baselineCounts.posts}, post_tags=${baselineCounts.post_tags}, topic_stats=${baselineCounts.topic_stats}, official_trends.posts_count=${baselineCounts.official_trends_posts_count}`,
  );
  console.log(`  validated trend posts: ${totalPosts}`);
}

const isMainModule =
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  runCli();
}
