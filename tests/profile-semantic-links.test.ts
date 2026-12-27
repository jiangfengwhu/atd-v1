import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  KeyboardActivatableActivityItem,
  ProfileEndorsedAccountCard,
  ProfileMediaGridTab,
} from '@/components/ProfileView';
import type { PostItem, PublicUserProfile } from '@/lib/api';
import {
  buildPostHref,
  buildUserHref,
  handleClientNavigation,
} from '@/lib/routes';

function makeMediaPost(overrides: Partial<PostItem> = {}): PostItem {
  return {
    id: 'post-media-1',
    content: '一张摄影作品分享',
    imageUrl: '/api/uploads/photo-1.png',
    images: [{ url: '/api/uploads/photo-1.png', alt: '城市夜景' }],
    tags: [],
    visibility: 'public',
    replyPolicy: 'everyone',
    quotePolicy: 'everyone',
    isSensitive: false,
    contentWarning: '',
    createdAt: '2026-12-26T10:00:00.000Z',
    author: {
      id: 'user-1',
      nickname: '创作者甲',
      avatarSeed: 'user-1',
      avatarUrl: '',
      isOfficial: false,
    },
    likesCount: 3,
    commentsCount: 1,
    viewsCount: 10,
    bookmarksCount: 0,
    sharesCount: 0,
    quotesCount: 0,
    repostsCount: 0,
    likedByMe: false,
    bookmarkedByMe: false,
    repostedByMe: false,
    ...overrides,
  };
}

function makeEndorsedItem(
  overrides: Partial<
    NonNullable<PublicUserProfile['endorsedAccounts']>[number]
  > = {},
): NonNullable<PublicUserProfile['endorsedAccounts']>[number] {
  return {
    id: 'creator-alice',
    nickname: 'Alice',
    avatarSeed: 'creator-alice',
    avatarUrl: '',
    bio: '系统架构与前端工程分享',
    isOfficial: false,
    isPrivate: false,
    isFollowing: false,
    position: 0,
    createdAt: '2026-12-26T10:00:00.000Z',
    ...overrides,
  };
}

describe('ProfileView semantic links', () => {
  it('renders semantic <a href="/posts/:id"> for media tab normal and fallback "查看原帖" links', () => {
    const normalPost = makeMediaPost({
      id: 'post-normal-42',
      imageUrl: '/api/uploads/normal.png',
      images: [{ url: '/api/uploads/normal.png', alt: '正常配图' }],
    });
    const fallbackPost = makeMediaPost({
      id: 'post-fallback-99',
      imageUrl: '',
      images: [],
    });

    const html = renderToStaticMarkup(
      React.createElement(ProfileMediaGridTab, {
        userId: 'user-1',
        posts: [normalPost, fallbackPost],
        onOpenPost: () => {},
        pagination: {
          loadedCount: 2,
          total: 2,
          hasMore: false,
          loadingMore: false,
          error: null,
          onLoadMore: () => {},
        },
      }),
    );

    assert.match(
      html,
      /<a[^>]*href="\/posts\/post-normal-42"[^>]*data-testid="profile-media-open-post-btn"[^>]*>查看原帖<\/a>/,
    );
    assert.match(
      html,
      /<a[^>]*href="\/posts\/post-fallback-99"[^>]*data-testid="profile-media-open-post-btn"[^>]*>查看原帖<\/a>/,
    );
    assert.doesNotMatch(
      html,
      /<button[^>]*data-testid="profile-media-open-post-btn"/,
    );
  });

  it('renders semantic <a href="/users/:id"> on endorsed account card with FollowActionButton outside <a>', () => {
    const item = makeEndorsedItem({ id: 'creator-bob', nickname: 'Bob' });
    const html = renderToStaticMarkup(
      React.createElement(ProfileEndorsedAccountCard, {
        item,
        isMe: false,
        followPending: false,
        onOpenUserProfile: () => {},
        onToggleFollow: () => {},
      }),
    );

    assert.match(
      html,
      new RegExp(`<a[^>]*href="${buildUserHref('creator-bob')}"`),
    );
    assert.match(html, /data-testid="profile-endorsed-follow-btn-creator-bob"/);

    // Ensure FollowActionButton is NOT nested inside <a>
    const anchorMatch = html.match(/<a\b[^>]*>[\s\S]*?<\/a>/);
    assert.ok(anchorMatch, 'expected an <a> element inside endorsed card');
    assert.doesNotMatch(anchorMatch[0], /<button\b/);
    assert.doesNotMatch(
      anchorMatch[0],
      /profile-endorsed-follow-btn-creator-bob/,
    );
  });

  it('renders KeyboardActivatableActivityItem as <li><a href="/posts/:id"> without role="button" on <li>', () => {
    const href = buildPostHref('post-comment-77');
    const html = renderToStaticMarkup(
      React.createElement(
        'ul',
        null,
        React.createElement(
          KeyboardActivatableActivityItem,
          {
            href,
            onActivate: () => {},
          },
          React.createElement('p', null, '这是一条评论内容'),
        ),
      ),
    );

    assert.match(html, /<ul><li><a[^>]*href="\/posts\/post-comment-77"/);
    assert.match(html, /这是一条评论内容/);
    assert.doesNotMatch(html, /<li[^>]*role="button"/);
  });

  it('preserves SPA navigation for plain left click and native browser navigation for modified/middle clicks', () => {
    let navigated = 0;
    let prevented = 0;
    const makeEvent = (overrides: Partial<React.MouseEvent> = {}) =>
      ({
        defaultPrevented: false,
        button: 0,
        metaKey: false,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        preventDefault() {
          prevented += 1;
        },
        ...overrides,
      }) as unknown as React.MouseEvent;

    // Plain left click -> prevents default and runs SPA callback
    handleClientNavigation(makeEvent(), () => {
      navigated += 1;
    });
    assert.equal(prevented, 1);
    assert.equal(navigated, 1);

    // Ctrl / Cmd / Middle click -> allows browser native tab open
    for (const mod of [{ ctrlKey: true }, { metaKey: true }, { button: 1 }]) {
      handleClientNavigation(makeEvent(mod), () => {
        navigated += 1;
      });
    }
    assert.equal(prevented, 1);
    assert.equal(navigated, 1);
  });
});
