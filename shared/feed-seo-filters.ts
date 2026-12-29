export const NON_INDEXABLE_FEED_FILTER_PARAMS = [
  'q',
  'author',
  'since',
  'until',
  'listId',
  'list',
  'lang',
  'has',
  'exclude',
  'mentions',
  'domain',
] as const;

export type NonIndexableFeedFilterParam =
  (typeof NON_INDEXABLE_FEED_FILTER_PARAMS)[number];

export const NON_INDEXABLE_USER_FILTER_PARAMS = ['q', 'tag', 'tab'] as const;

export type NonIndexableUserFilterParam =
  (typeof NON_INDEXABLE_USER_FILTER_PARAMS)[number];

export interface NonIndexableFeedFilterFields {
  q?: string;
  query?: string;
  author?: string;
  since?: string;
  until?: string;
  listId?: string;
  list?: string;
  lang?: string;
  has?: string;
  exclude?: string;
  mentions?: string;
  domain?: string;
  sort?: string;
}

export interface NonIndexableFeedFilterCheckOptions {
  includeHotSort?: boolean;
}

function readFeedFilterFieldValue(
  fields: NonIndexableFeedFilterFields,
  param: NonIndexableFeedFilterParam,
): string | undefined {
  if (param === 'q') {
    return fields.q?.trim() ? fields.q : fields.query;
  }
  return fields[param];
}

export function hasNonIndexableFeedSearchParams(
  searchParams: URLSearchParams,
): boolean {
  for (const key of NON_INDEXABLE_FEED_FILTER_PARAMS) {
    if (searchParams.getAll(key).some((value) => value.trim().length > 0)) {
      return true;
    }
  }
  return searchParams
    .getAll('sort')
    .some((value) => value.trim() === 'following');
}

export function hasNonIndexableUserSearchParams(
  searchParams?: URLSearchParams,
): boolean {
  if (!searchParams) return false;
  for (const key of NON_INDEXABLE_USER_FILTER_PARAMS) {
    if (searchParams.getAll(key).some((value) => value.trim().length > 0)) {
      return true;
    }
  }
  return false;
}

export function hasNonIndexableFeedFilterState(
  fields: NonIndexableFeedFilterFields,
  options?: NonIndexableFeedFilterCheckOptions,
): boolean {
  for (const key of NON_INDEXABLE_FEED_FILTER_PARAMS) {
    const value = readFeedFilterFieldValue(fields, key);
    if (typeof value === 'string' && value.trim().length > 0) {
      return true;
    }
  }
  if (fields.sort === 'following') {
    return true;
  }
  if (options?.includeHotSort && fields.sort === 'hot') {
    return true;
  }
  return false;
}
