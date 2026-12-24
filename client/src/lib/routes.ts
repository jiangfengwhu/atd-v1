import type * as React from 'react';

export type ActiveNav =
  | 'feed'
  | 'topics'
  | 'post'
  | 'bookmarks'
  | 'notifications'
  | 'messages'
  | 'profile'
  | 'moderation_list';

export type FeedSort = 'latest' | 'hot' | 'following';

export interface RouteState {
  view: ActiveNav;
  profileUserId: string | null;
  detailPostId: string | null;
  detailCommentId: string | null;
  moderationListId: string | null;
  activeTag: string;
  listId: string;
  query: string;
  author: string;
  since: string;
  until: string;
  lang: string;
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
};

function createRouteState(overrides?: Partial<RouteState>): RouteState {
  return {
    view: 'feed',
    profileUserId: null,
    detailPostId: null,
    detailCommentId: null,
    moderationListId: null,
    activeTag: '',
    listId: '',
    ...EMPTY_SEARCH_FILTERS,
    sort: 'latest',
    page: 1,
    ...overrides,
  };
}

export function parseRouteLocation(pathname: string, search = ''): RouteState {
  const params = new URLSearchParams(search);
  const sort = parseFeedSort(params.get('sort'));
  const page = parsePositivePage(params.get('page'));
  const listId = params.get('listId')?.trim() ?? '';
  const query = params.get('q')?.trim() ?? '';
  const author = params.get('author')?.trim() ?? '';
  const since = params.get('since')?.trim() ?? '';
  const until = params.get('until')?.trim() ?? '';
  const lang = params.get('lang')?.trim().toLowerCase() ?? '';

  if (pathname === '/bookmarks') {
    return createRouteState({ view: 'bookmarks' });
  }
  if (pathname === '/notifications') {
    return createRouteState({ view: 'notifications' });
  }
  if (pathname === '/messages') {
    return createRouteState({ view: 'messages' });
  }
  if (pathname === '/profile') {
    return createRouteState({ view: 'profile', profileUserId: 'me' });
  }
  if (pathname.startsWith('/users/')) {
    const rawSegment = pathname.slice('/users/'.length).split('/')[0] ?? '';
    const decoded = safeDecodeURIComponent(rawSegment)?.trim();
    if (decoded) {
      return createRouteState({
        view: 'profile',
        profileUserId: decoded,
        page,
      });
    }
  }
  if (pathname.startsWith('/posts/')) {
    const rawSegment = pathname.slice('/posts/'.length).split('/')[0] ?? '';
    const decoded = safeDecodeURIComponent(rawSegment)?.trim();
    if (decoded) {
      const commentId = params.get('commentId')?.trim() || null;
      return createRouteState({
        view: 'post',
        detailPostId: decoded,
        detailCommentId: commentId,
      });
    }
  }
  if (pathname.startsWith('/moderation-lists/')) {
    const rawSegment =
      pathname.slice('/moderation-lists/'.length).split('/')[0] ?? '';
    const decoded = safeDecodeURIComponent(rawSegment)?.trim();
    if (decoded) {
      return createRouteState({
        view: 'moderation_list',
        moderationListId: decoded,
      });
    }
  }
  if (pathname === '/topics' || pathname === '/topics/') {
    return createRouteState({ view: 'topics', page });
  }
  if (pathname.startsWith('/topics/')) {
    const rawSegment = pathname.slice('/topics/'.length).split('/')[0] ?? '';
    const decoded = safeDecodeURIComponent(rawSegment)?.trim();
    if (decoded) {
      return createRouteState({
        activeTag: decoded,
        listId,
        query,
        author,
        since,
        until,
        lang,
        sort,
        page,
      });
    }
    return createRouteState();
  }

  const legacyTag = params.get('tag')?.trim() ?? '';
  return createRouteState({
    activeTag: legacyTag,
    listId,
    query,
    author,
    since,
    until,
    lang,
    sort,
    page,
  });
}

interface SerializeFeedUrlOptions {
  tag?: string;
  listId?: string;
  sort?: FeedSort;
  query?: string;
  author?: string;
  since?: string;
  until?: string;
  lang?: string;
  page?: number;
  includeFollowingSort: boolean;
}

function serializeFeedUrl(options: SerializeFeedUrlOptions): string {
  const tag = options.tag?.trim() ?? '';
  const listId = options.listId?.trim() ?? '';
  const sort = options.sort ?? 'latest';
  const query = options.query?.trim() ?? '';
  const author = options.author?.trim() ?? '';
  const since = options.since?.trim() ?? '';
  const until = options.until?.trim() ?? '';
  const lang = options.lang?.trim().toLowerCase() ?? '';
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
  if (Number.isInteger(page) && page > 1) {
    params.set('page', String(page));
  }
  const search = params.toString();
  return search ? `${basePath}?${search}` : basePath;
}

export interface FeedHrefOptions {
  tag?: string;
  listId?: string;
  sort?: FeedSort;
  page?: number;
  q?: string;
  author?: string;
  since?: string;
  until?: string;
  lang?: string;
}

export function buildFeedHref(options?: FeedHrefOptions): string {
  return serializeFeedUrl({
    tag: options?.tag,
    listId: options?.listId,
    sort: options?.sort,
    query: options?.q,
    author: options?.author,
    since: options?.since,
    until: options?.until,
    lang: options?.lang,
    page: options?.page,
    includeFollowingSort: false,
  });
}

export interface FeedBrowserUrlOptions {
  tag?: string;
  listId?: string;
  sort?: FeedSort;
  query?: string;
  author?: string;
  since?: string;
  until?: string;
  lang?: string;
  page?: number;
}

export function buildFeedBrowserUrl(options?: FeedBrowserUrlOptions): string {
  return serializeFeedUrl({
    tag: options?.tag,
    listId: options?.listId,
    sort: options?.sort,
    query: options?.query,
    author: options?.author,
    since: options?.since,
    until: options?.until,
    lang: options?.lang,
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
    author: options?.author,
    since: options?.since,
    until: options?.until,
    lang: options?.lang,
  });
}

export function buildTopicRssHref(tag: string): string {
  return `/topics/${encodeURIComponent(tag.trim())}/rss.xml`;
}

export function buildTopicsIndexHref(page = 1): string {
  return Number.isInteger(page) && page > 1
    ? `/topics?page=${page}`
    : '/topics';
}

export function buildPostHref(
  postId: string,
  options?: { commentId?: string | null },
): string {
  const basePath = `/posts/${encodeURIComponent(postId)}`;
  const commentId = options?.commentId?.trim();
  if (!commentId) return basePath;
  const params = new URLSearchParams();
  params.set('commentId', commentId);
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

export interface CanonicalPathOptions {
  activeNav: ActiveNav;
  detailPostId: string | null;
  viewingUserId: string | null;
  currentUserId?: string;
  activeTag?: string;
  listId?: string;
  query?: string;
  author?: string;
  since?: string;
  until?: string;
  lang?: string;
  sort?: FeedSort;
  page?: number;
}

export function resolveCanonicalPath(
  options: CanonicalPathOptions,
): string | null {
  if (options.detailPostId) {
    return buildPostHref(options.detailPostId);
  }

  if (
    options.activeNav === 'bookmarks' ||
    options.activeNav === 'notifications' ||
    options.activeNav === 'messages' ||
    options.activeNav === 'moderation_list'
  ) {
    return null;
  }

  if (options.activeNav === 'profile') {
    const profileId = options.viewingUserId;
    if (
      !profileId ||
      profileId === 'me' ||
      (options.currentUserId && profileId === options.currentUserId)
    ) {
      return null;
    }
    return buildUserHref(profileId, options.page);
  }

  if (options.activeNav === 'topics') {
    return buildTopicsIndexHref(options.page);
  }

  const trimmedTag = options.activeTag?.trim() ?? '';
  const hasNonIndexableFilter = Boolean(
    options.listId?.trim() ||
      options.query?.trim() ||
      options.author?.trim() ||
      options.since?.trim() ||
      options.until?.trim() ||
      options.lang?.trim() ||
      options.sort === 'following' ||
      options.sort === 'hot',
  );

  if (hasNonIndexableFilter) {
    return trimmedTag ? `/topics/${encodeURIComponent(trimmedTag)}` : '/';
  }

  return buildFeedHref({
    tag: trimmedTag,
    sort: 'latest',
    page: options.page,
  });
}

export type AdminTab = 'reports' | 'tickets' | 'posts' | 'trends' | 'settings';

export const ADMIN_TABS: readonly AdminTab[] = [
  'reports',
  'tickets',
  'posts',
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
