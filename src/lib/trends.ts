import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import {
  CANONICAL_PILLAR_TOPICS,
  resolveCanonicalTopicTag,
} from '../../shared/topic-taxonomy';
import {
  decodeHtmlEntities,
  fetchSafeExternalBytes,
  fetchSafeExternalHtml,
  isBlockedSsrfHost,
  iterateMetaTags,
} from './external-fetch';
import { parseImageDimensions } from './image-dimensions';
import {
  OFFICIAL_TRENDS_AVATAR_URL,
  OFFICIAL_TRENDS_BADGE,
  OFFICIAL_TRENDS_EMAIL,
  OFFICIAL_TRENDS_HANDLE,
  OFFICIAL_TRENDS_NICKNAME,
  OFFICIAL_TRENDS_USER_ID,
} from './official';
import { buildInsertPostLinksStatements } from './post-links';
import { buildInsertPostTagsStatements } from './post-tags';
import {
  MAX_IMAGE_ALT_LENGTH,
  mergePostTags,
  type PostImageItem,
} from './validation';

export { isBlockedSsrfHost };

export const SUPPORTED_TREND_GEOS = [
  'US',
  'TW',
  'HK',
  'JP',
  'SG',
  'GB',
] as const;
export type TrendGeo = (typeof SUPPORTED_TREND_GEOS)[number];

export const SUPPORTED_TREND_FILTER_MODES = [
  'tech_only',
  'balanced',
  'all',
] as const;
export type TrendFilterMode = (typeof SUPPORTED_TREND_FILTER_MODES)[number];

export const TREND_FETCH_TIMEOUT_MS = 8_000;
export const TREND_COVER_FETCH_TIMEOUT_MS = 4_000;
export const TREND_COVER_PROBE_TIMEOUT_MS = 3_000;
export const TREND_COVER_PROBE_MAX_BYTES = 64 * 1024;
export const TREND_COVER_MAX_HTML_BYTES = 160 * 1024;
export const TREND_COVER_CONCURRENCY = 4;
export const TREND_COVER_SYNC_BUDGET_MS = 7_000;
const TREND_COVER_MAX_REDIRECTS = 3;
const TREND_COVER_MAX_NEWS_URLS = 3;
const D1_TREND_LOOKUP_CHUNK_SIZE = 20;
const D1_IN_QUERY_CHUNK_SIZE = 50;
const D1_BATCH_STATEMENT_CHUNK_SIZE = 50;
const TREND_USER_AGENT =
  'Mozilla/5.0 (compatible; atd-v1-community-trends/1.0; +https://trends.google.com)';

const GEO_LABELS: Record<TrendGeo, string> = {
  US: '美国 (US)',
  TW: '中国台湾 (TW)',
  HK: '中国香港 (HK)',
  JP: '日本 (JP)',
  SG: '新加坡 (SG)',
  GB: '英国 (GB)',
};

export interface TrendConfig {
  enabled: boolean;
  geo: TrendGeo;
  maxPostsPerRun: number;
  filterMode: TrendFilterMode;
  dedupWindowHours: number;
  updatedAt: string;
}

interface TrendConfigRow {
  id: number;
  enabled: number;
  geo: string;
  max_posts_per_run: number;
  filter_mode: string;
  dedup_window_hours: number;
  updated_at: string;
}

export interface TrendNewsItem {
  title: string;
  url: string;
  source: string;
  snippet: string;
  picture: string;
}

export interface ParsedTrendItem {
  title: string;
  approxTraffic: string;
  approxTrafficNum: number;
  pubDate: string;
  link: string;
  description: string;
  picture: string;
  newsItems: TrendNewsItem[];
}

export interface ScoredTrendItem extends ParsedTrendItem {
  normalizedSlug: string;
  normalizedTag: string;
  relevanceScore: number;
  matchedKeywords: string[];
  categoryTag: string;
}

export interface TrendRunSummary {
  id: string;
  triggerSource: 'cron' | 'manual';
  geo: string;
  status: 'running' | 'success' | 'skipped' | 'failed';
  fetchedCount: number;
  matchedCount: number;
  publishedCount: number;
  updatedCount: number;
  errorMessage: string;
  startedAt: string;
  finishedAt: string | null;
}

export interface TrendTopicSummary {
  id: string;
  trendKey: string;
  geo: string;
  rawTitle: string;
  normalizedTag: string;
  approxTraffic: string;
  approxTrafficNum: number;
  relevanceScore: number;
  sourceAttribution: string;
  status: string;
  postId: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  newsItems: TrendNewsItem[];
}

export interface TrendPipelineHealth {
  totalPublishedPosts: number;
  latestPublishedAt: string | null;
  isStaleOver6h: boolean;
  missingCoverCount: number;
  missingLanguageCount: number;
}

const TREND_PIPELINE_STALE_MS = 6 * 60 * 60 * 1000;

export interface RunTrendsSyncOptions {
  triggerSource: 'cron' | 'manual';
  force?: boolean;
  publishPosts?: boolean;
  geo?: TrendGeo;
  maxPostsPerRun?: number;
  filterMode?: TrendFilterMode;
  dedupWindowHours?: number;
  now?: Date;
  fetchImpl?: typeof fetch;
  rssXmlOverride?: string;
  coverConcurrency?: number;
  coverFetchTimeoutMs?: number;
  coverSyncBudgetMs?: number;
}

export interface RunTrendsSyncResult {
  run: TrendRunSummary;
  publishedPostIds: string[];
}

const DEFAULT_TREND_CATEGORY_TAG = '行业观察';
const CANONICAL_PILLAR_TOPIC_LOWER_MAP = new Map<string, string>(
  CANONICAL_PILLAR_TOPICS.map((topic) => [topic.toLowerCase(), topic]),
);

function resolveCanonicalPillarTopic(rawTag: string): string | null {
  const resolved = resolveCanonicalTopicTag(rawTag);
  if (!resolved) return null;
  return CANONICAL_PILLAR_TOPIC_LOWER_MAP.get(resolved.toLowerCase()) ?? null;
}

const ASCII_WORD_KEYWORDS: ReadonlyArray<{
  keyword: string;
  weight: number;
  category: string;
}> = [
  { keyword: 'ai', weight: 28, category: '人工智能' },
  { keyword: 'llm', weight: 32, category: '人工智能' },
  { keyword: 'gpt', weight: 30, category: '人工智能' },
  { keyword: 'openai', weight: 35, category: '人工智能' },
  { keyword: 'chatgpt', weight: 32, category: '人工智能' },
  { keyword: 'claude', weight: 35, category: '人工智能' },
  { keyword: 'anthropic', weight: 35, category: '人工智能' },
  { keyword: 'gemini', weight: 30, category: '人工智能' },
  { keyword: 'deepseek', weight: 35, category: '人工智能' },
  { keyword: 'llama', weight: 28, category: '人工智能' },
  { keyword: 'mistral', weight: 30, category: '人工智能' },
  { keyword: 'copilot', weight: 30, category: '人工智能' },
  { keyword: 'cursor', weight: 28, category: '人工智能' },
  { keyword: 'agent', weight: 18, category: '人工智能' },
  { keyword: 'nvidia', weight: 32, category: '半导体' },
  { keyword: 'gpu', weight: 30, category: '半导体' },
  { keyword: 'cpu', weight: 24, category: '半导体' },
  { keyword: 'amd', weight: 28, category: '半导体' },
  { keyword: 'intel', weight: 26, category: '半导体' },
  { keyword: 'tsmc', weight: 28, category: '半导体' },
  { keyword: 'semiconductor', weight: 28, category: '半导体' },
  { keyword: 'chip', weight: 20, category: '半导体' },
  { keyword: 'cloudflare', weight: 36, category: '云计算' },
  { keyword: 'vercel', weight: 34, category: '软件工程' },
  { keyword: 'supabase', weight: 34, category: '云计算' },
  { keyword: 'aws', weight: 30, category: '云计算' },
  { keyword: 'azure', weight: 28, category: '云计算' },
  { keyword: 'gcp', weight: 28, category: '云计算' },
  { keyword: 'cloud', weight: 20, category: '云计算' },
  { keyword: 'docker', weight: 32, category: '云计算' },
  { keyword: 'kubernetes', weight: 34, category: '云计算' },
  { keyword: 'k8s', weight: 34, category: '云计算' },
  { keyword: 'linux', weight: 30, category: '开源生态' },
  { keyword: 'github', weight: 34, category: '开源生态' },
  { keyword: 'gitlab', weight: 30, category: '开源生态' },
  { keyword: 'git', weight: 24, category: '开源生态' },
  { keyword: 'opensource', weight: 32, category: '开源生态' },
  { keyword: 'rust', weight: 30, category: '软件工程' },
  { keyword: 'golang', weight: 32, category: '软件工程' },
  { keyword: 'typescript', weight: 34, category: '软件工程' },
  { keyword: 'javascript', weight: 30, category: '软件工程' },
  { keyword: 'python', weight: 30, category: '软件工程' },
  { keyword: 'react', weight: 32, category: '软件工程' },
  { keyword: 'nextjs', weight: 34, category: '软件工程' },
  { keyword: 'vue', weight: 28, category: '软件工程' },
  { keyword: 'svelte', weight: 30, category: '软件工程' },
  { keyword: 'vite', weight: 30, category: '软件工程' },
  { keyword: 'tailwind', weight: 30, category: '软件工程' },
  { keyword: 'nodejs', weight: 30, category: '软件工程' },
  { keyword: 'deno', weight: 30, category: '软件工程' },
  { keyword: 'bun', weight: 26, category: '软件工程' },
  { keyword: 'sqlite', weight: 32, category: '基础设施' },
  { keyword: 'postgres', weight: 32, category: '基础设施' },
  { keyword: 'postgresql', weight: 34, category: '基础设施' },
  { keyword: 'redis', weight: 30, category: '基础设施' },
  { keyword: 'database', weight: 24, category: '基础设施' },
  { keyword: 'graphql', weight: 28, category: '软件工程' },
  { keyword: 'wasm', weight: 32, category: '软件工程' },
  { keyword: 'webassembly', weight: 32, category: '软件工程' },
  { keyword: 'api', weight: 24, category: '软件工程' },
  { keyword: 'sdk', weight: 26, category: '软件工程' },
  { keyword: 'cli', weight: 24, category: '软件工程' },
  { keyword: 'ide', weight: 24, category: '软件工程' },
  { keyword: 'vscode', weight: 32, category: '软件工程' },
  { keyword: 'apple', weight: 22, category: '行业观察' },
  { keyword: 'wwdc', weight: 30, category: '行业观察' },
  { keyword: 'ios', weight: 24, category: '行业观察' },
  { keyword: 'macos', weight: 26, category: '行业观察' },
  { keyword: 'android', weight: 24, category: '行业观察' },
  { keyword: 'google', weight: 22, category: '行业观察' },
  { keyword: 'microsoft', weight: 24, category: '行业观察' },
  { keyword: 'meta', weight: 20, category: '行业观察' },
  { keyword: 'robotics', weight: 26, category: '行业观察' },
  { keyword: 'quantum', weight: 26, category: '行业观察' },
  { keyword: 'cybersecurity', weight: 32, category: '网络安全' },
  { keyword: 'vulnerability', weight: 30, category: '网络安全' },
  { keyword: 'cve', weight: 30, category: '网络安全' },
  { keyword: 'ransomware', weight: 28, category: '网络安全' },
  { keyword: 'breach', weight: 22, category: '网络安全' },
  { keyword: 'saas', weight: 24, category: '行业观察' },
  { keyword: 'startup', weight: 20, category: '行业观察' },
  { keyword: 'developer', weight: 28, category: '软件工程' },
  { keyword: 'programming', weight: 28, category: '软件工程' },
  { keyword: 'framework', weight: 24, category: '软件工程' },
  { keyword: 'browser', weight: 22, category: '软件工程' },
  { keyword: 'chrome', weight: 22, category: '软件工程' },
  { keyword: 'firefox', weight: 24, category: '软件工程' },
  { keyword: 'software', weight: 22, category: '行业观察' },
  { keyword: 'tech', weight: 18, category: '行业观察' },
];

const PHRASE_KEYWORDS: ReadonlyArray<{
  keyword: string;
  weight: number;
  category: string;
}> = [
  { keyword: 'open source', weight: 32, category: '开源生态' },
  { keyword: 'next.js', weight: 34, category: '软件工程' },
  { keyword: 'node.js', weight: 32, category: '软件工程' },
  { keyword: 'zero-day', weight: 32, category: '网络安全' },
  { keyword: 'machine learning', weight: 32, category: '人工智能' },
  { keyword: 'artificial intelligence', weight: 32, category: '人工智能' },
  { keyword: '人工智能', weight: 32, category: '人工智能' },
  { keyword: '大模型', weight: 32, category: '人工智能' },
  { keyword: '开源', weight: 30, category: '开源生态' },
  { keyword: '芯片', weight: 28, category: '半导体' },
  { keyword: '半导体', weight: 28, category: '半导体' },
  { keyword: '云计算', weight: 30, category: '云计算' },
  { keyword: '前端', weight: 28, category: '软件工程' },
  { keyword: '后端', weight: 28, category: '软件工程' },
  { keyword: '架构', weight: 24, category: '软件工程' },
  { keyword: '程序员', weight: 28, category: '软件工程' },
  { keyword: '开发者', weight: 28, category: '软件工程' },
  { keyword: '编程语言', weight: 28, category: '软件工程' },
  { keyword: '数据库', weight: 28, category: '基础设施' },
  { keyword: '网络安全', weight: 30, category: '网络安全' },
];

const BLACKLIST_ASCII_WORDS = [
  'nba',
  'nfl',
  'mlb',
  'nhl',
  'fifa',
  'ufc',
  'wwe',
  'playoffs',
  'lottery',
  'powerball',
  'horoscope',
  'zodiac',
  'kardashian',
  'bachelorette',
  'oscars',
  'grammy',
  'emmys',
  'hurricane',
  'tornado',
];

const BLACKLIST_PHRASES = [
  'premier league',
  'champions league',
  'world cup',
  'super bowl',
  'mega millions',
  'box office',
  'weather warning',
  'real housewives',
  '彩票',
  '星座',
  '八卦',
  '娱乐圈',
  '比分',
];

export function isValidTrendGeo(value: unknown): value is TrendGeo {
  return (
    typeof value === 'string' &&
    (SUPPORTED_TREND_GEOS as readonly string[]).includes(
      value.trim().toUpperCase(),
    )
  );
}

export function isValidTrendFilterMode(
  value: unknown,
): value is TrendFilterMode {
  return (
    typeof value === 'string' &&
    (SUPPORTED_TREND_FILTER_MODES as readonly string[]).includes(value.trim())
  );
}

function mapConfigRow(row: TrendConfigRow): TrendConfig {
  const geo = isValidTrendGeo(row.geo) ? row.geo : 'US';
  const filterMode = isValidTrendFilterMode(row.filter_mode)
    ? row.filter_mode
    : 'tech_only';
  return {
    enabled: Boolean(row.enabled),
    geo,
    maxPostsPerRun: Math.max(
      1,
      Math.min(10, Number(row.max_posts_per_run) || 3),
    ),
    filterMode,
    dedupWindowHours: Math.max(
      24,
      Math.min(168, Number(row.dedup_window_hours) || 72),
    ),
    updatedAt: row.updated_at,
  };
}

export async function ensureTrendConfig(db: D1Database): Promise<TrendConfig> {
  const existing = await db
    .prepare('SELECT * FROM trend_config WHERE id = 1')
    .first<TrendConfigRow>();
  if (existing) {
    return mapConfigRow(existing);
  }

  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `INSERT OR IGNORE INTO trend_config
       (id, enabled, geo, max_posts_per_run, filter_mode, dedup_window_hours, updated_at)
       VALUES (1, 1, 'US', 3, 'tech_only', 72, ?)`,
    )
    .bind(nowIso)
    .run();

  const row = await db
    .prepare('SELECT * FROM trend_config WHERE id = 1')
    .first<TrendConfigRow>();
  if (!row) {
    return {
      enabled: true,
      geo: 'US',
      maxPostsPerRun: 3,
      filterMode: 'tech_only',
      dedupWindowHours: 72,
      updatedAt: nowIso,
    };
  }
  return mapConfigRow(row);
}

export async function updateTrendConfig(
  db: D1Database,
  patch: Partial<{
    enabled: boolean;
    geo: TrendGeo;
    maxPostsPerRun: number;
    filterMode: TrendFilterMode;
    dedupWindowHours: number;
  }>,
): Promise<TrendConfig> {
  const current = await ensureTrendConfig(db);
  const next: TrendConfig = {
    enabled: patch.enabled ?? current.enabled,
    geo: patch.geo ?? current.geo,
    maxPostsPerRun: patch.maxPostsPerRun ?? current.maxPostsPerRun,
    filterMode: patch.filterMode ?? current.filterMode,
    dedupWindowHours: patch.dedupWindowHours ?? current.dedupWindowHours,
    updatedAt: new Date().toISOString(),
  };

  await db
    .prepare(
      `UPDATE trend_config
       SET enabled = ?, geo = ?, max_posts_per_run = ?, filter_mode = ?, dedup_window_hours = ?, updated_at = ?
       WHERE id = 1`,
    )
    .bind(
      next.enabled ? 1 : 0,
      next.geo,
      next.maxPostsPerRun,
      next.filterMode,
      next.dedupWindowHours,
      next.updatedAt,
    )
    .run();

  return next;
}

async function ensureOfficialTrendsAccount(db: D1Database): Promise<void> {
  const existing = await db
    .prepare('SELECT id FROM users WHERE id = ? LIMIT 1')
    .bind(OFFICIAL_TRENDS_USER_ID)
    .first<{ id: string }>();
  if (existing) return;

  const seedTime = '2025-01-02T00:00:00.000Z';
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        OFFICIAL_TRENDS_USER_ID,
        OFFICIAL_TRENDS_EMAIL,
        OFFICIAL_TRENDS_NICKNAME,
        OFFICIAL_TRENDS_NICKNAME.toLowerCase(),
        OFFICIAL_TRENDS_HANDLE,
        seedTime,
        seedTime,
      ),
    db
      .prepare(
        `INSERT OR IGNORE INTO user_profiles (user_id, avatar_url, bio, updated_at)
         VALUES (?, ?, ?, ?)`,
      )
      .bind(
        OFFICIAL_TRENDS_USER_ID,
        OFFICIAL_TRENDS_AVATAR_URL,
        'dev社区官方热点趋势观察账号，定期同步全球开发者与科技热点讨论。',
        seedTime,
      ),
    db
      .prepare(
        `INSERT OR IGNORE INTO official_accounts (user_id, handle, badge_label, description, is_feedback_account, created_at)
         VALUES (?, ?, ?, ?, 0, ?)`,
      )
      .bind(
        OFFICIAL_TRENDS_USER_ID,
        OFFICIAL_TRENDS_HANDLE,
        OFFICIAL_TRENDS_BADGE,
        'dev社区官方热点观察账号',
        seedTime,
      ),
  ]);
}

function decodeXmlEntities(input: string): string {
  const withoutCdata = input.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return decodeHtmlEntities(withoutCdata)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractFirstTagText(xml: string, tagName: string): string {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(
    `<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`,
    'i',
  );
  const match = xml.match(regex);
  if (!match) return '';
  return decodeXmlEntities(match[1]);
}

export function parseApproxTrafficNumber(raw: string): number {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[,+\s]/g, '');
  if (!cleaned) return 0;
  const match = cleaned.match(/^(\d+(?:\.\d+)?)([KMB])?$/);
  if (!match) {
    const digits = cleaned.replace(/[^\d]/g, '');
    return digits ? Number.parseInt(digits, 10) || 0 : 0;
  }
  const base = Number.parseFloat(match[1]);
  const unit = match[2];
  if (!Number.isFinite(base)) return 0;
  if (unit === 'K') return Math.round(base * 1_000);
  if (unit === 'M') return Math.round(base * 1_000_000);
  if (unit === 'B') return Math.round(base * 1_000_000_000);
  return Math.round(base);
}

export const MAX_TREND_IMAGE_URL_LENGTH = 1024;
export const MAX_TREND_NEWS_URL_LENGTH = 500;
export const MAX_TREND_HEADLINE_LENGTH = 80;
export const MIN_TREND_COVER_WIDTH = 1200;
const MAX_TREND_POST_CONTENT_LENGTH = 4900;
const TREND_HEADLINE_PREFIX = '【热点观察】';
const TREND_COVER_WIDTH_QUERY_KEYS = new Set(['w', 'width', 'resize']);
const LOW_QUALITY_TREND_HOST_RE =
  /(?:^|[.-])(encrypted-tbn\d*|thumb|thumbnail|thumbs|logo|favicon)(?:$|[.-])/i;
const LOW_QUALITY_TREND_PATH_RE =
  /(?:^|[/._-])(thumb|thumbnail|thumbs|logo|favicon|encrypted-tbn\d*)(?:$|[/._-])/i;
const WORDPRESS_DIMENSION_SUFFIX_RE = /-(\d{3,5})x(\d{3,5})(?=\.[a-z0-9]+$)/i;
const GSMARENA_DIMENSION_PATH_RE = /\/-(\d{3,5})x(\d{3,5})w\d+(?:\/|$)/i;
const CLOUDINARY_WIDTH_TOKEN_RE = /(?:^|[/,&=?])w_(\d{3,5})(?=$|[/,&])/gi;
const PATH_WIDTH_SEGMENT_RE =
  /\/(?:news|resize|page|webcover)\/(\d{3,5})(?:\/|$)/gi;
const PATH_W_SUFFIX_SEGMENT_RE = /\/(\d{3,5})w(?:\/|$)/gi;
const SIZE_WXH_TOKEN_RE = /(?:^|[._/-])size_(\d{3,5})x(\d{3,5})(?=$|[._/-])/gi;

function recordMinWidth(
  current: number | null,
  candidate: number,
): number | null {
  if (!Number.isFinite(candidate) || candidate <= 0) return current;
  return current === null || candidate < current ? candidate : current;
}

export function extractExplicitCoverWidth(parsed: URL): number | null {
  let minWidth: number | null = null;
  for (const [key, rawValue] of parsed.searchParams.entries()) {
    const lowerKey = key.toLowerCase();
    const trimmedValue = rawValue.trim();
    if (!trimmedValue) continue;

    if (TREND_COVER_WIDTH_QUERY_KEYS.has(lowerKey)) {
      const match =
        lowerKey === 'resize'
          ? /^(\d+)(?:\s*[,x×]\s*\d*)?$/i.exec(trimmedValue)
          : /^(\d+)(?:px)?$/i.exec(trimmedValue);
      if (match) {
        minWidth = recordMinWidth(minWidth, Number.parseInt(match[1], 10));
      }
    }

    // Cloudinary / CNN style transform tokens inside query params (e.g. ?q=w_800,c_fill)
    for (const match of trimmedValue.matchAll(CLOUDINARY_WIDTH_TOKEN_RE)) {
      minWidth = recordMinWidth(minWidth, Number.parseInt(match[1], 10));
    }
  }

  const pathname = parsed.pathname;

  // WordPress filename dimension suffix (e.g. -1024x648.jpg, -927x524.webp)
  const wpMatch = WORDPRESS_DIMENSION_SUFFIX_RE.exec(pathname);
  if (wpMatch) {
    minWidth = recordMinWidth(minWidth, Number.parseInt(wpMatch[1], 10));
  }

  // GSMArena style dimension path segment (e.g. /-952x498w6/)
  const gsmMatch = GSMARENA_DIMENSION_PATH_RE.exec(pathname);
  if (gsmMatch) {
    minWidth = recordMinWidth(minWidth, Number.parseInt(gsmMatch[1], 10));
  }

  // Cloudinary / CNN style w_NNN in pathname (e.g. /w_600,h_400,c_scale/)
  for (const match of pathname.matchAll(CLOUDINARY_WIDTH_TOKEN_RE)) {
    minWidth = recordMinWidth(minWidth, Number.parseInt(match[1], 10));
  }

  // Path width segments: /news/NNN/, /resize/NNN/, /page/NNN/, /WebCover/NNN/
  for (const match of pathname.matchAll(PATH_WIDTH_SEGMENT_RE)) {
    minWidth = recordMinWidth(minWidth, Number.parseInt(match[1], 10));
  }

  // Path NNNw width segments (e.g. /960w/)
  for (const match of pathname.matchAll(PATH_W_SUFFIX_SEGMENT_RE)) {
    minWidth = recordMinWidth(minWidth, Number.parseInt(match[1], 10));
  }

  // Size tokens (e.g. .size_800x450.)
  for (const match of pathname.matchAll(SIZE_WXH_TOKEN_RE)) {
    minWidth = recordMinWidth(minWidth, Number.parseInt(match[1], 10));
  }

  return minWidth;
}

/**
 * Check whether an image URL is low-quality or invalid:
 * rejects malformed URLs, non-https: URLs, low-quality host/path tokens
 * (encrypted-tbn*, thumb, thumbnail, thumbs, logo, favicon),
 * and narrow explicit width query params (w/width/resize < 1200).
 */
export function isLowResTrendThumbnailUrl(url: string): boolean {
  if (typeof url !== 'string') return true;
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://')) return true;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return true;
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname) {
    return true;
  }
  if (
    LOW_QUALITY_TREND_HOST_RE.test(parsed.hostname) ||
    LOW_QUALITY_TREND_PATH_RE.test(parsed.pathname)
  ) {
    return true;
  }
  const explicitWidth = extractExplicitCoverWidth(parsed);
  if (explicitWidth !== null && explicitWidth < MIN_TREND_COVER_WIDTH) {
    return true;
  }
  return false;
}

/**
 * Strictly validate that a URL uses the https: protocol and fits within maxLength.
 * Rejects http:, javascript:, data:, malformed, whitespace-containing, or overlong URLs.
 */
export function sanitizeHttpsUrl(raw: string, maxLength: number): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLength || /\s/.test(trimmed)) {
    return '';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || !parsed.hostname) {
      return '';
    }
    return trimmed;
  } catch {
    return '';
  }
}

/**
 * Strictly validate a public HTTPS URL (optionally resolved against baseUrl)
 * with anti-SSRF protections: requires https:, standard port (443), no embedded credentials,
 * no private/loopback/local hostnames, and length <= maxLength.
 */
export function sanitizePublicHttpsUrl(
  raw: string,
  maxLength: number,
  baseUrl?: string,
): string {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) {
    return '';
  }
  try {
    const parsed = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    if (parsed.protocol !== 'https:' || !parsed.hostname) {
      return '';
    }
    if (parsed.username || parsed.password) {
      return '';
    }
    if (parsed.port !== '' && parsed.port !== '443') {
      return '';
    }
    if (isBlockedSsrfHost(parsed.hostname)) {
      return '';
    }
    const normalized = parsed.toString();
    if (normalized.length > maxLength || /\s/.test(normalized)) {
      return '';
    }
    return normalized;
  } catch {
    return '';
  }
}

/**
 * Extract a validated public HTTPS HD cover image URL from HTML metadata.
 * Prefers og:image:secure_url / og:image over twitter:image / twitter:image:src,
 * parses grouped og:image:width / og:image:height metadata to skip narrow (< 1200px) candidates,
 * supports arbitrary attribute order, HTML entity decoding, and relative URL resolution,
 * while rejecting SSRF hosts, non-HTTPS URLs, and low-res CDN thumbnail URLs.
 */
export function extractCoverImageFromHtml(
  html: string,
  baseUrl: string,
): string {
  if (!html || !baseUrl) return '';
  const safeBase = sanitizePublicHttpsUrl(baseUrl, MAX_TREND_NEWS_URL_LENGTH);
  if (!safeBase) return '';

  interface OgImageGroup {
    urls: string[];
    width: number | null;
    height: number | null;
    hasSecureUrl: boolean;
  }

  const ogGroups: OgImageGroup[] = [];
  let currentOgGroup: OgImageGroup | null = null;
  const twitterCandidates: string[] = [];

  for (const attrs of iterateMetaTags(html)) {
    const key = (attrs.property || attrs.name || '').trim().toLowerCase();
    const rawContent = attrs.content;
    if (!key || !rawContent) continue;

    if (key === 'og:image' || key === 'og:image:url') {
      currentOgGroup = {
        urls: [rawContent],
        width: null,
        height: null,
        hasSecureUrl: false,
      };
      ogGroups.push(currentOgGroup);
    } else if (key === 'og:image:secure_url') {
      if (currentOgGroup && !currentOgGroup.hasSecureUrl) {
        currentOgGroup.urls.unshift(rawContent);
        currentOgGroup.hasSecureUrl = true;
      } else {
        currentOgGroup = {
          urls: [rawContent],
          width: null,
          height: null,
          hasSecureUrl: true,
        };
        ogGroups.push(currentOgGroup);
      }
    } else if (key === 'og:image:width' && currentOgGroup) {
      const parsedWidth = Number.parseInt(rawContent.trim(), 10);
      if (Number.isFinite(parsedWidth) && parsedWidth > 0) {
        currentOgGroup.width = parsedWidth;
      }
    } else if (key === 'og:image:height' && currentOgGroup) {
      const parsedHeight = Number.parseInt(rawContent.trim(), 10);
      if (Number.isFinite(parsedHeight) && parsedHeight > 0) {
        currentOgGroup.height = parsedHeight;
      }
    } else if (key === 'twitter:image' || key === 'twitter:image:src') {
      twitterCandidates.push(rawContent);
    }
  }

  const explicitHdOgUrls: string[] = [];
  const unknownWidthOgUrls: string[] = [];
  for (const group of ogGroups) {
    if (group.width !== null && group.width < MIN_TREND_COVER_WIDTH) {
      continue;
    }
    if (group.width !== null && group.width >= MIN_TREND_COVER_WIDTH) {
      explicitHdOgUrls.push(...group.urls);
    } else {
      unknownWidthOgUrls.push(...group.urls);
    }
  }

  for (const raw of [
    ...explicitHdOgUrls,
    ...unknownWidthOgUrls,
    ...twitterCandidates,
  ]) {
    const decoded = decodeHtmlEntities(raw);
    const resolved = sanitizePublicHttpsUrl(
      decoded,
      MAX_TREND_IMAGE_URL_LENGTH,
      safeBase,
    );
    if (resolved && !isLowResTrendThumbnailUrl(resolved)) {
      return resolved;
    }
  }

  return '';
}

export interface ProbeTrendCoverImageResult {
  ok: boolean;
  isHdCover: boolean;
  width: number | null;
  height: number | null;
  format: string | null;
  reason:
    | 'hd_verified'
    | 'too_narrow'
    | 'invalid_url'
    | 'http_error'
    | 'invalid_content_type'
    | 'unparseable_dimensions'
    | 'timeout_or_network';
}

/**
 * Perform a bounded, Workers-compatible live probe of a candidate cover image URL:
 * validates anti-SSRF rules, sends Range: bytes=0-65535 (degrading to capped GET on 416),
 * verifies HTTP 200/206 + image/* Content-Type, and parses real binary header dimensions.
 * Only marks isHdCover: true when parsed width >= MIN_TREND_COVER_WIDTH (1200px).
 */
export async function probeTrendCoverImage(
  imageUrl: string,
  options?: {
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    maxBytes?: number;
    signal?: AbortSignal;
  },
): Promise<ProbeTrendCoverImageResult> {
  const safeUrl = sanitizePublicHttpsUrl(imageUrl, MAX_TREND_IMAGE_URL_LENGTH);
  if (!safeUrl || isLowResTrendThumbnailUrl(safeUrl)) {
    return {
      ok: false,
      isHdCover: false,
      width: null,
      height: null,
      format: null,
      reason: 'invalid_url',
    };
  }
  if (options?.signal?.aborted) {
    return {
      ok: false,
      isHdCover: false,
      width: null,
      height: null,
      format: null,
      reason: 'timeout_or_network',
    };
  }

  const maxBytes = Math.max(
    1024,
    options?.maxBytes ?? TREND_COVER_PROBE_MAX_BYTES,
  );
  const timeoutMs = Math.max(
    50,
    options?.timeoutMs ?? TREND_COVER_PROBE_TIMEOUT_MS,
  );

  try {
    const res = await fetchSafeExternalBytes(safeUrl, {
      fetchImpl: options?.fetchImpl,
      timeoutMs,
      maxRedirects: TREND_COVER_MAX_REDIRECTS,
      maxBytes,
      userAgent: TREND_USER_AGENT,
      accept: 'image/avif,image/webp,image/*,*/*;q=0.8',
      rangeHeader: `bytes=0-${maxBytes - 1}`,
      fallbackOn416: true,
      requiredContentTypePrefix: 'image/',
      httpsOnly: true,
      signal: options?.signal,
    });

    if (!res.ok) {
      const reason =
        res.reason === 'http_error'
          ? 'http_error'
          : res.reason === 'invalid_content_type'
            ? 'invalid_content_type'
            : res.reason === 'blocked_or_unsupported_url' ||
                res.reason === 'redirect_error'
              ? 'invalid_url'
              : 'timeout_or_network';
      return {
        ok: false,
        isHdCover: false,
        width: null,
        height: null,
        format: null,
        reason,
      };
    }

    const dims = parseImageDimensions(res.bytes);
    if (!dims) {
      return {
        ok: false,
        isHdCover: false,
        width: null,
        height: null,
        format: null,
        reason: 'unparseable_dimensions',
      };
    }

    if (dims.width < MIN_TREND_COVER_WIDTH) {
      return {
        ok: false,
        isHdCover: false,
        width: dims.width,
        height: dims.height,
        format: dims.format,
        reason: 'too_narrow',
      };
    }

    return {
      ok: true,
      isHdCover: true,
      width: dims.width,
      height: dims.height,
      format: dims.format,
      reason: 'hd_verified',
    };
  } catch {
    return {
      ok: false,
      isHdCover: false,
      width: null,
      height: null,
      format: null,
      reason: 'timeout_or_network',
    };
  }
}

/**
 * Fetch an article page with timeout, redirect validation, anti-SSRF DoH checks,
 * and response byte-size limits, then extract its HD og:image / twitter:image URL.
 * Never throws: returns '' on any network error, timeout, DNS failure, or invalid response.
 */
export async function fetchArticleCoverImage(
  articleUrl: string,
  options?: {
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    maxHtmlBytes?: number;
    signal?: AbortSignal;
  },
): Promise<string> {
  const timeoutMs = Math.max(
    50,
    options?.timeoutMs ?? TREND_COVER_FETCH_TIMEOUT_MS,
  );
  const maxHtmlBytes = Math.max(
    1024,
    options?.maxHtmlBytes ?? TREND_COVER_MAX_HTML_BYTES,
  );
  const externalSignal = options?.signal;
  if (externalSignal?.aborted) return '';

  const safeInitialUrl = sanitizePublicHttpsUrl(
    articleUrl,
    MAX_TREND_NEWS_URL_LENGTH,
  );
  if (!safeInitialUrl) return '';

  try {
    const result = await fetchSafeExternalHtml(safeInitialUrl, {
      fetchImpl: options?.fetchImpl,
      timeoutMs,
      maxRedirects: TREND_COVER_MAX_REDIRECTS,
      maxBytes: maxHtmlBytes,
      userAgent: TREND_USER_AGENT,
      accept: 'text/html, application/xhtml+xml;q=0.9, */*;q=0.1',
      allowedContentTypes: ['text/html', 'application/xhtml+xml', 'text/plain'],
      allowEmptyContentType: true,
      httpsOnly: true,
      signal: externalSignal,
      stopWhen: (html) => /<\/head>/i.test(html),
    });

    if (!result.ok) return '';

    const safeFinalUrl = sanitizePublicHttpsUrl(
      result.finalUrl,
      MAX_TREND_NEWS_URL_LENGTH,
    );
    if (!safeFinalUrl) return '';

    return extractCoverImageFromHtml(result.html, safeFinalUrl);
  } catch {
    return '';
  }
}

/**
 * Resolve preferred HTTPS image URL for a trend item from RSS fields only:
 * prefers item-level <ht:picture>, falling back to the first valid <ht:news_item_picture>.
 */
export function resolveTrendImageUrl(
  item: Pick<ParsedTrendItem, 'picture' | 'newsItems'>,
): string {
  const itemPic = sanitizeHttpsUrl(
    item.picture ?? '',
    MAX_TREND_IMAGE_URL_LENGTH,
  );
  if (itemPic) return itemPic;
  for (const news of item.newsItems) {
    const newsPic = sanitizeHttpsUrl(
      news.picture ?? '',
      MAX_TREND_IMAGE_URL_LENGTH,
    );
    if (newsPic) return newsPic;
  }
  return '';
}

/**
 * Resolve the best available cover image for a trend item:
 * 1. Attempt to extract a high-resolution og:image / twitter:image from reference news URLs
 *    and live-probe its HTTP status, image/* Content-Type, and binary pixel width >= 1200px.
 * 2. Fall back to Google Trends RSS <ht:picture> / <ht:news_item_picture> if unavailable
 *    and live-probe it before marking isHdCover: true.
 */
export async function resolveTrendCoverImage(
  item: Pick<ParsedTrendItem, 'picture' | 'newsItems'>,
  options?: {
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    maxHtmlBytes?: number;
    signal?: AbortSignal;
  },
): Promise<{ imageUrl: string; isHdCover: boolean }> {
  const probeTimeoutMs = options?.timeoutMs
    ? Math.min(options.timeoutMs, TREND_COVER_PROBE_TIMEOUT_MS)
    : TREND_COVER_PROBE_TIMEOUT_MS;

  const buildFallback = async (): Promise<{
    imageUrl: string;
    isHdCover: boolean;
  }> => {
    const fallback = resolveTrendImageUrl(item);
    if (
      !fallback ||
      isLowResTrendThumbnailUrl(fallback) ||
      options?.signal?.aborted
    ) {
      return {
        imageUrl: '',
        isHdCover: false,
      };
    }
    const probe = await probeTrendCoverImage(fallback, {
      fetchImpl: options?.fetchImpl,
      timeoutMs: probeTimeoutMs,
      signal: options?.signal,
    });
    if (!probe.isHdCover) {
      return {
        imageUrl: '',
        isHdCover: false,
      };
    }
    return {
      imageUrl: fallback,
      isHdCover: true,
    };
  };

  if (options?.signal?.aborted) {
    return { imageUrl: '', isHdCover: false };
  }

  const fetchVerifiedArticleCover = async (
    articleUrl: string,
    signal?: AbortSignal,
  ): Promise<string> => {
    const coverUrl = await fetchArticleCoverImage(articleUrl, {
      fetchImpl: options?.fetchImpl,
      timeoutMs: options?.timeoutMs,
      maxHtmlBytes: options?.maxHtmlBytes,
      signal,
    });
    if (!coverUrl || signal?.aborted) return '';
    const probe = await probeTrendCoverImage(coverUrl, {
      fetchImpl: options?.fetchImpl,
      timeoutMs: probeTimeoutMs,
      signal,
    });
    return probe.isHdCover ? coverUrl : '';
  };

  const candidateUrls: string[] = [];
  const seenUrls = new Set<string>();
  for (const news of item.newsItems) {
    const safeNewsUrl = sanitizePublicHttpsUrl(
      news.url ?? '',
      MAX_TREND_NEWS_URL_LENGTH,
    );
    if (!safeNewsUrl || seenUrls.has(safeNewsUrl)) continue;
    seenUrls.add(safeNewsUrl);
    candidateUrls.push(safeNewsUrl);
    if (candidateUrls.length >= TREND_COVER_MAX_NEWS_URLS) break;
  }

  if (candidateUrls.length === 0) {
    return buildFallback();
  }

  if (candidateUrls.length === 1) {
    const coverUrl = await fetchVerifiedArticleCover(
      candidateUrls[0],
      options?.signal,
    );
    if (coverUrl) {
      return { imageUrl: coverUrl, isHdCover: true };
    }
    return buildFallback();
  }

  const controllers = candidateUrls.map(() => new AbortController());
  const externalSignal = options?.signal;
  const onExternalAbort = () => {
    for (const ctrl of controllers) {
      if (!ctrl.signal.aborted) {
        ctrl.abort();
      }
    }
  };
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  const results: Array<string | undefined> = new Array(
    candidateUrls.length,
  ).fill(undefined);

  const abortLowerPriority = (startIndex: number) => {
    for (let j = startIndex; j < controllers.length; j += 1) {
      if (!controllers[j].signal.aborted) {
        controllers[j].abort();
      }
    }
  };

  try {
    const winner = await new Promise<string>((resolve) => {
      let settled = false;

      const tryResolve = () => {
        if (settled) return;
        for (let k = 0; k < results.length; k += 1) {
          const val = results[k];
          if (val === undefined) {
            return;
          }
          if (val !== '') {
            settled = true;
            abortLowerPriority(k + 1);
            resolve(val);
            return;
          }
        }
        settled = true;
        resolve('');
      };

      for (let i = 0; i < candidateUrls.length; i += 1) {
        const idx = i;
        void fetchVerifiedArticleCover(
          candidateUrls[idx],
          controllers[idx].signal,
        ).then((coverUrl) => {
          results[idx] = coverUrl;
          if (coverUrl) {
            abortLowerPriority(idx + 1);
          }
          tryResolve();
        });
      }
    });

    if (winner) {
      return { imageUrl: winner, isHdCover: true };
    }
    return buildFallback();
  } finally {
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

function chunkArray<T>(items: readonly T[], chunkSize: number): T[][] {
  const chunks: T[][] = [];
  const step = Math.max(1, chunkSize);
  for (let i = 0; i < items.length; i += step) {
    chunks.push(items.slice(i, i + step));
  }
  return chunks;
}

async function runWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  if (items.length === 0) return results;

  let nextIndex = 0;
  const workerCount = Math.min(Math.max(1, concurrency), items.length);
  const workers = Array.from({ length: workerCount }, async () => {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await worker(items[currentIndex], currentIndex);
    }
  });

  await Promise.all(workers);
  return results;
}

/**
 * Defensive, Workers-compatible XML parser for Google Trends RSS feeds.
 */
export function parseGoogleTrendsRss(xml: string): ParsedTrendItem[] {
  if (!xml || typeof xml !== 'string') return [];
  const items: ParsedTrendItem[] = [];
  const itemPattern = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;

  for (const match of xml.matchAll(itemPattern)) {
    const rawItemXml = match[1] ?? '';
    const newsItems: TrendNewsItem[] = [];
    const newsPattern = /<ht:news_item\b[^>]*>([\s\S]*?)<\/ht:news_item>/gi;
    for (const newsMatch of rawItemXml.matchAll(newsPattern)) {
      const newsXml = newsMatch[1] ?? '';
      const newsTitle = extractFirstTagText(newsXml, 'ht:news_item_title');
      if (!newsTitle) continue;
      newsItems.push({
        title: newsTitle.slice(0, 160),
        url: sanitizeHttpsUrl(
          extractFirstTagText(newsXml, 'ht:news_item_url'),
          MAX_TREND_NEWS_URL_LENGTH,
        ),
        source: extractFirstTagText(newsXml, 'ht:news_item_source').slice(
          0,
          80,
        ),
        snippet: extractFirstTagText(newsXml, 'ht:news_item_snippet').slice(
          0,
          240,
        ),
        picture: sanitizeHttpsUrl(
          extractFirstTagText(newsXml, 'ht:news_item_picture'),
          MAX_TREND_IMAGE_URL_LENGTH,
        ),
      });
      if (newsItems.length >= 5) break;
    }

    // Remove nested <ht:news_item> blocks before extracting item-level title/link/picture
    const itemHeaderXml = rawItemXml.replace(newsPattern, '');
    const title = extractFirstTagText(itemHeaderXml, 'title');
    if (!title) continue;

    const approxTraffic = extractFirstTagText(
      itemHeaderXml,
      'ht:approx_traffic',
    );
    const pubDate = extractFirstTagText(itemHeaderXml, 'pubDate');
    const link = extractFirstTagText(itemHeaderXml, 'link');
    const description = extractFirstTagText(itemHeaderXml, 'description');
    const picture = sanitizeHttpsUrl(
      extractFirstTagText(itemHeaderXml, 'ht:picture'),
      MAX_TREND_IMAGE_URL_LENGTH,
    );

    items.push({
      title: title.slice(0, 120),
      approxTraffic: approxTraffic.slice(0, 40),
      approxTrafficNum: parseApproxTrafficNumber(approxTraffic),
      pubDate: pubDate.slice(0, 80),
      link: link.slice(0, 500),
      description: description.slice(0, 300),
      picture,
      newsItems,
    });
  }

  return items;
}

export function normalizeTrendSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\u4e00-\u9fa5a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function buildTrendTag(title: string): string {
  const compact = title
    .trim()
    .replace(/[^\u4e00-\u9fa5a-zA-Z0-9_-]+/g, '')
    .slice(0, 20);
  return compact || DEFAULT_TREND_CATEGORY_TAG;
}

function hasAsciiWord(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
  return regex.test(text);
}

export function scoreTrendItem(
  item: ParsedTrendItem,
  filterMode: TrendFilterMode,
): ScoredTrendItem | null {
  const titleText = item.title.toLowerCase();
  const contextText = [
    item.description,
    ...item.newsItems.map((n) => `${n.title} ${n.snippet}`),
  ]
    .join(' ')
    .toLowerCase();
  const combined = `${titleText} ${contextText}`;

  for (const blocked of BLACKLIST_ASCII_WORDS) {
    if (hasAsciiWord(titleText, blocked)) {
      return null;
    }
  }
  for (const blocked of BLACKLIST_PHRASES) {
    if (titleText.includes(blocked)) {
      return null;
    }
  }

  let score = 0;
  const matchedKeywords: string[] = [];
  const categoryScores = new Map<string, number>();

  for (const entry of ASCII_WORD_KEYWORDS) {
    if (hasAsciiWord(titleText, entry.keyword)) {
      score += entry.weight;
      matchedKeywords.push(entry.keyword);
      categoryScores.set(
        entry.category,
        (categoryScores.get(entry.category) ?? 0) + entry.weight,
      );
    } else if (hasAsciiWord(contextText, entry.keyword)) {
      const ctxWeight = Math.round(entry.weight * 0.55);
      score += ctxWeight;
      matchedKeywords.push(entry.keyword);
      categoryScores.set(
        entry.category,
        (categoryScores.get(entry.category) ?? 0) + ctxWeight,
      );
    }
  }

  for (const entry of PHRASE_KEYWORDS) {
    if (titleText.includes(entry.keyword)) {
      score += entry.weight;
      matchedKeywords.push(entry.keyword);
      categoryScores.set(
        entry.category,
        (categoryScores.get(entry.category) ?? 0) + entry.weight,
      );
    } else if (contextText.includes(entry.keyword)) {
      const ctxWeight = Math.round(entry.weight * 0.55);
      score += ctxWeight;
      matchedKeywords.push(entry.keyword);
      categoryScores.set(
        entry.category,
        (categoryScores.get(entry.category) ?? 0) + ctxWeight,
      );
    }
  }

  // Secondary blacklist check against context if no strong tech match
  if (score < 20) {
    for (const blocked of BLACKLIST_ASCII_WORDS) {
      if (hasAsciiWord(combined, blocked)) return null;
    }
    for (const blocked of BLACKLIST_PHRASES) {
      if (combined.includes(blocked)) return null;
    }
  }

  if (filterMode === 'tech_only' && score < 20) {
    return null;
  }
  if (
    filterMode === 'balanced' &&
    score < 10 &&
    item.approxTrafficNum < 50_000
  ) {
    return null;
  }

  // Add modest traffic bonus for ranking
  if (item.approxTrafficNum >= 100_000) {
    score += 10;
  } else if (item.approxTrafficNum >= 20_000) {
    score += 5;
  }

  let bestCategory = DEFAULT_TREND_CATEGORY_TAG;
  let bestCategoryScore = 0;
  for (const [cat, catScore] of categoryScores.entries()) {
    if (catScore > bestCategoryScore) {
      bestCategory = cat;
      bestCategoryScore = catScore;
    }
  }
  bestCategory =
    resolveCanonicalPillarTopic(bestCategory) ?? DEFAULT_TREND_CATEGORY_TAG;

  const normalizedSlug = normalizeTrendSlug(item.title);
  if (!normalizedSlug) return null;

  return {
    ...item,
    normalizedSlug,
    normalizedTag: buildTrendTag(item.title),
    relevanceScore: score,
    matchedKeywords: Array.from(new Set(matchedKeywords)).slice(0, 6),
    categoryTag: bestCategory,
  };
}

export function scoreAndFilterTrendItems(
  items: ParsedTrendItem[],
  filterMode: TrendFilterMode,
): ScoredTrendItem[] {
  const scored: ScoredTrendItem[] = [];
  const seenSlugs = new Set<string>();

  for (const item of items) {
    const result = scoreTrendItem(item, filterMode);
    if (!result) continue;
    if (seenSlugs.has(result.normalizedSlug)) continue;
    seenSlugs.add(result.normalizedSlug);
    scored.push(result);
  }

  scored.sort(
    (a, b) =>
      b.relevanceScore - a.relevanceScore ||
      b.approxTrafficNum - a.approxTrafficNum,
  );
  return scored;
}

export function buildTrendImageAlt(
  item: Pick<ScoredTrendItem, 'title' | 'newsItems'>,
): string {
  const title = item.title.trim();
  const base = title ? `「${title}」相关新闻配图` : '热点观察相关新闻配图';
  const firstNews = item.newsItems.find((news) => news.title.trim().length > 0);
  if (!firstNews) {
    return base.slice(0, MAX_IMAGE_ALT_LENGTH);
  }
  const newsTitle = firstNews.title.trim();
  const source = firstNews.source.trim();
  const sourceSuffix = source ? `（${source}）` : '';
  return `${base}：${newsTitle}${sourceSuffix}`.slice(0, MAX_IMAGE_ALT_LENGTH);
}

export function buildTrendImagesJson(
  imageUrl: string,
  item: Pick<ScoredTrendItem, 'title' | 'newsItems'>,
): string {
  const trimmedUrl = imageUrl.trim();
  if (!trimmedUrl) {
    return '[]';
  }
  const images: PostImageItem[] = [
    {
      url: trimmedUrl,
      alt: buildTrendImageAlt(item),
    },
  ];
  return JSON.stringify(images);
}

function formatTrendHeadline(rawTitle: string): string {
  const normalizedTitle = rawTitle.replace(/\s+/g, ' ').trim();
  const fullHeadline = `${TREND_HEADLINE_PREFIX}${normalizedTitle}`;
  if (fullHeadline.length <= MAX_TREND_HEADLINE_LENGTH) {
    return fullHeadline;
  }
  return fullHeadline.slice(0, MAX_TREND_HEADLINE_LENGTH).trimEnd();
}

export function buildTrendPostDraft(
  item: ScoredTrendItem,
  geo: TrendGeo,
  imageUrlOverride?: string,
): { content: string; imageUrl: string; imagesJson: string; tags: string[] } {
  const geoLabel = GEO_LABELS[geo] ?? geo;
  const trafficText = item.approxTraffic || '热度飙升';
  const rawImageUrl =
    imageUrlOverride !== undefined
      ? sanitizeHttpsUrl(imageUrlOverride, MAX_TREND_IMAGE_URL_LENGTH)
      : resolveTrendImageUrl(item);
  const imageUrl =
    rawImageUrl && isLowResTrendThumbnailUrl(rawImageUrl) ? '' : rawImageUrl;

  const headline = formatTrendHeadline(item.title);
  const safeTrendLink = sanitizeHttpsUrl(
    item.link ?? '',
    MAX_TREND_NEWS_URL_LENGTH,
  );
  const lines: string[] = [
    headline,
    '',
    `深度观察：近期「${item.title}」在 ${geoLabel} 地区搜索热度上升（近似搜索量：${trafficText}），引发开发者与科技社区关注。`,
    '',
    `讨论引导：你怎么看「${item.title}」背后的技术演进或行业影响？欢迎在评论区分享你的实践与观点。`,
    '',
    '参考出处：',
  ];

  const topNews = item.newsItems.slice(0, 3);
  for (const news of topNews) {
    const sourceSuffix = news.source ? `（${news.source}）` : '';
    const safeUrl = sanitizeHttpsUrl(news.url ?? '', MAX_TREND_NEWS_URL_LENGTH);
    lines.push(
      safeUrl
        ? `- ${news.title}${sourceSuffix} ${safeUrl}`
        : `- ${news.title}${sourceSuffix}`,
    );
  }
  lines.push(
    safeTrendLink
      ? `- Google Trends 实时趋势（${geo}） ${safeTrendLink}`
      : `- Google Trends 实时趋势（${geo}）`,
  );

  const prelimContent = lines.join('\n').trim();
  const canonicalTags: string[] = [];
  const pushCanonicalTag = (rawTag: string) => {
    const canonical = resolveCanonicalPillarTopic(rawTag);
    if (canonical && !canonicalTags.includes(canonical)) {
      canonicalTags.push(canonical);
    }
  };
  pushCanonicalTag(item.categoryTag);
  for (const keyword of item.matchedKeywords ?? []) {
    pushCanonicalTag(keyword);
  }
  for (const contentTag of mergePostTags(prelimContent, [])) {
    pushCanonicalTag(contentTag);
  }
  if (canonicalTags.length === 0) {
    canonicalTags.push(DEFAULT_TREND_CATEGORY_TAG);
  }

  const finalTags = mergePostTags('', canonicalTags);
  const hashtagLine = finalTags.map((t) => `#${t}`).join(' ');
  const hashtagSuffix = hashtagLine ? `\n${hashtagLine}` : '';
  const maxBodyLength = Math.max(
    0,
    MAX_TREND_POST_CONTENT_LENGTH - hashtagSuffix.length,
  );
  const trimmedBody =
    prelimContent.length > maxBodyLength
      ? prelimContent.slice(0, maxBodyLength).trimEnd()
      : prelimContent;
  const finalContent = `${trimmedBody}${hashtagSuffix}`
    .slice(0, MAX_TREND_POST_CONTENT_LENGTH)
    .trim();

  return {
    content: finalContent,
    imageUrl,
    imagesJson: buildTrendImagesJson(imageUrl, item),
    tags: finalTags,
  };
}

export async function fetchGoogleTrendsRss(
  geo: TrendGeo,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const url = `https://trends.google.com/trending/rss?geo=${encodeURIComponent(geo)}`;
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: {
        'User-Agent': TREND_USER_AGENT,
        Accept:
          'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
      signal: AbortSignal.timeout(TREND_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`Google Trends RSS 返回异常状态码 HTTP ${res.status}`);
    }
    return await res.text();
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError')
    ) {
      throw new Error(
        `请求 Google Trends RSS 超时（超过 ${TREND_FETCH_TIMEOUT_MS / 1000} 秒）`,
      );
    }
    throw err;
  }
}

type InsertTrendTopicMode =
  { status: 'observed' } | { status: 'published'; postId: string };

function buildInsertTrendTopicStatement(
  db: D1Database,
  params: {
    topicId: string;
    trendKey: string;
    geo: TrendGeo;
    item: ScoredTrendItem;
    newsJson: string;
    itemNowIso: string;
  },
  mode: InsertTrendTopicMode,
): D1PreparedStatement {
  const isObserved = mode.status === 'observed';
  const insertClause = isObserved
    ? 'INSERT OR IGNORE INTO trend_topics'
    : 'INSERT INTO trend_topics';
  const postId = isObserved ? null : mode.postId;

  return db
    .prepare(
      `${insertClause}
       (id, trend_key, geo, normalized_slug, raw_title, normalized_tag, approx_traffic, approx_traffic_num, relevance_score, news_items_json, source_attribution, status, post_id, first_seen_at, last_seen_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Google Trends RSS', ?, ?, ?, ?, ?)`,
    )
    .bind(
      params.topicId,
      params.trendKey,
      params.geo,
      params.item.normalizedSlug,
      params.item.title,
      params.item.normalizedTag,
      params.item.approxTraffic,
      params.item.approxTrafficNum,
      params.item.relevanceScore,
      params.newsJson,
      mode.status,
      postId,
      params.itemNowIso,
      params.itemNowIso,
      params.itemNowIso,
    );
}

export async function runTrendsSync(
  db: D1Database,
  options: RunTrendsSyncOptions,
): Promise<RunTrendsSyncResult> {
  const nowDate = options.now ?? new Date();
  const startedAt = nowDate.toISOString();
  const runId = `trun_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;

  const config = await ensureTrendConfig(db);
  const shouldPublishPosts = options.publishPosts === true;
  const geo = options.geo ?? config.geo;
  const maxPostsPerRun = Math.max(
    1,
    Math.min(10, options.maxPostsPerRun ?? config.maxPostsPerRun),
  );
  const filterMode = options.filterMode ?? config.filterMode;
  const dedupWindowHours = Math.max(
    24,
    Math.min(168, options.dedupWindowHours ?? config.dedupWindowHours),
  );

  // If triggered by cron and auto-sync is disabled, record a skipped run and exit cleanly
  if (options.triggerSource === 'cron' && !options.force && !config.enabled) {
    const finishedAt = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO trend_runs
         (id, trigger_source, geo, status, fetched_count, matched_count, published_count, updated_count, error_message, started_at, finished_at)
         VALUES (?, ?, ?, 'skipped', 0, 0, 0, 0, '自动采集已暂停', ?, ?)`,
      )
      .bind(runId, options.triggerSource, geo, startedAt, finishedAt)
      .run();

    return {
      run: {
        id: runId,
        triggerSource: options.triggerSource,
        geo,
        status: 'skipped',
        fetchedCount: 0,
        matchedCount: 0,
        publishedCount: 0,
        updatedCount: 0,
        errorMessage: '自动采集已暂停',
        startedAt,
        finishedAt,
      },
      publishedPostIds: [],
    };
  }

  await db
    .prepare(
      `INSERT INTO trend_runs
       (id, trigger_source, geo, status, fetched_count, matched_count, published_count, updated_count, error_message, started_at, finished_at)
       VALUES (?, ?, ?, 'running', 0, 0, 0, 0, '', ?, NULL)`,
    )
    .bind(runId, options.triggerSource, geo, startedAt)
    .run();

  let fetchedCount = 0;
  let matchedCount = 0;
  let publishedCount = 0;
  let updatedCount = 0;
  const publishedPostIds: string[] = [];

  const finalizeRun = async (
    status: 'success' | 'failed',
    errorMessage: string,
  ): Promise<RunTrendsSyncResult> => {
    const finishedAt = new Date().toISOString();
    await db
      .prepare(
        `UPDATE trend_runs
         SET status = ?,
             fetched_count = ?,
             matched_count = ?,
             published_count = ?,
             updated_count = ?,
             error_message = ?,
             finished_at = ?
         WHERE id = ?`,
      )
      .bind(
        status,
        fetchedCount,
        matchedCount,
        publishedCount,
        updatedCount,
        errorMessage,
        finishedAt,
        runId,
      )
      .run();

    return {
      run: {
        id: runId,
        triggerSource: options.triggerSource,
        geo,
        status,
        fetchedCount,
        matchedCount,
        publishedCount,
        updatedCount,
        errorMessage,
        startedAt,
        finishedAt,
      },
      publishedPostIds,
    };
  };

  try {
    if (shouldPublishPosts) {
      await ensureOfficialTrendsAccount(db);
    }

    const xml =
      options.rssXmlOverride !== undefined
        ? options.rssXmlOverride
        : await fetchGoogleTrendsRss(geo, options.fetchImpl);

    const parsedItems = parseGoogleTrendsRss(xml);
    fetchedCount = parsedItems.length;

    const candidates = scoreAndFilterTrendItems(parsedItems, filterMode);
    matchedCount = candidates.length;

    const windowCutoffIso = new Date(
      nowDate.getTime() - dedupWindowHours * 3600 * 1000,
    ).toISOString();
    const windowBucket = Math.floor(
      nowDate.getTime() / (dedupWindowHours * 3600 * 1000),
    );

    if (candidates.length > 0) {
      const candidateEntries = candidates.map((item) => ({
        item,
        trendKey: `${geo}:${item.normalizedSlug}:${windowBucket}`,
      }));

      // 1. Batch pre-query existing trend_topics by (geo, normalized_slug, window) or trend_key
      interface ExistingTopicRow {
        id: string;
        trend_key: string;
        geo: string;
        normalized_slug: string;
        status: string;
        post_id: string | null;
        last_seen_at: string;
      }

      const existingBySlugMap = new Map<string, ExistingTopicRow>();
      const existingByKeyMap = new Map<string, ExistingTopicRow>();

      for (const chunk of chunkArray(
        candidateEntries,
        D1_TREND_LOOKUP_CHUNK_SIZE,
      )) {
        const slugPlaceholders = chunk.map(() => '?').join(', ');
        const keyPlaceholders = chunk.map(() => '?').join(', ');
        const slugs = chunk.map((entry) => entry.item.normalizedSlug);
        const keys = chunk.map((entry) => entry.trendKey);

        const existingRows = await db
          .prepare(
            `SELECT id, trend_key, geo, normalized_slug, status, post_id, last_seen_at
             FROM trend_topics
             WHERE (
               geo = ?
               AND last_seen_at >= ?
               AND normalized_slug IN (${slugPlaceholders})
             )
             OR trend_key IN (${keyPlaceholders})
             ORDER BY last_seen_at DESC`,
          )
          .bind(geo, windowCutoffIso, ...slugs, ...keys)
          .all<ExistingTopicRow>();

        for (const row of existingRows.results ?? []) {
          if (row.geo === geo && row.last_seen_at >= windowCutoffIso) {
            const prev = existingBySlugMap.get(row.normalized_slug);
            if (!prev || row.last_seen_at > prev.last_seen_at) {
              existingBySlugMap.set(row.normalized_slug, row);
            }
          }
          if (!existingByKeyMap.has(row.trend_key)) {
            existingByKeyMap.set(row.trend_key, row);
          }
        }
      }

      // 2. Batch pre-query linked posts.image_url for matched existing topics
      const matchedTopicByKey = new Map<string, ExistingTopicRow>();
      const postIdsToLookup: string[] = [];
      const seenPostIds = new Set<string>();

      for (const entry of candidateEntries) {
        const matched =
          existingBySlugMap.get(entry.item.normalizedSlug) ??
          existingByKeyMap.get(entry.trendKey);
        if (matched) {
          matchedTopicByKey.set(entry.trendKey, matched);
          if (matched.post_id && !seenPostIds.has(matched.post_id)) {
            seenPostIds.add(matched.post_id);
            postIdsToLookup.push(matched.post_id);
          }
        }
      }

      const existingPostImageMap = new Map<string, string | null>();
      if (shouldPublishPosts) {
        for (const postIdChunk of chunkArray(
          postIdsToLookup,
          D1_IN_QUERY_CHUNK_SIZE,
        )) {
          const placeholders = postIdChunk.map(() => '?').join(', ');
          const postRows = await db
            .prepare(
              `SELECT id, image_url FROM posts WHERE id IN (${placeholders})`,
            )
            .bind(...postIdChunk)
            .all<{ id: string; image_url: string | null }>();

          for (const row of postRows.results ?? []) {
            existingPostImageMap.set(row.id, row.image_url);
          }
        }
      }

      // 3. Classify candidates in memory and determine which ones require cover resolution
      type PlannedCandidate =
        | {
            kind: 'update';
            item: ScoredTrendItem;
            trendKey: string;
            topicId: string;
            postId: string | null;
            currentImage: string;
            isCurrentEmpty: boolean;
            isCurrentLowRes: boolean;
            needsCoverFetch: boolean;
          }
        | {
            kind: 'publish';
            item: ScoredTrendItem;
            trendKey: string;
            needsCoverFetch: true;
          }
        | {
            kind: 'observed';
            item: ScoredTrendItem;
            trendKey: string;
            needsCoverFetch: false;
          };

      const plannedCandidates: PlannedCandidate[] = [];
      let plannedPublishCount = 0;

      for (const entry of candidateEntries) {
        const matched = matchedTopicByKey.get(entry.trendKey);
        if (matched) {
          let currentImage = '';
          let isCurrentEmpty = false;
          let isCurrentLowRes = false;
          let needsCoverFetch = false;

          if (
            shouldPublishPosts &&
            matched.post_id &&
            existingPostImageMap.has(matched.post_id)
          ) {
            const rawCurrentImage =
              existingPostImageMap.get(matched.post_id) ?? '';
            const trimmedCurrentImage = rawCurrentImage.trim();
            currentImage = rawCurrentImage;
            isCurrentEmpty = trimmedCurrentImage === '';
            isCurrentLowRes =
              !isCurrentEmpty && isLowResTrendThumbnailUrl(trimmedCurrentImage);
            needsCoverFetch = isCurrentEmpty || isCurrentLowRes;
          }

          plannedCandidates.push({
            kind: 'update',
            item: entry.item,
            trendKey: entry.trendKey,
            topicId: matched.id,
            postId: matched.post_id,
            currentImage,
            isCurrentEmpty,
            isCurrentLowRes,
            needsCoverFetch,
          });
          continue;
        }

        if (shouldPublishPosts && plannedPublishCount < maxPostsPerRun) {
          plannedPublishCount += 1;
          plannedCandidates.push({
            kind: 'publish',
            item: entry.item,
            trendKey: entry.trendKey,
            needsCoverFetch: true,
          });
        } else {
          plannedCandidates.push({
            kind: 'observed',
            item: entry.item,
            trendKey: entry.trendKey,
            needsCoverFetch: false,
          });
        }
      }

      // 4. Resolve cover images concurrently with bounded pool and overall sync budget
      const coverTargets = plannedCandidates.filter(
        (plan) => plan.needsCoverFetch,
      );
      const resolvedCovers = new Map<
        string,
        { imageUrl: string; isHdCover: boolean }
      >();

      if (coverTargets.length > 0) {
        const coverConcurrency = Math.max(
          1,
          Math.min(8, options.coverConcurrency ?? TREND_COVER_CONCURRENCY),
        );
        const coverFetchTimeoutMs =
          options.coverFetchTimeoutMs ?? TREND_COVER_FETCH_TIMEOUT_MS;
        const coverSyncBudgetMs = Math.max(
          100,
          options.coverSyncBudgetMs ?? TREND_COVER_SYNC_BUDGET_MS,
        );

        const budgetController = new AbortController();
        const budgetTimer = setTimeout(
          () => budgetController.abort(),
          coverSyncBudgetMs,
        );

        try {
          await runWithConcurrency(
            coverTargets,
            coverConcurrency,
            async (plan) => {
              const resolved = await resolveTrendCoverImage(plan.item, {
                fetchImpl: options.fetchImpl,
                timeoutMs: coverFetchTimeoutMs,
                signal: budgetController.signal,
              });
              resolvedCovers.set(plan.trendKey, resolved);
            },
          );
        } finally {
          clearTimeout(budgetTimer);
        }
      }

      // 5. Build per-candidate atomic write statement groups and commit via chunked db.batch
      interface WriteGroup {
        kind: 'update' | 'publish' | 'observed';
        postId?: string;
        statements: D1PreparedStatement[];
      }

      const writeGroups: WriteGroup[] = [];

      for (const plan of plannedCandidates) {
        const itemNowIso = new Date().toISOString();
        const newsJson = JSON.stringify(plan.item.newsItems);

        if (plan.kind === 'update') {
          const statements: D1PreparedStatement[] = [
            db
              .prepare(
                `UPDATE trend_topics
                 SET approx_traffic = ?,
                     approx_traffic_num = ?,
                     relevance_score = ?,
                     news_items_json = ?,
                     last_seen_at = ?,
                     updated_at = ?
                 WHERE id = ?`,
              )
              .bind(
                plan.item.approxTraffic,
                plan.item.approxTrafficNum,
                plan.item.relevanceScore,
                newsJson,
                itemNowIso,
                itemNowIso,
                plan.topicId,
              ),
          ];

          if (plan.needsCoverFetch && plan.postId) {
            const resolved = resolvedCovers.get(plan.trendKey);
            if (
              resolved?.imageUrl &&
              !isLowResTrendThumbnailUrl(resolved.imageUrl)
            ) {
              const nextImagesJson = buildTrendImagesJson(
                resolved.imageUrl,
                plan.item,
              );
              if (plan.isCurrentEmpty) {
                statements.push(
                  db
                    .prepare(
                      `UPDATE posts
                       SET image_url = ?, images_json = ?, updated_at = ?
                       WHERE id = ? AND (image_url IS NULL OR trim(image_url) = '')`,
                    )
                    .bind(
                      resolved.imageUrl,
                      nextImagesJson,
                      itemNowIso,
                      plan.postId,
                    ),
                );
              } else if (plan.isCurrentLowRes && resolved.isHdCover) {
                statements.push(
                  db
                    .prepare(
                      `UPDATE posts
                       SET image_url = ?, images_json = ?, updated_at = ?
                       WHERE id = ?
                         AND (
                           image_url IS NULL
                           OR trim(image_url) = ''
                           OR image_url = ?
                         )`,
                    )
                    .bind(
                      resolved.imageUrl,
                      nextImagesJson,
                      itemNowIso,
                      plan.postId,
                      plan.currentImage,
                    ),
                );
              }
            }
          }

          writeGroups.push({ kind: 'update', statements });
          continue;
        }

        if (plan.kind === 'observed') {
          const topicId = `tt_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
          writeGroups.push({
            kind: 'observed',
            statements: [
              buildInsertTrendTopicStatement(
                db,
                {
                  topicId,
                  trendKey: plan.trendKey,
                  geo,
                  item: plan.item,
                  newsJson,
                  itemNowIso,
                },
                { status: 'observed' },
              ),
            ],
          });
          continue;
        }

        const resolvedCover = resolvedCovers.get(plan.trendKey);
        const draft = buildTrendPostDraft(
          plan.item,
          geo,
          resolvedCover?.imageUrl ?? '',
        );
        const hasApprovedHdCover = Boolean(
          resolvedCover?.imageUrl &&
            resolvedCover.isHdCover &&
            draft.imageUrl &&
            !isLowResTrendThumbnailUrl(draft.imageUrl),
        );
        if (!hasApprovedHdCover) {
          const topicId = `tt_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
          writeGroups.push({
            kind: 'observed',
            statements: [
              buildInsertTrendTopicStatement(
                db,
                {
                  topicId,
                  trendKey: plan.trendKey,
                  geo,
                  item: plan.item,
                  newsJson,
                  itemNowIso,
                },
                { status: 'observed' },
              ),
            ],
          });
          continue;
        }
        const postId = crypto.randomUUID();
        const topicId = `tt_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;

        writeGroups.push({
          kind: 'publish',
          postId,
          statements: [
            db
              .prepare(
                `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, language, likes_count, comments_count, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, 'zh', 0, 0, ?, ?)`,
              )
              .bind(
                postId,
                OFFICIAL_TRENDS_USER_ID,
                draft.content,
                draft.imageUrl,
                draft.imagesJson,
                JSON.stringify(draft.tags),
                itemNowIso,
                itemNowIso,
              ),
            db
              .prepare(
                'UPDATE users SET posts_count = posts_count + 1 WHERE id = ?',
              )
              .bind(OFFICIAL_TRENDS_USER_ID),
            ...buildInsertPostTagsStatements(
              db,
              postId,
              draft.tags,
              itemNowIso,
              { authorId: OFFICIAL_TRENDS_USER_ID },
            ),
            ...buildInsertPostLinksStatements(db, postId, draft.content),
            buildInsertTrendTopicStatement(
              db,
              {
                topicId,
                trendKey: plan.trendKey,
                geo,
                item: plan.item,
                newsJson,
                itemNowIso,
              },
              { status: 'published', postId },
            ),
          ],
        });
      }

      let currentStatements: D1PreparedStatement[] = [];
      let currentGroups: WriteGroup[] = [];

      const flushChunk = async () => {
        if (currentStatements.length === 0) return;
        await db.batch(currentStatements);
        for (const group of currentGroups) {
          if (group.kind === 'update') {
            updatedCount += 1;
          } else if (group.kind === 'publish' && group.postId) {
            publishedCount += 1;
            publishedPostIds.push(group.postId);
          }
        }
        currentStatements = [];
        currentGroups = [];
      };

      for (const group of writeGroups) {
        if (
          currentStatements.length > 0 &&
          currentStatements.length + group.statements.length >
            D1_BATCH_STATEMENT_CHUNK_SIZE
        ) {
          await flushChunk();
        }
        currentStatements.push(...group.statements);
        currentGroups.push(group);
      }
      await flushChunk();
    }

    return await finalizeRun('success', '');
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message.slice(0, 500) : '未知同步错误';
    return await finalizeRun('failed', errorMessage);
  }
}

export async function getTrendsAdminStatus(
  db: D1Database,
  options?: { now?: Date },
): Promise<{
  config: TrendConfig;
  recentRuns: TrendRunSummary[];
  recentTopics: TrendTopicSummary[];
  stats: {
    totalRuns: number;
    totalPublished: number;
    lastRunAt: string | null;
    lastRunStatus: string | null;
  };
  pipelineHealth: TrendPipelineHealth;
}> {
  const config = await ensureTrendConfig(db);
  const nowMs = (options?.now ?? new Date()).getTime();

  const [runsRes, topicsRes, totalsRow, pipelineRow] = await Promise.all([
    db
      .prepare(
        `SELECT id, trigger_source, geo, status, fetched_count, matched_count, published_count, updated_count, error_message, started_at, finished_at
         FROM trend_runs
         ORDER BY started_at DESC
         LIMIT 15`,
      )
      .all<{
        id: string;
        trigger_source: string;
        geo: string;
        status: string;
        fetched_count: number;
        matched_count: number;
        published_count: number;
        updated_count: number;
        error_message: string;
        started_at: string;
        finished_at: string | null;
      }>(),
    db
      .prepare(
        `SELECT id, trend_key, geo, raw_title, normalized_tag, approx_traffic, approx_traffic_num, relevance_score, news_items_json, source_attribution, status, post_id, first_seen_at, last_seen_at
         FROM trend_topics
         ORDER BY last_seen_at DESC
         LIMIT 15`,
      )
      .all<{
        id: string;
        trend_key: string;
        geo: string;
        raw_title: string;
        normalized_tag: string;
        approx_traffic: string;
        approx_traffic_num: number;
        relevance_score: number;
        news_items_json: string;
        source_attribution: string;
        status: string;
        post_id: string | null;
        first_seen_at: string;
        last_seen_at: string;
      }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS total_runs,
                COALESCE(SUM(published_count), 0) AS total_published
         FROM trend_runs`,
      )
      .first<{ total_runs: number; total_published: number }>(),
    db
      .prepare(
        `SELECT
           COUNT(*) AS total_published_posts,
           MAX(created_at) AS latest_published_at,
           COALESCE(
             SUM(
               CASE
                 WHEN TRIM(COALESCE(image_url, '')) = ''
                   OR TRIM(COALESCE(images_json, '[]')) = '[]'
                   OR TRIM(COALESCE(images_json, '[]')) = ''
                 THEN 1
                 ELSE 0
               END
             ),
             0
           ) AS missing_cover_count,
           COALESCE(
             SUM(
               CASE
                 WHEN language IS NULL OR TRIM(language) = ''
                 THEN 1
                 ELSE 0
               END
             ),
             0
           ) AS missing_language_count
         FROM posts
         WHERE author_id = ?`,
      )
      .bind(OFFICIAL_TRENDS_USER_ID)
      .first<{
        total_published_posts: number;
        latest_published_at: string | null;
        missing_cover_count: number;
        missing_language_count: number;
      }>(),
  ]);

  const recentRuns: TrendRunSummary[] = (runsRes.results ?? []).map((r) => ({
    id: r.id,
    triggerSource: r.trigger_source === 'cron' ? 'cron' : 'manual',
    geo: r.geo,
    status:
      r.status === 'success' || r.status === 'skipped' || r.status === 'failed'
        ? r.status
        : 'running',
    fetchedCount: Number(r.fetched_count ?? 0),
    matchedCount: Number(r.matched_count ?? 0),
    publishedCount: Number(r.published_count ?? 0),
    updatedCount: Number(r.updated_count ?? 0),
    errorMessage: r.error_message ?? '',
    startedAt: r.started_at,
    finishedAt: r.finished_at ?? null,
  }));

  const recentTopics: TrendTopicSummary[] = (topicsRes.results ?? []).map(
    (t) => {
      let newsItems: TrendNewsItem[] = [];
      try {
        const parsed = JSON.parse(t.news_items_json);
        if (Array.isArray(parsed)) {
          newsItems = parsed as TrendNewsItem[];
        }
      } catch {
        newsItems = [];
      }
      return {
        id: t.id,
        trendKey: t.trend_key,
        geo: t.geo,
        rawTitle: t.raw_title,
        normalizedTag: t.normalized_tag,
        approxTraffic: t.approx_traffic,
        approxTrafficNum: Number(t.approx_traffic_num ?? 0),
        relevanceScore: Number(t.relevance_score ?? 0),
        sourceAttribution: t.source_attribution,
        status: t.status,
        postId: t.post_id ?? null,
        firstSeenAt: t.first_seen_at,
        lastSeenAt: t.last_seen_at,
        newsItems,
      };
    },
  );

  const latestRun = recentRuns[0] ?? null;
  const totalPublishedPosts = Number(pipelineRow?.total_published_posts ?? 0);
  const latestPublishedAt =
    typeof pipelineRow?.latest_published_at === 'string' &&
    pipelineRow.latest_published_at.trim() !== ''
      ? pipelineRow.latest_published_at
      : null;
  const latestPublishedMs = latestPublishedAt
    ? Date.parse(latestPublishedAt)
    : Number.NaN;
  const isStaleOver6h =
    !latestPublishedAt ||
    !Number.isFinite(latestPublishedMs) ||
    nowMs - latestPublishedMs > TREND_PIPELINE_STALE_MS;

  return {
    config,
    recentRuns,
    recentTopics,
    stats: {
      totalRuns: Number(totalsRow?.total_runs ?? 0),
      totalPublished: Number(totalsRow?.total_published ?? 0),
      lastRunAt: latestRun?.startedAt ?? null,
      lastRunStatus: latestRun?.status ?? null,
    },
    pipelineHealth: {
      totalPublishedPosts,
      latestPublishedAt,
      isStaleOver6h,
      missingCoverCount: Number(pipelineRow?.missing_cover_count ?? 0),
      missingLanguageCount: Number(pipelineRow?.missing_language_count ?? 0),
    },
  };
}
