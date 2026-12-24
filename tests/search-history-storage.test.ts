import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearRecentSearches,
  filterSearchSuggestions,
  getSearchHistoryStorageKey,
  MAX_RECENT_SEARCH_HISTORY,
  readRecentSearches,
  recordRecentSearch,
  removeRecentSearch,
  SEARCH_HISTORY_STORAGE_PREFIX,
  SEARCH_HISTORY_SYNC_EVENT,
  subscribeRecentSearches,
} from '@/lib/searchHistoryStorage';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) ?? null) : null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

class ThrowingStorage implements Storage {
  get length(): number {
    return 0;
  }
  clear(): void {
    throw new Error('QuotaExceededError');
  }
  getItem(): string | null {
    throw new Error('SecurityError');
  }
  key(): string | null {
    return null;
  }
  removeItem(): void {
    throw new Error('SecurityError');
  }
  setItem(): void {
    throw new Error('QuotaExceededError');
  }
}

function withMockWindow(
  storage: Storage | (() => Storage) | undefined,
  fn: (helpers: { dispatched: Event[] }) => void,
) {
  const originalWindow = (globalThis as Record<string, unknown>).window;
  const listeners = new Map<string, Set<(event: Event) => void>>();
  const dispatched: Event[] = [];

  const mockWindow: Record<string, unknown> = {
    addEventListener: (type: string, cb: (event: Event) => void) => {
      if (!listeners.has(type)) {
        listeners.set(type, new Set());
      }
      listeners.get(type)?.add(cb);
    },
    removeEventListener: (type: string, cb: (event: Event) => void) => {
      listeners.get(type)?.delete(cb);
    },
    dispatchEvent: (event: Event) => {
      dispatched.push(event);
      const set = listeners.get(event.type);
      if (set) {
        for (const cb of set) {
          cb(event);
        }
      }
      return true;
    },
  };

  if (typeof storage === 'function') {
    Object.defineProperty(mockWindow, 'localStorage', {
      get: storage,
      configurable: true,
    });
  } else if (storage !== undefined) {
    mockWindow.localStorage = storage;
  }

  (globalThis as Record<string, unknown>).window = mockWindow;
  try {
    fn({ dispatched });
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = originalWindow;
    }
  }
}

test('getSearchHistoryStorageKey: buckets by userId and falls back to guest', () => {
  assert.equal(
    getSearchHistoryStorageKey(null),
    `${SEARCH_HISTORY_STORAGE_PREFIX}:guest`,
  );
  assert.equal(
    getSearchHistoryStorageKey(undefined),
    `${SEARCH_HISTORY_STORAGE_PREFIX}:guest`,
  );
  assert.equal(
    getSearchHistoryStorageKey('   '),
    `${SEARCH_HISTORY_STORAGE_PREFIX}:guest`,
  );
  assert.equal(
    getSearchHistoryStorageKey('user-42'),
    `${SEARCH_HISTORY_STORAGE_PREFIX}:user-42`,
  );
});

test('recordRecentSearch: deduplicates by normalized key, bumps to top, caps at 15, and isolates buckets', () => {
  const storage = new MemoryStorage();
  withMockWindow(storage, ({ dispatched }) => {
    // Empty criteria should be ignored
    const emptyRes = recordRecentSearch('user-1', { query: '   ' }, 1000);
    assert.deepEqual(emptyRes, []);
    assert.equal(dispatched.length, 0);

    // Record 16 distinct items -> capped at 15, newest first
    for (let i = 1; i <= MAX_RECENT_SEARCH_HISTORY + 1; i++) {
      recordRecentSearch(
        'user-1',
        { query: `topic-${i}`, lang: i % 2 === 0 ? 'en' : 'zh' },
        1000 + i,
      );
    }
    const items = readRecentSearches('user-1');
    assert.equal(items.length, MAX_RECENT_SEARCH_HISTORY);
    assert.equal(items[0]?.query, `topic-${MAX_RECENT_SEARCH_HISTORY + 1}`);
    assert.equal(items[items.length - 1]?.query, 'topic-2');

    // Re-recording an existing item with different whitespace/casing bumps it to top without duplicating
    const bumped = recordRecentSearch(
      'user-1',
      { query: '  TOPIC-2  ', lang: 'EN' },
      5000,
    );
    assert.equal(bumped.length, MAX_RECENT_SEARCH_HISTORY);
    assert.equal(bumped[0]?.query, 'TOPIC-2');
    assert.equal(bumped[0]?.lang, 'en');

    // Guest bucket is completely isolated from user-1
    assert.deepEqual(readRecentSearches(null), []);
    recordRecentSearch(null, { query: 'guest-query', author: '@alice' }, 6000);
    assert.equal(readRecentSearches(null).length, 1);
    assert.equal(readRecentSearches(null)[0]?.author, 'alice');
    assert.equal(
      readRecentSearches('user-1').length,
      MAX_RECENT_SEARCH_HISTORY,
    );

    // Custom sync event is dispatched
    assert.ok(
      dispatched.some((event) => event.type === SEARCH_HISTORY_SYNC_EVENT),
    );
  });
});

test('removeRecentSearch, clearRecentSearches, and subscribeRecentSearches sync listeners', () => {
  const storage = new MemoryStorage();
  withMockWindow(storage, () => {
    const snapshots: number[] = [];
    const unsubscribe = subscribeRecentSearches('user-sync', (items) => {
      snapshots.push(items.length);
    });

    const afterFirst = recordRecentSearch(
      'user-sync',
      { query: 'react', since: '2026-01-01' },
      1000,
    );
    const afterSecond = recordRecentSearch(
      'user-sync',
      { query: 'hono', until: '2026-12-31' },
      2000,
    );
    assert.equal(afterSecond.length, 2);

    const afterRemove = removeRecentSearch(
      'user-sync',
      afterFirst[0].normalizedKey,
    );
    assert.equal(afterRemove.length, 1);
    assert.equal(afterRemove[0]?.query, 'hono');

    const afterClear = clearRecentSearches('user-sync');
    assert.deepEqual(afterClear, []);
    assert.deepEqual(readRecentSearches('user-sync'), []);
    assert.deepEqual(snapshots, [1, 2, 1, 0]);

    unsubscribe();
  });
});

test('gracefully handles throwing localStorage (incognito / quota exceeded) without crashing', () => {
  // Case 1: window.localStorage getter throws SecurityError
  withMockWindow(
    () => {
      throw new Error('SecurityError: localStorage disabled');
    },
    () => {
      assert.deepEqual(readRecentSearches('user-incognito'), []);
      const recorded = recordRecentSearch(
        'user-incognito',
        { query: 'safe-query' },
        1000,
      );
      assert.equal(recorded.length, 1);
      assert.deepEqual(clearRecentSearches('user-incognito'), []);
    },
  );

  // Case 2: localStorage methods throw QuotaExceededError / SecurityError
  withMockWindow(new ThrowingStorage(), () => {
    assert.deepEqual(readRecentSearches(null), []);
    const recorded = recordRecentSearch(null, { query: 'still-works' }, 2000);
    assert.equal(recorded.length, 1);
    assert.deepEqual(removeRecentSearch(null, recorded[0].normalizedKey), []);
    assert.deepEqual(clearRecentSearches(null), []);
  });
});

test('filterSearchSuggestions: filters saved and recent items across query, author, lang, and label', () => {
  const saved = [
    {
      id: 's1',
      query: 'typescript',
      author: 'alice',
      since: '',
      until: '',
      lang: 'zh',
      label: '前端周报',
      normalizedKey: 'k1',
      createdAt: '2026-12-24T00:00:00.000Z',
      updatedAt: '2026-12-24T00:00:00.000Z',
    },
    {
      id: 's2',
      query: 'rust',
      author: 'bob',
      since: '',
      until: '',
      lang: 'en',
      label: '',
      normalizedKey: 'k2',
      createdAt: '2026-12-24T00:00:00.000Z',
      updatedAt: '2026-12-24T00:00:00.000Z',
    },
  ];
  const recent = [
    {
      query: 'cloudflare workers',
      author: '',
      since: '2026-12-01',
      until: '',
      lang: 'en',
      normalizedKey: 'r1',
      updatedAt: 2000,
    },
  ];

  const all = filterSearchSuggestions(saved, recent, '');
  assert.equal(all.saved.length, 2);
  assert.equal(all.recent.length, 1);
  assert.equal(all.totalSelectable, 3);

  const byLabel = filterSearchSuggestions(saved, recent, '周报');
  assert.equal(byLabel.saved.length, 1);
  assert.equal(byLabel.saved[0]?.id, 's1');
  assert.equal(byLabel.recent.length, 0);

  const byLang = filterSearchSuggestions(saved, recent, 'lang:en');
  assert.equal(byLang.saved.length, 1);
  assert.equal(byLang.saved[0]?.id, 's2');
  assert.equal(byLang.recent.length, 1);
  assert.equal(byLang.totalSelectable, 2);
});
