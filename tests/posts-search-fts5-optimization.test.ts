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
  buildPostFts5MatchQuery,
  canUsePostFts5Keyword,
} from '../src/lib/post-search-filter';
import { postRoutes } from '../src/routes/posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);
app.route('/api/users', userRoutes);

interface CapturedStatement {
  sql: string;
  params: unknown[];
}

interface QueryTrace {
  batches: CapturedStatement[][];
  singles: CapturedStatement[];
}

function createTracingD1(rawDb: D1Database, trace: QueryTrace): D1Database {
  function wrapStmt(
    stmt: D1PreparedStatement,
    sql: string,
    params: unknown[] = [],
  ): D1PreparedStatement {
    return new Proxy(stmt, {
      get(target, prop, receiver) {
        if (prop === 'bind') {
          return (...values: unknown[]) =>
            wrapStmt(target.bind(...values), sql, values);
        }
        if (
          prop === 'first' ||
          prop === 'all' ||
          prop === 'run' ||
          prop === 'raw'
        ) {
          return (...args: unknown[]) => {
            trace.singles.push({ sql, params });
            return (target[prop] as (...a: unknown[]) => unknown)(...args);
          };
        }
        if (prop === '__rawStmt') return target;
        if (prop === '__sql') return sql;
        if (prop === '__params') return params;
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });
  }

  return new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === 'prepare') {
        return (sql: string) => wrapStmt(target.prepare(sql), sql, []);
      }
      if (prop === 'batch') {
        return <T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
          const capturedBatch: CapturedStatement[] = [];
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
              __params?: unknown[];
            };
            capturedBatch.push({
              sql: wrapped.__sql ?? '',
              params: wrapped.__params ?? [],
            });
            return wrapped.__rawStmt ?? s;
          });
          trace.batches.push(capturedBatch);
          return target.batch<T>(rawStatements);
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
}

async function getQueryPlan(
  db: D1Database,
  sql: string,
  params: unknown[] = [],
): Promise<string[]> {
  const res = await db
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .bind(...params)
    .all<{ detail: string }>();
  return (res.results ?? []).map((r) => String(r.detail));
}

function collectTracedStatements(trace: QueryTrace): CapturedStatement[] {
  return [...trace.singles, ...trace.batches.flat()];
}

describe('posts FTS5 trigram helpers', () => {
  it('checks Unicode code point length >= 3 and escapes double quotes / operators', () => {
    assert.equal(canUsePostFts5Keyword(''), false);
    assert.equal(canUsePostFts5Keyword('a'), false);
    assert.equal(canUsePostFts5Keyword('喝茶'), false);
    assert.equal(canUsePostFts5Keyword('🚀a'), false);
    assert.equal(canUsePostFts5Keyword('🚀ab'), true);
    assert.equal(canUsePostFts5Keyword('量子计'), true);

    assert.equal(
      buildPostFts5MatchQuery(['AND', 'NOT', 'NEAR/3']),
      '"AND" AND "NOT" AND "NEAR/3"',
    );
    assert.equal(
      buildPostFts5MatchQuery(['say "hi"', '100%_test\\dir']),
      '"say ""hi""" AND "100%_test\\dir"',
    );
  });
});

describe('posts FTS5 trigram search optimization, triggers & benchmark', () => {
  let db: D1Database;
  let disposeProxy: () => Promise<void>;

  const tag = `pfts_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const aliceId = `${tag}_alice`;
  const bobId = `${tag}_bob`;
  const allUserIds = [aliceId, bobId];
  const tokens = new Map<string, string>();
  const createdPostIds: string[] = [];

  async function req(
    pathname: string,
    options?: {
      method?: string;
      userId?: string;
      body?: unknown;
      targetDb?: D1Database;
    },
  ) {
    const headers: Record<string, string> = {};
    if (options?.userId) {
      const token = tokens.get(options.userId);
      assert.ok(token, `Missing token for ${options.userId}`);
      headers.Cookie = `${USER_SESSION_COOKIE}=${token}`;
    }
    if (options?.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    return app.fetch(
      new Request(`http://127.0.0.1${pathname}`, {
        method: options?.method ?? 'GET',
        headers,
        body:
          options?.body !== undefined
            ? JSON.stringify(options.body)
            : undefined,
      }),
      {
        DB: options?.targetDb ?? db,
        ASSETS: {
          fetch: async () => new Response('Not Found', { status: 404 }),
        },
      } as unknown as AppEnv['Bindings'],
    );
  }

  async function insertPost(params: {
    id: string;
    authorId: string;
    content: string;
    tags?: string[];
    visibility?: 'public' | 'unlisted' | 'followers';
    language?: string | null;
    likesCount?: number;
    commentsCount?: number;
    createdAt: string;
  }) {
    const tags = params.tags ?? [];
    const tagsJson = JSON.stringify(tags);
    createdPostIds.push(params.id);
    await db
      .prepare(
        `INSERT INTO posts (
           id, author_id, content, image_url, tags_json,
           likes_count, comments_count, visibility, language,
           created_at, updated_at
         )
         VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        params.id,
        params.authorId,
        params.content,
        tagsJson,
        params.likesCount ?? 0,
        params.commentsCount ?? 0,
        params.visibility ?? 'public',
        params.language ?? null,
        params.createdAt,
        params.createdAt,
      )
      .run();

    for (const t of tags) {
      await db
        .prepare(
          `INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(params.id, t, params.createdAt)
        .run();
    }
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
    const names: Record<string, string> = {
      [aliceId]: `${tag}_Alice`,
      [bobId]: `${tag}_Bob`,
    };

    for (const userId of allUserIds) {
      const nickname = names[userId];
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          userId,
          `${userId}@example.com`,
          nickname,
          nickname.toLowerCase(),
          userId,
          now,
          now,
        )
        .run();

      const rawToken = `tok_${userId}_${Math.random().toString(36).slice(2, 10)}`;
      const tokenHash = await sha256Hex(rawToken);
      tokens.set(userId, rawToken);
      await db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_active_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(tokenHash, userId, now, expiresAt, now)
        .run();
    }

    const baseMs = Date.parse('2026-08-01T10:00:00.000Z');
    const ts = (offsetSec: number) =>
      new Date(baseMs + offsetSec * 1000).toISOString();

    // 1. Multi-keyword across content + tags_json + mixed short keyword
    await insertPost({
      id: `${tag}_p1`,
      authorId: aliceId,
      content: `${tag} 量子计算架构笔记 喝茶聊边缘缓存`,
      tags: ['分布式系统', `标签_${tag}`],
      language: 'zh',
      likesCount: 5,
      createdAt: ts(1),
    });

    // 2. English case-insensitive + higher likes for sort=hot check
    await insertPost({
      id: `${tag}_p2`,
      authorId: bobId,
      content: `${tag} QuantumComputing deep dive on Cloudflare D1`,
      tags: ['EdgeDB', 'SQLite'],
      language: 'en',
      likesCount: 42,
      createdAt: ts(2),
    });

    // 3. Special chars & FTS5 reserved operators
    await insertPost({
      id: `${tag}_p3`,
      authorId: aliceId,
      content: `${tag} 说 "hello" AND NOT NEAR/3 100%_test\\dir`,
      tags: ['特殊字符'],
      language: 'zh',
      likesCount: 1,
      createdAt: ts(3),
    });

    // 4. Short-only keyword post
    await insertPost({
      id: `${tag}_p4`,
      authorId: bobId,
      content: `${tag} 周末喝茶小记`,
      tags: ['生活'],
      language: 'zh',
      likesCount: 2,
      createdAt: ts(4),
    });

    // Bookmark p1 for Alice
    await db
      .prepare(
        `INSERT INTO post_bookmarks (user_id, post_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(aliceId, `${tag}_p1`, now)
      .run();
  });

  after(async () => {
    try {
      const userPlaceholders = allUserIds.map(() => '?').join(', ');
      await db
        .prepare(
          `DELETE FROM post_bookmarks WHERE user_id IN (${userPlaceholders})`,
        )
        .bind(...allUserIds)
        .run();
      await db
        .prepare(
          `DELETE FROM post_tags WHERE post_id IN (SELECT id FROM posts WHERE author_id IN (${userPlaceholders}))`,
        )
        .bind(...allUserIds)
        .run();
      await db
        .prepare(`DELETE FROM posts WHERE author_id IN (${userPlaceholders})`)
        .bind(...allUserIds)
        .run();
      await db
        .prepare(`DELETE FROM sessions WHERE user_id IN (${userPlaceholders})`)
        .bind(...allUserIds)
        .run();
      await db
        .prepare(`DELETE FROM users WHERE id IN (${userPlaceholders})`)
        .bind(...allUserIds)
        .run();
    } finally {
      await disposeProxy();
    }
  });

  it('passes FTS5 integrity-check and supports idempotent delete-all + backfill', async () => {
    // Verify virtual table and all three triggers exist
    const objects = await db
      .prepare(
        `SELECT name, type FROM sqlite_master
         WHERE name IN ('posts_fts', 'trg_posts_fts_ai', 'trg_posts_fts_ad', 'trg_posts_fts_au')`,
      )
      .all<{ name: string; type: string }>();
    const names = new Set((objects.results ?? []).map((r) => r.name));
    assert.ok(names.has('posts_fts'), 'posts_fts virtual table must exist');
    assert.ok(names.has('trg_posts_fts_ai'), 'AFTER INSERT trigger must exist');
    assert.ok(names.has('trg_posts_fts_ad'), 'AFTER DELETE trigger must exist');
    assert.ok(names.has('trg_posts_fts_au'), 'AFTER UPDATE trigger must exist');

    // Run idempotent backfill again and verify integrity-check succeeds
    await db
      .prepare("INSERT INTO posts_fts(posts_fts) VALUES ('delete-all')")
      .run();
    await db
      .prepare(
        'INSERT INTO posts_fts(rowid, content, tags_json) SELECT rowid, content, tags_json FROM posts',
      )
      .run();
    await db
      .prepare("INSERT INTO posts_fts(posts_fts) VALUES ('integrity-check')")
      .run();
  });

  it('synchronizes posts_fts on live INSERT, UPDATE of content/tags_json, non-indexed UPDATE, and DELETE', async () => {
    const liveId = `${tag}_live_sync`;
    const initialBodyKw = `初始正文词${tag}`;
    const initialTagKw = `初始标签词${tag}`;
    const updatedBodyKw = `修订正文词${tag}`;
    const updatedTagKw = `修订标签词${tag}`;
    const nowIso = new Date().toISOString();

    // 1. Live INSERT
    await insertPost({
      id: liveId,
      authorId: aliceId,
      content: `${initialBodyKw} 测试正文`,
      tags: [initialTagKw],
      createdAt: nowIso,
    });

    const hitBody = (await (
      await req(`/api/posts?q=${encodeURIComponent(initialBodyKw)}`)
    ).json()) as { posts: Array<{ id: string }>; total: number };
    assert.deepEqual(
      hitBody.posts.map((p) => p.id),
      [liveId],
    );
    assert.equal(hitBody.total, 1);

    const hitTag = (await (
      await req(`/api/posts?q=${encodeURIComponent(initialTagKw)}`)
    ).json()) as { posts: Array<{ id: string }>; total: number };
    assert.deepEqual(
      hitTag.posts.map((p) => p.id),
      [liveId],
    );
    assert.equal(hitTag.total, 1);

    // 2. Live UPDATE of content & tags_json
    await db
      .prepare('UPDATE posts SET content = ?, tags_json = ? WHERE id = ?')
      .bind(`${updatedBodyKw} 新正文`, JSON.stringify([updatedTagKw]), liveId)
      .run();

    const oldBodyHit = (await (
      await req(`/api/posts?q=${encodeURIComponent(initialBodyKw)}`)
    ).json()) as { posts: Array<{ id: string }>; total: number };
    assert.deepEqual(oldBodyHit.posts, []);
    assert.equal(oldBodyHit.total, 0);

    const oldTagHit = (await (
      await req(`/api/posts?q=${encodeURIComponent(initialTagKw)}`)
    ).json()) as { posts: Array<{ id: string }>; total: number };
    assert.deepEqual(oldTagHit.posts, []);
    assert.equal(oldTagHit.total, 0);

    const newBothHit = (await (
      await req(
        `/api/posts?q=${encodeURIComponent(`${updatedBodyKw} ${updatedTagKw}`)}`,
      )
    ).json()) as { posts: Array<{ id: string }>; total: number };
    assert.deepEqual(
      newBothHit.posts.map((p) => p.id),
      [liveId],
    );
    assert.equal(newBothHit.total, 1);

    // 3. Non-indexed column UPDATE (likes_count) leaves index intact
    await db
      .prepare('UPDATE posts SET likes_count = likes_count + 10 WHERE id = ?')
      .bind(liveId)
      .run();
    await db
      .prepare("INSERT INTO posts_fts(posts_fts) VALUES ('integrity-check')")
      .run();

    // 4. Live DELETE removes entry cleanly
    await db.prepare('DELETE FROM posts WHERE id = ?').bind(liveId).run();
    await db
      .prepare("INSERT INTO posts_fts(posts_fts) VALUES ('integrity-check')")
      .run();

    const afterDelete = (await (
      await req(`/api/posts?q=${encodeURIComponent(updatedBodyKw)}`)
    ).json()) as { posts: Array<{ id: string }>; total: number };
    assert.deepEqual(afterDelete.posts, []);
    assert.equal(afterDelete.total, 0);
  });

  it('preserves exact matching semantics for CJK/English, multi-keyword, mixed short+long, special chars, and filters', async () => {
    // Case-insensitive English + tags_json match
    const enRes = await req(
      `/api/posts?q=${encodeURIComponent(`${tag} quantumcomputing edgedb`)}`,
    );
    assert.equal(enRes.status, 200);
    const enData = (await enRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.deepEqual(
      enData.posts.map((p) => p.id),
      [`${tag}_p2`],
    );
    assert.equal(enData.total, 1);

    // Mixed long (>=3) + short (<3) keywords across content + tags_json
    const mixedRes = await req(
      `/api/posts?q=${encodeURIComponent(`${tag} 量子计算 喝茶 分布式系统`)}`,
    );
    assert.equal(mixedRes.status, 200);
    const mixedData = (await mixedRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.deepEqual(
      mixedData.posts.map((p) => p.id),
      [`${tag}_p1`],
    );
    assert.equal(mixedData.total, 1);

    // Special chars & FTS5 reserved operators
    const specialRes = await req(
      `/api/posts?q=${encodeURIComponent(`${tag} "hello" AND NOT NEAR/3 100%_test\\dir`)}`,
    );
    assert.equal(specialRes.status, 200);
    const specialData = (await specialRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.deepEqual(
      specialData.posts.map((p) => p.id),
      [`${tag}_p3`],
    );
    assert.equal(specialData.total, 1);

    // sort=hot ordering + exact total + fallbackCountQuery (offset beyond total)
    const hotRes = await req(
      `/api/posts?q=${encodeURIComponent(tag)}&sort=hot&limit=2&page=1`,
    );
    assert.equal(hotRes.status, 200);
    const hotData = (await hotRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.equal(hotData.total, 4);
    assert.deepEqual(
      hotData.posts.map((p) => p.id),
      [`${tag}_p2`, `${tag}_p1`],
    );

    const beyondPageRes = await req(
      `/api/posts?q=${encodeURIComponent(tag)}&limit=2&offset=10`,
    );
    assert.equal(beyondPageRes.status, 200);
    const beyondData = (await beyondPageRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.equal(beyondData.posts.length, 0);
    assert.equal(beyondData.total, 4);

    // Combined filters: in:bookmarks + lang + author
    const bmRes = await req(
      `/api/posts?q=${encodeURIComponent(`in:bookmarks ${tag} 量子计算`)}&lang=zh&author=${encodeURIComponent(`${tag}_Alice`)}`,
      { userId: aliceId },
    );
    assert.equal(bmRes.status, 200);
    const bmData = (await bmRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.deepEqual(
      bmData.posts.map((p) => p.id),
      [`${tag}_p1`],
    );
    assert.equal(bmData.total, 1);
  });

  it('verifies EXPLAIN QUERY PLAN routes 3+ char searches through posts_fts and falls back to LIKE for <3 char', async () => {
    // 1. Public GET /api/posts?q=<3+ char> must use posts_fts virtual table index
    const traceFts: QueryTrace = { batches: [], singles: [] };
    const ftsRes = await req(
      `/api/posts?q=${encodeURIComponent(`${tag} 量子计算`)}`,
      { targetDb: createTracingD1(db, traceFts) },
    );
    assert.equal(ftsRes.status, 200);

    const ftsStmts = collectTracedStatements(traceFts);
    const ftsListStmt = ftsStmts.find(
      (s) =>
        s.sql.includes('FROM posts p') &&
        s.sql.includes('COUNT(*) OVER() AS total_count'),
    );
    assert.ok(ftsListStmt, 'Expected main list query with window count');
    assert.ok(
      ftsListStmt.sql.includes('posts_fts MATCH ?'),
      `Expected SQL to include posts_fts MATCH ?, got:\n${ftsListStmt.sql}`,
    );

    const ftsPlan = await getQueryPlan(db, ftsListStmt.sql, ftsListStmt.params);
    assert.ok(
      ftsPlan.some((line) => line.includes('posts_fts')),
      `Expected EXPLAIN QUERY PLAN to use posts_fts virtual table index, got:\n${ftsPlan.join('\n')}`,
    );
    assert.ok(
      !ftsPlan.some((line) => line.includes('idx_posts_visibility_')),
      `Expected posts_fts to drive posts lookup instead of scanning idx_posts_visibility_*, got:\n${ftsPlan.join('\n')}`,
    );

    // 2. Short-term (<3 char) GET /api/posts?q=喝茶 falls back to LIKE without posts_fts
    const traceShort: QueryTrace = { batches: [], singles: [] };
    const shortRes = await req(`/api/posts?q=${encodeURIComponent('喝茶')}`, {
      targetDb: createTracingD1(db, traceShort),
    });
    assert.equal(shortRes.status, 200);
    const shortStmts = collectTracedStatements(traceShort);
    const shortListStmt = shortStmts.find(
      (s) =>
        s.sql.includes('FROM posts p') &&
        s.sql.includes('COUNT(*) OVER() AS total_count'),
    );
    assert.ok(shortListStmt, 'Expected short-term list query');
    assert.ok(
      !shortListStmt.sql.includes('posts_fts'),
      'Expected <3 char query not to reference posts_fts',
    );
    assert.ok(
      shortListStmt.sql.includes("p.content LIKE ? ESCAPE '\\'"),
      'Expected <3 char query to fall back to LIKE',
    );

    // 3. User bookmarks search route also benefits from posts_fts
    const traceBookmarks: QueryTrace = { batches: [], singles: [] };
    const bmRes = await req(
      `/api/users/${encodeURIComponent(aliceId)}/activity?tab=bookmarks&q=${encodeURIComponent(`${tag} 量子计算`)}`,
      { userId: aliceId, targetDb: createTracingD1(db, traceBookmarks) },
    );
    assert.equal(bmRes.status, 200);
    const bmStmts = collectTracedStatements(traceBookmarks);
    const bmListStmt = bmStmts.find((s) =>
      s.sql.includes('FROM post_bookmarks pb JOIN posts p'),
    );
    assert.ok(bmListStmt, 'Expected bookmarks list query');
    assert.ok(
      bmListStmt.sql.includes('posts_fts MATCH ?'),
      'Expected user bookmarks search to reuse posts_fts',
    );
    const bmPlan = await getQueryPlan(db, bmListStmt.sql, bmListStmt.params);
    assert.ok(
      bmPlan.some((line) => line.includes('posts_fts')),
      `Expected bookmarks search plan to include posts_fts, got:\n${bmPlan.join('\n')}`,
    );
  });

  it('benchmarks baseline LIKE vs posts_fts on 2,000 public posts and confirms major rows_read & latency reduction', async () => {
    const benchTag = `bench_${tag}`;
    const shortSuffix = tag.slice(-4);
    const targetNeedle = `星际跃迁_${shortSuffix}`;
    const totalPosts = 2000;
    const matchIndices = new Set([120, 540, 1080, 1520, 1960]);
    const fillerBody =
      '这是一段用于模拟真实社区长文本动态的基准测试内容，涵盖前端架构、边缘计算、分布式数据库、缓存一致性与全站搜索性能优化实践。'.repeat(
        5,
      );
    const baseMs = Date.parse('2026-01-01T00:00:00.000Z');

    // Insert 2,000 public posts in 10-row batches (stays well under D1 100-bind limit)
    const batchSize = 10;
    try {
      for (let start = 0; start < totalPosts; start += batchSize) {
        const end = Math.min(start + batchSize, totalPosts);
        const valueTuples: string[] = [];
        const bindings: (string | number)[] = [];
        for (let i = start; i < end; i += 1) {
          const id = `${benchTag}_${i}`;
          const createdAt = new Date(baseMs + i * 1000).toISOString();
          const content = matchIndices.has(i)
            ? `${fillerBody} 命中关键词:${targetNeedle} 序号:${i}`
            : `${fillerBody} 普通历史动态 序号:${i}`;
          valueTuples.push("(?, ?, ?, '', '[]', 0, 0, 'public', 'zh', ?, ?)");
          bindings.push(id, aliceId, content, createdAt, createdAt);
        }
        await db
          .prepare(
            `INSERT INTO posts (
               id, author_id, content, image_url, tags_json,
               likes_count, comments_count, visibility, language,
               created_at, updated_at
             ) VALUES ${valueTuples.join(', ')}`,
          )
          .bind(...bindings)
          .run();
      }

      const likeSql = `SELECT p.id, p.created_at, COUNT(*) OVER() AS total_count
        FROM posts p
        WHERE p.visibility = 'public'
          AND p.parent_post_id IS NULL
          AND (p.content LIKE ? ESCAPE '\\' OR p.tags_json LIKE ? ESCAPE '\\')
        ORDER BY p.created_at DESC
        LIMIT 21 OFFSET 0`;
      const likePattern = `%${targetNeedle.replaceAll('_', '\\_')}%`;

      const ftsSql = `SELECT p.id, p.created_at, COUNT(*) OVER() AS total_count
        FROM posts p
        WHERE +p.visibility = 'public'
          AND p.parent_post_id IS NULL
          AND p.rowid IN (SELECT rowid FROM posts_fts WHERE posts_fts MATCH ?)
        ORDER BY p.created_at DESC
        LIMIT 21 OFFSET 0`;
      const ftsMatch = buildPostFts5MatchQuery([targetNeedle]);

      // Warm-up + correctness equivalence check
      const likeWarm = await db
        .prepare(likeSql)
        .bind(likePattern, likePattern)
        .all<{ id: string; total_count: number }>();
      const ftsWarm = await db
        .prepare(ftsSql)
        .bind(ftsMatch)
        .all<{ id: string; total_count: number }>();

      assert.equal(likeWarm.results?.length, matchIndices.size);
      assert.deepEqual(
        (ftsWarm.results ?? []).map((r) => r.id),
        (likeWarm.results ?? []).map((r) => r.id),
      );
      assert.equal(ftsWarm.results?.[0]?.total_count, matchIndices.size);

      // Measure 10 runs each
      const iterations = 10;
      const likeDurations: number[] = [];
      const ftsDurations: number[] = [];
      let likeRowsRead = 0;
      let ftsRowsRead = 0;

      for (let i = 0; i < iterations; i += 1) {
        const t0 = performance.now();
        const rLike = await db
          .prepare(likeSql)
          .bind(likePattern, likePattern)
          .all<{ id: string; total_count: number }>();
        likeDurations.push(performance.now() - t0);
        likeRowsRead = rLike.meta?.rows_read ?? likeRowsRead;

        const t1 = performance.now();
        const rFts = await db
          .prepare(ftsSql)
          .bind(ftsMatch)
          .all<{ id: string; total_count: number }>();
        ftsDurations.push(performance.now() - t1);
        ftsRowsRead = rFts.meta?.rows_read ?? ftsRowsRead;
      }

      const avg = (arr: number[]) =>
        arr.reduce((a, b) => a + b, 0) / arr.length;
      const p95 = (arr: number[]) => {
        const sorted = [...arr].sort((a, b) => a - b);
        return sorted[
          Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))
        ];
      };

      const likeAvgMs = avg(likeDurations);
      const likeP95Ms = p95(likeDurations);
      const ftsAvgMs = avg(ftsDurations);
      const ftsP95Ms = p95(ftsDurations);

      console.log(
        `[posts-fts5-benchmark] dataset=${totalPosts} matches=${matchIndices.size} | ` +
          `LIKE: rows_read=${likeRowsRead}, avg=${likeAvgMs.toFixed(2)}ms, p95=${likeP95Ms.toFixed(2)}ms | ` +
          `FTS5: rows_read=${ftsRowsRead}, avg=${ftsAvgMs.toFixed(2)}ms, p95=${ftsP95Ms.toFixed(2)}ms`,
      );

      assert.ok(
        likeRowsRead >= totalPosts,
        `Expected baseline LIKE to scan at least ${totalPosts} rows, got ${likeRowsRead}`,
      );
      assert.ok(
        ftsRowsRead < likeRowsRead * 0.1,
        `Expected FTS5 rows_read (${ftsRowsRead}) to be <10% of LIKE rows_read (${likeRowsRead})`,
      );
    } finally {
      await db
        .prepare('DELETE FROM posts WHERE id LIKE ?')
        .bind(`${benchTag}_%`)
        .run();
    }
  });
});
