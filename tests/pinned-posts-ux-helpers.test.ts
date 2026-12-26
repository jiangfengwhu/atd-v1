import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PostItem } from '../client/src/lib/api';
import {
  applyPostSyncToList,
  sortProfilePostsWithPinned,
} from '../client/src/lib/postSync';
import {
  formatPinActionLabel,
  formatPinnedBadgeLabel,
  formatPinnedQuotaFullMessage,
  formatPinReorderAnnouncement,
  isPinnedQuotaFull,
  MAX_PINNED_POSTS,
} from '../shared/pinned-posts';

function makePost(overrides: Partial<PostItem> & { id: string }): PostItem {
  return {
    content: `Post ${overrides.id}`,
    imageUrl: '',
    createdAt: '2026-06-01T00:00:00.000Z',
    updatedAt: '2026-06-01T00:00:00.000Z',
    author: {
      id: 'user-1',
      nickname: 'Alice',
      avatarSeed: 'seed-1',
      avatarUrl: '',
    },
    likesCount: 0,
    likedByMe: false,
    bookmarksCount: 0,
    bookmarkedByMe: false,
    commentsCount: 0,
    sharesCount: 0,
    repostsCount: 0,
    quotesCount: 0,
    repostedByMe: false,
    viewsCount: 0,
    tags: [],
    mentions: [],
    ...overrides,
  };
}

describe('shared/pinned-posts helpers & optimistic reorder rollback', () => {
  it('enforces MAX_PINNED_POSTS = 5 and formats quota states accurately', () => {
    assert.equal(MAX_PINNED_POSTS, 5);
    assert.equal(isPinnedQuotaFull(undefined), false);
    assert.equal(isPinnedQuotaFull(0), false);
    assert.equal(isPinnedQuotaFull(4), false);
    assert.equal(isPinnedQuotaFull(5), true);
    assert.equal(isPinnedQuotaFull(6), true);

    assert.equal(
      formatPinnedQuotaFullMessage(),
      '最多只能置顶 5 条动态，请先取消一条已有置顶',
    );
    assert.equal(
      formatPinActionLabel({ isPinned: true, pinnedCount: 5 }),
      '取消置顶',
    );
    assert.equal(
      formatPinActionLabel({ isPinned: false, pinnedCount: undefined }),
      '置顶到主页',
    );
    assert.equal(
      formatPinActionLabel({ isPinned: false, pinnedCount: 3 }),
      '置顶到主页（3/5）',
    );
    assert.equal(
      formatPinActionLabel({ isPinned: false, pinnedCount: 5 }),
      '置顶已满（5/5）',
    );
  });

  it('formats pinned badge index labels and aria-live announcements', () => {
    assert.equal(formatPinnedBadgeLabel(undefined, undefined), '已置顶');
    assert.equal(formatPinnedBadgeLabel(0, 1), '已置顶 1/1');
    assert.equal(formatPinnedBadgeLabel(2, 5), '已置顶 3/5');
    assert.equal(
      formatPinReorderAnnouncement(0, 3),
      '已移至第 1 位，共 3 条置顶',
    );
    assert.equal(
      formatPinReorderAnnouncement(4, 5),
      '已移至第 5 位，共 5 条置顶',
    );
  });

  it('supports optimistic pin reordering and atomic rollback on failure', () => {
    const initialPosts: PostItem[] = [
      makePost({
        id: 'p1',
        isPinned: true,
        pinOrder: 0,
        createdAt: '2026-06-01T00:01:00.000Z',
      }),
      makePost({
        id: 'p2',
        isPinned: true,
        pinOrder: 1,
        createdAt: '2026-06-01T00:02:00.000Z',
      }),
      makePost({
        id: 'p3',
        isPinned: true,
        pinOrder: 2,
        createdAt: '2026-06-01T00:03:00.000Z',
      }),
      makePost({
        id: 'regular-new',
        isPinned: false,
        pinOrder: null,
        createdAt: '2026-06-01T00:10:00.000Z',
      }),
    ];

    const prevPinnedIds = ['p1', 'p2', 'p3'];
    const optimisticOrder = ['p1', 'p3', 'p2'];

    const afterOptimistic = sortProfilePostsWithPinned(
      applyPostSyncToList(
        initialPosts,
        'p3',
        { isPinned: true },
        {
          authorId: 'user-1',
          pinnedPostIds: optimisticOrder,
          pinnedPostId: optimisticOrder[0],
        },
      ),
    );

    assert.deepEqual(
      afterOptimistic.map((p) => p.id),
      ['p1', 'p3', 'p2', 'regular-new'],
    );
    assert.deepEqual(
      afterOptimistic.slice(0, 3).map((p) => p.pinOrder),
      [0, 1, 2],
    );

    const afterRollback = sortProfilePostsWithPinned(
      applyPostSyncToList(
        afterOptimistic,
        'p3',
        { isPinned: true },
        {
          authorId: 'user-1',
          pinnedPostIds: prevPinnedIds,
          pinnedPostId: prevPinnedIds[0],
        },
      ),
    );

    assert.deepEqual(
      afterRollback.map((p) => p.id),
      ['p1', 'p2', 'p3', 'regular-new'],
    );
    assert.deepEqual(
      afterRollback.slice(0, 3).map((p) => p.pinOrder),
      [0, 1, 2],
    );
  });
});
