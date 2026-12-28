import assert from 'node:assert/strict';
import path from 'node:path';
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
import { reverseDomain } from '../src/lib/post-links';
import { hasSelectiveStructuredSearchFilter } from '../src/lib/post-search-filter';
import { parsePostSearchQuery } from '../src/lib/search-query';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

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

function collectTracedStatements(trace: QueryTrace): CapturedStatement[] {
  return [...trace.singles, ...trace.batches.flat()];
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

describe('reverseDomain and hasSelectiveStructuredSearchFilter helpers', () => {
  it('reverses dot-separated domain labels cleanly', () => {
    assert.equal(reverseDomain('example.com'), 'com.example');
    assert.equal(reverseDomain('sub.example.com'), 'com.example.sub');
    assert.equal(reverseDomain('A.B.Example.COM.'), 'com.example.b.a');
    assert.equal(reverseDomain('localhost'), 'localhost');
    assert.equal(reverseDomain(''), '');
  });

  it('detects selective structured filters accurately', () => {
    const parse = (q: string) => {
      const res = parsePostSearchQuery({ q });
      if (!res.ok) throw new Error(res.error);
      return res;
    };

    assert.equal(
      hasSelectiveStructuredSearchFilter(parse('cloudflare')),
      false,
    );
    assert.equal(
      hasSelectiveStructuredSearchFilter(parse('-domain:spam.example')),
      false,
    );
    assert.equal(
      hasSelectiveStructuredSearchFilter(parse('domain:example.com')),
      true,
    );
    assert.equal(
      hasSelectiveStructuredSearchFilter(parse('mentions:alice')),
      true,
    );
    assert.equal(
      hasSelectiveStructuredSearchFilter(parse('mentions:me')),
      true,
    );
    assert.equal(hasSelectiveStructuredSearchFilter(parse('has:media')), true);
    assert.equal(hasSelectiveStructuredSearchFilter(parse('has:image')), true);
    assert.equal(hasSelectiveStructuredSearchFilter(parse('has:link')), true);
  });
});

describe('D1 structured search filter index optimization (without sqlite_stat1)', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<AppEnv['Bindings']>>>;
  let db: D1Database;
  let app: Hono<AppEnv>;

  const prefix = `sidx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const aliceId = `${prefix}_alice`;
  const bobId = `${prefix}_bob`;
  const aliceToken = `${prefix}_tok_alice`;
  const createdPostIds: string[] = [];

  async function req(
    urlPath: string,
    options: {
      method?: string;
      token?: string;
      body?: unknown;
      targetDb?: D1Database;
    } = {},
  ) {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    return app.fetch(
      new Request(`http://localhost${urlPath}`, {
        method: options.method ?? 'GET',
        headers,
        body:
          options.body !== undefined ? JSON.stringify(options.body) : undefined,
      }),
      { DB: options.targetDb ?? db } as AppEnv['Bindings'],
    );
  }

  before(async () => {
    proxy = await getPlatformProxy<AppEnv['Bindings']>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: {
        path: path.resolve(process.cwd(), '.wrangler/state/v3'),
      },
    });
    db = proxy.env.DB;

    app = new Hono<AppEnv>();
    app.route('/api/posts', postRoutes);

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
    const aliceHash = await sha256Hex(aliceToken);

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?), (?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
          aliceId,
          `${aliceId}@example.com`,
          `${prefix}_Alice`,
          `${prefix}_alice`,
          aliceId,
          now,
          now,
          bobId,
          `${bobId}@example.com`,
          `${prefix}_Bob`,
          `${prefix}_bob`,
          bobId,
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(`${aliceId}_sess`, aliceId, aliceHash, expiresAt, now),
    ]);
  });

  after(async () => {
    try {
      for (const pid of createdPostIds) {
        await db
          .prepare('DELETE FROM post_links WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM post_mentions WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM post_tags WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM post_bookmarks WHERE post_id = ?')
          .bind(pid)
          .run();
        await db.prepare('DELETE FROM posts WHERE id = ?').bind(pid).run();
      }
      for (const uid of [aliceId, bobId]) {
        await db
          .prepare('DELETE FROM sessions WHERE user_id = ?')
          .bind(uid)
          .run();
        await db.prepare('DELETE FROM users WHERE id = ?').bind(uid).run();
      }
    } finally {
      await proxy.dispose();
    }
  });

  it('verifies migration 0130 schema, index, and idempotent domain_reversed backfill', async () => {
    // Verify idx_post_links_domain_rev_post exists
    const idxRow = await db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_post_links_domain_rev_post'`,
      )
      .first<{ name: string }>();
    assert.equal(idxRow?.name, 'idx_post_links_domain_rev_post');

    // Verify no sqlite_stat1 exists (or clear if present) so plans reflect default D1
    const statTable = await db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_stat1'`,
      )
      .first<{ name: string }>();
    assert.equal(statTable, null, 'Expected default D1 without sqlite_stat1');

    // Insert legacy-style rows with empty domain_reversed and run the idempotent backfill SQL
    const backfillPostId = `${prefix}_bf`;
    createdPostIds.push(backfillPostId);
    const now = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', 'public', ?, ?)`,
      )
      .bind(backfillPostId, aliceId, `${prefix} backfill`, now, now)
      .run();

    await db.batch([
      db
        .prepare(
          `INSERT INTO post_links (post_id, domain_lower, domain_reversed, url)
           VALUES (?, 'a.b.example.com', '', 'https://a.b.example.com/1')`,
        )
        .bind(backfillPostId),
      db
        .prepare(
          `INSERT INTO post_links (post_id, domain_lower, domain_reversed, url)
           VALUES (?, 'example.com', '', 'https://example.com/2')`,
        )
        .bind(backfillPostId),
      db
        .prepare(
          `INSERT INTO post_links (post_id, domain_lower, domain_reversed, url)
           VALUES (?, 'localhost', '', 'http://localhost/3')`,
        )
        .bind(backfillPostId),
    ]);

    const backfillSql = `
      WITH RECURSIVE split(post_id, url, rest, rev) AS (
        SELECT post_id, url, domain_lower || '.', ''
        FROM post_links
        WHERE domain_reversed = '' AND domain_lower != ''
        UNION ALL
        SELECT
          post_id,
          url,
          substr(rest, instr(rest, '.') + 1),
          CASE
            WHEN rev = '' THEN substr(rest, 1, instr(rest, '.') - 1)
            ELSE substr(rest, 1, instr(rest, '.') - 1) || '.' || rev
          END
        FROM split
        WHERE instr(rest, '.') > 0
      )
      UPDATE post_links
      SET domain_reversed = split.rev
      FROM split
      WHERE post_links.post_id = split.post_id
        AND post_links.url = split.url
        AND split.rest = ''
        AND post_links.domain_reversed = ''
    `;
    await db.prepare(backfillSql).run();
    // Run a second time to verify idempotency
    await db.prepare(backfillSql).run();

    const rows = await db
      .prepare(
        'SELECT domain_lower, domain_reversed FROM post_links WHERE post_id = ? ORDER BY domain_lower',
      )
      .bind(backfillPostId)
      .all<{ domain_lower: string; domain_reversed: string }>();
    assert.deepEqual(rows.results, [
      { domain_lower: 'a.b.example.com', domain_reversed: 'com.example.b.a' },
      { domain_lower: 'example.com', domain_reversed: 'com.example' },
      { domain_lower: 'localhost', domain_reversed: 'localhost' },
    ]);
  });

  it('matches exact and multi-level subdomains accurately without false positives on suffix collisions', async () => {
    const scopeKw = `domscope_${prefix}`;

    const createPost = async (content: string, imageUrl?: string) => {
      const res = await req('/api/posts', {
        method: 'POST',
        token: aliceToken,
        body: { content, ...(imageUrl ? { imageUrl } : {}) },
      });
      assert.equal(res.status, 201);
      const id = ((await res.json()) as { post: { id: string } }).post.id;
      createdPostIds.push(id);
      return id;
    };

    const pExact = await createPost(
      `${scopeKw} exact https://example.com/guide`,
    );
    const pMultiSub = await createPost(
      `${scopeKw} multi-sub https://a.b.example.com/docs`,
    );
    const pSuffixCollision = await createPost(
      `${scopeKw} collision https://notexample.com/page`,
    );
    const pEvilPrefix = await createPost(
      `${scopeKw} evil https://example.com.evil.org/phish`,
    );

    const searchIds = async (q: string) => {
      const res = await req(`/api/posts?q=${encodeURIComponent(q)}`);
      assert.equal(res.status, 200);
      const data = (await res.json()) as { posts: Array<{ id: string }> };
      return data.posts.map((p) => p.id).sort();
    };

    assert.deepEqual(
      await searchIds(`${scopeKw} domain:example.com`),
      [pExact, pMultiSub].sort(),
    );
    assert.deepEqual(await searchIds(`${scopeKw} domain:b.example.com`), [
      pMultiSub,
    ]);
    assert.deepEqual(await searchIds(`${scopeKw} domain:notexample.com`), [
      pSuffixCollision,
    ]);
    assert.deepEqual(
      await searchIds(`${scopeKw} -domain:example.com`),
      [pSuffixCollision, pEvilPrefix].sort(),
    );
  });

  it('verifies EXPLAIN QUERY PLAN hits dedicated indexes for domain:, mentions:, has:media, and has:link without low-selectivity scans or blocking window counts', async () => {
    // Seed a representative post for mentions, media, links, and bookmark
    const seedRes = await req('/api/posts', {
      method: 'POST',
      token: aliceToken,
      body: {
        content: `${prefix} structured plan check @${prefix}_Bob https://a.b.example.com/plan`,
        imageUrl: 'https://cdn.example.com/plan.png',
      },
    });
    assert.equal(seedRes.status, 201);
    const seedPostId = ((await seedRes.json()) as { post: { id: string } }).post
      .id;
    createdPostIds.push(seedPostId);

    await db
      .prepare(
        'INSERT INTO post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(seedPostId, aliceId, new Date().toISOString())
      .run();

    const traceMainListQuery = async (
      urlPath: string,
      token?: string,
    ): Promise<{ stmt: CapturedStatement; plan: string[] }> => {
      const trace: QueryTrace = { batches: [], singles: [] };
      const res = await req(urlPath, {
        token,
        targetDb: createTracingD1(db, trace),
      });
      assert.equal(res.status, 200, `Request failed for ${urlPath}`);
      const stmts = collectTracedStatements(trace);
      const listStmt = stmts.find(
        (s) =>
          s.sql.includes('FROM posts p') && s.sql.includes('LIMIT ? OFFSET ?'),
      );
      assert.ok(listStmt, `Expected main list query for ${urlPath}`);
      const plan = await getQueryPlan(db, listStmt.sql, listStmt.params);
      return { stmt: listStmt, plan };
    };

    const assertNoLowSelectivityScan = (label: string, plan: string[]) => {
      const joined = plan.join('\n');
      assert.ok(
        !joined.includes('idx_posts_visibility_created_at'),
        `${label}: must not scan idx_posts_visibility_created_at:\n${joined}`,
      );
      assert.ok(
        !joined.includes('idx_posts_parent_post_id'),
        `${label}: must not scan idx_posts_parent_post_id:\n${joined}`,
      );
    };

    // 1. domain: -> idx_post_links_domain_rev_post
    const domainCheck = await traceMainListQuery(
      '/api/posts?domain=example.com',
    );
    assertNoLowSelectivityScan('domain:', domainCheck.plan);
    assert.ok(
      domainCheck.plan.some((line) =>
        line.includes('idx_post_links_domain_rev_post'),
      ),
      `domain: must hit idx_post_links_domain_rev_post:\n${domainCheck.plan.join('\n')}`,
    );
    assert.ok(
      !domainCheck.stmt.sql.includes('COUNT(*) OVER()'),
      'domain: must not use blocking COUNT(*) OVER()',
    );

    // 2. mentions: -> idx_post_mentions_user_created
    const mentionsCheck = await traceMainListQuery(
      `/api/posts?mentions=${encodeURIComponent(`${prefix}_Bob`)}`,
    );
    assertNoLowSelectivityScan('mentions:', mentionsCheck.plan);
    assert.ok(
      mentionsCheck.plan.some((line) =>
        line.includes('idx_post_mentions_user_created'),
      ),
      `mentions: must hit idx_post_mentions_user_created:\n${mentionsCheck.plan.join('\n')}`,
    );
    assert.ok(
      !mentionsCheck.stmt.sql.includes('COUNT(*) OVER()'),
      'mentions: must not use blocking COUNT(*) OVER()',
    );

    // 3. has:media -> idx_posts_has_media_created (no TEMP B-TREE for ORDER BY)
    const mediaCheck = await traceMainListQuery('/api/posts?has=media');
    assertNoLowSelectivityScan('has:media', mediaCheck.plan);
    assert.ok(
      mediaCheck.plan.some((line) =>
        line.includes('idx_posts_has_media_created'),
      ),
      `has:media must hit idx_posts_has_media_created:\n${mediaCheck.plan.join('\n')}`,
    );
    assert.ok(
      !mediaCheck.plan.some((line) =>
        line.includes('USE TEMP B-TREE FOR ORDER BY'),
      ),
      `has:media should preserve created_at DESC, id DESC order without TEMP B-TREE:\n${mediaCheck.plan.join('\n')}`,
    );

    // 4. has:link -> post_links index (idx_post_links_post)
    const linkCheck = await traceMainListQuery('/api/posts?has=link');
    assertNoLowSelectivityScan('has:link', linkCheck.plan);
    assert.ok(
      linkCheck.plan.some(
        (line) =>
          line.includes('post_links') && line.includes('USING COVERING INDEX'),
      ),
      `has:link must hit a post_links index:\n${linkCheck.plan.join('\n')}`,
    );

    // 5. Combined keyword + structured filter -> no COUNT(*) OVER() blocking LIMIT + 1
    const comboKeywordCheck = await traceMainListQuery(
      `/api/posts?q=${encodeURIComponent(`${prefix} domain:example.com`)}`,
    );
    assertNoLowSelectivityScan('keyword+domain:', comboKeywordCheck.plan);
    assert.ok(
      !comboKeywordCheck.stmt.sql.includes('COUNT(*) OVER()'),
      `Combined keyword + domain: must not use blocking COUNT(*) OVER():\n${comboKeywordCheck.stmt.sql}`,
    );

    // 6. Combined in:bookmarks + has:media -> no COUNT(*) OVER() blocking LIMIT + 1
    const comboBookmarkCheck = await traceMainListQuery(
      `/api/posts?q=${encodeURIComponent('in:bookmarks has:media')}`,
      aliceToken,
    );
    assert.ok(
      !comboBookmarkCheck.stmt.sql.includes('COUNT(*) OVER()'),
      `Combined in:bookmarks + has:media must not use blocking COUNT(*) OVER():\n${comboBookmarkCheck.stmt.sql}`,
    );
  });
});
