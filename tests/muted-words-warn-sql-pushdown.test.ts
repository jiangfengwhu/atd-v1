import assert from 'node:assert/strict';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  buildPostSelectQuery,
  hydratePosts,
  type PostRow,
} from '../src/lib/posts-query';
import {
  buildActiveMutedWordsStatement,
  buildPostWarnMutedWordMatchesStatements,
  type MutedWordRow,
  matchPostMutedWordRules,
  serializeMutedWordRow,
} from '../src/lib/safety';
import { authRoutes } from '../src/routes/auth';
import { postRoutes } from '../src/routes/posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);
app.route('/api/posts', postRoutes);

interface TracedQuery {
  sql: string;
  params: unknown[];
  returnedBytes: number;
}

interface QueryTrace {
  batchCalls: number;
  singleCalls: number;
  batches: TracedQuery[][];
  queries: TracedQuery[];
  totalReturnedBytes: number;
}

function createTrace(): QueryTrace {
  return {
    batchCalls: 0,
    singleCalls: 0,
    batches: [],
    queries: [],
    totalReturnedBytes: 0,
  };
}

function measureResultBytes(res: unknown): number {
  try {
    return Buffer.byteLength(JSON.stringify(res ?? null), 'utf8');
  } catch {
    return 0;
  }
}

function createTracingD1(rawDb: D1Database, trace: QueryTrace): D1Database {
  const stmtMeta = new WeakMap<
    D1PreparedStatement,
    { sql: string; params: unknown[] }
  >();

  const wrapStmt = (
    stmt: D1PreparedStatement,
    sql: string,
    params: unknown[],
  ): D1PreparedStatement => {
    const proxy = new Proxy(stmt, {
      get(target, prop, receiver) {
        if (prop === 'bind') {
          return (...nextParams: unknown[]) => {
            const bound = target.bind(...nextParams);
            return wrapStmt(bound, sql, nextParams);
          };
        }
        if (prop === 'first' || prop === 'all' || prop === 'run') {
          return async (...args: unknown[]) => {
            trace.singleCalls += 1;
            const res = await (
              target[prop] as (...a: unknown[]) => Promise<unknown>
            )(...args);
            const bytes = measureResultBytes(res);
            trace.totalReturnedBytes += bytes;
            trace.queries.push({ sql, params, returnedBytes: bytes });
            return res;
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    stmtMeta.set(proxy, { sql, params });
    return proxy;
  };

  return new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === 'prepare') {
        return (sql: string) => wrapStmt(target.prepare(sql), sql, []);
      }
      if (prop === 'batch') {
        return async <T = unknown>(
          stmts: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
          trace.batchCalls += 1;
          const results = await target.batch<T>(stmts);
          const batchEntries: TracedQuery[] = [];
          for (let i = 0; i < stmts.length; i += 1) {
            const meta = stmtMeta.get(stmts[i]) ?? {
              sql: '<unknown>',
              params: [],
            };
            const bytes = measureResultBytes(results[i]?.results ?? []);
            trace.totalReturnedBytes += bytes;
            const entry: TracedQuery = {
              sql: meta.sql,
              params: meta.params,
              returnedBytes: bytes,
            };
            batchEntries.push(entry);
            trace.queries.push(entry);
          }
          trace.batches.push(batchEntries);
          return results;
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

describe('Warn muted words SQL pushdown, hide/warn gating, EXPLAIN QUERY PLAN, and benchmark', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `mwp_${Date.now()}`;
  const viewerWarnOnlyId = `${prefix}_viewer_warn`;
  const viewerHideOnlyId = `${prefix}_viewer_hide`;
  const viewerBothId = `${prefix}_viewer_both`;
  const followedId = `${prefix}_followed`;
  const strangerId = `${prefix}_stranger`;

  const viewerWarnOnlyToken = `${prefix}_tok_warn`;
  const viewerHideOnlyToken = `${prefix}_tok_hide`;
  const viewerBothToken = `${prefix}_tok_both`;

  const now = '2026-06-01T12:00:00.000Z';
  const future = '2027-12-31T23:59:59.000Z';
  const past = '2025-01-01T00:00:00.000Z';
  const scopeMarker = `mwpScope${Date.now().toString(36)}`;

  const seedUser = async (id: string, nickname: string) => {
    await db
      .prepare(
        `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
      )
      .bind(
        id,
        `${id}@example.com`,
        nickname,
        nickname.toLowerCase(),
        id,
        now,
        now,
      )
      .run();
  };

  const seedSession = async (userId: string, token: string) => {
    const tokenHash = await sha256Hex(token);
    await db
      .prepare(
        `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at, last_active_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(`${prefix}_sess_${userId}`, userId, tokenHash, future, now, now)
      .run();
  };

  const seedPost = async (opts: {
    id: string;
    authorId: string;
    content: string;
    tags?: string[];
    quotedPostId?: string | null;
    createdAt?: string;
  }) => {
    const tags = opts.tags ?? [];
    const createdAt = opts.createdAt ?? now;
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, quoted_post_id, likes_count, comments_count, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', ?, 'public', ?, 0, 0, ?, ?)`,
      )
      .bind(
        opts.id,
        opts.authorId,
        opts.content,
        JSON.stringify(tags),
        opts.quotedPostId ?? null,
        createdAt,
        createdAt,
      )
      .run();
    for (const tag of tags) {
      await db
        .prepare(
          'INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
        )
        .bind(opts.id, tag, createdAt)
        .run();
    }
  };

  const seedMutedWord = async (opts: {
    id: string;
    userId: string;
    keyword: string;
    target?: 'content' | 'tag' | 'both';
    actorScope?: 'all' | 'exclude_following';
    action: 'hide' | 'warn';
    contexts?: string[];
    expiresAt?: string | null;
    createdAt?: string;
  }) => {
    await db
      .prepare(
        `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, action, contexts, mute_notifications, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      )
      .bind(
        opts.id,
        opts.userId,
        opts.keyword.toLowerCase(),
        opts.target ?? 'both',
        opts.actorScope ?? 'all',
        opts.action,
        JSON.stringify(opts.contexts ?? ['home', 'discover', 'profile']),
        opts.expiresAt ?? null,
        opts.createdAt ?? now,
      )
      .run();
  };

  before(async () => {
    const proxy = await getPlatformProxy({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: {
        path: path.resolve(process.cwd(), '.wrangler/state/v3'),
      },
    });
    disposeProxy = proxy.dispose;
    db = proxy.env.DB as D1Database;

    await seedUser(viewerWarnOnlyId, 'WarnOnlyViewer');
    await seedUser(viewerHideOnlyId, 'HideOnlyViewer');
    await seedUser(viewerBothId, 'BothViewer');
    await seedUser(followedId, 'FollowedAuthor');
    await seedUser(strangerId, 'StrangerAuthor');

    await seedSession(viewerWarnOnlyId, viewerWarnOnlyToken);
    await seedSession(viewerHideOnlyId, viewerHideOnlyToken);
    await seedSession(viewerBothId, viewerBothToken);

    // viewerBoth follows followedId
    await db
      .prepare(
        'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(viewerBothId, followedId, now)
      .run();
  });

  after(async () => {
    const likePattern = `${prefix}%`;
    await db
      .prepare('DELETE FROM post_tags WHERE post_id LIKE ?')
      .bind(likePattern)
      .run();
    await db
      .prepare('DELETE FROM posts WHERE id LIKE ?')
      .bind(likePattern)
      .run();
    await db
      .prepare('DELETE FROM user_muted_words WHERE id LIKE ? OR user_id LIKE ?')
      .bind(likePattern, likePattern)
      .run();
    await db
      .prepare('DELETE FROM user_follows WHERE follower_id LIKE ?')
      .bind(likePattern)
      .run();
    await db
      .prepare('DELETE FROM sessions WHERE id LIKE ?')
      .bind(likePattern)
      .run();
    await db
      .prepare('DELETE FROM users WHERE id LIKE ?')
      .bind(likePattern)
      .run();
    await disposeProxy();
  });

  it('matches content, tag, both, exclude_following, literal wildcards (% _ \\), tail-truncated content, quoted posts, and self exemptions with exact parity to matchPostMutedWordRules', async () => {
    const tailFiller = '前缀测试正文内容用于触发六百字符截断。'.repeat(40);
    assert.ok(tailFiller.length > 700);

    const pContentTailId = `${prefix}_p_content_tail`;
    const pTagOnlyId = `${prefix}_p_tag_only`;
    const pBothId = `${prefix}_p_both`;
    const pWildcardMatchId = `${prefix}_p_wildcard_match`;
    const pWildcardNonMatchId = `${prefix}_p_wildcard_nonmatch`;
    const pFollowedExclId = `${prefix}_p_followed_excl`;
    const pSelfMainId = `${prefix}_p_self_main`;
    const pSelfQuotedTargetId = `${prefix}_p_self_quoted_target`;
    const pQuotingSelfId = `${prefix}_p_quoting_self`;
    const pQuotedTailTargetId = `${prefix}_p_quoted_tail_target`;
    const pQuotingStrangerId = `${prefix}_p_quoting_stranger`;
    const pExpiredOnlyId = `${prefix}_p_expired_only`;

    await seedPost({
      id: pContentTailId,
      authorId: strangerId,
      content: `${scopeMarker} ${tailFiller} SecretTailWord`,
      createdAt: '2026-06-01T12:10:00.000Z',
    });
    await seedPost({
      id: pTagOnlyId,
      authorId: strangerId,
      content: `${scopeMarker} 普通正文不含关键词`,
      tags: ['MixedCaseTag'],
      createdAt: '2026-06-01T12:09:00.000Z',
    });
    await seedPost({
      id: pBothId,
      authorId: strangerId,
      content: `${scopeMarker} 正文和标签都命中 BothKey`,
      tags: ['bothkey'],
      createdAt: '2026-06-01T12:08:00.000Z',
    });
    await seedPost({
      id: pWildcardMatchId,
      authorId: strangerId,
      content: `${scopeMarker} literal 100%_\\test token`,
      createdAt: '2026-06-01T12:07:00.000Z',
    });
    await seedPost({
      id: pWildcardNonMatchId,
      authorId: strangerId,
      content: `${scopeMarker} literal 100XAYtest token should NOT match wildcard`,
      createdAt: '2026-06-01T12:06:00.000Z',
    });
    await seedPost({
      id: pFollowedExclId,
      authorId: followedId,
      content: `${scopeMarker} followed author says ExclFollowWord`,
      createdAt: '2026-06-01T12:05:00.000Z',
    });
    await seedPost({
      id: pSelfMainId,
      authorId: viewerBothId,
      content: `${scopeMarker} self post SecretTailWord`,
      tags: ['MixedCaseTag'],
      createdAt: '2026-06-01T12:04:00.000Z',
    });
    await seedPost({
      id: pSelfQuotedTargetId,
      authorId: viewerBothId,
      content: `self quoted target SecretTailWord`,
      createdAt: '2026-06-01T12:03:30.000Z',
    });
    await seedPost({
      id: pQuotingSelfId,
      authorId: strangerId,
      content: `${scopeMarker} stranger quoting viewer's own post`,
      quotedPostId: pSelfQuotedTargetId,
      createdAt: '2026-06-01T12:03:00.000Z',
    });
    await seedPost({
      id: pQuotedTailTargetId,
      authorId: strangerId,
      content: `${tailFiller} QuotedTailWarn`,
      createdAt: '2026-06-01T12:02:30.000Z',
    });
    await seedPost({
      id: pQuotingStrangerId,
      authorId: followedId,
      content: `${scopeMarker} clean quoting stranger tail warn`,
      quotedPostId: pQuotedTailTargetId,
      createdAt: '2026-06-01T12:02:00.000Z',
    });
    await seedPost({
      id: pExpiredOnlyId,
      authorId: strangerId,
      content: `${scopeMarker} contains ExpiredWarnWord`,
      createdAt: '2026-06-01T12:01:00.000Z',
    });

    // Seed warn rules for viewerBothId with distinct created_at for deterministic ordering
    const rContent = `${prefix}_mw_content`;
    const rTag = `${prefix}_mw_tag`;
    const rBoth = `${prefix}_mw_both`;
    const rWildcard = `${prefix}_mw_wildcard`;
    const rExclFollow = `${prefix}_mw_excl`;
    const rQuoted = `${prefix}_mw_quoted`;
    const rExpired = `${prefix}_mw_expired`;
    const rWrongCtx = `${prefix}_mw_wrongctx`;

    await seedMutedWord({
      id: rContent,
      userId: viewerBothId,
      keyword: 'secrettailword',
      target: 'content',
      action: 'warn',
      contexts: ['discover'],
      createdAt: '2026-06-01T12:00:08.000Z',
    });
    await seedMutedWord({
      id: rTag,
      userId: viewerBothId,
      keyword: 'mixedcasetag',
      target: 'tag',
      action: 'warn',
      contexts: ['discover'],
      createdAt: '2026-06-01T12:00:07.000Z',
    });
    await seedMutedWord({
      id: rBoth,
      userId: viewerBothId,
      keyword: 'bothkey',
      target: 'both',
      action: 'warn',
      contexts: ['discover'],
      createdAt: '2026-06-01T12:00:06.000Z',
    });
    await seedMutedWord({
      id: rWildcard,
      userId: viewerBothId,
      keyword: '100%_\\test',
      target: 'content',
      action: 'warn',
      contexts: ['discover'],
      createdAt: '2026-06-01T12:00:05.000Z',
    });
    await seedMutedWord({
      id: rExclFollow,
      userId: viewerBothId,
      keyword: 'exclfollowword',
      target: 'content',
      actorScope: 'exclude_following',
      action: 'warn',
      contexts: ['discover'],
      createdAt: '2026-06-01T12:00:04.000Z',
    });
    await seedMutedWord({
      id: rQuoted,
      userId: viewerBothId,
      keyword: 'quotedtailwarn',
      target: 'content',
      action: 'warn',
      contexts: ['discover'],
      createdAt: '2026-06-01T12:00:03.000Z',
    });
    await seedMutedWord({
      id: rExpired,
      userId: viewerBothId,
      keyword: 'expiredwarnword',
      target: 'content',
      action: 'warn',
      contexts: ['discover'],
      expiresAt: past,
      createdAt: '2026-06-01T12:00:02.000Z',
    });
    await seedMutedWord({
      id: rWrongCtx,
      userId: viewerBothId,
      keyword: 'literal',
      target: 'content',
      action: 'warn',
      contexts: ['home'],
      createdAt: '2026-06-01T12:00:01.000Z',
    });

    // Query GET /api/posts?q=scopeMarker&sort=latest with tracing
    const trace = createTrace();
    const tracedDb = createTracingD1(db, trace);
    const res = await app.request(
      `/api/posts?q=${encodeURIComponent(scopeMarker)}&sort=latest&limit=30`,
      {
        headers: {
          Cookie: `${USER_SESSION_COOKIE}=${viewerBothToken}`,
        },
      },
      { DB: tracedDb },
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      posts: Array<{
        id: string;
        filteredBy?: Array<{ ruleId: string; keyword: string; action: string }>;
        quotedPost?: {
          id: string;
          filteredBy?: Array<{
            ruleId: string;
            keyword: string;
            action: string;
          }>;
        } | null;
      }>;
    };

    const byId = new Map(body.posts.map((p) => [p.id, p]));
    assert.deepEqual(byId.get(pContentTailId)?.filteredBy, [
      { ruleId: rContent, keyword: 'secrettailword', action: 'warn' },
    ]);
    assert.deepEqual(byId.get(pTagOnlyId)?.filteredBy, [
      { ruleId: rTag, keyword: 'mixedcasetag', action: 'warn' },
    ]);
    // Both content & tag match must only emit 1 entry per rule
    assert.deepEqual(byId.get(pBothId)?.filteredBy, [
      { ruleId: rBoth, keyword: 'bothkey', action: 'warn' },
    ]);
    assert.deepEqual(byId.get(pWildcardMatchId)?.filteredBy, [
      { ruleId: rWildcard, keyword: '100%_\\test', action: 'warn' },
    ]);
    assert.equal(byId.get(pWildcardNonMatchId)?.filteredBy, undefined);
    assert.equal(byId.get(pFollowedExclId)?.filteredBy, undefined);
    assert.equal(byId.get(pSelfMainId)?.filteredBy, undefined);
    assert.equal(byId.get(pQuotingSelfId)?.filteredBy, undefined);
    assert.equal(byId.get(pQuotingSelfId)?.quotedPost?.filteredBy, undefined);
    assert.equal(byId.get(pQuotingStrangerId)?.filteredBy, undefined);
    assert.deepEqual(byId.get(pQuotingStrangerId)?.quotedPost?.filteredBy, [
      { ruleId: rQuoted, keyword: 'quotedtailwarn', action: 'warn' },
    ]);
    assert.equal(byId.get(pExpiredOnlyId)?.filteredBy, undefined);

    // Ensure NO full-content follow-up re-fetch query was executed!
    const fullContentRefetchQueries = trace.queries.filter((q) =>
      q.sql.includes('SELECT id, content, tags_json FROM posts WHERE id IN'),
    );
    assert.equal(
      fullContentRefetchQueries.length,
      0,
      'Must never re-fetch full posts.content / tags_json during hydration',
    );

    // Verify exact field-by-field parity against in-memory matchPostMutedWordRules
    const activeWarnRows = await buildActiveMutedWordsStatement(
      db,
      viewerBothId,
      {
        nowIso: '2026-06-01T12:30:00.000Z',
        action: 'warn',
        context: 'discover',
      },
    ).all<MutedWordRow>();
    const rules = (activeWarnRows.results ?? []).map(serializeMutedWordRow);
    const followedSet = new Set([followedId]);
    const allMainIds = [
      pContentTailId,
      pTagOnlyId,
      pBothId,
      pWildcardMatchId,
      pWildcardNonMatchId,
      pFollowedExclId,
      pSelfMainId,
      pQuotingSelfId,
      pQuotingStrangerId,
      pExpiredOnlyId,
    ];
    for (const id of allMainIds) {
      const fullPost = await db
        .prepare('SELECT author_id, content, tags_json FROM posts WHERE id = ?')
        .bind(id)
        .first<{ author_id: string; content: string; tags_json: string }>();
      assert.ok(fullPost);
      const expected = matchPostMutedWordRules({
        rules,
        viewerId: viewerBothId,
        authorId: fullPost.author_id,
        content: fullPost.content,
        tags: JSON.parse(fullPost.tags_json) as string[],
        followedAuthorIds: followedSet,
        context: 'discover',
        action: 'warn',
      });
      const actual = byId.get(id)?.filteredBy ?? [];
      assert.deepEqual(actual, expected, `Parity mismatch for post ${id}`);
    }

    // Verify chunking splits statements cleanly
    const chunkedStmts = buildPostWarnMutedWordMatchesStatements(
      db,
      allMainIds,
      viewerBothId,
      { context: 'discover', chunkSize: 4 },
    );
    assert.equal(chunkedStmts.length, Math.ceil(allMainIds.length / 4));
  });

  it('skips warn SQL entirely for hide-only users and skips hide SQL for warn-only users across feed & profile routes', async () => {
    await seedMutedWord({
      id: `${prefix}_mw_hide_only`,
      userId: viewerHideOnlyId,
      keyword: 'hideonlykeyword',
      action: 'hide',
      contexts: ['home', 'discover', 'profile'],
    });
    await seedMutedWord({
      id: `${prefix}_mw_warn_only`,
      userId: viewerWarnOnlyId,
      keyword: 'warnonlykeyword',
      action: 'warn',
      contexts: ['home', 'discover', 'profile'],
    });

    // 1. Hide-only user on GET /api/posts
    const hideTrace = createTrace();
    const hideRes = await app.request(
      `/api/posts?q=${encodeURIComponent(scopeMarker)}&sort=latest&limit=10`,
      {
        headers: { Cookie: `${USER_SESSION_COOKIE}=${viewerHideOnlyToken}` },
      },
      { DB: createTracingD1(db, hideTrace) },
    );
    assert.equal(hideRes.status, 200);
    const hideWarnQueries = hideTrace.queries.filter(
      (q) =>
        q.sql.includes("action = 'warn'") && !q.sql.includes('FROM sessions s'),
    );
    assert.equal(
      hideWarnQueries.length,
      0,
      'Hide-only user must execute 0 warn match queries in hydration batch',
    );
    const hideFeedHideClauses = hideTrace.queries.filter(
      (q) =>
        q.sql.includes("action = 'hide'") && !q.sql.includes('FROM sessions s'),
    );
    assert.ok(
      hideFeedHideClauses.length >= 1,
      'Hide-only user must still apply SQL hide filter',
    );

    // 2. Warn-only user on GET /api/posts
    const warnTrace = createTrace();
    const warnRes = await app.request(
      `/api/posts?q=${encodeURIComponent(scopeMarker)}&sort=latest&limit=10`,
      {
        headers: { Cookie: `${USER_SESSION_COOKIE}=${viewerWarnOnlyToken}` },
      },
      { DB: createTracingD1(db, warnTrace) },
    );
    assert.equal(warnRes.status, 200);
    const warnPushdownQueries = warnTrace.queries.filter(
      (q) =>
        q.sql.includes("action = 'warn'") && !q.sql.includes('FROM sessions s'),
    );
    assert.equal(
      warnPushdownQueries.length,
      1,
      'Warn-only user must execute exactly 1 pushed-down warn match query in main hydration batch',
    );
    const warnFeedHideClauses = warnTrace.queries.filter(
      (q) =>
        q.sql.includes("action = 'hide'") && !q.sql.includes('FROM sessions s'),
    );
    assert.equal(
      warnFeedHideClauses.length,
      0,
      'Warn-only user must skip SQL hide filter clauses',
    );

    // 3. Hide-only user on GET /api/users/:id/activity?tab=posts
    const profileHideTrace = createTrace();
    const profileHideRes = await app.request(
      `/api/users/${strangerId}/activity?tab=posts&limit=10`,
      {
        headers: { Cookie: `${USER_SESSION_COOKIE}=${viewerHideOnlyToken}` },
      },
      { DB: createTracingD1(db, profileHideTrace) },
    );
    assert.equal(profileHideRes.status, 200);
    const profileHideWarnQueries = profileHideTrace.queries.filter(
      (q) =>
        q.sql.includes("action = 'warn'") && !q.sql.includes('FROM sessions s'),
    );
    assert.equal(
      profileHideWarnQueries.length,
      0,
      'Hide-only user on profile activity must execute 0 warn match queries',
    );
  });

  it('EXPLAIN QUERY PLAN confirms index usage for buildPostWarnMutedWordMatchesStatements and getSessionUserForFeed without table scans', async () => {
    const samplePostIds = [
      `${prefix}_p_content_tail`,
      `${prefix}_p_tag_only`,
      `${prefix}_p_both`,
    ];
    const placeholders = samplePostIds.map(() => '?').join(', ');
    const warnPlanRes = await db
      .prepare(
        `EXPLAIN QUERY PLAN
         SELECT p.id AS post_id, mw.id AS rule_id, mw.keyword, mw.action
         FROM user_muted_words mw
         JOIN posts p ON p.id IN (${placeholders})
         WHERE mw.user_id = ?
           AND mw.action = 'warn'
           AND INSTR(mw.contexts, ?) > 0
           AND (mw.expires_at IS NULL OR mw.expires_at > ?)
           AND p.author_id != ?
           AND (
             mw.actor_scope = 'all'
             OR NOT EXISTS (
               SELECT 1
               FROM user_follows uf_mw
               WHERE uf_mw.follower_id = ?
                 AND uf_mw.following_id = p.author_id
             )
           )
           AND (
             (
               mw.target IN ('content', 'both')
               AND INSTR(LOWER(COALESCE(p.content, '')), mw.keyword) > 0
             )
             OR (
               mw.target IN ('tag', 'both')
               AND EXISTS (
                 SELECT 1
                 FROM post_tags pt_mw
                 WHERE pt_mw.post_id = p.id
                   AND LOWER(pt_mw.tag) = mw.keyword
               )
             )
           )
         ORDER BY mw.created_at DESC`,
      )
      .bind(
        ...samplePostIds,
        viewerBothId,
        '"discover"',
        now,
        viewerBothId,
        viewerBothId,
      )
      .all<{ detail: string }>();

    const warnPlanLines = (warnPlanRes.results ?? []).map((r) => r.detail);
    const warnPlanText = warnPlanLines.join('\n');
    console.log(
      '[EXPLAIN QUERY PLAN buildPostWarnMutedWordMatchesStatements]\n' +
        warnPlanText,
    );

    assert.match(
      warnPlanText,
      /SEARCH mw USING INDEX idx_user_muted_words_user_action_expires/,
      `Expected user_muted_words to use idx_user_muted_words_user_action_expires:\n${warnPlanText}`,
    );
    assert.match(
      warnPlanText,
      /SEARCH p USING INDEX sqlite_autoindex_posts_1/,
      `Expected posts to use primary key lookup:\n${warnPlanText}`,
    );
    assert.match(
      warnPlanText,
      /SEARCH pt_mw USING (COVERING )?INDEX idx_post_tags_post_lower_tag/,
      `Expected post_tags to use idx_post_tags_post_lower_tag:\n${warnPlanText}`,
    );
    assert.match(
      warnPlanText,
      /SEARCH uf_mw USING COVERING INDEX sqlite_autoindex_user_follows_1/,
      `Expected user_follows to use covering primary key lookup:\n${warnPlanText}`,
    );
    assert.ok(
      !warnPlanLines.some((line) => /\bSCAN\b/.test(line)),
      `Expected no full table SCAN in warn pushdown plan:\n${warnPlanText}`,
    );

    // Verify getSessionUserForFeed EXISTS subqueries hit covering index idx_user_muted_words_user_action_expires
    const gatePlanRes = await db
      .prepare(
        `EXPLAIN QUERY PLAN
         SELECT
           EXISTS (
             SELECT 1
             FROM user_muted_words mw
             WHERE mw.user_id = ?
               AND mw.action = 'hide'
               AND (mw.expires_at IS NULL OR mw.expires_at > ?)
           ) AS has_active_muted_words_hide,
           EXISTS (
             SELECT 1
             FROM user_muted_words mw
             WHERE mw.user_id = ?
               AND mw.action = 'warn'
               AND (mw.expires_at IS NULL OR mw.expires_at > ?)
           ) AS has_active_muted_words_warn`,
      )
      .bind(viewerBothId, now, viewerBothId, now)
      .all<{ detail: string }>();

    const gatePlanText = (gatePlanRes.results ?? [])
      .map((r) => r.detail)
      .join('\n');
    console.log('[EXPLAIN QUERY PLAN session hide/warn gate]\n' + gatePlanText);
    assert.match(
      gatePlanText,
      /SEARCH mw USING COVERING INDEX idx_user_muted_words_user_action_expires/,
    );
  });

  it('benchmark: 20 pre-truncated 4000-char main posts + 10 quoted posts + 20 active warn rules eliminates 2nd db.batch and reduces D1 warn transfer bytes by >95%', async () => {
    const benchViewerId = `${prefix}_bench_viewer`;
    const benchHideViewerId = `${prefix}_bench_hide_viewer`;
    await seedUser(benchViewerId, 'BenchWarnViewer');
    await seedUser(benchHideViewerId, 'BenchHideViewer');
    await seedMutedWord({
      id: `${prefix}_bench_mw_hide`,
      userId: benchHideViewerId,
      keyword: 'benchhideonly',
      action: 'hide',
      contexts: ['discover'],
    });

    // Seed 20 active warn rules
    for (let r = 0; r < 20; r += 1) {
      await seedMutedWord({
        id: `${prefix}_bench_mw_warn_${r}`,
        userId: benchViewerId,
        keyword: `benchwarnkw${r}`,
        target: r % 3 === 0 ? 'tag' : r % 3 === 1 ? 'content' : 'both',
        actorScope: r % 2 === 0 ? 'all' : 'exclude_following',
        action: 'warn',
        contexts: ['discover'],
        createdAt: `2026-06-01T12:00:${String(r).padStart(2, '0')}.000Z`,
      });
    }

    const longBody4000 =
      '这是一段用于性能基准验证的长正文内容填充片段。'.repeat(180);
    assert.ok(longBody4000.length >= 3800);

    // Seed 10 quoted posts (4000 chars each, 3 matching warn rules in tail or tag)
    const quotedIds: string[] = [];
    for (let q = 0; q < 10; q += 1) {
      const qId = `${prefix}_bench_quoted_${q}`;
      quotedIds.push(qId);
      const kwIdx = q * 2 + 1;
      const suffix = q < 3 ? ` benchwarnkw${kwIdx}` : ' cleanquoted';
      await seedPost({
        id: qId,
        authorId: strangerId,
        content: `${longBody4000.slice(0, 3980)}${suffix}`,
        tags: q < 3 && kwIdx % 3 === 0 ? [`benchwarnkw${kwIdx}`] : [],
        createdAt: `2026-06-01T11:00:${String(q).padStart(2, '0')}.000Z`,
      });
    }

    // Seed 20 main posts (4000 chars each, first 10 quote the 10 quoted posts, 5 match warn rules in tail or tag)
    const mainIds: string[] = [];
    for (let i = 0; i < 20; i += 1) {
      const pId = `${prefix}_bench_main_${i}`;
      mainIds.push(pId);
      const kwIdx = i * 2 + 1;
      const suffix = i < 5 ? ` benchwarnkw${kwIdx}` : ' cleanmain';
      await seedPost({
        id: pId,
        authorId: i % 2 === 0 ? strangerId : followedId,
        content: `${longBody4000.slice(0, 3980)}${suffix}`,
        tags: i < 5 && kwIdx % 3 === 0 ? [`benchwarnkw${kwIdx}`] : [],
        quotedPostId: i < 10 ? quotedIds[i] : null,
        createdAt: `2026-06-01T12:30:${String(i).padStart(2, '0')}.000Z`,
      });
    }

    const placeholders = mainIds.map(() => '?').join(', ');
    const listSql = buildPostSelectQuery({
      includeViewerState: true,
      contentMode: 'list',
      whereClause: `WHERE p.id IN (${placeholders})`,
      orderByClause: 'ORDER BY p.created_at DESC',
    });
    const listRowsRes = await db
      .prepare(listSql)
      .bind(
        benchViewerId,
        benchViewerId,
        benchViewerId,
        benchViewerId,
        ...mainIds,
      )
      .all<PostRow>();
    const mainRows = listRowsRes.results ?? [];
    assert.equal(mainRows.length, 20);

    // Measure optimized hydratePosts (SQL pushdown)
    const optTrace = createTrace();
    const optDb = createTracingD1(db, optTrace);
    const optLatencies: number[] = [];
    let optHydrated = await hydratePosts(optDb, mainRows, benchViewerId, {
      mode: 'list',
      nowIso: '2026-06-01T13:00:00.000Z',
      viewerHasActiveHideMutedWords: false,
      viewerHasActiveWarnMutedWords: true,
      mutedWordsContext: 'discover',
    });

    assert.equal(
      optTrace.batchCalls,
      1,
      'Optimized hydratePosts must execute exactly 1 db.batch call (eliminating 2nd serial batch)',
    );
    const optWarnStmt = optTrace.queries.find((q) =>
      q.sql.includes("action = 'warn'"),
    );
    assert.ok(optWarnStmt, 'Expected pushed-down warn SQL in primary batch');

    // Run 15 iterations for P50/P95 Worker hydration latency comparison
    for (let iter = 0; iter < 15; iter += 1) {
      const t0 = performance.now();
      optHydrated = await hydratePosts(db, mainRows, benchViewerId, {
        mode: 'list',
        nowIso: '2026-06-01T13:00:00.000Z',
        viewerHasActiveHideMutedWords: false,
        viewerHasActiveWarnMutedWords: true,
        mutedWordsContext: 'discover',
      });
      optLatencies.push(performance.now() - t0);
    }

    // Measure baseline (pre-optimization): 2nd serial db.batch fetching full posts.content + tags_json + rules + in-memory matchPostMutedWordRules
    const baseTrace = createTrace();
    const baseDb = createTracingD1(db, baseTrace);
    const allTargetIds = [...mainIds, ...quotedIds];
    const allTargetPlaceholders = allTargetIds.map(() => '?').join(', ');
    const baseLatencies: number[] = [];

    const runBaselineWarnStep = async (targetDb: D1Database) => {
      const [rulesRes] = await targetDb.batch([
        buildActiveMutedWordsStatement(targetDb, benchViewerId, {
          nowIso: '2026-06-01T13:00:00.000Z',
          action: 'warn',
          context: 'discover',
        }),
      ]);
      const rules = ((rulesRes.results ?? []) as MutedWordRow[]).map(
        serializeMutedWordRow,
      );
      const [contentRes, followRes] = await targetDb.batch([
        targetDb
          .prepare(
            `SELECT id, content, tags_json FROM posts WHERE id IN (${allTargetPlaceholders})`,
          )
          .bind(...allTargetIds),
        targetDb
          .prepare(
            'SELECT following_id AS author_id FROM user_follows WHERE follower_id = ? AND following_id IN (?, ?)',
          )
          .bind(benchViewerId, strangerId, followedId),
      ]);
      const followedSet = new Set(
        ((followRes.results ?? []) as Array<{ author_id: string }>).map(
          (r) => r.author_id,
        ),
      );
      const fullRows = (contentRes.results ?? []) as Array<{
        id: string;
        content: string;
        tags_json: string;
      }>;
      let matchCount = 0;
      for (const row of fullRows) {
        const matches = matchPostMutedWordRules({
          rules,
          viewerId: benchViewerId,
          authorId: strangerId,
          content: row.content,
          tags: JSON.parse(row.tags_json) as string[],
          followedAuthorIds: followedSet,
          context: 'discover',
          action: 'warn',
        });
        matchCount += matches.length;
      }
      return matchCount;
    };

    await runBaselineWarnStep(baseDb);
    for (let iter = 0; iter < 15; iter += 1) {
      const t0 = performance.now();
      await runBaselineWarnStep(db);
      baseLatencies.push(performance.now() - t0);
    }

    const percentile = (vals: number[], p: number) => {
      const sorted = [...vals].sort((a, b) => a - b);
      return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
    };

    const optWarnBytes = optWarnStmt.returnedBytes;
    const baseWarnBytes = baseTrace.totalReturnedBytes;
    const byteReductionPct =
      ((baseWarnBytes - optWarnBytes) / baseWarnBytes) * 100;

    console.log(
      `[BENCHMARK warn SQL pushdown] db.batch calls: 2 -> ${optTrace.batchCalls}; ` +
        `D1 warn transfer bytes: ${baseWarnBytes}B -> ${optWarnBytes}B (-${byteReductionPct.toFixed(1)}%); ` +
        `Worker latency P50/P95: baseline warn step ${percentile(baseLatencies, 0.5).toFixed(2)}ms/${percentile(baseLatencies, 0.95).toFixed(2)}ms, ` +
        `optimized full hydratePosts ${percentile(optLatencies, 0.5).toFixed(2)}ms/${percentile(optLatencies, 0.95).toFixed(2)}ms`,
    );

    assert.ok(
      byteReductionPct > 95,
      `Expected >95% D1 warn transfer byte reduction, got ${byteReductionPct.toFixed(1)}% (${baseWarnBytes}B -> ${optWarnBytes}B)`,
    );

    // Verify matched posts count is non-zero and accurate
    const matchedMainCount = optHydrated.filter(
      (p) => (p.filteredBy?.length ?? 0) > 0,
    ).length;
    const matchedQuotedCount = optHydrated.filter(
      (p) => (p.quotedPost?.filteredBy?.length ?? 0) > 0,
    ).length;
    assert.equal(matchedMainCount, 5);
    assert.equal(matchedQuotedCount, 3);

    // Verify hide-only user executes 1 fewer statement in hydratePosts batch
    const hideOnlyTrace = createTrace();
    const hideOnlyDb = createTracingD1(db, hideOnlyTrace);
    await hydratePosts(hideOnlyDb, mainRows, benchHideViewerId, {
      mode: 'list',
      nowIso: '2026-06-01T13:00:00.000Z',
      viewerHasActiveHideMutedWords: true,
      viewerHasActiveWarnMutedWords: false,
      mutedWordsContext: 'discover',
    });
    assert.equal(hideOnlyTrace.batchCalls, 1);
    assert.equal(
      hideOnlyTrace.batches[0].length,
      optTrace.batches[0].length - 1,
      'Hide-only user hydratePosts batch must have 1 fewer statement than warn-enabled user',
    );
  });

  it('matches whole_word=1 warn rules in SQL pushdown with exact parity to matchPostMutedWordRules', async () => {
    const wwViewerId = `${prefix}_ww_warn_viewer`;
    await seedUser(wwViewerId, `${prefix}_ww_warn_viewer`);

    const seedWholeWordWarnRule = async (id: string, keyword: string) => {
      await db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, action, contexts, mute_notifications, whole_word, expires_at, created_at)
           VALUES (?, ?, ?, 'content', 'all', 'warn', '["discover"]', 0, 1, NULL, ?)`,
        )
        .bind(id, wwViewerId, keyword, now)
        .run();
    };

    await seedWholeWordWarnRule(`${prefix}_ww_r_cat`, 'cat');
    await seedWholeWordWarnRule(`${prefix}_ww_r_ai`, 'ai');
    await seedWholeWordWarnRule(`${prefix}_ww_r_cpp`, 'c++');
    await seedWholeWordWarnRule(`${prefix}_ww_r_glob`, 'a*b[1]');
    await seedWholeWordWarnRule(`${prefix}_ww_r_cafe`, 'café');
    await seedWholeWordWarnRule(`${prefix}_ww_r_ai_art`, 'ai绘画');
    await seedWholeWordWarnRule(`${prefix}_ww_r_spoiler`, '剧透');

    const cases = [
      { id: `${prefix}_ww_p1`, content: 'concatenate strings', expected: [] },
      {
        id: `${prefix}_ww_p2`,
        content: 'concatenate the cat',
        expected: ['cat'],
      },
      { id: `${prefix}_ww_p3`, content: '聊聊ai技术', expected: ['ai'] },
      { id: `${prefix}_ww_p4`, content: '聊聊air技术', expected: [] },
      { id: `${prefix}_ww_p5`, content: 'learn c++ today', expected: ['c++'] },
      { id: `${prefix}_ww_p6`, content: 'abcc++', expected: [] },
      {
        id: `${prefix}_ww_p7`,
        content: 'expr a*b[1] done',
        expected: ['a*b[1]'],
      },
      { id: `${prefix}_ww_p8`, content: 'expr axb1 done', expected: [] },
      { id: `${prefix}_ww_p9`, content: 'visit café!', expected: ['café'] },
      { id: `${prefix}_ww_p10`, content: 'visit cafés!', expected: ['café'] },
      { id: `${prefix}_ww_p11`, content: 'visit xcafé!', expected: [] },
      {
        id: `${prefix}_ww_p12`,
        content: '聊一下ai绘画怎么样',
        expected: ['ai', 'ai绘画'],
      },
      {
        id: `${prefix}_ww_p13`,
        content: '聊一下email绘画怎么样',
        expected: [],
      },
      {
        id: `${prefix}_ww_p14`,
        content: '这里有剧透注意',
        expected: ['剧透'],
      },
    ];

    for (const item of cases) {
      await seedPost({
        id: item.id,
        authorId: strangerId,
        content: item.content,
      });
    }

    const postIds = cases.map((c) => c.id);
    const placeholders = postIds.map(() => '?').join(', ');
    const postRowsRes = await db
      .prepare(
        buildPostSelectQuery({
          includeViewerState: false,
          contentMode: 'full',
          whereClause: `WHERE p.id IN (${placeholders})`,
          orderByClause: 'ORDER BY p.created_at DESC',
        }),
      )
      .bind(...postIds)
      .all<PostRow>();
    const postRows = postRowsRes.results ?? [];

    const hydrated = await hydratePosts(db, postRows, wwViewerId, {
      mode: 'full',
      nowIso: now,
      viewerHasActiveWarnMutedWords: true,
      mutedWordsContext: 'discover',
    });

    const activeRulesRes = await buildActiveMutedWordsStatement(
      db,
      wwViewerId,
      {
        nowIso: now,
        action: 'warn',
        context: 'discover',
      },
    ).all<MutedWordRow>();
    const activeRules = (activeRulesRes.results ?? []).map(
      serializeMutedWordRow,
    );

    const hydratedById = new Map(hydrated.map((p) => [p.id, p]));
    const emptyFollowed = new Set<string>();
    for (const item of cases) {
      const actualKeywords = (hydratedById.get(item.id)?.filteredBy ?? []).map(
        (m) => m.keyword,
      );
      const jsKeywords = matchPostMutedWordRules({
        rules: activeRules,
        viewerId: wwViewerId,
        authorId: strangerId,
        content: item.content,
        tags: [],
        followedAuthorIds: emptyFollowed,
        context: 'discover',
        action: 'warn',
      }).map((m) => m.keyword);

      assert.deepEqual(actualKeywords, item.expected);
      assert.deepEqual(actualKeywords, jsKeywords);
    }
  });
});
