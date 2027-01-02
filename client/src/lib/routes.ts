import type * as React from 'react';
import {
  hasNonIndexableFeedFilterState,
  hasNonIndexableUserSearchParams,
  NON_INDEXABLE_FEED_FILTER_PARAMS,
  NON_INDEXABLE_USER_FILTER_PARAMS,
} from '../../../shared/feed-seo-filters';
import {
  isIndexableTopic,
  MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
  MIN_INDEXABLE_TOPIC_POSTS,
} from '../../../shared/topic-taxonomy';

export type ActiveNav =
  | 'feed'
  | 'search'
  | 'topics'
  | 'starter_packs'
  | 'post'
  | 'bookmarks'
  | 'notifications'
  | 'messages'
  | 'profile'
  | 'moderation_list'
  | 'starter_pack'
  | 'curated_list'
  | 'not_found';

export type SearchTab =
  'all' | 'posts' | 'users' | 'topics' | 'lists' | 'starter_packs';

export const SEARCH_TABS: readonly SearchTab[] = [
  'all',
  'posts',
  'users',
  'topics',
  'lists',
  'starter_packs',
] as const;

export function parseSearchTab(raw: string | null): SearchTab {
  if (!raw) return 'all';
  const normalized = raw.trim().toLowerCase();
  if ((SEARCH_TABS as readonly string[]).includes(normalized)) {
    return normalized as SearchTab;
  }
  return 'all';
}

export type FeedSort = 'latest' | 'hot' | 'following';

export interface RouteState {
  view: ActiveNav;
  searchTab: SearchTab;
  profileUserId: string | null;
  detailPostId: string | null;
  detailCommentId: string | null;
  detailOpenHistory: boolean;
  moderationListId: string | null;
  starterPackId: string | null;
  curatedListId: string | null;
  activeTag: string;
  listId: string;
  query: string;
  author: string;
  since: string;
  until: string;
  lang: string;
  has: string;
  exclude: string;
  mentions: string;
  domain: string;
  sort: FeedSort;
  page: number;
}

export function safeDecodeURIComponent(value: string): string | null {
  try {
    const decoded = decodeURIComponent(value);
    return decoded;
  } catch {
    return null;
  }
}

export function parsePositivePage(raw: string | null): number {
  if (!raw) return 1;
  if (!/^\d+$/.test(raw)) return 1;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1) return 1;
  return parsed;
}

function parseFeedSort(raw: string | null): FeedSort {
  if (raw === 'hot') return 'hot';
  if (raw === 'following') return 'following';
  return 'latest';
}

const EMPTY_SEARCH_FILTERS = {
  query: '',
  author: '',
  since: '',
  until: '',
  lang: '',
  has: '',
  exclude: '',
  mentions: '',
  domain: '',
};

function createRouteState(overrides?: Partial<RouteState>): RouteState {
  return {
    view: 'feed',
    searchTab: 'all',
    profileUserId: null,
    detailPostId: null,
    detailCommentId: null,
    detailOpenHistory: false,
    moderationListId: null,
    starterPackId: null,
    curatedListId: null,
    activeTag: '',
    listId: '',
    ...EMPTY_SEARCH_FILTERS,
    sort: 'latest',
    page: 1,
    ...overrides,
  };
}

function parseSingleSegment(normalized: string, prefix: string): string | null {
  if (!normalized.startsWith(prefix)) return null;
  const rest = normalized.slice(prefix.length);
  if (!rest || rest.includes('/')) return null;
  const decoded = safeDecodeURIComponent(rest)?.trim();
  return decoded || null;
}

export function parseRouteLocation(pathname: string, search = ''): RouteState {
  const params = new URLSearchParams(search);
  const sort = parseFeedSort(params.get('sort'));
  const page = parsePositivePage(params.get('page'));
  const listId =
    params.get('listId')?.trim() || params.get('list')?.trim() || '';
  const query = params.get('q')?.trim() ?? '';
  const author = params.get('author')?.trim() ?? '';
  const since = params.get('since')?.trim() ?? '';
  const until = params.get('until')?.trim() ?? '';
  const lang = params.get('lang')?.trim().toLowerCase() ?? '';
  const has = params.get('has')?.trim().toLowerCase() ?? '';
  const exclude = params.get('exclude')?.trim() ?? '';
  const mentions = params.get('mentions')?.trim() ?? '';
  const domain = params.get('domain')?.trim().toLowerCase() ?? '';

  if (pathname === '/') {
    const legacyTag = params.get('tag')?.trim() ?? '';
    return createRouteState({
      activeTag: legacyTag,
      listId,
      query,
      author,
      since,
      until,
      lang,
      has,
      exclude,
      mentions,
      domain,
      sort,
      page,
    });
  }

  const normalized =
    pathname.length > 1 && pathname.endsWith('/')
      ? pathname.slice(0, -1)
      : pathname;

  if (normalized === '/search') {
    return createRouteState({
      view: 'search',
      searchTab: parseSearchTab(params.get('tab')),
      query,
      author,
      since,
      until,
      lang,
      has,
      exclude,
      mentions,
      domain,
      sort,
      page,
    });
  }

  if (normalized === '/bookmarks') {
    return createRouteState({ view: 'bookmarks' });
  }
  if (normalized === '/notifications') {
    return createRouteState({ view: 'notifications' });
  }
  if (normalized === '/messages') {
    return createRouteState({ view: 'messages' });
  }
  if (normalized === '/profile') {
    return createRouteState({ view: 'profile', profileUserId: 'me' });
  }

  const userId = parseSingleSegment(normalized, '/users/');
  if (userId) {
    return createRouteState({
      view: 'profile',
      profileUserId: userId,
      page,
    });
  }

  const postId = parseSingleSegment(normalized, '/posts/');
  if (postId) {
    const commentId = params.get('commentId')?.trim() || null;
    const historyRaw = params.get('history')?.trim().toLowerCase() ?? '';
    const detailOpenHistory = historyRaw === '1' || historyRaw === 'true';
    return createRouteState({
      view: 'post',
      detailPostId: postId,
      detailCommentId: commentId,
      detailOpenHistory,
    });
  }

  const moderationListId = parseSingleSegment(normalized, '/moderation-lists/');
  if (moderationListId) {
    return createRouteState({
      view: 'moderation_list',
      moderationListId,
    });
  }

  if (normalized === '/starter-packs') {
    return createRouteState({ view: 'starter_packs', page });
  }
  const starterPackId = parseSingleSegment(normalized, '/starter-packs/');
  if (starterPackId) {
    return createRouteState({
      view: 'starter_pack',
      starterPackId,
    });
  }

  const curatedListId = parseSingleSegment(normalized, '/lists/');
  if (curatedListId) {
    return createRouteState({
      view: 'curated_list',
      curatedListId,
    });
  }

  if (normalized === '/topics') {
    return createRouteState({ view: 'topics', page });
  }
  const topicTag = parseSingleSegment(normalized, '/topics/');
  if (topicTag) {
    return createRouteState({
      activeTag: topicTag,
      listId,
      query,
      author,
      since,
      until,
      lang,
      has,
      exclude,
      mentions,
      domain,
      sort,
      page,
    });
  }

  return createRouteState({ view: 'not_found' });
}

export interface SearchFilterParams {
  author?: string;
  since?: string;
  until?: string;
  lang?: string;
  has?: string;
  exclude?: string;
  mentions?: string;
  domain?: string;
}

function appendSearchFilterParams(
  params: URLSearchParams,
  filters?: SearchFilterParams,
): void {
  if (!filters) return;
  const author = filters.author?.trim() ?? '';
  const since = filters.since?.trim() ?? '';
  const until = filters.until?.trim() ?? '';
  const lang = filters.lang?.trim().toLowerCase() ?? '';
  const has = filters.has?.trim().toLowerCase() ?? '';
  const exclude = filters.exclude?.trim() ?? '';
  const mentions = filters.mentions?.trim() ?? '';
  const domain = filters.domain?.trim().toLowerCase() ?? '';

  if (author) {
    params.set('author', author);
  }
  if (since) {
    params.set('since', since);
  }
  if (until) {
    params.set('until', until);
  }
  if (lang) {
    params.set('lang', lang);
  }
  if (has) {
    params.set('has', has);
  }
  if (exclude) {
    params.set('exclude', exclude);
  }
  if (mentions) {
    params.set('mentions', mentions);
  }
  if (domain) {
    params.set('domain', domain);
  }
}

function pickSearchFilterParams(
  options?: SearchFilterParams,
): SearchFilterParams {
  return {
    author: options?.author,
    since: options?.since,
    until: options?.until,
    lang: options?.lang,
    has: options?.has,
    exclude: options?.exclude,
    mentions: options?.mentions,
    domain: options?.domain,
  };
}

interface SerializeFeedUrlOptions extends SearchFilterParams {
  tag?: string;
  listId?: string;
  sort?: FeedSort;
  query?: string;
  page?: number;
  includeFollowingSort: boolean;
}

function serializeFeedUrl(options: SerializeFeedUrlOptions): string {
  const tag = options.tag?.trim() ?? '';
  const listId = options.listId?.trim() ?? '';
  const sort = options.sort ?? 'latest';
  const query = options.query?.trim() ?? '';
  const page = options.page ?? 1;

  const basePath = tag ? `/topics/${encodeURIComponent(tag)}` : '/';
  const params = new URLSearchParams();
  if (listId) {
    params.set('listId', listId);
  } else if (
    sort === 'hot' ||
    (options.includeFollowingSort && sort === 'following')
  ) {
    params.set('sort', sort);
  }
  if (query) {
    params.set('q', query);
  }
  appendSearchFilterParams(params, options);
  if (Number.isInteger(page) && page > 1) {
    params.set('page', String(page));
  }
  const search = params.toString();
  return search ? `${basePath}?${search}` : basePath;
}

export interface FeedHrefOptions extends SearchFilterParams {
  tag?: string;
  listId?: string;
  sort?: FeedSort;
  page?: number;
  q?: string;
}

export function buildFeedHref(options?: FeedHrefOptions): string {
  return serializeFeedUrl({
    tag: options?.tag,
    listId: options?.listId,
    sort: options?.sort,
    query: options?.q,
    ...pickSearchFilterParams(options),
    page: options?.page,
    includeFollowingSort: false,
  });
}

export interface FeedBrowserUrlOptions extends SearchFilterParams {
  tag?: string;
  listId?: string;
  sort?: FeedSort;
  query?: string;
  page?: number;
  searchTab?: SearchTab;
}

export interface SearchBrowserUrlOptions extends SearchFilterParams {
  query?: string;
  tab?: SearchTab;
  sort?: FeedSort;
  page?: number;
}

export function buildSearchBrowserUrl(
  options?: SearchBrowserUrlOptions,
): string {
  const query = options?.query?.trim() ?? '';
  const tab = options?.tab ?? 'all';
  const sort = options?.sort ?? 'latest';
  const page = options?.page ?? 1;

  const params = new URLSearchParams();
  if (query) {
    params.set('q', query);
  }
  params.set('tab', tab);
  appendSearchFilterParams(params, options);
  if (sort === 'hot' || sort === 'following') {
    params.set('sort', sort);
  }
  if (Number.isInteger(page) && page > 1) {
    params.set('page', String(page));
  }
  const search = params.toString();
  return search ? `/search?${search}` : '/search';
}

export function buildFeedBrowserUrl(options?: FeedBrowserUrlOptions): string {
  return serializeFeedUrl({
    tag: options?.tag,
    listId: options?.listId,
    sort: options?.sort,
    query: options?.query,
    ...pickSearchFilterParams(options),
    page: options?.page,
    includeFollowingSort: true,
  });
}

export function buildTopicHref(
  tag: string,
  options?: Omit<FeedHrefOptions, 'tag'>,
): string {
  return buildFeedHref({
    tag,
    sort: options?.sort,
    page: options?.page,
    q: options?.q,
    ...pickSearchFilterParams(options),
  });
}

export function buildTopicRssHref(tag: string): string {
  return `/topics/${encodeURIComponent(tag.trim())}/rss.xml`;
}

export function buildUserRssHref(userId: string): string {
  return `/users/${encodeURIComponent(userId.trim())}/rss.xml`;
}

export function buildTopicsIndexHref(page = 1): string {
  return Number.isInteger(page) && page > 1
    ? `/topics?page=${page}`
    : '/topics';
}

export function buildPostHref(
  postId: string,
  options?: { commentId?: string | null; history?: boolean },
): string {
  const basePath = `/posts/${encodeURIComponent(postId)}`;
  const commentId = options?.commentId?.trim();
  const openHistory = Boolean(options?.history);
  if (!commentId && !openHistory) return basePath;
  const params = new URLSearchParams();
  if (commentId) {
    params.set('commentId', commentId);
  }
  if (openHistory) {
    params.set('history', '1');
  }
  return `${basePath}?${params.toString()}`;
}

export function buildUserHref(userId: string, page = 1): string {
  const basePath = `/users/${encodeURIComponent(userId)}`;
  return Number.isInteger(page) && page > 1
    ? `${basePath}?page=${page}`
    : basePath;
}

export function buildModerationListHref(listId: string): string {
  return `/moderation-lists/${encodeURIComponent(listId)}`;
}

export function buildStarterPacksIndexHref(page = 1): string {
  return Number.isInteger(page) && page > 1
    ? `/starter-packs?page=${page}`
    : '/starter-packs';
}

export function getBrowserUrlForView(
  nav: ActiveNav,
  profileId: string | null,
  currentUserId?: string,
  feedOpts?: FeedBrowserUrlOptions,
): string {
  if (nav === 'search') {
    return buildSearchBrowserUrl({
      query: feedOpts?.query,
      tab: feedOpts?.searchTab,
      ...pickSearchFilterParams(feedOpts),
      sort: feedOpts?.sort,
      page: feedOpts?.page,
    });
  }
  if (nav === 'bookmarks') return '/bookmarks';
  if (nav === 'notifications') return '/notifications';
  if (nav === 'messages') return '/messages';
  if (nav === 'topics') return buildTopicsIndexHref(feedOpts?.page);
  if (nav === 'starter_packs') {
    return buildStarterPacksIndexHref(feedOpts?.page);
  }
  if (nav === 'profile') {
    if (!profileId || profileId === 'me' || profileId === currentUserId) {
      return '/profile';
    }
    return buildUserHref(profileId, feedOpts?.page);
  }
  return buildFeedBrowserUrl({
    tag: feedOpts?.tag,
    listId: feedOpts?.listId,
    sort: feedOpts?.sort,
    query: feedOpts?.query,
    ...pickSearchFilterParams(feedOpts),
    page: feedOpts?.page,
  });
}

export function buildStarterPackHref(packId: string): string {
  return `/starter-packs/${encodeURIComponent(packId)}`;
}

export function buildCuratedListHref(listId: string): string {
  return `/lists/${encodeURIComponent(listId)}`;
}

export const DEFAULT_INDEX_ROBOTS = 'index, follow, max-image-preview:large';
export const PROTECTED_MEDIA_INDEX_ROBOTS =
  'index, follow, max-image-preview:none';
export const NOINDEX_FOLLOW_ROBOTS = 'noindex, follow';
export const NOINDEX_ROBOTS = 'noindex, nofollow';
export {
  MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
  MIN_INDEXABLE_TOPIC_POSTS,
  NON_INDEXABLE_FEED_FILTER_PARAMS,
  NON_INDEXABLE_USER_FILTER_PARAMS,
};

export interface CanonicalPathOptions extends SearchFilterParams {
  activeNav: ActiveNav;
  detailPostId: string | null;
  detailPostNotFound?: boolean;
  detailPostRestrictedForLoggedOut?: boolean;
  viewingUserId: string | null;
  profileNotFound?: boolean;
  profileIsPrivate?: boolean;
  profileNoindex?: boolean;
  profileRestrictedForLoggedOut?: boolean;
  profileHasFilterQuery?: boolean;
  starterPackId?: string | null;
  starterPackNotFound?: boolean;
  starterPackRestrictedForLoggedOut?: boolean;
  curatedListId?: string | null;
  curatedListNotFound?: boolean;
  curatedListRestrictedForLoggedOut?: boolean;
  curatedListVisibility?: 'private' | 'unlisted' | 'public';
  currentUserId?: string;
  activeTag?: string;
  listId?: string;
  list?: string;
  query?: string;
  sort?: FeedSort;
  page?: number;
  totalPages?: number;
  isOutOfRange?: boolean;
}

function isOutOfRangePage(
  page: number | undefined,
  isOutOfRange?: boolean,
  totalPages?: number,
): boolean {
  if (isOutOfRange) return true;
  if (
    typeof page !== 'number' ||
    !Number.isInteger(page) ||
    page <= 1 ||
    typeof totalPages !== 'number' ||
    !Number.isFinite(totalPages) ||
    totalPages < 0
  ) {
    return false;
  }
  const effectiveTotalPages = Math.max(1, Math.floor(totalPages));
  return page > effectiveTotalPages;
}

export function hasNonIndexableProfileSearch(search: string): boolean {
  if (!search) return false;
  return hasNonIndexableUserSearchParams(new URLSearchParams(search));
}

function hasNonIndexableProfileFilter(options: CanonicalPathOptions): boolean {
  if (typeof options.profileHasFilterQuery === 'boolean') {
    return options.profileHasFilterQuery;
  }
  return Boolean(options.query?.trim() || options.activeTag?.trim());
}

function hasNonIndexableFeedFilter(options: CanonicalPathOptions): boolean {
  return hasNonIndexableFeedFilterState(options, { includeHotSort: true });
}

export interface FeedNextPageHrefOptions extends SearchFilterParams {
  activeNav: ActiveNav;
  activeTag?: string;
  listId?: string;
  query?: string;
  sort?: FeedSort;
  hasMore: boolean;
  baseOffset: number;
  loadedCount: number;
  pageSize: number;
}

export function buildFeedNextPageHref(
  options: FeedNextPageHrefOptions,
): string | null {
  if (
    options.activeNav !== 'feed' ||
    !options.hasMore ||
    hasNonIndexableFeedFilterState(options, { includeHotSort: true })
  ) {
    return null;
  }
  const nextPage =
    Math.floor((options.baseOffset + options.loadedCount) / options.pageSize) +
    1;
  return buildFeedHref({
    tag: options.activeTag,
    sort: 'latest',
    page: Math.max(2, nextPage),
  });
}

function isNonIndexableNav(activeNav: ActiveNav): boolean {
  return (
    activeNav === 'search' ||
    activeNav === 'bookmarks' ||
    activeNav === 'notifications' ||
    activeNav === 'messages' ||
    activeNav === 'moderation_list' ||
    activeNav === 'not_found'
  );
}

function isNonIndexableProfileTarget(
  options: Pick<
    CanonicalPathOptions,
    | 'profileNotFound'
    | 'profileIsPrivate'
    | 'profileNoindex'
    | 'profileRestrictedForLoggedOut'
    | 'viewingUserId'
    | 'currentUserId'
  >,
): boolean {
  if (
    options.profileNotFound ||
    options.profileIsPrivate ||
    options.profileNoindex ||
    options.profileRestrictedForLoggedOut
  ) {
    return true;
  }
  const profileId = options.viewingUserId;
  return (
    !profileId ||
    profileId === 'me' ||
    Boolean(options.currentUserId && profileId === options.currentUserId)
  );
}

export function resolveCanonicalPath(
  options: CanonicalPathOptions,
): string | null {
  if (options.detailPostId) {
    if (
      options.detailPostNotFound ||
      options.detailPostRestrictedForLoggedOut
    ) {
      return null;
    }
    return buildPostHref(options.detailPostId);
  }

  if (isNonIndexableNav(options.activeNav)) {
    return null;
  }

  const outOfRange = isOutOfRangePage(
    options.page,
    options.isOutOfRange,
    options.totalPages,
  );
  const canonicalPage = outOfRange ? 1 : options.page;

  if (options.activeNav === 'profile') {
    const profileId = options.viewingUserId;
    if (!profileId || isNonIndexableProfileTarget(options)) {
      return null;
    }
    if (hasNonIndexableProfileFilter(options)) {
      return buildUserHref(profileId, 1);
    }
    return buildUserHref(profileId, canonicalPage);
  }

  if (options.activeNav === 'starter_packs') {
    return buildStarterPacksIndexHref(canonicalPage);
  }

  if (options.activeNav === 'starter_pack') {
    if (
      options.starterPackNotFound ||
      options.starterPackRestrictedForLoggedOut
    ) {
      return null;
    }
    const packId = options.starterPackId?.trim();
    return packId ? buildStarterPackHref(packId) : null;
  }

  if (options.activeNav === 'curated_list') {
    if (
      options.curatedListNotFound ||
      options.curatedListRestrictedForLoggedOut ||
      options.curatedListVisibility === 'unlisted' ||
      options.curatedListVisibility === 'private'
    ) {
      return null;
    }
    const listId = options.curatedListId?.trim();
    return listId ? buildCuratedListHref(listId) : null;
  }

  if (options.activeNav === 'topics') {
    return buildTopicsIndexHref(canonicalPage);
  }

  const trimmedTag = options.activeTag?.trim() ?? '';
  if (hasNonIndexableFeedFilter(options)) {
    return trimmedTag ? `/topics/${encodeURIComponent(trimmedTag)}` : '/';
  }

  return buildFeedHref({
    tag: trimmedTag,
    sort: 'latest',
    page: canonicalPage,
  });
}

export interface RobotsDirectiveOptions extends CanonicalPathOptions {
  detailPostVisibility?: string;
  detailPostAuthorNoindex?: boolean;
  detailPostHasContentProtection?: boolean;
  profilePostsCount?: number;
  totalItems?: number;
  isThinContent?: boolean;
  starterPackMembersCount?: number;
  starterPackCreatorIsPrivate?: boolean;
  starterPackCreatorNoindex?: boolean;
  curatedListMembersCount?: number;
  curatedListCreatorIsPrivate?: boolean;
  curatedListCreatorNoindex?: boolean;
}

export function resolveRobotsDirective(
  options: RobotsDirectiveOptions,
): string {
  if (options.detailPostId) {
    if (
      options.detailPostNotFound ||
      options.detailPostRestrictedForLoggedOut ||
      options.detailPostAuthorNoindex
    ) {
      return NOINDEX_ROBOTS;
    }
    if (
      options.detailPostVisibility &&
      options.detailPostVisibility !== 'public'
    ) {
      return NOINDEX_ROBOTS;
    }
    return options.detailPostHasContentProtection
      ? PROTECTED_MEDIA_INDEX_ROBOTS
      : DEFAULT_INDEX_ROBOTS;
  }

  if (isNonIndexableNav(options.activeNav)) {
    return NOINDEX_ROBOTS;
  }

  const outOfRange = isOutOfRangePage(
    options.page,
    options.isOutOfRange,
    options.totalPages,
  );

  if (options.activeNav === 'profile') {
    if (options.profileNoindex || isNonIndexableProfileTarget(options)) {
      return NOINDEX_ROBOTS;
    }
    if (
      outOfRange ||
      hasNonIndexableProfileFilter(options) ||
      options.isThinContent ||
      (typeof options.profilePostsCount === 'number' &&
        options.profilePostsCount === 0)
    ) {
      return NOINDEX_FOLLOW_ROBOTS;
    }
    return DEFAULT_INDEX_ROBOTS;
  }

  if (options.activeNav === 'starter_pack') {
    if (
      options.starterPackNotFound ||
      options.starterPackRestrictedForLoggedOut ||
      !options.starterPackId?.trim() ||
      options.starterPackCreatorNoindex
    ) {
      return NOINDEX_ROBOTS;
    }
    if (
      options.isThinContent ||
      options.starterPackCreatorIsPrivate ||
      (typeof options.starterPackMembersCount === 'number' &&
        options.starterPackMembersCount === 0)
    ) {
      return NOINDEX_FOLLOW_ROBOTS;
    }
    return DEFAULT_INDEX_ROBOTS;
  }

  if (options.activeNav === 'curated_list') {
    if (
      options.curatedListNotFound ||
      options.curatedListRestrictedForLoggedOut ||
      !options.curatedListId?.trim() ||
      options.curatedListVisibility === 'unlisted' ||
      options.curatedListVisibility === 'private' ||
      options.curatedListCreatorNoindex
    ) {
      return NOINDEX_ROBOTS;
    }
    if (
      options.isThinContent ||
      options.curatedListCreatorIsPrivate ||
      (typeof options.curatedListMembersCount === 'number' &&
        options.curatedListMembersCount === 0)
    ) {
      return NOINDEX_FOLLOW_ROBOTS;
    }
    return DEFAULT_INDEX_ROBOTS;
  }

  const hasFilter = hasNonIndexableFeedFilter(options);

  if (options.activeNav === 'starter_packs') {
    if (
      outOfRange ||
      hasFilter ||
      options.isThinContent ||
      (typeof options.totalItems === 'number' && options.totalItems === 0)
    ) {
      return NOINDEX_FOLLOW_ROBOTS;
    }
    return DEFAULT_INDEX_ROBOTS;
  }

  if (options.activeNav === 'topics') {
    if (outOfRange || hasFilter || options.isThinContent) {
      return NOINDEX_FOLLOW_ROBOTS;
    }
    return DEFAULT_INDEX_ROBOTS;
  }

  const trimmedTag = options.activeTag?.trim() ?? '';
  const isThinTopic =
    Boolean(trimmedTag) &&
    typeof options.totalItems === 'number' &&
    !isIndexableTopic(trimmedTag, options.totalItems);

  if (outOfRange || hasFilter || options.isThinContent || isThinTopic) {
    return NOINDEX_FOLLOW_ROBOTS;
  }

  return DEFAULT_INDEX_ROBOTS;
}

export interface PaginationLinksResult {
  prevPath: string | null;
  nextPath: string | null;
}

export function resolvePaginationLinks(
  options: CanonicalPathOptions,
): PaginationLinksResult {
  if (
    options.detailPostId ||
    isNonIndexableNav(options.activeNav) ||
    options.activeNav === 'post' ||
    options.activeNav === 'starter_pack' ||
    options.activeNav === 'curated_list'
  ) {
    return { prevPath: null, nextPath: null };
  }

  const page =
    typeof options.page === 'number' &&
    Number.isInteger(options.page) &&
    options.page >= 1
      ? options.page
      : 1;
  const outOfRange = isOutOfRangePage(
    page,
    options.isOutOfRange,
    options.totalPages,
  );
  if (outOfRange) {
    return { prevPath: null, nextPath: null };
  }

  const effectiveTotalPages =
    typeof options.totalPages === 'number' &&
    Number.isFinite(options.totalPages) &&
    options.totalPages >= 0
      ? Math.max(1, Math.floor(options.totalPages))
      : null;
  if (effectiveTotalPages === null) {
    return { prevPath: null, nextPath: null };
  }

  if (options.activeNav === 'profile') {
    const profileId = options.viewingUserId;
    if (
      !profileId ||
      isNonIndexableProfileTarget(options) ||
      hasNonIndexableProfileFilter(options)
    ) {
      return { prevPath: null, nextPath: null };
    }
    return {
      prevPath: page > 1 ? buildUserHref(profileId, page - 1) : null,
      nextPath:
        page < effectiveTotalPages ? buildUserHref(profileId, page + 1) : null,
    };
  }

  if (hasNonIndexableFeedFilter(options)) {
    return { prevPath: null, nextPath: null };
  }

  if (options.activeNav === 'topics') {
    return {
      prevPath: page > 1 ? buildTopicsIndexHref(page - 1) : null,
      nextPath:
        page < effectiveTotalPages ? buildTopicsIndexHref(page + 1) : null,
    };
  }

  if (options.activeNav === 'starter_packs') {
    return {
      prevPath: page > 1 ? buildStarterPacksIndexHref(page - 1) : null,
      nextPath:
        page < effectiveTotalPages
          ? buildStarterPacksIndexHref(page + 1)
          : null,
    };
  }

  const trimmedTag = options.activeTag?.trim() ?? '';
  return {
    prevPath:
      page > 1
        ? buildFeedHref({ tag: trimmedTag, sort: 'latest', page: page - 1 })
        : null,
    nextPath:
      page < effectiveTotalPages
        ? buildFeedHref({ tag: trimmedTag, sort: 'latest', page: page + 1 })
        : null,
  };
}

export function resolveCommunityPageTitle(options: {
  activeNav: ActiveNav;
  siteName: string;
  activeTag: string;
  activeQuery?: string;
  sort: FeedSort;
  page: number;
  topicsPage: number;
  starterPacksPage?: number;
  profilePage?: number;
  detailPostMeta?: {
    title: string | null;
    notFound: boolean;
    restrictedForLoggedOut?: boolean;
  } | null;
  fallbackPostTitle?: string | null;
  viewingProfileMeta?: {
    nickname: string | null;
    notFound: boolean;
    isPrivate?: boolean;
    restrictedForLoggedOut?: boolean;
  } | null;
  fallbackProfileNickname?: string | null;
  starterPackMeta?: {
    title?: string;
    creatorNickname?: string;
    notFound?: boolean;
    restrictedForLoggedOut?: boolean;
  } | null;
  curatedListMeta?: {
    name?: string;
    creatorNickname?: string;
    notFound?: boolean;
    restrictedForLoggedOut?: boolean;
  } | null;
}): string | null {
  const {
    activeNav,
    siteName,
    activeTag,
    sort,
    page,
    topicsPage,
    starterPacksPage = 1,
    profilePage = 1,
    detailPostMeta,
    fallbackPostTitle,
    viewingProfileMeta,
    fallbackProfileNickname,
    starterPackMeta,
    curatedListMeta,
  } = options;
  if (activeNav === 'post') {
    if (detailPostMeta?.restrictedForLoggedOut) {
      return `登录查看动态 - ${siteName}`;
    }
    if (detailPostMeta?.title) return `${detailPostMeta.title} | ${siteName}`;
    if (detailPostMeta?.notFound) return `帖子不存在 - ${siteName}`;
    return fallbackPostTitle ? `${fallbackPostTitle} | ${siteName}` : null;
  }
  if (activeNav === 'profile') {
    if (viewingProfileMeta?.restrictedForLoggedOut) {
      return `登录查看用户主页 - ${siteName}`;
    }
    const showProfilePageSuffix =
      Number.isInteger(profilePage) &&
      profilePage > 1 &&
      !viewingProfileMeta?.isPrivate;
    if (viewingProfileMeta?.nickname) {
      return showProfilePageSuffix
        ? `${viewingProfileMeta.nickname}的主页 - 第 ${profilePage} 页 - ${siteName}`
        : `${viewingProfileMeta.nickname}的主页 - ${siteName}`;
    }
    if (viewingProfileMeta?.notFound) return `用户不存在 - ${siteName}`;
    if (fallbackProfileNickname) {
      return showProfilePageSuffix
        ? `${fallbackProfileNickname}的主页 - 第 ${profilePage} 页 - ${siteName}`
        : `${fallbackProfileNickname}的主页 - ${siteName}`;
    }
    return null;
  }
  if (activeNav === 'topics') {
    return topicsPage > 1
      ? `热门话题目录 - 第 ${topicsPage} 页 - ${siteName}`
      : `热门话题目录 - ${siteName}`;
  }
  if (activeNav === 'starter_packs') {
    return starterPacksPage > 1
      ? `推荐关注包目录 - 第 ${starterPacksPage} 页 - ${siteName}`
      : `推荐关注包目录 - ${siteName}`;
  }
  if (activeNav === 'search') {
    const trimmedQuery = options.activeQuery?.trim() ?? '';
    return trimmedQuery
      ? `搜索「${trimmedQuery}」 - ${siteName}`
      : `站内搜索 - ${siteName}`;
  }
  if (activeNav === 'bookmarks') return `我的收藏 - ${siteName}`;
  if (activeNav === 'notifications') return `消息通知 - ${siteName}`;
  if (activeNav === 'messages') return `站内私信 - ${siteName}`;
  if (activeNav === 'moderation_list') return `公开治理名单 - ${siteName}`;
  if (activeNav === 'not_found') return `页面未找到 - ${siteName}`;
  if (activeNav === 'starter_pack') {
    if (starterPackMeta?.restrictedForLoggedOut) {
      return `登录查看关注包 - ${siteName}`;
    }
    if (starterPackMeta?.title && starterPackMeta.creatorNickname) {
      return `${starterPackMeta.title} - ${starterPackMeta.creatorNickname}的关注包 - ${siteName}`;
    }
    if (starterPackMeta?.notFound) {
      return `关注包不存在 - ${siteName}`;
    }
    return null;
  }
  if (activeNav === 'curated_list') {
    if (curatedListMeta?.restrictedForLoggedOut) {
      return `登录查看列表 - ${siteName}`;
    }
    if (curatedListMeta?.name && curatedListMeta.creatorNickname) {
      return `${curatedListMeta.name} - ${curatedListMeta.creatorNickname}的策展列表 - ${siteName}`;
    }
    if (curatedListMeta?.name) {
      return `${curatedListMeta.name} - ${siteName}`;
    }
    if (curatedListMeta?.notFound) {
      return `列表不存在或无权访问 - ${siteName}`;
    }
    return null;
  }
  if (activeNav === 'feed') {
    if (activeTag) {
      if (sort === 'hot') {
        return page > 1
          ? `#${activeTag} - 最热动态 - 第 ${page} 页 - ${siteName}`
          : `#${activeTag} - 最热动态 - ${siteName}`;
      }
      return page > 1
        ? `#${activeTag} - 第 ${page} 页 - ${siteName}`
        : `#${activeTag} - ${siteName}`;
    }
    if (sort === 'hot') {
      return page > 1
        ? `最热动态 - 第 ${page} 页 - ${siteName}`
        : `最热动态 - ${siteName}`;
    }
    if (page > 1) {
      return `第 ${page} 页 - ${siteName}`;
    }
    return siteName;
  }
  return null;
}

export type AdminTab =
  'reports' | 'tickets' | 'posts' | 'announcements' | 'trends' | 'settings';

export const ADMIN_TABS: readonly AdminTab[] = [
  'reports',
  'tickets',
  'posts',
  'announcements',
  'trends',
  'settings',
] as const;

export const DEFAULT_ADMIN_TAB: AdminTab = 'reports';

export function isAdminTab(value: string | null): value is AdminTab {
  return value !== null && (ADMIN_TABS as readonly string[]).includes(value);
}

export function parseAdminTab(search = ''): AdminTab {
  const params = new URLSearchParams(search);
  const raw = params.get('tab')?.trim() ?? null;
  return isAdminTab(raw) ? raw : DEFAULT_ADMIN_TAB;
}

export function buildAdminTabHref(tab: AdminTab, pathname = '/admin'): string {
  const basePath = pathname === '/admin/' ? '/admin' : pathname || '/admin';
  const params = new URLSearchParams();
  params.set('tab', tab);
  return `${basePath}?${params.toString()}`;
}

export function isModifiedClick(e: React.MouseEvent): boolean {
  return (
    e.defaultPrevented ||
    e.button !== 0 ||
    e.metaKey ||
    e.ctrlKey ||
    e.shiftKey ||
    e.altKey
  );
}

export function handleClientNavigation(
  e: React.MouseEvent,
  onNavigate: () => void,
): void {
  if (isModifiedClick(e)) return;
  e.preventDefault();
  onNavigate();
}
