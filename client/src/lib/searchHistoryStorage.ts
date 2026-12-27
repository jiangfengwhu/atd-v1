import {
  buildSavedSearchNormalizedKey,
  hasSearchCriteria,
  MAX_RECENT_SEARCH_HISTORY,
  matchesSearchSuggestionFilter,
  type SearchCriteria,
  type SearchCriteriaInput,
  sanitizeSearchCriteria,
} from '@shared/saved-searches';

export const SEARCH_HISTORY_STORAGE_PREFIX = 'dev-community:search-history:v1';
export const SEARCH_HISTORY_SYNC_EVENT = 'atd:search-history-updated';
export { MAX_RECENT_SEARCH_HISTORY };

export interface RecentSearchItem extends SearchCriteria {
  normalizedKey: string;
  updatedAt: number;
}

export interface SearchHistorySyncDetail {
  storageKey: string;
  items: RecentSearchItem[];
}

export function getSearchHistoryStorageKey(userId?: string | null): string {
  const cleanUserId = typeof userId === 'string' ? userId.trim() : '';
  return `${SEARCH_HISTORY_STORAGE_PREFIX}:${cleanUserId || 'guest'}`;
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

function sanitizeRecentSearchItems(raw: unknown): RecentSearchItem[] {
  if (!Array.isArray(raw)) return [];
  const deduped = new Map<string, RecentSearchItem>();

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const criteria = sanitizeSearchCriteria({
      query: typeof obj.query === 'string' ? obj.query : '',
      author: typeof obj.author === 'string' ? obj.author : '',
      since: typeof obj.since === 'string' ? obj.since : '',
      until: typeof obj.until === 'string' ? obj.until : '',
      lang: typeof obj.lang === 'string' ? obj.lang : '',
      has: typeof obj.has === 'string' ? obj.has : '',
      exclude: typeof obj.exclude === 'string' ? obj.exclude : '',
      mentions: typeof obj.mentions === 'string' ? obj.mentions : '',
      domain: typeof obj.domain === 'string' ? obj.domain : '',
    });
    if (!hasSearchCriteria(criteria)) continue;

    const normalizedKey = buildSavedSearchNormalizedKey(criteria);
    const updatedAt =
      typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
        ? obj.updatedAt
        : 0;

    const existing = deduped.get(normalizedKey);
    if (!existing || updatedAt > existing.updatedAt) {
      deduped.set(normalizedKey, {
        ...criteria,
        normalizedKey,
        updatedAt,
      });
    }
  }

  return Array.from(deduped.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_RECENT_SEARCH_HISTORY);
}

function dispatchSearchHistorySync(
  storageKey: string,
  items: RecentSearchItem[],
): void {
  try {
    if (
      typeof window === 'undefined' ||
      typeof window.dispatchEvent !== 'function'
    ) {
      return;
    }
    const detail: SearchHistorySyncDetail = { storageKey, items };
    window.dispatchEvent(
      new CustomEvent<SearchHistorySyncDetail>(SEARCH_HISTORY_SYNC_EVENT, {
        detail,
      }),
    );
  } catch {
    // Ignore dispatch failures in restricted environments
  }
}

function writeRecentSearchItems(
  storageKey: string,
  items: RecentSearchItem[],
): void {
  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      if (items.length === 0) {
        storage.removeItem(storageKey);
      } else {
        storage.setItem(storageKey, JSON.stringify(items));
      }
    } catch {
      // Ignore quota / incognito storage errors
    }
  }
  dispatchSearchHistorySync(storageKey, items);
}

export function readRecentSearches(userId?: string | null): RecentSearchItem[] {
  const storage = getSafeLocalStorage();
  if (!storage) return [];
  const storageKey = getSearchHistoryStorageKey(userId);
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return sanitizeRecentSearchItems(parsed);
  } catch {
    return [];
  }
}

export function recordRecentSearch(
  userId: string | null | undefined,
  input: SearchCriteriaInput,
  now = Date.now(),
): RecentSearchItem[] {
  const criteria = sanitizeSearchCriteria(input);
  const current = readRecentSearches(userId);
  if (!hasSearchCriteria(criteria)) {
    return current;
  }

  const normalizedKey = buildSavedSearchNormalizedKey(criteria);
  const nextItem: RecentSearchItem = {
    ...criteria,
    normalizedKey,
    updatedAt: Number.isFinite(now) ? now : Date.now(),
  };

  const nextItems = [
    nextItem,
    ...current.filter((item) => item.normalizedKey !== normalizedKey),
  ].slice(0, MAX_RECENT_SEARCH_HISTORY);

  const storageKey = getSearchHistoryStorageKey(userId);
  writeRecentSearchItems(storageKey, nextItems);
  return nextItems;
}

export function removeRecentSearch(
  userId: string | null | undefined,
  normalizedKey: string,
): RecentSearchItem[] {
  const current = readRecentSearches(userId);
  const nextItems = current.filter(
    (item) => item.normalizedKey !== normalizedKey,
  );
  const storageKey = getSearchHistoryStorageKey(userId);
  writeRecentSearchItems(storageKey, nextItems);
  return nextItems;
}

export function clearRecentSearches(
  userId?: string | null,
): RecentSearchItem[] {
  const storageKey = getSearchHistoryStorageKey(userId);
  writeRecentSearchItems(storageKey, []);
  return [];
}

export function subscribeRecentSearches(
  userId: string | null | undefined,
  listener: (items: RecentSearchItem[]) => void,
): () => void {
  if (
    typeof window === 'undefined' ||
    typeof window.addEventListener !== 'function'
  ) {
    return () => {};
  }

  const storageKey = getSearchHistoryStorageKey(userId);

  const handleCustomEvent = (event: Event) => {
    const customEvent = event as CustomEvent<SearchHistorySyncDetail>;
    if (customEvent.detail?.storageKey !== storageKey) return;
    listener(
      Array.isArray(customEvent.detail.items)
        ? customEvent.detail.items
        : readRecentSearches(userId),
    );
  };

  const handleStorageEvent = (event: StorageEvent) => {
    if (event.key !== null && event.key !== storageKey) return;
    listener(readRecentSearches(userId));
  };

  window.addEventListener(SEARCH_HISTORY_SYNC_EVENT, handleCustomEvent);
  window.addEventListener('storage', handleStorageEvent);

  return () => {
    window.removeEventListener(SEARCH_HISTORY_SYNC_EVENT, handleCustomEvent);
    window.removeEventListener('storage', handleStorageEvent);
  };
}

export interface FilteredSearchSuggestions<
  TSaved extends SearchCriteriaInput & { label?: string },
  TRecent extends SearchCriteriaInput = RecentSearchItem,
> {
  saved: TSaved[];
  recent: TRecent[];
  totalSelectable: number;
}

export function filterSearchSuggestions<
  TSaved extends SearchCriteriaInput & { label?: string },
  TRecent extends SearchCriteriaInput = RecentSearchItem,
>(
  savedSearches: TSaved[],
  recentSearches: TRecent[],
  searchInput: string,
): FilteredSearchSuggestions<TSaved, TRecent> {
  const saved = savedSearches.filter((item) =>
    matchesSearchSuggestionFilter(item, searchInput),
  );
  const recent = recentSearches.filter((item) =>
    matchesSearchSuggestionFilter(item, searchInput),
  );
  return {
    saved,
    recent,
    totalSelectable: saved.length + recent.length,
  };
}
