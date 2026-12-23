import type { D1Database } from '@cloudflare/workers-types';
import {
  OFFICIAL_TRENDS_AVATAR_URL,
  OFFICIAL_TRENDS_BADGE,
  OFFICIAL_TRENDS_EMAIL,
  OFFICIAL_TRENDS_HANDLE,
  OFFICIAL_TRENDS_NICKNAME,
  OFFICIAL_TRENDS_USER_ID,
} from './official';
import { buildInsertPostTagsStatements } from './post-tags';
import { mergePostTags } from './validation';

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
export const TREND_COVER_MAX_HTML_BYTES = 160 * 1024;
const TREND_COVER_MAX_REDIRECTS = 3;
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

export interface RunTrendsSyncOptions {
  triggerSource: 'cron' | 'manual';
  force?: boolean;
  geo?: TrendGeo;
  maxPostsPerRun?: number;
  filterMode?: TrendFilterMode;
  dedupWindowHours?: number;
  now?: Date;
  fetchImpl?: typeof fetch;
  rssXmlOverride?: string;
}

export interface RunTrendsSyncResult {
  run: TrendRunSummary;
  publishedPostIds: string[];
}

const ASCII_WORD_KEYWORDS: ReadonlyArray<{
  keyword: string;
  weight: number;
  category: string;
}> = [
  { keyword: 'ai', weight: 28, category: 'AI工程' },
  { keyword: 'llm', weight: 32, category: 'AI工程' },
  { keyword: 'gpt', weight: 30, category: 'AI工程' },
  { keyword: 'openai', weight: 35, category: 'AI工程' },
  { keyword: 'chatgpt', weight: 32, category: 'AI工程' },
  { keyword: 'claude', weight: 35, category: 'AI工程' },
  { keyword: 'anthropic', weight: 35, category: 'AI工程' },
  { keyword: 'gemini', weight: 30, category: 'AI工程' },
  { keyword: 'deepseek', weight: 35, category: 'AI工程' },
  { keyword: 'llama', weight: 28, category: 'AI工程' },
  { keyword: 'mistral', weight: 30, category: 'AI工程' },
  { keyword: 'copilot', weight: 30, category: 'AI工程' },
  { keyword: 'cursor', weight: 28, category: 'AI工程' },
  { keyword: 'agent', weight: 18, category: 'AI工程' },
  { keyword: 'nvidia', weight: 32, category: '芯片硬件' },
  { keyword: 'gpu', weight: 30, category: '芯片硬件' },
  { keyword: 'cpu', weight: 24, category: '芯片硬件' },
  { keyword: 'amd', weight: 28, category: '芯片硬件' },
  { keyword: 'intel', weight: 26, category: '芯片硬件' },
  { keyword: 'tsmc', weight: 28, category: '芯片硬件' },
  { keyword: 'semiconductor', weight: 28, category: '芯片硬件' },
  { keyword: 'chip', weight: 20, category: '芯片硬件' },
  { keyword: 'cloudflare', weight: 36, category: '云计算' },
  { keyword: 'vercel', weight: 34, category: '前端架构' },
  { keyword: 'supabase', weight: 34, category: '云计算' },
  { keyword: 'aws', weight: 30, category: '云计算' },
  { keyword: 'azure', weight: 28, category: '云计算' },
  { keyword: 'gcp', weight: 28, category: '云计算' },
  { keyword: 'cloud', weight: 20, category: '云计算' },
  { keyword: 'docker', weight: 32, category: '云原生' },
  { keyword: 'kubernetes', weight: 34, category: '云原生' },
  { keyword: 'k8s', weight: 34, category: '云原生' },
  { keyword: 'linux', weight: 30, category: '开源工具' },
  { keyword: 'github', weight: 34, category: '开源工具' },
  { keyword: 'gitlab', weight: 30, category: '开源工具' },
  { keyword: 'git', weight: 24, category: '开源工具' },
  { keyword: 'opensource', weight: 32, category: '开源工具' },
  { keyword: 'rust', weight: 30, category: '编程语言' },
  { keyword: 'golang', weight: 32, category: '编程语言' },
  { keyword: 'typescript', weight: 34, category: '前端架构' },
  { keyword: 'javascript', weight: 30, category: '前端架构' },
  { keyword: 'python', weight: 30, category: '编程语言' },
  { keyword: 'react', weight: 32, category: '前端架构' },
  { keyword: 'nextjs', weight: 34, category: '前端架构' },
  { keyword: 'vue', weight: 28, category: '前端架构' },
  { keyword: 'svelte', weight: 30, category: '前端架构' },
  { keyword: 'vite', weight: 30, category: '前端架构' },
  { keyword: 'tailwind', weight: 30, category: '前端架构' },
  { keyword: 'nodejs', weight: 30, category: '后端架构' },
  { keyword: 'deno', weight: 30, category: '后端架构' },
  { keyword: 'bun', weight: 26, category: '后端架构' },
  { keyword: 'sqlite', weight: 32, category: '数据库' },
  { keyword: 'postgres', weight: 32, category: '数据库' },
  { keyword: 'postgresql', weight: 34, category: '数据库' },
  { keyword: 'redis', weight: 30, category: '数据库' },
  { keyword: 'database', weight: 24, category: '数据库' },
  { keyword: 'graphql', weight: 28, category: '后端架构' },
  { keyword: 'wasm', weight: 32, category: '前端架构' },
  { keyword: 'webassembly', weight: 32, category: '前端架构' },
  { keyword: 'api', weight: 24, category: '后端架构' },
  { keyword: 'sdk', weight: 26, category: '开发效率' },
  { keyword: 'cli', weight: 24, category: '开发效率' },
  { keyword: 'ide', weight: 24, category: '开发效率' },
  { keyword: 'vscode', weight: 32, category: '开发效率' },
  { keyword: 'apple', weight: 22, category: '技术趋势' },
  { keyword: 'wwdc', weight: 30, category: '技术趋势' },
  { keyword: 'ios', weight: 24, category: '技术趋势' },
  { keyword: 'macos', weight: 26, category: '技术趋势' },
  { keyword: 'android', weight: 24, category: '技术趋势' },
  { keyword: 'google', weight: 22, category: '技术趋势' },
  { keyword: 'microsoft', weight: 24, category: '技术趋势' },
  { keyword: 'meta', weight: 20, category: '技术趋势' },
  { keyword: 'robotics', weight: 26, category: '技术趋势' },
  { keyword: 'quantum', weight: 26, category: '技术趋势' },
  { keyword: 'cybersecurity', weight: 32, category: '网络安全' },
  { keyword: 'vulnerability', weight: 30, category: '网络安全' },
  { keyword: 'cve', weight: 30, category: '网络安全' },
  { keyword: 'ransomware', weight: 28, category: '网络安全' },
  { keyword: 'breach', weight: 22, category: '网络安全' },
  { keyword: 'saas', weight: 24, category: '技术趋势' },
  { keyword: 'startup', weight: 20, category: '技术趋势' },
  { keyword: 'developer', weight: 28, category: '开发效率' },
  { keyword: 'programming', weight: 28, category: '编程语言' },
  { keyword: 'framework', weight: 24, category: '前端架构' },
  { keyword: 'browser', weight: 22, category: '前端架构' },
  { keyword: 'chrome', weight: 22, category: '前端架构' },
  { keyword: 'firefox', weight: 24, category: '前端架构' },
  { keyword: 'software', weight: 22, category: '技术趋势' },
  { keyword: 'tech', weight: 18, category: '技术趋势' },
];

const PHRASE_KEYWORDS: ReadonlyArray<{
  keyword: string;
  weight: number;
  category: string;
}> = [
  { keyword: 'open source', weight: 32, category: '开源工具' },
  { keyword: 'next.js', weight: 34, category: '前端架构' },
  { keyword: 'node.js', weight: 32, category: '后端架构' },
  { keyword: 'zero-day', weight: 32, category: '网络安全' },
  { keyword: 'machine learning', weight: 32, category: 'AI工程' },
  { keyword: 'artificial intelligence', weight: 32, category: 'AI工程' },
  { keyword: '人工智能', weight: 32, category: 'AI工程' },
  { keyword: '大模型', weight: 32, category: 'AI工程' },
  { keyword: '开源', weight: 30, category: '开源工具' },
  { keyword: '芯片', weight: 28, category: '芯片硬件' },
  { keyword: '半导体', weight: 28, category: '芯片硬件' },
  { keyword: '云计算', weight: 30, category: '云计算' },
  { keyword: '前端', weight: 28, category: '前端架构' },
  { keyword: '后端', weight: 28, category: '后端架构' },
  { keyword: '架构', weight: 24, category: '系统设计' },
  { keyword: '程序员', weight: 28, category: '开发效率' },
  { keyword: '开发者', weight: 28, category: '开发效率' },
  { keyword: '编程语言', weight: 28, category: '编程语言' },
  { keyword: '数据库', weight: 28, category: '数据库' },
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
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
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
const MAX_TREND_POST_CONTENT_LENGTH = 4900;

/**
 * Check whether an image URL is a low-resolution Google Trends encrypted-tbn thumbnail.
 */
export function isLowResTrendThumbnailUrl(url: string): boolean {
  return url.trim().toLowerCase().includes('encrypted-tbn');
}

function isPrivateOrReservedIpv4(
  octets: [number, number, number, number],
): boolean {
  const [a, b, c] = octets;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // 192.0.0.0/24, TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast & reserved (224.0.0.0/4, 240.0.0.0/4)
  return false;
}

function parseIpv4Literal(
  host: string,
): [number, number, number, number] | null {
  const parts = host.split('.');
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    nums.push(n);
  }
  return [nums[0], nums[1], nums[2], nums[3]];
}

/**
 * Anti-SSRF hostname check: blocks loopback, private, link-local, metadata,
 * single-label/local hostnames, and non-public IPv4/IPv6 literals.
 */
export function isBlockedSsrfHost(rawHostname: string): boolean {
  const host = rawHostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.+$/, '');

  if (!host) return true;

  // Block IPv6 literals that are loopback, unique-local, link-local, multicast,
  // IPv4-mapped (::ffff:*), or documentation/unspecified addresses.
  if (host.includes(':')) {
    if (
      host === '::' ||
      host === '::1' ||
      host.startsWith('::ffff:') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      /^fe[89ab]/i.test(host) ||
      host.startsWith('ff') ||
      host.startsWith('64:ff9b:') ||
      host.startsWith('100::') ||
      host.startsWith('2001:db8:') ||
      /^0+:/.test(host)
    ) {
      return true;
    }
    return false;
  }

  // Block explicit local/internal hostnames and single-label hosts without a public dot
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localdomain') ||
    host.endsWith('.home.arpa') ||
    !host.includes('.')
  ) {
    return true;
  }

  // Block private/reserved IPv4 literals
  const ipv4 = parseIpv4Literal(host);
  if (ipv4) {
    return isPrivateOrReservedIpv4(ipv4);
  }

  // Reject purely numeric hosts (e.g., decimal/hex integer IP forms if not normalized)
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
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

function decodeHtmlAttributeEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .trim();
}

function parseMetaTagAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrPattern =
    /\b([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  for (const match of tag.matchAll(attrPattern)) {
    const name = match[1]?.toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    if (name && !(name in attrs)) {
      attrs[name] = value;
    }
  }
  return attrs;
}

/**
 * Extract a validated public HTTPS HD cover image URL from HTML metadata.
 * Prefers og:image:secure_url / og:image over twitter:image / twitter:image:src,
 * supports arbitrary attribute order, HTML entity decoding, and relative URL resolution,
 * while rejecting SSRF hosts, non-HTTPS URLs, and encrypted-tbn low-res thumbnails.
 */
export function extractCoverImageFromHtml(
  html: string,
  baseUrl: string,
): string {
  if (!html || !baseUrl) return '';
  const safeBase = sanitizePublicHttpsUrl(baseUrl, MAX_TREND_NEWS_URL_LENGTH);
  if (!safeBase) return '';

  const ogCandidates: string[] = [];
  const twitterCandidates: string[] = [];

  const metaPattern = /<meta\b[^>]*>/gi;
  for (const match of html.matchAll(metaPattern)) {
    const attrs = parseMetaTagAttributes(match[0]);
    const key = (attrs.property || attrs.name || '').trim().toLowerCase();
    const rawContent = attrs.content;
    if (!key || !rawContent) continue;

    if (key === 'og:image:secure_url' || key === 'og:image') {
      ogCandidates.push(rawContent);
    } else if (key === 'twitter:image' || key === 'twitter:image:src') {
      twitterCandidates.push(rawContent);
    }
  }

  for (const raw of [...ogCandidates, ...twitterCandidates]) {
    const decoded = decodeHtmlAttributeEntities(raw);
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

async function readResponseTextUpToBytes(
  res: Response,
  maxBytes: number,
): Promise<string> {
  if (!res.body) {
    const text = await res.text();
    return text.slice(0, maxBytes);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let html = '';

  try {
    while (totalBytes < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      const remaining = maxBytes - totalBytes;
      const chunk =
        value.byteLength > remaining ? value.subarray(0, remaining) : value;
      totalBytes += chunk.byteLength;
      html += decoder.decode(chunk, { stream: totalBytes < maxBytes });

      if (/<\/head>/i.test(html)) {
        break;
      }
    }
    html += decoder.decode();
  } finally {
    await reader.cancel().catch(() => {});
  }

  return html;
}

/**
 * Fetch an article page with timeout, redirect validation, anti-SSRF checks,
 * and response byte-size limits, then extract its HD og:image / twitter:image URL.
 * Never throws: returns '' on any network error, timeout, or invalid response.
 */
export async function fetchArticleCoverImage(
  articleUrl: string,
  options?: {
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    maxHtmlBytes?: number;
  },
): Promise<string> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const timeoutMs = Math.max(
    50,
    options?.timeoutMs ?? TREND_COVER_FETCH_TIMEOUT_MS,
  );
  const maxHtmlBytes = Math.max(
    1024,
    options?.maxHtmlBytes ?? TREND_COVER_MAX_HTML_BYTES,
  );

  let currentUrl = sanitizePublicHttpsUrl(
    articleUrl,
    MAX_TREND_NEWS_URL_LENGTH,
  );
  if (!currentUrl) return '';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    for (let hop = 0; hop <= TREND_COVER_MAX_REDIRECTS; hop += 1) {
      const res = await fetchImpl(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': TREND_USER_AGENT,
          Accept: 'text/html, application/xhtml+xml;q=0.9, */*;q=0.1',
        },
        signal: controller.signal,
      });

      if (
        res.status >= 300 &&
        res.status < 400 &&
        res.headers.get('location')
      ) {
        const nextUrl = sanitizePublicHttpsUrl(
          res.headers.get('location') ?? '',
          MAX_TREND_NEWS_URL_LENGTH,
          currentUrl,
        );
        await res.body?.cancel().catch(() => {});
        if (!nextUrl) return '';
        currentUrl = nextUrl;
        continue;
      }

      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        return '';
      }

      // If the fetch implementation followed a redirect internally, re-validate final URL
      const finalUrl = res.url
        ? sanitizePublicHttpsUrl(res.url, MAX_TREND_NEWS_URL_LENGTH)
        : currentUrl;
      if (!finalUrl) {
        await res.body?.cancel().catch(() => {});
        return '';
      }

      const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
      if (
        contentType &&
        !contentType.includes('text/html') &&
        !contentType.includes('application/xhtml+xml') &&
        !contentType.includes('text/plain')
      ) {
        await res.body?.cancel().catch(() => {});
        return '';
      }

      const html = await readResponseTextUpToBytes(res, maxHtmlBytes);
      return extractCoverImageFromHtml(html, finalUrl);
    }
    return '';
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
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
 * 1. Attempt to extract a high-resolution og:image / twitter:image from reference news URLs.
 * 2. Fall back to Google Trends RSS <ht:picture> / <ht:news_item_picture> if unavailable.
 */
export async function resolveTrendCoverImage(
  item: Pick<ParsedTrendItem, 'picture' | 'newsItems'>,
  options?: {
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    maxHtmlBytes?: number;
  },
): Promise<{ imageUrl: string; isHdCover: boolean }> {
  const seenUrls = new Set<string>();
  let attempted = 0;

  for (const news of item.newsItems) {
    const safeNewsUrl = sanitizePublicHttpsUrl(
      news.url ?? '',
      MAX_TREND_NEWS_URL_LENGTH,
    );
    if (!safeNewsUrl || seenUrls.has(safeNewsUrl)) continue;
    seenUrls.add(safeNewsUrl);
    attempted += 1;

    const coverUrl = await fetchArticleCoverImage(safeNewsUrl, options);
    if (coverUrl) {
      return { imageUrl: coverUrl, isHdCover: true };
    }
    if (attempted >= 3) break;
  }

  const fallback = resolveTrendImageUrl(item);
  return {
    imageUrl: fallback,
    isHdCover: Boolean(fallback && !isLowResTrendThumbnailUrl(fallback)),
  };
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
  return compact || '技术趋势';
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

  let bestCategory = '技术趋势';
  let bestCategoryScore = 0;
  for (const [cat, catScore] of categoryScores.entries()) {
    if (catScore > bestCategoryScore) {
      bestCategory = cat;
      bestCategoryScore = catScore;
    }
  }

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

export function buildTrendPostDraft(
  item: ScoredTrendItem,
  geo: TrendGeo,
  imageUrlOverride?: string,
): { content: string; imageUrl: string; tags: string[] } {
  const geoLabel = GEO_LABELS[geo] ?? geo;
  const trafficText = item.approxTraffic || '热度飙升';
  const rawTags = ['热点观察', item.normalizedTag, item.categoryTag];
  const imageUrl =
    imageUrlOverride !== undefined
      ? sanitizeHttpsUrl(imageUrlOverride, MAX_TREND_IMAGE_URL_LENGTH)
      : resolveTrendImageUrl(item);

  const lines: string[] = [
    `【热点观察】${item.title}`,
    '',
    `近期「${item.title}」在 ${geoLabel} 地区搜索热度上升（近似搜索量：${trafficText}），引发开发者与科技社区关注。`,
  ];

  const topNews = item.newsItems.slice(0, 3);
  if (topNews.length > 0) {
    lines.push('', '参考资讯要点：');
    for (const news of topNews) {
      const sourceSuffix = news.source ? `（${news.source}）` : '';
      const safeUrl = sanitizeHttpsUrl(
        news.url ?? '',
        MAX_TREND_NEWS_URL_LENGTH,
      );
      lines.push(
        safeUrl
          ? `- ${news.title}${sourceSuffix} ${safeUrl}`
          : `- ${news.title}${sourceSuffix}`,
      );
    }
  }

  lines.push(
    '',
    `你怎么看「${item.title}」背后的技术演进或行业影响？欢迎在评论区分享你的实践与观点。`,
    '',
    `数据来源：Google Trends 实时趋势（${geo}） · 官方热点观察自动同步`,
  );

  const prelimContent = lines.join('\n').trim();
  const mergedTags = mergePostTags(prelimContent, rawTags);
  const hashtagLine = mergedTags.map((t) => `#${t}`).join(' ');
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
  const finalTags = mergePostTags(finalContent, mergedTags);

  return {
    content: finalContent,
    imageUrl,
    tags: finalTags,
  };
}

export async function fetchGoogleTrendsRss(
  geo: TrendGeo,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const url = `https://trends.google.com/trending/rss?geo=${encodeURIComponent(geo)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TREND_FETCH_TIMEOUT_MS);

  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: {
        'User-Agent': TREND_USER_AGENT,
        Accept:
          'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Google Trends RSS 返回异常状态码 HTTP ${res.status}`);
    }
    return await res.text();
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(
        `请求 Google Trends RSS 超时（超过 ${TREND_FETCH_TIMEOUT_MS / 1000} 秒）`,
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function runTrendsSync(
  db: D1Database,
  options: RunTrendsSyncOptions,
): Promise<RunTrendsSyncResult> {
  const nowDate = options.now ?? new Date();
  const startedAt = nowDate.toISOString();
  const runId = `trun_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;

  const config = await ensureTrendConfig(db);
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

  try {
    await ensureOfficialTrendsAccount(db);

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

    for (const item of candidates) {
      const existing = await db
        .prepare(
          `SELECT id, status, post_id
           FROM trend_topics
           WHERE geo = ?
             AND normalized_slug = ?
             AND last_seen_at >= ?
           ORDER BY last_seen_at DESC
           LIMIT 1`,
        )
        .bind(geo, item.normalizedSlug, windowCutoffIso)
        .first<{ id: string; status: string; post_id: string | null }>();

      const itemNowIso = new Date().toISOString();
      const newsJson = JSON.stringify(item.newsItems);

      const buildPostImageUpdateStatement = async (postId: string | null) => {
        if (!postId) return null;
        const existingPost = await db
          .prepare('SELECT image_url FROM posts WHERE id = ? LIMIT 1')
          .bind(postId)
          .first<{ image_url: string | null }>();
        if (!existingPost) return null;

        const currentImage = (existingPost.image_url ?? '').trim();
        const isCurrentEmpty = currentImage === '';
        const isCurrentLowRes =
          !isCurrentEmpty && isLowResTrendThumbnailUrl(currentImage);

        // Already has a non-empty HD cover image: do not fetch or overwrite
        if (!isCurrentEmpty && !isCurrentLowRes) {
          return null;
        }

        const resolved = await resolveTrendCoverImage(item, {
          fetchImpl: options.fetchImpl,
        });
        if (!resolved.imageUrl) return null;

        if (isCurrentEmpty) {
          return db
            .prepare(
              `UPDATE posts
               SET image_url = ?, updated_at = ?
               WHERE id = ? AND (image_url IS NULL OR trim(image_url) = '')`,
            )
            .bind(resolved.imageUrl, itemNowIso, postId);
        }

        if (isCurrentLowRes && resolved.isHdCover) {
          return db
            .prepare(
              `UPDATE posts
               SET image_url = ?, updated_at = ?
               WHERE id = ?
                 AND (
                   image_url IS NULL
                   OR trim(image_url) = ''
                   OR lower(image_url) LIKE '%encrypted-tbn%'
                 )`,
            )
            .bind(resolved.imageUrl, itemNowIso, postId);
        }

        return null;
      };

      if (existing) {
        // Idempotent update: refresh traffic snapshot and related news without creating a duplicate post,
        // backfill empty image_url, or upgrade encrypted-tbn thumbnails to HD cover images.
        const updateStatements = [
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
              item.approxTraffic,
              item.approxTrafficNum,
              item.relevanceScore,
              newsJson,
              itemNowIso,
              itemNowIso,
              existing.id,
            ),
        ];
        const postImageStmt = await buildPostImageUpdateStatement(
          existing.post_id,
        );
        if (postImageStmt) {
          updateStatements.push(postImageStmt);
        }
        await db.batch(updateStatements);
        updatedCount += 1;
        continue;
      }

      const trendKey = `${geo}:${item.normalizedSlug}:${windowBucket}`;
      const existingByKey = await db
        .prepare(
          'SELECT id, post_id FROM trend_topics WHERE trend_key = ? LIMIT 1',
        )
        .bind(trendKey)
        .first<{ id: string; post_id: string | null }>();

      if (existingByKey) {
        const updateStatements = [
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
              item.approxTraffic,
              item.approxTrafficNum,
              item.relevanceScore,
              newsJson,
              itemNowIso,
              itemNowIso,
              existingByKey.id,
            ),
        ];
        const postImageStmt = await buildPostImageUpdateStatement(
          existingByKey.post_id,
        );
        if (postImageStmt) {
          updateStatements.push(postImageStmt);
        }
        await db.batch(updateStatements);
        updatedCount += 1;
        continue;
      }

      if (publishedCount >= maxPostsPerRun) {
        // Record observed trend topic without publishing another post so discover can still surface it
        const topicId = `tt_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
        await db
          .prepare(
            `INSERT OR IGNORE INTO trend_topics
             (id, trend_key, geo, normalized_slug, raw_title, normalized_tag, approx_traffic, approx_traffic_num, relevance_score, news_items_json, source_attribution, status, post_id, first_seen_at, last_seen_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Google Trends RSS', 'observed', NULL, ?, ?, ?)`,
          )
          .bind(
            topicId,
            trendKey,
            geo,
            item.normalizedSlug,
            item.title,
            item.normalizedTag,
            item.approxTraffic,
            item.approxTrafficNum,
            item.relevanceScore,
            newsJson,
            itemNowIso,
            itemNowIso,
            itemNowIso,
          )
          .run();
        continue;
      }

      const resolvedCover = await resolveTrendCoverImage(item, {
        fetchImpl: options.fetchImpl,
      });
      const draft = buildTrendPostDraft(item, geo, resolvedCover.imageUrl);
      const postId = crypto.randomUUID();
      const topicId = `tt_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;

      await db.batch([
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?)`,
          )
          .bind(
            postId,
            OFFICIAL_TRENDS_USER_ID,
            draft.content,
            draft.imageUrl,
            JSON.stringify(draft.tags),
            itemNowIso,
            itemNowIso,
          ),
        db
          .prepare(
            'UPDATE users SET posts_count = posts_count + 1 WHERE id = ?',
          )
          .bind(OFFICIAL_TRENDS_USER_ID),
        ...buildInsertPostTagsStatements(db, postId, draft.tags, itemNowIso),
        db
          .prepare(
            `INSERT INTO trend_topics
             (id, trend_key, geo, normalized_slug, raw_title, normalized_tag, approx_traffic, approx_traffic_num, relevance_score, news_items_json, source_attribution, status, post_id, first_seen_at, last_seen_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Google Trends RSS', 'published', ?, ?, ?, ?)`,
          )
          .bind(
            topicId,
            trendKey,
            geo,
            item.normalizedSlug,
            item.title,
            item.normalizedTag,
            item.approxTraffic,
            item.approxTrafficNum,
            item.relevanceScore,
            newsJson,
            postId,
            itemNowIso,
            itemNowIso,
            itemNowIso,
          ),
      ]);

      publishedCount += 1;
      publishedPostIds.push(postId);
    }

    const finishedAt = new Date().toISOString();
    await db
      .prepare(
        `UPDATE trend_runs
         SET status = 'success',
             fetched_count = ?,
             matched_count = ?,
             published_count = ?,
             updated_count = ?,
             error_message = '',
             finished_at = ?
         WHERE id = ?`,
      )
      .bind(
        fetchedCount,
        matchedCount,
        publishedCount,
        updatedCount,
        finishedAt,
        runId,
      )
      .run();

    return {
      run: {
        id: runId,
        triggerSource: options.triggerSource,
        geo,
        status: 'success',
        fetchedCount,
        matchedCount,
        publishedCount,
        updatedCount,
        errorMessage: '',
        startedAt,
        finishedAt,
      },
      publishedPostIds,
    };
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message.slice(0, 500) : '未知同步错误';
    const finishedAt = new Date().toISOString();
    await db
      .prepare(
        `UPDATE trend_runs
         SET status = 'failed',
             fetched_count = ?,
             matched_count = ?,
             published_count = ?,
             updated_count = ?,
             error_message = ?,
             finished_at = ?
         WHERE id = ?`,
      )
      .bind(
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
        status: 'failed',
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
  }
}

export async function getTrendsAdminStatus(db: D1Database): Promise<{
  config: TrendConfig;
  recentRuns: TrendRunSummary[];
  recentTopics: TrendTopicSummary[];
  stats: {
    totalRuns: number;
    totalPublished: number;
    lastRunAt: string | null;
    lastRunStatus: string | null;
  };
}> {
  const config = await ensureTrendConfig(db);

  const [runsRes, topicsRes, totalsRow] = await Promise.all([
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
  };
}
