import type {
  CommentItem,
  CommentPagination,
  PostItem,
  PublicUserProfile,
} from '@/lib/apiTypes';

export interface PrefetchedPostPayload {
  post: PostItem;
  comments: CommentItem[];
  commentPagination?: CommentPagination;
  threadPosts?: PostItem[];
}

export interface PrefetchedUserProfilePayload {
  user: PublicUserProfile;
}

interface PrefetchEntry<T> {
  promise: Promise<T | null>;
  createdAt: number;
}

export const ROUTE_DATA_PREFETCH_TTL_MS = 15_000;

const postPrefetchCache = new Map<
  string,
  PrefetchEntry<PrefetchedPostPayload>
>();
const userProfilePrefetchCache = new Map<
  string,
  PrefetchEntry<PrefetchedUserProfilePayload>
>();

function pruneExpiredEntries<T>(
  cache: Map<string, PrefetchEntry<T>>,
  now: number,
): void {
  for (const [key, entry] of cache.entries()) {
    if (now - entry.createdAt > ROUTE_DATA_PREFETCH_TTL_MS) {
      cache.delete(key);
    }
  }
}

function canPrefetchInBrowser(): boolean {
  if (typeof fetch !== 'function') return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  return true;
}

async function fetchPublicReadOnlyJson<T>(
  url: string,
  validate: (data: unknown) => data is T,
): Promise<T | null> {
  try {
    const res = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      return null;
    }
    const data: unknown = await res.json();
    return validate(data) ? data : null;
  } catch {
    return null;
  }
}

function isPrefetchedPostPayload(data: unknown): data is PrefetchedPostPayload {
  return (
    Boolean(data) &&
    typeof data === 'object' &&
    'post' in (data as Record<string, unknown>) &&
    Boolean((data as Record<string, unknown>).post) &&
    Array.isArray((data as Record<string, unknown>).comments)
  );
}

function isPrefetchedUserProfilePayload(
  data: unknown,
): data is PrefetchedUserProfilePayload {
  return (
    Boolean(data) &&
    typeof data === 'object' &&
    'user' in (data as Record<string, unknown>) &&
    Boolean((data as Record<string, unknown>).user)
  );
}

export function prefetchPublicPost(
  postId: string,
  now: number = Date.now(),
): Promise<PrefetchedPostPayload | null> | null {
  const trimmedId = postId.trim();
  if (!trimmedId || !canPrefetchInBrowser()) return null;

  pruneExpiredEntries(postPrefetchCache, now);
  const existing = postPrefetchCache.get(trimmedId);
  if (existing) {
    return existing.promise;
  }

  const promise = fetchPublicReadOnlyJson<PrefetchedPostPayload>(
    `/api/posts/${encodeURIComponent(trimmedId)}`,
    isPrefetchedPostPayload,
  ).then((result) => {
    if (!result) {
      const current = postPrefetchCache.get(trimmedId);
      if (current?.promise === promise) {
        postPrefetchCache.delete(trimmedId);
      }
    }
    return result;
  });

  postPrefetchCache.set(trimmedId, { promise, createdAt: now });
  return promise;
}

export function consumePrefetchedPost(
  postId: string,
  now: number = Date.now(),
): Promise<PrefetchedPostPayload | null> | null {
  const trimmedId = postId.trim();
  if (!trimmedId) return null;

  const entry = postPrefetchCache.get(trimmedId);
  if (!entry) return null;
  postPrefetchCache.delete(trimmedId);

  if (now - entry.createdAt > ROUTE_DATA_PREFETCH_TTL_MS) {
    return null;
  }
  return entry.promise;
}

export function prefetchPublicUserProfile(
  userId: string,
  now: number = Date.now(),
): Promise<PrefetchedUserProfilePayload | null> | null {
  const trimmedId = userId.trim();
  if (!trimmedId || trimmedId === 'me' || !canPrefetchInBrowser()) {
    return null;
  }

  pruneExpiredEntries(userProfilePrefetchCache, now);
  const existing = userProfilePrefetchCache.get(trimmedId);
  if (existing) {
    return existing.promise;
  }

  const promise = fetchPublicReadOnlyJson<PrefetchedUserProfilePayload>(
    `/api/users/${encodeURIComponent(trimmedId)}`,
    isPrefetchedUserProfilePayload,
  ).then((result) => {
    if (!result) {
      const current = userProfilePrefetchCache.get(trimmedId);
      if (current?.promise === promise) {
        userProfilePrefetchCache.delete(trimmedId);
      }
    }
    return result;
  });

  userProfilePrefetchCache.set(trimmedId, { promise, createdAt: now });
  return promise;
}

export function consumePrefetchedUserProfile(
  userId: string,
  now: number = Date.now(),
): Promise<PrefetchedUserProfilePayload | null> | null {
  const trimmedId = userId.trim();
  if (!trimmedId || trimmedId === 'me') return null;

  const entry = userProfilePrefetchCache.get(trimmedId);
  if (!entry) return null;
  userProfilePrefetchCache.delete(trimmedId);

  if (now - entry.createdAt > ROUTE_DATA_PREFETCH_TTL_MS) {
    return null;
  }
  return entry.promise;
}

export function clearRouteDataPrefetchCache(): void {
  postPrefetchCache.clear();
  userProfilePrefetchCache.clear();
}
