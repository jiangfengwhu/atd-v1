import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import type { PostLanguageCode } from '../../shared/languages';
import { reverseDomain } from './post-links';
import type { ParsedPostSearchQuery } from './search-query';
import { escapeSqlLike } from './validation';

export const AUTHOR_LOOKUP_CHUNK_SIZE = 50;

export function buildAuthorLookupByIdSql(count: number): string {
  return count === 1
    ? 'SELECT id FROM users WHERE id = ?'
    : `SELECT id FROM users WHERE id IN (${Array.from({ length: count }, () => '?').join(', ')})`;
}

export function buildAuthorLookupByNicknameLowerSql(count: number): string {
  return count === 1
    ? 'SELECT id, nickname_lower FROM users WHERE nickname_lower = ?'
    : `SELECT id, nickname_lower FROM users WHERE nickname_lower IN (${Array.from({ length: count }, () => '?').join(', ')})`;
}

export interface AuthorLookupBatchPlan {
  idStatements: D1PreparedStatement[];
  nickStatements: D1PreparedStatement[];
  statements: D1PreparedStatement[];
  idStatementCount: number;
  nickStatementCount: number;
}

export interface ResolveAuthorIntersectionOptions {
  requireCurrentUser?: boolean;
  currentUserId?: string | null;
  startIndex?: number;
}

export type ExplicitTagMode = 'join-alias' | 'exists';

export interface AppendPostSearchConditionsOptions {
  parsedSearch: Pick<
    ParsedPostSearchQuery,
    | 'requireCurrentUser'
    | 'sinceIso'
    | 'untilIso'
    | 'keywords'
    | 'explicitTag'
    | 'inlineTags'
  > & {
    languages?: readonly PostLanguageCode[];
    excludeKeywords?: readonly string[];
    excludeTags?: readonly string[];
    excludeCurrentUser?: boolean;
    hasTypes?: ParsedPostSearchQuery['hasTypes'];
    excludeHasTypes?: ParsedPostSearchQuery['excludeHasTypes'];
    requireMentionCurrentUser?: boolean;
    excludeMentionCurrentUser?: boolean;
    domains?: readonly string[];
    excludeDomains?: readonly string[];
  };
  preferredLanguages?: readonly PostLanguageCode[] | null;
  resolvedAuthorIds: readonly string[] | null;
  resolvedExcludeAuthorIds?: readonly string[] | null;
  resolvedMentionUserGroups?: ReadonlyArray<readonly string[]> | null;
  resolvedExcludeMentionUserIds?: readonly string[] | null;
  currentUserId?: string | null;
  explicitTagMode: ExplicitTagMode;
  useJsonEachFallback?: boolean;
}

export interface ResolvedPostSearchUserFilters {
  resolvedAuthorIds: string[] | null;
  resolvedExcludeAuthorIds: string[] | null;
  resolvedMentionUserGroups: string[][] | null;
  resolvedExcludeMentionUserIds: string[] | null;
  hasImpossibleMatch: boolean;
}

export function buildPreferredLanguagesClause(
  preferredLanguages: readonly PostLanguageCode[] | null | undefined,
  alias = 'p',
): { clause: string; params: string[] } | null {
  if (!preferredLanguages || preferredLanguages.length === 0) {
    return null;
  }
  if (preferredLanguages.length === 1) {
    return {
      clause: `(${alias}.language = ? OR ${alias}.language IS NULL)`,
      params: [preferredLanguages[0]],
    };
  }
  return {
    clause: `(${alias}.language IN (${preferredLanguages.map(() => '?').join(', ')}) OR ${alias}.language IS NULL)`,
    params: [...preferredLanguages],
  };
}

export function buildAuthorLookupBatchPlan(
  db: D1Database,
  authors: readonly string[],
): AuthorLookupBatchPlan {
  if (authors.length === 0) {
    return {
      idStatements: [],
      nickStatements: [],
      statements: [],
      idStatementCount: 0,
      nickStatementCount: 0,
    };
  }

  const uniqueRawAuthors = Array.from(new Set(authors));
  const uniqueLowerAuthors = Array.from(
    new Set(authors.map((author) => author.toLowerCase())),
  );

  const idStatements: D1PreparedStatement[] = [];
  for (let i = 0; i < uniqueRawAuthors.length; i += AUTHOR_LOOKUP_CHUNK_SIZE) {
    const chunk = uniqueRawAuthors.slice(i, i + AUTHOR_LOOKUP_CHUNK_SIZE);
    idStatements.push(
      db.prepare(buildAuthorLookupByIdSql(chunk.length)).bind(...chunk),
    );
  }

  const nickStatements: D1PreparedStatement[] = [];
  for (
    let i = 0;
    i < uniqueLowerAuthors.length;
    i += AUTHOR_LOOKUP_CHUNK_SIZE
  ) {
    const chunk = uniqueLowerAuthors.slice(i, i + AUTHOR_LOOKUP_CHUNK_SIZE);
    nickStatements.push(
      db
        .prepare(buildAuthorLookupByNicknameLowerSql(chunk.length))
        .bind(...chunk),
    );
  }

  return {
    idStatements,
    nickStatements,
    statements: [...idStatements, ...nickStatements],
    idStatementCount: idStatements.length,
    nickStatementCount: nickStatements.length,
  };
}

export function resolveAuthorIntersectionFromBatch(
  authors: readonly string[],
  batchResults: ReadonlyArray<Pick<D1Result<unknown>, 'results'> | undefined>,
  plan: Pick<AuthorLookupBatchPlan, 'idStatementCount' | 'nickStatementCount'>,
  options: ResolveAuthorIntersectionOptions = {},
): string[] {
  const {
    requireCurrentUser = false,
    currentUserId = null,
    startIndex = 0,
  } = options;

  if (authors.length === 0) {
    return requireCurrentUser && currentUserId ? [currentUserId] : [];
  }

  const idStartIdx = startIndex;
  const nickStartIdx = idStartIdx + plan.idStatementCount;
  const nickEndIdx = nickStartIdx + plan.nickStatementCount;

  const matchedById = new Set<string>();
  for (let i = idStartIdx; i < nickStartIdx; i += 1) {
    const rows = (batchResults[i]?.results ?? []) as Array<{ id: string }>;
    for (const row of rows) {
      matchedById.add(row.id);
    }
  }

  const matchedByNicknameLower = new Map<string, Set<string>>();
  for (let i = nickStartIdx; i < nickEndIdx; i += 1) {
    const rows = (batchResults[i]?.results ?? []) as Array<{
      id: string;
      nickname_lower: string;
    }>;
    for (const row of rows) {
      const set = matchedByNicknameLower.get(row.nickname_lower) ?? new Set();
      set.add(row.id);
      matchedByNicknameLower.set(row.nickname_lower, set);
    }
  }

  let intersected: Set<string> | null =
    requireCurrentUser && currentUserId ? new Set([currentUserId]) : null;

  for (const authorVal of authors) {
    const matchesForVal = new Set<string>();
    if (matchedById.has(authorVal)) {
      matchesForVal.add(authorVal);
    }
    const nickSet = matchedByNicknameLower.get(authorVal.toLowerCase());
    if (nickSet) {
      for (const id of nickSet) {
        matchesForVal.add(id);
      }
    }

    if (matchesForVal.size === 0) {
      intersected = new Set();
      break;
    }

    if (intersected === null) {
      intersected = matchesForVal;
    } else {
      for (const existingId of Array.from(intersected)) {
        if (!matchesForVal.has(existingId)) {
          intersected.delete(existingId);
        }
      }
      if (intersected.size === 0) {
        break;
      }
    }
  }

  return intersected ? Array.from(intersected) : [];
}

function extractUserLookupMapsFromBatch(
  batchResults: ReadonlyArray<Pick<D1Result<unknown>, 'results'> | undefined>,
  plan: Pick<AuthorLookupBatchPlan, 'idStatementCount' | 'nickStatementCount'>,
  startIndex = 0,
): {
  matchedById: Set<string>;
  matchedByNicknameLower: Map<string, Set<string>>;
} {
  const idStartIdx = startIndex;
  const nickStartIdx = idStartIdx + plan.idStatementCount;
  const nickEndIdx = nickStartIdx + plan.nickStatementCount;

  const matchedById = new Set<string>();
  for (let i = idStartIdx; i < nickStartIdx; i += 1) {
    const rows = (batchResults[i]?.results ?? []) as Array<{ id: string }>;
    for (const row of rows) {
      matchedById.add(row.id);
    }
  }

  const matchedByNicknameLower = new Map<string, Set<string>>();
  for (let i = nickStartIdx; i < nickEndIdx; i += 1) {
    const rows = (batchResults[i]?.results ?? []) as Array<{
      id: string;
      nickname_lower: string;
    }>;
    for (const row of rows) {
      const set = matchedByNicknameLower.get(row.nickname_lower) ?? new Set();
      set.add(row.id);
      matchedByNicknameLower.set(row.nickname_lower, set);
    }
  }

  return { matchedById, matchedByNicknameLower };
}

function resolveSingleUserToken(
  token: string,
  matchedById: ReadonlySet<string>,
  matchedByNicknameLower: ReadonlyMap<string, ReadonlySet<string>>,
): string[] {
  const matches = new Set<string>();
  if (matchedById.has(token)) {
    matches.add(token);
  }
  const nickSet = matchedByNicknameLower.get(token.toLowerCase());
  if (nickSet) {
    for (const id of nickSet) {
      matches.add(id);
    }
  }
  return Array.from(matches);
}

export function collectPostSearchUserLookupTokens(
  parsedSearch: Pick<
    ParsedPostSearchQuery,
    'authors' | 'excludeAuthors' | 'mentions' | 'excludeMentions'
  >,
): string[] {
  return [
    ...parsedSearch.authors,
    ...parsedSearch.excludeAuthors,
    ...parsedSearch.mentions,
    ...parsedSearch.excludeMentions,
  ];
}

export function resolvePostSearchUserFiltersFromBatch(
  parsedSearch: Pick<
    ParsedPostSearchQuery,
    | 'authors'
    | 'requireCurrentUser'
    | 'excludeAuthors'
    | 'excludeCurrentUser'
    | 'mentions'
    | 'excludeMentions'
  >,
  batchResults: ReadonlyArray<Pick<D1Result<unknown>, 'results'> | undefined>,
  plan: Pick<AuthorLookupBatchPlan, 'idStatementCount' | 'nickStatementCount'>,
  options: { currentUserId?: string | null; startIndex?: number } = {},
): ResolvedPostSearchUserFilters {
  const { currentUserId = null, startIndex = 0 } = options;

  const resolvedAuthorIds =
    parsedSearch.authors.length > 0
      ? resolveAuthorIntersectionFromBatch(
          parsedSearch.authors,
          batchResults,
          plan,
          {
            requireCurrentUser: parsedSearch.requireCurrentUser,
            currentUserId,
            startIndex,
          },
        )
      : null;

  const { matchedById, matchedByNicknameLower } =
    extractUserLookupMapsFromBatch(batchResults, plan, startIndex);

  let resolvedExcludeAuthorIds: string[] | null = null;
  if (
    parsedSearch.excludeAuthors.length > 0 ||
    (parsedSearch.excludeCurrentUser && currentUserId)
  ) {
    const excludeSet = new Set<string>();
    if (parsedSearch.excludeCurrentUser && currentUserId) {
      excludeSet.add(currentUserId);
    }
    for (const token of parsedSearch.excludeAuthors) {
      for (const id of resolveSingleUserToken(
        token,
        matchedById,
        matchedByNicknameLower,
      )) {
        excludeSet.add(id);
      }
    }
    resolvedExcludeAuthorIds = Array.from(excludeSet);
  }

  let resolvedMentionUserGroups: string[][] | null = null;
  if (parsedSearch.mentions.length > 0) {
    resolvedMentionUserGroups = parsedSearch.mentions.map((token) =>
      resolveSingleUserToken(token, matchedById, matchedByNicknameLower),
    );
  }

  let resolvedExcludeMentionUserIds: string[] | null = null;
  if (parsedSearch.excludeMentions.length > 0) {
    const excludeMentionSet = new Set<string>();
    for (const token of parsedSearch.excludeMentions) {
      for (const id of resolveSingleUserToken(
        token,
        matchedById,
        matchedByNicknameLower,
      )) {
        excludeMentionSet.add(id);
      }
    }
    resolvedExcludeMentionUserIds = Array.from(excludeMentionSet);
  }

  const hasImpossibleMatch = Boolean(
    (resolvedAuthorIds !== null && resolvedAuthorIds.length === 0) ||
      (resolvedMentionUserGroups !== null &&
        resolvedMentionUserGroups.some((group) => group.length === 0)),
  );

  return {
    resolvedAuthorIds,
    resolvedExcludeAuthorIds,
    resolvedMentionUserGroups,
    resolvedExcludeMentionUserIds,
    hasImpossibleMatch,
  };
}

export async function resolvePostSearchUserFilters(
  db: D1Database,
  parsedSearch: Pick<
    ParsedPostSearchQuery,
    | 'authors'
    | 'requireCurrentUser'
    | 'excludeAuthors'
    | 'excludeCurrentUser'
    | 'mentions'
    | 'excludeMentions'
  >,
  currentUserId?: string | null,
): Promise<ResolvedPostSearchUserFilters> {
  const tokens = collectPostSearchUserLookupTokens(parsedSearch);
  if (tokens.length === 0) {
    return {
      resolvedAuthorIds: null,
      resolvedExcludeAuthorIds:
        parsedSearch.excludeCurrentUser && currentUserId
          ? [currentUserId]
          : null,
      resolvedMentionUserGroups: null,
      resolvedExcludeMentionUserIds: null,
      hasImpossibleMatch: false,
    };
  }

  const plan = buildAuthorLookupBatchPlan(db, tokens);
  const batchResults = await db.batch(plan.statements);
  return resolvePostSearchUserFiltersFromBatch(
    parsedSearch,
    batchResults,
    plan,
    { currentUserId },
  );
}

export async function resolvePostSearchAuthors(
  db: D1Database,
  parsedSearch: Pick<ParsedPostSearchQuery, 'authors' | 'requireCurrentUser'>,
  currentUserId?: string | null,
): Promise<string[] | null> {
  if (parsedSearch.authors.length === 0) {
    return null;
  }

  const plan = buildAuthorLookupBatchPlan(db, parsedSearch.authors);
  const batchResults = await db.batch(plan.statements);
  return resolveAuthorIntersectionFromBatch(
    parsedSearch.authors,
    batchResults,
    plan,
    {
      requireCurrentUser: parsedSearch.requireCurrentUser,
      currentUserId,
    },
  );
}

export function canUsePostFts5Keyword(keyword: string): boolean {
  return Array.from(keyword).length >= 3;
}

export function buildPostFts5MatchQuery(keywords: readonly string[]): string {
  return keywords
    .map((keyword) => `"${keyword.replaceAll('"', '""')}"`)
    .join(' AND ');
}

export function buildPostFts5OrMatchQuery(keywords: readonly string[]): string {
  return keywords
    .map((keyword) => `"${keyword.replaceAll('"', '""')}"`)
    .join(' OR ');
}

/**
 * Returns true when the parsed query enables any positive high-selectivity
 * structured filter backed by a dedicated index (`domain:`, `mentions:`,
 * `has:media`/`has:image`, or `has:link`).
 */
export function hasSelectiveStructuredSearchFilter(
  parsedSearch: Pick<
    ParsedPostSearchQuery,
    'domains' | 'mentions' | 'requireMentionCurrentUser' | 'hasTypes'
  >,
): boolean {
  return (
    parsedSearch.domains.length > 0 ||
    parsedSearch.mentions.length > 0 ||
    parsedSearch.requireMentionCurrentUser ||
    parsedSearch.hasTypes.includes('media') ||
    parsedSearch.hasTypes.includes('image') ||
    parsedSearch.hasTypes.includes('link')
  );
}

const POST_HAS_MEDIA_SQL =
  "(COALESCE(p.image_url, '') != '' OR (COALESCE(p.images_json, '') != '' AND p.images_json != '[]'))";
const POST_NO_MEDIA_SQL =
  "(COALESCE(p.image_url, '') = '' AND (COALESCE(p.images_json, '') = '' OR p.images_json = '[]'))";

function appendIdSetCondition(
  conditions: string[],
  filterParams: (string | number)[],
  columnExpr: string,
  ids: readonly string[],
  negated: boolean,
  useJsonEachFallback: boolean,
): void {
  if (ids.length === 0) return;
  if (ids.length === 1) {
    conditions.push(`${columnExpr} ${negated ? '!=' : '='} ?`);
    filterParams.push(ids[0]);
  } else if (!useJsonEachFallback || ids.length <= AUTHOR_LOOKUP_CHUNK_SIZE) {
    conditions.push(
      `${columnExpr} ${negated ? 'NOT IN' : 'IN'} (${ids.map(() => '?').join(', ')})`,
    );
    filterParams.push(...ids);
  } else {
    conditions.push(
      `${columnExpr} ${negated ? 'NOT IN' : 'IN'} (SELECT value FROM json_each(?))`,
    );
    filterParams.push(JSON.stringify(ids));
  }
}

export function appendPostSearchConditions(
  conditions: string[],
  filterParams: (string | number)[],
  options: AppendPostSearchConditionsOptions,
): void {
  const {
    parsedSearch,
    preferredLanguages = null,
    resolvedAuthorIds,
    resolvedExcludeAuthorIds = null,
    resolvedMentionUserGroups = null,
    resolvedExcludeMentionUserIds = null,
    currentUserId = null,
    explicitTagMode,
    useJsonEachFallback = true,
  } = options;

  if (resolvedAuthorIds !== null) {
    if (resolvedAuthorIds.length === 0) {
      conditions.push('1 = 0');
    } else {
      appendIdSetCondition(
        conditions,
        filterParams,
        'p.author_id',
        resolvedAuthorIds,
        false,
        useJsonEachFallback,
      );
    }
  } else if (parsedSearch.requireCurrentUser && currentUserId) {
    conditions.push('p.author_id = ?');
    filterParams.push(currentUserId);
  }

  const effectiveExcludeAuthorIds = new Set<string>(
    resolvedExcludeAuthorIds ?? [],
  );
  if (parsedSearch.excludeCurrentUser && currentUserId) {
    effectiveExcludeAuthorIds.add(currentUserId);
  }
  if (effectiveExcludeAuthorIds.size > 0) {
    appendIdSetCondition(
      conditions,
      filterParams,
      'p.author_id',
      Array.from(effectiveExcludeAuthorIds),
      true,
      useJsonEachFallback,
    );
  }

  if (parsedSearch.sinceIso) {
    conditions.push('p.created_at >= ?');
    filterParams.push(parsedSearch.sinceIso);
  }

  if (parsedSearch.untilIso) {
    conditions.push('p.created_at <= ?');
    filterParams.push(parsedSearch.untilIso);
  }

  const explicitLanguages = parsedSearch.languages ?? [];
  if (explicitLanguages.length === 1) {
    conditions.push('p.language = ?');
    filterParams.push(explicitLanguages[0]);
  } else if (explicitLanguages.length > 1) {
    conditions.push(
      `p.language IN (${explicitLanguages.map(() => '?').join(', ')})`,
    );
    filterParams.push(...explicitLanguages);
  } else {
    const preferredClause = buildPreferredLanguagesClause(preferredLanguages);
    if (preferredClause) {
      conditions.push(preferredClause.clause);
      filterParams.push(...preferredClause.params);
    }
  }

  const ftsKeywords: string[] = [];
  const likeKeywords: string[] = [];
  for (const keyword of parsedSearch.keywords) {
    if (canUsePostFts5Keyword(keyword)) {
      ftsKeywords.push(keyword);
    } else {
      likeKeywords.push(keyword);
    }
  }

  if (ftsKeywords.length > 0) {
    conditions.push(
      'p.rowid IN (SELECT rowid FROM posts_fts WHERE posts_fts MATCH ?)',
    );
    filterParams.push(buildPostFts5MatchQuery(ftsKeywords));
  }

  for (const keyword of likeKeywords) {
    const pattern = `%${escapeSqlLike(keyword)}%`;
    conditions.push(
      "(p.content LIKE ? ESCAPE '\\' OR p.tags_json LIKE ? ESCAPE '\\')",
    );
    filterParams.push(pattern, pattern);
  }

  const ftsExcludeKeywords: string[] = [];
  const likeExcludeKeywords: string[] = [];
  for (const keyword of parsedSearch.excludeKeywords ?? []) {
    if (canUsePostFts5Keyword(keyword)) {
      ftsExcludeKeywords.push(keyword);
    } else {
      likeExcludeKeywords.push(keyword);
    }
  }

  if (ftsExcludeKeywords.length > 0) {
    conditions.push(
      'p.rowid NOT IN (SELECT rowid FROM posts_fts WHERE posts_fts MATCH ?)',
    );
    filterParams.push(buildPostFts5OrMatchQuery(ftsExcludeKeywords));
  }

  for (const keyword of likeExcludeKeywords) {
    const pattern = `%${escapeSqlLike(keyword)}%`;
    conditions.push(
      "NOT (p.content LIKE ? ESCAPE '\\' OR p.tags_json LIKE ? ESCAPE '\\')",
    );
    filterParams.push(pattern, pattern);
  }

  if (explicitTagMode === 'join-alias') {
    if (parsedSearch.explicitTag) {
      conditions.push('pt.tag = ?');
      filterParams.push(parsedSearch.explicitTag);
    }

    for (const inlineTag of parsedSearch.inlineTags) {
      conditions.push(
        'EXISTS (SELECT 1 FROM post_tags pt_f WHERE pt_f.post_id = p.id AND pt_f.tag = ?)',
      );
      filterParams.push(inlineTag);
    }
  } else {
    const allTags: string[] = [];
    if (parsedSearch.explicitTag) {
      allTags.push(parsedSearch.explicitTag);
    }
    for (const inlineTag of parsedSearch.inlineTags) {
      if (!allTags.includes(inlineTag)) {
        allTags.push(inlineTag);
      }
    }
    for (const tagFilter of allTags) {
      conditions.push(
        'EXISTS (SELECT 1 FROM post_tags pt_f WHERE pt_f.post_id = p.id AND pt_f.tag = ?)',
      );
      filterParams.push(tagFilter);
    }
  }

  for (const excludeTag of parsedSearch.excludeTags ?? []) {
    conditions.push(
      'NOT EXISTS (SELECT 1 FROM post_tags pt_ex WHERE pt_ex.post_id = p.id AND pt_ex.tag = ?)',
    );
    filterParams.push(excludeTag);
  }

  // Content type filters: has:media / has:image / has:link / has:poll
  const hasTypes = parsedSearch.hasTypes ?? [];
  if (hasTypes.includes('media') || hasTypes.includes('image')) {
    conditions.push(POST_HAS_MEDIA_SQL);
  }
  if (hasTypes.includes('link')) {
    conditions.push('p.id IN (SELECT post_id FROM post_links)');
  }
  if (hasTypes.includes('poll')) {
    conditions.push(
      'EXISTS (SELECT 1 FROM post_polls pp_has WHERE pp_has.post_id = p.id)',
    );
  }

  const excludeHasTypes = parsedSearch.excludeHasTypes ?? [];
  if (excludeHasTypes.includes('media') || excludeHasTypes.includes('image')) {
    conditions.push(POST_NO_MEDIA_SQL);
  }
  if (excludeHasTypes.includes('link')) {
    conditions.push(
      'NOT EXISTS (SELECT 1 FROM post_links pl_no WHERE pl_no.post_id = p.id)',
    );
  }
  if (excludeHasTypes.includes('poll')) {
    conditions.push(
      'NOT EXISTS (SELECT 1 FROM post_polls pp_no WHERE pp_no.post_id = p.id)',
    );
  }

  // Domain filters: domain: / -domain:
  // Reversed domain labels (e.g. com.example) allow B-Tree equality + ASCII prefix range
  // scans (`>= 'com.example.' AND < 'com.example/'`) without leading wildcards.
  for (const domain of parsedSearch.domains ?? []) {
    const rev = reverseDomain(domain);
    conditions.push(
      'p.id IN (SELECT post_id FROM post_links WHERE domain_reversed = ? UNION SELECT post_id FROM post_links WHERE domain_reversed >= ? AND domain_reversed < ?)',
    );
    filterParams.push(rev, `${rev}.`, `${rev}/`);
  }
  for (const domain of parsedSearch.excludeDomains ?? []) {
    const rev = reverseDomain(domain);
    conditions.push(
      'NOT EXISTS (SELECT 1 FROM post_links pl_ed WHERE pl_ed.post_id = p.id AND (pl_ed.domain_reversed = ? OR (pl_ed.domain_reversed >= ? AND pl_ed.domain_reversed < ?)))',
    );
    filterParams.push(rev, `${rev}.`, `${rev}/`);
  }

  // Mention filters: mentions: / -mentions:
  if (parsedSearch.requireMentionCurrentUser && currentUserId) {
    conditions.push(
      'p.id IN (SELECT post_id FROM post_mentions WHERE mentioned_user_id = ?)',
    );
    filterParams.push(currentUserId);
  }
  if (resolvedMentionUserGroups !== null) {
    for (const group of resolvedMentionUserGroups) {
      if (group.length === 0) {
        conditions.push('1 = 0');
      } else if (group.length === 1) {
        conditions.push(
          'p.id IN (SELECT post_id FROM post_mentions WHERE mentioned_user_id = ?)',
        );
        filterParams.push(group[0]);
      } else if (
        !useJsonEachFallback ||
        group.length <= AUTHOR_LOOKUP_CHUNK_SIZE
      ) {
        conditions.push(
          `p.id IN (SELECT post_id FROM post_mentions WHERE mentioned_user_id IN (${group.map(() => '?').join(', ')}))`,
        );
        filterParams.push(...group);
      } else {
        conditions.push(
          'p.id IN (SELECT post_id FROM post_mentions WHERE mentioned_user_id IN (SELECT value FROM json_each(?)))',
        );
        filterParams.push(JSON.stringify(group));
      }
    }
  }

  const effectiveExcludeMentionIds = new Set<string>(
    resolvedExcludeMentionUserIds ?? [],
  );
  if (parsedSearch.excludeMentionCurrentUser && currentUserId) {
    effectiveExcludeMentionIds.add(currentUserId);
  }
  if (effectiveExcludeMentionIds.size > 0) {
    const ids = Array.from(effectiveExcludeMentionIds);
    if (ids.length === 1) {
      conditions.push(
        'NOT EXISTS (SELECT 1 FROM post_mentions pm_ex WHERE pm_ex.post_id = p.id AND pm_ex.mentioned_user_id = ?)',
      );
      filterParams.push(ids[0]);
    } else if (!useJsonEachFallback || ids.length <= AUTHOR_LOOKUP_CHUNK_SIZE) {
      conditions.push(
        `NOT EXISTS (SELECT 1 FROM post_mentions pm_ex WHERE pm_ex.post_id = p.id AND pm_ex.mentioned_user_id IN (${ids.map(() => '?').join(', ')}))`,
      );
      filterParams.push(...ids);
    } else {
      conditions.push(
        'NOT EXISTS (SELECT 1 FROM post_mentions pm_ex WHERE pm_ex.post_id = p.id AND pm_ex.mentioned_user_id IN (SELECT value FROM json_each(?)))',
      );
      filterParams.push(JSON.stringify(ids));
    }
  }
}
