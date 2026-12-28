import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  type BookmarkCollectionMembershipItem,
  BookmarkCollectionPickerDialogBody,
} from '@/components/BookmarkCollectionPickerDialog';
import {
  FeedPostList,
  type FeedPostListProps,
} from '@/components/FeedPostList';
import { Dialog } from '@/components/ui/dialog';
import type { PostItem } from '@/lib/api';

function makePost(overrides: Partial<PostItem> = {}): PostItem {
  return {
    id: 'post-1',
    content: '测试动态正文 #TypeScript',
    imageUrl: '',
    images: [],
    tags: ['TypeScript'],
    mentions: [],
    createdAt: '2026-12-25T08:00:00.000Z',
    updatedAt: '2026-12-25T08:00:00.000Z',
    editedAt: null,
    replyPolicy: 'everyone',
    canReply: true,
    viewsCount: 12,
    likesCount: 3,
    bookmarksCount: 1,
    commentsCount: 0,
    sharesCount: 0,
    repostsCount: 0,
    quotesCount: 0,
    likedByMe: false,
    bookmarkedByMe: false,
    repostedByMe: false,
    quotedPost: null,
    isPinned: false,
    isSensitive: false,
    poll: null,
    author: {
      id: 'author-1',
      nickname: '测试作者',
      avatarSeed: 'author-seed',
      avatarUrl: '',
      isOfficial: false,
    },
    ...overrides,
  };
}

function makeFeedPostListProps(
  overrides: Partial<FeedPostListProps> = {},
): FeedPostListProps {
  return {
    posts: [],
    currentUserId: 'viewer-1',
    focusedPostId: null,
    hidden: false,
    total: 0,
    baseOffset: 0,
    hasMore: false,
    loadingMore: false,
    loadMoreError: null,
    nextPageHref: null,
    onLoadMore: () => {},
    onOpen: () => {},
    onToggleLike: () => {},
    onToggleBookmark: () => {},
    onManageBookmarkCollections: () => {},
    onToggleRepost: () => {},
    onQuotePost: () => {},
    onShareViaDm: () => {},
    onPostShared: () => {},
    onRequireAuth: () => {},
    onPollUpdated: () => {},
    onToast: () => {},
    onOpenAuthor: () => {},
    onSelectTag: () => {},
    ...overrides,
  };
}

describe('FeedPostList inline bookmark collection pill', () => {
  it('renders collection pill only for bookmarked posts when user is logged in', () => {
    const bookmarkedPost = makePost({
      id: 'post-bookmarked',
      bookmarkedByMe: true,
    });
    const unbookmarkedPost = makePost({
      id: 'post-unbookmarked',
      bookmarkedByMe: false,
    });

    const html = renderToStaticMarkup(
      React.createElement(
        FeedPostList,
        makeFeedPostListProps({
          posts: [bookmarkedPost, unbookmarkedPost],
          total: 2,
          currentUserId: 'viewer-1',
        }),
      ),
    );

    assert.ok(
      html.includes('data-testid="post-bookmark-collections-post-bookmarked"'),
    );
    assert.ok(
      !html.includes(
        'data-testid="post-bookmark-collections-post-unbookmarked"',
      ),
    );
  });

  it('does NOT render collection pill when user is logged out even if post.bookmarkedByMe is true', () => {
    const bookmarkedPost = makePost({
      id: 'post-bookmarked-anon',
      bookmarkedByMe: true,
    });

    const html = renderToStaticMarkup(
      React.createElement(
        FeedPostList,
        makeFeedPostListProps({
          posts: [bookmarkedPost],
          total: 1,
          currentUserId: null,
        }),
      ),
    );

    assert.ok(
      !html.includes(
        'data-testid="post-bookmark-collections-post-bookmarked-anon"',
      ),
    );
  });

  it('does NOT render collection pill when onManageBookmarkCollections callback is omitted', () => {
    const bookmarkedPost = makePost({
      id: 'post-no-callback',
      bookmarkedByMe: true,
    });

    const html = renderToStaticMarkup(
      React.createElement(
        FeedPostList,
        makeFeedPostListProps({
          posts: [bookmarkedPost],
          total: 1,
          currentUserId: 'viewer-1',
          onManageBookmarkCollections: undefined,
        }),
      ),
    );

    assert.ok(
      !html.includes(
        'data-testid="post-bookmark-collections-post-no-callback"',
      ),
    );
  });

  it('compares onManageBookmarkCollections in React.memo comparator', () => {
    const compare = (
      FeedPostList as unknown as {
        compare?: (prev: FeedPostListProps, next: FeedPostListProps) => boolean;
      }
    ).compare;
    assert.equal(typeof compare, 'function');

    const baseProps = makeFeedPostListProps();
    assert.equal(compare?.(baseProps, { ...baseProps }), true);
    assert.equal(
      compare?.(baseProps, {
        ...baseProps,
        onManageBookmarkCollections: () => {},
      }),
      false,
    );
  });
});

describe('BookmarkCollectionPickerDialogBody footer count and limit feedback', () => {
  it('shows collection count, limit hint, and close button when at MAX_COLLECTIONS_PER_USER', () => {
    const collections: BookmarkCollectionMembershipItem[] = Array.from(
      { length: 20 },
      (_, idx) => ({
        id: `col-${idx + 1}`,
        ownerId: 'viewer-1',
        name: `专题 ${idx + 1}`,
        description: '',
        itemsCount: idx,
        createdAt: '2026-12-25T08:00:00.000Z',
        updatedAt: '2026-12-25T08:00:00.000Z',
        hasPost: idx === 0,
      }),
    );

    const html = renderToStaticMarkup(
      React.createElement(
        Dialog,
        { open: true },
        React.createElement(BookmarkCollectionPickerDialogBody, {
          postPreview: '测试动态正文 #TypeScript',
          collections,
          loading: false,
          error: null,
          loadFailed: false,
          togglingId: null,
          newName: '',
          creating: false,
          onNewNameChange: () => {},
          onQuickCreate: () => {},
          onToggleCollection: () => {},
          onRetryLoad: () => {},
          onClose: () => {},
        }),
      ),
    );

    assert.ok(html.includes('data-testid="picker-limit-hint"'));
    assert.ok(html.includes('已达收藏夹上限（最多 20 个）'));
    assert.ok(html.includes('已创建 20 / 20 个私密收藏夹'));
    assert.ok(html.includes('>完成<'));
  });
});
