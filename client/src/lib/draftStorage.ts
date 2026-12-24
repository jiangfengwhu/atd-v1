import { MAX_HASHTAG_LENGTH } from '@shared/hashtags';
import type {
  CreatePollPayload,
  PostVisibility,
  QuotePolicy,
  ReplyPolicy,
} from '@/lib/api';
import { extractHashtagsFromContent } from '@/lib/hashtags';

export const MAX_DRAFT_CONTENT_LENGTH = 5000;
export const MAX_DRAFT_CONTENT_WARNING_LENGTH = 100;
export const MIN_DRAFT_POLL_OPTIONS = 2;
export const MAX_DRAFT_POLL_OPTIONS = 4;
export const MAX_DRAFT_POLL_OPTION_LENGTH = 50;
export const DEFAULT_DRAFT_POLL_DURATION_SECONDS: CreatePollPayload['durationSeconds'] = 86400;
export const MAX_SAVED_DRAFTS = 20;
export const MAX_THREAD_POSTS = 10;
export const POST_DRAFT_STORAGE_PREFIX = 'dev-community:post-draft:v1';
export const POST_DRAFTS_V2_STORAGE_PREFIX = 'dev-community:post-drafts:v2';
export const POST_DRAFT_SYNC_EVENT = 'atd:post-draft-updated';

const VALID_REPLY_POLICIES = new Set<ReplyPolicy>([
  'everyone',
  'following',
  'mentioned',
  'none',
]);

const VALID_QUOTE_POLICIES = new Set<QuotePolicy>([
  'everyone',
  'followers',
  'nobody',
]);

const VALID_VISIBILITIES = new Set<PostVisibility>([
  'public',
  'unlisted',
  'followers',
]);

const VALID_POLL_DURATIONS = new Set<CreatePollPayload['durationSeconds']>([
  3600, 86400, 259200, 604800,
]);

export interface PostDraftPoll {
  enabled: boolean;
  options: string[];
  multiple: boolean;
  durationSeconds: CreatePollPayload['durationSeconds'];
}

export interface ThreadPostDraftItem {
  content: string;
  dismissedImageUrls: string[];
  poll?: PostDraftPoll;
  cwEnabled?: boolean;
  contentWarning?: string;
  isSensitive?: boolean;
}

export interface ThreadPostDraftItemInput {
  content: string;
  dismissedImageUrls?: string[];
  poll?: {
    enabled?: boolean;
    options?: string[];
    multiple?: boolean;
    durationSeconds?: number;
  } | null;
  cwEnabled?: boolean;
  contentWarning?: string;
  isSensitive?: boolean;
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
  visibility?: PostVisibility;
  replyPolicy?: ReplyPolicy;
  quotePolicy?: QuotePolicy;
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
    durationSeconds?: number;
  } | null;
  cwEnabled?: boolean;
  contentWarning?: string;
  isSensitive?: boolean;
  visibility?: string;
  replyPolicy?: string;
  quotePolicy?: string;
  updatedAt?: number;
}

export interface SavedPostDraft extends PostDraft {
  id: string;
}

export interface PostDraftStoreV2 {
  version: 2;
  activeDraftId: string | null;
  drafts: SavedPostDraft[];
}

export interface PostDraftSyncDetail {
  key: string;
  draft: PostDraft | null;
  draftId?: string | null;
  drafts?: SavedPostDraft[];
  sourceId?: string;
}

function getSafeLocalStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function emitDraftSyncEvent(detail: PostDraftSyncDetail): void {
  if (typeof window === 'undefined' || typeof CustomEvent === 'undefined') {
    return;
  }
  try {
    window.dispatchEvent(
      new CustomEvent<PostDraftSyncDetail>(POST_DRAFT_SYNC_EVENT, { detail }),
    );
  } catch {
    // Ignore event dispatch errors in restricted environments
  }
}

function generateDraftId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `draft_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Build a localStorage key scoped by user ID and composer context (default vs quote).
 * Returns null when userId is missing so unauthenticated sessions never leak drafts.
 */
export function getPostDraftStorageKey(
  userId?: string | null,
  quotedPostId?: string | null,
): string | null {
  const cleanUserId = (userId ?? '').trim();
  if (!cleanUserId) return null;
  const cleanQuotedId = (quotedPostId ?? '').trim();
  const scope = cleanQuotedId ? `quote:${cleanQuotedId}` : 'default';
  return `${POST_DRAFT_STORAGE_PREFIX}:${cleanUserId}:${scope}`;
}

/**
 * Build the v2 multi-draft list localStorage key scoped by user ID.
 */
export function getPostDraftsV2StorageKey(
  userId?: string | null,
): string | null {
  const cleanUserId = (userId ?? '').trim();
  if (!cleanUserId) return null;
  return `${POST_DRAFTS_V2_STORAGE_PREFIX}:${cleanUserId}`;
}

/**
 * Normalize an initial topic tag (trim, strip leading #, clamp to MAX_HASHTAG_LENGTH).
 */
export function normalizeInitialTag(tag?: string | null): string {
  const clean = (tag ?? '').trim().replace(/^#+/, '').trim();
  if (!clean) return '';
  return clean.slice(0, MAX_HASHTAG_LENGTH);
}

/**
 * Format a normalized topic tag into the editor prefill prefix `#tag `.
 */
export function formatInitialTagPrefix(tag?: string | null): string {
  const normalized = normalizeInitialTag(tag);
  return normalized ? `#${normalized} ` : '';
}

/**
 * Check whether post content already contains the target hashtag (case-insensitive).
 */
export function contentContainsTag(content: string, tag: string): boolean {
  const normalized = normalizeInitialTag(tag);
  if (!normalized || !content) return false;
  const targetLower = normalized.toLowerCase();
  const tags = extractHashtagsFromContent(content);
  return tags.some((t) => t.toLowerCase() === targetLower);
}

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
    if (out.length >= 20) break;
  }
  return out;
}

function sanitizeReplyPolicy(value: unknown): ReplyPolicy {
  if (
    typeof value === 'string' &&
    VALID_REPLY_POLICIES.has(value as ReplyPolicy)
  ) {
    return value as ReplyPolicy;
  }
  return 'everyone';
}

function sanitizePollDuration(
  value: unknown,
): CreatePollPayload['durationSeconds'] {
  if (
    typeof value === 'number' &&
    VALID_POLL_DURATIONS.has(value as CreatePollPayload['durationSeconds'])
  ) {
    return value as CreatePollPayload['durationSeconds'];
  }
  return DEFAULT_DRAFT_POLL_DURATION_SECONDS;
}

function sanitizeDraftPoll(raw: unknown): PostDraftPoll | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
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
    durationSeconds: sanitizePollDuration(record.durationSeconds),
  };
}

function sanitizeVisibility(value: unknown): PostVisibility | undefined {
  if (
    typeof value === 'string' &&
    VALID_VISIBILITIES.has(value as PostVisibility)
  ) {
    return value as PostVisibility;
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
    out.push({
      content: rec.content.slice(0, MAX_DRAFT_CONTENT_LENGTH),
      dismissedImageUrls: sanitizeDismissedImageUrls(rec.dismissedImageUrls),
      ...(poll ? { poll } : {}),
      ...(cwEnabled ? { cwEnabled: true, contentWarning } : {}),
      ...(isSensitive ? { isSensitive: true } : {}),
    });
  }
  return out;
}

/**
 * Determine whether a draft has any meaningful content or non-default composer configuration.
 */
export function hasPostDraftContent(
  draft: Partial<PostDraft> | PostDraftInput | null | undefined,
  defaultVisibility: PostVisibility = 'public',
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
        Boolean(p?.isSensitive),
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
  const visibility = sanitizeVisibility(draft.visibility);
  if (visibility && visibility !== defaultVisibility) {
    return true;
  }
  const policy = sanitizeReplyPolicy(draft.replyPolicy);
  if (policy !== 'everyone') {
    return true;
  }
  const quotePolicy =
    typeof draft.quotePolicy === 'string' &&
    VALID_QUOTE_POLICIES.has(draft.quotePolicy as QuotePolicy)
      ? (draft.quotePolicy as QuotePolicy)
      : 'everyone';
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
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;

  const topPoll = sanitizeDraftPoll(record.poll);
  const topRawCw =
    typeof record.contentWarning === 'string'
      ? record.contentWarning.slice(0, MAX_DRAFT_CONTENT_WARNING_LENGTH)
      : '';
  const topCwEnabled = Boolean(record.cwEnabled) || topRawCw.trim().length > 0;
  const topContentWarning = topCwEnabled ? topRawCw : '';
  const topIsSensitive = Boolean(record.isSensitive);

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
    posts[0] = {
      content: first.content,
      dismissedImageUrls: first.dismissedImageUrls,
      ...(mergedPoll ? { poll: mergedPoll } : {}),
      ...(mergedCwEnabled
        ? { cwEnabled: true, contentWarning: mergedContentWarning }
        : {}),
      ...(mergedIsSensitive ? { isSensitive: true } : {}),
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
  const visibility = sanitizeVisibility(record.visibility);
  const replyPolicy = sanitizeReplyPolicy(record.replyPolicy);
  const quotePolicy =
    typeof record.quotePolicy === 'string' &&
    VALID_QUOTE_POLICIES.has(record.quotePolicy as QuotePolicy)
      ? (record.quotePolicy as QuotePolicy)
      : 'everyone';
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

/**
 * Safely read and validate a saved post draft from localStorage.
 * Supports both multi-post thread drafts (`posts[]`) and legacy single-post (`content`) drafts.
 */
export function readPostDraft(key: string | null): PostDraft | null {
  if (!key) return null;
  const storage = getSafeLocalStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return sanitizePostDraft(parsed);
  } catch {
    return null;
  }
}

/**
 * Safely persist a post or thread draft to localStorage. Removes the key if draft has no content or config.
 * Returns true if persisted/cleared without storage error, false otherwise.
 */
export function writePostDraft(
  key: string | null,
  draft: PostDraftInput,
  sourceId?: string,
): boolean {
  if (!key) return false;

  const normalizedDraft = sanitizePostDraft({
    ...draft,
    content: draft.content ?? '',
    updatedAt:
      typeof draft.updatedAt === 'number' && Number.isFinite(draft.updatedAt)
        ? draft.updatedAt
        : Date.now(),
  });

  if (!normalizedDraft) {
    return clearPostDraft(key, sourceId);
  }

  const storage = getSafeLocalStorage();
  if (!storage) {
    emitDraftSyncEvent({ key, draft: normalizedDraft, sourceId });
    return false;
  }

  try {
    storage.setItem(key, JSON.stringify(normalizedDraft));
    emitDraftSyncEvent({ key, draft: normalizedDraft, sourceId });
    return true;
  } catch {
    // Gracefully degrade on QuotaExceededError / SecurityError / private mode
    return false;
  }
}

/**
 * Safely remove a post draft from localStorage.
 */
export function clearPostDraft(key: string | null, sourceId?: string): boolean {
  if (!key) return false;
  const storage = getSafeLocalStorage();
  if (!storage) {
    emitDraftSyncEvent({ key, draft: null, sourceId });
    return false;
  }

  try {
    storage.removeItem(key);
    emitDraftSyncEvent({ key, draft: null, sourceId });
    return true;
  } catch {
    return false;
  }
}

function emptyDraftStore(): PostDraftStoreV2 {
  return {
    version: 2,
    activeDraftId: null,
    drafts: [],
  };
}

function sanitizeSavedDraftList(rawList: unknown): SavedPostDraft[] {
  if (!Array.isArray(rawList)) return [];
  const seenIds = new Set<string>();
  const out: SavedPostDraft[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const sanitized = sanitizePostDraft(record);
    if (!sanitized) continue;

    const rawId =
      typeof record.id === 'string' && record.id.trim().length > 0
        ? record.id.trim()
        : generateDraftId();
    if (seenIds.has(rawId)) continue;
    seenIds.add(rawId);

    out.push({
      ...sanitized,
      id: rawId,
    });
  }

  out.sort((a, b) => b.updatedAt - a.updatedAt);
  return out.slice(0, MAX_SAVED_DRAFTS);
}

function persistV2Store(
  storage: Storage,
  v2Key: string,
  v1MirrorKey: string | null,
  store: PostDraftStoreV2,
): boolean {
  try {
    storage.setItem(v2Key, JSON.stringify(store));
    if (v1MirrorKey) {
      const active = store.activeDraftId
        ? (store.drafts.find((d) => d.id === store.activeDraftId) ?? null)
        : null;
      if (active) {
        const { id: _id, ...mirrorDraft } = active;
        storage.setItem(v1MirrorKey, JSON.stringify(mirrorDraft));
      } else {
        storage.removeItem(v1MirrorKey);
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Read the per-user v2 multi-draft store.
 * Automatically detects and losslessly migrates legacy v1 default draft on first read.
 */
export function readPostDraftList(userId?: string | null): PostDraftStoreV2 {
  const v2Key = getPostDraftsV2StorageKey(userId);
  if (!v2Key) return emptyDraftStore();

  const storage = getSafeLocalStorage();
  if (!storage) return emptyDraftStore();

  try {
    const rawV2 = storage.getItem(v2Key);
    if (rawV2 !== null) {
      const parsed: unknown = JSON.parse(rawV2);
      if (!parsed || typeof parsed !== 'object') return emptyDraftStore();
      const record = parsed as Record<string, unknown>;
      const drafts = sanitizeSavedDraftList(record.drafts);
      const rawActiveId =
        typeof record.activeDraftId === 'string' &&
        record.activeDraftId.trim().length > 0
          ? record.activeDraftId.trim()
          : null;
      const activeDraftId =
        rawActiveId && drafts.some((d) => d.id === rawActiveId)
          ? rawActiveId
          : null;
      return {
        version: 2,
        activeDraftId,
        drafts,
      };
    }

    // First-time v2 read: migrate legacy v1 default draft if present
    const v1Key = getPostDraftStorageKey(userId);
    const legacyDraft = readPostDraft(v1Key);
    if (legacyDraft) {
      const migrated: SavedPostDraft = {
        ...legacyDraft,
        id: generateDraftId(),
      };
      const store: PostDraftStoreV2 = {
        version: 2,
        activeDraftId: migrated.id,
        drafts: [migrated],
      };
      try {
        storage.setItem(v2Key, JSON.stringify(store));
      } catch {
        // Ignore write error during read migration; return in-memory migrated store
      }
      return store;
    }

    return emptyDraftStore();
  } catch {
    return emptyDraftStore();
  }
}

export interface SavePostDraftToListOptions {
  draftId?: string | null;
  createNew?: boolean;
  sourceId?: string;
}

export interface SavePostDraftToListResult {
  ok: boolean;
  draft: SavedPostDraft | null;
  store: PostDraftStoreV2;
}

/**
 * Save or update a draft in the per-user v2 multi-draft list.
 * Enforces MAX_SAVED_DRAFTS (20) ordered by updatedAt descending and mirrors the active draft to v1.
 */
export function savePostDraftToList(
  userId: string | null | undefined,
  draft: PostDraftInput,
  options: SavePostDraftToListOptions = {},
): SavePostDraftToListResult {
  const v2Key = getPostDraftsV2StorageKey(userId);
  const v1Key = getPostDraftStorageKey(userId);
  if (!v2Key || !v1Key) {
    return { ok: false, draft: null, store: emptyDraftStore() };
  }

  const currentStore = readPostDraftList(userId);
  const normalized = sanitizePostDraft({
    ...draft,
    updatedAt:
      typeof draft.updatedAt === 'number' && Number.isFinite(draft.updatedAt)
        ? draft.updatedAt
        : Date.now(),
  });

  if (!normalized) {
    if (options.draftId) {
      const deleted = deletePostDraftFromList(
        userId,
        options.draftId,
        options.sourceId,
      );
      return { ok: deleted.ok, draft: null, store: deleted.store };
    }
    const nextStore: PostDraftStoreV2 = {
      version: 2,
      activeDraftId: null,
      drafts: currentStore.drafts,
    };
    const storage = getSafeLocalStorage();
    const ok = storage
      ? persistV2Store(storage, v2Key, v1Key, nextStore)
      : false;
    emitDraftSyncEvent({
      key: v1Key,
      draft: null,
      draftId: null,
      drafts: nextStore.drafts,
      sourceId: options.sourceId,
    });
    return { ok, draft: null, store: nextStore };
  }

  const targetId = options.createNew
    ? generateDraftId()
    : options.draftId && options.draftId.trim().length > 0
      ? options.draftId.trim()
      : generateDraftId();

  const savedDraft: SavedPostDraft = {
    ...normalized,
    id: targetId,
  };

  const nextDrafts = [
    savedDraft,
    ...currentStore.drafts.filter((item) => item.id !== targetId),
  ]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_SAVED_DRAFTS);

  const nextStore: PostDraftStoreV2 = {
    version: 2,
    activeDraftId: savedDraft.id,
    drafts: nextDrafts,
  };

  const storage = getSafeLocalStorage();
  const ok = storage ? persistV2Store(storage, v2Key, v1Key, nextStore) : false;

  emitDraftSyncEvent({
    key: v1Key,
    draft: savedDraft,
    draftId: savedDraft.id,
    drafts: nextStore.drafts,
    sourceId: options.sourceId,
  });

  return { ok, draft: savedDraft, store: nextStore };
}

export interface SwitchActiveDraftResult {
  ok: boolean;
  draft: SavedPostDraft | null;
  store: PostDraftStoreV2;
}

/**
 * Switch the active draft slot in the v2 multi-draft store.
 * Pass draftId = null to start a fresh blank draft slot without deleting existing drafts.
 */
export function switchActivePostDraft(
  userId: string | null | undefined,
  draftId: string | null,
  sourceId?: string,
): SwitchActiveDraftResult {
  const v2Key = getPostDraftsV2StorageKey(userId);
  const v1Key = getPostDraftStorageKey(userId);
  if (!v2Key || !v1Key) {
    return { ok: false, draft: null, store: emptyDraftStore() };
  }

  const currentStore = readPostDraftList(userId);
  const target =
    draftId !== null
      ? (currentStore.drafts.find((item) => item.id === draftId) ?? null)
      : null;

  const nextStore: PostDraftStoreV2 = {
    version: 2,
    activeDraftId: target?.id ?? null,
    drafts: currentStore.drafts,
  };

  const storage = getSafeLocalStorage();
  const ok = storage ? persistV2Store(storage, v2Key, v1Key, nextStore) : false;

  emitDraftSyncEvent({
    key: v1Key,
    draft: target,
    draftId: target?.id ?? null,
    drafts: nextStore.drafts,
    sourceId,
  });

  return { ok, draft: target, store: nextStore };
}

export interface DeleteDraftFromListResult {
  ok: boolean;
  deletedActive: boolean;
  store: PostDraftStoreV2;
}

/**
 * Delete a single draft by ID from the per-user v2 multi-draft list.
 */
export function deletePostDraftFromList(
  userId: string | null | undefined,
  draftId: string,
  sourceId?: string,
): DeleteDraftFromListResult {
  const v2Key = getPostDraftsV2StorageKey(userId);
  const v1Key = getPostDraftStorageKey(userId);
  if (!v2Key || !v1Key) {
    return { ok: false, deletedActive: false, store: emptyDraftStore() };
  }

  const currentStore = readPostDraftList(userId);
  const nextDrafts = currentStore.drafts.filter((item) => item.id !== draftId);
  const deletedActive = currentStore.activeDraftId === draftId;
  const nextActiveId = deletedActive ? null : currentStore.activeDraftId;

  const nextStore: PostDraftStoreV2 = {
    version: 2,
    activeDraftId: nextActiveId,
    drafts: nextDrafts,
  };

  const storage = getSafeLocalStorage();
  const ok = storage ? persistV2Store(storage, v2Key, v1Key, nextStore) : false;

  const activeDraft = nextActiveId
    ? (nextDrafts.find((item) => item.id === nextActiveId) ?? null)
    : null;

  emitDraftSyncEvent({
    key: v1Key,
    draft: activeDraft,
    draftId: nextActiveId,
    drafts: nextDrafts,
    sourceId,
  });

  return { ok, deletedActive, store: nextStore };
}
