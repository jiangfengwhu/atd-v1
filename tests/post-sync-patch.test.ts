import assert from 'node:assert/strict';
import test from 'node:test';
import type { PollSummary, PostItem } from '../client/src/lib/api';
import {
  applyPostSyncToList,
  type PostSyncPatch,
  sortProfilePostsWithPinned,
} from '../client/src/lib/postSync';

function makePost(overrides: Partial<PostItem> & { id: string }): PostItem {
  const { id, author, ...rest } = overrides;
  return {
    id,
    content: rest.content ?? `Post ${id}`,
    imageUrl: rest.imageUrl ?? '',
    images: rest.images ?? [],
    tags: rest.tags ?? [],
    mentions: rest.mentions ?? [],
    createdAt: rest.createdAt ?? '2026-12-23T00:00:00.000Z',
    updatedAt: rest.updatedAt ?? '2026-12-23T00:00:00.000Z',
    editedAt: rest.editedAt ?? null,
    replyPolicy: rest.replyPolicy ?? 'everyone',
    canReply: rest.canReply ?? true,
    viewsCount: rest.viewsCount ?? 0,
    likesCount: rest.likesCount ?? 0,
    bookmarksCount: rest.bookmarksCount ?? 0,
    commentsCount: rest.commentsCount ?? 0,
    sharesCount: rest.sharesCount ?? 0,
    repostsCount: rest.repostsCount ?? 0,
    quotesCount: rest.quotesCount ?? 0,
    likedByMe: rest.likedByMe ?? false,
    bookmarkedByMe: rest.bookmarkedByMe ?? false,
    repostedByMe: rest.repostedByMe ?? false,
    quotedPost: rest.quotedPost ?? null,
    isPinned: rest.isPinned ?? false,
    contentWarning: rest.contentWarning,
    isSensitive: rest.isSensitive ?? false,
    poll: rest.poll ?? null,
    repostedBy: rest.repostedBy,
    author: {
      id: author?.id ?? 'author-alice',
      nickname: author?.nickname ?? 'Alice',
      avatarSeed: author?.avatarSeed ?? 'seed-alice',
      avatarUrl: author?.avatarUrl ?? '',
      isOfficial: author?.isOfficial ?? false,
    },
  };
}

function makePoll(overrides: Partial<PollSummary> = {}): PollSummary {
  return {
    id: overrides.id ?? 'poll-1',
    multiple: overrides.multiple ?? false,
    expiresAt: overrides.expiresAt ?? '2026-12-25T00:00:00.000Z',
    expired: overrides.expired ?? false,
    votesCount: overrides.votesCount ?? 0,
    votersCount: overrides.votersCount ?? 0,
    voted: overrides.voted ?? false,
    ownOptionIds: overrides.ownOptionIds ?? [],
    options: overrides.options ?? [
      { id: 'opt-1', position: 0, label: 'Option A', votesCount: 0 },
      { id: 'opt-2', position: 1, label: 'Option B', votesCount: 0 },
    ],
  };
}

test('applyPostSyncToList: syncs poll vote results and preserves untouched post references', () => {
  const initialPoll = makePoll();
  const votedPoll = makePoll({
    votesCount: 1,
    votersCount: 1,
    voted: true,
    ownOptionIds: ['opt-1'],
    options: [
      { id: 'opt-1', position: 0, label: 'Option A', votesCount: 1 },
      { id: 'opt-2', position: 1, label: 'Option B', votesCount: 0 },
    ],
  });

  const post1 = makePost({ id: 'post-1', poll: initialPoll });
  const post2 = makePost({ id: 'post-2' });
  const list = [post1, post2];

  const next = applyPostSyncToList(list, 'post-1', { poll: votedPoll });
  assert.notEqual(next, list);
  assert.equal(next[0].poll?.voted, true);
  assert.equal(next[0].poll?.votesCount, 1);
  assert.deepEqual(next[0].poll?.ownOptionIds, ['opt-1']);
  assert.equal(next[1], post2);

  // Idempotent when re-applying the same poll object
  const repeat = applyPostSyncToList(next, 'post-1', { poll: votedPoll });
  assert.equal(repeat, next);
});

test('applyPostSyncToList: enforces author-level pin exclusivity without affecting other authors', () => {
  const aliceOldPinned = makePost({
    id: 'alice-1',
    isPinned: true,
    createdAt: '2026-12-23T01:00:00.000Z',
    author: {
      id: 'alice',
      nickname: 'Alice',
      avatarSeed: 'a',
      avatarUrl: '',
      isOfficial: false,
    },
  });
  const aliceNewTarget = makePost({
    id: 'alice-2',
    isPinned: false,
    createdAt: '2026-12-23T02:00:00.000Z',
    author: {
      id: 'alice',
      nickname: 'Alice',
      avatarSeed: 'a',
      avatarUrl: '',
      isOfficial: false,
    },
  });
  const bobPinned = makePost({
    id: 'bob-1',
    isPinned: true,
    createdAt: '2026-12-23T03:00:00.000Z',
    author: {
      id: 'bob',
      nickname: 'Bob',
      avatarSeed: 'b',
      avatarUrl: '',
      isOfficial: false,
    },
  });

  const list = [aliceOldPinned, aliceNewTarget, bobPinned];

  // Alice switches pin to alice-2
  const pinnedNext = applyPostSyncToList(
    list,
    'alice-2',
    { isPinned: true },
    { authorId: 'alice', pinnedPostId: 'alice-2' },
  );
  assert.equal(pinnedNext[0].isPinned, false);
  assert.equal(pinnedNext[1].isPinned, true);
  assert.equal(pinnedNext[2], bobPinned);
  assert.equal(pinnedNext[2].isPinned, true);

  // Alice unpins alice-2
  const unpinnedNext = applyPostSyncToList(
    pinnedNext,
    'alice-2',
    { isPinned: false },
    { authorId: 'alice', pinnedPostId: null },
  );
  assert.equal(unpinnedNext[0].isPinned, false);
  assert.equal(unpinnedNext[1].isPinned, false);
  assert.equal(unpinnedNext[2].isPinned, true);
});

test('applyPostSyncToList: clears old pinned post even when newly pinned post is absent from current list', () => {
  const aliceOldPinned = makePost({
    id: 'alice-old',
    isPinned: true,
    author: {
      id: 'alice',
      nickname: 'Alice',
      avatarSeed: 'a',
      avatarUrl: '',
      isOfficial: false,
    },
  });
  const list = [aliceOldPinned];

  const next = applyPostSyncToList(
    list,
    'alice-not-in-feed',
    { isPinned: true },
    { authorId: 'alice', pinnedPostId: 'alice-not-in-feed' },
  );
  assert.equal(next[0].isPinned, false);
});

test('applyPostSyncToList: syncs contentWarning and isSensitive patches including clearing warning', () => {
  const post = makePost({
    id: 'cw-post',
    content: 'Original body',
    contentWarning: undefined,
    isSensitive: false,
  });
  const list = [post];

  const addCwPatch: PostSyncPatch = {
    contentWarning: '剧透预警',
    isSensitive: true,
  };
  const withCw = applyPostSyncToList(list, 'cw-post', addCwPatch);
  assert.equal(withCw[0].contentWarning, '剧透预警');
  assert.equal(withCw[0].isSensitive, true);

  const clearCwPatch: PostSyncPatch = {
    contentWarning: '',
    isSensitive: false,
  };
  const cleared = applyPostSyncToList(withCw, 'cw-post', clearCwPatch);
  assert.equal(cleared[0].contentWarning, '');
  assert.equal(cleared[0].isSensitive, false);
});

test('applyPostSyncToList: syncs hideLinkPreview and primaryPreviewUrl patches across views', () => {
  const post = makePost({
    id: 'link-post',
    content: '查看 https://example.com/blog',
    primaryPreviewUrl: 'https://example.com/blog',
    hideLinkPreview: false,
  });

  const hidden = applyPostSyncToList([post], 'link-post', {
    hideLinkPreview: true,
    primaryPreviewUrl: undefined,
  });
  assert.equal(hidden[0].hideLinkPreview, true);
  assert.equal(hidden[0].primaryPreviewUrl, undefined);

  const restored = applyPostSyncToList(hidden, 'link-post', {
    hideLinkPreview: false,
    primaryPreviewUrl: 'https://example.com/blog',
  });
  assert.equal(restored[0].hideLinkPreview, false);
  assert.equal(restored[0].primaryPreviewUrl, 'https://example.com/blog');
});

test('sortProfilePostsWithPinned: places pinned post first and restores chronological order on unpin', () => {
  const oldest = makePost({
    id: 'p-1',
    createdAt: '2026-12-23T01:00:00.000Z',
    isPinned: false,
  });
  const middle = makePost({
    id: 'p-2',
    createdAt: '2026-12-23T02:00:00.000Z',
    isPinned: false,
  });
  const newest = makePost({
    id: 'p-3',
    createdAt: '2026-12-23T03:00:00.000Z',
    isPinned: false,
  });

  const chronological = [newest, middle, oldest];
  // Already sorted -> returns original reference
  assert.equal(sortProfilePostsWithPinned(chronological), chronological);

  // Pin oldest -> moves to index 0
  const withPinned = applyPostSyncToList(
    chronological,
    'p-1',
    { isPinned: true },
    { authorId: 'author-alice', pinnedPostId: 'p-1' },
  );
  const sortedPinned = sortProfilePostsWithPinned(withPinned);
  assert.deepEqual(
    sortedPinned.map((p) => p.id),
    ['p-1', 'p-3', 'p-2'],
  );

  // Unpin oldest -> returns to chronological order
  const withUnpinned = applyPostSyncToList(
    sortedPinned,
    'p-1',
    { isPinned: false },
    { authorId: 'author-alice', pinnedPostId: null },
  );
  const sortedUnpinned = sortProfilePostsWithPinned(withUnpinned);
  assert.deepEqual(
    sortedUnpinned.map((p) => p.id),
    ['p-3', 'p-2', 'p-1'],
  );
});

test('applyPostSyncToList and sortProfilePostsWithPinned: support multiple pinned posts and custom pinOrder', () => {
  const oldest = makePost({
    id: 'p-1',
    createdAt: '2026-12-23T01:00:00.000Z',
    isPinned: false,
  });
  const middle = makePost({
    id: 'p-2',
    createdAt: '2026-12-23T02:00:00.000Z',
    isPinned: false,
  });
  const newest = makePost({
    id: 'p-3',
    createdAt: '2026-12-23T03:00:00.000Z',
    isPinned: false,
  });
  const otherAuthor = makePost({
    id: 'bob-1',
    createdAt: '2026-12-23T04:00:00.000Z',
    isPinned: true,
    pinOrder: 0,
    author: {
      id: 'author-bob',
      nickname: 'Bob',
      avatarSeed: 'seed-bob',
      avatarUrl: '',
      isOfficial: false,
    },
  });

  const list = [newest, middle, oldest, otherAuthor];

  // Pin p-1 then p-2 (order: [p-1, p-2])
  const withTwoPinned = applyPostSyncToList(
    list,
    'p-2',
    { isPinned: true },
    {
      authorId: 'author-alice',
      pinnedPostIds: ['p-1', 'p-2'],
      pinnedPostId: 'p-1',
    },
  );
  assert.equal(withTwoPinned[0].isPinned, false);
  assert.equal(withTwoPinned[1].isPinned, true);
  assert.equal(withTwoPinned[1].pinOrder, 1);
  assert.equal(withTwoPinned[2].isPinned, true);
  assert.equal(withTwoPinned[2].pinOrder, 0);
  // Other author untouched
  assert.equal(withTwoPinned[3], otherAuthor);

  const sortedProfile = sortProfilePostsWithPinned(withTwoPinned.slice(0, 3));
  assert.deepEqual(
    sortedProfile.map((p) => p.id),
    ['p-1', 'p-2', 'p-3'],
  );

  // Reorder to [p-2, p-1]
  const reordered = applyPostSyncToList(
    sortedProfile,
    'p-2',
    { isPinned: true },
    {
      authorId: 'author-alice',
      pinnedPostIds: ['p-2', 'p-1'],
      pinnedPostId: 'p-2',
    },
  );
  const sortedReordered = sortProfilePostsWithPinned(reordered);
  assert.deepEqual(
    sortedReordered.map((p) => p.id),
    ['p-2', 'p-1', 'p-3'],
  );
  assert.equal(sortedReordered[0].pinOrder, 0);
  assert.equal(sortedReordered[1].pinOrder, 1);

  // Unpin p-2 only -> p-1 stays pinned at pinOrder 0
  const afterUnpinOne = applyPostSyncToList(
    sortedReordered,
    'p-2',
    { isPinned: false },
    {
      authorId: 'author-alice',
      pinnedPostIds: ['p-1'],
      pinnedPostId: 'p-1',
    },
  );
  const sortedAfterUnpinOne = sortProfilePostsWithPinned(afterUnpinOne);
  assert.deepEqual(
    sortedAfterUnpinOne.map((p) => p.id),
    ['p-1', 'p-3', 'p-2'],
  );
  assert.equal(sortedAfterUnpinOne[0].isPinned, true);
  assert.equal(sortedAfterUnpinOne[0].pinOrder, 0);
  assert.equal(sortedAfterUnpinOne[2].isPinned, false);
  assert.equal(sortedAfterUnpinOne[2].pinOrder, null);
});

test('applyPostSyncToList: syncs replyPolicy and composable replyRules updates immediately', () => {
  const post = makePost({
    id: 'reply-rules-post',
    replyPolicy: 'everyone',
    replyRules: null,
  });

  const nextRules = [
    { type: 'followers' as const },
    {
      type: 'list' as const,
      listId: 'list-core',
      listName: '核心列表',
      listPrivate: true,
    },
  ];
  const updated = applyPostSyncToList([post], 'reply-rules-post', {
    replyPolicy: 'following',
    replyRules: nextRules,
  });
  assert.equal(updated[0].replyPolicy, 'following');
  assert.deepEqual(updated[0].replyRules, nextRules);

  const cleared = applyPostSyncToList(updated, 'reply-rules-post', {
    replyPolicy: 'none',
    replyRules: [],
  });
  assert.equal(cleared[0].replyPolicy, 'none');
  assert.deepEqual(cleared[0].replyRules, []);
});

test('applyPostSyncToList: syncs selfLabels additions, updates, and clearing across views', () => {
  const target = makePost({
    id: 'labels-post',
    selfLabels: [],
    isSensitive: false,
  });
  const untouched = makePost({
    id: 'other-post',
    selfLabels: ['spoiler'],
    isSensitive: false,
  });

  const addLabelsPatch: PostSyncPatch = {
    selfLabels: ['spoiler', 'graphic_media'],
    isSensitive: true,
  };
  const withLabels = applyPostSyncToList(
    [target, untouched],
    'labels-post',
    addLabelsPatch,
  );
  assert.deepEqual(withLabels[0].selfLabels, ['spoiler', 'graphic_media']);
  assert.equal(withLabels[0].isSensitive, true);
  assert.equal(withLabels[1], untouched);

  const clearLabelsPatch: PostSyncPatch = {
    selfLabels: [],
    isSensitive: false,
  };
  const cleared = applyPostSyncToList(
    withLabels,
    'labels-post',
    clearLabelsPatch,
  );
  assert.deepEqual(cleared[0].selfLabels, []);
  assert.equal(cleared[0].isSensitive, false);
  assert.equal(cleared[1], untouched);
});
