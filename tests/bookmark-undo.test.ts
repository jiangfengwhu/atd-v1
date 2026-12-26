import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from '@/lib/apiClient';
import type { PostItem } from '@/lib/apiTypes';
import {
  createUndoUnbookmarkHandler,
  formatRestoreBookmarkToastMessage,
  formatUnbookmarkToastMessage,
  insertPostAtIndex,
  shouldRestorePostIntoCollectionFilter,
} from '@/lib/bookmarkUndo';
import type {
  ToggleBookmarkOptions,
  ToggleBookmarkResponse,
} from '@/lib/feedApi';

function makePost(overrides: Partial<PostItem> & { id: string }): PostItem {
  const { id, content, tags, author, ...rest } = overrides;
  return {
    id,
    content: content ?? `Post ${id}`,
    imageUrl: '',
    images: [],
    tags: tags ?? [],
    mentions: [],
    createdAt: '2026-12-26T00:00:00.000Z',
    updatedAt: '2026-12-26T00:00:00.000Z',
    editedAt: null,
    replyPolicy: 'everyone',
    canReply: true,
    viewsCount: 0,
    likesCount: 0,
    bookmarksCount: 1,
    commentsCount: 0,
    sharesCount: 0,
    repostsCount: 0,
    quotesCount: 0,
    likedByMe: false,
    bookmarkedByMe: true,
    repostedByMe: false,
    quotedPost: null,
    isPinned: false,
    contentWarning: undefined,
    isSensitive: false,
    author: {
      id: author?.id ?? 'author-1',
      nickname: author?.nickname ?? '测试作者',
      avatarSeed: author?.avatarSeed ?? 'seed-1',
      avatarUrl: undefined,
      isOfficial: false,
    },
    ...rest,
  };
}

test('insertPostAtIndex: restores post at original index, clamps bounds, and deduplicates existing', () => {
  const p1 = makePost({ id: 'p1' });
  const p2 = makePost({ id: 'p2' });
  const p3 = makePost({ id: 'p3' });

  const restored = insertPostAtIndex([p1, p3], p2, 1);
  assert.equal(restored.inserted, true);
  assert.deepEqual(
    restored.items.map((item) => item.id),
    ['p1', 'p2', 'p3'],
  );

  const clampedHigh = insertPostAtIndex([p1], p3, 99);
  assert.equal(clampedHigh.inserted, true);
  assert.deepEqual(
    clampedHigh.items.map((item) => item.id),
    ['p1', 'p3'],
  );

  const clampedLow = insertPostAtIndex([p2], p1, -5);
  assert.equal(clampedLow.inserted, true);
  assert.deepEqual(
    clampedLow.items.map((item) => item.id),
    ['p1', 'p2'],
  );

  const updatedP2 = makePost({ id: 'p2', bookmarksCount: 5 });
  const deduped = insertPostAtIndex([p1, p2, p3], updatedP2, 0);
  assert.equal(deduped.inserted, false);
  assert.equal(deduped.items.length, 3);
  assert.equal(deduped.items[1]?.bookmarksCount, 5);
});

test('toast message formatters reflect collection membership presence', () => {
  assert.equal(formatUnbookmarkToastMessage([]), '已取消收藏');
  assert.equal(
    formatUnbookmarkToastMessage(['col-1']),
    '已取消收藏，并移出所属收藏夹',
  );
  assert.equal(formatRestoreBookmarkToastMessage([]), '已恢复收藏');
  assert.equal(
    formatRestoreBookmarkToastMessage(['col-1', 'col-2']),
    '已恢复收藏与收藏夹归属',
  );
});

test('shouldRestorePostIntoCollectionFilter: matches all, uncategorized, and specific collections', () => {
  assert.equal(shouldRestorePostIntoCollectionFilter('', []), true);
  assert.equal(shouldRestorePostIntoCollectionFilter('', ['col-1']), true);
  assert.equal(
    shouldRestorePostIntoCollectionFilter('uncategorized', []),
    true,
  );
  assert.equal(
    shouldRestorePostIntoCollectionFilter('uncategorized', ['col-1']),
    false,
  );
  assert.equal(
    shouldRestorePostIntoCollectionFilter('col-1', ['col-1', 'col-2']),
    true,
  );
  assert.equal(
    shouldRestorePostIntoCollectionFilter('col-3', ['col-1']),
    false,
  );
});

test('createUndoUnbookmarkHandler: restores post and multiple collections at original index', async () => {
  const p1 = makePost({ id: 'p1' });
  const p2 = makePost({ id: 'p2', bookmarksCount: 3 });
  const p3 = makePost({ id: 'p3' });
  let list = [p1, p3];
  const collectionIdsByPost: Record<string, string[]> = {};
  const calls: Array<{ postId: string; options?: ToggleBookmarkOptions }> = [];
  const errors: string[] = [];

  const inFlightIds = new Set<string>();
  const handleUndo = createUndoUnbookmarkHandler({
    postId: 'p2',
    removedCollectionIds: ['col-design', 'col-read-later'],
    inFlightIds,
    restoreBookmark: async (postId, options) => {
      calls.push({ postId, options });
      return {
        ok: true,
        bookmarked: true,
        bookmarksCount: 3,
        restoredCollectionIds: ['col-design', 'col-read-later'],
      };
    },
    onRestored: (res, restoredIds) => {
      list = insertPostAtIndex(
        list,
        { ...p2, bookmarkedByMe: true, bookmarksCount: res.bookmarksCount },
        1,
      ).items;
      collectionIdsByPost.p2 = restoredIds;
    },
    onError: (msg) => errors.push(msg),
  });

  await handleUndo();

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], {
    postId: 'p2',
    options: { restoreCollectionIds: ['col-design', 'col-read-later'] },
  });
  assert.deepEqual(
    list.map((item) => item.id),
    ['p1', 'p2', 'p3'],
  );
  assert.deepEqual(collectionIdsByPost.p2, ['col-design', 'col-read-later']);
  assert.deepEqual(errors, []);
  assert.equal(inFlightIds.size, 0);
});

test('createUndoUnbookmarkHandler: prevents concurrent re-entry while undo request is in flight', async () => {
  let resolveRequest: ((value: ToggleBookmarkResponse) => void) | null = null;
  let requestCount = 0;
  let restoredCount = 0;
  const inFlightIds = new Set<string>();

  const handleUndo = createUndoUnbookmarkHandler({
    postId: 'p-reentry',
    removedCollectionIds: ['col-1'],
    inFlightIds,
    restoreBookmark: async () => {
      requestCount += 1;
      return new Promise<ToggleBookmarkResponse>((resolve) => {
        resolveRequest = resolve;
      });
    },
    onRestored: () => {
      restoredCount += 1;
    },
    onError: () => {
      assert.fail('should not error on valid restore');
    },
  });

  const first = handleUndo();
  const second = handleUndo();
  const third = handleUndo();

  assert.equal(requestCount, 1);
  assert.equal(inFlightIds.has('p-reentry'), true);

  resolveRequest?.({
    ok: true,
    bookmarked: true,
    bookmarksCount: 2,
    restoredCollectionIds: ['col-1'],
  });
  await Promise.all([first, second, third]);

  assert.equal(requestCount, 1);
  assert.equal(restoredCount, 1);
  assert.equal(inFlightIds.size, 0);
});

test('createUndoUnbookmarkHandler: surfaces clear error toast when post was deleted or network fails', async () => {
  const inFlightIds = new Set<string>();
  const errors: string[] = [];
  let restoredCalled = false;

  const handleDeletedUndo = createUndoUnbookmarkHandler({
    postId: 'p-deleted',
    removedCollectionIds: ['col-1'],
    inFlightIds,
    restoreBookmark: async () => {
      throw new ApiError(404, '帖子不存在');
    },
    onRestored: () => {
      restoredCalled = true;
    },
    onError: (msg) => errors.push(msg),
  });

  await handleDeletedUndo();
  assert.equal(restoredCalled, false);
  assert.deepEqual(errors, ['帖子不存在']);
  assert.equal(inFlightIds.size, 0);

  const handleNetworkErrorUndo = createUndoUnbookmarkHandler({
    postId: 'p-network',
    removedCollectionIds: [],
    inFlightIds,
    restoreBookmark: async () => {
      throw new Error('network down');
    },
    onRestored: () => {
      restoredCalled = true;
    },
    onError: (msg) => errors.push(msg),
  });

  await handleNetworkErrorUndo();
  assert.equal(restoredCalled, false);
  assert.deepEqual(errors, ['帖子不存在', '恢复收藏失败，请稍后重试']);
  assert.equal(inFlightIds.size, 0);

  // Unauthorized errors are silently delegated to global auth flow
  const handleUnauthUndo = createUndoUnbookmarkHandler({
    postId: 'p-unauth',
    removedCollectionIds: [],
    inFlightIds,
    restoreBookmark: async () => {
      throw new ApiError(401, '请先登录');
    },
    onRestored: () => {
      restoredCalled = true;
    },
    onError: (msg) => errors.push(msg),
  });

  await handleUnauthUndo();
  assert.deepEqual(errors, ['帖子不存在', '恢复收藏失败，请稍后重试']);
});
