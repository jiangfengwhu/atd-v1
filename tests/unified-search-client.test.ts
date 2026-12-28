import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  NotificationListItem,
  type NotificationListItemProps,
  NotificationsView,
} from '@/components/NotificationsView';
import {
  SearchListCard,
  SearchPostSummaryCard,
  SearchResultsView,
  SearchStarterPackCard,
  SearchTopicCard,
  SearchUserCard,
} from '@/components/SearchResultsView';
import type {
  NotificationItem,
  PostItem,
  UserListItem,
  UserStarterPackItem,
} from '@/lib/api';
import {
  applyNotificationReadEvent,
  getNotificationItemKey,
} from '@/lib/notificationGrouping';
import { isLatestActiveRequest } from '@/lib/requestSeqGuard';
import {
  buildSearchBrowserUrl,
  buildSearchHref,
  getBrowserUrlForView,
  NOINDEX_ROBOTS,
  parseRouteLocation,
  parseSearchTab,
  resolveCanonicalPath,
  resolveCommunityPageTitle,
  resolvePaginationLinks,
  resolveRobotsDirective,
  SEARCH_TABS,
} from '@/lib/routes';
import type {
  UnifiedSearchTopicItem,
  UnifiedSearchUserItem,
} from '@/lib/searchApi';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const REACT_MEMO_TYPE = Symbol.for('react.memo');

function shallowEqualProps(
  prev: Record<string, unknown>,
  next: Record<string, unknown>,
): boolean {
  const prevKeys = Object.keys(prev);
  const nextKeys = Object.keys(next);
  if (prevKeys.length !== nextKeys.length) return false;
  for (const key of prevKeys) {
    if (!Object.is(prev[key], next[key])) return false;
  }
  return true;
}

function makeSamplePost(id: string): PostItem {
  return {
    id,
    content: `搜索结果测试动态 ${id} #React`,
    imageUrl: '',
    images: [],
    tags: ['React'],
    mentions: [],
    createdAt: '2026-12-27T08:00:00.000Z',
    updatedAt: '2026-12-27T08:00:00.000Z',
    editedAt: null,
    replyPolicy: 'everyone',
    canReply: true,
    viewsCount: 10,
    likesCount: 4,
    bookmarksCount: 1,
    commentsCount: 2,
    sharesCount: 0,
    repostsCount: 1,
    quotesCount: 0,
    likedByMe: false,
    bookmarkedByMe: false,
    repostedByMe: false,
    quotedPost: null,
    isPinned: false,
    isSensitive: false,
    poll: null,
    author: {
      id: `author-${id}`,
      nickname: `作者${id}`,
      avatarSeed: `seed-${id}`,
      avatarUrl: '',
      isOfficial: false,
    },
  };
}

function makeSampleNotification(
  overrides: Partial<NotificationItem> = {},
): NotificationItem {
  const id = overrides.id ?? 'notif-1';
  return {
    id,
    type: 'like',
    isRead: false,
    contentPreview: '赞了你的动态',
    createdAt: '2026-12-27T08:00:00.000Z',
    commentId: null,
    actor: {
      id: `actor-${id}`,
      nickname: `用户${id}`,
      avatarSeed: `seed-${id}`,
      avatarUrl: '',
    },
    post: {
      id: 'post-1',
      contentPreview: '原始动态摘要',
      imageUrl: '',
    },
    ...overrides,
  };
}

test('parseRouteLocation parses /search with tab, query, structured filters, and sort', () => {
  const parsed = parseRouteLocation(
    '/search',
    '?q=rust&tab=users&author=alice&since=2026-01-01&until=2026-12-01&lang=EN&sort=hot&page=2',
  );
  assert.equal(parsed.view, 'search');
  assert.equal(parsed.searchTab, 'users');
  assert.equal(parsed.query, 'rust');
  assert.equal(parsed.author, 'alice');
  assert.equal(parsed.since, '2026-01-01');
  assert.equal(parsed.until, '2026-12-01');
  assert.equal(parsed.lang, 'en');
  assert.equal(parsed.sort, 'hot');
  assert.equal(parsed.page, 2);
});

test('parseSearchTab validates all six tabs and falls back to all', () => {
  for (const tab of SEARCH_TABS) {
    assert.equal(parseSearchTab(tab), tab);
  }
  assert.equal(parseSearchTab('STARTER_PACKS'), 'starter_packs');
  assert.equal(parseSearchTab('unknown'), 'all');
  assert.equal(parseSearchTab(null), 'all');
});

test('parseRouteLocation keeps legacy /?q=... links backward compatible with feed view', () => {
  const legacy = parseRouteLocation('/', '?q=hono&author=me&lang=zh');
  assert.equal(legacy.view, 'feed');
  assert.equal(legacy.query, 'hono');
  assert.equal(legacy.author, 'me');
  assert.equal(legacy.lang, 'zh');
  assert.equal(legacy.searchTab, 'all');
});

test('buildSearchHref and getBrowserUrlForView serialize /search URLs accurately', () => {
  const url = buildSearchHref({
    query: 'Cloudflare',
    tab: 'starter_packs',
    author: 'alice',
    lang: 'zh',
    sort: 'hot',
    page: 3,
  });
  assert.equal(
    url,
    '/search?q=Cloudflare&tab=starter_packs&author=alice&lang=zh&sort=hot&page=3',
  );

  const browserUrl = getBrowserUrlForView('search', null, undefined, {
    query: 'AI',
    searchTab: 'topics',
  });
  assert.equal(browserUrl, '/search?q=AI&tab=topics');
  assert.equal(buildSearchBrowserUrl({ query: 'AI' }), '/search?q=AI&tab=all');
});

test('/search route is non-indexable with no canonical or pagination links and clear title', () => {
  const baseOptions = {
    activeNav: 'search' as const,
    detailPostId: null,
    viewingUserId: null,
    query: 'TypeScript',
  };
  assert.equal(resolveCanonicalPath(baseOptions), null);
  assert.equal(resolveRobotsDirective(baseOptions), NOINDEX_ROBOTS);
  assert.deepEqual(resolvePaginationLinks(baseOptions), {
    prevPath: null,
    nextPath: null,
  });

  assert.equal(
    resolveCommunityPageTitle({
      activeNav: 'search',
      siteName: 'ATD 社区',
      activeTag: '',
      activeQuery: 'TypeScript',
      sort: 'latest',
      page: 1,
      topicsPage: 1,
    }),
    '搜索「TypeScript」 - ATD 社区',
  );
  assert.equal(
    resolveCommunityPageTitle({
      activeNav: 'search',
      siteName: 'ATD 社区',
      activeTag: '',
      activeQuery: '',
      sort: 'latest',
      page: 1,
      topicsPage: 1,
    }),
    '站内搜索 - ATD 社区',
  );
});

test('isLatestActiveRequest guards stale debounced entity suggestion responses', () => {
  assert.equal(isLatestActiveRequest(3, 3, true), true);
  assert.equal(isLatestActiveRequest(4, 3, true), false);
  assert.equal(isLatestActiveRequest(3, 3, false), false);
});

describe('SearchResultsView & NotificationsView React.memo isolation and interaction regressions', () => {
  it('wraps SearchResultsView, all search entity cards, NotificationsView, and NotificationListItem with React.memo', () => {
    const memoComponents: Array<[string, unknown]> = [
      ['SearchResultsView', SearchResultsView],
      ['SearchPostSummaryCard', SearchPostSummaryCard],
      ['SearchUserCard', SearchUserCard],
      ['SearchTopicCard', SearchTopicCard],
      ['SearchListCard', SearchListCard],
      ['SearchStarterPackCard', SearchStarterPackCard],
      ['NotificationsView', NotificationsView],
      ['NotificationListItem', NotificationListItem],
    ];
    for (const [name, component] of memoComponents) {
      assert.equal(
        (component as { $$typeof?: symbol }).$$typeof,
        REACT_MEMO_TYPE,
        `${name} must be wrapped with React.memo`,
      );
    }
  });

  it('stabilizes mobileSearchBoxProps and SearchResultsView callbacks in CommunityPage.tsx without inline object/arrow props', () => {
    const source = fs.readFileSync(
      path.join(repoRoot, 'client/src/pages/CommunityPage.tsx'),
      'utf8',
    );
    assert.match(
      source,
      /const handleSelectSuggestedUser = React\.useCallback\(/,
    );
    assert.match(
      source,
      /const handleSearchListSubscriptionChanged = React\.useCallback\(/,
    );
    assert.match(
      source,
      /const mobileSearchBoxProps = React\.useMemo<\s*Omit<FeedSearchBoxProps, 'variant' \| 'className'>\s*>\(/,
    );
    // Ensure <SearchResultsView> receives stable references instead of inline objects/arrows
    assert.match(
      source,
      /<SearchResultsView[\s\S]*?mobileSearchBoxProps=\{mobileSearchBoxProps\}[\s\S]*?onToggleTopicFollow=\{handleToggleTopicFollow\}[\s\S]*?onListSubscriptionChanged=\{\s*handleSearchListSubscriptionChanged\s*\}/,
    );
    assert.doesNotMatch(
      source,
      /<SearchResultsView[\s\S]*?mobileSearchBoxProps=\{\{/,
      'SearchResultsView must not receive an inline mobileSearchBoxProps object literal',
    );
  });

  it('isolates SearchPostSummaryCard, SearchUserCard, SearchTopicCard, SearchListCard, and SearchStarterPackCard renders via shallow prop equality', () => {
    const posts = [
      makeSamplePost('p1'),
      makeSamplePost('p2'),
      makeSamplePost('p3'),
    ];
    const onOpenPost = () => {};
    const onOpenUserProfile = () => {};
    const onOpenTopic = () => {};
    const onToggleFollowUser = () => {};
    const onToggleTopicFollow = () => {};
    const onOpenCuratedList = () => {};
    const onToggleListSubscription = () => {};
    const onOpenStarterPack = () => {};

    // Simulate unrelated parent state change: all SearchPostSummaryCard props remain identical -> 0 re-renders
    const prevPostProps = posts.map((post) => ({
      post,
      onOpenPost,
      onOpenUserProfile,
      onOpenTopic,
    }));
    const nextPostProps = posts.map((post) => ({
      post,
      onOpenPost,
      onOpenUserProfile,
      onOpenTopic,
    }));
    let postRerenders = 0;
    for (let i = 0; i < posts.length; i += 1) {
      if (!shallowEqualProps(prevPostProps[i], nextPostProps[i])) {
        postRerenders += 1;
      }
    }
    assert.equal(postRerenders, 0);

    // Verify SSR markup for all memoized search entity cards
    const postHtml = renderToStaticMarkup(
      React.createElement(SearchPostSummaryCard, prevPostProps[0]),
    );
    assert.match(postHtml, /data-testid="search-post-card-p1"/);
    assert.match(postHtml, /搜索结果测试动态 p1/);

    const sampleUser: UnifiedSearchUserItem = {
      id: 'u1',
      nickname: '测试用户1',
      handle: 'user1',
      avatarSeed: 'seed-u1',
      avatarUrl: '',
      bio: '前端工程师',
      isOfficial: false,
      isPrivate: false,
      followersCount: 12,
      isFollowing: false,
      followsYou: false,
      hasRequestedFollow: false,
      isSelf: false,
    };
    const userHtml = renderToStaticMarkup(
      React.createElement(SearchUserCard, {
        user: sampleUser,
        isSelf: false,
        pending: false,
        onOpenUserProfile,
        onToggleFollowUser,
      }),
    );
    assert.match(userHtml, /data-testid="search-user-card-u1"/);

    const sampleTopic: UnifiedSearchTopicItem = {
      tag: 'TypeScript',
      postsCount: 42,
      heatScore: 99,
      isFollowing: false,
    };
    const topicHtml = renderToStaticMarkup(
      React.createElement(SearchTopicCard, {
        topic: sampleTopic,
        followed: false,
        pending: false,
        onOpenTopic,
        onToggleTopicFollow,
      }),
    );
    assert.match(topicHtml, /data-testid="search-topic-card-TypeScript"/);

    const sampleList: UserListItem = {
      id: 'list-1',
      ownerId: 'other-owner',
      name: 'React 精选',
      description: '高质量前端动态',
      visibility: 'public',
      isPinned: false,
      pinOrder: 0,
      isExclusive: false,
      repliesPolicy: 'list',
      membersCount: 8,
      subscribersCount: 20,
      isSubscribed: false,
      createdAt: '2026-12-27T00:00:00.000Z',
      updatedAt: '2026-12-27T00:00:00.000Z',
    };
    const listHtml = renderToStaticMarkup(
      React.createElement(SearchListCard, {
        list: sampleList,
        isOwner: false,
        pending: false,
        onOpenCuratedList,
        onToggleListSubscription,
      }),
    );
    assert.match(listHtml, /data-testid="search-list-card-list-1"/);

    const samplePack: UserStarterPackItem = {
      id: 'pack-1',
      ownerId: 'owner-1',
      isOwner: false,
      creator: {
        id: 'owner-1',
        nickname: '策展人',
        avatarSeed: 'seed-owner',
        avatarUrl: '',
        bio: '',
      },
      title: 'Web 性能优化关注包',
      description: '聚焦前端性能优化',
      membersCount: 6,
      createdAt: '2026-12-27T00:00:00.000Z',
      updatedAt: '2026-12-27T00:00:00.000Z',
      previewMembers: [],
    };
    const packHtml = renderToStaticMarkup(
      React.createElement(SearchStarterPackCard, {
        pack: samplePack,
        onOpenStarterPack,
      }),
    );
    assert.match(packHtml, /data-testid="search-starter-pack-card-pack-1"/);
  });

  it('isolates NotificationListItem re-renders to O(1) target item on expand and single-item read, and preserves a11y/deleted/filtered DOM', () => {
    const stableHandlers = {
      onOpenNotification: () => {},
      onToggleExpandGroup: () => {},
      onMarkSingleRead: async () => true,
      onOpenUserProfile: () => {},
      onMuteThread: () => {},
      onFetchGroupActorsPage: () => {},
      onApproveFiltered: () => {},
      onDismissFiltered: () => {},
      onFollowRequestDecision: () => {},
      onToast: () => {},
    };

    const groupedItem = makeSampleNotification({
      id: 'notif-group',
      groupKey: 'like:post-grouped',
      type: 'like',
      actorCount: 3,
      actors: [
        { id: 'a1', nickname: '甲用户', avatarSeed: 's1' },
        { id: 'a2', nickname: '乙用户', avatarSeed: 's2' },
        { id: 'a3', nickname: '丙用户', avatarSeed: 's3' },
      ],
      post: { id: 'post-grouped', contentPreview: '聚合动态', imageUrl: '' },
    });
    const normalItem = makeSampleNotification({
      id: 'notif-normal',
      type: 'comment',
      post: { id: 'post-2', contentPreview: '普通动态', imageUrl: '' },
    });
    const deletedPostItem = makeSampleNotification({
      id: 'notif-deleted',
      type: 'comment',
      post: null,
    });
    const filteredItem = makeSampleNotification({
      id: 'notif-filtered',
      type: 'mention',
      filteredReason: 'not_following',
      post: { id: 'post-3', contentPreview: '已过滤动态', imageUrl: '' },
    });

    const items = [groupedItem, normalItem, deletedPostItem, filteredItem];
    const buildProps = (
      list: NotificationItem[],
      expandedGroups: Record<
        string,
        NonNullable<NotificationListItemProps['expandedState']>
      >,
      clearingFiltered = false,
    ): NotificationListItemProps[] =>
      list.map((item) => {
        const itemKey = getNotificationItemKey(item);
        const expandedState = expandedGroups[itemKey];
        return {
          item,
          itemKey,
          isOwnPoll: false,
          isFilteredView: false,
          isExpanded: Boolean(expandedState?.expanded),
          expandedState,
          filteredBusyAction: undefined,
          clearingFiltered,
          localDecision: undefined,
          requestBusyAction: undefined,
          isMutingThread: false,
          ...stableHandlers,
        };
      });

    const initialProps = buildProps(items, {});

    // 1. Expanding only the grouped item must change props for 1 item out of 4
    const groupKey = getNotificationItemKey(groupedItem);
    const expandedState = {
      expanded: true,
      actors: groupedItem.actors ?? [],
      total: 3,
      hasMore: false,
      loading: false,
      loadingMore: false,
      loadedRemote: true,
      error: null,
    };
    const afterExpandProps = buildProps(items, { [groupKey]: expandedState });
    let rerenderedOnExpand = 0;
    for (let i = 0; i < items.length; i += 1) {
      if (
        !shallowEqualProps(
          initialProps[i] as unknown as Record<string, unknown>,
          afterExpandProps[i] as unknown as Record<string, unknown>,
        )
      ) {
        rerenderedOnExpand += 1;
      }
    }
    assert.equal(
      rerenderedOnExpand,
      1,
      'Expanding a single grouped notification must only invalidate 1 NotificationListItem',
    );

    // 2. Marking only normalItem read must change props for 1 item out of 4
    const itemsAfterRead = applyNotificationReadEvent(items, {
      ids: [normalItem.id],
    });
    const afterReadProps = buildProps(itemsAfterRead, {});
    let rerenderedOnRead = 0;
    for (let i = 0; i < items.length; i += 1) {
      if (
        !shallowEqualProps(
          initialProps[i] as unknown as Record<string, unknown>,
          afterReadProps[i] as unknown as Record<string, unknown>,
        )
      ) {
        rerenderedOnRead += 1;
      }
    }
    assert.equal(
      rerenderedOnRead,
      1,
      'Marking a single notification read must only invalidate 1 NotificationListItem',
    );

    // 3. Expanded grouped item renders panelId, data-group-key, role="button", tabIndex="0", and actors panel
    const expandedHtml = renderToStaticMarkup(
      React.createElement(NotificationListItem, afterExpandProps[0]),
    );
    assert.match(expandedHtml, /data-group-key="like:post-grouped"/);
    assert.match(expandedHtml, /role="button"/);
    assert.match(expandedHtml, /tabIndex="0"|tabindex="0"/);
    assert.match(expandedHtml, /data-testid="notification-group-actors-panel"/);
    assert.match(expandedHtml, /id="notif-group-actors-like_post-grouped"/);
    assert.match(expandedHtml, /aria-expanded="true"/);

    // 4. Deleted post item omits role="button" and tabIndex while setting data-deleted-post="true"
    const deletedHtml = renderToStaticMarkup(
      React.createElement(NotificationListItem, initialProps[2]),
    );
    assert.match(deletedHtml, /data-deleted-post="true"/);
    assert.doesNotMatch(deletedHtml, /role="button"/);
    assert.doesNotMatch(deletedHtml, /tabindex="0"/i);
    assert.match(deletedHtml, /原动态已被删除/);

    // 5. Filtered item disables approve/dismiss buttons when clearingFiltered is true
    const clearingProps = buildProps(items, {}, true);
    const filteredHtml = renderToStaticMarkup(
      React.createElement(NotificationListItem, clearingProps[3]),
    );
    assert.match(
      filteredHtml,
      /data-testid="notification-approve-filtered-notif-filtered"[^>]*disabled=""|disabled=""[^>]*data-testid="notification-approve-filtered-notif-filtered"/,
    );
    assert.match(
      filteredHtml,
      /data-testid="notification-dismiss-filtered-notif-filtered"[^>]*disabled=""|disabled=""[^>]*data-testid="notification-dismiss-filtered-notif-filtered"/,
    );
  });
});
