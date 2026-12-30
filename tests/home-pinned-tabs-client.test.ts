import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  HomePinnedTabItem,
  UserListItem,
} from '../client/src/lib/apiTypes';
import {
  buildFallbackPinnedTabsFromLists,
  buildOptimisticMovedHomeTabs,
  findActiveHomePinnedTab,
  findHomePinnedTabByTarget,
  removeHomePinnedTabByTarget,
  syncListsWithHomePinnedTabs,
} from '../client/src/lib/homePinnedTabs';
import {
  getHomePinnedTabTargetKey,
  MAX_HOME_PINNED_TABS,
  moveHomePinnedTabByDelta,
  normalizeHomePinnedTargetId,
  reorderHomePinnedTabIds,
} from '../shared/home-pinned-tabs';

function makeTab(
  overrides: Partial<HomePinnedTabItem> &
    Pick<
      HomePinnedTabItem,
      'id' | 'targetType' | 'targetId' | 'label' | 'pinOrder'
    >,
): HomePinnedTabItem {
  return {
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeList(
  overrides: Partial<UserListItem> & Pick<UserListItem, 'id' | 'name'>,
): UserListItem {
  return {
    ownerId: 'u1',
    description: '',
    visibility: 'private',
    isPinned: false,
    pinOrder: 0,
    isExclusive: false,
    repliesPolicy: 'list',
    membersCount: 2,
    subscribersCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('Shared & client home pinned tabs helpers', () => {
  it('normalizes target IDs and builds canonical target keys', () => {
    assert.equal(MAX_HOME_PINNED_TABS, 12);
    assert.equal(
      normalizeHomePinnedTargetId('topic', ' #Cloudflare '),
      'cloudflare',
    );
    assert.equal(normalizeHomePinnedTargetId('list', ' list_123 '), 'list_123');
    assert.equal(
      getHomePinnedTabTargetKey('topic', '#AI_News'),
      'topic:ai_news',
    );
  });

  it('reorders and shifts tab IDs atomically without losing items', () => {
    const ids = ['tab-list', 'tab-topic', 'tab-search'];
    assert.deepEqual(reorderHomePinnedTabIds(ids, 2, 0), [
      'tab-search',
      'tab-list',
      'tab-topic',
    ]);
    const items = ids.map((id) => ({ id }));
    assert.deepEqual(
      moveHomePinnedTabByDelta(items, 'tab-search', -1).map((item) => item.id),
      ['tab-list', 'tab-search', 'tab-topic'],
    );
    assert.deepEqual(
      moveHomePinnedTabByDelta(items, 'tab-list', -1).map((item) => item.id),
      ids,
    );
    assert.deepEqual(
      moveHomePinnedTabByDelta(items, 'tab-search', 1).map((item) => item.id),
      ids,
    );
  });

  it('detects active pinned tab across list, topic, and saved_search modes', () => {
    const tabs: HomePinnedTabItem[] = [
      makeTab({
        id: 't1',
        targetType: 'list',
        targetId: 'list-1',
        label: '工程团队',
        pinOrder: 1,
      }),
      makeTab({
        id: 't2',
        targetType: 'topic',
        targetId: 'cloudflare',
        label: '#Cloudflare',
        pinOrder: 2,
        topic: { tag: 'Cloudflare', postsCount: 12, heatScore: 42 },
      }),
      makeTab({
        id: 't3',
        targetType: 'saved_search',
        targetId: 'ss-1',
        label: 'Workers 精选',
        pinOrder: 3,
        savedSearch: {
          id: 'ss-1',
          label: 'Workers 精选',
          query: 'workers',
          author: '',
          since: '',
          until: '',
          lang: '',
          has: '',
          exclude: '',
          mentions: '',
          domain: '',
          normalizedKey: 'q=workers',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      }),
    ];

    assert.equal(
      findActiveHomePinnedTab(tabs, {
        activeListId: 'list-1',
        activeTag: '',
        hasCurrentSearchCriteria: false,
        currentSearchKey: '',
      })?.id,
      't1',
    );
    assert.equal(
      findActiveHomePinnedTab(tabs, {
        activeListId: '',
        activeTag: 'Cloudflare',
        hasCurrentSearchCriteria: false,
        currentSearchKey: '',
      })?.id,
      't2',
    );
    assert.equal(
      findActiveHomePinnedTab(tabs, {
        activeListId: '',
        activeTag: '',
        hasCurrentSearchCriteria: true,
        currentSearchKey: 'q=workers',
      })?.id,
      't3',
    );
    assert.equal(
      findActiveHomePinnedTab(tabs, {
        activeListId: '',
        activeTag: '',
        hasCurrentSearchCriteria: false,
        currentSearchKey: '',
      }),
      null,
    );
  });

  it('supports optimistic cross-type moves, target removal, and bidirectional list sync', () => {
    const tabs: HomePinnedTabItem[] = [
      makeTab({
        id: 't1',
        targetType: 'list',
        targetId: 'l1',
        label: '列表1',
        pinOrder: 1,
      }),
      makeTab({
        id: 't2',
        targetType: 'topic',
        targetId: 'rust',
        label: '#rust',
        pinOrder: 2,
      }),
      makeTab({
        id: 't3',
        targetType: 'list',
        targetId: 'l2',
        label: '列表2',
        pinOrder: 3,
      }),
    ];

    const moved = buildOptimisticMovedHomeTabs(tabs, 't3', -1);
    assert.deepEqual(
      moved.map((t) => `${t.id}:${t.pinOrder}`),
      ['t1:1', 't3:2', 't2:3'],
    );

    const afterRemove = removeHomePinnedTabByTarget(moved, 'topic', '#RUST');
    assert.deepEqual(
      afterRemove.map((t) => `${t.id}:${t.pinOrder}`),
      ['t1:1', 't3:2'],
    );
    assert.equal(findHomePinnedTabByTarget(afterRemove, 'topic', 'rust'), null);

    const lists = [
      makeList({ id: 'l1', name: '列表1', isPinned: false, pinOrder: 0 }),
      makeList({ id: 'l2', name: '列表2', isPinned: false, pinOrder: 0 }),
      makeList({ id: 'l3', name: '列表3', isPinned: true, pinOrder: 1 }),
    ];
    const synced = syncListsWithHomePinnedTabs(lists, afterRemove);
    assert.deepEqual(
      synced.map((item) => ({
        id: item.id,
        isPinned: item.isPinned,
        pinOrder: item.pinOrder,
      })),
      [
        { id: 'l1', isPinned: true, pinOrder: 1 },
        { id: 'l2', isPinned: true, pinOrder: 2 },
        { id: 'l3', isPinned: false, pinOrder: 0 },
      ],
    );
  });

  it('builds fallback pinned tabs from legacy pinned lists before unified API finishes', () => {
    const owned = [
      makeList({ id: 'l1', name: '我的列表', isPinned: true, pinOrder: 2 }),
    ];
    const subscribed = [
      makeList({
        id: 'l2',
        name: '订阅列表',
        isPinned: true,
        pinOrder: 1,
        subscription: {
          isPinned: true,
          pinOrder: 1,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      }),
    ];
    const fallback = buildFallbackPinnedTabsFromLists(owned, subscribed);
    assert.deepEqual(
      fallback.map((item) => `${item.targetId}:${item.pinOrder}`),
      ['l2:1', 'l1:2'],
    );
  });
});
