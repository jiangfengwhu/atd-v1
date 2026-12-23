import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyOptimisticToggleInList,
  applyOptimisticToggleOnPost,
  computeOptimisticPostToggle,
} from '@/hooks/usePostActions';
import type { PostItem } from '@/lib/api';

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

test('computeOptimisticPostToggle: toggles like on/off and clamps count at 0', () => {
  const unliked = makePost({ id: 'p1', likedByMe: false, likesCount: 3 });
  const likeTransition = computeOptimisticPostToggle(unliked, 'like');
  assert.equal(likeTransition.nextActive, true);
  assert.equal(likeTransition.delta, 1);
  assert.deepEqual(likeTransition.optimisticPatch, {
    likedByMe: true,
    likesCount: 4,
  });
  assert.deepEqual(likeTransition.rollbackPatch, {
    likedByMe: false,
    likesCount: 3,
  });

  const likedZero = makePost({ id: 'p2', likedByMe: true, likesCount: 0 });
  const unlikeTransition = computeOptimisticPostToggle(likedZero, 'like');
  assert.equal(unlikeTransition.nextActive, false);
  assert.equal(unlikeTransition.delta, -1);
  assert.deepEqual(unlikeTransition.optimisticPatch, {
    likedByMe: false,
    likesCount: 0,
  });
  assert.deepEqual(unlikeTransition.rollbackPatch, {
    likedByMe: true,
    likesCount: 0,
  });
});

test('computeOptimisticPostToggle: toggles bookmark on/off and clamps count at 0', () => {
  const unbookmarked = makePost({
    id: 'p1',
    bookmarkedByMe: false,
    bookmarksCount: 1,
  });
  const bookmarkTransition = computeOptimisticPostToggle(
    unbookmarked,
    'bookmark',
  );
  assert.equal(bookmarkTransition.nextActive, true);
  assert.equal(bookmarkTransition.delta, 1);
  assert.deepEqual(bookmarkTransition.optimisticPatch, {
    bookmarkedByMe: true,
    bookmarksCount: 2,
  });
  assert.deepEqual(bookmarkTransition.rollbackPatch, {
    bookmarkedByMe: false,
    bookmarksCount: 1,
  });

  const bookmarkedZero = makePost({
    id: 'p2',
    bookmarkedByMe: true,
    bookmarksCount: 0,
  });
  const unbookmarkTransition = computeOptimisticPostToggle(
    bookmarkedZero,
    'bookmark',
  );
  assert.equal(unbookmarkTransition.nextActive, false);
  assert.equal(unbookmarkTransition.delta, -1);
  assert.deepEqual(unbookmarkTransition.optimisticPatch, {
    bookmarkedByMe: false,
    bookmarksCount: 0,
  });
  assert.deepEqual(unbookmarkTransition.rollbackPatch, {
    bookmarkedByMe: true,
    bookmarksCount: 0,
  });
});

test('computeOptimisticPostToggle: toggles repost using currentlyReposted and handles zero/missing counts', () => {
  const postWithMissingRepostFields = makePost({
    id: 'p1',
    repostedByMe: undefined,
    repostsCount: undefined,
  });
  const repostTransition = computeOptimisticPostToggle(
    postWithMissingRepostFields,
    'repost',
    false,
  );
  assert.equal(repostTransition.nextActive, true);
  assert.equal(repostTransition.delta, 1);
  assert.deepEqual(repostTransition.optimisticPatch, {
    repostedByMe: true,
    repostsCount: 1,
  });
  assert.deepEqual(repostTransition.rollbackPatch, {
    repostedByMe: false,
    repostsCount: 0,
  });

  const repostedZero = makePost({
    id: 'p2',
    repostedByMe: true,
    repostsCount: 0,
  });
  const unrepostTransition = computeOptimisticPostToggle(
    repostedZero,
    'repost',
    true,
  );
  assert.equal(unrepostTransition.nextActive, false);
  assert.equal(unrepostTransition.delta, -1);
  assert.deepEqual(unrepostTransition.optimisticPatch, {
    repostedByMe: false,
    repostsCount: 0,
  });
  assert.deepEqual(unrepostTransition.rollbackPatch, {
    repostedByMe: true,
    repostsCount: 0,
  });
});

test('applyOptimisticToggleInList: patches matching item and rolls back cleanly without affecting siblings', () => {
  let posts = [
    makePost({ id: 'p1', likedByMe: false, likesCount: 2 }),
    makePost({ id: 'p2', likedByMe: true, likesCount: 5 }),
  ];
  const setPosts = (updater: (prev: PostItem[]) => PostItem[]) => {
    posts = updater(posts);
  };

  const result = applyOptimisticToggleInList(posts, setPosts, 'p1', 'like');
  assert.ok(result);
  assert.equal(result.transition.delta, 1);
  assert.equal(posts[0].likedByMe, true);
  assert.equal(posts[0].likesCount, 3);
  assert.equal(posts[1].likedByMe, true);
  assert.equal(posts[1].likesCount, 5);

  result.rollback();
  assert.equal(posts[0].likedByMe, false);
  assert.equal(posts[0].likesCount, 2);
  assert.equal(posts[1].likedByMe, true);
  assert.equal(posts[1].likesCount, 5);
});

test('applyOptimisticToggleInList: returns undefined and skips setPosts when target is absent', () => {
  const posts = [makePost({ id: 'p1' })];
  let setCalls = 0;
  const result = applyOptimisticToggleInList(
    posts,
    () => {
      setCalls += 1;
    },
    'missing',
    'bookmark',
  );
  assert.equal(result, undefined);
  assert.equal(setCalls, 0);
});

test('applyOptimisticToggleOnPost: patches matching post, rolls back, and guards against post switch', () => {
  let post: PostItem | null = makePost({
    id: 'p1',
    repostedByMe: false,
    repostsCount: 1,
  });
  const setPost = (updater: (prev: PostItem | null) => PostItem | null) => {
    post = updater(post);
  };

  const result = applyOptimisticToggleOnPost(
    post,
    setPost,
    'p1',
    'repost',
    false,
  );
  assert.ok(result);
  assert.equal(post?.repostedByMe, true);
  assert.equal(post?.repostsCount, 2);

  result.rollback();
  assert.equal(post?.repostedByMe, false);
  assert.equal(post?.repostsCount, 1);

  // If post navigated away before rollback, rollback must not mutate the new post
  const secondResult = applyOptimisticToggleOnPost(
    post,
    setPost,
    'p1',
    'bookmark',
  );
  assert.ok(secondResult);
  assert.equal(post?.bookmarkedByMe, true);
  post = makePost({ id: 'p2', bookmarkedByMe: true, bookmarksCount: 9 });
  secondResult.rollback();
  assert.equal(post.id, 'p2');
  assert.equal(post.bookmarkedByMe, true);
  assert.equal(post.bookmarksCount, 9);
});

test('applyOptimisticToggleOnPost: returns undefined and skips setPost when post is null or id differs', () => {
  let setCalls = 0;
  const setPost = () => {
    setCalls += 1;
  };
  assert.equal(
    applyOptimisticToggleOnPost(null, setPost, 'p1', 'like'),
    undefined,
  );
  assert.equal(
    applyOptimisticToggleOnPost(makePost({ id: 'p2' }), setPost, 'p1', 'like'),
    undefined,
  );
  assert.equal(setCalls, 0);
});
