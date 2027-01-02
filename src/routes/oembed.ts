import type { D1Database } from '@cloudflare/workers-types';
import { type Context, Hono } from 'hono';
import {
  getPostSelfLabelDefinition,
  type PostSelfLabel,
} from '../../shared/display-preferences';
import { getSeoLanguageMetadata } from '../../shared/languages';
import { extractPostHeadline } from '../../shared/post-headline';
import {
  formatSelfLabelsNotice,
  resolveNormalizedSelfLabels,
} from '../lib/content-protection';
import {
  escapeHtml,
  type ResolvedPublicPostImage,
  resolvePublicImageUrl,
  resolvePublicPostImages,
} from '../lib/edge-seo';
import {
  buildNormalizedEdgeCacheKey,
  withPublicEdgeCache,
} from '../lib/public-edge-cache';
import type { AppEnv } from '../types';
import {
  NOINDEX_HEADER_VALUE,
  resolveSiteOrigin,
  withNoIndexHeader,
} from './seo';

export type EmbedTheme = 'auto' | 'light' | 'dark';

export const OEMBED_DEFAULT_WIDTH = 550;
export const OEMBED_MIN_WIDTH = 280;
export const OEMBED_MAX_WIDTH = 650;
export const OEMBED_MIN_HEIGHT = 180;
export const OEMBED_MAX_HEIGHT = 1200;
export const OEMBED_CACHE_AGE_SECONDS = 300;
export const EMBED_PUBLIC_CACHE_CONTROL =
  'public, max-age=60, s-maxage=120, stale-while-revalidate=300';
export const EMBED_NOT_FOUND_CACHE_CONTROL = 'no-store';
export const EMBED_RESIZE_SCRIPT_CACHE_CONTROL =
  'public, max-age=86400, stale-while-revalidate=86400';
export const OEMBED_CORS_ALLOW_ORIGIN = '*';
export const OEMBED_CORS_ALLOW_METHODS = 'GET, OPTIONS';
export const OEMBED_CORS_ALLOW_HEADERS = 'Accept, Content-Type';
export const OEMBED_CORS_MAX_AGE = '86400';

const DEFAULT_SITE_NAME = 'dev社区';
const MAX_POST_ID_LENGTH = 128;

export interface EmbedPostRow {
  id: string;
  author_id: string;
  content: string;
  image_url: string | null;
  images_json: string | null;
  content_warning: string | null;
  self_labels_json?: string | null;
  is_sensitive: number | null;
  language: string | null;
  likes_count: number;
  comments_count: number;
  reposts_count: number;
  shares_count: number;
  created_at: string;
  edited_at: string | null;
  author_nickname: string;
  author_avatar_url: string;
  author_is_official: number;
  author_official_badge: string;
  quoted_id: string | null;
  quoted_content: string | null;
  quoted_created_at: string | null;
  quoted_author_id: string | null;
  quoted_author_nickname: string | null;
  quoted_author_is_official: number | null;
}

interface SiteNameRow {
  site_name: string | null;
}

export interface EmbedPostRecord {
  siteName: string;
  post: EmbedPostRow;
}

export interface OEmbedPostMetaRow {
  id: string;
  author_id: string;
  content_prefix: string;
  content_length: number;
  image_url: string | null;
  images_json: string | null;
  content_warning: string | null;
  self_labels_json?: string | null;
  is_sensitive: number | null;
  author_nickname: string;
  has_quoted_post: number;
}

export interface OEmbedPostMetaRecord {
  siteName: string;
  post: OEmbedPostMetaRow;
}

export type EmbedHeightInput =
  | Pick<EmbedPostRow, 'content' | 'image_url' | 'images_json' | 'quoted_id'>
  | Pick<
      OEmbedPostMetaRow,
      'content_length' | 'image_url' | 'images_json' | 'has_quoted_post'
    >;

export interface OEmbedResponsePayload {
  type: 'rich';
  version: '1.0';
  title: string;
  author_name: string;
  author_url: string;
  provider_name: string;
  provider_url: string;
  cache_age: number;
  width: number;
  height: number;
  html: string;
}

export function normalizeEmbedPostId(
  raw: string | undefined | null,
): string | null {
  if (!raw) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const normalized = decoded.trim();
  if (
    !normalized ||
    normalized.length > MAX_POST_ID_LENGTH ||
    normalized.includes('/') ||
    normalized.includes('\\') ||
    normalized === '.' ||
    normalized === '..'
  ) {
    return null;
  }
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return null;
    }
  }
  return normalized;
}

export function parseOEmbedPostUrl(
  rawUrl: string | undefined | null,
  allowedOrigins: ReadonlyArray<string>,
): { ok: true; postId: string; origin: string } | { ok: false; error: string } {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return { ok: false, error: '缺少必填参数 url' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'url 参数格式无效' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'url 参数仅支持 http/https 协议' };
  }

  const normalizedOrigins = new Set(
    allowedOrigins.map((origin) => origin.trim()).filter(Boolean),
  );
  if (!normalizedOrigins.has(parsed.origin)) {
    return { ok: false, error: '仅支持当前站点同源的动态链接' };
  }

  const match = /^\/posts\/([^/]+)\/?$/.exec(parsed.pathname);
  if (!match) {
    return { ok: false, error: 'url 必须指向 /posts/:id 动态页面' };
  }

  const postId = normalizeEmbedPostId(match[1]);
  if (!postId) {
    return { ok: false, error: '动态 ID 参数无效' };
  }

  return { ok: true, postId, origin: parsed.origin };
}

export function parseOEmbedTheme(
  raw: string | undefined | null,
): { ok: true; theme: EmbedTheme } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw.trim() === '') {
    return { ok: true, theme: 'auto' };
  }
  const normalized = raw.trim().toLowerCase();
  if (
    normalized === 'auto' ||
    normalized === 'light' ||
    normalized === 'dark'
  ) {
    return { ok: true, theme: normalized };
  }
  return {
    ok: false,
    error: 'theme 参数无效，仅支持 auto、light 或 dark',
  };
}

export function normalizeEmbedPageTheme(
  raw: string | undefined | null,
): EmbedTheme {
  const parsed = parseOEmbedTheme(raw);
  return parsed.ok ? parsed.theme : 'auto';
}

export function parsePositiveDimensionParam(
  raw: string | undefined | null,
  paramName: 'maxwidth' | 'maxheight',
): { ok: true; value: number | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw.trim() === '') {
    return { ok: true, value: null };
  }
  const trimmed = raw.trim();
  if (!/^[1-9]\d*$/.test(trimmed)) {
    return { ok: false, error: `${paramName} 必须为正整数` };
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return { ok: false, error: `${paramName} 必须为正整数` };
  }
  return { ok: true, value: parsed };
}

export function estimateEmbedHeight(
  post: EmbedHeightInput,
  origin: string,
): number {
  let height = 220;
  const contentLen =
    'content_length' in post
      ? Math.max(0, Number(post.content_length ?? 0))
      : (post.content ?? '').trim().length;
  if (contentLen > 120) {
    height += Math.min(220, Math.ceil((contentLen - 120) / 3));
  }
  const images = resolvePublicPostImages(
    post.images_json,
    post.image_url,
    origin,
  );
  if (images.length > 0) {
    height += images.length === 1 ? 260 : 220;
  }
  const hasQuotedPost =
    'has_quoted_post' in post
      ? Boolean(post.has_quoted_post)
      : Boolean(post.quoted_id);
  if (hasQuotedPost) {
    height += 120;
  }
  return Math.max(OEMBED_MIN_HEIGHT, Math.min(OEMBED_MAX_HEIGHT, height));
}

export function buildEmbedIframeHtml(options: {
  embedUrl: string;
  width: number;
  height: number;
  title: string;
}): string {
  const safeSrc = escapeHtml(options.embedUrl);
  const safeTitle = escapeHtml(options.title);
  return `<iframe src="${safeSrc}" width="${options.width}" height="${options.height}" frameborder="0" style="border:0;max-width:100%;border-radius:16px;" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" title="${safeTitle}"></iframe>`;
}

export function resolveEmbedPostTitle(post: {
  author_nickname: string;
  content_warning?: string | null;
  self_labels_json?: string | null;
  selfLabels?: readonly PostSelfLabel[] | null;
  is_sensitive?: number | null;
  content?: string | null;
  content_prefix?: string | null;
}): string {
  const warningText = post.content_warning?.trim() || '';
  if (warningText) {
    const truncatedWarning =
      warningText.length > 80
        ? `${warningText.slice(0, 80).trimEnd()}...`
        : warningText;
    return `内容提示：${truncatedWarning}`;
  }
  const selfLabelsNotice = formatSelfLabelsNotice(
    post.selfLabels ?? post.self_labels_json,
  );
  if (selfLabelsNotice) {
    return selfLabelsNotice;
  }
  if (post.is_sensitive) {
    return '内容提示：敏感内容';
  }
  const contentForHeadline =
    'content_prefix' in post && post.content_prefix !== undefined
      ? (post.content_prefix ?? '')
      : (post.content ?? '');
  return (
    extractPostHeadline(contentForHeadline, 80) ||
    `${post.author_nickname} 的动态`
  );
}

export function buildOEmbedPayload(options: {
  origin: string;
  siteName: string;
  post: EmbedPostRow | OEmbedPostMetaRow;
  theme: EmbedTheme;
  maxWidth: number | null;
  maxHeight: number | null;
}): OEmbedResponsePayload {
  const { origin, siteName, post, theme, maxWidth, maxHeight } = options;
  const width = Math.max(
    OEMBED_MIN_WIDTH,
    Math.min(OEMBED_MAX_WIDTH, maxWidth ?? OEMBED_DEFAULT_WIDTH),
  );
  const estimatedHeight = estimateEmbedHeight(post, origin);
  const height = Math.max(
    OEMBED_MIN_HEIGHT,
    Math.min(
      OEMBED_MAX_HEIGHT,
      maxHeight !== null
        ? Math.min(estimatedHeight, maxHeight)
        : estimatedHeight,
    ),
  );

  const title = resolveEmbedPostTitle(post);
  const embedUrl = `${origin}/embed/posts/${encodeURIComponent(post.id)}${theme === 'auto' ? '' : `?theme=${encodeURIComponent(theme)}`}`;
  const authorUrl = `${origin}/users/${encodeURIComponent(post.author_id)}`;

  return {
    type: 'rich',
    version: '1.0',
    title,
    author_name: post.author_nickname,
    author_url: authorUrl,
    provider_name: siteName,
    provider_url: `${origin}/`,
    cache_age: OEMBED_CACHE_AGE_SECONDS,
    width,
    height,
    html: buildEmbedIframeHtml({
      embedUrl,
      width,
      height,
      title: `${post.author_nickname} - ${siteName}`,
    }),
  };
}

export function buildOEmbedCacheKey(options: {
  origin: string;
  postId: string;
  theme: EmbedTheme;
  maxWidth: number | null;
  maxHeight: number | null;
}): Request {
  return buildNormalizedEdgeCacheKey({
    origin: options.origin,
    pathname: '/api/oembed',
    queryParams: {
      postId: options.postId,
      theme: options.theme,
      maxwidth: options.maxWidth,
      maxheight: options.maxHeight,
    },
  });
}

export function buildEmbedPostCacheKey(options: {
  origin: string;
  postId: string;
  theme: EmbedTheme;
}): Request {
  return buildNormalizedEdgeCacheKey({
    origin: options.origin,
    pathname: `/embed/posts/${encodeURIComponent(options.postId)}`,
    queryParams: {
      theme: options.theme,
    },
  });
}

export async function fetchPublicOEmbedMeta(
  db: D1Database,
  postId: string,
): Promise<OEmbedPostMetaRecord | null> {
  const [siteResult, postResult] = await db.batch([
    db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
    db
      .prepare(
        `SELECT p.id,
                p.author_id,
                SUBSTR(COALESCE(p.content, ''), 1, 200) AS content_prefix,
                LENGTH(TRIM(COALESCE(p.content, ''))) AS content_length,
                p.image_url,
                p.images_json,
                p.content_warning,
                COALESCE(p.self_labels_json, '[]') AS self_labels_json,
                p.is_sensitive,
                u.nickname AS author_nickname,
                CASE
                  WHEN p.quoted_post_id IS NOT NULL
                    AND EXISTS (
                      SELECT 1
                      FROM posts qp
                      JOIN users qu ON qu.id = qp.author_id
                      WHERE qp.id = p.quoted_post_id
                        AND qp.visibility = 'public'
                        AND qu.status = 'active'
                        AND COALESCE(qu.hide_from_logged_out, 0) = 0
                        AND NOT EXISTS (
                          SELECT 1
                          FROM detached_quotes dq
                          WHERE dq.quoted_post_id = qp.id
                            AND dq.quoting_post_id = p.id
                        )
                    )
                  THEN 1
                  ELSE 0
                END AS has_quoted_post
         FROM posts p
         JOIN users u ON u.id = p.author_id
         WHERE p.id = ?
           AND p.visibility = 'public'
           AND u.status = 'active'
           AND COALESCE(u.hide_from_logged_out, 0) = 0
         LIMIT 1`,
      )
      .bind(postId),
  ]);

  const siteRow = (siteResult?.results?.[0] as SiteNameRow | undefined) ?? null;
  const postRow =
    (postResult?.results?.[0] as OEmbedPostMetaRow | undefined) ?? null;
  if (!postRow) {
    return null;
  }

  const siteName = siteRow?.site_name?.trim() || DEFAULT_SITE_NAME;
  return { siteName, post: postRow };
}

export async function fetchPublicEmbedPost(
  db: D1Database,
  postId: string,
): Promise<EmbedPostRecord | null> {
  const [siteResult, postResult] = await db.batch([
    db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
    db
      .prepare(
        `SELECT p.id, p.author_id, p.content, p.image_url, p.images_json,
                p.content_warning, COALESCE(p.self_labels_json, '[]') AS self_labels_json, p.is_sensitive, p.language,
                p.likes_count, p.comments_count,
                COALESCE(pm.reposts_count, 0) AS reposts_count,
                COALESCE(pm.shares_count, 0) AS shares_count,
                p.created_at, p.edited_at,
                u.nickname AS author_nickname,
                COALESCE(up.avatar_url, '') AS author_avatar_url,
                CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
                COALESCE(oa.badge_label, '') AS author_official_badge,
                qp.id AS quoted_id,
                SUBSTR(qp.content, 1, 240) AS quoted_content,
                qp.created_at AS quoted_created_at,
                qp.author_id AS quoted_author_id,
                qu.nickname AS quoted_author_nickname,
                CASE WHEN qoa.user_id IS NOT NULL THEN 1 ELSE 0 END AS quoted_author_is_official
         FROM posts p
         JOIN users u ON u.id = p.author_id
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN official_accounts oa ON oa.user_id = u.id
         LEFT JOIN post_metrics pm ON pm.post_id = p.id
         LEFT JOIN posts qp ON qp.id = p.quoted_post_id
           AND qp.visibility = 'public'
           AND NOT EXISTS (
             SELECT 1
             FROM detached_quotes dq
             WHERE dq.quoted_post_id = qp.id
               AND dq.quoting_post_id = p.id
           )
         LEFT JOIN users qu ON qu.id = qp.author_id
           AND qu.status = 'active'
           AND COALESCE(qu.hide_from_logged_out, 0) = 0
         LEFT JOIN official_accounts qoa ON qoa.user_id = qu.id
         WHERE p.id = ?
           AND p.visibility = 'public'
           AND u.status = 'active'
           AND COALESCE(u.hide_from_logged_out, 0) = 0
         LIMIT 1`,
      )
      .bind(postId),
  ]);

  const siteRow = (siteResult?.results?.[0] as SiteNameRow | undefined) ?? null;
  const postRow =
    (postResult?.results?.[0] as EmbedPostRow | undefined) ?? null;
  if (!postRow) {
    return null;
  }

  const siteName = siteRow?.site_name?.trim() || DEFAULT_SITE_NAME;
  return { siteName, post: postRow };
}

function formatEmbedTimestamp(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(
    trimmed,
  )
    ? `${trimmed.replace(' ', 'T')}Z`
    : trimmed;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) {
    return trimmed;
  }
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mi = String(date.getUTCMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi} UTC`;
}

function renderEscapedContentHtml(content: string): string {
  const normalized = content.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return '';
  }
  const paragraphs = normalized.split(/\n{2,}/);
  return paragraphs
    .map((paragraph) => {
      const escapedLines = paragraph
        .split('\n')
        .map((line) => escapeHtml(line))
        .join('<br />');
      return `<p class="embed-text">${escapedLines}</p>`;
    })
    .join('');
}

function renderEmbedImagesHtml(
  images: ResolvedPublicPostImage[],
  isSensitive = false,
): string {
  if (images.length === 0) return '';
  const limited = images.slice(0, 4);
  const gridClass =
    limited.length === 1
      ? 'embed-media embed-media--single'
      : 'embed-media embed-media--grid';
  const items = limited
    .map((img, index) => {
      const alt = img.alt?.trim() || '动态配图';
      const imgHtml = `<img src="${escapeHtml(img.url)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`;
      if (!isSensitive) {
        return `<figure class="embed-media-item">${imgHtml}</figure>`;
      }
      const toggleId = `embed-media-reveal-${index}`;
      return `<figure class="embed-media-item embed-media-item--sensitive"><input class="embed-media-toggle" type="checkbox" id="${toggleId}" aria-label="切换显示敏感图片 ${index + 1}" />${imgHtml}<label class="embed-media-overlay" for="${toggleId}"><span class="embed-media-overlay-badge">敏感图片 · 点击查看</span></label><label class="embed-media-hide-btn" for="${toggleId}">重新遮罩</label></figure>`;
    })
    .join('');
  return `<div class="${gridClass}">${items}</div>`;
}

const EMBED_BASE_CSS = `
:root{
  color-scheme:light dark;
  --bg:#ffffff;
  --bg-subtle:#f8fafc;
  --border:#e2e8f0;
  --text:#0f172a;
  --text-secondary:#475569;
  --text-muted:#64748b;
  --accent:#2563eb;
  --accent-bg:#eff6ff;
  --badge-bg:#dbeafe;
  --badge-fg:#1d4ed8;
  --warn-bg:#fef3c7;
  --warn-fg:#92400e;
}
:root[data-theme="light"]{color-scheme:light;}
:root[data-theme="dark"]{
  color-scheme:dark;
  --bg:#0f172a;
  --bg-subtle:#1e293b;
  --border:#334155;
  --text:#f8fafc;
  --text-secondary:#cbd5e1;
  --text-muted:#94a3b8;
  --accent:#60a5fa;
  --accent-bg:#172554;
  --badge-bg:#1e3a8a;
  --badge-fg:#bfdbfe;
  --warn-bg:#451a03;
  --warn-fg:#fcd34d;
}
@media (prefers-color-scheme: dark){
  :root[data-theme="auto"]{
    --bg:#0f172a;
    --bg-subtle:#1e293b;
    --border:#334155;
    --text:#f8fafc;
    --text-secondary:#cbd5e1;
    --text-muted:#94a3b8;
    --accent:#60a5fa;
    --accent-bg:#172554;
    --badge-bg:#1e3a8a;
    --badge-fg:#bfdbfe;
    --warn-bg:#451a03;
    --warn-fg:#fcd34d;
  }
}
*{box-sizing:border-box;}
html,body{margin:0;padding:0;background:transparent;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;color:var(--text);-webkit-font-smoothing:antialiased;}
a{color:inherit;text-decoration:none;}
.embed-card{background:var(--bg);border:1px solid var(--border);border-radius:16px;padding:16px 18px;display:flex;flex-direction:column;gap:12px;}
.embed-header{display:flex;align-items:center;justify-content:space-between;gap:12px;}
.embed-author{display:flex;align-items:center;gap:10px;min-width:0;}
.embed-avatar{width:40px;height:40px;border-radius:9999px;object-fit:cover;flex-shrink:0;background:var(--bg-subtle);border:1px solid var(--border);}
.embed-avatar-fallback{width:40px;height:40px;border-radius:9999px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;font-weight:700;font-size:15px;background:var(--accent-bg);color:var(--accent);border:1px solid var(--border);}
.embed-author-meta{min-width:0;display:flex;flex-direction:column;gap:2px;}
.embed-author-line{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.embed-author-name{font-size:14px;font-weight:700;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:220px;}
.embed-author-name:hover{text-decoration:underline;}
.embed-badge{display:inline-flex;align-items:center;padding:1px 7px;border-radius:9999px;font-size:11px;font-weight:600;background:var(--badge-bg);color:var(--badge-fg);}
.embed-time{font-size:12px;color:var(--text-muted);}
.embed-brand{font-size:12px;font-weight:700;color:var(--accent);padding:4px 10px;border-radius:9999px;background:var(--accent-bg);white-space:nowrap;flex-shrink:0;}
.embed-brand:hover{opacity:0.9;}
.embed-warning{font-size:12px;font-weight:600;padding:8px 12px;border-radius:10px;background:var(--warn-bg);color:var(--warn-fg);}
.embed-spoiler{display:flex;flex-direction:column;}
.embed-spoiler-summary{display:flex;align-items:center;justify-content:space-between;gap:10px;cursor:pointer;list-style:none;user-select:none;}
.embed-spoiler-summary::-webkit-details-marker{display:none;}
.embed-spoiler-summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px;}
.embed-warning-label{min-width:0;word-break:break-word;}
.embed-spoiler-toggle{flex-shrink:0;font-size:11px;font-weight:700;padding:2px 8px;border-radius:9999px;border:1px solid currentColor;opacity:0.9;}
.embed-spoiler[open] .embed-spoiler-toggle--show{display:none;}
.embed-spoiler:not([open]) .embed-spoiler-toggle--hide{display:none;}
.embed-spoiler-content{display:flex;flex-direction:column;gap:12px;margin-top:12px;}
.embed-body{display:flex;flex-direction:column;gap:8px;}
.embed-text{margin:0;font-size:15px;line-height:1.6;color:var(--text);word-break:break-word;white-space:normal;}
.embed-media{display:grid;gap:8px;}
.embed-media--single{grid-template-columns:1fr;}
.embed-media--grid{grid-template-columns:repeat(2,minmax(0,1fr));}
.embed-media-item{margin:0;border-radius:12px;overflow:hidden;border:1px solid var(--border);background:var(--bg-subtle);}
.embed-media-item img{display:block;width:100%;max-height:320px;object-fit:cover;}
.embed-media--grid .embed-media-item img{height:160px;}
.embed-media-item--sensitive{position:relative;}
.embed-media-toggle{position:absolute;width:1px;height:1px;margin:0;padding:0;opacity:0;pointer-events:none;}
.embed-media-item--sensitive img{filter:blur(22px) brightness(0.75);transform:scale(1.08);transition:filter 0.2s ease,transform 0.2s ease;}
.embed-media-item--sensitive .embed-media-toggle:checked ~ img{filter:none;transform:none;}
.embed-media-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(15,23,42,0.35);cursor:pointer;text-align:center;}
.embed-media-overlay-badge{display:inline-flex;align-items:center;padding:6px 12px;border-radius:9999px;font-size:12px;font-weight:600;background:rgba(15,23,42,0.82);color:#ffffff;border:1px solid rgba(255,255,255,0.2);}
.embed-media-item--sensitive .embed-media-toggle:checked ~ .embed-media-overlay{display:none;}
.embed-media-hide-btn{display:none;position:absolute;top:8px;right:8px;align-items:center;padding:4px 10px;border-radius:9999px;font-size:11px;font-weight:600;background:rgba(15,23,42,0.78);color:#ffffff;border:1px solid rgba(255,255,255,0.2);cursor:pointer;}
.embed-media-item--sensitive .embed-media-toggle:checked ~ .embed-media-hide-btn{display:inline-flex;}
.embed-media-toggle:focus-visible ~ .embed-media-overlay,.embed-media-toggle:focus-visible ~ .embed-media-hide-btn{outline:2px solid var(--accent);outline-offset:2px;}
.embed-quote{display:flex;flex-direction:column;gap:6px;padding:12px 14px;border-radius:12px;border:1px solid var(--border);background:var(--bg-subtle);}
.embed-quote:hover{border-color:var(--accent);}
.embed-quote-header{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--text-muted);}
.embed-quote-author{font-weight:700;color:var(--text);}
.embed-quote-text{margin:0;font-size:13px;line-height:1.5;color:var(--text-secondary);word-break:break-word;}
.embed-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:10px;border-top:1px solid var(--border);font-size:12px;color:var(--text-muted);flex-wrap:wrap;}
.embed-stats{display:flex;align-items:center;gap:14px;font-variant-numeric:tabular-nums;}
.embed-cta{font-size:12px;font-weight:600;color:var(--accent);}
.embed-cta:hover{text-decoration:underline;}
.embed-empty{padding:28px 20px;text-align:center;color:var(--text-muted);font-size:14px;}
.embed-empty-title{margin:0 0 6px;font-size:15px;font-weight:700;color:var(--text);}
.embed-empty-desc{margin:0;font-size:13px;color:var(--text-muted);}
`.trim();

export const EMBED_RESIZE_SCRIPT = `(function(){
  if (!window.parent || window.parent === window) return;
  var postId = document.documentElement.getAttribute('data-post-id') || '';
  var lastHeight = 0;
  function reportHeight(){
    var card = document.querySelector('.embed-card');
    var raw = card ? Math.ceil(card.getBoundingClientRect().height) : Math.ceil(document.documentElement.scrollHeight);
    var height = Math.max(120, Math.min(2000, raw || 180));
    if (height === lastHeight) return;
    lastHeight = height;
    try {
      window.parent.postMessage({ type: 'atd:embed:resize', postId: postId, height: height }, '*');
    } catch (_) {}
  }
  function bindToggleListeners(){
    var detailsList = document.querySelectorAll('details');
    for (var i = 0; i < detailsList.length; i++) {
      detailsList[i].addEventListener('toggle', reportHeight);
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function(){
      bindToggleListeners();
      reportHeight();
    }, { once: true });
  } else {
    bindToggleListeners();
    reportHeight();
  }
  window.addEventListener('load', reportHeight);
  window.addEventListener('resize', reportHeight);
  if (typeof ResizeObserver === 'function' && document.body) {
    try {
      var ro = new ResizeObserver(reportHeight);
      ro.observe(document.body);
    } catch (_) {}
  }
})();
`;

export function renderEmbedPostHtml(options: {
  origin: string;
  siteName: string;
  post: EmbedPostRow;
  theme: EmbedTheme;
}): string {
  const { origin, siteName, post, theme } = options;
  const postUrl = `${origin}/posts/${encodeURIComponent(post.id)}`;
  const authorUrl = `${origin}/users/${encodeURIComponent(post.author_id)}`;
  const homeUrl = `${origin}/`;
  const title = resolveEmbedPostTitle(post);
  const langMeta = getSeoLanguageMetadata(post.language);
  const htmlLang = langMeta?.bcp47 ?? 'zh-CN';

  const avatarUrl = resolvePublicImageUrl(post.author_avatar_url, origin);
  const initialChar = (post.author_nickname.trim()[0] || '?').toUpperCase();
  const avatarHtml = avatarUrl
    ? `<img class="embed-avatar" src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(post.author_nickname)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`
    : `<span class="embed-avatar-fallback" aria-hidden="true">${escapeHtml(initialChar)}</span>`;

  const officialBadgeText = post.author_is_official
    ? post.author_official_badge.trim() || '官方'
    : '';
  const badgeHtml = officialBadgeText
    ? `<span class="embed-badge">${escapeHtml(officialBadgeText)}</span>`
    : '';

  const formattedTime = formatEmbedTimestamp(post.created_at);
  const editedSuffix = post.edited_at ? ' · 已编辑' : '';

  const warningText = post.content_warning?.trim() || '';
  const selfLabels = resolveNormalizedSelfLabels(post.self_labels_json);
  const selfLabelsText = selfLabels
    .map((label) => getPostSelfLabelDefinition(label).label)
    .join('、');
  const hasContentProtection = Boolean(
    warningText || selfLabels.length > 0 || post.is_sensitive,
  );
  const warningLabel = warningText || selfLabelsText || '敏感内容';

  const images = resolvePublicPostImages(
    post.images_json,
    post.image_url,
    origin,
  );
  const imagesHtml = renderEmbedImagesHtml(images, hasContentProtection);

  let quotedHtml = '';
  if (post.quoted_id && post.quoted_author_nickname) {
    const quotedUrl = `${origin}/posts/${encodeURIComponent(post.quoted_id)}`;
    const quotedContent = (post.quoted_content ?? '').trim();
    const quotedExcerpt =
      quotedContent.length > 220
        ? `${quotedContent.slice(0, 220).trimEnd()}...`
        : quotedContent;
    const quotedOfficial = post.quoted_author_is_official
      ? '<span class="embed-badge">官方</span>'
      : '';
    quotedHtml = `<a class="embed-quote" href="${escapeHtml(quotedUrl)}" target="_blank" rel="noopener noreferrer"><div class="embed-quote-header"><span class="embed-quote-author">${escapeHtml(post.quoted_author_nickname)}</span>${quotedOfficial}${post.quoted_created_at ? `<span>· ${escapeHtml(formatEmbedTimestamp(post.quoted_created_at))}</span>` : ''}</div><p class="embed-quote-text">${escapeHtml(quotedExcerpt)}</p></a>`;
  }

  const bodyHtml = `<div class="embed-body">${renderEscapedContentHtml(post.content ?? '')}</div>`;
  const mainContentHtml = hasContentProtection
    ? `<details class="embed-spoiler"><summary class="embed-warning embed-spoiler-summary"><span class="embed-warning-label">内容提示：${escapeHtml(warningLabel)}</span><span class="embed-spoiler-toggle embed-spoiler-toggle--show">点击展开</span><span class="embed-spoiler-toggle embed-spoiler-toggle--hide">收起内容</span></summary><div class="embed-spoiler-content">${bodyHtml}${imagesHtml}${quotedHtml}</div></details>`
    : `${bodyHtml}${imagesHtml}${quotedHtml}`;

  const likesCount = Number(post.likes_count ?? 0);
  const commentsCount = Number(post.comments_count ?? 0);
  const repostsCount = Number(post.reposts_count ?? 0);

  return `<!doctype html>
<html lang="${escapeHtml(htmlLang)}" data-theme="${escapeHtml(theme)}" data-post-id="${escapeHtml(post.id)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${escapeHtml(title)} - ${escapeHtml(siteName)}</title>
  <style>${EMBED_BASE_CSS}</style>
</head>
<body>
  <article class="embed-card" data-embed-post-id="${escapeHtml(post.id)}">
    <header class="embed-header">
      <div class="embed-author">
        <a href="${escapeHtml(authorUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(post.author_nickname)}">${avatarHtml}</a>
        <div class="embed-author-meta">
          <div class="embed-author-line">
            <a class="embed-author-name" href="${escapeHtml(authorUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(post.author_nickname)}</a>
            ${badgeHtml}
          </div>
          <time class="embed-time" datetime="${escapeHtml(post.created_at)}">${escapeHtml(formattedTime)}${editedSuffix}</time>
        </div>
      </div>
      <a class="embed-brand" href="${escapeHtml(homeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(siteName)}</a>
    </header>
    ${mainContentHtml}
    <footer class="embed-footer">
      <div class="embed-stats">
        <span>${likesCount} 赞</span>
        <span>${commentsCount} 评论</span>
        ${repostsCount > 0 ? `<span>${repostsCount} 转发</span>` : ''}
      </div>
      <a class="embed-cta" href="${escapeHtml(postUrl)}" target="_blank" rel="noopener noreferrer">在 ${escapeHtml(siteName)} 查看原动态 →</a>
    </footer>
  </article>
  <script src="/embed/resize.js" defer></script>
</body>
</html>`;
}

export function renderEmbedNotFoundHtml(options: {
  siteName?: string;
  theme: EmbedTheme;
}): string {
  const siteName = options.siteName?.trim() || DEFAULT_SITE_NAME;
  return `<!doctype html>
<html lang="zh-CN" data-theme="${escapeHtml(options.theme)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>动态不可用 - ${escapeHtml(siteName)}</title>
  <style>${EMBED_BASE_CSS}</style>
</head>
<body>
  <article class="embed-card embed-empty">
    <p class="embed-empty-title">该动态不存在或暂不支持嵌入</p>
    <p class="embed-empty-desc">仅公开发布且作者状态正常的动态支持站外嵌入展示。</p>
  </article>
  <script src="/embed/resize.js" defer></script>
</body>
</html>`;
}

function withOEmbedCorsHeaders(res: Response): Response {
  const headers = new Headers(res.headers);
  headers.set('Access-Control-Allow-Origin', OEMBED_CORS_ALLOW_ORIGIN);
  headers.delete('Access-Control-Allow-Credentials');
  const body =
    res.status === 204 || res.status === 205 || res.status === 304
      ? null
      : res.body;
  return new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

export const oembedRoutes = new Hono<AppEnv>();

oembedRoutes.use('*', async (c, next) => {
  await next();
  c.res = withOEmbedCorsHeaders(c.res);
});

oembedRoutes.options('/', (c) => {
  const requestedHeaders = c.req
    .header('Access-Control-Request-Headers')
    ?.trim();
  const allowHeaders =
    requestedHeaders &&
    requestedHeaders.length <= 256 &&
    /^[a-zA-Z0-9-]+(?:\s*,\s*[a-zA-Z0-9-]+)*$/.test(requestedHeaders)
      ? requestedHeaders
      : OEMBED_CORS_ALLOW_HEADERS;

  return c.body(null, 204, {
    'Access-Control-Allow-Origin': OEMBED_CORS_ALLOW_ORIGIN,
    'Access-Control-Allow-Methods': OEMBED_CORS_ALLOW_METHODS,
    'Access-Control-Allow-Headers': allowHeaders,
    'Access-Control-Max-Age': OEMBED_CORS_MAX_AGE,
    'Cache-Control': 'public, max-age=86400',
    Vary: 'Access-Control-Request-Headers',
  });
});

oembedRoutes.get('/', async (c) => {
  const rawFormat = c.req.query('format');
  if (
    rawFormat !== undefined &&
    rawFormat.trim() !== '' &&
    rawFormat.trim().toLowerCase() !== 'json'
  ) {
    return c.json({ error: '仅支持 json 格式的 oEmbed 响应' }, 501, {
      'Cache-Control': EMBED_NOT_FOUND_CACHE_CONTROL,
    });
  }

  const resolvedOrigin = resolveSiteOrigin(c);
  const reqOrigin = new URL(c.req.url).origin;
  const parsedUrl = parseOEmbedPostUrl(c.req.query('url'), [
    resolvedOrigin,
    reqOrigin,
  ]);
  if (!parsedUrl.ok) {
    return c.json({ error: parsedUrl.error }, 400, {
      'Cache-Control': EMBED_NOT_FOUND_CACHE_CONTROL,
    });
  }

  const parsedTheme = parseOEmbedTheme(c.req.query('theme'));
  if (!parsedTheme.ok) {
    return c.json({ error: parsedTheme.error }, 400, {
      'Cache-Control': EMBED_NOT_FOUND_CACHE_CONTROL,
    });
  }

  const parsedMaxWidth = parsePositiveDimensionParam(
    c.req.query('maxwidth'),
    'maxwidth',
  );
  if (!parsedMaxWidth.ok) {
    return c.json({ error: parsedMaxWidth.error }, 400, {
      'Cache-Control': EMBED_NOT_FOUND_CACHE_CONTROL,
    });
  }

  const parsedMaxHeight = parsePositiveDimensionParam(
    c.req.query('maxheight'),
    'maxheight',
  );
  if (!parsedMaxHeight.ok) {
    return c.json({ error: parsedMaxHeight.error }, 400, {
      'Cache-Control': EMBED_NOT_FOUND_CACHE_CONTROL,
    });
  }

  const cacheKey = buildOEmbedCacheKey({
    origin: parsedUrl.origin,
    postId: parsedUrl.postId,
    theme: parsedTheme.theme,
    maxWidth: parsedMaxWidth.value,
    maxHeight: parsedMaxHeight.value,
  });

  return await withPublicEdgeCache(
    c,
    { cacheKey, label: 'oembed-cache-put' },
    async () => {
      const record = await fetchPublicOEmbedMeta(c.env.DB, parsedUrl.postId);
      if (!record) {
        return c.json({ error: '动态不存在或不可嵌入' }, 404, {
          'Cache-Control': EMBED_NOT_FOUND_CACHE_CONTROL,
        });
      }

      const payload = buildOEmbedPayload({
        origin: parsedUrl.origin,
        siteName: record.siteName,
        post: record.post,
        theme: parsedTheme.theme,
        maxWidth: parsedMaxWidth.value,
        maxHeight: parsedMaxHeight.value,
      });

      return c.json(payload, 200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': EMBED_PUBLIC_CACHE_CONTROL,
        'X-Robots-Tag': NOINDEX_HEADER_VALUE,
        'Access-Control-Allow-Origin': OEMBED_CORS_ALLOW_ORIGIN,
      });
    },
  );
});

export const embedRoutes = new Hono<AppEnv>();

embedRoutes.use('*', async (c, next) => {
  await next();
  c.res = withNoIndexHeader(c.res);
});

embedRoutes.get('/resize.js', (c) => {
  return c.body(EMBED_RESIZE_SCRIPT, 200, {
    'Content-Type': 'application/javascript; charset=utf-8',
    'Cache-Control': EMBED_RESIZE_SCRIPT_CACHE_CONTROL,
  });
});

async function handleEmbedPostRequest(c: Context<AppEnv>): Promise<Response> {
  const theme = normalizeEmbedPageTheme(c.req.query('theme'));
  const postId = normalizeEmbedPostId(c.req.param('id'));
  if (!postId) {
    return c.html(renderEmbedNotFoundHtml({ theme }), 404, {
      'Cache-Control': EMBED_NOT_FOUND_CACHE_CONTROL,
    });
  }

  const origin = resolveSiteOrigin(c);
  const cacheKey = buildEmbedPostCacheKey({ origin, postId, theme });

  return await withPublicEdgeCache(
    c,
    { cacheKey, label: 'embed-post-cache-put' },
    async () => {
      const record = await fetchPublicEmbedPost(c.env.DB, postId);
      if (!record) {
        return c.html(renderEmbedNotFoundHtml({ theme }), 404, {
          'Cache-Control': EMBED_NOT_FOUND_CACHE_CONTROL,
        });
      }

      const html = renderEmbedPostHtml({
        origin,
        siteName: record.siteName,
        post: record.post,
        theme,
      });

      return c.html(html, 200, {
        'Cache-Control': EMBED_PUBLIC_CACHE_CONTROL,
        'X-Robots-Tag': NOINDEX_HEADER_VALUE,
      });
    },
  );
}

embedRoutes.get('/posts/:id', handleEmbedPostRequest);
embedRoutes.get('/posts/:id/', handleEmbedPostRequest);
