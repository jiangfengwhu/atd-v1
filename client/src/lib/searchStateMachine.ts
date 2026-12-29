import type { PostItem, UserListItem } from '@/lib/api';
import {
  applyPostSyncToList,
  type PostSyncPatch,
  type PostSyncPinContext,
  patchPostInList,
} from '@/lib/postSync';
import type { FeedSort, SearchTab } from '@/lib/routes';
import {
  applyThreadMuteStateToPosts,
  filterPostsExcludingSafetyUser,
} from '@/lib/safetySync';
import type {
  UnifiedSearchAllResponse,
  UnifiedSearchSingleResponse,
  UnifiedSearchUserItem,
} from '@/lib/searchApi';

export type SingleSearchTab = Exclude<SearchTab, 'all'>;

export type SectionCountsMap = Partial<Record<SingleSearchTab, number>>;
export type SectionHasMoreMap = Partial<Record<SingleSearchTab, boolean>>;

export interface ScopedSectionCounts {
  criteriaKey: string;
  counts: SectionCountsMap;
  boundedHasMore?: SectionHasMoreMap;
}

export function isBoundedCountSection(
  total: number,
  hasMore: boolean,
  loadedCount?: number,
): boolean {
  return Boolean(
    hasMore && (loadedCount === undefined || total <= loadedCount),
  );
}

export function formatSearchSectionCount(
  total: number,
  hasMore: boolean,
  loadedCount?: number,
): string {
  return isBoundedCountSection(total, hasMore, loadedCount)
    ? `${total}+`
    : String(total);
}

export function formatSearchTabCountBadge(
  count: number,
  isBoundedMore: boolean,
): string {
  if (count > 99) return '99+';
  return isBoundedMore ? `${count}+` : String(count);
}

export interface SearchCriteriaInput {
  query: string;
  authorFilter?: string;
  sinceFilter?: string;
  untilFilter?: string;
  langFilter?: string;
  hasFilter?: string;
  excludeFilter?: string;
  mentionsFilter?: string;
  domainFilter?: string;
  sort?: FeedSort;
  authRevision?: number;
}

export const POST_ONLY_SEARCH_OPERATOR_RE =
  /(?:^|\s)(?:-?(?:from|has|mentions|domain):|(?:since|until|lang|in):|-(?:#|"|\S))/i;

export function hasPostOperator(query: string): boolean {
  const trimmed = query.trim();
  if (!trimmed) return false;
  return POST_ONLY_SEARCH_OPERATOR_RE.test(trimmed);
}

export function hasStructuredPostFilters(
  criteria: Pick<
    SearchCriteriaInput,
    | 'authorFilter'
    | 'sinceFilter'
    | 'untilFilter'
    | 'langFilter'
    | 'hasFilter'
    | 'excludeFilter'
    | 'mentionsFilter'
    | 'domainFilter'
  >,
): boolean {
  return Boolean(
    criteria.authorFilter ||
      criteria.sinceFilter ||
      criteria.untilFilter ||
      criteria.langFilter ||
      criteria.hasFilter ||
      criteria.excludeFilter ||
      criteria.mentionsFilter ||
      criteria.domainFilter,
  );
}

export function hasPostOnlyFilters(criteria: SearchCriteriaInput): boolean {
  return hasStructuredPostFilters(criteria) || hasPostOperator(criteria.query);
}

export function shouldShowPostOnlyFiltersNotice(
  activeTab: SearchTab,
  criteria: SearchCriteriaInput,
): boolean {
  return (
    activeTab !== 'all' && activeTab !== 'posts' && hasPostOnlyFilters(criteria)
  );
}

export function buildSearchCriteriaKey(criteria: SearchCriteriaInput): string {
  return JSON.stringify([
    criteria.query.trim(),
    criteria.authorFilter ?? '',
    criteria.sinceFilter ?? '',
    criteria.untilFilter ?? '',
    criteria.langFilter ?? '',
    criteria.hasFilter ?? '',
    criteria.excludeFilter ?? '',
    criteria.mentionsFilter ?? '',
    criteria.domainFilter ?? '',
    criteria.sort ?? 'latest',
    criteria.authRevision ?? 0,
  ]);
}

export function getAllPostsSectionError(
  allData: UnifiedSearchAllResponse | null,
): string | null {
  const raw = allData?.sections.posts.error;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function hasAllTabVisibleContent(
  allData: UnifiedSearchAllResponse | null,
): boolean {
  if (!allData) return false;
  return Boolean(
    allData.sections.users.items.length > 0 ||
      allData.sections.topics.items.length > 0 ||
      allData.sections.lists.items.length > 0 ||
      allData.sections.starter_packs.items.length > 0 ||
      allData.sections.posts.items.length > 0 ||
      getAllPostsSectionError(allData) !== null,
  );
}

export function getVisibleSectionCounts(
  scoped: ScopedSectionCounts,
  currentCriteriaKey: string,
): SectionCountsMap {
  if (!currentCriteriaKey || scoped.criteriaKey !== currentCriteriaKey) {
    return {};
  }
  return scoped.counts;
}

export function getVisibleSectionBoundedHasMore(
  scoped: ScopedSectionCounts,
  currentCriteriaKey: string,
): SectionHasMoreMap {
  if (!currentCriteriaKey || scoped.criteriaKey !== currentCriteriaKey) {
    return {};
  }
  return scoped.boundedHasMore ?? {};
}

export function reconcileSectionCountsForCriteria(
  scoped: ScopedSectionCounts,
  nextCriteriaKey: string,
): ScopedSectionCounts {
  if (scoped.criteriaKey === nextCriteriaKey) {
    return scoped;
  }
  return {
    criteriaKey: nextCriteriaKey,
    counts: {},
    boundedHasMore: {},
  };
}

export function applyAllSearchSectionCounts(
  criteriaKey: string,
  response: UnifiedSearchAllResponse,
): ScopedSectionCounts {
  const postsError = getAllPostsSectionError(response);
  const counts: SectionCountsMap = {
    users: response.sections.users.total,
    topics: response.sections.topics.total,
    lists: response.sections.lists.total,
    starter_packs: response.sections.starter_packs.total,
  };
  const boundedHasMore: SectionHasMoreMap = {
    users: isBoundedCountSection(
      response.sections.users.total,
      response.sections.users.hasMore,
      response.sections.users.items.length,
    ),
    topics: isBoundedCountSection(
      response.sections.topics.total,
      response.sections.topics.hasMore,
      response.sections.topics.items.length,
    ),
    lists: isBoundedCountSection(
      response.sections.lists.total,
      response.sections.lists.hasMore,
      response.sections.lists.items.length,
    ),
    starter_packs: isBoundedCountSection(
      response.sections.starter_packs.total,
      response.sections.starter_packs.hasMore,
      response.sections.starter_packs.items.length,
    ),
  };
  if (!postsError) {
    counts.posts = response.sections.posts.total;
    boundedHasMore.posts = isBoundedCountSection(
      response.sections.posts.total,
      response.sections.posts.hasMore,
      response.sections.posts.items.length,
    );
  }
  return {
    criteriaKey,
    counts,
    boundedHasMore,
  };
}

export function applySingleSearchSectionCount(
  scoped: ScopedSectionCounts,
  criteriaKey: string,
  tab: SingleSearchTab,
  total: number,
  hasMore = false,
  loadedCount?: number,
): ScopedSectionCounts {
  const sameCriteria = scoped.criteriaKey === criteriaKey;
  const baseCounts = sameCriteria ? scoped.counts : {};
  const baseBoundedHasMore = sameCriteria ? (scoped.boundedHasMore ?? {}) : {};
  return {
    criteriaKey,
    counts: {
      ...baseCounts,
      [tab]: total,
    },
    boundedHasMore: {
      ...baseBoundedHasMore,
      [tab]: isBoundedCountSection(total, hasMore, loadedCount),
    },
  };
}

export interface SearchResultsState {
  allData: UnifiedSearchAllResponse | null;
  scopedCounts: ScopedSectionCounts;
  singleItems: unknown[];
  singleTotal: number;
  singleHasMore: boolean;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
}

export const INITIAL_SEARCH_RESULTS_STATE: SearchResultsState = {
  allData: null,
  scopedCounts: {
    criteriaKey: '',
    counts: {},
    boundedHasMore: {},
  },
  singleItems: [],
  singleTotal: 0,
  singleHasMore: false,
  loading: false,
  loadingMore: false,
  error: null,
};

export type SearchResultsAction =
  | { type: 'RESET_EMPTY' }
  | { type: 'PRIMARY_REQUEST_START'; criteriaKey: string }
  | {
      type: 'PRIMARY_ALL_SUCCESS';
      criteriaKey: string;
      data: UnifiedSearchAllResponse;
    }
  | {
      type: 'PRIMARY_SINGLE_SUCCESS';
      criteriaKey: string;
      tab: SingleSearchTab;
      data: UnifiedSearchSingleResponse<unknown>;
    }
  | { type: 'PRIMARY_REQUEST_ERROR'; message: string }
  | { type: 'LOAD_MORE_START' }
  | {
      type: 'LOAD_MORE_SUCCESS';
      criteriaKey: string;
      tab: SingleSearchTab;
      data: UnifiedSearchSingleResponse<unknown>;
    }
  | { type: 'LOAD_MORE_END' }
  | {
      type: 'PATCH_USER';
      activeTab: SearchTab;
      patch: (user: UnifiedSearchUserItem) => UnifiedSearchUserItem;
    }
  | {
      type: 'PATCH_LIST';
      activeTab: SearchTab;
      patch: (list: UserListItem) => UserListItem;
    }
  | {
      type: 'PATCH_POST';
      activeTab: SearchTab;
      postId: string;
      patch: Partial<PostItem>;
    }
  | {
      type: 'APPLY_POST_SYNC';
      activeTab: SearchTab;
      postId: string;
      patch: PostSyncPatch;
      pinContext?: PostSyncPinContext;
    }
  | {
      type: 'APPLY_THREAD_MUTE';
      activeTab: SearchTab;
      rootPostId: string;
      isThreadMuted: boolean;
    }
  | {
      type: 'REMOVE_POST';
      activeTab: SearchTab;
      postId: string;
    }
  | {
      type: 'REMOVE_POSTS_BY_SAFETY_USER';
      activeTab: SearchTab;
      userId: string;
    };

export function searchResultsReducer(
  state: SearchResultsState,
  action: SearchResultsAction,
): SearchResultsState {
  switch (action.type) {
    case 'RESET_EMPTY':
      return INITIAL_SEARCH_RESULTS_STATE;

    case 'PRIMARY_REQUEST_START': {
      const nextScopedCounts = reconcileSectionCountsForCriteria(
        state.scopedCounts,
        action.criteriaKey,
      );
      return {
        ...state,
        scopedCounts: nextScopedCounts,
        singleHasMore: false,
        loading: true,
        loadingMore: false,
        error: null,
      };
    }

    case 'PRIMARY_ALL_SUCCESS':
      return {
        ...state,
        allData: action.data,
        scopedCounts: applyAllSearchSectionCounts(
          action.criteriaKey,
          action.data,
        ),
        loading: false,
        loadingMore: false,
        error: null,
      };

    case 'PRIMARY_SINGLE_SUCCESS':
      return {
        ...state,
        singleItems: action.data.items,
        singleTotal: action.data.total,
        singleHasMore: action.data.hasMore,
        scopedCounts: applySingleSearchSectionCount(
          state.scopedCounts,
          action.criteriaKey,
          action.tab,
          action.data.total,
          action.data.hasMore,
          action.data.items.length,
        ),
        loading: false,
        loadingMore: false,
        error: null,
      };

    case 'PRIMARY_REQUEST_ERROR':
      return {
        ...state,
        loading: false,
        loadingMore: false,
        error: action.message,
      };

    case 'LOAD_MORE_START':
      return {
        ...state,
        loadingMore: true,
      };

    case 'LOAD_MORE_SUCCESS': {
      const nextItems = [...state.singleItems, ...action.data.items];
      return {
        ...state,
        singleItems: nextItems,
        singleTotal: action.data.total,
        singleHasMore: action.data.hasMore,
        scopedCounts: applySingleSearchSectionCount(
          state.scopedCounts,
          action.criteriaKey,
          action.tab,
          action.data.total,
          action.data.hasMore,
          nextItems.length,
        ),
        loadingMore: false,
      };
    }

    case 'LOAD_MORE_END':
      return {
        ...state,
        loadingMore: false,
      };

    case 'PATCH_USER':
      return {
        ...state,
        allData: state.allData
          ? {
              ...state.allData,
              sections: {
                ...state.allData.sections,
                users: {
                  ...state.allData.sections.users,
                  items: state.allData.sections.users.items.map(action.patch),
                },
              },
            }
          : state.allData,
        singleItems:
          action.activeTab === 'users'
            ? (state.singleItems as UnifiedSearchUserItem[]).map(action.patch)
            : state.singleItems,
      };

    case 'PATCH_LIST':
      return {
        ...state,
        allData: state.allData
          ? {
              ...state.allData,
              sections: {
                ...state.allData.sections,
                lists: {
                  ...state.allData.sections.lists,
                  items: state.allData.sections.lists.items.map(action.patch),
                },
              },
            }
          : state.allData,
        singleItems:
          action.activeTab === 'lists'
            ? (state.singleItems as UserListItem[]).map(action.patch)
            : state.singleItems,
      };

    case 'PATCH_POST': {
      const nextAllPosts = state.allData
        ? patchPostInList(
            state.allData.sections.posts.items,
            action.postId,
            action.patch,
          )
        : null;
      const allChanged = Boolean(
        state.allData &&
          nextAllPosts &&
          nextAllPosts !== state.allData.sections.posts.items,
      );
      const nextSinglePosts =
        action.activeTab === 'posts'
          ? patchPostInList(
              state.singleItems as PostItem[],
              action.postId,
              action.patch,
            )
          : state.singleItems;
      const singleChanged = nextSinglePosts !== state.singleItems;
      if (!allChanged && !singleChanged) {
        return state;
      }
      return {
        ...state,
        allData:
          allChanged && state.allData && nextAllPosts
            ? {
                ...state.allData,
                sections: {
                  ...state.allData.sections,
                  posts: {
                    ...state.allData.sections.posts,
                    items: nextAllPosts,
                  },
                },
              }
            : state.allData,
        singleItems: nextSinglePosts,
      };
    }

    case 'APPLY_POST_SYNC': {
      const nextAllPosts = state.allData
        ? applyPostSyncToList(
            state.allData.sections.posts.items,
            action.postId,
            action.patch,
            action.pinContext,
          )
        : null;
      const allChanged = Boolean(
        state.allData &&
          nextAllPosts &&
          nextAllPosts !== state.allData.sections.posts.items,
      );
      const nextSinglePosts =
        action.activeTab === 'posts'
          ? applyPostSyncToList(
              state.singleItems as PostItem[],
              action.postId,
              action.patch,
              action.pinContext,
            )
          : state.singleItems;
      const singleChanged = nextSinglePosts !== state.singleItems;
      if (!allChanged && !singleChanged) {
        return state;
      }
      return {
        ...state,
        allData:
          allChanged && state.allData && nextAllPosts
            ? {
                ...state.allData,
                sections: {
                  ...state.allData.sections,
                  posts: {
                    ...state.allData.sections.posts,
                    items: nextAllPosts,
                  },
                },
              }
            : state.allData,
        singleItems: nextSinglePosts,
      };
    }

    case 'APPLY_THREAD_MUTE': {
      const nextAllPosts = state.allData
        ? applyThreadMuteStateToPosts(
            state.allData.sections.posts.items,
            action.rootPostId,
            action.isThreadMuted,
          )
        : null;
      const allChanged = Boolean(
        state.allData &&
          nextAllPosts &&
          nextAllPosts !== state.allData.sections.posts.items,
      );
      const nextSinglePosts =
        action.activeTab === 'posts'
          ? applyThreadMuteStateToPosts(
              state.singleItems as PostItem[],
              action.rootPostId,
              action.isThreadMuted,
            )
          : state.singleItems;
      const singleChanged = nextSinglePosts !== state.singleItems;
      if (!allChanged && !singleChanged) {
        return state;
      }
      return {
        ...state,
        allData:
          allChanged && state.allData && nextAllPosts
            ? {
                ...state.allData,
                sections: {
                  ...state.allData.sections,
                  posts: {
                    ...state.allData.sections.posts,
                    items: nextAllPosts,
                  },
                },
              }
            : state.allData,
        singleItems: nextSinglePosts,
      };
    }

    case 'REMOVE_POST': {
      const prevAllPosts = state.allData?.sections.posts.items ?? null;
      const nextAllPosts = prevAllPosts
        ? prevAllPosts.filter((post) => post.id !== action.postId)
        : null;
      const allRemoved =
        prevAllPosts && nextAllPosts
          ? prevAllPosts.length - nextAllPosts.length
          : 0;

      const prevSinglePosts =
        action.activeTab === 'posts' ? (state.singleItems as PostItem[]) : null;
      const nextSinglePosts = prevSinglePosts
        ? prevSinglePosts.filter((post) => post.id !== action.postId)
        : null;
      const singleRemoved =
        prevSinglePosts && nextSinglePosts
          ? prevSinglePosts.length - nextSinglePosts.length
          : 0;

      if (allRemoved === 0 && singleRemoved === 0) {
        return state;
      }

      const activeRemoved =
        action.activeTab === 'posts' ? singleRemoved : allRemoved;
      const nextScopedCounts =
        activeRemoved > 0 && state.scopedCounts.counts.posts !== undefined
          ? {
              ...state.scopedCounts,
              counts: {
                ...state.scopedCounts.counts,
                posts: Math.max(
                  0,
                  state.scopedCounts.counts.posts - activeRemoved,
                ),
              },
            }
          : state.scopedCounts;

      return {
        ...state,
        allData:
          allRemoved > 0 && state.allData && nextAllPosts
            ? {
                ...state.allData,
                sections: {
                  ...state.allData.sections,
                  posts: {
                    ...state.allData.sections.posts,
                    items: nextAllPosts,
                    total: Math.max(
                      0,
                      state.allData.sections.posts.total - allRemoved,
                    ),
                  },
                },
              }
            : state.allData,
        singleItems:
          singleRemoved > 0 && nextSinglePosts
            ? nextSinglePosts
            : state.singleItems,
        singleTotal:
          singleRemoved > 0
            ? Math.max(0, state.singleTotal - singleRemoved)
            : state.singleTotal,
        scopedCounts: nextScopedCounts,
      };
    }

    case 'REMOVE_POSTS_BY_SAFETY_USER': {
      const prevAllPosts = state.allData?.sections.posts.items ?? null;
      const nextAllPosts = prevAllPosts
        ? filterPostsExcludingSafetyUser(prevAllPosts, action.userId)
        : null;
      const allRemoved =
        prevAllPosts && nextAllPosts
          ? prevAllPosts.length - nextAllPosts.length
          : 0;

      const prevSinglePosts =
        action.activeTab === 'posts' ? (state.singleItems as PostItem[]) : null;
      const nextSinglePosts = prevSinglePosts
        ? filterPostsExcludingSafetyUser(prevSinglePosts, action.userId)
        : null;
      const singleRemoved =
        prevSinglePosts && nextSinglePosts
          ? prevSinglePosts.length - nextSinglePosts.length
          : 0;

      if (allRemoved === 0 && singleRemoved === 0) {
        return state;
      }

      const activeRemoved =
        action.activeTab === 'posts' ? singleRemoved : allRemoved;
      const nextScopedCounts =
        activeRemoved > 0 && state.scopedCounts.counts.posts !== undefined
          ? {
              ...state.scopedCounts,
              counts: {
                ...state.scopedCounts.counts,
                posts: Math.max(
                  0,
                  state.scopedCounts.counts.posts - activeRemoved,
                ),
              },
            }
          : state.scopedCounts;

      return {
        ...state,
        allData:
          allRemoved > 0 && state.allData && nextAllPosts
            ? {
                ...state.allData,
                sections: {
                  ...state.allData.sections,
                  posts: {
                    ...state.allData.sections.posts,
                    items: nextAllPosts,
                    total: Math.max(
                      0,
                      state.allData.sections.posts.total - allRemoved,
                    ),
                  },
                },
              }
            : state.allData,
        singleItems:
          singleRemoved > 0 && nextSinglePosts
            ? nextSinglePosts
            : state.singleItems,
        singleTotal:
          singleRemoved > 0
            ? Math.max(0, state.singleTotal - singleRemoved)
            : state.singleTotal,
        scopedCounts: nextScopedCounts,
      };
    }
  }
}

export function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

export interface SearchRequestHandle {
  seq: number;
  signal: AbortSignal;
  isCurrent: () => boolean;
  finish: () => void;
}

export interface SearchRequestController {
  getSeq: () => number;
  beginPrimaryRequest: () => SearchRequestHandle;
  beginLoadMoreRequest: () => SearchRequestHandle;
  abortLoadMore: () => void;
  abortAll: () => void;
}

export function createSearchRequestController(): SearchRequestController {
  let currentSeq = 0;
  let primaryController: AbortController | null = null;
  let loadMoreController: AbortController | null = null;

  const abortLoadMore = () => {
    if (loadMoreController) {
      loadMoreController.abort();
      loadMoreController = null;
    }
  };

  const abortPrimary = () => {
    if (primaryController) {
      primaryController.abort();
      primaryController = null;
    }
  };

  return {
    getSeq: () => currentSeq,
    beginPrimaryRequest: () => {
      abortLoadMore();
      abortPrimary();
      const seq = ++currentSeq;
      const controller = new AbortController();
      primaryController = controller;
      return {
        seq,
        signal: controller.signal,
        isCurrent: () =>
          currentSeq === seq &&
          primaryController === controller &&
          !controller.signal.aborted,
        finish: () => {
          if (primaryController === controller) {
            primaryController = null;
          }
        },
      };
    },
    beginLoadMoreRequest: () => {
      abortLoadMore();
      const seq = currentSeq;
      const controller = new AbortController();
      loadMoreController = controller;
      return {
        seq,
        signal: controller.signal,
        isCurrent: () =>
          currentSeq === seq &&
          loadMoreController === controller &&
          !controller.signal.aborted,
        finish: () => {
          if (loadMoreController === controller) {
            loadMoreController = null;
          }
        },
      };
    },
    abortLoadMore,
    abortAll: () => {
      currentSeq += 1;
      abortLoadMore();
      abortPrimary();
    },
  };
}
