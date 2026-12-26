import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ActivePrivateListBanner } from '@/components/ActivePrivateListBanner';
import type { UserListItem } from '@/lib/apiTypes';
import {
  buildCuratedListHref,
  parseRouteLocation,
  resolveCanonicalPath,
  resolveCommunityPageTitle,
  resolveRobotsDirective,
} from '@/lib/routes';
import {
  getUserListVisibilityBadgeLabel,
  normalizeClientUserListVisibility,
  USER_LIST_VISIBILITY_OPTIONS,
} from '@/lib/userListPolicy';

function createListItem(overrides: Partial<UserListItem> = {}): UserListItem {
  return {
    id: 'list-1',
    ownerId: 'u-owner',
    name: '前端工程师清单',
    description: '高质量前端内容创作者',
    membersCount: 12,
    isPinned: true,
    pinOrder: 1,
    isExclusive: false,
    repliesPolicy: 'list',
    visibility: 'public',
    subscribersCount: 5,
    isOwner: true,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
    ...overrides,
  };
}

describe('Curated list routes & SEO helpers', () => {
  it('parses /lists/:id into curated_list route state and builds canonical href', () => {
    const parsed = parseRouteLocation('/lists/list-abc-123', '');
    assert.equal(parsed.view, 'curated_list');
    assert.equal(parsed.curatedListId, 'list-abc-123');
    assert.equal(buildCuratedListHref('list-abc-123'), '/lists/list-abc-123');
  });

  it('resolves canonical, robots, and title for public, unlisted, and private/notFound lists', () => {
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'curated_list',
        curatedListId: 'list-1',
        curatedListVisibility: 'public',
      }),
      '/lists/list-1',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'curated_list',
        curatedListId: 'list-1',
        curatedListVisibility: 'unlisted',
      }),
      null,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'curated_list',
        curatedListId: 'list-1',
        curatedListVisibility: 'unlisted',
      }),
      'noindex, nofollow',
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'curated_list',
        curatedListId: 'list-1',
        curatedListNotFound: true,
      }),
      'noindex, nofollow',
    );
    assert.equal(
      resolveCommunityPageTitle({
        activeNav: 'curated_list',
        siteName: '测试社区',
        curatedListMeta: {
          name: '前端精选',
          creatorNickname: 'Alice',
        },
      }),
      '前端精选 - Alice的策展列表 - 测试社区',
    );
  });
});

describe('User list visibility policy helpers', () => {
  it('exposes all three visibility options and normalizes unknown values to private', () => {
    assert.deepEqual(
      USER_LIST_VISIBILITY_OPTIONS.map((o) => o.value),
      ['private', 'unlisted', 'public'],
    );
    assert.equal(normalizeClientUserListVisibility('public'), 'public');
    assert.equal(normalizeClientUserListVisibility('unlisted'), 'unlisted');
    assert.equal(normalizeClientUserListVisibility('unknown'), 'private');
    assert.equal(getUserListVisibilityBadgeLabel('public'), '公开列表');
    assert.equal(getUserListVisibilityBadgeLabel('unlisted'), '仅链接可见');
    assert.equal(getUserListVisibilityBadgeLabel('private'), '私密列表');
  });
});

describe('ActivePrivateListBanner visibility & subscribed list rendering', () => {
  it('renders public badge and share/detail actions for owned public list', () => {
    const html = renderToStaticMarkup(
      React.createElement(ActivePrivateListBanner, {
        activeList: createListItem({ visibility: 'public', isOwner: true }),
        currentUserId: 'u-owner',
        onEditList: () => {},
        onClearList: () => {},
        onOpenDetail: () => {},
      }),
    );
    assert.ok(html.includes('公开列表'));
    assert.ok(html.includes('active-list-public-badge'));
    assert.ok(html.includes('active-list-detail-link'));
    assert.ok(html.includes('active-list-edit-btn'));
  });

  it('renders unlisted badge for owned unlisted list', () => {
    const html = renderToStaticMarkup(
      React.createElement(ActivePrivateListBanner, {
        activeList: createListItem({ visibility: 'unlisted', isOwner: true }),
        currentUserId: 'u-owner',
        onEditList: () => {},
        onClearList: () => {},
      }),
    );
    assert.ok(html.includes('仅链接可见'));
    assert.ok(html.includes('active-list-unlisted-badge'));
  });

  it('renders subscribed badge, creator attribution, and unsubscribe button for subscribed external list', () => {
    const html = renderToStaticMarkup(
      React.createElement(ActivePrivateListBanner, {
        activeList: createListItem({
          ownerId: 'u-other',
          isOwner: false,
          owner: { id: 'u-other', nickname: 'CuratorBob' },
        }),
        currentUserId: 'u-me',
        onEditList: () => {},
        onClearList: () => {},
        onOpenDetail: () => {},
        onUnsubscribeList: () => {},
      }),
    );
    assert.ok(html.includes('已订阅列表'));
    assert.ok(html.includes('active-list-subscribed-badge'));
    assert.ok(html.includes('CuratorBob'));
    assert.ok(html.includes('active-list-unsubscribe-btn'));
    assert.ok(!html.includes('active-list-edit-btn'));
  });
});
