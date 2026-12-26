import type { UserHoverCardProfile } from '@/lib/apiTypes';
import {
  isBulkSafetyImportAction,
  subscribeSafetySync,
} from '@/lib/safetySync';
import { getUserHoverCard } from '@/lib/userApi';

const ANONYMOUS_VIEWER_SCOPE = '__anonymous__';
let currentViewerId: string | null = null;
let cacheEpoch = 0;

const profileCache = new Map<string, UserHoverCardProfile>();
const inflightCardRequests = new Map<string, Promise<UserHoverCardProfile>>();
const cacheInvalidationListeners = new Set<(userId?: string) => void>();
const activeCardClosers = new Map<symbol, () => void>();

function makeHoverCardCacheKey(
  userId: string,
  viewerId: string | null = currentViewerId,
): string {
  const viewerScope = viewerId ? `user:${viewerId}` : ANONYMOUS_VIEWER_SCOPE;
  return `${viewerScope}\0${userId}`;
}

export function getUserHoverCardCacheEpoch(): number {
  return cacheEpoch;
}

export function getUserHoverCardViewer(): string | null {
  return currentViewerId;
}

export function setUserHoverCardViewer(viewerId: string | null): void {
  const normalizedViewerId = viewerId || null;
  if (normalizedViewerId === currentViewerId) {
    return;
  }
  currentViewerId = normalizedViewerId;
  cacheEpoch += 1;
  profileCache.clear();
  inflightCardRequests.clear();
  for (const closeFn of Array.from(activeCardClosers.values())) {
    closeFn();
  }
  for (const listener of Array.from(cacheInvalidationListeners)) {
    listener(undefined);
  }
}

export function getCachedUserHoverCard(
  userId: string,
): UserHoverCardProfile | undefined {
  return profileCache.get(makeHoverCardCacheKey(userId));
}

export function loadUserHoverCard(
  userId: string,
  fetcher: (id: string) => Promise<{ user: UserHoverCardProfile }> = (id) =>
    getUserHoverCard(id),
): Promise<UserHoverCardProfile> {
  const cacheKey = makeHoverCardCacheKey(userId);
  const cached = profileCache.get(cacheKey);
  if (cached) {
    return Promise.resolve(cached);
  }
  const existing = inflightCardRequests.get(cacheKey);
  if (existing) {
    return existing;
  }
  const requestEpoch = cacheEpoch;
  const promise = fetcher(userId)
    .then((res) => {
      if (
        cacheEpoch === requestEpoch &&
        inflightCardRequests.get(cacheKey) === promise
      ) {
        profileCache.set(cacheKey, res.user);
      }
      return res.user;
    })
    .finally(() => {
      if (
        cacheEpoch === requestEpoch &&
        inflightCardRequests.get(cacheKey) === promise
      ) {
        inflightCardRequests.delete(cacheKey);
      }
    });
  inflightCardRequests.set(cacheKey, promise);
  return promise;
}

export function invalidateUserHoverCardCache(userId?: string): void {
  if (userId) {
    const cacheKey = makeHoverCardCacheKey(userId);
    profileCache.delete(cacheKey);
    inflightCardRequests.delete(cacheKey);
  } else {
    cacheEpoch += 1;
    profileCache.clear();
    inflightCardRequests.clear();
  }
  for (const listener of Array.from(cacheInvalidationListeners)) {
    listener(userId);
  }
}

export function subscribeUserHoverCardCacheInvalidation(
  listener: (userId?: string) => void,
): () => void {
  cacheInvalidationListeners.add(listener);
  return () => {
    cacheInvalidationListeners.delete(listener);
  };
}

export function registerUserHoverCardCloser(
  key: symbol,
  closeFn: () => void,
): () => void {
  activeCardClosers.set(key, closeFn);
  return () => {
    activeCardClosers.delete(key);
  };
}

export function closeOtherUserHoverCards(exceptKey: symbol): void {
  for (const [key, closeFn] of activeCardClosers.entries()) {
    if (key !== exceptKey) {
      closeFn();
    }
  }
}

subscribeSafetySync((event) => {
  if (event.action === 'block' || event.action === 'unblock') {
    invalidateUserHoverCardCache(event.userId);
  } else if (isBulkSafetyImportAction(event.action)) {
    invalidateUserHoverCardCache();
  }
});
