import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ActivePrivateListBanner } from '@/components/ActivePrivateListBanner';
import { FollowingFeedFilterStatusBar } from '@/components/FollowingFeedFilterStatusBar';
import type { UserListItem } from '@/lib/api';
import {
  getUserListRepliesPolicyLabel,
  getUserListRepliesPolicyShortLabel,
  USER_LIST_REPLIES_POLICY_OPTIONS,
} from '@/lib/userListPolicy';

const baseList: UserListItem = {
  id: 'list-1',
  ownerId: 'user-1',
  name: '核心资讯',
  description: '高频行业动态',
  isPinned: true,
  pinOrder: 1,
  isExclusive: true,
  repliesPolicy: 'none',
  membersCount: 5,
  createdAt: '2026-12-25T00:00:00.000Z',
  updatedAt: '2026-12-25T00:00:00.000Z',
};

describe('User list replies policy helpers', () => {
  it('exposes all three Mastodon-parity replies policy options with labels', () => {
    assert.deepEqual(
      USER_LIST_REPLIES_POLICY_OPTIONS.map((o) => o.value),
      ['list', 'followed', 'none'],
    );
    assert.equal(getUserListRepliesPolicyLabel('list'), '仅列表成员间的回复');
    assert.equal(
      getUserListRepliesPolicyLabel('followed'),
      '回复给已关注用户的动态',
    );
    assert.equal(getUserListRepliesPolicyLabel('none'), '不显示回复');
    assert.equal(
      getUserListRepliesPolicyShortLabel('list'),
      '回复：仅列表成员',
    );
    assert.equal(
      getUserListRepliesPolicyShortLabel('followed'),
      '回复：已关注用户',
    );
    assert.equal(getUserListRepliesPolicyShortLabel('none'), '不显示回复');
    assert.equal(
      getUserListRepliesPolicyShortLabel(undefined),
      '回复：仅列表成员',
    );
  });
});

describe('ActivePrivateListBanner exclusive & replies policy badges', () => {
  it('renders exclusive badge and replies policy badge when list is exclusive', () => {
    const html = renderToStaticMarkup(
      React.createElement(ActivePrivateListBanner, {
        activeList: baseList,
        onEditList: () => {},
        onClearList: () => {},
      }),
    );
    assert.match(html, /data-testid="active-list-exclusive-badge"/);
    assert.match(html, /独占/);
    assert.match(html, /data-testid="active-list-replies-policy-badge"/);
    assert.match(html, /不显示回复/);
  });

  it('omits exclusive badge for non-exclusive list while rendering replies policy badge', () => {
    const html = renderToStaticMarkup(
      React.createElement(ActivePrivateListBanner, {
        activeList: {
          ...baseList,
          isExclusive: false,
          repliesPolicy: 'followed',
        },
        onEditList: () => {},
        onClearList: () => {},
      }),
    );
    assert.doesNotMatch(html, /data-testid="active-list-exclusive-badge"/);
    assert.match(html, /data-testid="active-list-replies-policy-badge"/);
    assert.match(html, /回复：已关注用户/);
  });
});

describe('FollowingFeedFilterStatusBar exclusive lists indicator', () => {
  it('renders null when neither global filters nor exclusive lists are active', () => {
    const html = renderToStaticMarkup(
      React.createElement(FollowingFeedFilterStatusBar, {
        preferences: {
          followingHideReposts: false,
          followingHideReplies: false,
          followingHideQuotes: false,
        },
        exclusiveListsCount: 0,
        onOpenSettings: () => {},
        onOpenListsManager: () => {},
      }),
    );
    assert.equal(html, '');
  });

  it('renders exclusive lists badge and manage lists button when exclusiveListsCount > 0', () => {
    const html = renderToStaticMarkup(
      React.createElement(FollowingFeedFilterStatusBar, {
        preferences: {
          followingHideReposts: false,
          followingHideReplies: false,
          followingHideQuotes: false,
        },
        exclusiveListsCount: 1,
        onOpenSettings: () => {},
        onOpenListsManager: () => {},
      }),
    );
    assert.match(html, /data-testid="following-feed-filter-status-bar"/);
    assert.match(html, /data-testid="following-filter-badge-exclusive-lists"/);
    assert.match(html, /独占列表隐藏中/);
    assert.match(html, /data-testid="following-filter-manage-lists-btn"/);
    assert.match(html, /管理列表/);
  });
});
