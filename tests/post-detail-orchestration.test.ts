import assert from 'node:assert/strict';
import test from 'node:test';
import type { PostItem } from '@/lib/api';
import {
  getAdminSessionCacheKey,
  loadRelatedPostsParallel,
  mergeRelatedPosts,
  shouldRefreshDiscoverForPostUpdate,
} from '@/lib/postDetailOrchestration';

function makePost(overrides: Partial<PostItem> & { id: string }): PostItem {
  const { id, content, tags, author, ...rest } = overrides;
  return {
    id,
    content: content ?? `Post ${id}`,
    imageUrl: '',
    images: [],
    tags: tags ?? [],
    mentions: [],
    createdAt: '2026-12-23T00:00:00.000Z',
    updatedAt: '2026-12-23T00:00:00.000Z',
    editedAt: null,
    replyPolicy: 'everyone',
    canReply: true,
    viewsCount: 0,
    likesCount: 0,
    bookmarksCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    repostsCount: 0,
    quotesCount: 0,
    likedByMe: false,
    bookmarkedByMe: false,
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

test('shouldRefreshDiscoverForPostUpdate: only structural content edits refresh discover', () => {
  assert.equal(shouldRefreshDiscoverForPostUpdate({ kind: 'view' }), false);
  assert.equal(
    shouldRefreshDiscoverForPostUpdate({ kind: 'engagement' }),
    false,
  );
  assert.equal(shouldRefreshDiscoverForPostUpdate(undefined), false);
  assert.equal(shouldRefreshDiscoverForPostUpdate({ kind: 'content' }), true);
});

test('getAdminSessionCacheKey: returns null for guests and unique key per user+revision', () => {
  assert.equal(getAdminSessionCacheKey(null, 0), null);
  assert.equal(getAdminSessionCacheKey(undefined, 0), null);
  assert.equal(getAdminSessionCacheKey('', 0), null);
  assert.equal(getAdminSessionCacheKey('user-1', 0), 'user-1:0');
  assert.equal(getAdminSessionCacheKey('user-1', 1), 'user-1:1');
  assert.equal(getAdminSessionCacheKey('user-2', 1), 'user-2:1');
});

test('mergeRelatedPosts: keeps tag-only results and heading when >= 3 same-tag posts exist', () => {
  const result = mergeRelatedPosts({
    loadedPostId: 'p0',
    loadedAuthorNickname: 'Alice',
    loadedPrimaryTag: '前端',
    tagPosts: [
      makePost({ id: 'p0', tags: ['前端'] }),
      makePost({ id: 't1', tags: ['前端'] }),
      makePost({ id: 't2', tags: ['前端'] }),
      makePost({ id: 't3', tags: ['前端'] }),
    ],
    authorPosts: [
      makePost({ id: 'a1', tags: ['后端'] }),
      makePost({ id: 'a2', tags: ['架构'] }),
    ],
  });

  assert.deepEqual(
    result.posts.map((p) => p.id),
    ['t1', 't2', 't3'],
  );
  assert.equal(result.label, '#前端 相关动态');
});

test('mergeRelatedPosts: supplements with deduplicated author posts up to 4 when < 3 tag posts', () => {
  const result = mergeRelatedPosts({
    loadedPostId: 'p0',
    loadedAuthorNickname: 'Alice',
    loadedPrimaryTag: '前端',
    tagPosts: [
      makePost({ id: 'p0', tags: ['前端'] }),
      makePost({ id: 't1', tags: ['前端'] }),
    ],
    authorPosts: [
      makePost({ id: 'p0', tags: ['前端'] }),
      makePost({ id: 't1', tags: ['前端'] }),
      makePost({ id: 'a1', tags: ['工程化'] }),
      makePost({ id: 'a2', tags: ['工程化'] }),
      makePost({ id: 'a3', tags: ['工程化'] }),
      makePost({ id: 'a4', tags: ['工程化'] }),
    ],
  });

  assert.deepEqual(
    result.posts.map((p) => p.id),
    ['t1', 'a1', 'a2', 'a3'],
  );
  assert.equal(result.label, '#前端 与作者相关动态');
});

test('mergeRelatedPosts: falls back to author heading when tag has 0 other posts', () => {
  const result = mergeRelatedPosts({
    loadedPostId: 'p0',
    loadedAuthorNickname: 'Alice',
    loadedPrimaryTag: '冷门话题',
    tagPosts: [makePost({ id: 'p0', tags: ['冷门话题'] })],
    authorPosts: [
      makePost({ id: 'a1', tags: ['其他'] }),
      makePost({ id: 'a2', tags: ['其他'] }),
    ],
  });

  assert.deepEqual(
    result.posts.map((p) => p.id),
    ['a1', 'a2'],
  );
  assert.equal(result.label, 'Alice 的更多动态');
});

test('loadRelatedPostsParallel: launches tag and author fetches concurrently before either resolves', async () => {
  let resolveTag!: (posts: PostItem[] | null) => void;
  let resolveAuthor!: (posts: PostItem[] | null) => void;
  let tagCalls = 0;
  let authorCalls = 0;

  const promise = loadRelatedPostsParallel({
    loadedPostId: 'p0',
    loadedAuthorId: 'author-1',
    loadedAuthorNickname: 'Alice',
    loadedPrimaryTag: '性能',
    fetchTagPosts: () => {
      tagCalls += 1;
      return new Promise((resolve) => {
        resolveTag = resolve;
      });
    },
    fetchAuthorPosts: () => {
      authorCalls += 1;
      return new Promise((resolve) => {
        resolveAuthor = resolve;
      });
    },
  });

  // Both requests must have been dispatched immediately in parallel
  assert.equal(tagCalls, 1);
  assert.equal(authorCalls, 1);

  resolveAuthor([
    makePost({ id: 'a1', tags: ['工具'] }),
    makePost({ id: 'a2', tags: ['工具'] }),
  ]);
  resolveTag([
    makePost({ id: 'p0', tags: ['性能'] }),
    makePost({ id: 't1', tags: ['性能'] }),
  ]);

  const merged = await promise;
  assert.deepEqual(
    merged.posts.map((p) => p.id),
    ['t1', 'a1', 'a2'],
  );
  assert.equal(merged.label, '#性能 与作者相关动态');
});

test('loadRelatedPostsParallel: skips tag fetch when post has no primary tag', async () => {
  let tagCalls = 0;
  let authorCalls = 0;

  const merged = await loadRelatedPostsParallel({
    loadedPostId: 'p0',
    loadedAuthorId: 'author-1',
    loadedAuthorNickname: 'Alice',
    loadedPrimaryTag: null,
    fetchTagPosts: async () => {
      tagCalls += 1;
      return [];
    },
    fetchAuthorPosts: async () => {
      authorCalls += 1;
      return [makePost({ id: 'a1' }), makePost({ id: 'a2' })];
    },
  });

  assert.equal(tagCalls, 0);
  assert.equal(authorCalls, 1);
  assert.deepEqual(
    merged.posts.map((p) => p.id),
    ['a1', 'a2'],
  );
  assert.equal(merged.label, 'Alice 的更多动态');
});
