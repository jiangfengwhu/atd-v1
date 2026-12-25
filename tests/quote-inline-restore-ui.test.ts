import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QuotedPostCard } from '@/components/QuotedPostCard';
import { ToastViewport } from '@/components/ui/toast-viewport';
import type { PostItem, QuotedPostSummary } from '@/lib/api';
import { applyPostSyncToList } from '@/lib/postSync';

function makeDetachedQuotedPost(
  overrides: Partial<QuotedPostSummary> = {},
): QuotedPostSummary {
  return {
    id: 'orig-post-1',
    unavailable: true,
    detached: true,
    canRestore: true,
    content: '',
    imageUrl: '',
    images: [],
    tags: [],
    author: null,
    createdAt: null,
    editedAt: null,
    ...overrides,
  };
}

function makeRestoredQuotedPost(
  overrides: Partial<QuotedPostSummary> = {},
): QuotedPostSummary {
  return {
    id: 'orig-post-1',
    unavailable: false,
    content: '这是一条被恢复引用的原动态正文',
    imageUrl: '',
    images: [],
    tags: ['AI'],
    contentWarning: '',
    isSensitive: false,
    visibility: 'public',
    author: {
      id: 'author-orig',
      nickname: '原动态作者',
      avatarSeed: 'orig-seed',
      avatarUrl: '',
      isOfficial: false,
    },
    createdAt: '2026-12-25T08:00:00.000Z',
    editedAt: null,
    ...overrides,
  };
}

function makeQuotingPost(quotedPost: QuotedPostSummary): PostItem {
  return {
    id: 'quoting-post-1',
    content: '引用评论内容',
    imageUrl: '',
    images: [],
    tags: [],
    mentions: [],
    createdAt: '2026-12-25T09:00:00.000Z',
    updatedAt: '2026-12-25T09:00:00.000Z',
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
    quotedPost,
    isPinned: false,
    isSensitive: false,
    poll: null,
    author: {
      id: 'author-quoter',
      nickname: '引用者',
      avatarSeed: 'quoter-seed',
      avatarUrl: '',
      isOfficial: false,
    },
  };
}

describe('QuotedPostCard inline restore button rendering', () => {
  it('renders inline restore button when interactive, detached, canRestore, quotingPostId, and onRestoreQuote are present', () => {
    const html = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: makeDetachedQuotedPost({ canRestore: true }),
        interactive: true,
        quotingPostId: 'quoting-post-1',
        onRestoreQuote: () => {},
      }),
    );
    assert.ok(html.includes('data-testid="quoted-post-unavailable"'));
    assert.ok(html.includes('data-detached="true"'));
    assert.ok(html.includes('作者已解除引用'));
    assert.ok(html.includes('data-testid="restore-quote-trigger"'));
    assert.ok(html.includes('恢复引用'));
  });

  it('does NOT render restore button when canRestore is false/undefined, interactive is false, not detached, or callback is missing', () => {
    const cases = [
      {
        label: 'canRestore undefined (other viewer / anonymous)',
        props: {
          quotedPost: makeDetachedQuotedPost({ canRestore: undefined }),
          interactive: true,
          quotingPostId: 'quoting-post-1',
          onRestoreQuote: () => {},
        },
      },
      {
        label: 'canRestore false',
        props: {
          quotedPost: makeDetachedQuotedPost({ canRestore: false }),
          interactive: true,
          quotingPostId: 'quoting-post-1',
          onRestoreQuote: () => {},
        },
      },
      {
        label: 'interactive false (preview mode)',
        props: {
          quotedPost: makeDetachedQuotedPost({ canRestore: true }),
          interactive: false,
          quotingPostId: 'quoting-post-1',
          onRestoreQuote: () => {},
        },
      },
      {
        label: 'unavailable but not detached (deleted post)',
        props: {
          quotedPost: makeDetachedQuotedPost({
            detached: false,
            canRestore: true,
          }),
          interactive: true,
          quotingPostId: 'quoting-post-1',
          onRestoreQuote: () => {},
        },
      },
      {
        label: 'missing onRestoreQuote callback',
        props: {
          quotedPost: makeDetachedQuotedPost({ canRestore: true }),
          interactive: true,
          quotingPostId: 'quoting-post-1',
        },
      },
    ];

    for (const { label, props } of cases) {
      const html = renderToStaticMarkup(
        React.createElement(QuotedPostCard, props),
      );
      assert.equal(
        html.includes('data-testid="restore-quote-trigger"'),
        false,
        `restore button must not render when ${label}`,
      );
    }
  });
});

describe('ToastViewport optional action button rendering', () => {
  it('renders action button when toast.action is provided', () => {
    const html = renderToStaticMarkup(
      React.createElement(ToastViewport, {
        toast: {
          id: 1,
          message: '已解除引用',
          variant: 'info',
          duration: 5000,
          action: {
            label: '撤销',
            onClick: () => {},
          },
        },
        onDismiss: () => {},
        onPause: () => {},
        onResume: () => {},
      }),
    );
    assert.ok(html.includes('data-testid="app-toast"'));
    assert.ok(html.includes('已解除引用'));
    assert.ok(html.includes('data-testid="app-toast-action"'));
    assert.ok(html.includes('撤销'));
  });

  it('omits action button when toast.action is absent', () => {
    const html = renderToStaticMarkup(
      React.createElement(ToastViewport, {
        toast: {
          id: 2,
          message: '已恢复引用',
          variant: 'success',
          duration: 2800,
        },
        onDismiss: () => {},
        onPause: () => {},
        onResume: () => {},
      }),
    );
    assert.ok(html.includes('已恢复引用'));
    assert.equal(html.includes('data-testid="app-toast-action"'), false);
  });
});

describe('Cross-view quote detach/restore postSync propagation', () => {
  it('syncs detached canRestore placeholder and restored quotedPost across lists', () => {
    const restored = makeRestoredQuotedPost();
    const detached = makeDetachedQuotedPost({ canRestore: true });
    const feedList = [makeQuotingPost(restored)];

    const afterDetach = applyPostSyncToList(feedList, 'quoting-post-1', {
      quotedPost: detached,
    });
    assert.equal(afterDetach[0].quotedPost?.unavailable, true);
    assert.equal(afterDetach[0].quotedPost?.detached, true);
    assert.equal(afterDetach[0].quotedPost?.canRestore, true);

    const afterRestore = applyPostSyncToList(afterDetach, 'quoting-post-1', {
      quotedPost: restored,
    });
    assert.equal(afterRestore[0].quotedPost?.unavailable, false);
    assert.equal(afterRestore[0].quotedPost?.content, restored.content);
    assert.equal(afterRestore[0].quotedPost?.author?.id, 'author-orig');
  });
});
