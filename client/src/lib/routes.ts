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

export function parseRouteLocation(pathname: string, search = ''): RouteState {
  const params = new URLSearchParams(search);
  const sort = parseFeedSort(params.get('sort'));
  const page = parsePositivePage(params.get('page'));

  if (pathname === '/bookmarks') {
    return {
      view: 'bookmarks',
      profileUserId: null,
      detailPostId: null,
      detailCommentId: null,
      activeTag: '',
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
    sort,
    page,
  };
}

export function buildFeedHref(options?: {
  tag?: string;
  sort?: FeedSort;
  page?: number;
}): string {
  const tag = options?.tag?.trim() ?? '';
  const sort = options?.sort ?? 'latest';
  const page = options?.page ?? 1;

  const basePath = tag ? `/topics/${encodeURIComponent(tag)}` : '/';
  const params = new URLSearchParams();
  if (sort === 'hot') {
    params.set('sort', 'hot');
  }
  if (Number.isInteger(page) && page > 1) {
    params.set('page', String(page));
  }
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export function buildTopicHref(
  tag: string,
  options?: { sort?: FeedSort; page?: number },
): string {
  return buildFeedHref({
    tag,
    sort: options?.sort,
    page: options?.page,
  });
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
