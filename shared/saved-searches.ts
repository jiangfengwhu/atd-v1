export const MAX_SAVED_SEARCHES = 50;
export const MAX_RECENT_SEARCH_HISTORY = 15;
export const MAX_SAVED_SEARCH_QUERY_LENGTH = 200;
export const MAX_SAVED_SEARCH_AUTHOR_LENGTH = 64;
export const MAX_SAVED_SEARCH_DATE_LENGTH = 32;
export const MAX_SAVED_SEARCH_LANG_LENGTH = 32;
export const MAX_SAVED_SEARCH_HAS_LENGTH = 64;
export const MAX_SAVED_SEARCH_EXCLUDE_LENGTH = 200;
export const MAX_SAVED_SEARCH_MENTIONS_LENGTH = 128;
export const MAX_SAVED_SEARCH_DOMAIN_LENGTH = 128;
export const MAX_SAVED_SEARCH_LABEL_LENGTH = 80;

export interface SearchCriteria {
  query: string;
  author: string;
  since: string;
  until: string;
  lang: string;
  has: string;
  exclude: string;
  mentions: string;
  domain: string;
}

export interface SearchCriteriaInput {
  query?: string | null;
  author?: string | null;
  since?: string | null;
  until?: string | null;
  lang?: string | null;
  has?: string | null;
  exclude?: string | null;
  mentions?: string | null;
  domain?: string | null;
}

function cleanString(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

const CONTENT_TYPE_LABELS: Record<string, string> = {
  image: '含图',
  media: '含媒体',
  link: '含链接',
  poll: '含投票',
};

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
  const has = cleanString(input?.has, MAX_SAVED_SEARCH_HAS_LENGTH)
    .toLowerCase()
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .filter((part, idx, arr) => arr.indexOf(part) === idx)
    .join(',');
  const exclude = cleanString(input?.exclude, MAX_SAVED_SEARCH_EXCLUDE_LENGTH);
  const mentions = cleanString(
    input?.mentions,
    MAX_SAVED_SEARCH_MENTIONS_LENGTH,
  )
    .replace(/^@+/, '')
    .trim();
  const domain = cleanString(
    input?.domain,
    MAX_SAVED_SEARCH_DOMAIN_LENGTH,
  ).toLowerCase();

  return {
    query,
    author,
    since,
    until,
    lang,
    has,
    exclude,
    mentions,
    domain,
  };
}

export function sanitizeSavedSearchLabel(value: unknown): string {
  return cleanString(value, MAX_SAVED_SEARCH_LABEL_LENGTH);
}

export function hasSearchCriteria(criteria: SearchCriteriaInput): boolean {
  return Boolean(
    criteria.query ||
      criteria.author ||
      criteria.since ||
      criteria.until ||
      criteria.lang ||
      criteria.has ||
      criteria.exclude ||
      criteria.mentions ||
      criteria.domain,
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
  const hasNorm = Array.from(
    new Set(
      criteria.has
        .toLowerCase()
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  )
    .sort()
    .join(',');
  const excludeNorm = criteria.exclude.replace(/\s+/g, ' ').toLowerCase();
  const mentionsNorm = criteria.mentions.toLowerCase();
  const domainNorm = criteria.domain.toLowerCase();
  if (!hasNorm && !excludeNorm && !mentionsNorm && !domainNorm) {
    return JSON.stringify([qNorm, authorNorm, sinceNorm, untilNorm, langNorm]);
  }
  return JSON.stringify([
    qNorm,
    authorNorm,
    sinceNorm,
    untilNorm,
    langNorm,
    hasNorm,
    excludeNorm,
    mentionsNorm,
    domainNorm,
  ]);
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
  if (criteria.has) {
    for (const item of criteria.has.split(',').filter(Boolean)) {
      parts.push(CONTENT_TYPE_LABELS[item] ?? `类型:${item}`);
    }
  }
  if (criteria.exclude) {
    parts.push(`排除:${criteria.exclude}`);
  }
  if (criteria.mentions) {
    parts.push(
      criteria.mentions.toLowerCase() === 'me'
        ? '提及:我自己'
        : `提及:${criteria.mentions}`,
    );
  }
  if (criteria.domain) {
    parts.push(`域名:${criteria.domain}`);
  }
  return parts.join(' · ') || '空搜索';
}

export function matchesSearchSuggestionFilter(
  item: SearchCriteriaInput & { label?: string | null },
  rawFilter: string,
): boolean {
  const filter = rawFilter.trim().toLowerCase();
  if (!filter) return true;

  const criteria = sanitizeSearchCriteria(item);
  const haystacks = [
    item.label ?? '',
    criteria.query,
    criteria.author ? `from:${criteria.author}` : '',
    criteria.author,
    criteria.since ? `since:${criteria.since}` : '',
    criteria.until ? `until:${criteria.until}` : '',
    criteria.lang ? `lang:${criteria.lang}` : '',
    criteria.has ? `has:${criteria.has}` : '',
    criteria.exclude ? `-${criteria.exclude}` : '',
    criteria.mentions ? `mentions:${criteria.mentions}` : '',
    criteria.domain ? `domain:${criteria.domain}` : '',
    formatSearchCriteriaSummary(item),
  ];

  return haystacks.some((text) => text.toLowerCase().includes(filter));
}
