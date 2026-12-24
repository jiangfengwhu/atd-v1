import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hasLocalInlineComposerDraft,
  POST_DRAFT_V1_STORAGE_PREFIX,
  POST_DRAFTS_V2_STORAGE_PREFIX,
} from '../client/src/lib/inlineComposerDraftCheck.ts';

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
): void {
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const mockWin = {};
  Object.defineProperty(mockWin, 'localStorage', {
    configurable: true,
    get() {
      if (typeof storage === 'function') {
        return storage();
      }
      return storage;
    },
  });
  (globalThis as Record<string, unknown>).window = mockWin;
  try {
    fn();
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = prevWindow;
    }
  }
}

test('hasLocalInlineComposerDraft returns false for missing userId or empty storage', () => {
  const storage = new MemoryStorage();
  withMockWindow(storage, () => {
    assert.equal(hasLocalInlineComposerDraft(null), false);
    assert.equal(hasLocalInlineComposerDraft(undefined), false);
    assert.equal(hasLocalInlineComposerDraft('   '), false);
    assert.equal(hasLocalInlineComposerDraft('user-1'), false);
  });
});

test('hasLocalInlineComposerDraft handles v2 multi-draft store accurately', () => {
  const storage = new MemoryStorage();
  withMockWindow(storage, () => {
    const v2Key = `${POST_DRAFTS_V2_STORAGE_PREFIX}:user-1`;

    // Empty v2 store (e.g. after user cleared/published all drafts) must NOT activate
    storage.setItem(
      v2Key,
      JSON.stringify({ version: 2, activeDraftId: null, drafts: [] }),
    );
    assert.equal(hasLocalInlineComposerDraft('user-1'), false);

    // Non-empty v2 drafts list MUST activate
    storage.setItem(
      v2Key,
      JSON.stringify({
        version: 2,
        activeDraftId: 'draft-1',
        drafts: [
          {
            id: 'draft-1',
            content: '未完成的草稿内容',
            dismissedImageUrls: [],
            updatedAt: Date.now(),
          },
        ],
      }),
    );
    assert.equal(hasLocalInlineComposerDraft('user-1'), true);

    // Per-user isolation: another user without drafts returns false
    assert.equal(hasLocalInlineComposerDraft('user-2'), false);
  });
});

test('hasLocalInlineComposerDraft falls back to legacy v1 key only when v2 key is absent', () => {
  const storage = new MemoryStorage();
  withMockWindow(storage, () => {
    const v1Key = `${POST_DRAFT_V1_STORAGE_PREFIX}:user-1:default`;
    const v2Key = `${POST_DRAFTS_V2_STORAGE_PREFIX}:user-1`;

    // Legacy v1 draft present
    storage.setItem(
      v1Key,
      JSON.stringify({
        content: '旧版草稿',
        dismissedImageUrls: [],
        updatedAt: Date.now(),
      }),
    );
    assert.equal(hasLocalInlineComposerDraft('user-1'), true);

    // If v2 store exists and has empty drafts, it takes precedence (matches readPostDraftList)
    storage.setItem(
      v2Key,
      JSON.stringify({ version: 2, activeDraftId: null, drafts: [] }),
    );
    assert.equal(hasLocalInlineComposerDraft('user-1'), false);
  });
});

test('hasLocalInlineComposerDraft degrades safely on corrupted JSON and restricted storage', () => {
  const storage = new MemoryStorage();
  withMockWindow(storage, () => {
    storage.setItem(`${POST_DRAFTS_V2_STORAGE_PREFIX}:user-1`, '{bad-json');
    assert.equal(hasLocalInlineComposerDraft('user-1'), false);

    storage.clear();
    storage.setItem(`${POST_DRAFT_V1_STORAGE_PREFIX}:user-1:default`, '{}');
    assert.equal(hasLocalInlineComposerDraft('user-1'), false);

    storage.setItem(`${POST_DRAFT_V1_STORAGE_PREFIX}:user-1:default`, '[]');
    assert.equal(hasLocalInlineComposerDraft('user-1'), false);
  });

  withMockWindow(
    () => {
      throw new Error('SecurityError: localStorage disabled');
    },
    () => {
      assert.equal(hasLocalInlineComposerDraft('user-1'), false);
    },
  );
});
