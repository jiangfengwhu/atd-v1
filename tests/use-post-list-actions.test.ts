import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  createPostListPollUpdatedHandler,
  createPostListUsePostActionsOptions,
  type UsePostListActionsReturn,
  usePostListActions,
} from '@/hooks/usePostListActions';
import type { PollSummary, PostItem, UserProfile } from '@/lib/api';

const MOCK_USER: UserProfile = {
  id: 'user-1',
  email: 'user1@example.com',
  nickname: '测试用户',
  avatarSeed: 'seed-1',
  avatarUrl: '',
  bio: '',
  isOfficial: false,
  isPrivate: false,
  createdAt: '2026-12-23T00:00:00.000Z',
};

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
    poll: null,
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

function makePoll(overrides: Partial<PollSummary> = {}): PollSummary {
  return {
    id: overrides.id ?? 'poll-1',
    multiple: overrides.multiple ?? false,
    expiresAt: overrides.expiresAt ?? '2026-12-29T00:00:00.000Z',
    expired: overrides.expired ?? false,
    votesCount: overrides.votesCount ?? 1,
    votersCount: overrides.votersCount ?? 1,
    voted: overrides.voted ?? true,
    ownOptionIds: overrides.ownOptionIds ?? ['opt-1'],
    options: overrides.options ?? [
      { id: 'opt-1', position: 0, label: 'Option A', votesCount: 1 },
      { id: 'opt-2', position: 1, label: 'Option B', votesCount: 0 },
    ],
  };
}

test('createPostListUsePostActionsOptions: applies optimistic toggles and clean rollbacks for like, bookmark, and repost', () => {
  let posts = [
    makePost({
      id: 'p1',
      likedByMe: false,
      likesCount: 2,
      bookmarkedByMe: true,
      bookmarksCount: 4,
      repostedByMe: false,
      repostsCount: 1,
    }),
  ];
  const setPosts = (updater: (prev: PostItem[]) => PostItem[]) => {
    posts = updater(posts);
  };

  const options = createPostListUsePostActionsOptions({
    posts,
    setPosts,
    currentUser: MOCK_USER,
    onActionError: () => {},
  });

  const likeRollback = options.onLikeOptimistic?.('p1');
  assert.equal(posts[0].likedByMe, true);
  assert.equal(posts[0].likesCount, 3);
  likeRollback?.();
  assert.equal(posts[0].likedByMe, false);
  assert.equal(posts[0].likesCount, 2);

  // Unbookmark optimistic toggle and rollback on failure
  const bookmarkRollback = options.onBookmarkOptimistic?.('p1');
  assert.equal(posts[0].bookmarkedByMe, false);
  assert.equal(posts[0].bookmarksCount, 3);
  bookmarkRollback?.();
  assert.equal(posts[0].bookmarkedByMe, true);
  assert.equal(posts[0].bookmarksCount, 4);

  const repostRollback = options.onRepostOptimistic?.('p1', false);
  assert.equal(posts[0].repostedByMe, true);
  assert.equal(posts[0].repostsCount, 2);
  repostRollback?.();
  assert.equal(posts[0].repostedByMe, false);
  assert.equal(posts[0].repostsCount, 1);
});

test('createPostListUsePostActionsOptions: patches list and fires callbacks/toasts on like, default bookmark, repost, and share sync', () => {
  let posts = [makePost({ id: 'p1' })];
  const setPosts = (updater: (prev: PostItem[]) => PostItem[]) => {
    posts = updater(posts);
  };
  const likeChanges: Array<[string, boolean, number]> = [];
  const bookmarkChanges: Array<[string, boolean, number]> = [];
  const toasts: Array<{ message: string; variant?: unknown }> = [];

  const options = createPostListUsePostActionsOptions({
    posts,
    setPosts,
    currentUser: MOCK_USER,
    onActionError: () => {},
    onToast: (message, variant) => {
      toasts.push({ message, variant });
    },
    onLikeChanged: (postId, liked, likesCount) => {
      likeChanges.push([postId, liked, likesCount]);
    },
    onBookmarkChanged: (postId, bookmarked, bookmarksCount) => {
      bookmarkChanges.push([postId, bookmarked, bookmarksCount]);
    },
  });

  options.onLikeToggled?.('p1', { liked: true, likesCount: 10 });
  assert.equal(posts[0].likedByMe, true);
  assert.equal(posts[0].likesCount, 10);
  assert.deepEqual(likeChanges, [['p1', true, 10]]);

  options.onBookmarkToggled?.('p1', { bookmarked: true, bookmarksCount: 5 });
  assert.equal(posts[0].bookmarkedByMe, true);
  assert.equal(posts[0].bookmarksCount, 5);
  assert.deepEqual(bookmarkChanges, [['p1', true, 5]]);

  options.onRepostToggled?.('p1', {
    reposted: true,
    repostsCount: 3,
    quotesCount: 1,
  });
  assert.equal(posts[0].repostedByMe, true);
  assert.equal(posts[0].repostsCount, 3);
  assert.equal(posts[0].quotesCount, 1);

  options.onRepostToggled?.('p1', {
    reposted: false,
    repostsCount: 2,
    quotesCount: 1,
  });
  assert.equal(posts[0].repostedByMe, false);
  assert.equal(posts[0].repostsCount, 2);
  assert.deepEqual(toasts, [
    { message: '已转发到主页', variant: undefined },
    { message: '已取消转发', variant: undefined },
  ]);

  options.onShareSynced?.('p1', 7);
  assert.equal(posts[0].sharesCount, 7);
});

test('createPostListUsePostActionsOptions: supports custom onBookmarkToggled override with applyDefaultPatch and onBookmarkChanged', () => {
  let posts = [
    makePost({ id: 'p1', bookmarkedByMe: true, bookmarksCount: 2 }),
    makePost({ id: 'p2', bookmarkedByMe: false, bookmarksCount: 1 }),
  ];
  const setPosts = (updater: (prev: PostItem[]) => PostItem[]) => {
    posts = updater(posts);
  };
  const removedIds: string[] = [];
  const bookmarkChanges: Array<[string, boolean, number]> = [];

  const options = createPostListUsePostActionsOptions({
    posts,
    setPosts,
    currentUser: MOCK_USER,
    onActionError: () => {},
    onBookmarkChanged: (postId, bookmarked, bookmarksCount) => {
      bookmarkChanges.push([postId, bookmarked, bookmarksCount]);
    },
    onBookmarkToggled: (postId, res, applyDefaultPatch) => {
      if (!res.bookmarked) {
        removedIds.push(postId);
        posts = posts.filter((p) => p.id !== postId);
      } else {
        applyDefaultPatch();
      }
    },
  });

  // Unbookmark triggers custom removal branch
  options.onBookmarkToggled?.('p1', { bookmarked: false, bookmarksCount: 1 });
  assert.deepEqual(removedIds, ['p1']);
  assert.deepEqual(
    posts.map((p) => p.id),
    ['p2'],
  );

  // Bookmark delegates to applyDefaultPatch
  options.onBookmarkToggled?.('p2', { bookmarked: true, bookmarksCount: 2 });
  assert.equal(posts[0].bookmarkedByMe, true);
  assert.equal(posts[0].bookmarksCount, 2);

  assert.deepEqual(bookmarkChanges, [
    ['p1', false, 1],
    ['p2', true, 2],
  ]);
});

test('createPostListUsePostActionsOptions: supports onBeforePostSynced short-circuit and default applyPostSyncToList fallback', () => {
  let posts = [
    makePost({ id: 'p1', bookmarkedByMe: true, likesCount: 1 }),
    makePost({ id: 'p2', bookmarkedByMe: true, likesCount: 3 }),
  ];
  const setPosts = (updater: (prev: PostItem[]) => PostItem[]) => {
    posts = updater(posts);
  };
  let lastLoadedCollectionsKey: string | null = 'user-1:0';
  const hidden = true;

  const options = createPostListUsePostActionsOptions({
    posts,
    setPosts,
    currentUser: MOCK_USER,
    onActionError: () => {},
    onBeforePostSynced: (postId, patch) => {
      if (patch.bookmarkedByMe === false) {
        posts = posts.filter((p) => p.id !== postId);
        if (hidden) {
          lastLoadedCollectionsKey = null;
        }
        return true;
      }
      return false;
    },
  });

  // Short-circuited when bookmarkedByMe === false
  options.onPostSynced?.('p1', { bookmarkedByMe: false, bookmarksCount: 0 });
  assert.deepEqual(
    posts.map((p) => p.id),
    ['p2'],
  );
  assert.equal(lastLoadedCollectionsKey, null);

  // Falls through to default applyPostSyncToList for other patches
  options.onPostSynced?.('p2', { likedByMe: true, likesCount: 4 });
  assert.equal(posts[0].likedByMe, true);
  assert.equal(posts[0].likesCount, 4);
});

test('createPostListPollUpdatedHandler: patches target post poll and notifies onPollUpdated callback', () => {
  let posts = [makePost({ id: 'p1' }), makePost({ id: 'p2' })];
  const setPosts = (updater: (prev: PostItem[]) => PostItem[]) => {
    posts = updater(posts);
  };
  const notified: Array<{ postId: string; pollId: string }> = [];
  const handlePollUpdated = createPostListPollUpdatedHandler(
    setPosts,
    (postId, poll) => {
      notified.push({ postId, pollId: poll.id });
    },
  );

  const poll = makePoll({ id: 'poll-42', votesCount: 9 });
  handlePollUpdated('p1', poll);

  assert.equal(posts[0].poll?.id, 'poll-42');
  assert.equal(posts[0].poll?.votesCount, 9);
  assert.equal(posts[1].poll, null);
  assert.deepEqual(notified, [{ postId: 'p1', pollId: 'poll-42' }]);
});

interface UsePostListActionsHarnessProps {
  callbacks: {
    onAddAuthorToList: () => void;
    onMuteAuthor: () => void;
    onBlockAuthor: () => void;
    onReportPost: () => void;
    onEditPost: () => void;
    onDeleteAndRedraftPost: () => void;
    onDeletePost: () => void;
    onTogglePin: () => void;
    onViewHistory: () => void;
  };
  onCapture: (result: UsePostListActionsReturn) => void;
}

function UsePostListActionsHarness({
  callbacks,
  onCapture,
}: UsePostListActionsHarnessProps) {
  const [posts, setPosts] = React.useState<PostItem[]>(() => [
    makePost({ id: 'p1' }),
  ]);
  const result = usePostListActions({
    posts,
    setPosts,
    currentUser: MOCK_USER,
    ...callbacks,
  });
  onCapture(result);
  return React.createElement('div', null, 'ok');
}

test('usePostListActions: wires postCardAuthorAndSafetyProps with handleToggleMuteThread and forwards callbacks', () => {
  const onAddAuthorToList = () => {};
  const onMuteAuthor = () => {};
  const onBlockAuthor = () => {};
  const onReportPost = () => {};
  const onEditPost = () => {};
  const onDeleteAndRedraftPost = () => {};
  const onDeletePost = () => {};
  const onTogglePin = () => {};
  const onViewHistory = () => {};

  let captured: UsePostListActionsReturn | null = null;
  const html = renderToStaticMarkup(
    React.createElement(UsePostListActionsHarness, {
      callbacks: {
        onAddAuthorToList,
        onMuteAuthor,
        onBlockAuthor,
        onReportPost,
        onEditPost,
        onDeleteAndRedraftPost,
        onDeletePost,
        onTogglePin,
        onViewHistory,
      },
      onCapture: (result) => {
        captured = result;
      },
    }),
  );
  assert.equal(html, '<div>ok</div>');
  assert.ok(captured);

  const result = captured as UsePostListActionsReturn;
  assert.equal(typeof result.handleToggleLike, 'function');
  assert.equal(typeof result.handleToggleBookmark, 'function');
  assert.equal(typeof result.handleToggleRepost, 'function');
  assert.equal(typeof result.handlePostShared, 'function');
  assert.equal(typeof result.handleToggleMuteThread, 'function');
  assert.equal(typeof result.handlePollUpdated, 'function');
  assert.equal(
    result.postCardAuthorAndSafetyProps.onToggleMuteThread,
    result.handleToggleMuteThread,
  );
  assert.equal(
    result.postCardAuthorAndSafetyProps.onAddAuthorToList,
    onAddAuthorToList,
  );
  assert.equal(result.postCardAuthorAndSafetyProps.onMuteAuthor, onMuteAuthor);
  assert.equal(
    result.postCardAuthorAndSafetyProps.onBlockAuthor,
    onBlockAuthor,
  );
  assert.equal(result.postCardAuthorAndSafetyProps.onReportPost, onReportPost);
  assert.equal(result.postCardAuthorAndSafetyProps.onEditPost, onEditPost);
  assert.equal(
    result.postCardAuthorAndSafetyProps.onDeleteAndRedraftPost,
    onDeleteAndRedraftPost,
  );
  assert.equal(result.postCardAuthorAndSafetyProps.onDeletePost, onDeletePost);
  assert.equal(result.postCardAuthorAndSafetyProps.onTogglePin, onTogglePin);
  assert.equal(
    result.postCardAuthorAndSafetyProps.onViewHistory,
    onViewHistory,
  );
});
