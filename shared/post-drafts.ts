export type PostDraftVisibility = 'public' | 'unlisted' | 'followers';
export type PostDraftReplyPolicy =
  'everyone' | 'following' | 'mentioned' | 'none';
export type PostDraftQuotePolicy = 'everyone' | 'followers' | 'nobody';
export type PostDraftPollDurationSeconds = 3600 | 86400 | 259200 | 604800;

export const MAX_DRAFT_CONTENT_LENGTH = 5000;
export const MAX_DRAFT_CONTENT_WARNING_LENGTH = 100;
export const MIN_DRAFT_POLL_OPTIONS = 2;
export const MAX_DRAFT_POLL_OPTIONS = 4;
export const MAX_DRAFT_POLL_OPTION_LENGTH = 50;
export const DEFAULT_DRAFT_POLL_DURATION_SECONDS: PostDraftPollDurationSeconds = 86400;
export const MAX_SAVED_DRAFTS = 20;
export const MAX_THREAD_POSTS = 10;
export const MAX_DRAFT_DISMISSED_IMAGE_URLS = 20;
export const MAX_DRAFT_PAYLOAD_BYTES = 64 * 1024;
export const MAX_DRAFT_ID_LENGTH = 128;
export const MAX_DRAFT_DEVICE_LABEL_LENGTH = 80;

const VALID_REPLY_POLICIES = new Set<PostDraftReplyPolicy>([
  'everyone',
  'following',
  'mentioned',
  'none',
]);

const VALID_QUOTE_POLICIES = new Set<PostDraftQuotePolicy>([
  'everyone',
  'followers',
  'nobody',
]);

const VALID_VISIBILITIES = new Set<PostDraftVisibility>([
  'public',
  'unlisted',
  'followers',
]);

const VALID_POLL_DURATIONS = new Set<PostDraftPollDurationSeconds>([
  3600, 86400, 259200, 604800,
]);

const VALID_DRAFT_ID_PATTERN = /^[a-zA-Z0-9._:-]+$/;

export interface PostDraftPoll {
  enabled: boolean;
  options: string[];
  multiple: boolean;
  hideTotals?: boolean;
  durationSeconds: PostDraftPollDurationSeconds;
}

export interface ThreadPostDraftItem {
  content: string;
  dismissedImageUrls: string[];
  poll?: PostDraftPoll;
  cwEnabled?: boolean;
  contentWarning?: string;
  isSensitive?: boolean;
  hideLinkPreview?: boolean;
}

export interface ThreadPostDraftItemInput {
  content: string;
  dismissedImageUrls?: string[];
  poll?: {
    enabled?: boolean;
    options?: string[];
    multiple?: boolean;
    hideTotals?: boolean;
    durationSeconds?: number;
  } | null;
  cwEnabled?: boolean;
  contentWarning?: string;
  isSensitive?: boolean;
  hideLinkPreview?: boolean;
}

export interface PostDraft {
  content: string;
  dismissedImageUrls: string[];
  posts?: ThreadPostDraftItem[];
  activeIndex?: number;
  poll?: PostDraftPoll;
  cwEnabled?: boolean;
  contentWarning?: string;
  isSensitive?: boolean;
  hideLinkPreview?: boolean;
  visibility?: PostDraftVisibility;
  replyPolicy?: PostDraftReplyPolicy;
  quotePolicy?: PostDraftQuotePolicy;
  updatedAt: number;
}

export interface PostDraftInput {
  content?: string;
  dismissedImageUrls?: string[];
  posts?: ThreadPostDraftItemInput[];
  activeIndex?: number;
  poll?: {
    enabled?: boolean;
    options?: string[];
    multiple?: boolean;
    hideTotals?: boolean;
    durationSeconds?: number;
  } | null;
  cwEnabled?: boolean;
  contentWarning?: string;
  isSensitive?: boolean;
  hideLinkPreview?: boolean;
  visibility?: string;
  replyPolicy?: string;
  quotePolicy?: string;
  updatedAt?: number;
}

export interface CloudPostDraftDto {
  id: string;
  payload: PostDraft;
  revision: number;
  deviceLabel: string;
  createdAt: string;
  updatedAt: string;
}

export type ValidateDraftPayloadResult =
  | {
      ok: true;
      payload: PostDraft;
      payloadJson: string;
      sizeBytes: number;
    }
  | {
      ok: false;
      code: 'invalid' | 'empty' | 'too_large';
      error: string;
    };

function sanitizeDismissedImageUrls(urls: unknown): string[] {
  if (!Array.isArray(urls)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of urls) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= MAX_DRAFT_DISMISSED_IMAGE_URLS) break;
  }
  return out;
}

function sanitizeReplyPolicy(value: unknown): PostDraftReplyPolicy {
  if (
    typeof value === 'string' &&
    VALID_REPLY_POLICIES.has(value as PostDraftReplyPolicy)
  ) {
    return value as PostDraftReplyPolicy;
  }
  return 'everyone';
}

function sanitizeQuotePolicy(value: unknown): PostDraftQuotePolicy {
  if (
    typeof value === 'string' &&
    VALID_QUOTE_POLICIES.has(value as PostDraftQuotePolicy)
  ) {
    return value as PostDraftQuotePolicy;
  }
  return 'everyone';
}

function sanitizePollDuration(value: unknown): PostDraftPollDurationSeconds {
  if (
    typeof value === 'number' &&
    VALID_POLL_DURATIONS.has(value as PostDraftPollDurationSeconds)
  ) {
    return value as PostDraftPollDurationSeconds;
  }
  return DEFAULT_DRAFT_POLL_DURATION_SECONDS;
}

function sanitizeDraftPoll(raw: unknown): PostDraftPoll | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const record = raw as Record<string, unknown>;
  const enabled = Boolean(record.enabled);
  if (!enabled) return undefined;

  const options: string[] = [];
  if (Array.isArray(record.options)) {
    for (const item of record.options) {
      if (options.length >= MAX_DRAFT_POLL_OPTIONS) break;
      if (typeof item === 'string') {
        options.push(item.slice(0, MAX_DRAFT_POLL_OPTION_LENGTH));
      } else {
        options.push('');
      }
    }
  }
  while (options.length < MIN_DRAFT_POLL_OPTIONS) {
    options.push('');
  }

  return {
    enabled: true,
    options,
    multiple: Boolean(record.multiple),
    ...(record.hideTotals ? { hideTotals: true } : {}),
    durationSeconds: sanitizePollDuration(record.durationSeconds),
  };
}

function sanitizeVisibility(value: unknown): PostDraftVisibility | undefined {
  if (
    typeof value === 'string' &&
    VALID_VISIBILITIES.has(value as PostDraftVisibility)
  ) {
    return value as PostDraftVisibility;
  }
  return undefined;
}

function sanitizeThreadDraftItems(rawPosts: unknown): ThreadPostDraftItem[] {
  if (!Array.isArray(rawPosts)) return [];
  const out: ThreadPostDraftItem[] = [];
  for (const item of rawPosts) {
    if (out.length >= MAX_THREAD_POSTS) break;
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.content !== 'string') continue;
    const poll = sanitizeDraftPoll(rec.poll);
    const rawCw =
      typeof rec.contentWarning === 'string'
        ? rec.contentWarning.slice(0, MAX_DRAFT_CONTENT_WARNING_LENGTH)
        : '';
    const cwEnabled = Boolean(rec.cwEnabled) || rawCw.trim().length > 0;
    const contentWarning = cwEnabled ? rawCw : '';
    const isSensitive = Boolean(rec.isSensitive);
    const hideLinkPreview = Boolean(rec.hideLinkPreview);
    out.push({
      content: rec.content.slice(0, MAX_DRAFT_CONTENT_LENGTH),
      dismissedImageUrls: sanitizeDismissedImageUrls(rec.dismissedImageUrls),
      ...(poll ? { poll } : {}),
      ...(cwEnabled ? { cwEnabled: true, contentWarning } : {}),
      ...(isSensitive ? { isSensitive: true } : {}),
      ...(hideLinkPreview ? { hideLinkPreview: true } : {}),
    });
  }
  return out;
}

/**
 * Determine whether a draft has any meaningful content or non-default composer configuration.
 */
export function hasPostDraftContent(
  draft: Partial<PostDraft> | PostDraftInput | null | undefined,
  defaultVisibility: PostDraftVisibility = 'public',
): boolean {
  if (!draft) return false;
  if (typeof draft.content === 'string' && draft.content.trim().length > 0) {
    return true;
  }
  if (
    Array.isArray(draft.posts) &&
    draft.posts.some(
      (p) =>
        (typeof p?.content === 'string' && p.content.trim().length > 0) ||
        Boolean(p?.poll?.enabled) ||
        Boolean(p?.cwEnabled) ||
        (typeof p?.contentWarning === 'string' &&
          p.contentWarning.trim().length > 0) ||
        Boolean(p?.isSensitive) ||
        Boolean(p?.hideLinkPreview),
    )
  ) {
    return true;
  }
  if (draft.poll?.enabled) {
    return true;
  }
  if (
    draft.cwEnabled ||
    (typeof draft.contentWarning === 'string' &&
      draft.contentWarning.trim().length > 0)
  ) {
    return true;
  }
  if (draft.isSensitive) {
    return true;
  }
  if (draft.hideLinkPreview) {
    return true;
  }
  const visibility = sanitizeVisibility(draft.visibility);
  if (visibility && visibility !== defaultVisibility) {
    return true;
  }
  const policy = sanitizeReplyPolicy(draft.replyPolicy);
  if (policy !== 'everyone') {
    return true;
  }
  const quotePolicy = sanitizeQuotePolicy(draft.quotePolicy);
  if (quotePolicy !== 'everyone') {
    return true;
  }
  return false;
}

/**
 * Normalize and sanitize a raw or partial draft object into a validated PostDraft.
 * Supports both multi-post thread drafts (`posts[]`) and legacy single-post (`content`) drafts.
 * Returns null if the payload is malformed or contains no meaningful content/config.
 */
export function sanitizePostDraft(raw: unknown): PostDraft | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;

  const topPoll = sanitizeDraftPoll(record.poll);
  const topRawCw =
    typeof record.contentWarning === 'string'
      ? record.contentWarning.slice(0, MAX_DRAFT_CONTENT_WARNING_LENGTH)
      : '';
  const topCwEnabled = Boolean(record.cwEnabled) || topRawCw.trim().length > 0;
  const topContentWarning = topCwEnabled ? topRawCw : '';
  const topIsSensitive = Boolean(record.isSensitive);
  const topHideLinkPreview = Boolean(record.hideLinkPreview);

  let posts: ThreadPostDraftItem[];
  let activeIndex = 0;

  if (Array.isArray(record.posts)) {
    posts = sanitizeThreadDraftItems(record.posts);
    if (posts.length === 0) return null;
    // Backwards compatibility: legacy v2 drafts stored first-post poll/CW/isSensitive only at top level.
    const first = posts[0];
    const mergedPoll = first.poll ?? topPoll;
    const mergedCwEnabled = Boolean(first.cwEnabled) || topCwEnabled;
    const mergedContentWarning = first.cwEnabled
      ? (first.contentWarning ?? '')
      : topContentWarning;
    const mergedIsSensitive = Boolean(first.isSensitive) || topIsSensitive;
    const mergedHideLinkPreview =
      Boolean(first.hideLinkPreview) || topHideLinkPreview;
    posts[0] = {
      content: first.content,
      dismissedImageUrls: first.dismissedImageUrls,
      ...(mergedPoll ? { poll: mergedPoll } : {}),
      ...(mergedCwEnabled
        ? { cwEnabled: true, contentWarning: mergedContentWarning }
        : {}),
      ...(mergedIsSensitive ? { isSensitive: true } : {}),
      ...(mergedHideLinkPreview ? { hideLinkPreview: true } : {}),
    };

    const rawActive =
      typeof record.activeIndex === 'number' &&
      Number.isInteger(record.activeIndex)
        ? record.activeIndex
        : 0;
    activeIndex = Math.max(0, Math.min(rawActive, posts.length - 1));
  } else {
    if (typeof record.content !== 'string') return null;
    const content = record.content.slice(0, MAX_DRAFT_CONTENT_LENGTH);
    const dismissedImageUrls = sanitizeDismissedImageUrls(
      record.dismissedImageUrls,
    );
    posts = [
      {
        content,
        dismissedImageUrls,
        ...(topPoll ? { poll: topPoll } : {}),
        ...(topCwEnabled
          ? { cwEnabled: true, contentWarning: topContentWarning }
          : {}),
        ...(topIsSensitive ? { isSensitive: true } : {}),
        ...(topHideLinkPreview ? { hideLinkPreview: true } : {}),
      },
    ];
    activeIndex = 0;
  }

  const primary = posts[0];
  const content = primary.content;
  const dismissedImageUrls = primary.dismissedImageUrls;
  const poll = primary.poll;
  const cwEnabled = Boolean(primary.cwEnabled);
  const contentWarning = cwEnabled ? (primary.contentWarning ?? '') : '';
  const isSensitive = Boolean(primary.isSensitive);
  const hideLinkPreview = Boolean(primary.hideLinkPreview);
  const visibility = sanitizeVisibility(record.visibility);
  const replyPolicy = sanitizeReplyPolicy(record.replyPolicy);
  const quotePolicy = sanitizeQuotePolicy(record.quotePolicy);
  const updatedAt =
    typeof record.updatedAt === 'number' && Number.isFinite(record.updatedAt)
      ? record.updatedAt
      : Date.now();

  const normalized: PostDraft = {
    content,
    dismissedImageUrls,
    posts,
    activeIndex,
    ...(poll ? { poll } : {}),
    ...(cwEnabled ? { cwEnabled: true, contentWarning } : {}),
    ...(isSensitive ? { isSensitive: true } : {}),
    ...(hideLinkPreview ? { hideLinkPreview: true } : {}),
    ...(visibility ? { visibility } : {}),
    ...(replyPolicy !== 'everyone' ? { replyPolicy } : {}),
    ...(quotePolicy !== 'everyone' ? { quotePolicy } : {}),
    updatedAt,
  };

  if (!hasPostDraftContent(normalized)) {
    return null;
  }
  return normalized;
}

export function sanitizeDraftId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_DRAFT_ID_LENGTH) return null;
  if (!VALID_DRAFT_ID_PATTERN.test(trimmed)) return null;
  return trimmed;
}

export function sanitizeDraftDeviceLabel(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_DRAFT_DEVICE_LABEL_LENGTH);
}

export function measureDraftPayloadBytes(payloadJson: string): number {
  return new TextEncoder().encode(payloadJson).byteLength;
}

/**
 * Validate and serialize a draft payload for cloud persistence,
 * enforcing content validity and the 64 KiB serialized payload limit.
 */
export function validateDraftPayloadForCloud(
  raw: unknown,
): ValidateDraftPayloadResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ok: false,
      code: 'invalid',
      error: '草稿数据格式无效',
    };
  }

  const sanitized = sanitizePostDraft(raw);
  if (!sanitized) {
    return {
      ok: false,
      code: 'empty',
      error: '草稿内容为空或格式无效',
    };
  }

  const payloadJson = JSON.stringify(sanitized);
  const sizeBytes = measureDraftPayloadBytes(payloadJson);
  if (sizeBytes > MAX_DRAFT_PAYLOAD_BYTES) {
    return {
      ok: false,
      code: 'too_large',
      error: `单条草稿大小不能超过 ${Math.floor(MAX_DRAFT_PAYLOAD_BYTES / 1024)} KiB`,
    };
  }

  return {
    ok: true,
    payload: sanitized,
    payloadJson,
    sizeBytes,
  };
}
