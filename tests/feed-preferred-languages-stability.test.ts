import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import type { PostLanguageCode } from '@shared/languages';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  FeedPostList,
  type FeedPostListProps,
} from '@/components/FeedPostList';
import type { PostItem } from '@/lib/api';

function makePost(overrides: Partial<PostItem> = {}): PostItem {
  return {
    id: 'post-1',
    content: '测试动态正文 #TypeScript',
    imageUrl: '',
    images: [],
    tags: ['TypeScript'],
    mentions: [],
    createdAt: '2026-12-27T08:00:00.000Z',
    updatedAt: '2026-12-27T08:00:00.000Z',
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
    currentUserId: null,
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

describe('FeedPostList preferredLanguages reference stability', () => {
  it('returns true in React.memo comparator when the same frozen empty array reference is passed', () => {
    const compare = (
      FeedPostList as unknown as {
        compare?: (prev: FeedPostListProps, next: FeedPostListProps) => boolean;
      }
    ).compare;
    assert.equal(typeof compare, 'function');

    const emptyPreferredLanguages: readonly PostLanguageCode[] = Object.freeze(
      [],
    );
    const baseProps = makeFeedPostListProps({
      preferredLanguages: emptyPreferredLanguages,
    });

    assert.equal(Object.isFrozen(emptyPreferredLanguages), true);
    assert.equal(
      compare?.(baseProps, {
        ...baseProps,
        preferredLanguages: emptyPreferredLanguages,
      }),
      true,
    );
  });

  it('returns false in React.memo comparator when distinct empty array literals or different language lists are passed', () => {
    const compare = (
      FeedPostList as unknown as {
        compare?: (prev: FeedPostListProps, next: FeedPostListProps) => boolean;
      }
    ).compare;
    assert.equal(typeof compare, 'function');

    const emptyRef: readonly PostLanguageCode[] = Object.freeze([]);
    const zhRef: readonly PostLanguageCode[] = ['zh'];
    const enRef: readonly PostLanguageCode[] = ['en'];

    const baseEmptyLiteral = makeFeedPostListProps({
      preferredLanguages: [],
    });
    assert.equal(
      compare?.(baseEmptyLiteral, {
        ...baseEmptyLiteral,
        preferredLanguages: [],
      }),
      false,
    );

    const baseFrozenEmpty = makeFeedPostListProps({
      preferredLanguages: emptyRef,
    });
    assert.equal(
      compare?.(baseFrozenEmpty, {
        ...baseFrozenEmpty,
        preferredLanguages: zhRef,
      }),
      false,
    );

    const baseZh = makeFeedPostListProps({
      preferredLanguages: zhRef,
    });
    assert.equal(
      compare?.(baseZh, {
        ...baseZh,
        preferredLanguages: zhRef,
      }),
      true,
    );
    assert.equal(
      compare?.(baseZh, {
        ...baseZh,
        preferredLanguages: enRef,
      }),
      false,
    );
    assert.equal(
      compare?.(baseZh, {
        ...baseZh,
        preferredLanguages: emptyRef,
      }),
      false,
    );
  });

  it('renders FeedPostList cleanly with a frozen readonly empty preferredLanguages array', () => {
    const emptyPreferredLanguages: readonly PostLanguageCode[] = Object.freeze(
      [],
    );
    const html = renderToStaticMarkup(
      React.createElement(
        FeedPostList,
        makeFeedPostListProps({
          posts: [makePost({ id: 'post-stable-lang' })],
          total: 1,
          preferredLanguages: emptyPreferredLanguages,
        }),
      ),
    );

    assert.ok(html.includes('测试动态正文'));
  });
});

describe('CommunityPage preferredLanguages fallback regression', () => {
  it('defines a module-level frozen EMPTY_PREFERRED_LANGUAGES constant and avoids inline ?? [] fallback', () => {
    const source = readFileSync(
      new URL('../client/src/pages/CommunityPage.tsx', import.meta.url),
      'utf8',
    );

    assert.match(
      source,
      /import\s+type\s+\{\s*PostLanguageCode\s*\}\s+from\s+['"]@shared\/languages['"];/,
      'CommunityPage.tsx must import PostLanguageCode from @shared/languages',
    );
    assert.match(
      source,
      /const\s+EMPTY_PREFERRED_LANGUAGES:\s*readonly\s+PostLanguageCode\[\]\s*=\s*Object\.freeze\(\s*\[\s*\]\s*,?\s*\);/,
      'CommunityPage.tsx must define module-level frozen EMPTY_PREFERRED_LANGUAGES constant',
    );
    assert.doesNotMatch(
      source,
      /user\?\.preferredLanguages\s*\?\?\s*\[\]/,
      'CommunityPage.tsx must not allocate inline [] fallback for activePreferredLanguages',
    );
    assert.match(
      source,
      /const\s+activePreferredLanguages\s*=\s*user\?\.preferredLanguages\?\.length\s*\?\s*user\.preferredLanguages\s*:\s*EMPTY_PREFERRED_LANGUAGES;/,
      'CommunityPage.tsx must reuse EMPTY_PREFERRED_LANGUAGES when user?.preferredLanguages?.length is empty',
    );
  });
});
