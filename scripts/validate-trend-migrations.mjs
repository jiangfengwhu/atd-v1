import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_MIGRATIONS_DIR = path.resolve(__dirname, '..', 'migrations');
const TOPIC_TAXONOMY_PATH = path.resolve(
  __dirname,
  '..',
  'shared',
  'topic-taxonomy.json',
);

const topicTaxonomyData = JSON.parse(
  fs.readFileSync(TOPIC_TAXONOMY_PATH, 'utf8'),
);

export const CANONICAL_PILLAR_TOPICS = Object.freeze([
  ...topicTaxonomyData.pillarTopics,
]);
export const CANONICAL_PILLAR_TOPICS_LOWER_SET = new Set(
  CANONICAL_PILLAR_TOPICS.map((topic) => topic.toLowerCase()),
);
export const TOPIC_ALIAS_MAP = Object.freeze({
  ...topicTaxonomyData.aliasMap,
});
export const TOPIC_ALIAS_LOWER_MAP = new Map(
  Object.entries(TOPIC_ALIAS_MAP).map(([alias, canonical]) => [
    alias.toLowerCase(),
    canonical,
  ]),
);

export const LEGACY_BASELINE_PREFIX = 37;
export const LANGUAGE_REQUIRED_AFTER_PREFIX = 61;
export const TAXONOMY_REQUIRED_AFTER_PREFIX = 66;
export const MIN_INDEXABLE_TOPIC_POSTS = 2;
export const STRICT_TREND_CONTENT_AFTER_PREFIX = 64;
export const SUPPORTED_POST_LANGUAGES = new Set([
  'zh',
  'en',
  'ja',
  'ko',
  'fr',
  'de',
  'es',
  'ru',
  'pt',
  'it',
  'ar',
  'vi',
]);
export const MAX_POST_IMAGES = 4;
export const MAX_TREND_HEADLINE_LENGTH = 80;
export const MIN_COVER_WIDTH = 1200;
export const DEFAULT_LIVE_COVER_TIMEOUT_MS = 10_000;
export const DEFAULT_LIVE_COVER_CONCURRENCY = 4;
export const DEFAULT_LIVE_COVER_RETRIES = 2;
export const DEFAULT_PROD_REFERER =
  'https://atd-v1-community.809740942.workers.dev/';
export const DEFAULT_LIVE_COVER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
export const DEFAULT_LIVE_COVER_ACCEPT =
  'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8';

const LIVE_COVER_RANGE_BYTES = 65_535;
const LIVE_COVER_FALLBACK_MAX_BYTES = 2 * 1024 * 1024;
const TRANSIENT_HTTP_STATUSES = new Set([429, 500, 502, 503, 504]);
const WIDTH_QUERY_PARAM_KEYS = new Set(['w', 'width', 'resize']);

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

/**
 * Frozen historical narrow-width query-param cover URLs already merged in 0040/0041.
 * Any new migration using narrow width query params (< 1200px) will be rejected.
 */
export const LEGACY_NARROW_COVER_ALLOWLIST = new Map([
  [
    'https://techcrunch.com/wp-content/uploads/2026/12/00_08_NYC_Subway_TwoSheet_Walking_Silhouett.webp?w=1000',
    new Set(['0040_seed_trends_20261223_1800.sql']),
  ],
  [
    'https://techcrunch.com/wp-content/uploads/2026/11/GettyImages-2305723022.jpg?w=594',
    new Set(['0041_seed_trends_20261224_0000.sql']),
  ],
]);

const MIGRATION_PREFIX_RE = /^(\d{4})_.+\.sql$/;
const TREND_MIGRATION_RE = /seed_trends/i;
const TAXONOMY_MIGRATION_RE =
  /(?:normalize_(?:historical_)?trend_topics|consolidate_historical_(?:topic_aliases|non_pillar_topics))/i;
const ORPHAN_CLEANUP_MIGRATION_RE = /cleanup_orphans/i;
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
 * Extract the smallest explicit width integer from URL query params (w, width, resize).
 * Returns null if no explicit width parameter is present.
 */
export function extractExplicitWidthParam(rawUrlOrParsed) {
  let parsed;
  if (rawUrlOrParsed instanceof URL) {
    parsed = rawUrlOrParsed;
  } else if (isValidHttpsUrl(rawUrlOrParsed)) {
    parsed = new URL(rawUrlOrParsed.trim());
  } else {
    return null;
  }

  let minWidth = null;
  for (const [key, rawValue] of parsed.searchParams.entries()) {
    const lowerKey = key.toLowerCase();
    if (!WIDTH_QUERY_PARAM_KEYS.has(lowerKey)) continue;
    const trimmedValue = rawValue.trim();
    if (!trimmedValue) continue;

    let match = null;
    if (lowerKey === 'resize') {
      match = /^(\d+)(?:\s*[,x×]\s*\d*)?$/i.exec(trimmedValue);
    } else {
      match = /^(\d+)(?:px)?$/i.exec(trimmedValue);
    }
    if (!match) continue;

    const width = Number.parseInt(match[1], 10);
    if (Number.isFinite(width) && width > 0) {
      if (minWidth === null || width < minWidth) {
        minWidth = width;
      }
    }
  }
  return minWidth;
}

function hasLowQualityHostOrPath(parsed) {
  return (
    LOW_QUALITY_HOST_RE.test(parsed.hostname) ||
    LOW_QUALITY_PATH_RE.test(parsed.pathname)
  );
}

/**
 * Check whether an image URL matches low-quality cover patterns
 * (thumb, thumbnail, thumbs, logo, favicon, encrypted-tbn) at host/path/filename boundaries,
 * or explicitly requests a narrow thumbnail width (< 1200px) via query params (w, width, resize).
 */
export function isLowQualityCoverUrl(rawUrl) {
  if (!isValidHttpsUrl(rawUrl)) return true;
  const parsed = new URL(rawUrl.trim());
  if (hasLowQualityHostOrPath(parsed)) {
    return true;
  }
  const explicitWidth = extractExplicitWidthParam(parsed);
  if (explicitWidth !== null && explicitWidth < MIN_COVER_WIDTH) {
    return true;
  }
  return false;
}

function isLegacyNarrowCoverAllowed(
  rawUrl,
  originFile,
  legacyNarrowCoverAllowlist,
) {
  if (!legacyNarrowCoverAllowlist || !isValidHttpsUrl(rawUrl)) return false;
  const parsed = new URL(rawUrl.trim());
  if (hasLowQualityHostOrPath(parsed)) return false;
  const allowedFiles = legacyNarrowCoverAllowlist.get(normalizeUrl(rawUrl));
  return Boolean(allowedFiles?.has(originFile));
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

const POST_LINK_URL_RE =
  /https?:\/\/[^\s<>"'`\u3000-\u303f\u4e00-\u9fa5\uff00-\uffef]+/gi;

const POST_LINK_TRAILING_PUNCTUATION = new Set([
  '.',
  ',',
  ';',
  ':',
  '!',
  '?',
  '"',
  "'",
  '`',
  ']',
  '}',
  '>',
]);

function stripTrailingUrlPunctuation(raw) {
  let result = raw;
  while (result.length > 0) {
    const last = result[result.length - 1];
    if (POST_LINK_TRAILING_PUNCTUATION.has(last)) {
      result = result.slice(0, -1);
      continue;
    }
    if (last === ')') {
      const openCount = (result.match(/\(/g) ?? []).length;
      const closeCount = (result.match(/\)/g) ?? []).length;
      if (closeCount > openCount) {
        result = result.slice(0, -1);
        continue;
      }
    }
    break;
  }
  return result;
}

function reverseDomain(domain) {
  const cleaned = String(domain ?? '')
    .trim()
    .toLowerCase()
    .replace(/\.+$/, '');
  if (!cleaned) return '';
  return cleaned.split('.').reverse().join('.');
}

function extractExpectedPostLinkEntries(text, maxUrls = 8) {
  if (typeof text !== 'string' || !text) return [];
  const seen = new Set();
  const entries = [];
  for (const match of text.matchAll(POST_LINK_URL_RE)) {
    const cleaned = stripTrailingUrlPunctuation(match[0].trim());
    if (!cleaned || cleaned.length > 1024) continue;
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        continue;
      }
      const domainLower = parsed.hostname.toLowerCase().replace(/\.+$/, '');
      if (
        !domainLower ||
        (!domainLower.includes('.') && domainLower !== 'localhost')
      ) {
        continue;
      }
      if (seen.has(cleaned)) continue;
      seen.add(cleaned);
      entries.push({ url: cleaned, domainLower });
      if (entries.length >= maxUrls) break;
    } catch {
      // Ignore malformed URLs
    }
  }
  return entries;
}

function tableExists(db, tableName) {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(tableName);
  return Boolean(row);
}

function tableHasColumn(db, tableName, columnName) {
  if (!tableExists(db, tableName)) return false;
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all();
  return cols.some((col) => col.name === columnName);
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
  const userFollowedTags = tableExists(db, 'user_followed_tags')
    ? Number(db.prepare('SELECT COUNT(*) AS c FROM user_followed_tags').get().c)
    : null;
  const userTagStatsRow = tableExists(db, 'user_tag_stats')
    ? db
        .prepare(
          `SELECT
             COUNT(*) AS row_count,
             COALESCE(SUM(total_posts_count), 0) AS total_posts_sum,
             COALESCE(SUM(public_unlisted_posts_count), 0) AS public_unlisted_posts_sum
           FROM user_tag_stats`,
        )
        .get()
    : null;
  const postLinks = tableExists(db, 'post_links')
    ? Number(db.prepare('SELECT COUNT(*) AS c FROM post_links').get().c)
    : null;
  const officialRow = tableExists(db, 'users')
    ? db
        .prepare(
          "SELECT posts_count AS c FROM users WHERE id = 'official_trends'",
        )
        .get()
    : null;
  const officialPostsCount = officialRow ? Number(officialRow.c) : null;

  const counts = {
    posts,
    post_tags: postTags,
    topic_stats: topicStats,
    official_trends_posts_count: officialPostsCount,
  };
  if (userFollowedTags !== null) {
    counts.user_followed_tags = userFollowedTags;
  }
  if (userTagStatsRow !== null) {
    counts.user_tag_stats = Number(userTagStatsRow.row_count ?? 0);
    counts.user_tag_stats_total_posts_sum = Number(
      userTagStatsRow.total_posts_sum ?? 0,
    );
    counts.user_tag_stats_public_unlisted_posts_sum = Number(
      userTagStatsRow.public_unlisted_posts_sum ?? 0,
    );
  }
  if (postLinks !== null) {
    counts.post_links = postLinks;
  }
  return counts;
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

function validatePostImagesJson(
  file,
  postId,
  imagesJson,
  allowedCoverUrls,
  legacyNarrowCoverAllowlist = LEGACY_NARROW_COVER_ALLOWLIST,
) {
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
      !allowedCoverUrls.has(normalizeUrl(url)) &&
      !isLegacyNarrowCoverAllowed(url, file, legacyNarrowCoverAllowlist)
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

const REQUIRED_EDITORIAL_MARKERS = ['深度观察：', '讨论引导：', '参考出处：'];

function validateTagsParity(file, postId, tagsJson, postTagsSet) {
  const errors = [];
  let parsedTags;
  try {
    parsedTags = JSON.parse(typeof tagsJson === 'string' ? tagsJson : '');
  } catch {
    return [
      {
        rule: 'tags-parity',
        file,
        postId,
        message: `Post "${postId}" in ${file} has invalid tags_json (expected a non-empty JSON string array).`,
      },
    ];
  }

  if (!Array.isArray(parsedTags) || parsedTags.length === 0) {
    return [
      {
        rule: 'tags-parity',
        file,
        postId,
        message: `Post "${postId}" in ${file} must have a non-empty tags_json array.`,
      },
    ];
  }

  const jsonTagSet = new Set();
  for (const item of parsedTags) {
    const normalized = typeof item === 'string' ? item.trim() : '';
    if (!normalized) {
      errors.push({
        rule: 'tags-parity',
        file,
        postId,
        message: `Post "${postId}" in ${file} contains an empty or non-string tag in tags_json.`,
      });
      continue;
    }
    jsonTagSet.add(normalized);
  }

  if (jsonTagSet.size === 0) {
    return errors;
  }

  const tableTagSet = postTagsSet ?? new Set();
  const missingInTable = [...jsonTagSet].filter((t) => !tableTagSet.has(t));
  const extraInTable = [...tableTagSet].filter((t) => !jsonTagSet.has(t));

  if (
    tableTagSet.size === 0 ||
    missingInTable.length > 0 ||
    extraInTable.length > 0
  ) {
    errors.push({
      rule: 'tags-parity',
      file,
      postId,
      message: `Post "${postId}" in ${file} has tags_json / post_tags mismatch (missing in post_tags: ${JSON.stringify(missingInTable)}; extra in post_tags: ${JSON.stringify(extraInTable)}).`,
    });
  }

  return errors;
}

function validateEditorialStructure(file, postId, content) {
  const errors = [];
  const text = typeof content === 'string' ? content : '';

  const firstNonEmptyLine =
    text
      .trim()
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? '';
  if (firstNonEmptyLine.length > MAX_TREND_HEADLINE_LENGTH) {
    errors.push({
      rule: 'editorial-structure',
      file,
      postId,
      message: `Post "${postId}" in ${file} has a first-line headline of ${firstNonEmptyLine.length} characters, exceeding MAX_TREND_HEADLINE_LENGTH (${MAX_TREND_HEADLINE_LENGTH}).`,
    });
  }

  const missingMarkers = REQUIRED_EDITORIAL_MARKERS.filter(
    (marker) => !text.includes(marker),
  );
  if (missingMarkers.length > 0) {
    errors.push({
      rule: 'editorial-structure',
      file,
      postId,
      message: `Post "${postId}" in ${file} is missing required editorial section(s): ${missingMarkers.join(', ')}.`,
    });
  }

  const refMarker = '参考出处：';
  const refIdx = text.indexOf(refMarker);
  if (refIdx >= 0) {
    const refSlice = text.slice(refIdx + refMarker.length);
    const rawUrls = (refSlice.match(URL_IN_TEXT_RE) ?? [])
      .map((raw) => raw.replace(/[),.;]+$/, ''))
      .filter(Boolean);
    const validHttpsRefs = rawUrls.filter((u) => isValidHttpsUrl(u));
    if (validHttpsRefs.length === 0) {
      errors.push({
        rule: 'editorial-structure',
        file,
        postId,
        message: `Post "${postId}" in ${file} must include at least one valid https:// reference URL after "${refMarker}".`,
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
    languageRequiredAfterPrefix = LANGUAGE_REQUIRED_AFTER_PREFIX,
    taxonomyRequiredAfterPrefix = TAXONOMY_REQUIRED_AFTER_PREFIX,
    minIndexableTopicPosts = MIN_INDEXABLE_TOPIC_POSTS,
    strictTrendContentAfterPrefix = STRICT_TREND_CONTENT_AFTER_PREFIX,
    legacyBaselineFiles = LEGACY_BASELINE_FILES,
    legacyConflictPrefixes = LEGACY_CONFLICT_PREFIXES,
    legacyDuplicateRefAllowlist = LEGACY_DUPLICATE_REF_ALLOWLIST,
    legacyDuplicateImageAllowlist = LEGACY_DUPLICATE_IMAGE_ALLOWLIST,
    legacyNarrowCoverAllowlist = LEGACY_NARROW_COVER_ALLOWLIST,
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
  const idempotentFiles = files.filter(
    (name) => TREND_MIGRATION_RE.test(name) || TAXONOMY_MIGRATION_RE.test(name),
  );
  const enforcePostReplayTaxonomy = files.some((name) =>
    TAXONOMY_MIGRATION_RE.test(name),
  );
  const enforcePostReplayOrphanCleanup = files.some((name) =>
    ORPHAN_CLEANUP_MIGRATION_RE.test(name),
  );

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
  const clearedCoverPostIds = new Set();
  const languageFlaggedPostIds = new Set();
  let pass1Failed = false;

  try {
    // Pass 1: Execute all migrations in filename order
    for (const file of files) {
      const hasPostsTableBefore = tableExists(db, 'posts');
      const beforePosts = hasPostsTableBefore
        ? new Set(
            db
              .prepare('SELECT id FROM posts')
              .all()
              .map((r) => r.id),
          )
        : new Set();
      const beforeNonEmptyCoverIds =
        hasPostsTableBefore && !TREND_MIGRATION_RE.test(file)
          ? new Set(
              db
                .prepare(
                  "SELECT id FROM posts WHERE trim(COALESCE(image_url, '')) != ''",
                )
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
        const hasLanguageColumnNow = tableHasColumn(db, 'posts', 'language');
        const newlyInsertedPostIds = [];
        for (const row of db.prepare('SELECT id FROM posts').all()) {
          if (!beforePosts.has(row.id)) {
            postToFile.set(row.id, file);
            newlyInsertedPostIds.push(row.id);
          }
        }
        if (
          TREND_MIGRATION_RE.test(file) &&
          hasLanguageColumnNow &&
          newlyInsertedPostIds.length > 0
        ) {
          const parsedPrefix = parseMigrationPrefix(file);
          if (
            parsedPrefix !== null &&
            parsedPrefix.num > languageRequiredAfterPrefix
          ) {
            const stmt = db.prepare(
              'SELECT id, language FROM posts WHERE id = ?',
            );
            for (const postId of newlyInsertedPostIds) {
              const row = stmt.get(postId);
              const rawLang =
                typeof row?.language === 'string' ? row.language : '';
              if (
                !rawLang ||
                rawLang !== rawLang.trim() ||
                !SUPPORTED_POST_LANGUAGES.has(rawLang)
              ) {
                languageFlaggedPostIds.add(postId);
                errors.push({
                  rule: 'post-language',
                  file,
                  postId,
                  message: `Post "${postId}" in ${file} must specify a non-empty supported language (${Array.from(SUPPORTED_POST_LANGUAGES).join(', ')}); got ${JSON.stringify(row?.language ?? null)}.`,
                });
              }
            }
          }
        }
        if (!TREND_MIGRATION_RE.test(file)) {
          const hasImagesJson = tableHasColumn(db, 'posts', 'images_json');
          const postRows = db
            .prepare(
              hasImagesJson
                ? 'SELECT id, image_url, images_json FROM posts'
                : "SELECT id, image_url, '[]' AS images_json FROM posts",
            )
            .all();
          for (const row of postRows) {
            const imgUrl =
              typeof row.image_url === 'string' ? row.image_url.trim() : '';
            const imgsJson =
              typeof row.images_json === 'string'
                ? row.images_json.trim()
                : '[]';
            if (
              beforeNonEmptyCoverIds.has(row.id) &&
              imgUrl === '' &&
              imgsJson === '[]'
            ) {
              clearedCoverPostIds.add(row.id);
            } else if (imgUrl !== '') {
              clearedCoverPostIds.delete(row.id);
            }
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

    // Rule 1: Two-pass idempotency check for all *seed_trends*.sql and *normalize_trend_topics*.sql migrations
    for (const file of idempotentFiles) {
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

    const hasLanguageColumn =
      tableExists(db, 'posts') && tableHasColumn(db, 'posts', 'language');
    const hasVisibilityColumn =
      tableExists(db, 'posts') && tableHasColumn(db, 'posts', 'visibility');
    const hasTagsJsonColumn =
      tableExists(db, 'posts') && tableHasColumn(db, 'posts', 'tags_json');
    const posts = tableExists(db, 'posts')
      ? db
          .prepare(
            `SELECT id, author_id, content, image_url, images_json,
                    ${hasTagsJsonColumn ? 'tags_json' : "'[]' AS tags_json"},
                    ${hasVisibilityColumn ? 'visibility' : "'public' AS visibility"},
                    ${hasLanguageColumn ? 'language' : 'NULL AS language'}
             FROM posts`,
          )
          .all()
      : [];

    const postTagsByPostId = new Map();
    if (tableExists(db, 'post_tags')) {
      for (const row of db
        .prepare('SELECT post_id, tag FROM post_tags')
        .all()) {
        const pid = typeof row.post_id === 'string' ? row.post_id : '';
        const tag = typeof row.tag === 'string' ? row.tag.trim() : '';
        if (!pid || !tag) continue;
        if (!postTagsByPostId.has(pid)) {
          postTagsByPostId.set(pid, new Set());
        }
        postTagsByPostId.get(pid).add(tag);
      }
    }

    const topicPostsCountMap = new Map();
    if (tableExists(db, 'topic_stats')) {
      for (const row of db
        .prepare('SELECT tag, posts_count FROM topic_stats')
        .all()) {
        topicPostsCountMap.set(
          String(row.tag ?? '').trim(),
          Number(row.posts_count ?? 0),
        );
      }
    }

    if (
      enforcePostReplayOrphanCleanup &&
      tableExists(db, 'topic_stats') &&
      tableExists(db, 'post_tags') &&
      tableExists(db, 'posts') &&
      tableExists(db, 'users')
    ) {
      const hasUserStatusColumn = tableHasColumn(db, 'users', 'status');
      const actualTopicCounts = new Map();
      const rows = db
        .prepare(
          `SELECT pt.tag AS tag, COUNT(DISTINCT pt.post_id) AS cnt
           FROM post_tags pt
           JOIN posts p ON p.id = pt.post_id
           JOIN users u ON u.id = p.author_id
           WHERE ${hasVisibilityColumn ? "p.visibility = 'public'" : '1 = 1'}
             AND ${hasUserStatusColumn ? "u.status = 'active'" : '1 = 1'}
             AND TRIM(pt.tag) != ''
           GROUP BY pt.tag`,
        )
        .all();
      for (const row of rows) {
        actualTopicCounts.set(
          String(row.tag ?? '').trim(),
          Number(row.cnt ?? 0),
        );
      }
      const allReconcileTags = new Set([
        ...topicPostsCountMap.keys(),
        ...actualTopicCounts.keys(),
      ]);
      for (const tag of allReconcileTags) {
        const statsCount = topicPostsCountMap.get(tag) ?? 0;
        const actualCount = actualTopicCounts.get(tag) ?? 0;
        if (statsCount !== actualCount) {
          errors.push({
            rule: 'topic-stats-reconciliation',
            file: 'topic_stats',
            message: `topic_stats mismatch for tag "${tag}": topic_stats.posts_count=${statsCount}, actual public active post_tags count=${actualCount}.`,
          });
        }
      }
    }

    if (
      tableExists(db, 'user_tag_stats') &&
      tableExists(db, 'post_tags') &&
      tableExists(db, 'posts')
    ) {
      const hasPostCreatedAtColumn = tableHasColumn(
        db,
        'post_tags',
        'post_created_at',
      );
      const createdAtExpr = hasPostCreatedAtColumn
        ? 'pt.post_created_at'
        : 'pt.created_at';
      const visibilityExpr = hasVisibilityColumn
        ? "CASE WHEN p.visibility IN ('public', 'unlisted') THEN 1 ELSE 0 END"
        : '1';

      const statsByKey = new Map();
      for (const row of db
        .prepare(
          `SELECT author_id, tag, public_unlisted_posts_count, total_posts_count, last_used_at
           FROM user_tag_stats`,
        )
        .all()) {
        const authorId = String(row.author_id ?? '');
        const tag = String(row.tag ?? '');
        const key = `${authorId}\u0000${tag}`;
        statsByKey.set(key, {
          authorId,
          tag,
          publicUnlistedPostsCount: Number(
            row.public_unlisted_posts_count ?? 0,
          ),
          totalPostsCount: Number(row.total_posts_count ?? 0),
          lastUsedAt: String(row.last_used_at ?? ''),
        });
      }

      const actualByKey = new Map();
      const actualRows = db
        .prepare(
          `SELECT
             p.author_id AS author_id,
             pt.tag AS tag,
             SUM(${visibilityExpr}) AS public_unlisted_posts_count,
             COUNT(*) AS total_posts_count,
             MAX(${createdAtExpr}) AS last_used_at
           FROM post_tags pt
           JOIN posts p ON p.id = pt.post_id
           WHERE TRIM(pt.tag) != ''
           GROUP BY p.author_id, pt.tag`,
        )
        .all();
      for (const row of actualRows) {
        const authorId = String(row.author_id ?? '');
        const tag = String(row.tag ?? '');
        const key = `${authorId}\u0000${tag}`;
        actualByKey.set(key, {
          authorId,
          tag,
          publicUnlistedPostsCount: Number(
            row.public_unlisted_posts_count ?? 0,
          ),
          totalPostsCount: Number(row.total_posts_count ?? 0),
          lastUsedAt: String(row.last_used_at ?? ''),
        });
      }

      const allUserTagKeys = new Set([
        ...statsByKey.keys(),
        ...actualByKey.keys(),
      ]);
      for (const key of allUserTagKeys) {
        const stats = statsByKey.get(key) ?? null;
        const actual = actualByKey.get(key) ?? null;
        const authorId = stats?.authorId ?? actual?.authorId ?? '';
        const tag = stats?.tag ?? actual?.tag ?? '';
        const statsTotal = stats?.totalPostsCount ?? 0;
        const actualTotal = actual?.totalPostsCount ?? 0;
        const statsPublicUnlisted = stats?.publicUnlistedPostsCount ?? 0;
        const actualPublicUnlisted = actual?.publicUnlistedPostsCount ?? 0;
        const statsLastUsedAt = stats?.lastUsedAt ?? null;
        const actualLastUsedAt = actual?.lastUsedAt ?? null;

        if (
          stats === null ||
          actual === null ||
          statsTotal !== actualTotal ||
          statsPublicUnlisted !== actualPublicUnlisted ||
          statsLastUsedAt !== actualLastUsedAt
        ) {
          errors.push({
            rule: 'user-tag-stats-reconciliation',
            file: 'user_tag_stats',
            message: `user_tag_stats mismatch for author "${authorId}" tag "${tag}": stats=(total=${statsTotal}, public_unlisted=${statsPublicUnlisted}, last_used_at=${JSON.stringify(statsLastUsedAt)}), actual=(total=${actualTotal}, public_unlisted=${actualPublicUnlisted}, last_used_at=${JSON.stringify(actualLastUsedAt)}).`,
          });
        }
      }
    }

    if (tableExists(db, 'post_links') && tableExists(db, 'posts')) {
      const hasDomainReversedColumn = tableHasColumn(
        db,
        'post_links',
        'domain_reversed',
      );
      const postIdSet = new Set(posts.map((p) => p.id));
      const postLinksByPostId = new Map();
      const postLinkRows = db
        .prepare(
          `SELECT
             post_id,
             domain_lower,
             ${hasDomainReversedColumn ? 'domain_reversed' : "'' AS domain_reversed"},
             url
           FROM post_links`,
        )
        .all();

      for (const row of postLinkRows) {
        const postId = String(row.post_id ?? '');
        const domainLower = String(row.domain_lower ?? '');
        const domainReversed = String(row.domain_reversed ?? '');
        const url = String(row.url ?? '');
        const originFile = postToFile.get(postId) ?? 'post_links';

        if (!postIdSet.has(postId)) {
          errors.push({
            rule: 'post-links-reconciliation',
            file: 'post_links',
            postId,
            message: `Orphan post_links row points to missing post "${postId}" (url=${JSON.stringify(url)}).`,
          });
          continue;
        }

        if (!postLinksByPostId.has(postId)) {
          postLinksByPostId.set(postId, []);
        }
        postLinksByPostId.get(postId).push({
          domainLower,
          domainReversed,
          url,
        });

        const normalizedDomain = domainLower.trim().toLowerCase();
        if (!normalizedDomain || domainLower !== normalizedDomain) {
          errors.push({
            rule: 'post-links-reconciliation',
            file: originFile,
            postId,
            message: `Invalid post_links.domain_lower=${JSON.stringify(domainLower)} for post "${postId}" (url=${JSON.stringify(url)}).`,
          });
        }

        if (hasDomainReversedColumn) {
          const expectedReversed = reverseDomain(domainLower);
          if (!domainReversed || domainReversed !== expectedReversed) {
            errors.push({
              rule: 'post-links-reconciliation',
              file: originFile,
              postId,
              message: `post_links.domain_reversed mismatch for post "${postId}" domain "${domainLower}": expected ${JSON.stringify(expectedReversed)}, got ${JSON.stringify(domainReversed)}.`,
            });
          }
        }
      }

      for (const post of posts) {
        const expectedEntries = extractExpectedPostLinkEntries(post.content);
        if (expectedEntries.length === 0) continue;

        const actualRows = postLinksByPostId.get(post.id) ?? [];
        const originFile = postToFile.get(post.id) ?? 'post_links';
        if (actualRows.length === 0) {
          errors.push({
            rule: 'post-links-reconciliation',
            file: originFile,
            postId: post.id,
            message: `Post "${post.id}" (${originFile}) contains ${expectedEntries.length} external link(s) but has no post_links rows.`,
          });
          continue;
        }

        const actualDomainSet = new Set(
          actualRows.map((entry) => entry.domainLower),
        );
        const missingDomains = [
          ...new Set(
            expectedEntries
              .map((entry) => entry.domainLower)
              .filter((domain) => !actualDomainSet.has(domain)),
          ),
        ];
        if (missingDomains.length > 0) {
          errors.push({
            rule: 'post-links-reconciliation',
            file: originFile,
            postId: post.id,
            message: `Post "${post.id}" (${originFile}) is missing post_links entries for domain(s): ${missingDomains.join(', ')}.`,
          });
        }
      }
    }

    const topics = tableExists(db, 'trend_topics')
      ? db
          .prepare('SELECT id, post_id, news_items_json FROM trend_topics')
          .all()
      : [];
    const topicLinkedPostIds = new Set();
    for (const topic of topics) {
      if (typeof topic.post_id === 'string' && topic.post_id.trim()) {
        topicLinkedPostIds.add(topic.post_id.trim());
      }
    }

    for (const post of posts) {
      const originFile = postToFile.get(post.id);

      if (
        hasLanguageColumn &&
        post.author_id === 'official_trends' &&
        !languageFlaggedPostIds.has(post.id)
      ) {
        const rawLang = typeof post.language === 'string' ? post.language : '';
        if (
          !rawLang ||
          rawLang !== rawLang.trim() ||
          !SUPPORTED_POST_LANGUAGES.has(rawLang)
        ) {
          languageFlaggedPostIds.add(post.id);
          errors.push({
            rule: 'post-language',
            file: originFile ?? 'migrations',
            postId: post.id,
            message: `official_trends post "${post.id}" (${originFile ?? 'unknown migration'}) must have a non-empty supported language after all migrations (${Array.from(SUPPORTED_POST_LANGUAGES).join(', ')}); got ${JSON.stringify(post.language ?? null)}.`,
          });
        }
      }

      const parsedPrefix = originFile ? parseMigrationPrefix(originFile) : null;
      const isTaxonomyGatedBatch =
        parsedPrefix !== null &&
        parsedPrefix.num > taxonomyRequiredAfterPrefix &&
        TREND_MIGRATION_RE.test(originFile ?? '');
      const shouldCheckTaxonomy =
        post.author_id === 'official_trends' &&
        (isTaxonomyGatedBatch || enforcePostReplayTaxonomy);

      if (shouldCheckTaxonomy) {
        const fileLabel = originFile ?? 'migrations';
        const postTableTagSet = postTagsByPostId.get(post.id) ?? new Set();
        const postTableTags = [...postTableTagSet];

        let parsedTagsJson = null;
        if (typeof post.tags_json !== 'string' || !post.tags_json.trim()) {
          errors.push({
            rule: 'tags-json-consistency',
            file: fileLabel,
            postId: post.id,
            message: `Post "${post.id}" in ${fileLabel} is missing a valid JSON array in tags_json.`,
          });
        } else {
          try {
            const parsed = JSON.parse(post.tags_json);
            if (!Array.isArray(parsed)) {
              errors.push({
                rule: 'tags-json-consistency',
                file: fileLabel,
                postId: post.id,
                message: `Post "${post.id}" in ${fileLabel} must store a JSON array in tags_json.`,
              });
            } else {
              parsedTagsJson = parsed.map((t) =>
                typeof t === 'string' ? t.trim() : '',
              );
            }
          } catch (err) {
            errors.push({
              rule: 'tags-json-consistency',
              file: fileLabel,
              postId: post.id,
              message: `Post "${post.id}" in ${fileLabel} has invalid JSON in tags_json: ${err.message}`,
            });
          }
        }

        if (parsedTagsJson !== null) {
          const seenJsonTags = new Set();
          const duplicateJsonTags = [];
          const emptyJsonTags = [];
          for (const t of parsedTagsJson) {
            if (!t) {
              emptyJsonTags.push(t);
              continue;
            }
            if (seenJsonTags.has(t)) {
              duplicateJsonTags.push(t);
            }
            seenJsonTags.add(t);
          }

          const missingInPostTags = [...seenJsonTags].filter(
            (t) => !postTableTagSet.has(t),
          );
          const extraInPostTags = [...postTableTagSet].filter(
            (t) => !seenJsonTags.has(t),
          );

          if (
            emptyJsonTags.length > 0 ||
            duplicateJsonTags.length > 0 ||
            missingInPostTags.length > 0 ||
            extraInPostTags.length > 0
          ) {
            errors.push({
              rule: 'tags-json-consistency',
              file: fileLabel,
              postId: post.id,
              message: `Post "${post.id}" in ${fileLabel} has mismatched tags_json and post_tags (duplicates=${JSON.stringify(duplicateJsonTags)}, missingInPostTags=${JSON.stringify(missingInPostTags)}, extraInPostTags=${JSON.stringify(extraInPostTags)}).`,
            });
          }
        }

        const allPostTags = new Set([
          ...postTableTagSet,
          ...(parsedTagsJson ?? []).filter(Boolean),
        ]);
        for (const tag of allPostTags) {
          const canonicalTarget = TOPIC_ALIAS_LOWER_MAP.get(tag.toLowerCase());
          if (canonicalTarget) {
            errors.push({
              rule: 'deprecated-topic-alias',
              file: fileLabel,
              postId: post.id,
              message: `Post "${post.id}" in ${fileLabel} uses deprecated topic alias "${tag}"; use canonical topic "${canonicalTarget}" instead.`,
            });
          }
        }

        const isPublicPost = (post.visibility ?? 'public') === 'public';
        if (isPublicPost) {
          const hasIndexableTopic = postTableTags.some(
            (tag) =>
              (topicPostsCountMap.get(tag) ?? 0) >= minIndexableTopicPosts,
          );
          if (!hasIndexableTopic) {
            errors.push({
              rule: 'orphan-only-topic-post',
              file: fileLabel,
              postId: post.id,
              message: `Post "${post.id}" in ${fileLabel} has no indexable topic (posts_count >= ${minIndexableTopicPosts}); tags=${JSON.stringify(postTableTags)}. Include at least 1 canonical pillar or reused topic.`,
            });
          }
          const hasCanonicalPillarTopic = postTableTags.some((tag) =>
            CANONICAL_PILLAR_TOPICS_LOWER_SET.has(tag.toLowerCase()),
          );
          if (!hasCanonicalPillarTopic) {
            errors.push({
              rule: 'missing-canonical-pillar-topic',
              file: fileLabel,
              postId: post.id,
              message: `Post "${post.id}" in ${fileLabel} has no canonical pillar topic in CANONICAL_PILLAR_TOPICS; tags=${JSON.stringify(postTableTags)}. Include at least 1 canonical pillar topic.`,
            });
          }
          if (enforcePostReplayOrphanCleanup) {
            const orphanTags = postTableTags.filter(
              (tag) =>
                (topicPostsCountMap.get(tag) ?? 0) < minIndexableTopicPosts,
            );
            if (orphanTags.length > 0) {
              errors.push({
                rule: 'orphan-topic-tag',
                file: fileLabel,
                postId: post.id,
                message: `Post "${post.id}" in ${fileLabel} retains single-post orphan topic tag(s) ${JSON.stringify(orphanTags)} with posts_count < ${minIndexableTopicPosts}.`,
              });
            }
          }
        }
      }

      if (!originFile || !TREND_MIGRATION_RE.test(originFile)) continue;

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
        const trimmedImagesJson =
          typeof post.images_json === 'string' ? post.images_json.trim() : '';
        const isClearedByFixMigration =
          clearedCoverPostIds.has(post.id) &&
          coverUrl === '' &&
          trimmedImagesJson === '[]';

        if (!isClearedByFixMigration) {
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
            !allowedCoverUrls.has(normalizeUrl(coverUrl)) &&
            !isLegacyNarrowCoverAllowed(
              coverUrl,
              originFile,
              legacyNarrowCoverAllowlist,
            )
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
              legacyNarrowCoverAllowlist,
            ),
          );
        }
      }

      // Rule 5: Strict tags-parity, topic-linkage, and editorial-structure gates (> strictTrendContentAfterPrefix)
      if (
        post.author_id === 'official_trends' &&
        parsedPrefix !== null &&
        parsedPrefix.num > strictTrendContentAfterPrefix
      ) {
        errors.push(
          ...validateTagsParity(
            originFile,
            post.id,
            post.tags_json,
            postTagsByPostId.get(post.id),
          ),
        );

        if (!topicLinkedPostIds.has(post.id)) {
          errors.push({
            rule: 'topic-linkage',
            file: originFile,
            postId: post.id,
            message: `Post "${post.id}" in ${originFile} must have at least one linked trend_topics row with post_id = "${post.id}".`,
          });
        }

        errors.push(
          ...validateEditorialStructure(originFile, post.id, post.content),
        );
      }
    }

    // Extract reference URLs from trend_topics.news_items_json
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

function readUint16BE(bytes, offset) {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint16LE(bytes, offset) {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint24LE(bytes, offset) {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

function readUint32BE(bytes, offset) {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function readUint32LE(bytes, offset) {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function readAscii(bytes, offset, length) {
  let out = '';
  for (let i = 0; i < length && offset + i < bytes.length; i += 1) {
    out += String.fromCharCode(bytes[offset + i]);
  }
  return out;
}

function parsePngDimensions(bytes) {
  if (bytes.length < 24) return null;
  if (
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4e ||
    bytes[3] !== 0x47 ||
    bytes[4] !== 0x0d ||
    bytes[5] !== 0x0a ||
    bytes[6] !== 0x1a ||
    bytes[7] !== 0x0a
  ) {
    return null;
  }
  if (readAscii(bytes, 12, 4) !== 'IHDR') return null;
  const width = readUint32BE(bytes, 16);
  const height = readUint32BE(bytes, 20);
  if (!width || !height) return null;
  return { width, height, format: 'png' };
}

function parseJpegDimensions(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return null;
  }
  let offset = 2;
  while (offset + 1 < bytes.length) {
    while (offset < bytes.length && bytes[offset] !== 0xff) {
      offset += 1;
    }
    while (offset < bytes.length && bytes[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= bytes.length) break;

    const marker = bytes[offset];
    offset += 1;

    if (marker === 0xd9 || marker === 0xda) {
      // EOI or SOS (image scan data begins)
      break;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      continue;
    }

    if (offset + 2 > bytes.length) break;
    const segLen = readUint16BE(bytes, offset);
    if (segLen < 2) break;

    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);

    if (isSof) {
      if (offset + 7 > bytes.length) return null;
      const height = readUint16BE(bytes, offset + 3);
      const width = readUint16BE(bytes, offset + 5);
      if (width > 0 && height > 0) {
        return { width, height, format: 'jpeg' };
      }
      return null;
    }

    offset += segLen;
  }
  return null;
}

function parseWebpDimensions(bytes) {
  if (bytes.length < 30) return null;
  if (readAscii(bytes, 0, 4) !== 'RIFF' || readAscii(bytes, 8, 4) !== 'WEBP') {
    return null;
  }
  const chunkType = readAscii(bytes, 12, 4);
  if (chunkType === 'VP8X') {
    const width = readUint24LE(bytes, 24) + 1;
    const height = readUint24LE(bytes, 27) + 1;
    if (width > 0 && height > 0) {
      return { width, height, format: 'webp' };
    }
    return null;
  }
  if (chunkType === 'VP8 ') {
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) {
      return null;
    }
    const width = readUint16LE(bytes, 26) & 0x3fff;
    const height = readUint16LE(bytes, 28) & 0x3fff;
    if (width > 0 && height > 0) {
      return { width, height, format: 'webp' };
    }
    return null;
  }
  if (chunkType === 'VP8L') {
    if (bytes[20] !== 0x2f) return null;
    const bits = readUint32LE(bytes, 21);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    if (width > 0 && height > 0) {
      return { width, height, format: 'webp' };
    }
    return null;
  }
  return null;
}

function parseAvifDimensions(bytes) {
  if (bytes.length < 16 || readAscii(bytes, 4, 4) !== 'ftyp') {
    return null;
  }
  const ftypSize = readUint32BE(bytes, 0);
  if (ftypSize < 12 || ftypSize > bytes.length) return null;
  const brands = readAscii(bytes, 8, Math.min(ftypSize - 8, 64));
  if (!/(avif|avis|mif1|heic|heix)/i.test(brands)) {
    return null;
  }

  let best = null;
  const containerBoxes = new Set(['meta', 'iprp', 'ipco']);

  function scanBoxes(start, end) {
    let offset = start;
    while (offset + 8 <= end) {
      let boxSize = readUint32BE(bytes, offset);
      const boxType = readAscii(bytes, offset + 4, 4);
      let headerSize = 8;

      if (boxSize === 1) {
        if (offset + 16 > end) break;
        const hi = readUint32BE(bytes, offset + 8);
        const lo = readUint32BE(bytes, offset + 12);
        boxSize = hi * 2 ** 32 + lo;
        headerSize = 16;
      } else if (boxSize === 0) {
        boxSize = end - offset;
      }

      if (boxSize < headerSize || offset + boxSize > end) {
        // Still try descending into truncated container boxes (e.g. from Range fetch)
        if (containerBoxes.has(boxType)) {
          const childStart =
            boxType === 'meta' ? offset + headerSize + 4 : offset + headerSize;
          if (childStart < end) {
            scanBoxes(childStart, end);
          }
        }
        break;
      }

      const payloadStart = offset + headerSize;
      const boxEnd = offset + boxSize;

      if (boxType === 'ispe' && payloadStart + 12 <= boxEnd) {
        const width = readUint32BE(bytes, payloadStart + 4);
        const height = readUint32BE(bytes, payloadStart + 8);
        if (width > 0 && height > 0 && (!best || width > best.width)) {
          best = { width, height, format: 'avif' };
        }
      } else if (containerBoxes.has(boxType)) {
        const childStart = boxType === 'meta' ? payloadStart + 4 : payloadStart;
        if (childStart < boxEnd) {
          scanBoxes(childStart, boxEnd);
        }
      }

      offset = boxEnd;
    }
  }

  scanBoxes(0, bytes.length);
  return best;
}

/**
 * Parse real pixel dimensions (width, height) from binary image bytes.
 * Supports PNG, JPEG, WebP (VP8/VP8L/VP8X), and AVIF.
 */
export function parseImageDimensions(input) {
  if (!input) return null;
  const bytes =
    input instanceof Uint8Array
      ? input
      : input instanceof ArrayBuffer
        ? new Uint8Array(input)
        : ArrayBuffer.isView(input)
          ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
          : null;
  if (!bytes || bytes.length < 4) return null;

  return (
    parsePngDimensions(bytes) ||
    parseJpegDimensions(bytes) ||
    parseWebpDimensions(bytes) ||
    parseAvifDimensions(bytes)
  );
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readResponseBytesCapped(response, maxBytes) {
  if (!response.body || typeof response.body.getReader !== 'function') {
    const ab = await response.arrayBuffer();
    const bytes = new Uint8Array(ab);
    return bytes.byteLength > maxBytes ? bytes.subarray(0, maxBytes) : bytes;
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        const remaining = maxBytes - total;
        const slice =
          value.byteLength > remaining ? value.subarray(0, remaining) : value;
        chunks.push(slice);
        total += slice.byteLength;
      }
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Ignore stream cancel errors
    }
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

async function fetchWithRetry(url, init, options) {
  const {
    fetchImpl = globalThis.fetch,
    timeoutMs = DEFAULT_LIVE_COVER_TIMEOUT_MS,
    maxRetries = DEFAULT_LIVE_COVER_RETRIES,
    retryDelayMs = 300,
  } = options;

  let lastError = null;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, {
        ...init,
        redirect: 'follow',
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (TRANSIENT_HTTP_STATUSES.has(res.status) && attempt < maxRetries) {
        try {
          await res.body?.cancel?.();
        } catch {
          // Ignore cancel error
        }
        if (retryDelayMs > 0) {
          await sleep(retryDelayMs * (attempt + 1));
        }
        continue;
      }

      return { response: res, transientError: null };
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < maxRetries && retryDelayMs > 0) {
        await sleep(retryDelayMs * (attempt + 1));
      }
    }
  }

  return {
    response: null,
    transientError:
      lastError instanceof Error ? lastError.message : String(lastError),
  };
}

/**
 * Probe a single live cover URL for reachability, image/* Content-Type,
 * hotlink Referer behavior, and real pixel width >= minWidth.
 */
export async function probeLiveCoverUrl(url, options = {}) {
  const {
    fetchImpl = globalThis.fetch,
    timeoutMs = DEFAULT_LIVE_COVER_TIMEOUT_MS,
    maxRetries = DEFAULT_LIVE_COVER_RETRIES,
    retryDelayMs = 300,
    minWidth = MIN_COVER_WIDTH,
    prodReferer = process.env.PROD_REFERER?.trim() || DEFAULT_PROD_REFERER,
    checkReferer = true,
    userAgent = DEFAULT_LIVE_COVER_USER_AGENT,
    accept = DEFAULT_LIVE_COVER_ACCEPT,
  } = options;

  const warnings = [];
  const baseHeaders = {
    Accept: accept,
    'User-Agent': userAgent,
  };

  // Primary probe: no Referer, ranged request to minimize bandwidth
  let primary = await fetchWithRetry(
    url,
    {
      method: 'GET',
      headers: {
        ...baseHeaders,
        Range: `bytes=0-${LIVE_COVER_RANGE_BYTES}`,
      },
      referrerPolicy: 'no-referrer',
    },
    { fetchImpl, timeoutMs, maxRetries, retryDelayMs },
  );

  // If server rejects Range with 416, retry once without Range header
  if (primary.response && primary.response.status === 416) {
    try {
      await primary.response.body?.cancel?.();
    } catch {
      // Ignore
    }
    primary = await fetchWithRetry(
      url,
      {
        method: 'GET',
        headers: baseHeaders,
        referrerPolicy: 'no-referrer',
      },
      { fetchImpl, timeoutMs, maxRetries, retryDelayMs },
    );
  }

  if (primary.transientError || !primary.response) {
    warnings.push({
      rule: 'live-cover-transient',
      message: `Transient network/timeout error probing "${url}" after ${maxRetries + 1} attempts: ${primary.transientError || 'unknown error'}`,
    });
    return { ok: true, transient: true, warnings, error: null };
  }

  const res = primary.response;
  if (TRANSIENT_HTTP_STATUSES.has(res.status)) {
    try {
      await res.body?.cancel?.();
    } catch {
      // Ignore
    }
    warnings.push({
      rule: 'live-cover-transient',
      message: `Transient HTTP ${res.status} probing "${url}" after ${maxRetries + 1} attempts; skipping hard failure.`,
    });
    return {
      ok: true,
      transient: true,
      status: res.status,
      warnings,
      error: null,
    };
  }

  if (res.status !== 200 && res.status !== 206) {
    try {
      await res.body?.cancel?.();
    } catch {
      // Ignore
    }
    return {
      ok: false,
      status: res.status,
      warnings,
      error: {
        rule: 'live-cover-unreachable',
        message: `Live cover URL "${url}" returned HTTP ${res.status} without Referer.`,
      },
    };
  }

  const contentType = (res.headers.get('content-type') || '').trim();
  if (!/^image\//i.test(contentType)) {
    try {
      await res.body?.cancel?.();
    } catch {
      // Ignore
    }
    return {
      ok: false,
      status: res.status,
      contentType,
      warnings,
      error: {
        rule: 'live-cover-content-type',
        message: `Live cover URL "${url}" returned non-image Content-Type "${contentType || '(empty)'}".`,
      },
    };
  }

  let bytes = await readResponseBytesCapped(res, LIVE_COVER_FALLBACK_MAX_BYTES);
  let dims = parseImageDimensions(bytes);

  // If initial 206 Range response lacked dimension headers (e.g. large EXIF before SOF), retry full GET
  if (!dims && res.status === 206) {
    const fullProbe = await fetchWithRetry(
      url,
      {
        method: 'GET',
        headers: baseHeaders,
        referrerPolicy: 'no-referrer',
      },
      { fetchImpl, timeoutMs, maxRetries: 1, retryDelayMs },
    );
    if (fullProbe.response && fullProbe.response.status === 200) {
      bytes = await readResponseBytesCapped(
        fullProbe.response,
        LIVE_COVER_FALLBACK_MAX_BYTES,
      );
      dims = parseImageDimensions(bytes);
    }
  }

  if (dims) {
    if (dims.width < minWidth) {
      return {
        ok: false,
        status: res.status,
        contentType,
        width: dims.width,
        height: dims.height,
        format: dims.format,
        warnings,
        error: {
          rule: 'live-cover-width',
          message: `Live cover URL "${url}" width is ${dims.width}px (${dims.width}x${dims.height} ${dims.format}), below required ${minWidth}px minimum.`,
        },
      };
    }
  } else {
    warnings.push({
      rule: 'live-cover-dimensions-unknown',
      message: `Could not parse pixel dimensions for "${url}" (Content-Type: ${contentType}); allowing without hard failure.`,
    });
  }

  // Secondary probe: check anti-hotlink behavior when sending production Referer
  let refererBlocked = false;
  if (checkReferer && prodReferer) {
    let refProbe = await fetchWithRetry(
      url,
      {
        method: 'HEAD',
        headers: {
          ...baseHeaders,
          Referer: prodReferer,
        },
      },
      { fetchImpl, timeoutMs, maxRetries: 0, retryDelayMs: 0 },
    );
    if (
      refProbe.response &&
      (refProbe.response.status === 405 || refProbe.response.status === 501)
    ) {
      refProbe = await fetchWithRetry(
        url,
        {
          method: 'GET',
          headers: {
            ...baseHeaders,
            Referer: prodReferer,
            Range: 'bytes=0-1023',
          },
        },
        { fetchImpl, timeoutMs, maxRetries: 0, retryDelayMs: 0 },
      );
    }
    if (refProbe.response) {
      const refStatus = refProbe.response.status;
      const refCt = (
        refProbe.response.headers.get('content-type') || ''
      ).trim();
      try {
        await refProbe.response.body?.cancel?.();
      } catch {
        // Ignore
      }
      if (
        (refStatus !== 200 &&
          refStatus !== 206 &&
          !TRANSIENT_HTTP_STATUSES.has(refStatus)) ||
        ((refStatus === 200 || refStatus === 206) &&
          refCt &&
          !/^image\//i.test(refCt))
      ) {
        refererBlocked = true;
        warnings.push({
          rule: 'live-cover-hotlink-referer',
          message: `Cover URL "${url}" succeeds without Referer but fails with Referer "${prodReferer}" (HTTP ${refStatus}, Content-Type: "${refCt || '(empty)'}"); ensure no-referrer is preserved.`,
        });
      }
    }
  }

  return {
    ok: true,
    status: res.status,
    contentType,
    width: dims?.width ?? null,
    height: dims?.height ?? null,
    format: dims?.format ?? null,
    refererBlocked,
    warnings,
    error: null,
  };
}

async function runWithConcurrencyPool(items, concurrency, worker) {
  const limit = Math.max(1, concurrency);
  let cursor = 0;
  async function runner() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      await worker(items[idx], idx);
    }
  }
  const workers = Array.from({ length: Math.min(limit, items.length) }, () =>
    runner(),
  );
  await Promise.all(workers);
}

/**
 * Validate live cover URLs (HTTP 200/206, image/* MIME, Referer hotlink check, real pixel width >= 1200)
 * for specified (or all new) *seed_trends*.sql migrations.
 */
export async function validateLiveTrendCovers(options = {}) {
  const {
    migrationsDir = DEFAULT_MIGRATIONS_DIR,
    files: targetFiles = null,
    fetchImpl = globalThis.fetch,
    timeoutMs = DEFAULT_LIVE_COVER_TIMEOUT_MS,
    concurrency = DEFAULT_LIVE_COVER_CONCURRENCY,
    maxRetries = DEFAULT_LIVE_COVER_RETRIES,
    retryDelayMs = 300,
    minWidth = MIN_COVER_WIDTH,
    prodReferer = process.env.PROD_REFERER?.trim() || DEFAULT_PROD_REFERER,
    checkReferer = true,
  } = options;

  if (!fs.existsSync(migrationsDir)) {
    return {
      ok: false,
      checkedUrls: 0,
      allowlistedUrls: 0,
      warnings: [],
      errors: [
        {
          rule: 'setup',
          file: migrationsDir,
          message: `Migrations directory not found: ${migrationsDir}`,
        },
      ],
    };
  }

  const allFiles = fs
    .readdirSync(migrationsDir)
    .filter((name) => name.endsWith('.sql'))
    .sort();

  const normalizedTargets = Array.isArray(targetFiles)
    ? new Set(
        targetFiles
          .map((f) => path.basename(String(f).trim()))
          .filter((f) => f && f.endsWith('.sql')),
      )
    : null;

  if (normalizedTargets && normalizedTargets.size === 0) {
    return {
      ok: true,
      checkedUrls: 0,
      allowlistedUrls: 0,
      warnings: [],
      errors: [],
    };
  }

  const sqlByFile = new Map();
  const allowedCoverUrlsByFile = new Map();
  for (const file of allFiles) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    sqlByFile.set(file, sql);
    allowedCoverUrlsByFile.set(file, extractAllowedCoverUrls(sql));
  }

  const db = new DatabaseSync(':memory:');
  const postToFile = new Map();
  const postModifiedByFiles = new Map(); // postId -> Set<file>
  const urlTargets = new Map(); // url -> Array<{ file, postId, field }>
  let allowlistedUrls = 0;

  try {
    const hasColumn = (table, col) =>
      db
        .prepare(`PRAGMA table_info(${table})`)
        .all()
        .some((c) => c.name === col);

    const readPostsSnapshot = () => {
      const snapshot = new Map();
      if (!tableExists(db, 'posts')) return snapshot;
      const selectCols = hasColumn('posts', 'images_json')
        ? 'id, image_url, images_json'
        : "id, image_url, '' AS images_json";
      for (const row of db.prepare(`SELECT ${selectCols} FROM posts`).all()) {
        snapshot.set(row.id, {
          image_url: row.image_url ?? '',
          images_json: row.images_json ?? '',
        });
      }
      return snapshot;
    };

    for (const file of allFiles) {
      const beforePosts = readPostsSnapshot();
      db.exec(sqlByFile.get(file));
      const afterPosts = readPostsSnapshot();
      for (const [postId, cur] of afterPosts.entries()) {
        const prev = beforePosts.get(postId);
        if (!prev) {
          postToFile.set(postId, file);
        } else if (
          prev.image_url !== cur.image_url ||
          prev.images_json !== cur.images_json
        ) {
          if (!postModifiedByFiles.has(postId)) {
            postModifiedByFiles.set(postId, new Set());
          }
          postModifiedByFiles.get(postId).add(file);
        }
      }
    }

    const posts = tableExists(db, 'posts')
      ? db.prepare('SELECT id, image_url, images_json FROM posts').all()
      : [];

    for (const post of posts) {
      const originFile = postToFile.get(post.id);
      if (!originFile || !TREND_MIGRATION_RE.test(originFile)) continue;
      const modifiedFiles = postModifiedByFiles.get(post.id);
      const matchedTargetFile = normalizedTargets
        ? normalizedTargets.has(originFile)
          ? originFile
          : modifiedFiles
            ? [...modifiedFiles].find((f) => normalizedTargets.has(f))
            : null
        : originFile;
      if (normalizedTargets && !matchedTargetFile) continue;

      const allowedCoverUrls = new Set(
        allowedCoverUrlsByFile.get(originFile) ?? [],
      );
      if (modifiedFiles) {
        for (const mf of modifiedFiles) {
          for (const allowed of allowedCoverUrlsByFile.get(mf) ?? []) {
            allowedCoverUrls.add(allowed);
          }
        }
      }

      const candidateEntries = [];
      if (typeof post.image_url === 'string' && post.image_url.trim()) {
        candidateEntries.push({
          field: 'image_url',
          url: post.image_url.trim(),
        });
      }
      if (typeof post.images_json === 'string' && post.images_json.trim()) {
        try {
          const parsedImages = JSON.parse(post.images_json);
          if (Array.isArray(parsedImages)) {
            for (let i = 0; i < parsedImages.length; i += 1) {
              const item = parsedImages[i];
              if (
                item &&
                typeof item === 'object' &&
                !Array.isArray(item) &&
                typeof item.url === 'string' &&
                item.url.trim()
              ) {
                candidateEntries.push({
                  field: `images_json[${i}]`,
                  url: item.url.trim(),
                });
              }
            }
          }
        } catch {
          // Malformed JSON is handled by offline validation
        }
      }

      const seenForPost = new Set();
      for (const entry of candidateEntries) {
        if (!isValidHttpsUrl(entry.url)) continue;
        if (seenForPost.has(entry.url)) continue;
        seenForPost.add(entry.url);

        if (
          allowedCoverUrls.has(entry.url) ||
          allowedCoverUrls.has(normalizeUrl(entry.url))
        ) {
          allowlistedUrls += 1;
          continue;
        }

        if (!urlTargets.has(entry.url)) {
          urlTargets.set(entry.url, []);
        }
        urlTargets.get(entry.url).push({
          file: originFile,
          postId: post.id,
          field: entry.field,
        });
      }
    }
  } finally {
    db.close();
  }

  const uniqueUrls = [...urlTargets.keys()];
  const errors = [];
  const warnings = [];

  await runWithConcurrencyPool(uniqueUrls, concurrency, async (url) => {
    const result = await probeLiveCoverUrl(url, {
      fetchImpl,
      timeoutMs,
      maxRetries,
      retryDelayMs,
      minWidth,
      prodReferer,
      checkReferer,
    });
    const refs = urlTargets.get(url) ?? [];
    for (const warn of result.warnings ?? []) {
      for (const ref of refs) {
        warnings.push({
          rule: warn.rule,
          file: ref.file,
          postId: ref.postId,
          url,
          message: warn.message,
        });
      }
    }
    if (!result.ok && result.error) {
      for (const ref of refs) {
        errors.push({
          rule: result.error.rule,
          file: ref.file,
          postId: ref.postId,
          url,
          message: result.error.message,
        });
      }
    }
  });

  return {
    ok: errors.length === 0,
    checkedUrls: uniqueUrls.length,
    allowlistedUrls,
    warnings,
    errors,
  };
}

export function parseCliArgs(argv) {
  const args = {
    checkLiveCovers: false,
    files: null,
    timeoutMs: DEFAULT_LIVE_COVER_TIMEOUT_MS,
    concurrency: DEFAULT_LIVE_COVER_CONCURRENCY,
    maxRetries: DEFAULT_LIVE_COVER_RETRIES,
  };

  const collectedFiles = [];
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--check-live-covers') {
      args.checkLiveCovers = true;
    } else if (token === '--files') {
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        i += 1;
        for (const part of next.split(',')) {
          const trimmed = part.trim();
          if (trimmed) collectedFiles.push(trimmed);
        }
      }
    } else if (token.startsWith('--files=')) {
      const val = token.slice('--files='.length);
      for (const part of val.split(',')) {
        const trimmed = part.trim();
        if (trimmed) collectedFiles.push(trimmed);
      }
    } else if (token === '--timeout-ms' && argv[i + 1]) {
      const n = Number.parseInt(argv[i + 1], 10);
      if (Number.isFinite(n) && n > 0) args.timeoutMs = n;
      i += 1;
    } else if (token === '--concurrency' && argv[i + 1]) {
      const n = Number.parseInt(argv[i + 1], 10);
      if (Number.isFinite(n) && n > 0) args.concurrency = n;
      i += 1;
    } else if (token === '--retries' && argv[i + 1]) {
      const n = Number.parseInt(argv[i + 1], 10);
      if (Number.isFinite(n) && n >= 0) args.maxRetries = n;
      i += 1;
    }
  }

  if (collectedFiles.length > 0) {
    args.files = collectedFiles;
  }

  return args;
}

async function runCli() {
  const cliArgs = parseCliArgs(process.argv.slice(2));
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

  if (cliArgs.checkLiveCovers) {
    const liveResult = await validateLiveTrendCovers({
      files: cliArgs.files,
      timeoutMs: cliArgs.timeoutMs,
      concurrency: cliArgs.concurrency,
      maxRetries: cliArgs.maxRetries,
    });

    for (const warn of liveResult.warnings) {
      const postTag = warn.postId ? ` [post=${warn.postId}]` : '';
      console.warn(
        `  [WARN][${warn.rule}] ${warn.file}${postTag}: ${warn.message}`,
      );
    }

    if (!liveResult.ok) {
      const ruleCounts = new Map();
      for (const err of liveResult.errors) {
        ruleCounts.set(err.rule, (ruleCounts.get(err.rule) ?? 0) + 1);
      }
      const breakdown = [...ruleCounts.entries()]
        .map(([rule, count]) => `${rule}=${count}`)
        .join(', ');
      console.error(
        `[validate-trend-migrations] LIVE COVER CHECK FAILED with ${liveResult.errors.length} violation(s) (checked=${liveResult.checkedUrls}, warnings=${liveResult.warnings.length}, ${breakdown}):`,
      );
      for (const err of liveResult.errors) {
        const postTag = err.postId ? ` [post=${err.postId}]` : '';
        console.error(
          `  - [${err.rule}] ${err.file}${postTag}: ${err.message}`,
        );
      }
      process.exit(1);
    }

    console.log(
      `[validate-trend-migrations] LIVE COVER CHECK PASSED (checked=${liveResult.checkedUrls}, allowlisted=${liveResult.allowlistedUrls}, warnings=${liveResult.warnings.length})`,
    );
  }
}

const isMainModule =
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  await runCli();
}
