import type * as React from 'react';

export type ActiveNav =
  'feed' | 'post' | 'bookmarks' | 'notifications' | 'messages' | 'profile';

export type FeedSort = 'latest' | 'hot' | 'following';

export interface RouteState {
  view: ActiveNav;
  profileUserId: string | null;
  detailPostId: string | null;
  detailCommentId: string | null;
  activeTag: string;
  listId: string;
  query: string;
  author: string;
  since: string;
  until: string;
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
};

export function parseRouteLocation(pathname: string, search = ''): RouteState {
  const params = new URLSearchParams(search);
  const sort = parseFeedSort(params.get('sort'));
  const page = parsePositivePage(params.get('page'));
  const listId = params.get('listId')?.trim() ?? '';
  const query = params.get('q')?.trim() ?? '';
  const author = params.get('author')?.trim() ?? '';
  const since = params.get('since')?.trim() ?? '';
  const until = params.get('until')?.trim() ?? '';

  if (pathname === '/bookmarks') {
    return {
      view: 'bookmarks',
      profileUserId: null,
      detailPostId: null,
      detailCommentId: null,
      activeTag: '',
      listId: '',
      ...EMPTY_SEARCH_FILTERS,
      sort: 'latest',
      page: 1,
    };
  }
  if (pathname === '/notifications') {
    return {
      view: 'notifications',
      profileUserId: null,
      detailPostId: null,
      detailCommentId: null,
      activeTag: '',
      listId: '',
      ...EMPTY_SEARCH_FILTERS,
      sort: 'latest',
      page: 1,
    };
  }
  if (pathname === '/messages') {
    return {
      view: 'messages',
      profileUserId: null,
      detailPostId: null,
      detailCommentId: null,
      activeTag: '',
      listId: '',
      ...EMPTY_SEARCH_FILTERS,
      sort: 'latest',
      page: 1,
    };
  }
  if (pathname === '/profile') {
    return {
      view: 'profile',
      profileUserId: 'me',
      detailPostId: null,
      detailCommentId: null,
      activeTag: '',
      listId: '',
      ...EMPTY_SEARCH_FILTERS,
      sort: 'latest',
      page: 1,
    };
  }
  if (pathname.startsWith('/users/')) {
    const rawSegment = pathname.slice('/users/'.length).split('/')[0] ?? '';
    const decoded = safeDecodeURIComponent(rawSegment)?.trim();
    if (decoded) {
      return {
        view: 'profile',
        profileUserId: decoded,
        detailPostId: null,
        detailCommentId: null,
        activeTag: '',
        listId: '',
        ...EMPTY_SEARCH_FILTERS,
        sort: 'latest',
        page: 1,
      };
    }
  }
  if (pathname.startsWith('/posts/')) {
    const rawSegment = pathname.slice('/posts/'.length).split('/')[0] ?? '';
    const decoded = safeDecodeURIComponent(rawSegment)?.trim();
    if (decoded) {
      const commentId = params.get('commentId')?.trim() || null;
      return {
        view: 'post',
        profileUserId: null,
        detailPostId: decoded,
        detailCommentId: commentId,
        activeTag: '',
        listId: '',
        ...EMPTY_SEARCH_FILTERS,
        sort: 'latest',
        page: 1,
      };
    }
  }
  if (pathname.startsWith('/topics/')) {
    const rawSegment = pathname.slice('/topics/'.length).split('/')[0] ?? '';
    const decoded = safeDecodeURIComponent(rawSegment)?.trim();
    if (decoded) {
      return {
        view: 'feed',
        profileUserId: null,
        detailPostId: null,
        detailCommentId: null,
        activeTag: decoded,
        listId,
        query,
        author,
        since,
        until,
        sort,
        page,
      };
    }
    return {
      view: 'feed',
      profileUserId: null,
      detailPostId: null,
      detailCommentId: null,
      activeTag: '',
      listId: '',
      ...EMPTY_SEARCH_FILTERS,
      sort: 'latest',
      page: 1,
    };
  }

  const legacyTag = params.get('tag')?.trim() ?? '';
  return {
    view: 'feed',
    profileUserId: null,
    detailPostId: null,
    detailCommentId: null,
    activeTag: legacyTag,
    listId,
    query,
    author,
    since,
    until,
    sort,
    page,
  };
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
}

export function buildFeedHref(options?: FeedHrefOptions): string {
  const tag = options?.tag?.trim() ?? '';
  const listId = options?.listId?.trim() ?? '';
  const sort = options?.sort ?? 'latest';
  const page = options?.page ?? 1;
  const q = options?.q?.trim() ?? '';
  const author = options?.author?.trim() ?? '';
  const since = options?.since?.trim() ?? '';
  const until = options?.until?.trim() ?? '';

  const basePath = tag ? `/topics/${encodeURIComponent(tag)}` : '/';
  const params = new URLSearchParams();
  if (listId) {
    params.set('listId', listId);
  } else if (sort === 'hot') {
    params.set('sort', 'hot');
  }
  if (q) {
    params.set('q', q);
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
  if (Number.isInteger(page) && page > 1) {
    params.set('page', String(page));
  }
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export interface FeedBrowserUrlOptions {
  tag?: string;
  listId?: string;
  sort?: FeedSort;
  query?: string;
  author?: string;
  since?: string;
  until?: string;
  page?: number;
}

export function buildFeedBrowserUrl(options?: FeedBrowserUrlOptions): string {
  const tag = options?.tag?.trim() ?? '';
  const listId = options?.listId?.trim() ?? '';
  const sort = options?.sort ?? 'latest';
  const query = options?.query?.trim() ?? '';
  const author = options?.author?.trim() ?? '';
  const since = options?.since?.trim() ?? '';
  const until = options?.until?.trim() ?? '';
  const page = options?.page ?? 1;

  const basePath = tag ? `/topics/${encodeURIComponent(tag)}` : '/';
  const params = new URLSearchParams();
  if (listId) {
    params.set('listId', listId);
  } else if (sort === 'hot' || sort === 'following') {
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
  if (Number.isInteger(page) && page > 1) {
    params.set('page', String(page));
  }
  const search = params.toString();
  return search ? `${basePath}?${search}` : basePath;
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
  });
}

export function buildTopicRssHref(tag: string): string {
  return `/topics/${encodeURIComponent(tag.trim())}/rss.xml`;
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

export function buildUserHref(userId: string): string {
  return `/users/${encodeURIComponent(userId)}`;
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
    options.activeNav === 'messages'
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
    return buildUserHref(profileId);
  }

  const trimmedTag = options.activeTag?.trim() ?? '';
  const hasNonIndexableFilter = Boolean(
    options.listId?.trim() ||
      options.query?.trim() ||
      options.author?.trim() ||
      options.since?.trim() ||
      options.until?.trim() ||
      options.sort === 'following',
  );

  if (hasNonIndexableFilter) {
    return trimmedTag ? `/topics/${encodeURIComponent(trimmedTag)}` : '/';
  }

  return buildFeedHref({
    tag: trimmedTag,
    sort: options.sort === 'hot' ? 'hot' : 'latest',
    page: options.page,
  });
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
