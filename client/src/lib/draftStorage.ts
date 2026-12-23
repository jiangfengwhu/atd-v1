import { MAX_HASHTAG_LENGTH } from '@shared/hashtags';
import { extractHashtagsFromContent } from '@/lib/hashtags';

export const MAX_DRAFT_CONTENT_LENGTH = 5000;
export const MAX_THREAD_POSTS = 10;
export const POST_DRAFT_STORAGE_PREFIX = 'dev-community:post-draft:v1';
export const POST_DRAFT_SYNC_EVENT = 'atd:post-draft-updated';

export interface ThreadPostDraftItem {
  content: string;
  dismissedImageUrls: string[];
}

export interface PostDraft {
  content: string;
  dismissedImageUrls: string[];
  posts?: ThreadPostDraftItem[];
  activeIndex?: number;
  updatedAt: number;
}

export interface PostDraftSyncDetail {
  key: string;
  draft: PostDraft | null;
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

function sanitizeThreadDraftItems(rawPosts: unknown): ThreadPostDraftItem[] {
  if (!Array.isArray(rawPosts)) return [];
  const out: ThreadPostDraftItem[] = [];
  for (const item of rawPosts) {
    if (out.length >= MAX_THREAD_POSTS) break;
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.content !== 'string') continue;
    out.push({
      content: rec.content.slice(0, MAX_DRAFT_CONTENT_LENGTH),
      dismissedImageUrls: sanitizeDismissedImageUrls(rec.dismissedImageUrls),
    });
  }
  return out;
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
    if (!parsed || typeof parsed !== 'object') return null;

    const record = parsed as Record<string, unknown>;
    const updatedAt =
      typeof record.updatedAt === 'number' && Number.isFinite(record.updatedAt)
        ? record.updatedAt
        : Date.now();

    if (Array.isArray(record.posts)) {
      const posts = sanitizeThreadDraftItems(record.posts);
      if (posts.length === 0) return null;
      const hasAnyContent = posts.some((p) => p.content.trim().length > 0);
      if (!hasAnyContent) return null;

      const rawActive =
        typeof record.activeIndex === 'number' &&
        Number.isInteger(record.activeIndex)
          ? record.activeIndex
          : 0;
      const activeIndex = Math.max(0, Math.min(rawActive, posts.length - 1));

      return {
        content: posts[0].content,
        dismissedImageUrls: posts[0].dismissedImageUrls,
        posts,
        activeIndex,
        updatedAt,
      };
    }

    if (typeof record.content !== 'string') return null;

    const content = record.content.slice(0, MAX_DRAFT_CONTENT_LENGTH);
    if (content.trim().length === 0) return null;

    const dismissedImageUrls = sanitizeDismissedImageUrls(
      record.dismissedImageUrls,
    );

    return {
      content,
      dismissedImageUrls,
      posts: [{ content, dismissedImageUrls }],
      activeIndex: 0,
      updatedAt,
    };
  } catch {
    return null;
  }
}

/**
 * Safely persist a post or thread draft to localStorage. Removes the key if all posts are empty.
 * Returns true if persisted/cleared without storage error, false otherwise.
 */
export function writePostDraft(
  key: string | null,
  draft: {
    content?: string;
    dismissedImageUrls?: string[];
    posts?: Array<{ content: string; dismissedImageUrls?: string[] }>;
    activeIndex?: number;
    updatedAt?: number;
  },
  sourceId?: string,
): boolean {
  if (!key) return false;

  const updatedAt =
    typeof draft.updatedAt === 'number' && Number.isFinite(draft.updatedAt)
      ? draft.updatedAt
      : Date.now();

  let normalizedPosts: ThreadPostDraftItem[];
  if (Array.isArray(draft.posts) && draft.posts.length > 0) {
    normalizedPosts = draft.posts.slice(0, MAX_THREAD_POSTS).map((item) => ({
      content: (item.content ?? '').slice(0, MAX_DRAFT_CONTENT_LENGTH),
      dismissedImageUrls: sanitizeDismissedImageUrls(item.dismissedImageUrls),
    }));
  } else {
    const content = (draft.content ?? '').slice(0, MAX_DRAFT_CONTENT_LENGTH);
    normalizedPosts = [
      {
        content,
        dismissedImageUrls: sanitizeDismissedImageUrls(
          draft.dismissedImageUrls,
        ),
      },
    ];
  }

  const hasAnyContent = normalizedPosts.some(
    (p) => p.content.trim().length > 0,
  );
  if (!hasAnyContent) {
    return clearPostDraft(key, sourceId);
  }

  const rawActive =
    typeof draft.activeIndex === 'number' && Number.isInteger(draft.activeIndex)
      ? draft.activeIndex
      : 0;
  const activeIndex = Math.max(
    0,
    Math.min(rawActive, normalizedPosts.length - 1),
  );

  const normalizedDraft: PostDraft = {
    content: normalizedPosts[0].content,
    dismissedImageUrls: normalizedPosts[0].dismissedImageUrls,
    posts: normalizedPosts,
    activeIndex,
    updatedAt,
  };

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
