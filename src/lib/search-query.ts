import { MAX_HASHTAG_LENGTH } from '../../shared/hashtags';
import {
  normalizeLanguageCode,
  type PostLanguageCode,
} from '../../shared/languages';

export interface RawPostSearchParams {
  q?: string | null;
  author?: string | null;
  since?: string | null;
  until?: string | null;
  tag?: string | null;
  lang?: string | null;
}

export const MAX_SEARCH_KEYWORDS = 8;

export interface ParsedPostSearchQuery {
  ok: true;
  keywords: string[];
  authors: string[];
  languages: PostLanguageCode[];
  ignorePreferredLanguages: boolean;
  requireCurrentUser: boolean;
  inBookmarks: boolean;
  sinceIso: string | null;
  untilIso: string | null;
  explicitTag: string;
  inlineTags: string[];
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

interface SearchToken {
  value: string;
  quoted: boolean;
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
        tokens.push({ value: trimmed, quoted: true });
      }
      continue;
    }

    let token = '';
    while (i < len && !/\s/.test(input[i])) {
      if (input[i] === '"' && token.endsWith(':')) {
        // Support operator with quoted value like from:"Alice Chen"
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
      tokens.push({ value: trimmed, quoted: false });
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
  const rawQ = (params.q ?? '').trim();

  const keywords: string[] = [];
  const keywordSeen = new Set<string>();
  const authors: string[] = [];
  const authorSeen = new Set<string>();
  const languages: PostLanguageCode[] = [];
  const languageSeen = new Set<PostLanguageCode>();
  let ignorePreferredLanguages = false;
  let invalidLanguageError: string | null = null;
  let requireCurrentUser = false;
  let inBookmarks = false;
  const inlineTags: string[] = [];
  const inlineTagSeen = new Set<string>();
  if (explicitTag) {
    inlineTagSeen.add(explicitTag);
  }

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

  const addKeyword = (val: string) => {
    const clean = val.trim();
    if (!clean) return;
    if (!keywordSeen.has(clean)) {
      keywordSeen.add(clean);
      keywords.push(clean);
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

  const tokens = rawQ ? tokenizeSearchInput(rawQ) : [];
  for (const token of tokens) {
    if (token.quoted) {
      addKeyword(token.value);
      continue;
    }

    const opMatch = token.value.match(/^(from|since|until|in|lang):(.*)$/i);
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

    const tagMatch = token.value.match(INLINE_TAG_REGEX);
    if (tagMatch) {
      const cleanTag = tagMatch[1].trim().slice(0, MAX_HASHTAG_LENGTH);
      if (cleanTag && !inlineTagSeen.has(cleanTag)) {
        inlineTagSeen.add(cleanTag);
        inlineTags.push(cleanTag);
      }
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

  const hasFilters = Boolean(
    keywords.length > 0 ||
      authors.length > 0 ||
      languages.length > 0 ||
      requireCurrentUser ||
      inBookmarks ||
      sinceIso !== null ||
      untilIso !== null ||
      inlineTags.length > 0,
  );

  return {
    ok: true,
    keywords,
    authors,
    languages,
    ignorePreferredLanguages,
    requireCurrentUser,
    inBookmarks,
    sinceIso,
    untilIso,
    explicitTag,
    inlineTags,
    hasFilters,
  };
}
