import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import {
  AUTHOR_LOOKUP_CHUNK_SIZE,
  appendPostSearchConditions,
  buildAuthorLookupBatchPlan,
  buildAuthorLookupByIdSql,
  buildAuthorLookupByNicknameLowerSql,
  buildPostFts5MatchQuery,
  buildPostFts5OrMatchQuery,
  canUsePostFts5Keyword,
  resolveAuthorIntersectionFromBatch,
  resolvePostSearchAuthors,
  resolvePostSearchUserFilters,
} from '../src/lib/post-search-filter';
import type { ParsedPostSearchQuery } from '../src/lib/search-query';
import {
  buildAuthorLookupByIdSql as reexportedBuildAuthorLookupByIdSql,
  buildAuthorLookupByNicknameLowerSql as reexportedBuildAuthorLookupByNicknameLowerSql,
} from '../src/routes/posts';

interface RecordedStatement {
  sql: string;
  params: unknown[];
}

function createMockDb(
  handler?: (
    statements: RecordedStatement[],
  ) => Array<{ results: Record<string, unknown>[] }>,
): {
  db: D1Database;
  prepared: RecordedStatement[];
  batches: RecordedStatement[][];
} {
  const prepared: RecordedStatement[] = [];
  const batches: RecordedStatement[][] = [];

  const db = {
    prepare(sql: string) {
      const record: RecordedStatement = { sql, params: [] };
      prepared.push(record);
      return {
        bind(...params: unknown[]) {
          record.params = params;
          return { __record: record } as unknown as D1PreparedStatement;
        },
      } as unknown as D1PreparedStatement;
    },
    async batch(statements: D1PreparedStatement[]) {
      const records = statements.map(
        (stmt) => (stmt as unknown as { __record: RecordedStatement }).__record,
      );
      batches.push(records);
      if (handler) {
        return handler(records);
      }
      return records.map(() => ({ results: [] }));
    },
  } as unknown as D1Database;

  return { db, prepared, batches };
}

function makeParsedSearch(
  overrides: Partial<ParsedPostSearchQuery> = {},
): ParsedPostSearchQuery {
  return {
    ok: true,
    keywords: [],
    authors: [],
    languages: [],
    ignorePreferredLanguages: false,
    requireCurrentUser: false,
    inBookmarks: false,
    sinceIso: null,
    untilIso: null,
    explicitTag: '',
    inlineTags: [],
    excludeKeywords: [],
    excludeAuthors: [],
    excludeCurrentUser: false,
    excludeTags: [],
    hasTypes: [],
    excludeHasTypes: [],
    mentions: [],
    excludeMentions: [],
    requireMentionCurrentUser: false,
    excludeMentionCurrentUser: false,
    domains: [],
    excludeDomains: [],
    hasFilters: false,
    ...overrides,
  };
}

describe('post-search-filter SQL builders and re-exports', () => {
  it('builds exact SQL for single and multi author lookups and preserves posts.ts re-exports', () => {
    assert.equal(AUTHOR_LOOKUP_CHUNK_SIZE, 50);
    assert.equal(
      buildAuthorLookupByIdSql(1),
      'SELECT id FROM users WHERE id = ?',
    );
    assert.equal(
      buildAuthorLookupByIdSql(3),
      'SELECT id FROM users WHERE id IN (?, ?, ?)',
    );
    assert.equal(
      buildAuthorLookupByNicknameLowerSql(1),
      'SELECT id, nickname_lower FROM users WHERE nickname_lower = ?',
    );
    assert.equal(
      buildAuthorLookupByNicknameLowerSql(2),
      'SELECT id, nickname_lower FROM users WHERE nickname_lower IN (?, ?)',
    );

    assert.equal(reexportedBuildAuthorLookupByIdSql, buildAuthorLookupByIdSql);
    assert.equal(
      reexportedBuildAuthorLookupByNicknameLowerSql,
      buildAuthorLookupByNicknameLowerSql,
    );
  });
});

describe('post-search-filter author batch planning and intersection', () => {
  it('deduplicates and chunks >50 authors across ID and nickname_lower statements', () => {
    const { db, prepared } = createMockDb();
    const authors = Array.from({ length: 65 }, (_, idx) => `Author_${idx}`);
    // Add case-variant duplicate to verify raw vs lower deduplication
    authors.push('author_0', 'Author_0');

    const plan = buildAuthorLookupBatchPlan(db, authors);

    // uniqueRawAuthors: 66 (65 + 'author_0') -> 2 chunks (50 + 16)
    // uniqueLowerAuthors: 65 -> 2 chunks (50 + 15)
    assert.equal(plan.idStatementCount, 2);
    assert.equal(plan.nickStatementCount, 2);
    assert.equal(plan.statements.length, 4);
    assert.equal(prepared.length, 4);
    assert.equal(prepared[0].sql, buildAuthorLookupByIdSql(50));
    assert.equal(prepared[0].params.length, 50);
    assert.equal(prepared[1].sql, buildAuthorLookupByIdSql(16));
    assert.equal(prepared[1].params.length, 16);
    assert.equal(prepared[2].sql, buildAuthorLookupByNicknameLowerSql(50));
    assert.equal(prepared[2].params.length, 50);
    assert.equal(prepared[3].sql, buildAuthorLookupByNicknameLowerSql(15));
    assert.equal(prepared[3].params.length, 15);
  });

  it('intersects multiple author tokens across ID and nickname matches and supports startIndex offset', () => {
    const plan = { idStatementCount: 1, nickStatementCount: 1 };
    const batchResults = [
      // Piggybacked statement (e.g. admin_config.site_name) at index 0
      { results: [{ site_name: 'ATD' }] },
      // ID lookup results at index 1
      { results: [{ id: 'u_alice' }] },
      // Nickname lookup results at index 2
      {
        results: [
          { id: 'u_alice', nickname_lower: 'alice' },
          { id: 'u_alice_2', nickname_lower: 'alice' },
        ],
      },
    ];

    const resolved = resolveAuthorIntersectionFromBatch(
      ['Alice', 'u_alice'],
      batchResults,
      plan,
      { startIndex: 1 },
    );
    assert.deepEqual(resolved, ['u_alice']);

    const disjoint = resolveAuthorIntersectionFromBatch(
      ['Alice', 'bob'],
      batchResults,
      plan,
      { startIndex: 1 },
    );
    assert.deepEqual(disjoint, []);
  });

  it('combines from:me (requireCurrentUser) with explicit authors', () => {
    const plan = { idStatementCount: 1, nickStatementCount: 1 };
    const batchResults = [
      { results: [] },
      {
        results: [
          { id: 'u_me', nickname_lower: 'shared' },
          { id: 'u_other', nickname_lower: 'shared' },
        ],
      },
    ];

    assert.deepEqual(
      resolveAuthorIntersectionFromBatch(['shared'], batchResults, plan, {
        requireCurrentUser: true,
        currentUserId: 'u_me',
      }),
      ['u_me'],
    );

    assert.deepEqual(
      resolveAuthorIntersectionFromBatch(['shared'], batchResults, plan, {
        requireCurrentUser: true,
        currentUserId: 'u_third',
      }),
      [],
    );
  });

  it('resolvePostSearchAuthors skips D1 when authors is empty and executes chunked batch otherwise', async () => {
    const { db, batches } = createMockDb((records) =>
      records.map((rec) => {
        if (rec.sql.includes('nickname_lower')) {
          return {
            results: [{ id: 'u_1', nickname_lower: 'alice' }],
          };
        }
        return { results: [] };
      }),
    );

    const noAuthors = await resolvePostSearchAuthors(
      db,
      makeParsedSearch({ requireCurrentUser: true }),
      'u_me',
    );
    assert.equal(noAuthors, null);
    assert.equal(batches.length, 0);

    const matched = await resolvePostSearchAuthors(
      db,
      makeParsedSearch({ authors: ['Alice'] }),
      'u_me',
    );
    assert.deepEqual(matched, ['u_1']);
    assert.equal(batches.length, 1);
    assert.equal(batches[0].length, 2);
  });
});

describe('post-search-filter appendPostSearchConditions', () => {
  it('selects = ?, IN (...), and json_each(?) based on resolvedAuthorIds length and useJsonEachFallback', () => {
    // Single author
    const c1: string[] = [];
    const p1: (string | number)[] = [];
    appendPostSearchConditions(c1, p1, {
      parsedSearch: makeParsedSearch(),
      resolvedAuthorIds: ['u_1'],
      explicitTagMode: 'exists',
    });
    assert.deepEqual(c1, ['p.author_id = ?']);
    assert.deepEqual(p1, ['u_1']);

    // Small set (<= 50)
    const c2: string[] = [];
    const p2: (string | number)[] = [];
    appendPostSearchConditions(c2, p2, {
      parsedSearch: makeParsedSearch(),
      resolvedAuthorIds: ['u_1', 'u_2', 'u_3'],
      explicitTagMode: 'exists',
    });
    assert.deepEqual(c2, ['p.author_id IN (?, ?, ?)']);
    assert.deepEqual(p2, ['u_1', 'u_2', 'u_3']);

    // Over 50 authors with default json_each fallback
    const manyAuthors = Array.from(
      { length: AUTHOR_LOOKUP_CHUNK_SIZE + 1 },
      (_, idx) => `u_${idx}`,
    );
    const c3: string[] = [];
    const p3: (string | number)[] = [];
    appendPostSearchConditions(c3, p3, {
      parsedSearch: makeParsedSearch(),
      resolvedAuthorIds: manyAuthors,
      explicitTagMode: 'exists',
    });
    assert.deepEqual(c3, ['p.author_id IN (SELECT value FROM json_each(?))']);
    assert.deepEqual(p3, [JSON.stringify(manyAuthors)]);

    // Over 50 authors with json_each fallback disabled
    const c4: string[] = [];
    const p4: (string | number)[] = [];
    appendPostSearchConditions(c4, p4, {
      parsedSearch: makeParsedSearch(),
      resolvedAuthorIds: manyAuthors,
      explicitTagMode: 'exists',
      useJsonEachFallback: false,
    });
    assert.equal(
      c4[0],
      `p.author_id IN (${manyAuthors.map(() => '?').join(', ')})`,
    );
    assert.deepEqual(p4, manyAuthors);

    // Defensive empty resolvedAuthorIds
    const c5: string[] = [];
    const p5: (string | number)[] = [];
    appendPostSearchConditions(c5, p5, {
      parsedSearch: makeParsedSearch(),
      resolvedAuthorIds: [],
      explicitTagMode: 'exists',
    });
    assert.deepEqual(c5, ['1 = 0']);
    assert.deepEqual(p5, []);
  });

  it('evaluates FTS5 eligibility by Unicode code point length and builds escaped MATCH queries', () => {
    assert.equal(canUsePostFts5Keyword(''), false);
    assert.equal(canUsePostFts5Keyword('a'), false);
    assert.equal(canUsePostFts5Keyword('喝茶'), false);
    // Surrogate-pair emoji + 1 ASCII char has UTF-16 length 3 but only 2 code points
    assert.equal(canUsePostFts5Keyword('🚀a'), false);
    assert.equal(canUsePostFts5Keyword('🚀ab'), true);
    assert.equal(canUsePostFts5Keyword('abc'), true);
    assert.equal(canUsePostFts5Keyword('火星基'), true);

    assert.equal(
      buildPostFts5MatchQuery(['AND', 'NOT', 'NEAR']),
      '"AND" AND "NOT" AND "NEAR"',
    );
    assert.equal(
      buildPostFts5MatchQuery(['foo"bar', '100%_raw\\k']),
      '"foo""bar" AND "100%_raw\\k"',
    );
  });

  it('appends requireCurrentUser, date bounds, FTS5 + short LIKE keywords, and join-alias tags in order', () => {
    const conditions: string[] = ['p.parent_post_id IS NULL'];
    const filterParams: (string | number)[] = [];

    appendPostSearchConditions(conditions, filterParams, {
      parsedSearch: makeParsedSearch({
        requireCurrentUser: true,
        sinceIso: '2026-05-01T00:00:00.000Z',
        untilIso: '2026-05-31T23:59:59.999Z',
        keywords: ['100%_raw\\k', 'a%', 'foo"bar', '_\\'],
        explicitTag: 'dev',
        inlineTags: ['ts', 'd1'],
      }),
      resolvedAuthorIds: null,
      currentUserId: 'u_me',
      explicitTagMode: 'join-alias',
    });

    assert.deepEqual(conditions, [
      'p.parent_post_id IS NULL',
      'p.author_id = ?',
      'p.created_at >= ?',
      'p.created_at <= ?',
      'p.rowid IN (SELECT rowid FROM posts_fts WHERE posts_fts MATCH ?)',
      "(p.content LIKE ? ESCAPE '\\' OR p.tags_json LIKE ? ESCAPE '\\')",
      "(p.content LIKE ? ESCAPE '\\' OR p.tags_json LIKE ? ESCAPE '\\')",
      'pt.tag = ?',
      'EXISTS (SELECT 1 FROM post_tags pt_f WHERE pt_f.post_id = p.id AND pt_f.tag = ?)',
      'EXISTS (SELECT 1 FROM post_tags pt_f WHERE pt_f.post_id = p.id AND pt_f.tag = ?)',
    ]);
    assert.deepEqual(filterParams, [
      'u_me',
      '2026-05-01T00:00:00.000Z',
      '2026-05-31T23:59:59.999Z',
      '"100%_raw\\k" AND "foo""bar"',
      '%a\\%%',
      '%a\\%%',
      '%\\_\\\\%',
      '%\\_\\\\%',
      'dev',
      'ts',
      'd1',
    ]);
  });

  it('falls back solely to escaped LIKE when all keywords are shorter than 3 code points', () => {
    const conditions: string[] = [];
    const filterParams: (string | number)[] = [];

    appendPostSearchConditions(conditions, filterParams, {
      parsedSearch: makeParsedSearch({
        keywords: ['喝茶', '🚀a'],
      }),
      resolvedAuthorIds: null,
      explicitTagMode: 'exists',
    });

    assert.deepEqual(conditions, [
      "(p.content LIKE ? ESCAPE '\\' OR p.tags_json LIKE ? ESCAPE '\\')",
      "(p.content LIKE ? ESCAPE '\\' OR p.tags_json LIKE ? ESCAPE '\\')",
    ]);
    assert.deepEqual(filterParams, ['%喝茶%', '%喝茶%', '%🚀a%', '%🚀a%']);
  });

  it('merges and deduplicates explicitTag and inlineTags in exists mode', () => {
    const conditions: string[] = [];
    const filterParams: (string | number)[] = [];

    appendPostSearchConditions(conditions, filterParams, {
      parsedSearch: makeParsedSearch({
        explicitTag: 'dev',
        inlineTags: ['dev', 'ts', 'ts'],
      }),
      resolvedAuthorIds: null,
      explicitTagMode: 'exists',
    });

    assert.deepEqual(conditions, [
      'EXISTS (SELECT 1 FROM post_tags pt_f WHERE pt_f.post_id = p.id AND pt_f.tag = ?)',
      'EXISTS (SELECT 1 FROM post_tags pt_f WHERE pt_f.post_id = p.id AND pt_f.tag = ?)',
    ]);
    assert.deepEqual(filterParams, ['dev', 'ts']);
  });

  it('applies exact language filter when explicit languages are present and overrides preferredLanguages', () => {
    const conditions: string[] = [];
    const filterParams: (string | number)[] = [];

    appendPostSearchConditions(conditions, filterParams, {
      parsedSearch: makeParsedSearch({
        languages: ['en', 'ja'],
        hasFilters: true,
      }),
      resolvedAuthorIds: null,
      explicitTagMode: 'exists',
      preferredLanguages: ['zh'],
    });

    assert.deepEqual(conditions, ['p.language IN (?, ?)']);
    assert.deepEqual(filterParams, ['en', 'ja']);
  });

  it('applies preferredLanguages with NULL fallback when no explicit language filter is present', () => {
    const conditions: string[] = [];
    const filterParams: (string | number)[] = [];

    appendPostSearchConditions(conditions, filterParams, {
      parsedSearch: makeParsedSearch(),
      resolvedAuthorIds: null,
      explicitTagMode: 'exists',
      preferredLanguages: ['zh', 'en'],
    });

    assert.deepEqual(conditions, [
      '(p.language IN (?, ?) OR p.language IS NULL)',
    ]);
    assert.deepEqual(filterParams, ['zh', 'en']);
  });

  it('builds content-type, domain, mention, and exclusion SQL clauses accurately', () => {
    const conditions: string[] = [];
    const filterParams: (string | number)[] = [];

    appendPostSearchConditions(conditions, filterParams, {
      parsedSearch: makeParsedSearch({
        hasTypes: ['image', 'link', 'poll'],
        excludeHasTypes: ['media'],
        domains: ['github.com'],
        excludeDomains: ['spam.example'],
        excludeTags: ['spoiler'],
        excludeKeywords: ['spamword', '广告'],
        hasFilters: true,
      }),
      resolvedAuthorIds: null,
      resolvedExcludeAuthorIds: ['u-muted'],
      resolvedMentionUserGroups: [['u-alice', 'u-alice-2']],
      resolvedExcludeMentionUserIds: ['u-bob'],
      explicitTagMode: 'exists',
    });

    assert.equal(
      buildPostFts5OrMatchQuery(['spamword', 'promo']),
      '"spamword" OR "promo"',
    );
    assert.ok(conditions.some((c) => c.includes("p.image_url, ''")));
    assert.ok(conditions.includes('p.id IN (SELECT post_id FROM post_links)'));
    assert.ok(
      conditions.includes(
        'EXISTS (SELECT 1 FROM post_polls pp_has WHERE pp_has.post_id = p.id)',
      ),
    );
    assert.ok(
      conditions.includes(
        'p.id IN (SELECT post_id FROM post_links WHERE domain_reversed = ? UNION SELECT post_id FROM post_links WHERE domain_reversed >= ? AND domain_reversed < ?)',
      ),
    );
    assert.ok(
      conditions.includes(
        'NOT EXISTS (SELECT 1 FROM post_links pl_ed WHERE pl_ed.post_id = p.id AND (pl_ed.domain_reversed = ? OR (pl_ed.domain_reversed >= ? AND pl_ed.domain_reversed < ?)))',
      ),
    );
    assert.ok(
      conditions.includes(
        'NOT EXISTS (SELECT 1 FROM post_tags pt_ex WHERE pt_ex.post_id = p.id AND pt_ex.tag = ?)',
      ),
    );
    assert.ok(conditions.includes('p.author_id != ?'));
    assert.ok(
      conditions.includes(
        'p.id IN (SELECT post_id FROM post_mentions WHERE mentioned_user_id IN (?, ?))',
      ),
    );
    assert.ok(
      conditions.includes(
        'NOT EXISTS (SELECT 1 FROM post_mentions pm_ex WHERE pm_ex.post_id = p.id AND pm_ex.mentioned_user_id = ?)',
      ),
    );
    assert.ok(
      conditions.includes(
        'p.rowid NOT IN (SELECT rowid FROM posts_fts WHERE posts_fts MATCH ?)',
      ),
    );
    assert.ok(
      conditions.includes(
        "NOT (p.content LIKE ? ESCAPE '\\' OR p.tags_json LIKE ? ESCAPE '\\')",
      ),
    );
    assert.deepEqual(filterParams, [
      'u-muted',
      '"spamword"',
      '%广告%',
      '%广告%',
      'spoiler',
      'com.github',
      'com.github.',
      'com.github/',
      'example.spam',
      'example.spam.',
      'example.spam/',
      'u-alice',
      'u-alice-2',
      'u-bob',
    ]);
  });

  it('resolves authors, excludeAuthors, and mentions in a single batched DB lookup', async () => {
    const { db, batches } = createMockDb((stmts) =>
      stmts.map((stmt) => {
        if (stmt.sql.includes('WHERE id IN')) {
          return { results: [{ id: 'u1' }] };
        }
        if (stmt.sql.includes('nickname_lower IN')) {
          return {
            results: [
              { id: 'u2', nickname_lower: 'alice' },
              { id: 'u3', nickname_lower: 'bob' },
            ],
          };
        }
        return { results: [] };
      }),
    );

    const resolved = await resolvePostSearchUserFilters(
      db,
      makeParsedSearch({
        authors: ['u1'],
        excludeAuthors: ['bob'],
        mentions: ['alice'],
        excludeMentions: ['u1'],
        hasFilters: true,
      }),
      'u-me',
    );

    assert.equal(batches.length, 1);
    assert.deepEqual(resolved.resolvedAuthorIds, ['u1']);
    assert.deepEqual(resolved.resolvedExcludeAuthorIds, ['u3']);
    assert.deepEqual(resolved.resolvedMentionUserGroups, [['u2']]);
    assert.deepEqual(resolved.resolvedExcludeMentionUserIds, ['u1']);
  });
});
