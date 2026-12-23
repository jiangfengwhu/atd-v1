import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearPostDraft,
  contentContainsTag,
  formatInitialTagPrefix,
  getPostDraftStorageKey,
  MAX_DRAFT_CONTENT_LENGTH,
  normalizeInitialTag,
  POST_DRAFT_STORAGE_PREFIX,
  readPostDraft,
  writePostDraft,
} from '@/lib/draftStorage';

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

function withMockWindow(
  storage: Storage | (() => Storage) | undefined,
  fn: () => void,
) {
  const originalWindow = (globalThis as Record<string, unknown>).window;
  const mockWindow: Record<string, unknown> = {
    dispatchEvent: () => true,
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
    fn();
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = originalWindow;
    }
  }
}

test('getPostDraftStorageKey: isolates by userId and quote scope', () => {
  assert.equal(getPostDraftStorageKey(null), null);
  assert.equal(getPostDraftStorageKey(undefined), null);
  assert.equal(getPostDraftStorageKey('   '), null);

  assert.equal(
    getPostDraftStorageKey('user-1'),
    `${POST_DRAFT_STORAGE_PREFIX}:user-1:default`,
  );
  assert.equal(
    getPostDraftStorageKey('user-2'),
    `${POST_DRAFT_STORAGE_PREFIX}:user-2:default`,
  );
  assert.equal(
    getPostDraftStorageKey('user-1', 'post-99'),
    `${POST_DRAFT_STORAGE_PREFIX}:user-1:quote:post-99`,
  );
});

test('readPostDraft / writePostDraft / clearPostDraft: roundtrip, clamping, and cleanup', () => {
  const storage = new MemoryStorage();
  withMockWindow(storage, () => {
    const keyA = getPostDraftStorageKey('user-a');
    const keyB = getPostDraftStorageKey('user-b');
    assert.ok(keyA && keyB);

    const longContent = 'a'.repeat(MAX_DRAFT_CONTENT_LENGTH + 200);
    const saved = writePostDraft(keyA, {
      content: longContent,
      dismissedImageUrls: [
        'https://example.com/a.png',
        'https://example.com/a.png',
        '  ',
      ],
      updatedAt: 1700000000000,
    });
    assert.equal(saved, true);

    const readA = readPostDraft(keyA);
    assert.ok(readA);
    assert.equal(readA.content.length, MAX_DRAFT_CONTENT_LENGTH);
    assert.deepEqual(readA.dismissedImageUrls, ['https://example.com/a.png']);
    assert.equal(readA.updatedAt, 1700000000000);

    // User B cannot see User A's draft
    assert.equal(readPostDraft(keyB), null);

    // Writing whitespace-only content clears the stored key
    writePostDraft(keyA, { content: '   \n\t  ' });
    assert.equal(storage.getItem(keyA), null);
    assert.equal(readPostDraft(keyA), null);

    // Explicit clear removes the key
    writePostDraft(keyA, { content: 'hello draft' });
    assert.ok(readPostDraft(keyA));
    clearPostDraft(keyA);
    assert.equal(readPostDraft(keyA), null);
  });
});

test('readPostDraft: ignores corrupted or invalid JSON payloads safely', () => {
  const storage = new MemoryStorage();
  withMockWindow(storage, () => {
    const key = getPostDraftStorageKey('user-corrupt');
    assert.ok(key);

    storage.setItem(key, '{not-valid-json');
    assert.equal(readPostDraft(key), null);

    storage.setItem(key, JSON.stringify({ content: 12345 }));
    assert.equal(readPostDraft(key), null);

    storage.setItem(key, JSON.stringify({ content: '   ' }));
    assert.equal(readPostDraft(key), null);
  });
});

test('storage error degradation: never throws when localStorage is blocked or full', () => {
  const throwingStorage: Storage = {
    length: 0,
    clear() {
      throw new Error('SecurityError');
    },
    getItem() {
      throw new Error('SecurityError');
    },
    key() {
      throw new Error('SecurityError');
    },
    removeItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
  };

  withMockWindow(throwingStorage, () => {
    const key = getPostDraftStorageKey('user-restricted');
    assert.equal(readPostDraft(key), null);
    assert.equal(writePostDraft(key, { content: 'still works' }), false);
    assert.equal(clearPostDraft(key), false);
  });

  // Also when accessing window.localStorage getter itself throws (private mode / sandboxed iframe)
  withMockWindow(
    () => {
      throw new Error('Access denied');
    },
    () => {
      const key = getPostDraftStorageKey('user-private');
      assert.equal(readPostDraft(key), null);
      assert.equal(writePostDraft(key, { content: 'still works' }), false);
      assert.equal(clearPostDraft(key), false);
    },
  );
});

test('topic helpers: normalizeInitialTag, formatInitialTagPrefix, and contentContainsTag', () => {
  assert.equal(normalizeInitialTag('  ##TypeScript  '), 'TypeScript');
  assert.equal(normalizeInitialTag(''), '');
  assert.equal(normalizeInitialTag(null), '');
  assert.equal(formatInitialTagPrefix('前端架构'), '#前端架构 ');
  assert.equal(formatInitialTagPrefix(''), '');

  assert.equal(contentContainsTag('#Rust 内存安全笔记', 'Rust'), true);
  assert.equal(contentContainsTag('#rust 内存安全笔记', 'Rust'), true);
  assert.equal(contentContainsTag('分享一个 #前端 技巧', '前端'), true);
  assert.equal(contentContainsTag('没有任何话题的正文', 'Rust'), false);
  assert.equal(contentContainsTag('https://example.com/#Rust', 'Rust'), false);
});

test('multi-post thread drafts: roundtrip, activeIndex clamping, and legacy single-post compatibility', () => {
  const storage = new MemoryStorage();
  withMockWindow(storage, () => {
    const key = getPostDraftStorageKey('user-thread');
    assert.ok(key);

    // 1. Multi-post roundtrip with activeIndex
    const saved = writePostDraft(key, {
      posts: [
        {
          content: '第一条串联内容',
          dismissedImageUrls: ['https://a.com/1.png'],
        },
        { content: '第二条串联内容', dismissedImageUrls: [] },
        { content: '第三条串联内容' },
      ],
      activeIndex: 2,
      updatedAt: 1700000001000,
    });
    assert.equal(saved, true);

    const restored = readPostDraft(key);
    assert.ok(restored);
    assert.equal(restored.content, '第一条串联内容');
    assert.deepEqual(restored.dismissedImageUrls, ['https://a.com/1.png']);
    assert.equal(restored.activeIndex, 2);
    assert.equal(restored.posts?.length, 3);
    assert.equal(restored.posts?.[1]?.content, '第二条串联内容');
    assert.equal(restored.posts?.[2]?.content, '第三条串联内容');

    // 2. Out-of-bounds activeIndex is clamped to [0, posts.length - 1]
    writePostDraft(key, {
      posts: [{ content: 'A' }, { content: 'B' }],
      activeIndex: 99,
    });
    const clamped = readPostDraft(key);
    assert.equal(clamped?.activeIndex, 1);

    // 3. All-empty multi-post draft clears storage key
    writePostDraft(key, {
      posts: [{ content: '   ' }, { content: '\n' }],
      activeIndex: 1,
    });
    assert.equal(storage.getItem(key), null);
    assert.equal(readPostDraft(key), null);

    // 4. Legacy single-post draft (without `posts` field) is read losslessly
    storage.setItem(
      key,
      JSON.stringify({
        content: '旧版单帖草稿内容',
        dismissedImageUrls: ['https://legacy.example/img.jpg'],
        updatedAt: 1699999999000,
      }),
    );
    const legacy = readPostDraft(key);
    assert.ok(legacy);
    assert.equal(legacy.content, '旧版单帖草稿内容');
    assert.deepEqual(legacy.dismissedImageUrls, [
      'https://legacy.example/img.jpg',
    ]);
    assert.equal(legacy.posts?.length, 1);
    assert.equal(legacy.posts?.[0]?.content, '旧版单帖草稿内容');
    assert.equal(legacy.activeIndex, 0);
  });
});
