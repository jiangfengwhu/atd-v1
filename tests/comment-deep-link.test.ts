import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mergeCommentsBySort } from '@shared/comments';
import type { CommentItem, PostCommentContextResponse } from '@/lib/apiTypes';
import {
  applyCommentContextResult,
  findTargetCommentInLists,
  HIDDEN_REPLY_AUTO_EXPAND_TOAST,
  HIDDEN_TOP_LEVEL_AUTO_EXPAND_TOAST,
  TARGET_COMMENT_DELETED_TOAST,
  TARGET_COMMENT_LOCATE_ERROR_MESSAGE,
} from '@/lib/commentDeepLink';
import { isCommentSortRequestActive } from '@/lib/commentSortState';

function makeComment(
  id: string,
  createdAt: string,
  overrides: Partial<CommentItem> = {},
): CommentItem {
  return {
    id,
    content: `Comment ${id}`,
    author: {
      id: `author-${id}`,
      nickname: `Author ${id}`,
      avatarSeed: `seed-${id}`,
      avatarUrl: '',
      isOfficial: false,
    },
    replies: [],
    hiddenByAuthor: false,
    hiddenAt: null,
    createdAt,
    ...overrides,
  };
}

describe('findTargetCommentInLists', () => {
  it('detects visible top-level comments, visible replies, hidden replies, and hidden top-level comments', () => {
    const c1 = makeComment('c1', '2026-03-01T00:01:00.000Z', {
      replies: [
        {
          id: 'r1-visible',
          commentId: 'c1',
          postId: 'p1',
          content: 'Visible reply',
          author: {
            id: 'u2',
            nickname: 'U2',
            avatarSeed: 's2',
            avatarUrl: '',
            isOfficial: false,
          },
          replyToUser: null,
          hiddenByAuthor: false,
          hiddenAt: null,
          createdAt: '2026-03-01T00:01:10.000Z',
        },
        {
          id: 'r2-hidden',
          commentId: 'c1',
          postId: 'p1',
          content: 'Hidden reply',
          author: {
            id: 'u3',
            nickname: 'U3',
            avatarSeed: 's3',
            avatarUrl: '',
            isOfficial: false,
          },
          replyToUser: null,
          hiddenByAuthor: true,
          hiddenAt: '2026-03-01T00:02:00.000Z',
          createdAt: '2026-03-01T00:01:20.000Z',
        },
      ],
    });
    const hiddenTop = makeComment('c-hidden-top', '2026-03-01T00:03:00.000Z', {
      hiddenByAuthor: true,
      hiddenAt: '2026-03-01T00:04:00.000Z',
      replies: [
        {
          id: 'r-under-hidden-top',
          commentId: 'c-hidden-top',
          postId: 'p1',
          content: 'Reply under hidden top',
          author: {
            id: 'u4',
            nickname: 'U4',
            avatarSeed: 's4',
            avatarUrl: '',
            isOfficial: false,
          },
          replyToUser: null,
          hiddenByAuthor: false,
          hiddenAt: null,
          createdAt: '2026-03-01T00:03:10.000Z',
        },
      ],
    });

    assert.deepEqual(findTargetCommentInLists([c1], [hiddenTop], 'c1'), {
      location: 'comments_top_level',
      highlightCommentId: 'c1',
      parentCommentId: null,
      isHiddenReply: false,
    });

    assert.deepEqual(
      findTargetCommentInLists([c1], [hiddenTop], 'r1-visible'),
      {
        location: 'comments_reply',
        highlightCommentId: 'r1-visible',
        parentCommentId: 'c1',
        isHiddenReply: false,
      },
    );

    assert.deepEqual(findTargetCommentInLists([c1], [hiddenTop], 'r2-hidden'), {
      location: 'comments_reply',
      highlightCommentId: 'r2-hidden',
      parentCommentId: 'c1',
      isHiddenReply: true,
    });

    assert.deepEqual(
      findTargetCommentInLists([c1], [hiddenTop], 'c-hidden-top'),
      {
        location: 'hidden_top_level',
        highlightCommentId: 'c-hidden-top',
        parentCommentId: null,
        isHiddenReply: false,
      },
    );

    assert.deepEqual(
      findTargetCommentInLists([c1], [hiddenTop], 'r-under-hidden-top'),
      {
        location: 'hidden_top_level',
        highlightCommentId: 'c-hidden-top',
        parentCommentId: 'c-hidden-top',
        isHiddenReply: false,
      },
    );

    assert.equal(
      findTargetCommentInLists([c1], [hiddenTop], 'missing-id'),
      null,
    );
  });
});

describe('applyCommentContextResult', () => {
  it('merges deep-page visible comments without duplicates when subsequent pages load', () => {
    const page1 = [
      makeComment('c1', '2026-03-01T00:01:00.000Z'),
      makeComment('c2', '2026-03-01T00:02:00.000Z'),
    ];
    const deepComment = makeComment('c80', '2026-03-01T01:20:00.000Z');
    const response: PostCommentContextResponse = {
      status: 'visible',
      comment: deepComment,
      targetCommentId: 'c80',
      parentCommentId: null,
    };

    const outcome = applyCommentContextResult({
      response,
      comments: page1,
      hiddenComments: [],
      commentSort: 'oldest',
    });

    assert.equal(outcome.action, 'merged_visible');
    assert.equal(outcome.toastMessage, null);
    assert.equal(outcome.openHiddenDrawer, false);
    assert.equal(outcome.expandHiddenRepliesParentId, null);
    assert.deepEqual(
      outcome.nextComments.map((c) => c.id),
      ['c1', 'c2', 'c80'],
    );

    // Simulating subsequent "Load more" returning c80 again deduplicates cleanly
    const afterLoadMore = mergeCommentsBySort(
      outcome.nextComments,
      [
        makeComment('c79', '2026-03-01T01:19:00.000Z'),
        makeComment('c80', '2026-03-01T01:20:00.000Z'),
      ],
      'oldest',
    );
    assert.deepEqual(
      afterLoadMore.map((c) => c.id),
      ['c1', 'c2', 'c79', 'c80'],
    );
  });

  it('auto-expands parent hidden replies and shows gentle toast for hidden_reply', () => {
    const parentWithHiddenReply = makeComment(
      'c-parent',
      '2026-03-01T00:10:00.000Z',
      {
        replies: [
          {
            id: 'r-hidden',
            commentId: 'c-parent',
            postId: 'p1',
            content: 'Hidden reply',
            author: {
              id: 'u5',
              nickname: 'U5',
              avatarSeed: 's5',
              avatarUrl: '',
              isOfficial: false,
            },
            replyToUser: null,
            hiddenByAuthor: true,
            hiddenAt: '2026-03-01T00:11:00.000Z',
            createdAt: '2026-03-01T00:10:30.000Z',
          },
        ],
      },
    );

    const outcome = applyCommentContextResult({
      response: {
        status: 'hidden_reply',
        comment: parentWithHiddenReply,
        targetCommentId: 'r-hidden',
        parentCommentId: 'c-parent',
      },
      comments: [makeComment('c1', '2026-03-01T00:01:00.000Z')],
      hiddenComments: [],
      commentSort: 'oldest',
    });

    assert.equal(outcome.action, 'merged_hidden_reply');
    assert.equal(outcome.expandHiddenRepliesParentId, 'c-parent');
    assert.equal(outcome.openHiddenDrawer, false);
    assert.equal(outcome.toastMessage, HIDDEN_REPLY_AUTO_EXPAND_TOAST);
    assert.deepEqual(
      outcome.nextComments.map((c) => c.id),
      ['c1', 'c-parent'],
    );
  });

  it('injects hidden_top_level comment into hiddenComments and opens hidden-comments-drawer without duplicates', () => {
    const existingHidden = makeComment('h1', '2026-03-01T00:01:00.000Z', {
      hiddenByAuthor: true,
    });
    const targetHidden = makeComment('h2', '2026-03-01T00:05:00.000Z', {
      hiddenByAuthor: true,
    });

    const outcome = applyCommentContextResult({
      response: {
        status: 'hidden_top_level',
        comment: targetHidden,
        targetCommentId: 'h2',
        parentCommentId: null,
      },
      comments: [makeComment('c1', '2026-03-01T00:01:00.000Z')],
      hiddenComments: [existingHidden],
      commentSort: 'oldest',
    });

    assert.equal(outcome.action, 'merged_hidden_top_level');
    assert.equal(outcome.openHiddenDrawer, true);
    assert.equal(outcome.toastMessage, HIDDEN_TOP_LEVEL_AUTO_EXPAND_TOAST);
    assert.deepEqual(
      outcome.nextHiddenComments.map((c) => c.id),
      ['h2', 'h1'],
    );
    // Loading full drawer list later deduplicates h2
    const afterDrawerLoad = mergeCommentsBySort(
      outcome.nextHiddenComments,
      [targetHidden, existingHidden],
      'newest',
    );
    assert.deepEqual(
      afterDrawerLoad.map((c) => c.id),
      ['h2', 'h1'],
    );
  });

  it('only emits deleted toast on explicit not_found status and preserves retry + sort-race guards', async () => {
    const notFoundOutcome = applyCommentContextResult({
      response: {
        status: 'not_found',
        comment: null,
        targetCommentId: 'gone',
        parentCommentId: null,
      },
      comments: [],
      hiddenComments: [],
      commentSort: 'oldest',
    });
    assert.equal(notFoundOutcome.action, 'not_found');
    assert.equal(notFoundOutcome.toastMessage, TARGET_COMMENT_DELETED_TOAST);

    // Simulate network failure followed by manual retry succeeding
    let attempt = 0;
    let errorBanner: string | null = null;
    const toasts: string[] = [];
    let comments: CommentItem[] = [];
    const postId = 'p1';
    let sortSeq = 1;

    const locate = async (capturedSortSeq: number) => {
      attempt += 1;
      try {
        if (attempt === 1) {
          throw new Error('Network offline');
        }
        const res: PostCommentContextResponse = {
          status: 'visible',
          comment: makeComment('c-deep', '2026-03-01T00:50:00.000Z'),
          targetCommentId: 'c-deep',
          parentCommentId: null,
        };
        if (
          !isCommentSortRequestActive(postId, postId, sortSeq, capturedSortSeq)
        ) {
          return;
        }
        const outcome = applyCommentContextResult({
          response: res,
          comments,
          hiddenComments: [],
          commentSort: 'oldest',
        });
        comments = outcome.nextComments;
        errorBanner = null;
        if (outcome.toastMessage) toasts.push(outcome.toastMessage);
      } catch {
        if (
          !isCommentSortRequestActive(postId, postId, sortSeq, capturedSortSeq)
        ) {
          return;
        }
        errorBanner = TARGET_COMMENT_LOCATE_ERROR_MESSAGE;
      }
    };

    // First attempt fails -> sets retryable error banner, does NOT toast deleted
    await locate(sortSeq);
    assert.equal(errorBanner, TARGET_COMMENT_LOCATE_ERROR_MESSAGE);
    assert.deepEqual(toasts, []);
    assert.equal(comments.length, 0);

    // Stale sort sequence is ignored when sort changes concurrently
    const staleSeq = sortSeq;
    sortSeq += 1;
    await locate(staleSeq);
    assert.equal(comments.length, 0);

    // Retry with current sort sequence succeeds and injects c-deep
    await locate(sortSeq);
    assert.equal(errorBanner, null);
    assert.deepEqual(
      comments.map((c) => c.id),
      ['c-deep'],
    );
  });
});
