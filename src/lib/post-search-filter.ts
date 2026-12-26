import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import type { PostLanguageCode } from '../../shared/languages';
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
  };
  preferredLanguages?: readonly PostLanguageCode[] | null;
  resolvedAuthorIds: readonly string[] | null;
  currentUserId?: string | null;
  explicitTagMode: ExplicitTagMode;
  useJsonEachFallback?: boolean;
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

export function appendPostSearchConditions(
  conditions: string[],
  filterParams: (string | number)[],
  options: AppendPostSearchConditionsOptions,
): void {
  const {
    parsedSearch,
    preferredLanguages = null,
    resolvedAuthorIds,
    currentUserId = null,
    explicitTagMode,
    useJsonEachFallback = true,
  } = options;

  if (resolvedAuthorIds !== null) {
    if (resolvedAuthorIds.length === 0) {
      conditions.push('1 = 0');
    } else if (resolvedAuthorIds.length === 1) {
      conditions.push('p.author_id = ?');
      filterParams.push(resolvedAuthorIds[0]);
    } else if (
      !useJsonEachFallback ||
      resolvedAuthorIds.length <= AUTHOR_LOOKUP_CHUNK_SIZE
    ) {
      conditions.push(
        `p.author_id IN (${resolvedAuthorIds.map(() => '?').join(', ')})`,
      );
      filterParams.push(...resolvedAuthorIds);
    } else {
      conditions.push('p.author_id IN (SELECT value FROM json_each(?))');
      filterParams.push(JSON.stringify(resolvedAuthorIds));
    }
  } else if (parsedSearch.requireCurrentUser && currentUserId) {
    conditions.push('p.author_id = ?');
    filterParams.push(currentUserId);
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
}
