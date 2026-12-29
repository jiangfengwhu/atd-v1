import { requestJson } from '@/lib/apiClient';
import type {
  PostItem,
  UserListItem,
  UserStarterPackItem,
} from '@/lib/apiTypes';
import type { FeedSort, SearchTab } from '@/lib/routes';

export interface UnifiedSearchUserItem {
  id: string;
  nickname: string;
  handle?: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  followersCount: number;
  isPrivate: boolean;
  isBot?: boolean;
  isOfficial: boolean;
  officialBadge?: string;
  isSelf: boolean;
  isFollowing: boolean;
  hasRequestedFollow: boolean;
  followsYou: boolean;
}

export interface UnifiedSearchTopicItem {
  tag: string;
  postsCount: number;
  heatScore: number;
  isFollowing: boolean;
}

export interface UnifiedSearchSection<T> {
  items: T[];
  total: number;
  hasMore: boolean;
  error?: string;
}

export interface UnifiedSearchAllResponse {
  query: string;
  type: 'all';
  sections: {
    posts: UnifiedSearchSection<PostItem>;
    users: UnifiedSearchSection<UnifiedSearchUserItem>;
    topics: UnifiedSearchSection<UnifiedSearchTopicItem>;
    lists: UnifiedSearchSection<UserListItem>;
    starter_packs: UnifiedSearchSection<UserStarterPackItem>;
  };
}

export interface UnifiedSearchSingleResponse<T> {
  query: string;
  type: Exclude<SearchTab, 'all'>;
  items: T[];
  total: number;
  hasMore: boolean;
  limit: number;
  offset: number;
}

export interface SearchSuggestionsResponse {
  query: string;
  users: UnifiedSearchUserItem[];
  topics: UnifiedSearchTopicItem[];
}

export interface UnifiedSearchParams {
  q?: string;
  type: SearchTab;
  limit?: number;
  offset?: number;
  page?: number;
  author?: string;
  since?: string;
  until?: string;
  lang?: string;
  has?: string;
  exclude?: string;
  mentions?: string;
  domain?: string;
  sort?: FeedSort;
}

function buildSearchParams(params: UnifiedSearchParams): string {
  const sp = new URLSearchParams();
  if (params.q) sp.set('q', params.q);
  sp.set('type', params.type);
  if (params.limit !== undefined) sp.set('limit', String(params.limit));
  if (params.offset !== undefined) sp.set('offset', String(params.offset));
  if (params.page !== undefined) sp.set('page', String(params.page));
  if (params.author) sp.set('author', params.author);
  if (params.since) sp.set('since', params.since);
  if (params.until) sp.set('until', params.until);
  if (params.lang) sp.set('lang', params.lang);
  if (params.has) sp.set('has', params.has);
  if (params.exclude) sp.set('exclude', params.exclude);
  if (params.mentions) sp.set('mentions', params.mentions);
  if (params.domain) sp.set('domain', params.domain);
  if (params.sort) sp.set('sort', params.sort);
  return sp.toString();
}

export const searchAllEntities = (
  params: Omit<UnifiedSearchParams, 'type'>,
  options?: { signal?: AbortSignal },
) =>
  requestJson<UnifiedSearchAllResponse>(
    `/api/search?${buildSearchParams({ ...params, type: 'all' })}`,
    {
      signal: options?.signal,
      skipUnauthorizedEvent: true,
    },
  );

export const searchSingleEntity = <T>(
  params: UnifiedSearchParams & { type: Exclude<SearchTab, 'all'> },
  options?: { signal?: AbortSignal },
) =>
  requestJson<UnifiedSearchSingleResponse<T>>(
    `/api/search?${buildSearchParams(params)}`,
    {
      signal: options?.signal,
      skipUnauthorizedEvent: true,
    },
  );

export const getSearchSuggestions = (
  q: string,
  limit = 4,
  options?: { signal?: AbortSignal },
) => {
  const sp = new URLSearchParams();
  sp.set('q', q);
  sp.set('limit', String(limit));
  return requestJson<SearchSuggestionsResponse>(
    `/api/search/suggestions?${sp.toString()}`,
    {
      signal: options?.signal,
      skipUnauthorizedEvent: true,
    },
  );
};
