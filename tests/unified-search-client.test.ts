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
import { PostCard } from '@/components/PostCard';
import {
  buildSingleEntitySearchParams,
  SearchAllPostsSection,
  SearchAllSectionHeader,
  SearchListCard,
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
  UnifiedSearchAllResponse,
  UnifiedSearchTopicItem,
  UnifiedSearchUserItem,
} from '@/lib/searchApi';
import { createSearchDraftStore } from '@/lib/searchDraftStore';
import {
  buildSearchCriteriaKey,
  createSearchRequestController,
  formatSearchSectionCount,
  formatSearchTabCountBadge,
  getAllPostsSectionError,
  getVisibleSectionBoundedHasMore,
  getVisibleSectionCounts,
  hasAllTabVisibleContent,
  hasPostOperator,
  INITIAL_SEARCH_RESULTS_STATE,
  isAbortError,
  searchResultsReducer,
  shouldShowPostOnlyFiltersNotice,
} from '@/lib/searchStateMachine';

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

test('buildSearchBrowserUrl and getBrowserUrlForView serialize /search URLs accurately', () => {
  const url = buildSearchBrowserUrl({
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
  it('wraps SearchResultsView, PostCard, SearchAllPostsSection, all search entity cards, NotificationsView, and NotificationListItem with React.memo', () => {
    const memoComponents: Array<[string, unknown]> = [
      ['SearchResultsView', SearchResultsView],
      ['PostCard', PostCard],
      ['SearchAllPostsSection', SearchAllPostsSection],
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

  it('isolates PostCard, SearchUserCard, SearchTopicCard, SearchListCard, and SearchStarterPackCard renders via shallow prop equality', () => {
    const posts = [
      makeSamplePost('p1'),
      makeSamplePost('p2'),
      makeSamplePost('p3'),
    ];
    const onOpenPost = () => {};
    const onToggleLike = () => {};
    const onOpenUserProfile = () => {};
    const onOpenTopic = () => {};
    const onSelectTag = () => {};
    const onToggleFollowUser = () => {};
    const onToggleTopicFollow = () => {};
    const onOpenCuratedList = () => {};
    const onToggleListSubscription = () => {};
    const onOpenStarterPack = () => {};

    // Simulate unrelated parent state change: all PostCard props remain identical -> 0 re-renders
    const prevPostProps = posts.map((post) => ({
      post,
      onOpen: onOpenPost,
      onToggleLike,
      onOpenAuthor: onOpenUserProfile,
      onSelectTag,
    }));
    const nextPostProps = posts.map((post) => ({
      post,
      onOpen: onOpenPost,
      onToggleLike,
      onOpenAuthor: onOpenUserProfile,
      onSelectTag,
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
      React.createElement(PostCard, prevPostProps[0]),
    );
    assert.match(postHtml, /data-testid="post-card-action-bar"/);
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

function DummySectionIcon({ className }: { className?: string }) {
  return React.createElement('svg', { className });
}

function makeEmptyAllResponse(
  overrides: Partial<UnifiedSearchAllResponse['sections']> = {},
): UnifiedSearchAllResponse {
  return {
    query: 'react',
    type: 'all',
    sections: {
      posts: { items: [], total: 0, hasMore: false },
      users: { items: [], total: 0, hasMore: false },
      topics: { items: [], total: 0, hasMore: false },
      lists: { items: [], total: 0, hasMore: false },
      starter_packs: { items: [], total: 0, hasMore: false },
      ...overrides,
    },
  };
}

describe('Search state machine: operators, partial posts error, criteria-scoped counts, and pagination abort', () => {
  it('shares hasPostOperator detection between CommunityPage and SearchResultsView and renders search-post-only-filters-notice on non-post tabs', () => {
    const communitySource = fs.readFileSync(
      path.join(repoRoot, 'client/src/pages/CommunityPage.tsx'),
      'utf8',
    );
    assert.match(
      communitySource,
      /import \{ hasPostOperator \} from '@\/lib\/searchStateMachine';/,
    );

    assert.equal(hasPostOperator('has:image'), true);
    assert.equal(hasPostOperator('react from:alice'), true);
    assert.equal(hasPostOperator('mentions:bob'), true);
    assert.equal(hasPostOperator('domain:example.com'), true);
    assert.equal(hasPostOperator('since:2026-01-01'), true);
    assert.equal(hasPostOperator('lang:zh'), true);
    assert.equal(hasPostOperator('typescript -spam'), true);
    assert.equal(hasPostOperator('plain keyword'), false);
    assert.equal(hasPostOperator('   '), false);

    assert.equal(
      shouldShowPostOnlyFiltersNotice('users', { query: 'has:image' }),
      true,
    );
    assert.equal(
      shouldShowPostOnlyFiltersNotice('topics', { query: 'from:alice react' }),
      true,
    );
    assert.equal(
      shouldShowPostOnlyFiltersNotice('posts', { query: 'has:image' }),
      false,
    );
    assert.equal(
      shouldShowPostOnlyFiltersNotice('all', { query: 'has:image' }),
      false,
    );
    assert.equal(
      shouldShowPostOnlyFiltersNotice('users', { query: 'react' }),
      false,
    );

    const noop = () => {};
    const baseViewProps = {
      authorFilter: '',
      sinceFilter: '',
      untilFilter: '',
      langFilter: '',
      hasFilter: '',
      excludeFilter: '',
      mentionsFilter: '',
      domainFilter: '',
      sort: 'latest' as const,
      isAuthenticated: false,
      currentUserId: null,
      authRevision: 0,
      isCurrentSearchSaved: false,
      saveCurrentSearchDisabled: false,
      mobileSearchBoxProps: {
        draftStore: createSearchDraftStore('has:image react'),
        activeQuery: 'has:image react',
        authorFilter: '',
        sinceFilter: '',
        untilFilter: '',
        langFilter: '',
        hasFilter: '',
        excludeFilter: '',
        mentionsFilter: '',
        domainFilter: '',
        isAuthenticated: false,
        onSearchSubmit: noop,
        onClearSearch: noop,
        onClearActiveQueryOnEmpty: noop,
        onApplyStructuredFilters: noop,
      },
      isTopicFollowed: () => false,
      isTopicFollowPending: () => false,
      onToggleTopicFollow: noop,
      onSelectTab: noop,
      onChangeSort: noop,
      onClearSearch: noop,
      onClearAuthorFilter: noop,
      onClearSinceFilter: noop,
      onClearUntilFilter: noop,
      onClearLangFilter: noop,
      onToggleSaveCurrentSearch: noop,
      onResetAllFilters: noop,
      onBackToFeed: noop,
      onOpenPost: noop,
      onOpenUserProfile: noop,
      onOpenTopic: noop,
      onOpenCuratedList: noop,
      onOpenStarterPack: noop,
      onRequireAuth: noop,
      onToast: noop,
    };

    const usersTabWithOperatorHtml = renderToStaticMarkup(
      React.createElement(SearchResultsView, {
        ...baseViewProps,
        query: 'has:image react',
        activeTab: 'users',
      }),
    );
    assert.match(
      usersTabWithOperatorHtml,
      /data-testid="search-post-only-filters-notice"/,
    );
    assert.match(usersTabWithOperatorHtml, /前往动态分栏/);

    const postsTabWithOperatorHtml = renderToStaticMarkup(
      React.createElement(SearchResultsView, {
        ...baseViewProps,
        query: 'has:image react',
        activeTab: 'posts',
      }),
    );
    assert.doesNotMatch(
      postsTabWithOperatorHtml,
      /data-testid="search-post-only-filters-notice"/,
    );
  });

  it('consumes allData.sections.posts.error in allHasAnyHit and renders partial error banner with retry button', () => {
    const onlyPostsError = makeEmptyAllResponse({
      posts: {
        items: [],
        total: 0,
        hasMore: false,
        error: '动态检索服务暂时不可用，请稍后重试',
      },
    });
    assert.equal(
      getAllPostsSectionError(onlyPostsError),
      '动态检索服务暂时不可用，请稍后重试',
    );
    assert.equal(
      hasAllTabVisibleContent(onlyPostsError),
      true,
      'sections.posts.error must count as visible content so all-tab does not show empty no-results state',
    );

    const emptyWithoutError = makeEmptyAllResponse();
    assert.equal(getAllPostsSectionError(emptyWithoutError), null);
    assert.equal(hasAllTabVisibleContent(emptyWithoutError), false);

    const postsErrorWithOtherHits = makeEmptyAllResponse({
      posts: {
        items: [],
        total: 0,
        hasMore: false,
        error: '动态检索超时',
      },
      topics: {
        items: [
          { tag: 'React', postsCount: 10, heatScore: 50, isFollowing: false },
        ],
        total: 1,
        hasMore: false,
      },
    });
    assert.equal(hasAllTabVisibleContent(postsErrorWithOtherHits), true);

    const criteriaKey = buildSearchCriteriaKey({ query: 'react' });
    const stateAfterAllError = searchResultsReducer(
      INITIAL_SEARCH_RESULTS_STATE,
      {
        type: 'PRIMARY_ALL_SUCCESS',
        criteriaKey,
        data: postsErrorWithOtherHits,
      },
    );
    assert.equal(stateAfterAllError.scopedCounts.counts.topics, 1);
    assert.equal(
      stateAfterAllError.scopedCounts.counts.posts,
      undefined,
      'posts count should be omitted when sections.posts.error is present',
    );

    const noop = () => {};
    const errorSectionHtml = renderToStaticMarkup(
      React.createElement(SearchAllPostsSection, {
        section: onlyPostsError.sections.posts,
        onSelectPostsTab: noop,
        onRetrySearch: noop,
        onOpenPost: noop,
        onOpenUserProfile: noop,
        onOpenTopic: noop,
      }),
    );
    assert.match(errorSectionHtml, /data-testid="search-section-posts"/);
    assert.match(errorSectionHtml, /data-testid="search-section-posts-error"/);
    assert.match(errorSectionHtml, /data-testid="search-section-posts-retry"/);
    assert.match(errorSectionHtml, /动态检索服务暂时不可用，请稍后重试/);
    assert.match(errorSectionHtml, /重试/);
    assert.doesNotMatch(
      errorSectionHtml,
      /data-testid="search-section-view-all-posts"/,
    );
  });

  it('binds sectionCounts to criteriaKey (excluding activeTab) so changing criteria clears stale counts while switching tabs preserves them', () => {
    const aliceKey = buildSearchCriteriaKey({ query: 'alice', sort: 'latest' });
    const bobKey = buildSearchCriteriaKey({ query: 'bob', sort: 'latest' });
    assert.notEqual(aliceKey, bobKey);

    // 1. All-tab search for "alice" populates all section counts
    let state = searchResultsReducer(INITIAL_SEARCH_RESULTS_STATE, {
      type: 'PRIMARY_REQUEST_START',
      criteriaKey: aliceKey,
    });
    state = searchResultsReducer(state, {
      type: 'PRIMARY_ALL_SUCCESS',
      criteriaKey: aliceKey,
      data: makeEmptyAllResponse({
        posts: { items: [makeSamplePost('p1')], total: 12, hasMore: true },
        users: { items: [], total: 4, hasMore: false },
        topics: { items: [], total: 2, hasMore: false },
        lists: { items: [], total: 1, hasMore: false },
        starter_packs: { items: [], total: 0, hasMore: false },
      }),
    });
    assert.deepEqual(getVisibleSectionCounts(state.scopedCounts, aliceKey), {
      posts: 12,
      users: 4,
      topics: 2,
      lists: 1,
      starter_packs: 0,
    });

    // 2. Switching tab within same criteria ("alice") preserves existing counts and updates active tab count
    state = searchResultsReducer(state, {
      type: 'PRIMARY_REQUEST_START',
      criteriaKey: aliceKey,
    });
    assert.deepEqual(getVisibleSectionCounts(state.scopedCounts, aliceKey), {
      posts: 12,
      users: 4,
      topics: 2,
      lists: 1,
      starter_packs: 0,
    });
    state = searchResultsReducer(state, {
      type: 'PRIMARY_SINGLE_SUCCESS',
      criteriaKey: aliceKey,
      tab: 'users',
      data: {
        query: 'alice',
        type: 'users',
        items: [],
        total: 5,
        hasMore: false,
        limit: 20,
        offset: 0,
      },
    });
    assert.deepEqual(getVisibleSectionCounts(state.scopedCounts, aliceKey), {
      posts: 12,
      users: 5,
      topics: 2,
      lists: 1,
      starter_packs: 0,
    });

    // 3. Before effect even fires, querying visible counts for new criteria ("bob") immediately yields empty object
    assert.deepEqual(getVisibleSectionCounts(state.scopedCounts, bobKey), {});

    // 4. Starting single-tab search for "bob" clears all stale "alice" counts and only records the active tab
    state = searchResultsReducer(state, {
      type: 'PRIMARY_REQUEST_START',
      criteriaKey: bobKey,
    });
    assert.deepEqual(getVisibleSectionCounts(state.scopedCounts, bobKey), {});

    state = searchResultsReducer(state, {
      type: 'PRIMARY_SINGLE_SUCCESS',
      criteriaKey: bobKey,
      tab: 'users',
      data: {
        query: 'bob',
        type: 'users',
        items: [],
        total: 3,
        hasMore: false,
        limit: 20,
        offset: 0,
      },
    });
    assert.deepEqual(getVisibleSectionCounts(state.scopedCounts, bobKey), {
      users: 3,
    });
    assert.equal(state.scopedCounts.counts.posts, undefined);
    assert.equal(state.scopedCounts.counts.topics, undefined);
  });

  it('aborts in-flight loadMore requests and resets loadingMore when primary search restarts or cleans up', () => {
    const controller = createSearchRequestController();
    const key1 = buildSearchCriteriaKey({ query: 'rust' });
    const key2 = buildSearchCriteriaKey({ query: 'zig' });

    // Primary request completes with hasMore = true
    const primary1 = controller.beginPrimaryRequest();
    let state = searchResultsReducer(INITIAL_SEARCH_RESULTS_STATE, {
      type: 'PRIMARY_REQUEST_START',
      criteriaKey: key1,
    });
    state = searchResultsReducer(state, {
      type: 'PRIMARY_SINGLE_SUCCESS',
      criteriaKey: key1,
      tab: 'posts',
      data: {
        query: 'rust',
        type: 'posts',
        items: [makeSamplePost('p1')],
        total: 25,
        hasMore: true,
        limit: 20,
        offset: 0,
      },
    });
    primary1.finish();
    assert.equal(state.loadingMore, false);
    assert.equal(state.singleHasMore, true);

    // User clicks "Load More" -> loadMore request starts with its own AbortSignal
    const loadMore1 = controller.beginLoadMoreRequest();
    state = searchResultsReducer(state, { type: 'LOAD_MORE_START' });
    assert.equal(state.loadingMore, true);
    assert.equal(loadMore1.signal.aborted, false);
    assert.equal(loadMore1.isCurrent(), true);

    // While loadMore is pending, user switches query/tab -> new primary request begins
    const primary2 = controller.beginPrimaryRequest();
    assert.equal(
      loadMore1.signal.aborted,
      true,
      'in-flight loadMore AbortController must be aborted when primary search restarts',
    );
    assert.equal(
      loadMore1.isCurrent(),
      false,
      'stale loadMore handle must not be current after primary search restarts',
    );
    assert.equal(primary2.signal.aborted, false);
    assert.equal(primary2.isCurrent(), true);

    state = searchResultsReducer(state, {
      type: 'PRIMARY_REQUEST_START',
      criteriaKey: key2,
    });
    assert.equal(
      state.loadingMore,
      false,
      'loadingMore must reset immediately so new tab load-more button is never locked',
    );

    // New primary search completes -> new tab can immediately load more
    state = searchResultsReducer(state, {
      type: 'PRIMARY_SINGLE_SUCCESS',
      criteriaKey: key2,
      tab: 'posts',
      data: {
        query: 'zig',
        type: 'posts',
        items: [makeSamplePost('p2')],
        total: 30,
        hasMore: true,
        limit: 20,
        offset: 0,
      },
    });
    primary2.finish();
    assert.equal(state.loadingMore, false);
    assert.equal(state.singleHasMore, true);
    assert.equal(state.singleItems.length, 1);

    const loadMore2 = controller.beginLoadMoreRequest();
    assert.equal(loadMore2.signal.aborted, false);
    assert.equal(loadMore2.isCurrent(), true);

    // Unmount / cleanup aborts both primary and loadMore
    controller.abortAll();
    assert.equal(loadMore2.signal.aborted, true);
    assert.equal(loadMore2.isCurrent(), false);

    // Verify AbortError helper handles both DOMException and Error
    assert.equal(isAbortError(new DOMException('aborted', 'AbortError')), true);
    const err = new Error('aborted');
    err.name = 'AbortError';
    assert.equal(isAbortError(err), true);
    assert.equal(isAbortError(new Error('network')), false);
  });

  it('formats bounded LIMIT+1 counts with + suffix and renders View All when hasMore is true', () => {
    assert.equal(formatSearchSectionCount(5, true, 5), '5+');
    assert.equal(formatSearchSectionCount(5, false, 5), '5');
    assert.equal(formatSearchSectionCount(3, false, 3), '3');
    assert.equal(formatSearchSectionCount(12, true, 5), '12');

    assert.equal(formatSearchTabCountBadge(5, true), '5+');
    assert.equal(formatSearchTabCountBadge(5, false), '5');
    assert.equal(formatSearchTabCountBadge(120, true), '99+');

    const noop = () => {};

    // Bounded hasMore=true with total === itemsCount: must show (5+) and View All button
    const boundedHtml = renderToStaticMarkup(
      React.createElement(SearchAllSectionHeader, {
        icon: DummySectionIcon,
        title: '用户',
        total: 5,
        hasMore: true,
        itemsCount: 5,
        viewAllTestId: 'search-section-view-all-users',
        onViewAll: noop,
      }),
    );
    assert.match(boundedHtml, /\(5\+\)/);
    assert.match(boundedHtml, /data-testid="search-section-view-all-users"/);
    assert.match(boundedHtml, /查看全部/);

    // Exact under-limit section: must show (3) and omit View All button
    const exactHtml = renderToStaticMarkup(
      React.createElement(SearchAllSectionHeader, {
        icon: DummySectionIcon,
        title: '话题',
        total: 3,
        hasMore: false,
        itemsCount: 3,
        viewAllTestId: 'search-section-view-all-topics',
        onViewAll: noop,
      }),
    );
    assert.match(exactHtml, /\(3\)/);
    assert.doesNotMatch(
      exactHtml,
      /data-testid="search-section-view-all-topics"/,
    );

    // State machine tracks boundedHasMore across PRIMARY_ALL_SUCCESS -> PRIMARY_SINGLE_SUCCESS -> LOAD_MORE_SUCCESS
    const key = buildSearchCriteriaKey({ query: 'nebula' });
    let state = searchResultsReducer(INITIAL_SEARCH_RESULTS_STATE, {
      type: 'PRIMARY_ALL_SUCCESS',
      criteriaKey: key,
      data: makeEmptyAllResponse({
        posts: { items: [makeSamplePost('p1')], total: 12, hasMore: true },
        users: {
          items: Array.from({ length: 5 }, (_, idx) => ({
            id: `u${idx}`,
            nickname: `user${idx}`,
            avatarSeed: `s${idx}`,
            avatarUrl: '',
            bio: '',
            followersCount: 1,
            isPrivate: false,
            isOfficial: false,
            isSelf: false,
            isFollowing: false,
            hasRequestedFollow: false,
            followsYou: false,
          })),
          total: 5,
          hasMore: true,
        },
        topics: {
          items: [
            { tag: 'nebula', postsCount: 2, heatScore: 10, isFollowing: false },
          ],
          total: 1,
          hasMore: false,
        },
      }),
    });
    assert.deepEqual(getVisibleSectionBoundedHasMore(state.scopedCounts, key), {
      posts: false,
      users: true,
      topics: false,
      lists: false,
      starter_packs: false,
    });

    // Loading final page clears boundedHasMore for that tab
    state = searchResultsReducer(state, {
      type: 'PRIMARY_SINGLE_SUCCESS',
      criteriaKey: key,
      tab: 'users',
      data: {
        query: 'nebula',
        type: 'users',
        items: [{ id: 'u1' }, { id: 'u2' }],
        total: 2,
        hasMore: true,
        limit: 2,
        offset: 0,
      },
    });
    assert.equal(
      getVisibleSectionBoundedHasMore(state.scopedCounts, key).users,
      true,
    );

    state = searchResultsReducer(state, {
      type: 'LOAD_MORE_SUCCESS',
      criteriaKey: key,
      tab: 'users',
      data: {
        query: 'nebula',
        type: 'users',
        items: [{ id: 'u3' }],
        total: 3,
        hasMore: false,
        limit: 2,
        offset: 2,
      },
    });
    assert.equal(
      getVisibleSectionBoundedHasMore(state.scopedCounts, key).users,
      false,
    );
    assert.equal(getVisibleSectionCounts(state.scopedCounts, key).users, 3);
  });
});

describe('SearchResultsView PostCard reuse & local/cross-view interaction sync', () => {
  it('removes SearchPostSummaryCard dead code and reuses standard PostCard in both All and Posts tabs', () => {
    const searchViewSource = fs.readFileSync(
      path.join(repoRoot, 'client/src/components/SearchResultsView.tsx'),
      'utf8',
    );
    assert.doesNotMatch(
      searchViewSource,
      /SearchPostSummaryCard/,
      'SearchPostSummaryCard dead code must be removed from SearchResultsView.tsx',
    );
    assert.doesNotMatch(
      searchViewSource,
      /alt="动态配图"/,
      'SearchResultsView.tsx must not hardcode alt="动态配图"',
    );
    assert.match(
      searchViewSource,
      /import \{ PostCard \} from '@\/components\/PostCard';/,
    );
    const postCardRenderMatches = searchViewSource.match(/<PostCard\b/g) ?? [];
    assert.equal(
      postCardRenderMatches.length,
      2,
      'Both SearchAllPostsSection (all tab) and posts tab must render standard PostCard',
    );
  });

  it('wires full interaction, safety, and cross-view sync props from CommunityPage to SearchResultsView', () => {
    const communitySource = fs.readFileSync(
      path.join(repoRoot, 'client/src/pages/CommunityPage.tsx'),
      'utf8',
    );
    const searchViewBlockMatch = communitySource.match(
      /<SearchResultsView[\s\S]*?\/>/,
    );
    assert.ok(
      searchViewBlockMatch,
      'CommunityPage must render SearchResultsView',
    );
    const jsx = searchViewBlockMatch[0];

    const requiredStableProps = [
      'currentUser={user}',
      'preferredLanguages={activePreferredLanguages}',
      'hiddenPostIds={hiddenPostIds}',
      'pendingHidePostIds={pendingHidePostIds}',
      'shareSync={shareSync}',
      'postSync={postSync}',
      'deletedPostSync={deletedPostSync}',
      'onReplyPost={handleRequestReplyPost}',
      'onManageBookmarkCollections={',
      'handleManageBookmarkCollections',
      'onQuotePost={handleRequestQuotePost}',
      'onDetachQuote={handleDetachQuote}',
      'onRestoreQuote={handleRestoreQuote}',
      'onShareViaDm={handleRequestShareViaDm}',
      'onPostShared={handlePostSharedCount}',
      'onLikeChanged={handlePostLikeChanged}',
      'onBookmarkChanged={handlePostBookmarkChanged}',
      'onRepostChanged={handlePostRepostChanged}',
      'onPollUpdated={handlePollUpdated}',
      'onAddAuthorToList={handleAddAuthorToList}',
      'onToggleMuteThread={handleToggleMuteThread}',
      'onHidePost={handleHidePost}',
      'onUnhidePost={handleUnhidePost}',
      'onMuteAuthor={handleMuteAuthor}',
      'onBlockAuthor={handleBlockAuthor}',
      'onReportPost={handleReportPost}',
      'onEditPost={handleEditPost}',
      'onDeleteAndRedraftPost={handleDeleteAndRedraftPost}',
      'onDeletePost={handleDeletePost}',
      'onTogglePin={handleTogglePin}',
      'onViewHistory={handleViewHistory}',
      'onRequireAuth={requireAuthThen}',
    ];
    for (const token of requiredStableProps) {
      assert.ok(
        jsx.includes(token),
        `SearchResultsView in CommunityPage.tsx must pass ${token}`,
      );
    }
    assert.doesNotMatch(
      jsx,
      /=\{\([^)]*\)\s*=>/,
      'SearchResultsView must not receive inline arrow function props',
    );
  });

  it('renders PostCard with CW banner, sensitive multi-image real alt text, muted-word filter, quoted post, and interactive action bar in SearchAllPostsSection', () => {
    const cwPost: PostItem = {
      ...makeSamplePost('cw-1'),
      content: '剧透正文内容，默认应被折叠隐藏',
      contentWarning: '剧透警告：结局讨论',
    };
    const sensitiveMediaPost: PostItem = {
      ...makeSamplePost('media-1'),
      content: '敏感多图动态',
      isSensitive: true,
      images: [
        {
          url: 'https://example.com/photo-1.jpg',
          alt: '傍晚港口灯塔实拍',
          focus: { x: 0.5, y: 0.5 },
        },
        {
          url: 'https://example.com/photo-2.jpg',
          alt: '海面日落远景',
          focus: { x: 0.3, y: 0.7 },
        },
      ],
    };
    const mutedWordPost: PostItem = {
      ...makeSamplePost('muted-1'),
      content: '包含屏蔽关键词的正文',
      filteredBy: [
        {
          ruleId: 'rule-1',
          keyword: '屏蔽词测试',
          action: 'warn',
        },
      ],
    };
    const quotedPostItem: PostItem = {
      ...makeSamplePost('quote-1'),
      content: '转发并点评这条动态',
      quotedPost: {
        id: 'orig-1',
        unavailable: false,
        content: '被引用动态的原始内容',
        imageUrl: '',
        images: [],
        createdAt: '2026-12-26T08:00:00.000Z',
        author: {
          id: 'orig-author',
          nickname: '原作者',
          avatarSeed: 'orig-seed',
          avatarUrl: '',
          isOfficial: false,
        },
      },
    };

    const noop = () => {};
    const html = renderToStaticMarkup(
      React.createElement(SearchAllPostsSection, {
        section: {
          items: [cwPost, sensitiveMediaPost, mutedWordPost, quotedPostItem],
          total: 4,
          hasMore: false,
        },
        currentUserId: 'viewer-1',
        onSelectPostsTab: noop,
        onRetrySearch: noop,
        onOpenPost: noop,
        onOpenUserProfile: noop,
        onOpenTopic: noop,
        onReplyPost: noop,
        onToggleLike: noop,
        onToggleBookmark: noop,
        onManageBookmarkCollections: noop,
        onToggleRepost: noop,
        onQuotePost: noop,
        onShareViaDm: noop,
        onRequireAuth: noop,
        onToast: noop,
      }),
    );

    // 1. CW banner shown and body collapsed by default
    assert.match(html, /剧透警告：结局讨论/);
    assert.doesNotMatch(html, /剧透正文内容，默认应被折叠隐藏/);

    // 2. Sensitive media blur overlay + real alt text, no hardcoded alt="动态配图"
    assert.match(html, /傍晚港口灯塔实拍/);
    assert.match(html, /海面日落远景/);
    assert.doesNotMatch(html, /alt="动态配图"/);
    assert.match(html, /敏感内容/);

    // 3. Muted word warning banner
    assert.match(html, /已命中屏蔽词「屏蔽词测试」/);
    assert.doesNotMatch(html, /包含屏蔽关键词的正文/);

    // 4. Quoted post rendered
    assert.match(html, /被引用动态的原始内容/);

    // 5. Standard interactive PostCard action bar rendered
    assert.match(html, /data-testid="post-card-action-bar"/);
  });

  it('updates and removes posts locally in searchResultsReducer while preserving untouched item references', () => {
    const p1 = makeSamplePost('p1');
    const p2 = makeSamplePost('p2');
    const p3: PostItem = {
      ...makeSamplePost('p3'),
      author: {
        ...makeSamplePost('p3').author,
        id: 'blocked-author',
        nickname: '被拉黑作者',
      },
    };
    const key = buildSearchCriteriaKey({ query: 'react' });

    let state = searchResultsReducer(INITIAL_SEARCH_RESULTS_STATE, {
      type: 'PRIMARY_ALL_SUCCESS',
      criteriaKey: key,
      data: makeEmptyAllResponse({
        posts: { items: [p1, p2, p3], total: 3, hasMore: false },
      }),
    });
    state = searchResultsReducer(state, {
      type: 'PRIMARY_SINGLE_SUCCESS',
      criteriaKey: key,
      tab: 'posts',
      data: {
        query: 'react',
        type: 'posts',
        items: [p1, p2, p3],
        total: 3,
        hasMore: false,
        limit: 20,
        offset: 0,
      },
    });

    // 1. PATCH_POST updates only p1 in both allData and singleItems, keeping p2/p3 references identical
    const afterLike = searchResultsReducer(state, {
      type: 'PATCH_POST',
      activeTab: 'posts',
      postId: 'p1',
      patch: { likedByMe: true, likesCount: 5 },
    });
    assert.equal(afterLike.allData?.sections.posts.items[0].likedByMe, true);
    assert.equal(afterLike.allData?.sections.posts.items[0].likesCount, 5);
    assert.equal(afterLike.allData?.sections.posts.items[1], p2);
    assert.equal((afterLike.singleItems as PostItem[])[0].likedByMe, true);
    assert.equal((afterLike.singleItems as PostItem[])[1], p2);

    // 2. APPLY_POST_SYNC updates commentsCount and quotedPost
    const afterSync = searchResultsReducer(afterLike, {
      type: 'APPLY_POST_SYNC',
      activeTab: 'posts',
      postId: 'p2',
      patch: { commentsCount: 9 },
    });
    assert.equal((afterSync.singleItems as PostItem[])[1].commentsCount, 9);
    assert.equal(afterSync.allData?.sections.posts.items[1].commentsCount, 9);

    // 3. APPLY_THREAD_MUTE updates isThreadMuted on matching thread root
    const afterThreadMute = searchResultsReducer(afterSync, {
      type: 'APPLY_THREAD_MUTE',
      activeTab: 'posts',
      rootPostId: 'p1',
      isThreadMuted: true,
    });
    assert.equal(
      (afterThreadMute.singleItems as PostItem[])[0].isThreadMuted,
      true,
    );
    assert.equal(
      afterThreadMute.allData?.sections.posts.items[0].isThreadMuted,
      true,
    );

    // 4. REMOVE_POSTS_BY_SAFETY_USER removes p3 and decrements counts once
    const afterBlock = searchResultsReducer(afterThreadMute, {
      type: 'REMOVE_POSTS_BY_SAFETY_USER',
      activeTab: 'posts',
      userId: 'blocked-author',
    });
    assert.equal((afterBlock.singleItems as PostItem[]).length, 2);
    assert.equal(afterBlock.allData?.sections.posts.items.length, 2);
    assert.equal(afterBlock.singleTotal, 2);
    assert.equal(afterBlock.allData?.sections.posts.total, 2);
    assert.equal(afterBlock.scopedCounts.counts.posts, 2);

    // 5. REMOVE_POST removes p2 and decrements counts once
    const afterDelete = searchResultsReducer(afterBlock, {
      type: 'REMOVE_POST',
      activeTab: 'posts',
      postId: 'p2',
    });
    assert.deepEqual(
      (afterDelete.singleItems as PostItem[]).map((p) => p.id),
      ['p1'],
    );
    assert.deepEqual(
      afterDelete.allData?.sections.posts.items.map((p) => p.id),
      ['p1'],
    );
    assert.equal(afterDelete.singleTotal, 1);
    assert.equal(afterDelete.scopedCounts.counts.posts, 1);
  });

  it('preserves state identity on unmatched post actions, isolates non-posts tabs, and clamps decremented counts at zero', () => {
    const p1 = makeSamplePost('p1');
    const p2: PostItem = {
      ...makeSamplePost('p2'),
      author: {
        ...makeSamplePost('p2').author,
        id: 'blocked-author',
        nickname: '被拉黑作者',
      },
    };
    const p3: PostItem = {
      ...makeSamplePost('p3'),
      author: {
        ...makeSamplePost('p3').author,
        id: 'blocked-author',
        nickname: '被拉黑作者',
      },
    };
    const key = buildSearchCriteriaKey({ query: 'react' });

    let state = searchResultsReducer(INITIAL_SEARCH_RESULTS_STATE, {
      type: 'PRIMARY_ALL_SUCCESS',
      criteriaKey: key,
      data: makeEmptyAllResponse({
        posts: { items: [p1, p2, p3], total: 3, hasMore: false },
      }),
    });
    state = searchResultsReducer(state, {
      type: 'PRIMARY_SINGLE_SUCCESS',
      criteriaKey: key,
      tab: 'posts',
      data: {
        query: 'react',
        type: 'posts',
        items: [p1, p2, p3],
        total: 3,
        hasMore: false,
        limit: 20,
        offset: 0,
      },
    });

    // 1. Unmatched post IDs / safety users return the exact same state reference
    assert.equal(
      searchResultsReducer(state, {
        type: 'PATCH_POST',
        activeTab: 'posts',
        postId: 'missing-post',
        patch: { likedByMe: true },
      }),
      state,
    );
    assert.equal(
      searchResultsReducer(state, {
        type: 'APPLY_POST_SYNC',
        activeTab: 'posts',
        postId: 'missing-post',
        patch: { commentsCount: 10 },
      }),
      state,
    );
    assert.equal(
      searchResultsReducer(state, {
        type: 'APPLY_THREAD_MUTE',
        activeTab: 'posts',
        rootPostId: 'missing-root',
        isThreadMuted: true,
      }),
      state,
    );
    assert.equal(
      searchResultsReducer(state, {
        type: 'REMOVE_POST',
        activeTab: 'posts',
        postId: 'missing-post',
      }),
      state,
    );
    assert.equal(
      searchResultsReducer(state, {
        type: 'REMOVE_POSTS_BY_SAFETY_USER',
        activeTab: 'posts',
        userId: 'non-matching-user',
      }),
      state,
    );

    // 2. On a non-posts tab, singleItems (holding non-post items) and singleTotal stay untouched,
    // while allData and scopedCounts.counts.posts decrement by allRemoved
    const userSingleItems = [{ id: 'p1', nickname: '同名用户节点' }];
    const usersTabState = searchResultsReducer(state, {
      type: 'PRIMARY_SINGLE_SUCCESS',
      criteriaKey: key,
      tab: 'users',
      data: {
        query: 'react',
        type: 'users',
        items: userSingleItems,
        total: 5,
        hasMore: false,
        limit: 20,
        offset: 0,
      },
    });

    const patchedOnUsersTab = searchResultsReducer(usersTabState, {
      type: 'PATCH_POST',
      activeTab: 'users',
      postId: 'p1',
      patch: { likedByMe: true },
    });
    assert.equal(patchedOnUsersTab.singleItems, usersTabState.singleItems);
    assert.equal(
      patchedOnUsersTab.allData?.sections.posts.items[0].likedByMe,
      true,
    );

    const removedOnUsersTab = searchResultsReducer(usersTabState, {
      type: 'REMOVE_POST',
      activeTab: 'users',
      postId: 'p1',
    });
    assert.equal(removedOnUsersTab.singleItems, usersTabState.singleItems);
    assert.equal(removedOnUsersTab.singleTotal, 5);
    assert.deepEqual(
      removedOnUsersTab.allData?.sections.posts.items.map((p) => p.id),
      ['p2', 'p3'],
    );
    assert.equal(removedOnUsersTab.allData?.sections.posts.total, 2);
    assert.equal(removedOnUsersTab.scopedCounts.counts.posts, 2);

    // When scopedCounts.counts.posts is undefined, removing on non-posts tab skips scopedCounts update
    const withoutPostScopedCount = {
      ...usersTabState,
      scopedCounts: {
        ...usersTabState.scopedCounts,
        counts: { users: 5 },
      },
    };
    const removedWithoutScopedPostCount = searchResultsReducer(
      withoutPostScopedCount,
      {
        type: 'REMOVE_POST',
        activeTab: 'users',
        postId: 'p1',
      },
    );
    assert.equal(
      removedWithoutScopedPostCount.scopedCounts,
      withoutPostScopedCount.scopedCounts,
    );
    assert.equal(
      removedWithoutScopedPostCount.allData?.sections.posts.total,
      2,
    );

    // 3. Count decrements clamp at 0 and never go negative
    const lowCountState = {
      ...state,
      allData: state.allData
        ? {
            ...state.allData,
            sections: {
              ...state.allData.sections,
              posts: {
                ...state.allData.sections.posts,
                total: 1,
              },
            },
          }
        : null,
      singleTotal: 1,
      scopedCounts: {
        ...state.scopedCounts,
        counts: {
          ...state.scopedCounts.counts,
          posts: 1,
        },
      },
    };
    const clampedAfterSafetyRemove = searchResultsReducer(lowCountState, {
      type: 'REMOVE_POSTS_BY_SAFETY_USER',
      activeTab: 'posts',
      userId: 'blocked-author',
    });
    assert.equal(
      clampedAfterSafetyRemove.allData?.sections.posts.items.length,
      1,
    );
    assert.equal(clampedAfterSafetyRemove.allData?.sections.posts.total, 0);
    assert.equal(
      (clampedAfterSafetyRemove.singleItems as PostItem[]).length,
      1,
    );
    assert.equal(clampedAfterSafetyRemove.singleTotal, 0);
    assert.equal(clampedAfterSafetyRemove.scopedCounts.counts.posts, 0);
  });

  it('buildSingleEntitySearchParams includes post-only filters and sort only on posts tab and preserves offset', () => {
    const fullCriteria = {
      query: '  react  ',
      authorFilter: 'alice',
      sinceFilter: '2026-01-01',
      untilFilter: '2026-12-31',
      langFilter: 'zh',
      hasFilter: 'image',
      excludeFilter: 'spam',
      mentionsFilter: 'bob',
      domainFilter: 'example.com',
      sort: 'hot' as const,
    };

    assert.deepEqual(buildSingleEntitySearchParams('posts', fullCriteria, 0), {
      type: 'posts',
      q: 'react',
      author: 'alice',
      since: '2026-01-01',
      until: '2026-12-31',
      lang: 'zh',
      has: 'image',
      exclude: 'spam',
      mentions: 'bob',
      domain: 'example.com',
      sort: 'hot',
      limit: 20,
      offset: 0,
    });

    assert.deepEqual(buildSingleEntitySearchParams('posts', fullCriteria, 40), {
      type: 'posts',
      q: 'react',
      author: 'alice',
      since: '2026-01-01',
      until: '2026-12-31',
      lang: 'zh',
      has: 'image',
      exclude: 'spam',
      mentions: 'bob',
      domain: 'example.com',
      sort: 'hot',
      limit: 20,
      offset: 40,
    });

    for (const nonPostTab of [
      'users',
      'topics',
      'lists',
      'starter_packs',
    ] as const) {
      assert.deepEqual(
        buildSingleEntitySearchParams(nonPostTab, fullCriteria, 20),
        {
          type: nonPostTab,
          q: 'react',
          author: undefined,
          since: undefined,
          until: undefined,
          lang: undefined,
          has: undefined,
          exclude: undefined,
          mentions: undefined,
          domain: undefined,
          sort: undefined,
          limit: 20,
          offset: 20,
        },
      );
    }

    assert.deepEqual(
      buildSingleEntitySearchParams(
        'posts',
        {
          query: '   ',
          authorFilter: '',
          sinceFilter: '',
          untilFilter: '',
          langFilter: '',
          hasFilter: '',
          excludeFilter: '',
          mentionsFilter: '',
          domainFilter: '',
          sort: 'latest',
        },
        0,
      ),
      {
        type: 'posts',
        q: undefined,
        author: undefined,
        since: undefined,
        until: undefined,
        lang: undefined,
        has: undefined,
        exclude: undefined,
        mentions: undefined,
        domain: undefined,
        sort: 'latest',
        limit: 20,
        offset: 0,
      },
    );
  });
});
