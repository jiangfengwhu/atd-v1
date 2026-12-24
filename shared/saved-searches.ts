export const MAX_SAVED_SEARCHES = 50;
export const MAX_RECENT_SEARCH_HISTORY = 15;
export const MAX_SAVED_SEARCH_QUERY_LENGTH = 200;
export const MAX_SAVED_SEARCH_AUTHOR_LENGTH = 64;
export const MAX_SAVED_SEARCH_DATE_LENGTH = 32;
export const MAX_SAVED_SEARCH_LANG_LENGTH = 32;
export const MAX_SAVED_SEARCH_LABEL_LENGTH = 80;

export interface SearchCriteria {
  query: string;
  author: string;
  since: string;
  until: string;
  lang: string;
}

export interface SearchCriteriaInput {
  query?: string | null;
  author?: string | null;
  since?: string | null;
  until?: string | null;
  lang?: string | null;
}

function cleanString(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

export function sanitizeSearchCriteria(
  input: SearchCriteriaInput | null | undefined,
): SearchCriteria {
  const query = cleanString(input?.query, MAX_SAVED_SEARCH_QUERY_LENGTH);
  const author = cleanString(input?.author, MAX_SAVED_SEARCH_AUTHOR_LENGTH)
    .replace(/^@+/, '')
    .trim();
  const since = cleanString(input?.since, MAX_SAVED_SEARCH_DATE_LENGTH);
  const until = cleanString(input?.until, MAX_SAVED_SEARCH_DATE_LENGTH);
  const lang = cleanString(
    input?.lang,
    MAX_SAVED_SEARCH_LANG_LENGTH,
  ).toLowerCase();

  return {
    query,
    author,
    since,
    until,
    lang,
  };
}

export function sanitizeSavedSearchLabel(value: unknown): string {
  return cleanString(value, MAX_SAVED_SEARCH_LABEL_LENGTH);
}

export function hasSearchCriteria(criteria: SearchCriteria): boolean {
  return Boolean(
    criteria.query ||
      criteria.author ||
      criteria.since ||
      criteria.until ||
      criteria.lang,
  );
}

export function buildSavedSearchNormalizedKey(
  input: SearchCriteriaInput | null | undefined,
): string {
  const criteria = sanitizeSearchCriteria(input);
  const qNorm = criteria.query.replace(/\s+/g, ' ').toLowerCase();
  const authorNorm = criteria.author.toLowerCase();
  const sinceNorm = criteria.since.toLowerCase();
  const untilNorm = criteria.until.toLowerCase();
  const langNorm = criteria.lang.toLowerCase();
  return JSON.stringify([qNorm, authorNorm, sinceNorm, untilNorm, langNorm]);
}

export function formatSearchCriteriaSummary(
  input: SearchCriteriaInput & { label?: string | null },
): string {
  const customLabel = sanitizeSavedSearchLabel(input.label);
  if (customLabel) return customLabel;

  const criteria = sanitizeSearchCriteria(input);
  const parts: string[] = [];
  if (criteria.query) {
    parts.push(criteria.query);
  }
  if (criteria.author) {
    parts.push(
      criteria.author.toLowerCase() === 'me'
        ? '作者:我自己'
        : `作者:${criteria.author}`,
    );
  }
  if (criteria.since) {
    parts.push(`起始:${criteria.since}`);
  }
  if (criteria.until) {
    parts.push(`截止:${criteria.until}`);
  }
  if (criteria.lang) {
    parts.push(`语言:${criteria.lang}`);
  }
  return parts.join(' · ') || '空搜索';
}

export function matchesSearchSuggestionFilter(
  item: SearchCriteria & { label?: string | null },
  rawFilter: string,
): boolean {
  const filter = rawFilter.trim().toLowerCase();
  if (!filter) return true;

  const haystacks = [
    item.label ?? '',
    item.query,
    item.author ? `from:${item.author}` : '',
    item.author,
    item.since ? `since:${item.since}` : '',
    item.until ? `until:${item.until}` : '',
    item.lang ? `lang:${item.lang}` : '',
    formatSearchCriteriaSummary(item),
  ];

  return haystacks.some((text) => text.toLowerCase().includes(filter));
}
