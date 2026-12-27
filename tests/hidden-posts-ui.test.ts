import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PostCard } from '@/components/PostCard';
import { SafetyActionMenu } from '@/components/SafetyActionMenu';
import { SafetyListsPanel } from '@/components/SafetyListsDialog';
import type { PostItem } from '@/lib/apiTypes';
import { buildPostCardAuthorAndSafetyProps } from '@/lib/postCardActions';
import {
  emitSafetySync,
  isPostHideSafetyAction,
  type SafetySyncEvent,
  subscribeSafetySync,
} from '@/lib/safetySync';

function makePost(overrides: Partial<PostItem> = {}): PostItem {
  return {
    id: 'post-hide-ui-1',
    content: '这是一条用于测试单帖隐藏的动态内容',
    imageUrl: '',
    tags: [],
    contentWarning: '',
    isSensitive: false,
    likesCount: 0,
    commentsCount: 0,
    viewsCount: 0,
    bookmarksCount: 0,
    sharesCount: 0,
    likedByMe: false,
    bookmarkedByMe: false,
    author: {
      id: 'author-other',
      nickname: '其他作者',
      avatarSeed: 'seed-author',
      avatarUrl: '',
      isOfficial: false,
    },
    createdAt: '2026-12-26T10:00:00.000Z',
    updatedAt: '2026-12-26T10:00:00.000Z',
    editedAt: null,
    ...overrides,
  };
}

describe('Hidden posts frontend sync, menu, PostCard placeholder, and SafetyListsPanel', () => {
  it('dispatches post_hide and post_unhide events via safetySync', () => {
    const received: SafetySyncEvent[] = [];
    const unsubscribe = subscribeSafetySync((event) => {
      received.push(event);
    });
    try {
      const hideEvent = emitSafetySync({
        userId: '',
        action: 'post_hide',
        postId: 'post-42',
      });
      const unhideEvent = emitSafetySync({
        userId: '',
        action: 'post_unhide',
        postId: 'post-42',
      });

      assert.equal(isPostHideSafetyAction(hideEvent.action), true);
      assert.equal(isPostHideSafetyAction(unhideEvent.action), true);
      assert.equal(isPostHideSafetyAction('thread_mute'), false);
      assert.equal(received.length, 2);
      assert.equal(received[0]?.action, 'post_hide');
      assert.equal(received[0]?.postId, 'post-42');
      assert.equal(received[1]?.action, 'post_unhide');
      assert.equal(received[1]?.postId, 'post-42');
    } finally {
      unsubscribe();
    }
  });

  it('forwards onHidePost and onUnhidePost in buildPostCardAuthorAndSafetyProps', () => {
    const onHidePost = () => {};
    const onUnhidePost = () => {};
    const props = buildPostCardAuthorAndSafetyProps({
      onHidePost,
      onUnhidePost,
    });
    assert.equal(props.onHidePost, onHidePost);
    assert.equal(props.onUnhidePost, onUnhidePost);
  });

  it('renders hide/unhide post item in SafetyActionMenu only when handlers are provided', () => {
    const hideMarkup = renderToStaticMarkup(
      React.createElement(SafetyActionMenu, {
        defaultOpen: true,
        onHidePost: () => {},
      }),
    );
    assert.ok(hideMarkup.includes('data-testid="safety-menu-hide-post"'));
    assert.ok(hideMarkup.includes('隐藏此动态'));

    const unhideMarkup = renderToStaticMarkup(
      React.createElement(SafetyActionMenu, {
        defaultOpen: true,
        isHiddenPost: true,
        onUnhidePost: () => {},
      }),
    );
    assert.ok(unhideMarkup.includes('data-testid="safety-menu-unhide-post"'));
    assert.ok(unhideMarkup.includes('取消隐藏此动态'));

    const emptyMarkup = renderToStaticMarkup(
      React.createElement(SafetyActionMenu, {
        defaultOpen: true,
      }),
    );
    assert.equal(emptyMarkup, '');
  });

  it('renders inline keyboard-accessible undo placeholder when PostCard isHidden is true', () => {
    const post = makePost({ id: 'post-collapsed-1' });
    const markup = renderToStaticMarkup(
      React.createElement(PostCard, {
        post,
        currentUserId: 'viewer-1',
        isHidden: true,
        onOpen: () => {},
        onToggleLike: () => {},
        onHidePost: () => {},
        onUnhidePost: () => {},
      }),
    );

    assert.ok(
      markup.includes('data-testid="post-hidden-placeholder-post-collapsed-1"'),
    );
    assert.ok(markup.includes('role="status"'));
    assert.ok(markup.includes('已隐藏此动态'));
    assert.ok(
      markup.includes('data-testid="post-unhide-btn-post-collapsed-1"'),
    );
    assert.ok(markup.includes('撤销'));
    assert.equal(markup.includes(post.content), false);
  });

  it('omits overflow menu for own post when only onHidePost is provided', () => {
    const ownPost = makePost({
      id: 'post-own-1',
      author: {
        id: 'viewer-1',
        nickname: '我自己',
        avatarSeed: 'seed-me',
        avatarUrl: '',
        isOfficial: false,
      },
    });
    const ownMarkup = renderToStaticMarkup(
      React.createElement(PostCard, {
        post: ownPost,
        currentUserId: 'viewer-1',
        onOpen: () => {},
        onToggleLike: () => {},
        onHidePost: () => {},
      }),
    );
    assert.equal(ownMarkup.includes('post-card-more-menu'), false);
    assert.equal(ownMarkup.includes('post-more-menu-post-own-1'), false);

    const otherPost = makePost({ id: 'post-other-1' });
    const otherMarkup = renderToStaticMarkup(
      React.createElement(PostCard, {
        post: otherPost,
        currentUserId: 'viewer-1',
        onOpen: () => {},
        onToggleLike: () => {},
        onHidePost: () => {},
      }),
    );
    assert.ok(
      otherMarkup.includes('data-testid="post-more-menu-post-other-1"'),
    );
  });

  it('renders safety-tab-hidden-posts in filtering group and safety-tab-reports in governance group', () => {
    const filteringMarkup = renderToStaticMarkup(
      React.createElement(SafetyListsPanel, {
        active: false,
        initialTab: 'hidden_posts',
      }),
    );
    assert.ok(filteringMarkup.includes('data-testid="safety-group-filtering"'));
    assert.ok(
      filteringMarkup.includes('data-testid="safety-group-governance"'),
    );
    assert.ok(
      filteringMarkup.includes('data-testid="safety-tab-hidden-posts"'),
    );
    assert.ok(filteringMarkup.includes('已隐藏动态'));
    assert.ok(filteringMarkup.includes('data-testid="safety-tab-threads"'));
    assert.ok(filteringMarkup.includes('data-testid="hidden-posts-empty"'));

    const governanceMarkup = renderToStaticMarkup(
      React.createElement(SafetyListsPanel, {
        active: false,
        initialTab: 'reports',
      }),
    );
    assert.ok(governanceMarkup.includes('data-testid="safety-tab-reports"'));
    assert.ok(
      governanceMarkup.includes('data-testid="safety-tab-moderation-lists"'),
    );
  });
});
