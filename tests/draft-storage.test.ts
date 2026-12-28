import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addPendingCloudDeleteId,
  applyCloudDraftSnapshotToLocalStore,
  clearPostDraft,
  contentContainsTag,
  DEFAULT_DRAFT_POLL_DURATION_SECONDS,
  deletePostDraftFromList,
  formatInitialTagPrefix,
  getPostDraftStorageKey,
  getPostDraftsPendingDeleteKey,
  getPostDraftsV2StorageKey,
  hasPostDraftContent,
  MAX_DRAFT_CONTENT_LENGTH,
  MAX_DRAFT_CONTENT_WARNING_LENGTH,
  MAX_DRAFT_POLL_OPTION_LENGTH,
  MAX_DRAFT_POLL_OPTIONS,
  MAX_SAVED_DRAFTS,
  mergeCloudDraftsIntoLocalStore,
  normalizeInitialTag,
  POST_DRAFT_STORAGE_PREFIX,
  POST_DRAFT_SYNC_EVENT,
  POST_DRAFTS_PENDING_DELETE_PREFIX,
  POST_DRAFTS_V2_STORAGE_PREFIX,
  type PostDraftSyncDetail,
  readPendingCloudDeleteIds,
  readPostDraft,
  readPostDraftList,
  removePendingCloudDeleteId,
  savePostDraftToList,
  switchActivePostDraft,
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
  onDispatch?: (event: CustomEvent<PostDraftSyncDetail>) => void,
) {
  const originalWindow = (globalThis as Record<string, unknown>).window;
  const mockWindow: Record<string, unknown> = {
    dispatchEvent: (event: CustomEvent<PostDraftSyncDetail>) => {
      onDispatch?.(event);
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

test('extended PostDraft fields: poll, CW, isSensitive, replyPolicy roundtrip and sanitization', () => {
  const storage = new MemoryStorage();
  withMockWindow(storage, () => {
    const key = getPostDraftStorageKey('user-ext');
    assert.ok(key);

    const longOption = '选'.repeat(MAX_DRAFT_POLL_OPTION_LENGTH + 15);
    const longCw = '警'.repeat(MAX_DRAFT_CONTENT_WARNING_LENGTH + 20);
    const ok = writePostDraft(key, {
      content: '完整配置草稿',
      poll: {
        enabled: true,
        options: [longOption, '选项2', '选项3', '选项4', '多余选项5'],
        multiple: true,
        durationSeconds: 259200,
      },
      cwEnabled: true,
      contentWarning: longCw,
      isSensitive: true,
      replyPolicy: 'mentioned',
      updatedAt: 1700000100000,
    });
    assert.equal(ok, true);

    const read = readPostDraft(key);
    assert.ok(read);
    assert.equal(read.content, '完整配置草稿');
    assert.ok(read.poll);
    assert.equal(read.poll.enabled, true);
    assert.equal(read.poll.options.length, MAX_DRAFT_POLL_OPTIONS);
    assert.equal(read.poll.options[0].length, MAX_DRAFT_POLL_OPTION_LENGTH);
    assert.equal(read.poll.multiple, true);
    assert.equal(read.poll.durationSeconds, 259200);
    assert.equal(read.cwEnabled, true);
    assert.equal(read.contentWarning?.length, MAX_DRAFT_CONTENT_WARNING_LENGTH);
    assert.equal(read.isSensitive, true);
    assert.equal(read.replyPolicy, 'mentioned');
  });
});

test('hasPostDraftContent & non-empty retention when content is empty but config is set', () => {
  const storage = new MemoryStorage();
  withMockWindow(storage, () => {
    const key = getPostDraftStorageKey('user-nonempty');
    assert.ok(key);

    assert.equal(hasPostDraftContent({ content: '   ' }), false);
    assert.equal(
      hasPostDraftContent({
        content: '',
        poll: {
          enabled: true,
          options: ['A', 'B'],
          multiple: false,
          durationSeconds: 86400,
        },
      }),
      true,
    );
    assert.equal(
      hasPostDraftContent({ content: '', cwEnabled: true, contentWarning: '' }),
      true,
    );
    assert.equal(
      hasPostDraftContent({ content: '', replyPolicy: 'following' }),
      true,
    );
    assert.equal(hasPostDraftContent({ content: '', isSensitive: true }), true);

    // Poll-only draft (empty content) must be persisted and read back
    assert.equal(
      writePostDraft(key, {
        content: '',
        poll: {
          enabled: true,
          options: ['A', 'B'],
          multiple: false,
          durationSeconds: 3600,
        },
      }),
      true,
    );
    const pollOnly = readPostDraft(key);
    assert.ok(pollOnly);
    assert.equal(pollOnly.content, '');
    assert.deepEqual(pollOnly.poll?.options, ['A', 'B']);
    assert.equal(pollOnly.poll?.durationSeconds, 3600);

    // CW-only draft (empty content) must be persisted and read back
    assert.equal(
      writePostDraft(key, {
        content: '   ',
        cwEnabled: true,
        contentWarning: '剧透预警',
      }),
      true,
    );
    const cwOnly = readPostDraft(key);
    assert.ok(cwOnly);
    assert.equal(cwOnly.cwEnabled, true);
    assert.equal(cwOnly.contentWarning, '剧透预警');
  });
});

test('corrupted extended fields fall back to safe defaults without throwing', () => {
  const storage = new MemoryStorage();
  withMockWindow(storage, () => {
    const key = getPostDraftStorageKey('user-bad-fields');
    assert.ok(key);

    storage.setItem(
      key,
      JSON.stringify({
        content: '保留正文',
        replyPolicy: 'invalid-policy',
        poll: {
          enabled: true,
          options: 'not-an-array',
          multiple: 'yes',
          durationSeconds: 999999,
        },
        cwEnabled: false,
        contentWarning: 42,
        isSensitive: 'truthy',
        updatedAt: 'NaN',
      }),
    );

    const read = readPostDraft(key);
    assert.ok(read);
    assert.equal(read.content, '保留正文');
    assert.equal(read.replyPolicy, undefined); // falls back to default 'everyone'
    assert.ok(read.poll);
    assert.deepEqual(read.poll.options, ['', '']); // padded to MIN_DRAFT_POLL_OPTIONS
    assert.equal(
      read.poll.durationSeconds,
      DEFAULT_DRAFT_POLL_DURATION_SECONDS,
    );
    assert.equal(read.isSensitive, true);
    assert.equal(Number.isFinite(read.updatedAt), true);
  });
});

test('v2 multi-draft storage: v1 lossless migration, CRUD, cap enforcement, and user isolation', () => {
  const storage = new MemoryStorage();
  withMockWindow(storage, () => {
    const userId = 'user-v2';
    const v1Key = getPostDraftStorageKey(userId);
    const v2Key = getPostDraftsV2StorageKey(userId);
    assert.ok(v1Key && v2Key);
    assert.equal(v2Key, `${POST_DRAFTS_V2_STORAGE_PREFIX}:${userId}`);

    // Seed legacy v1 draft
    storage.setItem(
      v1Key,
      JSON.stringify({
        content: '旧版 v1 单槽草稿',
        dismissedImageUrls: ['https://example.com/old.png'],
        updatedAt: 1700000000001,
      }),
    );

    // First v2 read automatically migrates v1 draft
    const migratedStore = readPostDraftList(userId);
    assert.equal(migratedStore.version, 2);
    assert.equal(migratedStore.drafts.length, 1);
    assert.equal(migratedStore.drafts[0].content, '旧版 v1 单槽草稿');
    assert.deepEqual(migratedStore.drafts[0].dismissedImageUrls, [
      'https://example.com/old.png',
    ]);
    assert.equal(migratedStore.activeDraftId, migratedStore.drafts[0].id);
    assert.ok(storage.getItem(v2Key));

    // Create a second draft
    const second = savePostDraftToList(
      userId,
      {
        content: '第二份草稿',
        cwEnabled: true,
        contentWarning: '剧透',
        replyPolicy: 'none',
        updatedAt: 1700000000005,
      },
      { createNew: true },
    );
    assert.equal(second.ok, true);
    assert.ok(second.draft);
    assert.equal(second.store.drafts.length, 2);
    // Ordered by updatedAt desc
    assert.equal(second.store.drafts[0].content, '第二份草稿');
    assert.equal(second.store.activeDraftId, second.draft.id);

    // Switch back to first draft
    const firstId = migratedStore.drafts[0].id;
    const switched = switchActivePostDraft(userId, firstId);
    assert.equal(switched.ok, true);
    assert.equal(switched.draft?.id, firstId);
    assert.equal(switched.store.activeDraftId, firstId);

    // Switch to null (blank new draft) clears v1 mirror without deleting drafts
    const blank = switchActivePostDraft(userId, null);
    assert.equal(blank.ok, true);
    assert.equal(blank.draft, null);
    assert.equal(blank.store.drafts.length, 2);
    assert.equal(storage.getItem(v1Key), null);

    // Delete one draft
    const deleted = deletePostDraftFromList(userId, firstId);
    assert.equal(deleted.ok, true);
    assert.equal(deleted.store.drafts.length, 1);
    assert.equal(deleted.store.drafts[0].id, second.draft.id);

    // User isolation: another user sees empty list
    const otherUserStore = readPostDraftList('user-other');
    assert.equal(otherUserStore.drafts.length, 0);

    // Enforce MAX_SAVED_DRAFTS (20) cap ordered by updatedAt desc
    for (let i = 0; i < MAX_SAVED_DRAFTS + 5; i += 1) {
      savePostDraftToList(
        'user-cap',
        { content: `草稿 #${i}`, updatedAt: 1700001000000 + i * 1000 },
        { createNew: true },
      );
    }
    const capped = readPostDraftList('user-cap');
    assert.equal(capped.drafts.length, MAX_SAVED_DRAFTS);
    assert.equal(capped.drafts[0].content, `草稿 #${MAX_SAVED_DRAFTS + 4}`);
    assert.equal(capped.drafts[MAX_SAVED_DRAFTS - 1].content, '草稿 #5');
  });
});

test('v2 multi-draft storage: gracefully degrades when storage throws QuotaExceededError', () => {
  const quotaStorage: Storage = {
    length: 0,
    clear() {},
    getItem() {
      return null;
    },
    key() {
      return null;
    },
    removeItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
  };

  withMockWindow(quotaStorage, () => {
    const res = savePostDraftToList('user-quota', {
      content: '无法写入的内容',
      replyPolicy: 'following',
    });
    assert.equal(res.ok, false);
    assert.ok(res.draft);
    assert.equal(readPostDraftList('user-quota').drafts.length, 0);
  });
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

test('visibility & per-post thread configs: roundtrip, secondary-only non-empty detection, and legacy v2 compatibility', () => {
  const storage = new MemoryStorage();
  withMockWindow(storage, () => {
    const userId = 'user-thread-v2-ext';
    const key = getPostDraftStorageKey(userId);
    assert.ok(key);

    // 1. Visibility-only and secondary-post-config-only drafts are detected as non-empty
    assert.equal(
      hasPostDraftContent({ content: '', visibility: 'followers' }),
      true,
    );
    assert.equal(
      hasPostDraftContent({ content: '', visibility: 'unlisted' }),
      true,
    );
    assert.equal(
      hasPostDraftContent({ content: '', visibility: 'public' }),
      false,
    );
    assert.equal(
      hasPostDraftContent(
        { content: '', visibility: 'followers' },
        'followers',
      ),
      false,
    );
    assert.equal(
      hasPostDraftContent({
        content: '',
        posts: [
          { content: '' },
          {
            content: '',
            poll: {
              enabled: true,
              options: ['次帖选项1', '次帖选项2'],
              multiple: false,
              durationSeconds: 86400,
            },
          },
        ],
      }),
      true,
    );
    assert.equal(
      hasPostDraftContent({
        content: '',
        posts: [
          { content: '' },
          { content: '', cwEnabled: true, contentWarning: '次帖警告' },
        ],
      }),
      true,
    );
    assert.equal(
      hasPostDraftContent({
        content: '',
        posts: [{ content: '' }, { content: '', isSensitive: true }],
      }),
      true,
    );

    // 2. Full 3-post thread draft with visibility + post #2 poll + post #3 CW & sensitive flag
    const saved = savePostDraftToList(userId, {
      content: '主帖正文',
      visibility: 'followers',
      replyPolicy: 'following',
      quotePolicy: 'nobody',
      activeIndex: 1,
      posts: [
        { content: '主帖正文', dismissedImageUrls: [] },
        {
          content: '第二条带投票',
          dismissedImageUrls: [],
          poll: {
            enabled: true,
            options: ['选项A', '选项B', '选项C'],
            multiple: true,
            durationSeconds: 259200,
          },
        },
        {
          content: '第三条带警告和敏感图 https://example.com/3.png',
          dismissedImageUrls: [],
          cwEnabled: true,
          contentWarning: '剧透预警',
          isSensitive: true,
        },
      ],
      updatedAt: 1700000200000,
    });
    assert.equal(saved.ok, true);
    assert.ok(saved.draft);

    const store = readPostDraftList(userId);
    assert.equal(store.drafts.length, 1);
    const restored = store.drafts[0];
    assert.equal(restored.visibility, 'followers');
    assert.equal(restored.replyPolicy, 'following');
    assert.equal(restored.quotePolicy, 'nobody');
    assert.equal(restored.activeIndex, 1);
    assert.equal(restored.posts?.length, 3);
    assert.equal(restored.posts?.[0]?.poll, undefined);
    assert.equal(restored.posts?.[1]?.poll?.enabled, true);
    assert.deepEqual(restored.posts?.[1]?.poll?.options, [
      '选项A',
      '选项B',
      '选项C',
    ]);
    assert.equal(restored.posts?.[1]?.poll?.multiple, true);
    assert.equal(restored.posts?.[1]?.poll?.durationSeconds, 259200);
    assert.equal(restored.posts?.[2]?.cwEnabled, true);
    assert.equal(restored.posts?.[2]?.contentWarning, '剧透预警');
    assert.equal(restored.posts?.[2]?.isSensitive, true);

    // 3. Invalid visibility falls back to undefined safely
    writePostDraft(key, {
      content: '非法可见范围回退测试',
      visibility: 'invalid_scope',
    });
    const invalidVisDraft = readPostDraft(key);
    assert.ok(invalidVisDraft);
    assert.equal(invalidVisDraft.content, '非法可见范围回退测试');
    assert.equal(invalidVisDraft.visibility, undefined);

    // 4. Legacy v2 draft JSON without `visibility` or per-post fields still restores primary config safely
    storage.setItem(
      key,
      JSON.stringify({
        content: '旧版 v2 首帖',
        dismissedImageUrls: [],
        posts: [
          { content: '旧版 v2 首帖', dismissedImageUrls: [] },
          { content: '旧版 v2 次帖', dismissedImageUrls: [] },
        ],
        activeIndex: 0,
        poll: {
          enabled: true,
          options: ['旧A', '旧B'],
          multiple: false,
          durationSeconds: 3600,
        },
        cwEnabled: true,
        contentWarning: '旧版警告',
        isSensitive: true,
        updatedAt: 1700000300000,
      }),
    );
    const legacyV2 = readPostDraft(key);
    assert.ok(legacyV2);
    assert.equal(legacyV2.visibility, undefined);
    assert.equal(legacyV2.content, '旧版 v2 首帖');
    assert.equal(legacyV2.poll?.enabled, true);
    assert.deepEqual(legacyV2.poll?.options, ['旧A', '旧B']);
    assert.equal(legacyV2.cwEnabled, true);
    assert.equal(legacyV2.contentWarning, '旧版警告');
    assert.equal(legacyV2.isSensitive, true);
    assert.equal(legacyV2.posts?.length, 2);
    assert.equal(legacyV2.posts?.[0]?.poll?.enabled, true);
    assert.equal(legacyV2.posts?.[0]?.cwEnabled, true);
    assert.equal(legacyV2.posts?.[0]?.contentWarning, '旧版警告');
    assert.equal(legacyV2.posts?.[0]?.isSensitive, true);
    assert.equal(legacyV2.posts?.[1]?.content, '旧版 v2 次帖');
    assert.equal(legacyV2.posts?.[1]?.poll, undefined);
  });
});

test('persisted pending cloud delete queue: isolates by userId, blocks resurrection on merge, and clears on same-ID recreate', () => {
  const storage = new MemoryStorage();
  withMockWindow(storage, () => {
    assert.equal(getPostDraftsPendingDeleteKey(null), null);
    assert.equal(
      getPostDraftsPendingDeleteKey('user-1'),
      `${POST_DRAFTS_PENDING_DELETE_PREFIX}:user-1`,
    );

    // Per-user isolation & deduplication
    addPendingCloudDeleteId('user-1', 'draft-deleted-1');
    addPendingCloudDeleteId('user-1', 'draft-deleted-1');
    addPendingCloudDeleteId('user-2', 'draft-other-user');
    assert.deepEqual(readPendingCloudDeleteIds('user-1'), ['draft-deleted-1']);
    assert.deepEqual(readPendingCloudDeleteIds('user-2'), ['draft-other-user']);

    // Merging cloud drafts must skip persisted pending delete IDs even without in-memory options.deletedIds
    const merged = mergeCloudDraftsIntoLocalStore('user-1', [
      {
        id: 'draft-deleted-1',
        revision: 2,
        deviceLabel: 'Chrome · macOS',
        createdAt: '2026-06-01T10:00:00.000Z',
        updatedAt: '2026-06-02T10:00:00.000Z',
        payload: {
          content: '已离线删除的云端草稿',
          dismissedImageUrls: [],
          posts: [{ content: '已离线删除的云端草稿', dismissedImageUrls: [] }],
          activeIndex: 0,
          updatedAt: 1700000000000,
        },
      },
      {
        id: 'draft-keep-1',
        revision: 1,
        deviceLabel: 'Chrome · macOS',
        createdAt: '2026-06-01T10:00:00.000Z',
        updatedAt: '2026-06-02T10:05:00.000Z',
        payload: {
          content: '保留的云端草稿',
          dismissedImageUrls: [],
          posts: [{ content: '保留的云端草稿', dismissedImageUrls: [] }],
          activeIndex: 0,
          updatedAt: 1700000100000,
        },
      },
    ]);
    assert.deepEqual(
      merged.drafts.map((d) => d.id),
      ['draft-keep-1'],
    );

    // Re-saving a draft with the same ID must clear it from the pending delete queue
    const recreated = savePostDraftToList(
      'user-1',
      { content: '同 ID 重新创建的内容', updatedAt: 1700000200000 },
      { draftId: 'draft-deleted-1', setActive: false },
    );
    assert.equal(recreated.ok, true);
    assert.deepEqual(readPendingCloudDeleteIds('user-1'), []);
    // setActive: false preserves existing activeDraftId (null here)
    assert.equal(recreated.store.activeDraftId, null);

    // Removing last pending ID removes the localStorage key cleanly
    removePendingCloudDeleteId('user-2', 'draft-other-user');
    assert.deepEqual(readPendingCloudDeleteIds('user-2'), []);
    const user2Key = getPostDraftsPendingDeleteKey('user-2');
    assert.ok(user2Key);
    assert.equal(storage.getItem(user2Key), null);
  });
});

test('deletePostDraftFromList: clears dangling activeDraftId in store, persisted storage, v1 mirror, and sync event', () => {
  const storage = new MemoryStorage();
  const events: CustomEvent<PostDraftSyncDetail>[] = [];

  withMockWindow(
    storage,
    () => {
      const userId = 'user-dangling-delete';
      const v1Key = getPostDraftStorageKey(userId);
      const v2Key = getPostDraftsV2StorageKey(userId);
      assert.ok(v1Key && v2Key);

      // Seed v2 storage with a dangling activeDraftId that does not exist in drafts
      storage.setItem(
        v2Key,
        JSON.stringify({
          version: 2,
          activeDraftId: 'missing-draft-id',
          drafts: [
            {
              id: 'draft-a',
              content: '草稿 A',
              dismissedImageUrls: [],
              updatedAt: 1700000000002,
            },
            {
              id: 'draft-b',
              content: '草稿 B',
              dismissedImageUrls: [],
              updatedAt: 1700000000001,
            },
          ],
        }),
      );
      storage.setItem(
        v1Key,
        JSON.stringify({
          content: '残留镜像',
          dismissedImageUrls: [],
          updatedAt: 1700000000000,
        }),
      );

      const deleted = deletePostDraftFromList(
        userId,
        'draft-a',
        'tab-dangling-1',
      );
      assert.equal(deleted.ok, true);
      assert.equal(deleted.deletedActive, false);
      assert.equal(deleted.store.activeDraftId, null);
      assert.deepEqual(
        deleted.store.drafts.map((d) => d.id),
        ['draft-b'],
      );

      // Persisted v2 store and v1 mirror must both reflect activeDraftId: null
      const persistedRaw = storage.getItem(v2Key);
      assert.ok(persistedRaw);
      const persisted = JSON.parse(persistedRaw) as {
        activeDraftId: string | null;
        drafts: Array<{ id: string }>;
      };
      assert.equal(persisted.activeDraftId, null);
      assert.deepEqual(
        persisted.drafts.map((d) => d.id),
        ['draft-b'],
      );
      assert.equal(storage.getItem(v1Key), null);

      assert.equal(events.length, 1);
      assert.equal(events[0].type, POST_DRAFT_SYNC_EVENT);
      assert.deepEqual(events[0].detail, {
        key: v1Key,
        draft: null,
        draftId: null,
        drafts: deleted.store.drafts,
        sourceId: 'tab-dangling-1',
      });
    },
    (event) => {
      events.push(event);
    },
  );
});

test('commitV2DraftStore failure: returns ok=false and emits consistent sync event payloads when persistV2Store fails', () => {
  const userId = 'user-persist-fail';
  const v1Key = getPostDraftStorageKey(userId);
  const v2Key = getPostDraftsV2StorageKey(userId);
  assert.ok(v1Key && v2Key);

  const seedStore = JSON.stringify({
    version: 2,
    activeDraftId: 'draft-1',
    drafts: [
      {
        id: 'draft-1',
        content: '已有草稿 1',
        dismissedImageUrls: [],
        updatedAt: 1700000000010,
      },
      {
        id: 'draft-2',
        content: '已有草稿 2',
        dismissedImageUrls: [],
        updatedAt: 1700000000005,
      },
    ],
  });

  const readOnlyFailingStorage: Storage = {
    length: 1,
    clear() {
      throw new Error('QuotaExceededError');
    },
    getItem(key: string) {
      return key === v2Key ? seedStore : null;
    },
    key() {
      return null;
    },
    removeItem() {
      throw new Error('QuotaExceededError');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
  };

  const events: CustomEvent<PostDraftSyncDetail>[] = [];
  withMockWindow(
    readOnlyFailingStorage,
    () => {
      // 1. savePostDraftToList (regular save)
      const saved = savePostDraftToList(
        userId,
        { content: '新保存内容', updatedAt: 1700000000020 },
        { draftId: 'draft-3', sourceId: 'src-save' },
      );
      assert.equal(saved.ok, false);
      assert.equal(saved.store.activeDraftId, 'draft-3');
      const saveEvent = events.at(-1);
      assert.ok(saveEvent);
      assert.equal(saveEvent.type, POST_DRAFT_SYNC_EVENT);
      assert.deepEqual(saveEvent.detail, {
        key: v1Key,
        draft: saved.draft,
        draftId: 'draft-3',
        drafts: saved.store.drafts,
        sourceId: 'src-save',
      });

      // 2. savePostDraftToList (empty draft without draftId)
      const cleared = savePostDraftToList(
        userId,
        { content: '   ' },
        { sourceId: 'src-empty' },
      );
      assert.equal(cleared.ok, false);
      assert.equal(cleared.draft, null);
      assert.equal(cleared.store.activeDraftId, null);
      const emptyEvent = events.at(-1);
      assert.ok(emptyEvent);
      assert.deepEqual(emptyEvent.detail, {
        key: v1Key,
        draft: null,
        draftId: null,
        drafts: cleared.store.drafts,
        sourceId: 'src-empty',
      });

      // 3. switchActivePostDraft
      const switched = switchActivePostDraft(userId, 'draft-2', 'src-switch');
      assert.equal(switched.ok, false);
      assert.equal(switched.draft?.id, 'draft-2');
      assert.equal(switched.store.activeDraftId, 'draft-2');
      const switchEvent = events.at(-1);
      assert.ok(switchEvent);
      assert.deepEqual(switchEvent.detail, {
        key: v1Key,
        draft: switched.draft,
        draftId: 'draft-2',
        drafts: switched.store.drafts,
        sourceId: 'src-switch',
      });

      // 4. deletePostDraftFromList
      const deleted = deletePostDraftFromList(userId, 'draft-1', 'src-delete');
      assert.equal(deleted.ok, false);
      assert.equal(deleted.deletedActive, true);
      assert.equal(deleted.store.activeDraftId, null);
      const deleteEvent = events.at(-1);
      assert.ok(deleteEvent);
      assert.deepEqual(deleteEvent.detail, {
        key: v1Key,
        draft: null,
        draftId: null,
        drafts: deleted.store.drafts,
        sourceId: 'src-delete',
      });

      // 5. mergeCloudDraftsIntoLocalStore
      const merged = mergeCloudDraftsIntoLocalStore(
        userId,
        [
          {
            id: 'draft-cloud-1',
            revision: 1,
            deviceLabel: 'Chrome',
            createdAt: '2026-06-01T10:00:00.000Z',
            updatedAt: '2026-06-02T10:00:00.000Z',
            payload: {
              content: '云端合并草稿',
              dismissedImageUrls: [],
              posts: [{ content: '云端合并草稿', dismissedImageUrls: [] }],
              activeIndex: 0,
              updatedAt: 1700000000030,
            },
          },
        ],
        { sourceId: 'src-merge' },
      );
      const mergeEvent = events.at(-1);
      assert.ok(mergeEvent);
      assert.deepEqual(mergeEvent.detail, {
        key: v1Key,
        draft: merged.drafts.find((d) => d.id === merged.activeDraftId) ?? null,
        draftId: merged.activeDraftId,
        drafts: merged.drafts,
        sourceId: 'src-merge',
      });

      // 6. applyCloudDraftSnapshotToLocalStore
      const applied = applyCloudDraftSnapshotToLocalStore(
        userId,
        {
          id: 'draft-cloud-2',
          revision: 2,
          deviceLabel: 'Chrome',
          createdAt: '2026-06-01T10:00:00.000Z',
          updatedAt: '2026-06-02T10:05:00.000Z',
          payload: {
            content: '云端快照草稿',
            dismissedImageUrls: [],
            posts: [{ content: '云端快照草稿', dismissedImageUrls: [] }],
            activeIndex: 0,
            updatedAt: 1700000000040,
          },
        },
        { setActive: true, sourceId: 'src-snapshot' },
      );
      assert.equal(applied.store.activeDraftId, 'draft-cloud-2');
      const snapshotEvent = events.at(-1);
      assert.ok(snapshotEvent);
      assert.deepEqual(snapshotEvent.detail, {
        key: v1Key,
        draft: applied.draft,
        draftId: 'draft-cloud-2',
        drafts: applied.store.drafts,
        sourceId: 'src-snapshot',
      });
    },
    (event) => {
      events.push(event);
    },
  );
});
