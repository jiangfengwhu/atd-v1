import {
  normalizePostSelfLabels,
  type PostSelfLabel,
} from './display-preferences';

export type PostDraftVisibility = 'public' | 'unlisted' | 'followers';
export type PostDraftReplyPolicy =
  'everyone' | 'following' | 'mentioned' | 'none';
export type PostDraftReplyRule =
  | { type: 'followers' }
  | { type: 'following' }
  | { type: 'mentioned' }
  | { type: 'list'; listId: string };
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
export const MAX_TOTAL_THREAD_POSTS = 50;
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
  selfLabels?: PostSelfLabel[];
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
  selfLabels?: PostSelfLabel[];
  isSensitive?: boolean;
  hideLinkPreview?: boolean;
}

export interface PostDraft {
  content: string;
  dismissedImageUrls: string[];
  posts?: ThreadPostDraftItem[];
  activeIndex?: number;
  threadAutoNumber?: boolean;
  poll?: PostDraftPoll;
  cwEnabled?: boolean;
  contentWarning?: string;
  selfLabels?: PostSelfLabel[];
  isSensitive?: boolean;
  hideLinkPreview?: boolean;
  visibility?: PostDraftVisibility;
  replyPolicy?: PostDraftReplyPolicy;
  replyRules?: PostDraftReplyRule[] | null;
  quotePolicy?: PostDraftQuotePolicy;
  updatedAt: number;
}

export interface PostDraftInput {
  content?: string;
  dismissedImageUrls?: string[];
  posts?: ThreadPostDraftItemInput[];
  activeIndex?: number;
  threadAutoNumber?: boolean;
  poll?: {
    enabled?: boolean;
    options?: string[];
    multiple?: boolean;
    hideTotals?: boolean;
    durationSeconds?: number;
  } | null;
  cwEnabled?: boolean;
  contentWarning?: string;
  selfLabels?: PostSelfLabel[];
  isSensitive?: boolean;
  hideLinkPreview?: boolean;
  visibility?: string;
  replyPolicy?: string;
  replyRules?: unknown;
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

function sanitizeReplyRules(
  value: unknown,
): PostDraftReplyRule[] | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (!Array.isArray(value)) return undefined;
  const out: PostDraftReplyRule[] = [];
  const seenSimple = new Set<string>();
  const seenListIds = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (
      rec.type === 'followers' ||
      rec.type === 'following' ||
      rec.type === 'mentioned'
    ) {
      if (!seenSimple.has(rec.type)) {
        seenSimple.add(rec.type);
        out.push({ type: rec.type });
      }
    } else if (rec.type === 'list' && typeof rec.listId === 'string') {
      const listId = rec.listId.trim();
      if (listId && listId.length <= 128 && !seenListIds.has(listId)) {
        if (seenListIds.size >= 5) continue;
        seenListIds.add(listId);
        out.push({ type: 'list', listId });
      }
    }
  }
  return out;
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
    const selfLabels = normalizePostSelfLabels(rec.selfLabels);
    const cwEnabled =
      Boolean(rec.cwEnabled) ||
      rawCw.trim().length > 0 ||
      selfLabels.length > 0;
    const contentWarning = cwEnabled ? rawCw : '';
    const isSensitive = Boolean(rec.isSensitive);
    const hideLinkPreview = Boolean(rec.hideLinkPreview);
    out.push({
      content: rec.content.slice(0, MAX_DRAFT_CONTENT_LENGTH),
      dismissedImageUrls: sanitizeDismissedImageUrls(rec.dismissedImageUrls),
      ...(poll ? { poll } : {}),
      ...(cwEnabled ? { cwEnabled: true, contentWarning } : {}),
      ...(selfLabels.length > 0 ? { selfLabels } : {}),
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
        (Array.isArray(p?.selfLabels) && p.selfLabels.length > 0) ||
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
      draft.contentWarning.trim().length > 0) ||
    (Array.isArray(draft.selfLabels) && draft.selfLabels.length > 0)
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
  if (Array.isArray(draft.replyRules)) {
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
  const topSelfLabels = normalizePostSelfLabels(record.selfLabels);
  const topCwEnabled =
    Boolean(record.cwEnabled) ||
    topRawCw.trim().length > 0 ||
    topSelfLabels.length > 0;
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
    const mergedSelfLabels =
      first.selfLabels && first.selfLabels.length > 0
        ? first.selfLabels
        : topSelfLabels;
    const mergedCwEnabled =
      Boolean(first.cwEnabled) || topCwEnabled || mergedSelfLabels.length > 0;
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
      ...(mergedSelfLabels.length > 0 ? { selfLabels: mergedSelfLabels } : {}),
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
        ...(topSelfLabels.length > 0 ? { selfLabels: topSelfLabels } : {}),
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
  const selfLabels = primary.selfLabels ?? [];
  const isSensitive = Boolean(primary.isSensitive);
  const hideLinkPreview = Boolean(primary.hideLinkPreview);
  const visibility = sanitizeVisibility(record.visibility);
  const replyPolicy = sanitizeReplyPolicy(record.replyPolicy);
  const replyRules = sanitizeReplyRules(record.replyRules);
  const quotePolicy = sanitizeQuotePolicy(record.quotePolicy);
  const threadAutoNumber = Boolean(record.threadAutoNumber);
  const updatedAt =
    typeof record.updatedAt === 'number' && Number.isFinite(record.updatedAt)
      ? record.updatedAt
      : Date.now();

  const normalized: PostDraft = {
    content,
    dismissedImageUrls,
    posts,
    activeIndex,
    ...(threadAutoNumber ? { threadAutoNumber: true } : {}),
    ...(poll ? { poll } : {}),
    ...(cwEnabled ? { cwEnabled: true, contentWarning } : {}),
    ...(selfLabels.length > 0 ? { selfLabels } : {}),
    ...(isSensitive ? { isSensitive: true } : {}),
    ...(hideLinkPreview ? { hideLinkPreview: true } : {}),
    ...(visibility ? { visibility } : {}),
    ...(replyPolicy !== 'everyone' ? { replyPolicy } : {}),
    ...(replyRules !== undefined ? { replyRules } : {}),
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

const EXPLICIT_THREAD_NUMBER_SUFFIX_RE =
  /(?:^|\s)(?:[(（[【#])?\d{1,2}\s*\/\s*\d{1,2}[)）\]】]?$/;

/**
 * Detect whether a post already ends with an explicit thread number suffix
 * such as `1/5`, `(2/5)`, `（2/5）`, `[2/5]`, `【2/5】`, or `#2/5`.
 * Avoids false positives on URLs (e.g. `https://example.com/1/2`) or years (`2026/12`).
 */
export function hasExplicitThreadNumberSuffix(content: string): boolean {
  const trimmedEnd = content.trimEnd();
  if (!trimmedEnd) return false;
  return EXPLICIT_THREAD_NUMBER_SUFFIX_RE.test(trimmedEnd);
}

/**
 * Format a 1-based thread position and total count into `position/total`.
 */
export function formatThreadNumberSuffix(
  position: number,
  total: number,
): string {
  const safePos = Math.max(1, Math.floor(position));
  const safeTotal = Math.max(safePos, Math.floor(total));
  return `${safePos}/${safeTotal}`;
}

export interface AppliedThreadAutoNumber {
  content: string;
  suffix: string;
  applied: boolean;
  skippedExisting: boolean;
}

/**
 * Append a thread number suffix (`N/M`) to trimmed post content when enabled.
 * Skips appending if the content already ends with an explicit number suffix.
 */
export function applyThreadAutoNumber(
  content: string,
  position: number,
  total: number,
  enabled: boolean,
): AppliedThreadAutoNumber {
  const trimmed = content.trim();
  if (!enabled || total <= 1) {
    return {
      content: trimmed,
      suffix: '',
      applied: false,
      skippedExisting: false,
    };
  }
  const suffix = formatThreadNumberSuffix(position, total);
  if (!trimmed) {
    return {
      content: '',
      suffix,
      applied: false,
      skippedExisting: false,
    };
  }
  if (hasExplicitThreadNumberSuffix(trimmed)) {
    return {
      content: trimmed,
      suffix,
      applied: false,
      skippedExisting: true,
    };
  }
  return {
    content: `${trimmed} ${suffix}`,
    suffix,
    applied: true,
    skippedExisting: false,
  };
}

export interface ThreadPostEffectiveLengthInfo {
  rawLength: number;
  effectiveLength: number;
  suffix: string;
  suffixLength: number;
  applied: boolean;
  skippedExisting: boolean;
  exceedsLimit: boolean;
}

/**
 * Compute live effective character count for a thread post, including any
 * auto-number suffix that will be appended on submission.
 */
export function computeThreadPostEffectiveLength(
  content: string,
  position: number,
  total: number,
  enabled: boolean,
  maxLength: number = MAX_DRAFT_CONTENT_LENGTH,
): ThreadPostEffectiveLengthInfo {
  const rawLength = content.length;
  if (!enabled || total <= 1) {
    return {
      rawLength,
      effectiveLength: rawLength,
      suffix: '',
      suffixLength: 0,
      applied: false,
      skippedExisting: false,
      exceedsLimit: rawLength > maxLength,
    };
  }
  const suffix = formatThreadNumberSuffix(position, total);
  const trimmed = content.trim();
  if (!trimmed) {
    return {
      rawLength,
      effectiveLength: rawLength,
      suffix,
      suffixLength: 0,
      applied: false,
      skippedExisting: false,
      exceedsLimit: rawLength > maxLength,
    };
  }
  if (hasExplicitThreadNumberSuffix(trimmed)) {
    return {
      rawLength,
      effectiveLength: rawLength,
      suffix,
      suffixLength: 0,
      applied: false,
      skippedExisting: true,
      exceedsLimit: rawLength > maxLength,
    };
  }
  const addedChars = 1 + suffix.length;
  const effectiveLength = trimmed.length + addedChars;
  return {
    rawLength,
    effectiveLength,
    suffix,
    suffixLength: addedChars,
    applied: true,
    skippedExisting: false,
    exceedsLimit: effectiveLength > maxLength,
  };
}

export interface ThreadPostLengthsSummary {
  items: ThreadPostEffectiveLengthInfo[];
  hasAnyOverLimitThreadPost: boolean;
  firstOverLimitIndex: number;
  firstCollapsedOverLimitIndex: number;
}

export function summarizeThreadPostLengths(params: {
  posts: ReadonlyArray<{ content: string }>;
  activeIndex: number;
  threadNumberOffset: number;
  displayThreadTotal: number;
  autoNumberEnabled: boolean;
  maxLength?: number;
}): ThreadPostLengthsSummary {
  const {
    posts,
    activeIndex,
    threadNumberOffset,
    displayThreadTotal,
    autoNumberEnabled,
    maxLength = MAX_DRAFT_CONTENT_LENGTH,
  } = params;

  const items = posts.map((item, index) =>
    computeThreadPostEffectiveLength(
      item.content,
      threadNumberOffset + index + 1,
      displayThreadTotal,
      autoNumberEnabled,
      maxLength,
    ),
  );
  const firstOverLimitIndex = items.findIndex((info) => info.exceedsLimit);
  const firstCollapsedOverLimitIndex = items.findIndex(
    (info, index) => index !== activeIndex && info.exceedsLimit,
  );

  return {
    items,
    hasAnyOverLimitThreadPost: firstOverLimitIndex !== -1,
    firstOverLimitIndex,
    firstCollapsedOverLimitIndex,
  };
}
