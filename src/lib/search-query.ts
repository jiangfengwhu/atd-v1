import { MAX_HASHTAG_LENGTH } from '../../shared/hashtags';
import {
  normalizeLanguageCode,
  type PostLanguageCode,
} from '../../shared/languages';

export type PostSearchContentType = 'media' | 'image' | 'link' | 'poll';

const VALID_CONTENT_TYPES = new Set<string>(['media', 'image', 'link', 'poll']);

export interface RawPostSearchParams {
  q?: string | null;
  author?: string | null;
  since?: string | null;
  until?: string | null;
  tag?: string | null;
  lang?: string | null;
  has?: string | null;
  exclude?: string | null;
  mentions?: string | null;
  domain?: string | null;
}

export const MAX_SEARCH_KEYWORDS = 8;
export const MAX_EXCLUDE_KEYWORDS = 8;
export const MAX_SEARCH_MENTIONS = 8;
export const MAX_SEARCH_DOMAINS = 8;
export const MAX_EXCLUDE_AUTHORS = 8;
export const MAX_EXCLUDE_TAGS = 8;

export interface ParsedPostSearchQuery {
  ok: true;
  keywords: string[];
  excludeKeywords: string[];
  authors: string[];
  excludeAuthors: string[];
  excludeCurrentUser: boolean;
  languages: PostLanguageCode[];
  ignorePreferredLanguages: boolean;
  requireCurrentUser: boolean;
  inBookmarks: boolean;
  sinceIso: string | null;
  untilIso: string | null;
  explicitTag: string;
  inlineTags: string[];
  excludeTags: string[];
  hasTypes: PostSearchContentType[];
  excludeHasTypes: PostSearchContentType[];
  mentions: string[];
  excludeMentions: string[];
  requireMentionCurrentUser: boolean;
  excludeMentionCurrentUser: boolean;
  domains: string[];
  excludeDomains: string[];
  hasFilters: boolean;
}

export interface InvalidPostSearchQuery {
  ok: false;
  error: string;
}

export type PostSearchParseResult =
  ParsedPostSearchQuery | InvalidPostSearchQuery;

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_UTC_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/i;
const INLINE_TAG_REGEX = /^#([\u4e00-\u9fa5a-zA-Z0-9_-]+)$/;
const EXCLUDE_INLINE_TAG_REGEX = /^-#([\u4e00-\u9fa5a-zA-Z0-9_-]+)$/;
const VALID_DOMAIN_REGEX =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

interface SearchToken {
  value: string;
  quoted: boolean;
  negated: boolean;
}

export function normalizeSearchDomain(raw: string): string | null {
  let cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  if (cleaned.startsWith('http://') || cleaned.startsWith('https://')) {
    try {
      const parsed = new URL(cleaned);
      cleaned = parsed.hostname.toLowerCase();
    } catch {
      return null;
    }
  } else {
    // Strip path/query/hash/port if pasted without scheme (e.g. github.com/foo)
    const slashIdx = cleaned.search(/[/?#]/);
    if (slashIdx >= 0) {
      cleaned = cleaned.slice(0, slashIdx);
    }
    const colonIdx = cleaned.indexOf(':');
    if (colonIdx >= 0) {
      cleaned = cleaned.slice(0, colonIdx);
    }
  }
  cleaned = cleaned.replace(/\.+$/, '');
  if (!cleaned || cleaned.length > 253) return null;
  if (cleaned === 'localhost') return 'localhost';
  if (!VALID_DOMAIN_REGEX.test(cleaned)) return null;
  return cleaned;
}

function isValidCalendarDate(
  year: number,
  month: number,
  day: number,
): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() + 1 === month &&
    date.getUTCDate() === day
  );
}

/**
 * Parse a `YYYY-MM-DD` or ISO-8601 UTC timestamp (`YYYY-MM-DDTHH:MM:SS(.sss)?Z`)
 * into a normalized ISO-8601 UTC string (`YYYY-MM-DDTHH:MM:SS.sssZ`).
 * Date-only `until` bounds normalize to end-of-day (`23:59:59.999Z`).
 */
export function parseSearchDateBound(
  raw: string,
  bound: 'since' | 'until',
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const dateOnlyMatch = trimmed.match(DATE_ONLY_REGEX);
  if (dateOnlyMatch) {
    const year = Number.parseInt(dateOnlyMatch[1], 10);
    const month = Number.parseInt(dateOnlyMatch[2], 10);
    const day = Number.parseInt(dateOnlyMatch[3], 10);
    if (!isValidCalendarDate(year, month, day)) return null;
    const suffix = bound === 'until' ? 'T23:59:59.999Z' : 'T00:00:00.000Z';
    return `${dateOnlyMatch[1]}-${dateOnlyMatch[2]}-${dateOnlyMatch[3]}${suffix}`;
  }

  const isoMatch = trimmed.match(ISO_UTC_REGEX);
  if (isoMatch) {
    const year = Number.parseInt(isoMatch[1], 10);
    const month = Number.parseInt(isoMatch[2], 10);
    const day = Number.parseInt(isoMatch[3], 10);
    const hour = Number.parseInt(isoMatch[4], 10);
    const minute = Number.parseInt(isoMatch[5], 10);
    const second = Number.parseInt(isoMatch[6], 10);
    const msRaw = isoMatch[7] ? isoMatch[7].padEnd(3, '0') : '000';
    const millisecond = Number.parseInt(msRaw, 10);

    if (
      !isValidCalendarDate(year, month, day) ||
      hour > 23 ||
      minute > 59 ||
      second > 59
    ) {
      return null;
    }

    const ms = Date.UTC(
      year,
      month - 1,
      day,
      hour,
      minute,
      second,
      millisecond,
    );
    return new Date(ms).toISOString();
  }

  return null;
}

function tokenizeSearchInput(input: string): SearchToken[] {
  const tokens: SearchToken[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    while (i < len && /\s/.test(input[i])) {
      i += 1;
    }
    if (i >= len) break;

    if (input[i] === '"') {
      i += 1;
      let phrase = '';
      while (i < len && input[i] !== '"') {
        phrase += input[i];
        i += 1;
      }
      if (i < len && input[i] === '"') {
        i += 1;
      }
      const trimmed = phrase.trim();
      if (trimmed) {
        tokens.push({ value: trimmed, quoted: true, negated: false });
      }
      continue;
    }

    if (input[i] === '-' && i + 1 < len && input[i + 1] === '"') {
      i += 2;
      let phrase = '';
      while (i < len && input[i] !== '"') {
        phrase += input[i];
        i += 1;
      }
      if (i < len && input[i] === '"') {
        i += 1;
      }
      const trimmed = phrase.trim();
      if (trimmed) {
        tokens.push({ value: trimmed, quoted: true, negated: true });
      }
      continue;
    }

    let token = '';
    while (i < len && !/\s/.test(input[i])) {
      if (input[i] === '"' && token.endsWith(':')) {
        // Support operator with quoted value like from:"Alice Chen" or -from:"Alice Chen"
        i += 1;
        while (i < len && input[i] !== '"') {
          token += input[i];
          i += 1;
        }
        if (i < len && input[i] === '"') {
          i += 1;
        }
        break;
      }
      token += input[i];
      i += 1;
    }

    const trimmed = token.trim();
    if (trimmed) {
      tokens.push({ value: trimmed, quoted: false, negated: false });
    }
  }

  return tokens;
}

export function parsePostSearchQuery(
  params: RawPostSearchParams,
): PostSearchParseResult {
  const explicitTag = (params.tag ?? '')
    .trim()
    .replace(/^#+/, '')
    .slice(0, MAX_HASHTAG_LENGTH);
  const explicitAuthor = (params.author ?? '').trim();
  const explicitSince = (params.since ?? '').trim();
  const explicitUntil = (params.until ?? '').trim();
  const explicitLang = (params.lang ?? '').trim();
  const explicitHas = (params.has ?? '').trim();
  const explicitExclude = (params.exclude ?? '').trim();
  const explicitMentions = (params.mentions ?? '').trim();
  const explicitDomain = (params.domain ?? '').trim();
  const rawQ = (params.q ?? '').trim();

  const keywords: string[] = [];
  const keywordSeen = new Set<string>();
  const excludeKeywords: string[] = [];
  const excludeKeywordSeen = new Set<string>();
  const authors: string[] = [];
  const authorSeen = new Set<string>();
  const excludeAuthors: string[] = [];
  const excludeAuthorSeen = new Set<string>();
  let excludeCurrentUser = false;
  const languages: PostLanguageCode[] = [];
  const languageSeen = new Set<PostLanguageCode>();
  let ignorePreferredLanguages = false;
  let invalidLanguageError: string | null = null;
  let invalidContentTypeError: string | null = null;
  let invalidDomainError: string | null = null;
  let requireCurrentUser = false;
  let inBookmarks = false;
  const inlineTags: string[] = [];
  const inlineTagSeen = new Set<string>();
  if (explicitTag) {
    inlineTagSeen.add(explicitTag);
  }
  const excludeTags: string[] = [];
  const excludeTagSeen = new Set<string>();

  const hasTypes: PostSearchContentType[] = [];
  const hasTypeSeen = new Set<PostSearchContentType>();
  const excludeHasTypes: PostSearchContentType[] = [];
  const excludeHasTypeSeen = new Set<PostSearchContentType>();

  const mentions: string[] = [];
  const mentionSeen = new Set<string>();
  const excludeMentions: string[] = [];
  const excludeMentionSeen = new Set<string>();
  let requireMentionCurrentUser = false;
  let excludeMentionCurrentUser = false;

  const domains: string[] = [];
  const domainSeen = new Set<string>();
  const excludeDomains: string[] = [];
  const excludeDomainSeen = new Set<string>();

  const sinceCandidates: string[] = [];
  const untilCandidates: string[] = [];

  const addAuthor = (val: string) => {
    const clean = val.trim();
    if (!clean) return;
    const lower = clean.toLowerCase();
    if (lower === 'me') {
      requireCurrentUser = true;
      return;
    }
    if (!authorSeen.has(lower)) {
      authorSeen.add(lower);
      authors.push(clean);
    }
  };

  const addExcludeAuthor = (val: string) => {
    const clean = val.trim().replace(/^@+/, '').trim();
    if (!clean) return;
    const lower = clean.toLowerCase();
    if (lower === 'me') {
      excludeCurrentUser = true;
      return;
    }
    if (!excludeAuthorSeen.has(lower)) {
      excludeAuthorSeen.add(lower);
      excludeAuthors.push(clean);
    }
  };

  const addKeyword = (val: string) => {
    const clean = val.trim();
    if (!clean) return;
    if (!keywordSeen.has(clean)) {
      keywordSeen.add(clean);
      keywords.push(clean);
    }
  };

  const addExcludeKeyword = (val: string) => {
    const clean = val.trim();
    if (!clean) return;
    if (!excludeKeywordSeen.has(clean)) {
      excludeKeywordSeen.add(clean);
      excludeKeywords.push(clean);
    }
  };

  const addExcludeTag = (rawTag: string) => {
    const cleanTag = rawTag
      .trim()
      .replace(/^#+/, '')
      .slice(0, MAX_HASHTAG_LENGTH);
    if (cleanTag && !excludeTagSeen.has(cleanTag)) {
      excludeTagSeen.add(cleanTag);
      excludeTags.push(cleanTag);
    }
  };

  const addContentType = (rawVal: string, negated: boolean) => {
    const parts = rawVal
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    for (const part of parts) {
      let itemNegated = negated;
      let typeName = part.toLowerCase();
      if (!negated && typeName.startsWith('-')) {
        itemNegated = true;
        typeName = typeName.slice(1).trim();
      }
      if (!VALID_CONTENT_TYPES.has(typeName)) {
        if (!invalidContentTypeError) {
          invalidContentTypeError = `不支持的内容类型「${part}」，仅支持 media、image、link、poll`;
        }
        return;
      }
      const typed = typeName as PostSearchContentType;
      if (itemNegated) {
        if (!excludeHasTypeSeen.has(typed)) {
          excludeHasTypeSeen.add(typed);
          excludeHasTypes.push(typed);
        }
      } else if (!hasTypeSeen.has(typed)) {
        hasTypeSeen.add(typed);
        hasTypes.push(typed);
      }
    }
  };

  const addMention = (rawVal: string, negated: boolean) => {
    const parts = rawVal
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    for (const part of parts) {
      let itemNegated = negated;
      let clean = part;
      if (!negated && clean.startsWith('-')) {
        itemNegated = true;
        clean = clean.slice(1).trim();
      }
      clean = clean.replace(/^@+/, '').trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (lower === 'me') {
        if (itemNegated) {
          excludeMentionCurrentUser = true;
        } else {
          requireMentionCurrentUser = true;
        }
        continue;
      }
      if (itemNegated) {
        if (!excludeMentionSeen.has(lower)) {
          excludeMentionSeen.add(lower);
          excludeMentions.push(clean);
        }
      } else if (!mentionSeen.has(lower)) {
        mentionSeen.add(lower);
        mentions.push(clean);
      }
    }
  };

  const addDomain = (rawVal: string, negated: boolean) => {
    const parts = rawVal
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    for (const part of parts) {
      let itemNegated = negated;
      let candidate = part;
      if (!negated && candidate.startsWith('-')) {
        itemNegated = true;
        candidate = candidate.slice(1).trim();
      }
      const normalized = normalizeSearchDomain(candidate);
      if (!normalized) {
        if (!invalidDomainError) {
          invalidDomainError = `外链域名「${part}」格式不正确，请输入有效域名（例如 github.com）`;
        }
        return;
      }
      if (itemNegated) {
        if (!excludeDomainSeen.has(normalized)) {
          excludeDomainSeen.add(normalized);
          excludeDomains.push(normalized);
        }
      } else if (!domainSeen.has(normalized)) {
        domainSeen.add(normalized);
        domains.push(normalized);
      }
    }
  };

  const addLanguages = (rawVal: string) => {
    const parts = rawVal
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    for (const part of parts) {
      if (part.toLowerCase() === 'all') {
        ignorePreferredLanguages = true;
        continue;
      }
      const normalized = normalizeLanguageCode(part);
      if (!normalized) {
        if (!invalidLanguageError) {
          invalidLanguageError = `不支持的语言代码「${part}」，请使用受支持的语言代码（如 zh、en、ja、ko）`;
        }
        return;
      }
      if (!languageSeen.has(normalized)) {
        languageSeen.add(normalized);
        languages.push(normalized);
      }
    }
  };

  if (explicitAuthor) {
    addAuthor(explicitAuthor);
  }
  if (explicitSince) {
    sinceCandidates.push(explicitSince);
  }
  if (explicitUntil) {
    untilCandidates.push(explicitUntil);
  }
  if (explicitLang) {
    addLanguages(explicitLang);
  }
  if (explicitHas) {
    addContentType(explicitHas, false);
  }
  if (explicitMentions) {
    addMention(explicitMentions, false);
  }
  if (explicitDomain) {
    addDomain(explicitDomain, false);
  }
  if (explicitExclude) {
    const excludeTokens = tokenizeSearchInput(explicitExclude);
    for (const token of excludeTokens) {
      if (token.quoted) {
        addExcludeKeyword(token.value);
        continue;
      }
      const parts = token.value
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean);
      for (const part of parts) {
        const clean = part.replace(/^-+/, '').trim();
        if (!clean) continue;
        const fromMatch = clean.match(/^from:(.+)$/i);
        if (fromMatch) {
          addExcludeAuthor(fromMatch[1]);
          continue;
        }
        const hashMatch = clean.match(INLINE_TAG_REGEX);
        if (hashMatch) {
          addExcludeTag(hashMatch[1]);
        } else {
          addExcludeKeyword(clean);
        }
      }
    }
  }

  const tokens = rawQ ? tokenizeSearchInput(rawQ) : [];
  for (const token of tokens) {
    if (token.quoted) {
      if (token.negated) {
        addExcludeKeyword(token.value);
      } else {
        addKeyword(token.value);
      }
      continue;
    }

    const negOpMatch = token.value.match(/^-(from|has|mentions|domain):(.*)$/i);
    if (negOpMatch) {
      const opName = negOpMatch[1].toLowerCase();
      const opVal = negOpMatch[2].trim();
      if (!opVal) {
        addKeyword(token.value);
        continue;
      }
      if (opName === 'from') {
        addExcludeAuthor(opVal);
      } else if (opName === 'has') {
        addContentType(opVal, true);
      } else if (opName === 'mentions') {
        addMention(opVal, true);
      } else if (opName === 'domain') {
        addDomain(opVal, true);
      }
      continue;
    }

    const opMatch = token.value.match(
      /^(from|since|until|in|lang|has|mentions|domain):(.*)$/i,
    );
    if (opMatch) {
      const opName = opMatch[1].toLowerCase();
      const opVal = opMatch[2].trim();
      if (!opVal) {
        addKeyword(token.value);
        continue;
      }
      if (opName === 'from') {
        addAuthor(opVal);
      } else if (opName === 'since') {
        sinceCandidates.push(opVal);
      } else if (opName === 'until') {
        untilCandidates.push(opVal);
      } else if (opName === 'lang') {
        addLanguages(opVal);
      } else if (opName === 'has') {
        addContentType(opVal, false);
      } else if (opName === 'mentions') {
        addMention(opVal, false);
      } else if (opName === 'domain') {
        addDomain(opVal, false);
      } else if (opName === 'in') {
        const scope = opVal.toLowerCase();
        if (scope === 'bookmarks' || scope === 'library') {
          inBookmarks = true;
        } else {
          addKeyword(token.value);
        }
      }
      continue;
    }

    const excludeTagMatch = token.value.match(EXCLUDE_INLINE_TAG_REGEX);
    if (excludeTagMatch) {
      addExcludeTag(excludeTagMatch[1]);
      continue;
    }

    const tagMatch = token.value.match(INLINE_TAG_REGEX);
    if (tagMatch) {
      const cleanTag = tagMatch[1].trim().slice(0, MAX_HASHTAG_LENGTH);
      if (cleanTag && !inlineTagSeen.has(cleanTag)) {
        inlineTagSeen.add(cleanTag);
        inlineTags.push(cleanTag);
      }
      continue;
    }

    if (
      token.value.length > 1 &&
      token.value.startsWith('-') &&
      !token.value.startsWith('--')
    ) {
      addExcludeKeyword(token.value.slice(1));
      continue;
    }

    addKeyword(token.value);
  }

  if (invalidLanguageError) {
    return {
      ok: false,
      error: invalidLanguageError,
    };
  }
  if (invalidContentTypeError) {
    return {
      ok: false,
      error: invalidContentTypeError,
    };
  }
  if (invalidDomainError) {
    return {
      ok: false,
      error: invalidDomainError,
    };
  }

  let sinceIso: string | null = null;
  for (const rawSince of sinceCandidates) {
    const parsed = parseSearchDateBound(rawSince, 'since');
    if (!parsed) {
      return {
        ok: false,
        error: '起始日期格式不正确，请使用 年-月-日，例如 2026-05-01',
      };
    }
    if (!sinceIso || parsed > sinceIso) {
      sinceIso = parsed;
    }
  }

  let untilIso: string | null = null;
  for (const rawUntil of untilCandidates) {
    const parsed = parseSearchDateBound(rawUntil, 'until');
    if (!parsed) {
      return {
        ok: false,
        error: '截止日期格式不正确，请使用 年-月-日，例如 2026-05-31',
      };
    }
    if (!untilIso || parsed < untilIso) {
      untilIso = parsed;
    }
  }

  if (keywords.length > MAX_SEARCH_KEYWORDS) {
    return {
      ok: false,
      error: `单次搜索最多支持 ${MAX_SEARCH_KEYWORDS} 个关键词，请精简检索条件`,
    };
  }
  if (excludeKeywords.length > MAX_EXCLUDE_KEYWORDS) {
    return {
      ok: false,
      error: `单次搜索最多支持 ${MAX_EXCLUDE_KEYWORDS} 个排除关键词，请精简检索条件`,
    };
  }
  if (mentions.length + excludeMentions.length > MAX_SEARCH_MENTIONS) {
    return {
      ok: false,
      error: `单次搜索最多支持 ${MAX_SEARCH_MENTIONS} 个提及用户条件，请精简检索条件`,
    };
  }
  if (domains.length + excludeDomains.length > MAX_SEARCH_DOMAINS) {
    return {
      ok: false,
      error: `单次搜索最多支持 ${MAX_SEARCH_DOMAINS} 个外链域名条件，请精简检索条件`,
    };
  }
  if (excludeAuthors.length > MAX_EXCLUDE_AUTHORS) {
    return {
      ok: false,
      error: `单次搜索最多支持 ${MAX_EXCLUDE_AUTHORS} 个排除作者条件，请精简检索条件`,
    };
  }
  if (excludeTags.length > MAX_EXCLUDE_TAGS) {
    return {
      ok: false,
      error: `单次搜索最多支持 ${MAX_EXCLUDE_TAGS} 个排除话题条件，请精简检索条件`,
    };
  }

  const hasFilters = Boolean(
    keywords.length > 0 ||
      excludeKeywords.length > 0 ||
      authors.length > 0 ||
      excludeAuthors.length > 0 ||
      excludeCurrentUser ||
      languages.length > 0 ||
      requireCurrentUser ||
      inBookmarks ||
      sinceIso !== null ||
      untilIso !== null ||
      inlineTags.length > 0 ||
      excludeTags.length > 0 ||
      hasTypes.length > 0 ||
      excludeHasTypes.length > 0 ||
      mentions.length > 0 ||
      excludeMentions.length > 0 ||
      requireMentionCurrentUser ||
      excludeMentionCurrentUser ||
      domains.length > 0 ||
      excludeDomains.length > 0,
  );

  return {
    ok: true,
    keywords,
    excludeKeywords,
    authors,
    excludeAuthors,
    excludeCurrentUser,
    languages,
    ignorePreferredLanguages,
    requireCurrentUser,
    inBookmarks,
    sinceIso,
    untilIso,
    explicitTag,
    inlineTags,
    excludeTags,
    hasTypes,
    excludeHasTypes,
    mentions,
    excludeMentions,
    requireMentionCurrentUser,
    excludeMentionCurrentUser,
    domains,
    excludeDomains,
    hasFilters,
  };
}
