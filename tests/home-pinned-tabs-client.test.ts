import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  HomeFeedsMenuPanel,
  type HomeFeedsMenuPanelProps,
} from '../client/src/components/HomeFeedsMenuPanel';
import type {
  HomePinnedTabItem,
  SavedSearchItem,
  UserListItem,
} from '../client/src/lib/apiTypes';
import {
  buildFallbackPinnedTabsFromLists,
  buildOptimisticMovedHomeTabs,
  computeHorizontalOverflowState,
  computeHorizontalScrollDelta,
  findActiveHomePinnedTab,
  findActiveSavedSearchId,
  findHomePinnedTabByTarget,
  isHomePinnedTabsFallbackState,
  isLocalFallbackHomePinnedTabId,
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
    assert.equal(isLocalFallbackHomePinnedTabId(fallback[0].id), true);
    assert.equal(isLocalFallbackHomePinnedTabId('tab-server-1'), false);
    assert.equal(
      isHomePinnedTabsFallbackState({ loaded: false, tabs: fallback }),
      true,
    );
    assert.equal(
      isHomePinnedTabsFallbackState({ loaded: true, tabs: fallback }),
      false,
    );
  });

  it('computes horizontal overflow state and paging scroll delta accurately', () => {
    assert.deepEqual(
      computeHorizontalOverflowState({
        scrollLeft: 0,
        scrollWidth: 400,
        clientWidth: 400,
      }),
      { canScrollLeft: false, canScrollRight: false },
    );

    assert.deepEqual(
      computeHorizontalOverflowState({
        scrollLeft: 0,
        scrollWidth: 900,
        clientWidth: 420,
      }),
      { canScrollLeft: false, canScrollRight: true },
    );

    assert.deepEqual(
      computeHorizontalOverflowState({
        scrollLeft: 180,
        scrollWidth: 900,
        clientWidth: 420,
      }),
      { canScrollLeft: true, canScrollRight: true },
    );

    assert.deepEqual(
      computeHorizontalOverflowState({
        scrollLeft: 480,
        scrollWidth: 900,
        clientWidth: 420,
      }),
      { canScrollLeft: true, canScrollRight: false },
    );

    assert.equal(computeHorizontalScrollDelta(500, 1), 360);
    assert.equal(computeHorizontalScrollDelta(500, -1), -360);
    assert.equal(computeHorizontalScrollDelta(100, 1), 160);
  });

  it('matches active saved search only when list and topic are inactive', () => {
    const savedSearches: SavedSearchItem[] = [
      {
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
      {
        id: 'ss-2',
        label: 'Rust 动态',
        query: 'rust',
        author: '',
        since: '',
        until: '',
        lang: '',
        has: '',
        exclude: '',
        mentions: '',
        domain: '',
        normalizedKey: 'q=rust',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    assert.equal(
      findActiveSavedSearchId(savedSearches, {
        activeListId: '',
        activeTag: '',
        hasCurrentSearchCriteria: true,
        currentSearchKey: 'q=rust',
      }),
      'ss-2',
    );
    assert.equal(
      findActiveSavedSearchId(savedSearches, {
        activeListId: 'list-1',
        activeTag: '',
        hasCurrentSearchCriteria: true,
        currentSearchKey: 'q=rust',
      }),
      null,
    );
    assert.equal(
      findActiveSavedSearchId(savedSearches, {
        activeListId: '',
        activeTag: 'cloudflare',
        hasCurrentSearchCriteria: true,
        currentSearchKey: 'q=rust',
      }),
      null,
    );
    assert.equal(
      findActiveSavedSearchId(savedSearches, {
        activeListId: '',
        activeTag: '',
        hasCurrentSearchCriteria: false,
        currentSearchKey: 'q=rust',
      }),
      null,
    );
  });

  it('renders read-only fallback state with retry banner and saved search selection feedback in HomeFeedsMenuPanel', () => {
    const noop = () => {};
    const fallbackTabs = buildFallbackPinnedTabsFromLists(
      [
        makeList({ id: 'l1', name: '核心列表', isPinned: true, pinOrder: 1 }),
        makeList({ id: 'l2', name: '技术资讯', isPinned: true, pinOrder: 2 }),
      ],
      [],
    );
    const savedSearches: SavedSearchItem[] = [
      {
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
      {
        id: 'ss-2',
        label: 'Rust 讨论',
        query: 'rust',
        author: '',
        since: '',
        until: '',
        lang: '',
        has: '',
        exclude: '',
        mentions: '',
        domain: '',
        normalizedKey: 'q=rust',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    const baseProps: HomeFeedsMenuPanelProps = {
      panelRef: null,
      onKeyDown: noop,
      homePinnedTabs: fallbackTabs,
      homePinnedTabsLoading: false,
      homePinnedTabsError: '网络异常',
      homePinnedTabsFallback: true,
      reorderingHomeTabs: false,
      activeHomePinnedTabId: null,
      activeListId: '',
      activeTag: '',
      activeSavedSearchId: 'ss-1',
      hasActiveCustomFeed: true,
      userLists: [],
      subscribedLists: [],
      userListsLoading: false,
      followedTopics: [],
      savedSearches,
      pinningListId: null,
      pinningHomeTabKey: null,
      onRetryLoadHomePinnedTabs: noop,
      onClearActiveCustomFeed: noop,
      onSelectHomePinnedTab: noop,
      onMoveHomePinnedTab: noop,
      onUnpinHomePinnedTab: noop,
      onSelectUserList: noop,
      onTogglePinList: noop,
      onSelectTopic: noop,
      onTogglePinTopic: noop,
      onSelectSavedSearch: noop,
      onTogglePinSavedSearch: noop,
      onOpenListsManager: noop,
    };

    const fallbackHtml = renderToStaticMarkup(
      React.createElement(HomeFeedsMenuPanel, baseProps),
    );
    assert.match(fallbackHtml, /data-testid="home-pinned-tabs-error-banner"/);
    assert.match(fallbackHtml, /置顶标签同步失败/);
    assert.match(fallbackHtml, /data-testid="home-pinned-tabs-retry-btn"/);
    assert.match(
      fallbackHtml,
      /data-testid="home-pinned-move-up-list:local:l2"[^>]*disabled=""/,
    );
    assert.match(
      fallbackHtml,
      /data-testid="home-pinned-move-down-list:local:l1"[^>]*disabled=""/,
    );
    assert.match(
      fallbackHtml,
      /data-testid="home-pinned-unpin-list:local:l1"[^>]*disabled=""/,
    );
    // Saved search active feedback
    assert.match(
      fallbackHtml,
      /bg-accent-soft text-accent-text[^"]*"><button[^>]*data-testid="feed-saved-search-option-ss-1"[^>]*aria-current="true"/,
    );
    assert.match(
      fallbackHtml,
      /data-testid="feed-saved-search-option-ss-1"[\s\S]*?lucide-check/,
    );
    assert.doesNotMatch(
      fallbackHtml,
      /data-testid="feed-saved-search-option-ss-2"[^>]*aria-current="true"/,
    );

    // Recovered server tabs state: error banner gone, controls enabled
    const recoveredTabs: HomePinnedTabItem[] = [
      makeTab({
        id: 'tab-1',
        targetType: 'list',
        targetId: 'l1',
        label: '核心列表',
        pinOrder: 1,
      }),
      makeTab({
        id: 'tab-2',
        targetType: 'list',
        targetId: 'l2',
        label: '技术资讯',
        pinOrder: 2,
      }),
    ];
    const recoveredHtml = renderToStaticMarkup(
      React.createElement(HomeFeedsMenuPanel, {
        ...baseProps,
        homePinnedTabs: recoveredTabs,
        homePinnedTabsError: null,
        homePinnedTabsFallback: false,
      }),
    );
    assert.doesNotMatch(
      recoveredHtml,
      /data-testid="home-pinned-tabs-error-banner"/,
    );
    assert.doesNotMatch(
      recoveredHtml,
      /data-testid="home-pinned-move-up-tab-2"[^>]*disabled=""/,
    );
    assert.doesNotMatch(
      recoveredHtml,
      /data-testid="home-pinned-move-down-tab-1"[^>]*disabled=""/,
    );
    assert.doesNotMatch(
      recoveredHtml,
      /data-testid="home-pinned-unpin-tab-1"[^>]*disabled=""/,
    );
  });

  it('renders owned lists, subscribed lists, followed topics, and saved searches with consistent menu rows and pin toggles', () => {
    const noop = () => {};
    const ownedLists: UserListItem[] = [
      makeList({
        id: 'own-1',
        name: 'AI 圈',
        membersCount: 5,
        isPinned: true,
        pinOrder: 1,
      }),
      makeList({
        id: 'own-2',
        name: '设计灵感',
        membersCount: 3,
        isPinned: false,
      }),
    ];
    const subscribedLists: UserListItem[] = [
      makeList({
        id: 'sub-1',
        name: '前端观察',
        membersCount: 12,
        owner: {
          id: 'u2',
          nickname: 'alice',
          avatarSeed: 'alice',
          avatarUrl: '',
        },
        subscription: {
          isPinned: true,
          pinOrder: 2,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      }),
      makeList({
        id: 'sub-2',
        name: '独立开发',
        membersCount: 8,
        owner: {
          id: 'u3',
          nickname: 'bob',
          avatarSeed: 'bob',
          avatarUrl: '',
        },
      }),
    ];
    const pinnedTabs: HomePinnedTabItem[] = [
      makeTab({
        id: 'pt-1',
        targetType: 'list',
        targetId: 'own-1',
        label: 'AI 圈',
        pinOrder: 1,
      }),
      makeTab({
        id: 'pt-2',
        targetType: 'topic',
        targetId: 'cloudflare',
        label: '#Cloudflare',
        pinOrder: 2,
      }),
      makeTab({
        id: 'pt-3',
        targetType: 'saved_search',
        targetId: 'ss-1',
        label: 'Workers 精选',
        pinOrder: 3,
      }),
    ];
    const savedSearches: SavedSearchItem[] = [
      {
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
      {
        id: 'ss-2',
        label: 'Rust 讨论',
        query: 'rust',
        author: '',
        since: '',
        until: '',
        lang: '',
        has: '',
        exclude: '',
        mentions: '',
        domain: '',
        normalizedKey: 'q=rust',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    const html = renderToStaticMarkup(
      React.createElement(HomeFeedsMenuPanel, {
        panelRef: null,
        onKeyDown: noop,
        homePinnedTabs: pinnedTabs,
        homePinnedTabsLoading: false,
        homePinnedTabsError: null,
        homePinnedTabsFallback: false,
        reorderingHomeTabs: false,
        activeHomePinnedTabId: null,
        activeListId: 'own-1',
        activeTag: '',
        activeSavedSearchId: null,
        hasActiveCustomFeed: true,
        userLists: ownedLists,
        subscribedLists,
        userListsLoading: false,
        followedTopics: [
          {
            tag: 'Cloudflare',
            postsCount: 10,
            heatScore: 50,
            followedAt: '2026-01-01T00:00:00.000Z',
            isFollowing: true,
          },
          {
            tag: 'Rust',
            postsCount: 6,
            heatScore: 30,
            followedAt: '2026-01-01T00:00:00.000Z',
            isFollowing: true,
          },
        ],
        savedSearches,
        pinningListId: 'own-2',
        pinningHomeTabKey: 'topic:rust',
        onRetryLoadHomePinnedTabs: noop,
        onClearActiveCustomFeed: noop,
        onSelectHomePinnedTab: noop,
        onMoveHomePinnedTab: noop,
        onUnpinHomePinnedTab: noop,
        onSelectUserList: noop,
        onTogglePinList: noop,
        onSelectTopic: noop,
        onTogglePinTopic: noop,
        onSelectSavedSearch: noop,
        onTogglePinSavedSearch: noop,
        onOpenListsManager: noop,
      }),
    );

    // Owned lists: selected Check icon, pinned/unpinned pin toggles, disabled state
    assert.match(
      html,
      /bg-accent-soft\/60 text-ink-primary[^"]*"><button[^>]*role="menuitem"[^>]*data-testid="feed-list-option-own-1"[\s\S]*?5 位成员[\s\S]*?lucide-check/,
    );
    assert.match(
      html,
      /data-testid="feed-list-pin-toggle-own-1"[^>]*aria-label="取消固定 AI 圈"[^>]*title="取消固定"[\s\S]*?lucide-pin-off/,
    );
    assert.match(
      html,
      /data-testid="feed-list-pin-toggle-own-2"[^>]*aria-label="固定 设计灵感 到首页"[^>]*title="固定到首页"[^>]*disabled=""/,
    );

    // Subscribed lists: author subtitle & pin toggles
    assert.match(
      html,
      /role="menuitem"[^>]*data-testid="feed-subscribed-list-option-sub-1"[\s\S]*?@alice · 12 位成员/,
    );
    assert.match(
      html,
      /data-testid="feed-list-pin-toggle-sub-1"[^>]*aria-label="取消固定 前端观察"[^>]*title="取消固定"/,
    );
    assert.match(
      html,
      /data-testid="feed-list-pin-toggle-sub-2"[^>]*aria-label="固定 独立开发 到首页"[^>]*title="固定到首页"/,
    );

    // Followed topics: testids, aria-labels, disabled via pinningHomeTabKey
    assert.match(
      html,
      /role="menuitem"[^>]*data-testid="feed-topic-option-Cloudflare"[^>]*>.*#Cloudflare/,
    );
    assert.match(
      html,
      /data-testid="feed-topic-pin-toggle-Cloudflare"[^>]*aria-label="取消固定话题 #Cloudflare"[^>]*title="取消固定"/,
    );
    assert.match(
      html,
      /data-testid="feed-topic-pin-toggle-Rust"[^>]*aria-label="固定话题 #Rust 到首页"[^>]*title="固定到首页"[^>]*disabled=""/,
    );

    // Saved searches: Search icon, testids, pinned & unpinned aria-labels
    assert.match(
      html,
      /role="menuitem"[^>]*data-testid="feed-saved-search-option-ss-1"[\s\S]*?lucide-search[\s\S]*?Workers 精选/,
    );
    assert.match(
      html,
      /data-testid="feed-saved-search-pin-toggle-ss-1"[^>]*aria-label="取消固定搜索 Workers 精选"[^>]*title="取消固定"/,
    );
    assert.match(
      html,
      /data-testid="feed-saved-search-pin-toggle-ss-2"[^>]*aria-label="固定搜索 Rust 讨论 到首页"[^>]*title="固定到首页"/,
    );
  });
});
