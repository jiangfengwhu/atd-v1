import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { buildBookmarkCollectionNamesByPost } from '../client/src/lib/bookmarkCollectionNames';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { TOPIC_HEAT_WEIGHTS } from '../src/lib/post-tags';
import { deletePostCascade } from '../src/lib/posts';
import {
  MAX_SEARCH_KEYWORDS,
  parsePostSearchQuery,
} from '../src/lib/search-query';
import {
  bookmarkCollectionRoutes,
  MAX_COLLECTIONS_PER_USER,
} from '../src/routes/bookmark-collections';
import { postRoutes } from '../src/routes/posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

function createTestApp() {
  const app = new Hono<AppEnv>();
  app.route('/api/bookmark-collections', bookmarkCollectionRoutes);
  app.route('/api/posts', postRoutes);
  app.route('/api/users', userRoutes);
  return app;
}

interface RecordedRoundTrip {
  kind: 'batch' | 'single';
  sqls: string[];
}

interface InstrumentedStats {
  roundTrips: RecordedRoundTrip[];
}

function createInstrumentedDb(
  rawDb: D1Database,
  stats: InstrumentedStats,
  hooks?: {
    afterBatch?: (batchIndex: number, sqls: string[]) => Promise<void> | void;
  },
): D1Database {
  let batchCount = 0;

  function wrapStatement(
    stmt: D1PreparedStatement,
    sql: string,
  ): D1PreparedStatement {
    return new Proxy(stmt, {
      get(target, prop, receiver) {
        if (prop === 'bind') {
          return (...values: unknown[]) =>
            wrapStatement(target.bind(...values), sql);
        }
        if (
          prop === 'first' ||
          prop === 'all' ||
          prop === 'run' ||
          prop === 'raw'
        ) {
          return (...args: unknown[]) => {
            stats.roundTrips.push({ kind: 'single', sqls: [sql] });
            return (target[prop] as (...a: unknown[]) => unknown)(...args);
          };
        }
        if (prop === '__rawStmt') return target;
        if (prop === '__sql') return sql;
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });
  }

  return new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === 'prepare') {
        return (query: string) => wrapStatement(target.prepare(query), query);
      }
      if (prop === 'batch') {
        return async <T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
          const sqls: string[] = [];
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
            };
            sqls.push(wrapped.__sql ?? '<unknown>');
            return wrapped.__rawStmt ?? s;
          });
          stats.roundTrips.push({ kind: 'batch', sqls });
          const currentBatchIndex = batchCount;
          batchCount += 1;
          const result = await target.batch<T>(rawStatements);
          if (hooks?.afterBatch) {
            await hooks.afterBatch(currentBatchIndex, sqls);
          }
          return result;
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
}

async function seedUserWithSession(
  db: D1Database,
  id: string,
  nickname: string,
): Promise<string> {
  const now = new Date().toISOString();
  const email = `${id}@test.local`;
  const token = `tok_${id}_${crypto.randomUUID()}`;
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + 86400 * 1000).toISOString();

  await db.batch([
    db
      .prepare(
        `INSERT OR REPLACE INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, email, nickname, nickname.toLowerCase(), id, now, now),
    db
      .prepare(
        `INSERT OR REPLACE INTO sessions (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(`sess_${id}`, id, tokenHash, expiresAt, now),
  ]);

  return `${USER_SESSION_COOKIE}=${token}`;
}

async function seedPost(
  db: D1Database,
  opts: {
    id: string;
    authorId: string;
    content: string;
    tags?: string[];
    createdAt: string;
  },
) {
  const tags = opts.tags ?? [];
  await db
    .prepare(
      `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
       VALUES (?, ?, ?, '', ?, ?, ?)`,
    )
    .bind(
      opts.id,
      opts.authorId,
      opts.content,
      JSON.stringify(tags),
      opts.createdAt,
      opts.createdAt,
    )
    .run();

  for (const tag of tags) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(opts.id, tag, opts.createdAt)
      .run();
  }
}

describe('parsePostSearchQuery in:bookmarks / in:library & keyword limit', () => {
  it('recognizes in:bookmarks and in:library case-insensitively and combines with other operators', () => {
    const res1 = parsePostSearchQuery({
      q: 'in:bookmarks from:Alice #AI since:2026-06-01 until:2026-06-30 "vector db" rag',
    });
    assert.equal(res1.ok, true);
    if (!res1.ok) return;
    assert.equal(res1.inBookmarks, true);
    assert.equal(res1.hasFilters, true);
    assert.deepEqual(res1.authors, ['Alice']);
    assert.deepEqual(res1.inlineTags, ['AI']);
    assert.deepEqual(res1.keywords, ['vector db', 'rag']);
    assert.equal(res1.sinceIso, '2026-06-01T00:00:00.000Z');
    assert.equal(res1.untilIso, '2026-06-30T23:59:59.999Z');

    const res2 = parsePostSearchQuery({ q: 'IN:LIBRARY' });
    assert.equal(res2.ok, true);
    if (!res2.ok) return;
    assert.equal(res2.inBookmarks, true);
    assert.equal(res2.hasFilters, true);
    assert.deepEqual(res2.keywords, []);

    const res3 = parsePostSearchQuery({ q: 'in:unknown keyword' });
    assert.equal(res3.ok, true);
    if (!res3.ok) return;
    assert.equal(res3.inBookmarks, false);
    assert.deepEqual(res3.keywords, ['in:unknown', 'keyword']);
  });

  it('rejects queries exceeding MAX_SEARCH_KEYWORDS', () => {
    const tooMany = Array.from(
      { length: MAX_SEARCH_KEYWORDS + 1 },
      (_, i) => `kw${i}`,
    ).join(' ');
    const res = parsePostSearchQuery({ q: tooMany });
    assert.equal(res.ok, false);
  });
});

describe('bookmark collections, bookmark search, cascade cleanup, and in:bookmarks', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let db: D1Database;
  const app = createTestApp();
  const runId = crypto.randomUUID().slice(0, 8);

  const ownerId = `bm_owner_${runId}`;
  const otherId = `bm_other_${runId}`;
  const authorAId = `bm_authorA_${runId}`;
  const authorBId = `bm_authorB_${runId}`;

  const postAiId = `bm_post_ai_${runId}`;
  const postFeId = `bm_post_fe_${runId}`;
  const postArchId = `bm_post_arch_${runId}`;
  const postUnbookmarkedId = `bm_post_unbm_${runId}`;
  const postToDeleteId = `bm_post_del_${runId}`;

  let ownerCookie = '';
  let otherCookie = '';

  const authorANick = `AliceArch_${runId}`;
  const authorBNick = `BobFront_${runId}`;

  before(async () => {
    proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    db = proxy.env.DB;

    ownerCookie = await seedUserWithSession(db, ownerId, `Owner_${runId}`);
    otherCookie = await seedUserWithSession(db, otherId, `Other_${runId}`);
    await seedUserWithSession(db, authorAId, authorANick);
    await seedUserWithSession(db, authorBId, authorBNick);

    await seedPost(db, {
      id: postAiId,
      authorId: authorAId,
      content: `Deep dive into RAG and vector index ${runId}`,
      tags: ['AI', 'Backend'],
      createdAt: '2026-06-10T10:00:00.000Z',
    });
    await seedPost(db, {
      id: postFeId,
      authorId: authorBId,
      content: `Modern React performance tuning guide ${runId}`,
      tags: ['Frontend'],
      createdAt: '2026-06-15T10:00:00.000Z',
    });
    await seedPost(db, {
      id: postArchId,
      authorId: ownerId,
      content: `Edge worker architecture notes ${runId}`,
      tags: ['Arch'],
      createdAt: '2026-06-20T10:00:00.000Z',
    });
    await seedPost(db, {
      id: postUnbookmarkedId,
      authorId: authorAId,
      content: `Public unbookmarked AI note ${runId}`,
      tags: ['AI'],
      createdAt: '2026-06-12T10:00:00.000Z',
    });
    await seedPost(db, {
      id: postToDeleteId,
      authorId: ownerId,
      content: `Post that will be deleted ${runId}`,
      tags: ['AI'],
      createdAt: '2026-06-21T10:00:00.000Z',
    });
  });

  after(async () => {
    try {
      const userIds = [ownerId, otherId, authorAId, authorBId];
      const postIds = [
        postAiId,
        postFeId,
        postArchId,
        postUnbookmarkedId,
        postToDeleteId,
      ];
      await db.batch([
        db
          .prepare(
            `DELETE FROM bookmark_collection_items WHERE user_id IN (${userIds.map(() => '?').join(',')})`,
          )
          .bind(...userIds),
        db
          .prepare(
            `DELETE FROM bookmark_collections WHERE owner_id IN (${userIds.map(() => '?').join(',')})`,
          )
          .bind(...userIds),
        db
          .prepare(
            `DELETE FROM post_bookmarks WHERE user_id IN (${userIds.map(() => '?').join(',')})`,
          )
          .bind(...userIds),
        db
          .prepare(
            `DELETE FROM post_metrics WHERE post_id IN (${postIds.map(() => '?').join(',')})`,
          )
          .bind(...postIds),
        db
          .prepare(
            `DELETE FROM post_tags WHERE post_id IN (${postIds.map(() => '?').join(',')})`,
          )
          .bind(...postIds),
        db
          .prepare(
            `DELETE FROM posts WHERE id IN (${postIds.map(() => '?').join(',')})`,
          )
          .bind(...postIds),
        db
          .prepare(
            `DELETE FROM sessions WHERE user_id IN (${userIds.map(() => '?').join(',')})`,
          )
          .bind(...userIds),
        db
          .prepare(
            `DELETE FROM users WHERE id IN (${userIds.map(() => '?').join(',')})`,
          )
          .bind(...userIds),
      ]);
    } finally {
      await proxy.dispose();
    }
  });

  it('enforces 401/403 permissions and CRUD + auto-bookmark + multi-collection memberships', async () => {
    // 1. Unauthenticated -> 401
    const unauthList = await app.request(
      'http://localhost/api/bookmark-collections',
      {},
      { DB: db },
    );
    assert.equal(unauthList.status, 401);
    assert.match(
      unauthList.headers.get('cache-control') ?? '',
      /private.*no-store/i,
    );

    // 2. Name validation -> 400
    const badName = await app.request(
      'http://localhost/api/bookmark-collections',
      {
        method: 'POST',
        headers: {
          Cookie: ownerCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: '   ' }),
      },
      { DB: db },
    );
    assert.equal(badName.status, 400);

    // 3. Create two collections
    const createAiRes = await app.request(
      'http://localhost/api/bookmark-collections',
      {
        method: 'POST',
        headers: {
          Cookie: ownerCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: 'AI 专题', description: 'LLM 与检索' }),
      },
      { DB: db },
    );
    assert.equal(createAiRes.status, 201);
    const colAi = (
      (await createAiRes.json()) as { collection: { id: string; name: string } }
    ).collection;

    const createFeRes = await app.request(
      'http://localhost/api/bookmark-collections',
      {
        method: 'POST',
        headers: {
          Cookie: ownerCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: '前端性能' }),
      },
      { DB: db },
    );
    assert.equal(createFeRes.status, 201);
    const colFe = (
      (await createFeRes.json()) as { collection: { id: string; name: string } }
    ).collection;

    // 4. Other user cannot edit, delete, or add items to owner's collection -> 403
    const otherPatch = await app.request(
      `http://localhost/api/bookmark-collections/${colAi.id}`,
      {
        method: 'PATCH',
        headers: {
          Cookie: otherCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: 'Hacked' }),
      },
      { DB: db },
    );
    assert.equal(otherPatch.status, 403);

    const otherAdd = await app.request(
      `http://localhost/api/bookmark-collections/${colAi.id}/items`,
      {
        method: 'POST',
        headers: {
          Cookie: otherCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ postId: postAiId }),
      },
      { DB: db },
    );
    assert.equal(otherAdd.status, 403);

    // 5. Rename collection
    const renameRes = await app.request(
      `http://localhost/api/bookmark-collections/${colAi.id}`,
      {
        method: 'PATCH',
        headers: {
          Cookie: ownerCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: 'AI 与 RAG' }),
      },
      { DB: db },
    );
    assert.equal(renameRes.status, 200);
    const renamed = (
      (await renameRes.json()) as { collection: { name: string } }
    ).collection;
    assert.equal(renamed.name, 'AI 与 RAG');

    // 6. Add unbookmarked postAiId directly to colAi -> auto-bookmarks!
    const addAiRes = await app.request(
      `http://localhost/api/bookmark-collections/${colAi.id}/items`,
      {
        method: 'POST',
        headers: {
          Cookie: ownerCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ postId: postAiId }),
      },
      { DB: db },
    );
    assert.equal(addAiRes.status, 200);
    const addAiJson = (await addAiRes.json()) as {
      added: boolean;
      autoBookmarked: boolean;
      itemsCount: number;
      bookmarksCount: number;
    };
    assert.equal(addAiJson.added, true);
    assert.equal(addAiJson.autoBookmarked, true);
    assert.equal(addAiJson.itemsCount, 1);
    assert.equal(addAiJson.bookmarksCount, 1);

    // 7. Also assign postAiId to colFe (many-to-many)
    const addAiToFe = await app.request(
      `http://localhost/api/bookmark-collections/${colFe.id}/items`,
      {
        method: 'POST',
        headers: {
          Cookie: ownerCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ postId: postAiId }),
      },
      { DB: db },
    );
    assert.equal(addAiToFe.status, 200);
    const addAiToFeJson = (await addAiToFe.json()) as {
      autoBookmarked: boolean;
      itemsCount: number;
    };
    assert.equal(addAiToFeJson.autoBookmarked, false);
    assert.equal(addAiToFeJson.itemsCount, 1);

    // 8. Bookmark postFeId (in colFe) and postArchId (uncategorized)
    await app.request(
      `http://localhost/api/bookmark-collections/${colFe.id}/items`,
      {
        method: 'POST',
        headers: {
          Cookie: ownerCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ postId: postFeId }),
      },
      { DB: db },
    );
    await app.request(
      `http://localhost/api/posts/${postArchId}/bookmark`,
      { method: 'POST', headers: { Cookie: ownerCookie } },
      { DB: db },
    );

    // 9. Verify counts in GET /api/bookmark-collections
    const listRes = await app.request(
      'http://localhost/api/bookmark-collections',
      { headers: { Cookie: ownerCookie } },
      { DB: db },
    );
    assert.equal(listRes.status, 200);
    const listData = (await listRes.json()) as {
      collections: Array<{ id: string; itemsCount: number }>;
      totalBookmarks: number;
      uncategorizedCount: number;
    };
    assert.equal(listData.totalBookmarks, 3);
    assert.equal(listData.uncategorizedCount, 1);
    assert.equal(
      listData.collections.find((c) => c.id === colAi.id)?.itemsCount,
      1,
    );
    assert.equal(
      listData.collections.find((c) => c.id === colFe.id)?.itemsCount,
      2,
    );

    // 10. Test GET /api/users/me/activity?tab=bookmarks with filters
    // 10a. collectionId=uncategorized -> only postArchId
    const uncatRes = await app.request(
      'http://localhost/api/users/me/activity?tab=bookmarks&collectionId=uncategorized',
      { headers: { Cookie: ownerCookie } },
      { DB: db },
    );
    assert.equal(uncatRes.status, 200);
    const uncatData = (await uncatRes.json()) as {
      items: Array<{ id: string }>;
      total: number;
    };
    assert.equal(uncatData.total, 1);
    assert.deepEqual(
      uncatData.items.map((p) => p.id),
      [postArchId],
    );

    // 10b. collectionId=colFe + combined search q="#Frontend from:<BobFront> since:2026-06-14"
    const combinedRes = await app.request(
      `http://localhost/api/users/me/activity?tab=bookmarks&collectionId=${colFe.id}&q=${encodeURIComponent(`#Frontend from:${authorBNick} since:2026-06-14 performance`)}`,
      { headers: { Cookie: ownerCookie } },
      { DB: db },
    );
    assert.equal(combinedRes.status, 200);
    const combinedData = (await combinedRes.json()) as {
      items: Array<{ id: string }>;
      total: number;
      collectionIdsByPost: Record<string, string[]>;
    };
    assert.equal(combinedData.total, 1);
    assert.deepEqual(
      combinedData.items.map((p) => p.id),
      [postFeId],
    );
    assert.deepEqual(combinedData.collectionIdsByPost[postFeId], [colFe.id]);

    // 10c. Other user trying to filter with owner's collectionId -> 403
    const otherFilterRes = await app.request(
      `http://localhost/api/users/me/activity?tab=bookmarks&collectionId=${colFe.id}`,
      { headers: { Cookie: otherCookie } },
      { DB: db },
    );
    assert.equal(otherFilterRes.status, 403);

    // 11. Global search in:bookmarks / in:library
    const unauthInBm = await app.request(
      `http://localhost/api/posts?q=${encodeURIComponent(`in:bookmarks ${runId}`)}`,
      {},
      { DB: db },
    );
    assert.equal(unauthInBm.status, 401);

    const ownerInBm = await app.request(
      `http://localhost/api/posts?q=${encodeURIComponent(`in:bookmarks #AI ${runId}`)}`,
      { headers: { Cookie: ownerCookie } },
      { DB: db },
    );
    assert.equal(ownerInBm.status, 200);
    assert.match(
      ownerInBm.headers.get('cache-control') ?? '',
      /private.*no-store/i,
    );
    const ownerInBmData = (await ownerInBm.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    // Only postAiId is bookmarked by owner (postUnbookmarkedId also has #AI and runId, but is NOT bookmarked)
    assert.equal(ownerInBmData.total, 1);
    assert.deepEqual(
      ownerInBmData.posts.map((p) => p.id),
      [postAiId],
    );

    // in:library alias for other user returns 0 (other user has no bookmarks)
    const otherInLib = await app.request(
      `http://localhost/api/posts?q=${encodeURIComponent(`in:library ${runId}`)}`,
      { headers: { Cookie: otherCookie } },
      { DB: db },
    );
    assert.equal(otherInLib.status, 200);
    const otherInLibData = (await otherInLib.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.equal(otherInLibData.total, 0);
    assert.equal(otherInLibData.posts.length, 0);

    // 12. Deleting a collection preserves post_bookmarks
    const delColAi = await app.request(
      `http://localhost/api/bookmark-collections/${colAi.id}`,
      { method: 'DELETE', headers: { Cookie: ownerCookie } },
      { DB: db },
    );
    assert.equal(delColAi.status, 200);

    const afterDelColList = await app.request(
      'http://localhost/api/bookmark-collections',
      { headers: { Cookie: ownerCookie } },
      { DB: db },
    );
    const afterDelColData = (await afterDelColList.json()) as {
      totalBookmarks: number;
      collections: Array<{ id: string; itemsCount: number }>;
    };
    assert.equal(afterDelColData.totalBookmarks, 3);
    assert.equal(afterDelColData.collections.length, 1);

    // 13. Unbookmarking postAiId cascade-cleans it from colFe
    const unbmRes = await app.request(
      `http://localhost/api/posts/${postAiId}/bookmark`,
      { method: 'POST', headers: { Cookie: ownerCookie } },
      { DB: db },
    );
    assert.equal(unbmRes.status, 200);

    const afterUnbmList = await app.request(
      'http://localhost/api/bookmark-collections',
      { headers: { Cookie: ownerCookie } },
      { DB: db },
    );
    const afterUnbmData = (await afterUnbmList.json()) as {
      totalBookmarks: number;
      collections: Array<{ id: string; itemsCount: number }>;
    };
    assert.equal(afterUnbmData.totalBookmarks, 2);
    assert.equal(
      afterUnbmData.collections.find((c) => c.id === colFe.id)?.itemsCount,
      1,
    );

    // 14. Deleting a post via deletePostCascade cleans bookmark_collection_items
    await app.request(
      `http://localhost/api/bookmark-collections/${colFe.id}/items`,
      {
        method: 'POST',
        headers: {
          Cookie: ownerCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ postId: postToDeleteId }),
      },
      { DB: db },
    );
    await deletePostCascade({ DB: db }, postToDeleteId);
    const orphanCount = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM bookmark_collection_items WHERE post_id = ?',
      )
      .bind(postToDeleteId)
      .first<{ cnt: number }>();
    assert.equal(Number(orphanCount?.cnt ?? 0), 0);

    // 15. Enforce MAX_COLLECTIONS_PER_USER (20) limit
    // Currently owner has 1 collection (colFe); create 19 more -> total 20
    for (let i = 0; i < MAX_COLLECTIONS_PER_USER - 1; i += 1) {
      const r = await app.request(
        'http://localhost/api/bookmark-collections',
        {
          method: 'POST',
          headers: {
            Cookie: ownerCookie,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ name: `Col_${i}` }),
        },
        { DB: db },
      );
      assert.equal(r.status, 201);
    }
    const overLimit = await app.request(
      'http://localhost/api/bookmark-collections',
      {
        method: 'POST',
        headers: {
          Cookie: ownerCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: 'Col_Overflow' }),
      },
      { DB: db },
    );
    assert.equal(overLimit.status, 400);
  });

  it('returns removedCollectionIds on unbookmark and atomically restores owned collections with idempotency', async () => {
    // Query one collection owned by ownerId to test cross-user ownership guard
    const ownerColRow = await db
      .prepare('SELECT id FROM bookmark_collections WHERE owner_id = ? LIMIT 1')
      .bind(ownerId)
      .first<{ id: string }>();
    assert.ok(ownerColRow?.id);
    const foreignCollectionId = ownerColRow.id;

    // Create two private collections for otherId
    const createColA = await app.request(
      'http://localhost/api/bookmark-collections',
      {
        method: 'POST',
        headers: {
          Cookie: otherCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: '设计参考' }),
      },
      { DB: db },
    );
    assert.equal(createColA.status, 201);
    const colA = ((await createColA.json()) as { collection: { id: string } })
      .collection;

    const createColB = await app.request(
      'http://localhost/api/bookmark-collections',
      {
        method: 'POST',
        headers: {
          Cookie: otherCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: '稍后精读' }),
      },
      { DB: db },
    );
    assert.equal(createColB.status, 201);
    const colB = ((await createColB.json()) as { collection: { id: string } })
      .collection;

    // Add postAiId into both collections (auto-bookmarks postAiId for otherId)
    for (const colId of [colA.id, colB.id]) {
      const addRes = await app.request(
        `http://localhost/api/bookmark-collections/${colId}/items`,
        {
          method: 'POST',
          headers: {
            Cookie: otherCookie,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ postId: postAiId }),
        },
        { DB: db },
      );
      assert.equal(addRes.status, 200);
    }

    // 1. Unbookmark returns full removedCollectionIds and clears memberships
    const unbookmarkRes = await app.request(
      `http://localhost/api/posts/${postAiId}/bookmark`,
      {
        method: 'POST',
        headers: { Cookie: otherCookie },
      },
      { DB: db },
    );
    assert.equal(unbookmarkRes.status, 200);
    const unbookmarkData = (await unbookmarkRes.json()) as {
      ok: boolean;
      bookmarked: boolean;
      bookmarksCount: number;
      removedCollectionIds?: string[];
    };
    assert.equal(unbookmarkData.ok, true);
    assert.equal(unbookmarkData.bookmarked, false);
    assert.deepEqual(
      [...(unbookmarkData.removedCollectionIds ?? [])].sort(),
      [colA.id, colB.id].sort(),
    );

    const afterUnbmCols = await app.request(
      'http://localhost/api/bookmark-collections',
      { headers: { Cookie: otherCookie } },
      { DB: db },
    );
    const afterUnbmColsData = (await afterUnbmCols.json()) as {
      totalBookmarks: number;
      collections: Array<{ id: string; itemsCount: number }>;
    };
    assert.equal(afterUnbmColsData.totalBookmarks, 0);
    assert.equal(
      afterUnbmColsData.collections.find((c) => c.id === colA.id)?.itemsCount,
      0,
    );
    assert.equal(
      afterUnbmColsData.collections.find((c) => c.id === colB.id)?.itemsCount,
      0,
    );

    // 2. Restore with restoreCollectionIds (including foreign & nonexistent IDs to test ownership check)
    const restoreRes = await app.request(
      `http://localhost/api/posts/${postAiId}/bookmark`,
      {
        method: 'POST',
        headers: {
          Cookie: otherCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          restoreCollectionIds: [
            colA.id,
            colB.id,
            colA.id,
            foreignCollectionId,
            'non_existent_collection_id',
          ],
        }),
      },
      { DB: db },
    );
    assert.equal(restoreRes.status, 200);
    const restoreData = (await restoreRes.json()) as {
      ok: boolean;
      bookmarked: boolean;
      bookmarksCount: number;
      restoredCollectionIds?: string[];
    };
    assert.equal(restoreData.ok, true);
    assert.equal(restoreData.bookmarked, true);
    assert.deepEqual(restoreData.restoredCollectionIds, [colA.id, colB.id]);

    // Verify both owned collections restored and foreign collection untouched
    const afterRestoreCols = await app.request(
      'http://localhost/api/bookmark-collections',
      { headers: { Cookie: otherCookie } },
      { DB: db },
    );
    const afterRestoreColsData = (await afterRestoreCols.json()) as {
      totalBookmarks: number;
      collections: Array<{ id: string; itemsCount: number }>;
    };
    assert.equal(afterRestoreColsData.totalBookmarks, 1);
    assert.equal(
      afterRestoreColsData.collections.find((c) => c.id === colA.id)
        ?.itemsCount,
      1,
    );
    assert.equal(
      afterRestoreColsData.collections.find((c) => c.id === colB.id)
        ?.itemsCount,
      1,
    );

    const foreignWriteRow = await db
      .prepare(
        `SELECT 1 AS ok FROM bookmark_collection_items
         WHERE collection_id = ? AND post_id = ? AND user_id = ?`,
      )
      .bind(foreignCollectionId, postAiId, otherId)
      .first<{ ok: number }>();
    assert.equal(foreignWriteRow, null);

    // 3. Idempotent retry with restoreCollectionIds keeps bookmarked = true
    const retryRestoreRes = await app.request(
      `http://localhost/api/posts/${postAiId}/bookmark`,
      {
        method: 'POST',
        headers: {
          Cookie: otherCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          restoreCollectionIds: [colA.id, colB.id],
        }),
      },
      { DB: db },
    );
    assert.equal(retryRestoreRes.status, 200);
    const retryRestoreData = (await retryRestoreRes.json()) as {
      ok: boolean;
      bookmarked: boolean;
      bookmarksCount: number;
      restoredCollectionIds?: string[];
    };
    assert.equal(retryRestoreData.bookmarked, true);
    assert.equal(retryRestoreData.bookmarksCount, restoreData.bookmarksCount);
    assert.deepEqual(retryRestoreData.restoredCollectionIds, [
      colA.id,
      colB.id,
    ]);

    // 4. Restoring a deleted post returns 404
    const deletedRestoreRes = await app.request(
      `http://localhost/api/posts/${postToDeleteId}/bookmark`,
      {
        method: 'POST',
        headers: {
          Cookie: otherCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          restoreCollectionIds: [colA.id],
        }),
      },
      { DB: db },
    );
    assert.equal(deletedRestoreRes.status, 404);
  });

  it('omits hasPost on POST/PATCH, matches GET /?postId with GET /memberships/:postId, and recounts on item DELETE', async () => {
    const createRes = await app.request(
      'http://localhost/api/bookmark-collections',
      {
        method: 'POST',
        headers: {
          Cookie: otherCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: '精选资料', description: '初始简介' }),
      },
      { DB: db },
    );
    assert.equal(createRes.status, 201);
    const createdPayload = (await createRes.json()) as {
      ok: boolean;
      collection: Record<string, unknown>;
    };
    assert.equal(createdPayload.ok, true);
    assert.equal('hasPost' in createdPayload.collection, false);
    assert.deepEqual(Object.keys(createdPayload.collection).sort(), [
      'createdAt',
      'description',
      'id',
      'itemsCount',
      'name',
      'ownerId',
      'updatedAt',
    ]);
    const colId = String(createdPayload.collection.id);

    const patchRes = await app.request(
      `http://localhost/api/bookmark-collections/${colId}`,
      {
        method: 'PATCH',
        headers: {
          Cookie: otherCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: '精选资料 v2', description: '更新简介' }),
      },
      { DB: db },
    );
    assert.equal(patchRes.status, 200);
    const patchedPayload = (await patchRes.json()) as {
      ok: boolean;
      collection: Record<string, unknown>;
    };
    assert.equal(patchedPayload.ok, true);
    assert.equal('hasPost' in patchedPayload.collection, false);
    assert.equal(patchedPayload.collection.name, '精选资料 v2');
    assert.equal(patchedPayload.collection.description, '更新简介');
    assert.equal(patchedPayload.collection.itemsCount, 0);

    const addRes = await app.request(
      `http://localhost/api/bookmark-collections/${colId}/items`,
      {
        method: 'POST',
        headers: {
          Cookie: otherCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ postId: postFeId }),
      },
      { DB: db },
    );
    assert.equal(addRes.status, 200);
    const addData = (await addRes.json()) as {
      ok: boolean;
      added: boolean;
      itemsCount: number;
    };
    assert.equal(addData.ok, true);
    assert.equal(addData.added, true);
    assert.equal(addData.itemsCount, 1);

    const [listWithPostRes, membershipsRes] = await Promise.all([
      app.request(
        `http://localhost/api/bookmark-collections?postId=${encodeURIComponent(postFeId)}`,
        { headers: { Cookie: otherCookie } },
        { DB: db },
      ),
      app.request(
        `http://localhost/api/bookmark-collections/memberships/${encodeURIComponent(postFeId)}`,
        { headers: { Cookie: otherCookie } },
        { DB: db },
      ),
    ]);
    assert.equal(listWithPostRes.status, 200);
    assert.equal(membershipsRes.status, 200);

    const listWithPostData = (await listWithPostRes.json()) as {
      collections: Array<{ id: string; itemsCount: number; hasPost?: boolean }>;
    };
    const membershipsData = (await membershipsRes.json()) as {
      postId: string;
      isBookmarked: boolean;
      collectionIds: string[];
      collections: Array<{ id: string; itemsCount: number; hasPost?: boolean }>;
    };

    assert.equal(membershipsData.postId, postFeId);
    assert.equal(membershipsData.isBookmarked, true);
    assert.deepEqual(membershipsData.collectionIds, [colId]);
    assert.deepEqual(listWithPostData.collections, membershipsData.collections);
    const matched = membershipsData.collections.find((c) => c.id === colId);
    assert.equal(matched?.hasPost, true);
    assert.equal(matched?.itemsCount, 1);

    const removeRes = await app.request(
      `http://localhost/api/bookmark-collections/${colId}/items/${encodeURIComponent(postFeId)}`,
      {
        method: 'DELETE',
        headers: { Cookie: otherCookie },
      },
      { DB: db },
    );
    assert.equal(removeRes.status, 200);
    const removeData = (await removeRes.json()) as {
      ok: boolean;
      removed: boolean;
      itemsCount: number;
    };
    assert.equal(removeData.ok, true);
    assert.equal(removeData.removed, true);
    assert.equal(removeData.itemsCount, 0);
  });

  it('batches POST/DELETE /:id/items round-trips, enforces visibility/block/error order, and avoids duplicate concurrent heat increments', async () => {
    const batchRunId = crypto.randomUUID().slice(0, 8);
    const viewerId = `bm_rt_viewer_${batchRunId}`;
    const writerId = `bm_rt_writer_${batchRunId}`;
    const blockedWriterId = `bm_rt_blocked_${batchRunId}`;
    const strangerId = `bm_rt_stranger_${batchRunId}`;

    const publicPostId = `bm_rt_pub_${batchRunId}`;
    const racePostId = `bm_rt_race_${batchRunId}`;
    const orphanPostId = `bm_rt_orphan_${batchRunId}`;
    const followersOnlyPostId = `bm_rt_fol_${batchRunId}`;
    const followersMentionedPostId = `bm_rt_fol_men_${batchRunId}`;
    const blockedPostId = `bm_rt_blk_${batchRunId}`;

    const publicTag = `rt_pub_tag_${batchRunId}`;
    const raceTag = `rt_race_tag_${batchRunId}`;
    const orphanTag = `rt_orphan_tag_${batchRunId}`;

    const now = new Date().toISOString();
    const viewerCookie = await seedUserWithSession(
      db,
      viewerId,
      `RtViewer_${batchRunId}`,
    );
    const strangerCookie = await seedUserWithSession(
      db,
      strangerId,
      `RtStranger_${batchRunId}`,
    );
    await seedUserWithSession(db, writerId, `RtWriter_${batchRunId}`);
    await seedUserWithSession(db, blockedWriterId, `RtBlocked_${batchRunId}`);

    try {
      await seedPost(db, {
        id: publicPostId,
        authorId: writerId,
        content: `Public post for round-trip test ${batchRunId}`,
        tags: [publicTag],
        createdAt: '2026-07-01T10:00:00.000Z',
      });
      await seedPost(db, {
        id: racePostId,
        authorId: writerId,
        content: `Race post for concurrent auto-bookmark test ${batchRunId}`,
        tags: [raceTag],
        createdAt: '2026-07-01T10:01:00.000Z',
      });
      await seedPost(db, {
        id: orphanPostId,
        authorId: writerId,
        content: `Orphan collection item test ${batchRunId}`,
        tags: [orphanTag],
        createdAt: '2026-07-01T10:02:00.000Z',
      });
      await seedPost(db, {
        id: blockedPostId,
        authorId: blockedWriterId,
        content: `Blocked author public post ${batchRunId}`,
        createdAt: '2026-07-01T10:03:00.000Z',
      });
      await db.batch([
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
             VALUES (?, ?, ?, '', '[]', 'followers', ?, ?)`,
          )
          .bind(
            followersOnlyPostId,
            writerId,
            `Followers only post ${batchRunId}`,
            '2026-07-01T10:04:00.000Z',
            '2026-07-01T10:04:00.000Z',
          ),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
             VALUES (?, ?, ?, '', '[]', 'followers', ?, ?)`,
          )
          .bind(
            followersMentionedPostId,
            writerId,
            `Followers mentioned post ${batchRunId}`,
            '2026-07-01T10:05:00.000Z',
            '2026-07-01T10:05:00.000Z',
          ),
        db
          .prepare(
            `INSERT INTO post_mentions (post_id, mentioned_user_id, created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(followersMentionedPostId, viewerId, now),
        db
          .prepare(
            `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
             VALUES (?, 1, 10, ?), (?, 1, 10, ?), (?, 1, 10, ?)`,
          )
          .bind(publicTag, now, raceTag, now, orphanTag, now),
        db
          .prepare(
            `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(blockedWriterId, viewerId, now),
      ]);

      // Create two collections for viewer and one for stranger
      const createCol = async (cookie: string, name: string) => {
        const res = await app.request(
          'http://localhost/api/bookmark-collections',
          {
            method: 'POST',
            headers: {
              Cookie: cookie,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ name }),
          },
          { DB: db },
        );
        assert.equal(res.status, 201);
        return ((await res.json()) as { collection: { id: string } }).collection
          .id;
      };

      const col1Id = await createCol(viewerCookie, '批处理测试 A');
      const col2Id = await createCol(viewerCookie, '批处理测试 B');
      const strangerColId = await createCol(strangerCookie, '他人收藏夹');

      // 1. Missing postId preserves 404/403-before-400 error precedence
      const missingOnNotFound = await app.request(
        `http://localhost/api/bookmark-collections/nonexistent_${batchRunId}/items`,
        {
          method: 'POST',
          headers: {
            Cookie: viewerCookie,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({}),
        },
        { DB: db },
      );
      assert.equal(missingOnNotFound.status, 404);

      const missingOnForeign = await app.request(
        `http://localhost/api/bookmark-collections/${strangerColId}/items`,
        {
          method: 'POST',
          headers: {
            Cookie: viewerCookie,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ postId: '   ' }),
        },
        { DB: db },
      );
      assert.equal(missingOnForeign.status, 403);

      const missingOnOwned = await app.request(
        `http://localhost/api/bookmark-collections/${col1Id}/items`,
        {
          method: 'POST',
          headers: {
            Cookie: viewerCookie,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ postId: '' }),
        },
        { DB: db },
      );
      assert.equal(missingOnOwned.status, 400);

      // 2. Unbookmarked post by another author -> 4 total D1 round-trips (worst case)
      const unbookmarkedStats: InstrumentedStats = { roundTrips: [] };
      const addUnbookmarkedRes = await app.request(
        `http://localhost/api/bookmark-collections/${col1Id}/items`,
        {
          method: 'POST',
          headers: {
            Cookie: viewerCookie,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ postId: publicPostId }),
        },
        { DB: createInstrumentedDb(db, unbookmarkedStats) },
      );
      assert.equal(addUnbookmarkedRes.status, 200);
      const addUnbookmarkedData = (await addUnbookmarkedRes.json()) as {
        ok: boolean;
        added: boolean;
        autoBookmarked: boolean;
        itemsCount: number;
        bookmarksCount?: number;
      };
      assert.deepEqual(addUnbookmarkedData, {
        ok: true,
        added: true,
        autoBookmarked: true,
        itemsCount: 1,
        bookmarksCount: 1,
      });
      assert.equal(
        unbookmarkedStats.roundTrips.length,
        4,
        `expected 4 D1 round-trips for unbookmarked add, got ${unbookmarkedStats.roundTrips.length}`,
      );

      const [pubMetrics, pubTopic] = await db.batch([
        db
          .prepare('SELECT bookmarks_count FROM post_metrics WHERE post_id = ?')
          .bind(publicPostId),
        db
          .prepare('SELECT heat_score FROM topic_stats WHERE tag = ?')
          .bind(publicTag),
      ]);
      assert.equal(
        Number(
          (pubMetrics.results?.[0] as { bookmarks_count: number } | undefined)
            ?.bookmarks_count ?? 0,
        ),
        1,
      );
      assert.equal(
        Number(
          (pubTopic.results?.[0] as { heat_score: number } | undefined)
            ?.heat_score ?? 0,
        ),
        10 + TOPIC_HEAT_WEIGHTS.bookmark,
      );

      // 3. Already-bookmarked post added to col2 -> 3 total D1 round-trips
      const bookmarkedStats: InstrumentedStats = { roundTrips: [] };
      const addBookmarkedRes = await app.request(
        `http://localhost/api/bookmark-collections/${col2Id}/items`,
        {
          method: 'POST',
          headers: {
            Cookie: viewerCookie,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ postId: publicPostId }),
        },
        { DB: createInstrumentedDb(db, bookmarkedStats) },
      );
      assert.equal(addBookmarkedRes.status, 200);
      const addBookmarkedData = (await addBookmarkedRes.json()) as Record<
        string,
        unknown
      >;
      assert.deepEqual(addBookmarkedData, {
        ok: true,
        added: true,
        autoBookmarked: false,
        itemsCount: 1,
      });
      assert.equal('bookmarksCount' in addBookmarkedData, false);
      assert.equal(
        bookmarkedStats.roundTrips.length,
        3,
        `expected 3 D1 round-trips for already-bookmarked add, got ${bookmarkedStats.roundTrips.length}`,
      );

      // 4. Already in collection & already bookmarked -> 2 total D1 round-trips (no write batch)
      const idempotentStats: InstrumentedStats = { roundTrips: [] };
      const idempotentRes = await app.request(
        `http://localhost/api/bookmark-collections/${col1Id}/items`,
        {
          method: 'POST',
          headers: {
            Cookie: viewerCookie,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ postId: publicPostId }),
        },
        { DB: createInstrumentedDb(db, idempotentStats) },
      );
      assert.equal(idempotentRes.status, 200);
      assert.deepEqual(await idempotentRes.json(), {
        ok: true,
        added: false,
        autoBookmarked: false,
        itemsCount: 1,
      });
      assert.equal(idempotentStats.roundTrips.length, 2);

      // 5. Concurrent duplicate auto-bookmark race: another request inserts post_bookmarks between preflight & write batch
      const raceStats: InstrumentedStats = { roundTrips: [] };
      const raceDb = createInstrumentedDb(db, raceStats, {
        afterBatch: async (batchIndex) => {
          if (batchIndex === 0) {
            // Simulate concurrent request completing auto-bookmark & heat increment first
            await db.batch([
              db
                .prepare(
                  'INSERT OR IGNORE INTO post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?)',
                )
                .bind(racePostId, viewerId, now),
              db
                .prepare(
                  'UPDATE topic_stats SET heat_score = heat_score + ? WHERE tag = ?',
                )
                .bind(TOPIC_HEAT_WEIGHTS.bookmark, raceTag),
            ]);
          }
        },
      });
      const raceRes = await app.request(
        `http://localhost/api/bookmark-collections/${col1Id}/items`,
        {
          method: 'POST',
          headers: {
            Cookie: viewerCookie,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ postId: racePostId }),
        },
        { DB: raceDb },
      );
      assert.equal(raceRes.status, 200);
      const raceData = (await raceRes.json()) as Record<string, unknown>;
      assert.deepEqual(raceData, {
        ok: true,
        added: true,
        autoBookmarked: false,
        itemsCount: 2,
      });
      assert.equal('bookmarksCount' in raceData, false);
      // Metrics/heat batch was skipped -> only 3 round-trips
      assert.equal(raceStats.roundTrips.length, 3);
      const raceTopicRow = await db
        .prepare('SELECT heat_score FROM topic_stats WHERE tag = ?')
        .bind(raceTag)
        .first<{ heat_score: number }>();
      assert.equal(
        Number(raceTopicRow?.heat_score ?? 0),
        10 + TOPIC_HEAT_WEIGHTS.bookmark,
      );

      // 6. Edge case: existingItem is true in bookmark_collection_items, but post_bookmarks is missing
      await db
        .prepare(
          `INSERT INTO bookmark_collection_items (collection_id, post_id, user_id, added_at)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(col2Id, orphanPostId, viewerId, now)
        .run();
      const orphanRes = await app.request(
        `http://localhost/api/bookmark-collections/${col2Id}/items`,
        {
          method: 'POST',
          headers: {
            Cookie: viewerCookie,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ postId: orphanPostId }),
        },
        { DB: db },
      );
      assert.equal(orphanRes.status, 200);
      assert.deepEqual(await orphanRes.json(), {
        ok: true,
        added: false,
        autoBookmarked: true,
        itemsCount: 2,
        bookmarksCount: 1,
      });

      // 7. Visibility (followers-only) and bidirectional block checks
      // 7a. Non-follower cannot add followers-only post -> 404
      const folDeniedRes = await app.request(
        `http://localhost/api/bookmark-collections/${col1Id}/items`,
        {
          method: 'POST',
          headers: {
            Cookie: viewerCookie,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ postId: followersOnlyPostId }),
        },
        { DB: db },
      );
      assert.equal(folDeniedRes.status, 404);

      // 7b. Mentioned viewer can add followers-only post -> 200
      const folMentionedRes = await app.request(
        `http://localhost/api/bookmark-collections/${col1Id}/items`,
        {
          method: 'POST',
          headers: {
            Cookie: viewerCookie,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ postId: followersMentionedPostId }),
        },
        { DB: db },
      );
      assert.equal(folMentionedRes.status, 200);

      // 7c. Follower can add followers-only post -> 200
      await db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(viewerId, writerId, now)
        .run();
      const folAllowedRes = await app.request(
        `http://localhost/api/bookmark-collections/${col1Id}/items`,
        {
          method: 'POST',
          headers: {
            Cookie: viewerCookie,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ postId: followersOnlyPostId }),
        },
        { DB: db },
      );
      assert.equal(folAllowedRes.status, 200);

      // 7d. Blocked author's public post -> 403
      const blockedRes = await app.request(
        `http://localhost/api/bookmark-collections/${col1Id}/items`,
        {
          method: 'POST',
          headers: {
            Cookie: viewerCookie,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ postId: blockedPostId }),
        },
        { DB: db },
      );
      assert.equal(blockedRes.status, 403);

      // 8. DELETE /:id/items/:postId folds countCollectionItems into batch -> 3 total D1 round-trips
      const deleteStats: InstrumentedStats = { roundTrips: [] };
      const deleteRes = await app.request(
        `http://localhost/api/bookmark-collections/${col1Id}/items/${encodeURIComponent(publicPostId)}`,
        {
          method: 'DELETE',
          headers: { Cookie: viewerCookie },
        },
        { DB: createInstrumentedDb(db, deleteStats) },
      );
      assert.equal(deleteRes.status, 200);
      assert.deepEqual(await deleteRes.json(), {
        ok: true,
        removed: true,
        itemsCount: 3,
      });
      assert.equal(
        deleteStats.roundTrips.length,
        3,
        `expected 3 D1 round-trips for DELETE item, got ${deleteStats.roundTrips.length}`,
      );

      // Verify post_bookmarks is preserved after removing from collection
      const preservedBookmark = await db
        .prepare(
          'SELECT 1 AS ok FROM post_bookmarks WHERE post_id = ? AND user_id = ? LIMIT 1',
        )
        .bind(publicPostId, viewerId)
        .first<{ ok: number }>();
      assert.equal(preservedBookmark?.ok, 1);
    } finally {
      const cleanupUserIds = [viewerId, writerId, blockedWriterId, strangerId];
      const cleanupPostIds = [
        publicPostId,
        racePostId,
        orphanPostId,
        followersOnlyPostId,
        followersMentionedPostId,
        blockedPostId,
      ];
      const cleanupTags = [publicTag, raceTag, orphanTag];
      await db.batch([
        db
          .prepare(
            `DELETE FROM bookmark_collection_items WHERE user_id IN (${cleanupUserIds.map(() => '?').join(',')})`,
          )
          .bind(...cleanupUserIds),
        db
          .prepare(
            `DELETE FROM bookmark_collections WHERE owner_id IN (${cleanupUserIds.map(() => '?').join(',')})`,
          )
          .bind(...cleanupUserIds),
        db
          .prepare(
            `DELETE FROM post_bookmarks WHERE user_id IN (${cleanupUserIds.map(() => '?').join(',')})`,
          )
          .bind(...cleanupUserIds),
        db
          .prepare(
            `DELETE FROM post_mentions WHERE post_id IN (${cleanupPostIds.map(() => '?').join(',')})`,
          )
          .bind(...cleanupPostIds),
        db
          .prepare(
            `DELETE FROM user_follows WHERE follower_id IN (${cleanupUserIds.map(() => '?').join(',')})`,
          )
          .bind(...cleanupUserIds),
        db
          .prepare(
            `DELETE FROM user_blocks WHERE blocker_id IN (${cleanupUserIds.map(() => '?').join(',')}) OR blocked_id IN (${cleanupUserIds.map(() => '?').join(',')})`,
          )
          .bind(...cleanupUserIds, ...cleanupUserIds),
        db
          .prepare(
            `DELETE FROM post_metrics WHERE post_id IN (${cleanupPostIds.map(() => '?').join(',')})`,
          )
          .bind(...cleanupPostIds),
        db
          .prepare(
            `DELETE FROM post_tags WHERE post_id IN (${cleanupPostIds.map(() => '?').join(',')})`,
          )
          .bind(...cleanupPostIds),
        db
          .prepare(
            `DELETE FROM topic_stats WHERE tag IN (${cleanupTags.map(() => '?').join(',')})`,
          )
          .bind(...cleanupTags),
        db
          .prepare(
            `DELETE FROM posts WHERE id IN (${cleanupPostIds.map(() => '?').join(',')})`,
          )
          .bind(...cleanupPostIds),
        db
          .prepare(
            `DELETE FROM sessions WHERE user_id IN (${cleanupUserIds.map(() => '?').join(',')})`,
          )
          .bind(...cleanupUserIds),
        db
          .prepare(
            `DELETE FROM users WHERE id IN (${cleanupUserIds.map(() => '?').join(',')})`,
          )
          .bind(...cleanupUserIds),
      ]);
    }
  });
});

describe('BookmarksView bookmarkCollectionNames memoization & reference stability', () => {
  it('reuses shared empty array reference and unchanged post name arrays across membership and collection updates', () => {
    const sharedEmpty: string[] = [];
    const initialNameMap = new Map<string, string>([
      ['col-ai', 'AI 专题'],
      ['col-fe', '前端性能'],
    ]);
    const initialIdsByPost: Record<string, string[]> = {
      'post-1': ['col-ai', 'col-fe'],
      'post-2': ['col-fe'],
      'post-3': [],
      'post-4': ['col-missing'],
    };

    const firstMap = buildBookmarkCollectionNamesByPost(
      initialIdsByPost,
      initialNameMap,
      undefined,
      sharedEmpty,
    );

    const post1First = firstMap.get('post-1');
    const post2First = firstMap.get('post-2');
    assert.deepEqual(post1First, ['AI 专题', '前端性能']);
    assert.deepEqual(post2First, ['前端性能']);
    // Empty and unmatched collection lists reuse the shared empty array constant
    assert.equal(firstMap.get('post-3'), sharedEmpty);
    assert.equal(firstMap.get('post-4'), sharedEmpty);
    assert.equal(
      firstMap.get('post-uncategorized') ?? sharedEmpty,
      sharedEmpty,
    );

    // 1. Recomputing with identical inputs (e.g., StrictMode or unrelated refresh) preserves all array references
    const sameMap = buildBookmarkCollectionNamesByPost(
      { ...initialIdsByPost },
      new Map(initialNameMap),
      firstMap,
      sharedEmpty,
    );
    assert.equal(sameMap.get('post-1'), post1First);
    assert.equal(sameMap.get('post-2'), post2First);
    assert.equal(sameMap.get('post-3'), sharedEmpty);
    assert.equal(sameMap.get('post-4'), sharedEmpty);

    // 2. Updating membership for post-1 creates a new reference for post-1 only; post-2 stays identical
    const afterMembershipMap = buildBookmarkCollectionNamesByPost(
      {
        ...initialIdsByPost,
        'post-1': ['col-ai'],
      },
      initialNameMap,
      sameMap,
      sharedEmpty,
    );
    const post1AfterMembership = afterMembershipMap.get('post-1');
    assert.notEqual(post1AfterMembership, post1First);
    assert.deepEqual(post1AfterMembership, ['AI 专题']);
    assert.equal(afterMembershipMap.get('post-2'), post2First);
    assert.equal(afterMembershipMap.get('post-3'), sharedEmpty);

    // 3. Renaming col-ai updates post-1 with a new reference; post-2 (in col-fe) keeps its previous reference
    const renamedNameMap = new Map<string, string>([
      ['col-ai', 'AI 与 RAG'],
      ['col-fe', '前端性能'],
    ]);
    const afterRenameMap = buildBookmarkCollectionNamesByPost(
      {
        ...initialIdsByPost,
        'post-1': ['col-ai'],
      },
      renamedNameMap,
      afterMembershipMap,
      sharedEmpty,
    );
    const post1AfterRename = afterRenameMap.get('post-1');
    assert.notEqual(post1AfterRename, post1AfterMembership);
    assert.deepEqual(post1AfterRename, ['AI 与 RAG']);
    assert.equal(afterRenameMap.get('post-2'), post2First);

    // 4. Deleting col-ai from collectionNameMap falls back to sharedEmpty for post-1 while keeping post-2 stable
    const afterDeleteNameMap = new Map<string, string>([
      ['col-fe', '前端性能'],
    ]);
    const afterDeleteMap = buildBookmarkCollectionNamesByPost(
      {
        ...initialIdsByPost,
        'post-1': ['col-ai'],
      },
      afterDeleteNameMap,
      afterRenameMap,
      sharedEmpty,
    );
    assert.equal(afterDeleteMap.get('post-1'), sharedEmpty);
    assert.equal(afterDeleteMap.get('post-2'), post2First);
  });

  it('BookmarksView memoizes collectionNamesByPost and passes stable EMPTY_COLLECTION_NAMES fallback to PostCard', () => {
    const source = readFileSync(
      new URL('../client/src/components/BookmarksView.tsx', import.meta.url),
      'utf8',
    );

    assert.match(
      source,
      /const\s+EMPTY_COLLECTION_NAMES:\s*string\[\]\s*=\s*\[\];/,
      'BookmarksView.tsx must define module-level EMPTY_COLLECTION_NAMES constant',
    );
    assert.match(
      source,
      /const\s+collectionNamesByPost\s*=\s*React\.useMemo\([\s\S]*?\[collectionIdsByPost,\s*collectionNameMap\]/,
      'BookmarksView.tsx must memoize collectionNamesByPost on [collectionIdsByPost, collectionNameMap]',
    );
    assert.match(
      source,
      /bookmarkCollectionNames=\{\s*collectionNamesByPost\.get\(post\.id\)\s*\?\?\s*EMPTY_COLLECTION_NAMES\s*\}/,
      'BookmarksView.tsx must pass memoized collectionNamesByPost.get(post.id) ?? EMPTY_COLLECTION_NAMES to PostCard',
    );
    assert.doesNotMatch(
      source,
      /const\s+assignedNames\s*=\s*\(collectionIdsByPost\[post\.id\]/,
      'BookmarksView.tsx must not allocate inline assignedNames array inside items.map',
    );
  });
});
