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
import { invalidateSiteNameCache } from '../src/lib/admin-config';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  listRoutes,
  MAX_LISTS_PER_USER,
  MAX_PINNED_LISTS_PER_USER,
} from '../src/routes/lists';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

interface ListQueryTrace {
  roundTrips: number;
  batchCalls: number;
  queries: Array<{ sql: string; params: unknown[] }>;
}

function createTracingD1(rawDb: D1Database, trace: ListQueryTrace): D1Database {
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
            trace.roundTrips += 1;
            trace.queries.push({ sql, params });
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
          trace.roundTrips += 1;
          trace.batchCalls += 1;
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
              __params?: unknown[];
            };
            trace.queries.push({
              sql: wrapped.__sql ?? '',
              params: wrapped.__params ?? [],
            });
            return wrapped.__rawStmt ?? s;
          });
          return target.batch<T>(rawStatements);
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
}

function createTestApp() {
  const app = new Hono<AppEnv>();
  app.route('/api/lists', listRoutes);
  app.route('/api/posts', postRoutes);
  return app;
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
        `INSERT OR REPLACE INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, email, nickname, id, now, now),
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

describe('private user lists & list timeline integration', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let db: D1Database;
  const app = createTestApp();
  const runId = crypto.randomUUID().slice(0, 8);

  const ownerId = `ulist_owner_${runId}`;
  const otherId = `ulist_other_${runId}`;
  const memberAId = `ulist_memberA_${runId}`;
  const memberBId = `ulist_memberB_${runId}`;
  const outsiderId = `ulist_outsider_${runId}`;
  const blockedId = `ulist_blocked_${runId}`;
  const mutedId = `ulist_muted_${runId}`;

  let ownerCookie = '';
  let otherCookie = '';

  before(async () => {
    proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    db = proxy.env.DB;

    ownerCookie = await seedUserWithSession(db, ownerId, `Owner_${runId}`);
    otherCookie = await seedUserWithSession(db, otherId, `Other_${runId}`);
    await seedUserWithSession(db, memberAId, `MemberA_${runId}`);
    await seedUserWithSession(db, memberBId, `MemberB_${runId}`);
    await seedUserWithSession(db, outsiderId, `Outsider_${runId}`);
    await seedUserWithSession(db, blockedId, `Blocked_${runId}`);
    await seedUserWithSession(db, mutedId, `Muted_${runId}`);

    const now = new Date().toISOString();
    // Owner blocks blockedId and mutes mutedId
    await db.batch([
      db
        .prepare(
          'INSERT OR REPLACE INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(ownerId, blockedId, now),
      db
        .prepare(
          'INSERT OR REPLACE INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at) VALUES (?, ?, 1, NULL, ?)',
        )
        .bind(ownerId, mutedId, now),
      // Owner follows memberA globally
      db
        .prepare(
          'INSERT OR REPLACE INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(ownerId, memberAId, now),
    ]);

    // Seed posts
    await seedPost(db, {
      id: `p_a1_${runId}`,
      authorId: memberAId,
      content: `MemberA original post ${runId}`,
      tags: ['frontend'],
      createdAt: '2026-12-20T10:00:00.000Z',
    });
    await seedPost(db, {
      id: `p_b1_${runId}`,
      authorId: memberBId,
      content: `MemberB original post ${runId}`,
      tags: ['backend'],
      createdAt: '2026-12-20T12:00:00.000Z',
    });
    await seedPost(db, {
      id: `p_out1_${runId}`,
      authorId: outsiderId,
      content: `Outsider original post ${runId}`,
      tags: ['frontend'],
      createdAt: '2026-12-20T11:00:00.000Z',
    });
    await seedPost(db, {
      id: `p_muted1_${runId}`,
      authorId: mutedId,
      content: `Muted user post ${runId}`,
      tags: ['frontend'],
      createdAt: '2026-12-20T13:00:00.000Z',
    });

    // MemberB reposts Outsider's post AND MemberA's post (for dedup test)
    await db.batch([
      db
        .prepare(
          'INSERT OR REPLACE INTO post_reposts (user_id, post_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(memberBId, `p_out1_${runId}`, '2026-12-20T14:00:00.000Z'),
      db
        .prepare(
          'INSERT OR REPLACE INTO post_reposts (user_id, post_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(memberBId, `p_a1_${runId}`, '2026-12-20T15:00:00.000Z'),
    ]);
  });

  after(async () => {
    const userIds = [
      ownerId,
      otherId,
      memberAId,
      memberBId,
      outsiderId,
      blockedId,
      mutedId,
    ];
    const postIds = [
      `p_a1_${runId}`,
      `p_b1_${runId}`,
      `p_out1_${runId}`,
      `p_muted1_${runId}`,
    ];
    const placeholdersU = userIds.map(() => '?').join(',');
    const placeholdersP = postIds.map(() => '?').join(',');
    await db.batch([
      db
        .prepare(
          `DELETE FROM user_list_members WHERE list_id IN (SELECT id FROM user_lists WHERE owner_id IN (${placeholdersU}))`,
        )
        .bind(...userIds),
      db
        .prepare(`DELETE FROM user_lists WHERE owner_id IN (${placeholdersU})`)
        .bind(...userIds),
      db
        .prepare(`DELETE FROM post_reposts WHERE post_id IN (${placeholdersP})`)
        .bind(...postIds),
      db
        .prepare(`DELETE FROM post_tags WHERE post_id IN (${placeholdersP})`)
        .bind(...postIds),
      db
        .prepare(`DELETE FROM posts WHERE id IN (${placeholdersP})`)
        .bind(...postIds),
      db
        .prepare(
          `DELETE FROM user_follows WHERE follower_id IN (${placeholdersU}) OR following_id IN (${placeholdersU})`,
        )
        .bind(...userIds, ...userIds),
      db
        .prepare(
          `DELETE FROM user_blocks WHERE blocker_id IN (${placeholdersU}) OR blocked_id IN (${placeholdersU})`,
        )
        .bind(...userIds, ...userIds),
      db
        .prepare(
          `DELETE FROM user_mutes WHERE muter_id IN (${placeholdersU}) OR muted_id IN (${placeholdersU})`,
        )
        .bind(...userIds, ...userIds),
      db
        .prepare(`DELETE FROM sessions WHERE user_id IN (${placeholdersU})`)
        .bind(...userIds),
      db
        .prepare(`DELETE FROM users WHERE id IN (${placeholdersU})`)
        .bind(...userIds),
    ]);
    await proxy.dispose();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res1 = await app.request('/api/lists', {}, { DB: db });
    assert.equal(res1.status, 401);

    const res2 = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: '前端' }),
      },
      { DB: db },
    );
    assert.equal(res2.status, 401);

    const res3 = await app.request('/api/posts?listId=any-id', {}, { DB: db });
    assert.equal(res3.status, 401);
  });

  it('supports list CRUD, validation, privacy enforcement (403/404), and member management without notifications', async () => {
    // Validation errors
    const emptyNameRes = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: ownerCookie,
        },
        body: JSON.stringify({ name: '   ' }),
      },
      { DB: db },
    );
    assert.equal(emptyNameRes.status, 400);

    const longNameRes = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: ownerCookie,
        },
        body: JSON.stringify({ name: 'a'.repeat(31) }),
      },
      { DB: db },
    );
    assert.equal(longNameRes.status, 400);

    const longDescRes = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: ownerCookie,
        },
        body: JSON.stringify({
          name: '前端开发',
          description: 'b'.repeat(121),
        }),
      },
      { DB: db },
    );
    assert.equal(longDescRes.status, 400);

    // Create list
    const createRes = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: ownerCookie,
        },
        body: JSON.stringify({
          name: '前端核心圈',
          description: '只看前端架构与工程实践',
        }),
      },
      { DB: db },
    );
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      ok: boolean;
      list: {
        id: string;
        name: string;
        description: string;
        membersCount: number;
      };
    };
    const listId = created.list.id;
    assert.equal(created.list.name, '前端核心圈');
    assert.equal(created.list.membersCount, 0);

    // Non-owner gets 403 on update/members/delete/timeline
    const otherPatch = await app.request(
      `/api/lists/${listId}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: otherCookie,
        },
        body: JSON.stringify({ name: '偷改名称' }),
      },
      { DB: db },
    );
    assert.equal(otherPatch.status, 403);

    const otherTimeline = await app.request(
      `/api/posts?listId=${listId}`,
      { headers: { Cookie: otherCookie } },
      { DB: db },
    );
    assert.equal(otherTimeline.status, 403);

    // Nonexistent list returns 404
    const notFoundTimeline = await app.request(
      '/api/posts?listId=nonexistent-list-id',
      { headers: { Cookie: ownerCookie } },
      { DB: db },
    );
    assert.equal(notFoundTimeline.status, 404);

    // Rename & update description
    const patchRes = await app.request(
      `/api/lists/${listId}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: ownerCookie,
        },
        body: JSON.stringify({
          name: '前端精选',
          description: '已更新简介',
        }),
      },
      { DB: db },
    );
    assert.equal(patchRes.status, 200);
    const patched = (await patchRes.json()) as {
      list: { name: string; description: string };
    };
    assert.equal(patched.list.name, '前端精选');
    assert.equal(patched.list.description, '已更新简介');

    // Adding blocked user must fail with 403
    const addBlockedRes = await app.request(
      `/api/lists/${listId}/members`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: ownerCookie,
        },
        body: JSON.stringify({ userId: blockedId }),
      },
      { DB: db },
    );
    assert.equal(addBlockedRes.status, 403);

    // Add memberA, memberB, and mutedId (muted is allowed to be added, filtered in timeline)
    for (const uid of [memberAId, memberBId, mutedId]) {
      const addRes = await app.request(
        `/api/lists/${listId}/members`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: ownerCookie,
          },
          body: JSON.stringify({ userId: uid }),
        },
        { DB: db },
      );
      assert.equal(addRes.status, 200);
    }

    // Verify no notification was sent to memberA
    const notifRow = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM notifications WHERE recipient_id = ? AND actor_id = ?',
      )
      .bind(memberAId, ownerId)
      .first<{ cnt: number }>();
    assert.equal(Number(notifRow?.cnt ?? 0), 0);

    // Query memberships for memberA
    const memRes = await app.request(
      `/api/lists/memberships/${memberAId}`,
      { headers: { Cookie: ownerCookie } },
      { DB: db },
    );
    assert.equal(memRes.status, 200);
    const memData = (await memRes.json()) as {
      listIds: string[];
      lists: Array<{ id: string; isMember: boolean }>;
    };
    assert.deepEqual(memData.listIds, [listId]);
    assert.equal(memData.lists[0]?.isMember, true);

    // Query list timeline: should include p_a1 (reposted at 15:00 by memberB, deduped!), p_out1 (reposted at 14:00 by memberB), p_b1 (12:00)
    // Should NOT include p_muted1 because mutedId is muted by owner!
    const timelineRes = await app.request(
      `/api/posts?listId=${listId}`,
      { headers: { Cookie: ownerCookie } },
      { DB: db },
    );
    assert.equal(timelineRes.status, 200);
    const timeline = (await timelineRes.json()) as {
      posts: Array<{ id: string; repostedBy?: { userId: string } }>;
      total: number;
    };
    assert.equal(timeline.total, 3);
    assert.deepEqual(
      timeline.posts.map((p) => p.id),
      [`p_a1_${runId}`, `p_out1_${runId}`, `p_b1_${runId}`],
    );
    assert.equal(timeline.posts[0]?.repostedBy?.userId, memberBId);
    assert.equal(timeline.posts[1]?.repostedBy?.userId, memberBId);
    assert.equal(timeline.posts[2]?.repostedBy, undefined);

    // Tag filter compatibility with listId
    const taggedTimelineRes = await app.request(
      `/api/posts?listId=${listId}&tag=backend`,
      { headers: { Cookie: ownerCookie } },
      { DB: db },
    );
    assert.equal(taggedTimelineRes.status, 200);
    const taggedTimeline = (await taggedTimelineRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.equal(taggedTimeline.total, 1);
    assert.equal(taggedTimeline.posts[0]?.id, `p_b1_${runId}`);

    // Remove memberB and verify timeline shrinks to memberA's original post only
    const removeRes = await app.request(
      `/api/lists/${listId}/members/${memberBId}`,
      { method: 'DELETE', headers: { Cookie: ownerCookie } },
      { DB: db },
    );
    assert.equal(removeRes.status, 200);

    const afterRemoveRes = await app.request(
      `/api/posts?listId=${listId}`,
      { headers: { Cookie: ownerCookie } },
      { DB: db },
    );
    const afterRemove = (await afterRemoveRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.equal(afterRemove.total, 1);
    assert.equal(afterRemove.posts[0]?.id, `p_a1_${runId}`);

    // Delete list: user_list_members cleaned up, user_follows untouched
    const deleteRes = await app.request(
      `/api/lists/${listId}`,
      { method: 'DELETE', headers: { Cookie: ownerCookie } },
      { DB: db },
    );
    assert.equal(deleteRes.status, 200);

    const remainingMembers = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM user_list_members WHERE list_id = ?',
      )
      .bind(listId)
      .first<{ cnt: number }>();
    assert.equal(Number(remainingMembers?.cnt ?? 0), 0);

    const followIntact = await db
      .prepare(
        'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ?',
      )
      .bind(ownerId, memberAId)
      .first<{ ok: number }>();
    assert.equal(followIntact?.ok, 1);
  });

  it('enforces max 20 private lists per user and uses indexes in query plans', async () => {
    const createdIds: string[] = [];
    for (let i = 0; i < MAX_LISTS_PER_USER; i++) {
      const res = await app.request(
        '/api/lists',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: otherCookie,
          },
          body: JSON.stringify({ name: `列表_${i + 1}` }),
        },
        { DB: db },
      );
      assert.equal(res.status, 201);
      const data = (await res.json()) as { list: { id: string } };
      createdIds.push(data.list.id);
    }

    const overflowRes = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: otherCookie,
        },
        body: JSON.stringify({ name: '超限列表' }),
      },
      { DB: db },
    );
    assert.equal(overflowRes.status, 400);

    // Verify EXPLAIN QUERY PLAN uses indexes (no SCAN on user_lists or user_list_members)
    const planLists = await db
      .prepare(
        'EXPLAIN QUERY PLAN SELECT * FROM user_lists WHERE owner_id = ? ORDER BY updated_at DESC',
      )
      .bind(otherId)
      .all<{ detail: string }>();
    const planListsText = (planLists.results ?? [])
      .map((r) => r.detail)
      .join('\n');
    assert.match(planListsText, /idx_user_lists_owner_updated/);

    const planMembers = await db
      .prepare(
        'EXPLAIN QUERY PLAN SELECT member_user_id FROM user_list_members WHERE list_id = ? ORDER BY added_at DESC',
      )
      .bind(createdIds[0])
      .all<{ detail: string }>();
    const planMembersText = (planMembers.results ?? [])
      .map((r) => r.detail)
      .join('\n');
    assert.match(planMembersText, /idx_user_list_members_list_added/);
  });

  it('batches session + user_lists auth into 1 D1 round-trip, preserves 401/403/404 priority, and keeps dedup & pagination consistent', async () => {
    // Warm admin_config cache first
    invalidateSiteNameCache();
    await app.request('/api/posts?limit=1', {}, { DB: db });

    // Create a fresh list with memberA and memberB
    const createRes = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: ownerCookie,
        },
        body: JSON.stringify({ name: '批处理校验列表' }),
      },
      { DB: db },
    );
    assert.equal(createRes.status, 201);
    const { list } = (await createRes.json()) as { list: { id: string } };
    const listId = list.id;

    for (const uid of [memberAId, memberBId]) {
      const addRes = await app.request(
        `/api/lists/${listId}/members`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: ownerCookie,
          },
          body: JSON.stringify({ userId: uid }),
        },
        { DB: db },
      );
      assert.equal(addRes.status, 200);
    }

    // 1. Unauthenticated without cookie -> 401 with 0 DB round-trips
    const noCookieTrace: ListQueryTrace = {
      roundTrips: 0,
      batchCalls: 0,
      queries: [],
    };
    const noCookieRes = await app.request(
      `/api/posts?listId=${listId}`,
      {},
      { DB: createTracingD1(db, noCookieTrace) },
    );
    assert.equal(noCookieRes.status, 401);
    assert.equal(noCookieTrace.roundTrips, 0);

    // 2. Invalid session cookie -> 401 (takes precedence over 404/403) in 1 batched round-trip
    const badCookieTrace: ListQueryTrace = {
      roundTrips: 0,
      batchCalls: 0,
      queries: [],
    };
    const badCookieRes = await app.request(
      '/api/posts?listId=nonexistent-list-id',
      { headers: { Cookie: `${USER_SESSION_COOKIE}=invalid_token_xyz` } },
      { DB: createTracingD1(db, badCookieTrace) },
    );
    assert.equal(badCookieRes.status, 401);
    assert.equal(badCookieTrace.roundTrips, 1);
    assert.equal(badCookieTrace.batchCalls, 1);

    // 3. Authenticated non-existent list -> 404 in 1 batched round-trip
    const notFoundTrace: ListQueryTrace = {
      roundTrips: 0,
      batchCalls: 0,
      queries: [],
    };
    const notFoundRes = await app.request(
      '/api/posts?listId=nonexistent-list-id',
      { headers: { Cookie: ownerCookie } },
      { DB: createTracingD1(db, notFoundTrace) },
    );
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundTrace.roundTrips, 1);
    assert.equal(notFoundTrace.batchCalls, 1);

    // 4. Authenticated non-owner -> 403 in 1 batched round-trip
    const forbiddenTrace: ListQueryTrace = {
      roundTrips: 0,
      batchCalls: 0,
      queries: [],
    };
    const forbiddenRes = await app.request(
      `/api/posts?listId=${listId}`,
      { headers: { Cookie: otherCookie } },
      { DB: createTracingD1(db, forbiddenTrace) },
    );
    assert.equal(forbiddenRes.status, 403);
    assert.equal(forbiddenTrace.roundTrips, 1);
    assert.equal(forbiddenTrace.batchCalls, 1);

    // 5. Authenticated owner -> 2 total D1 round-trips (1 batch for session+listRow, 1 batch for bounded feed)
    const page1Trace: ListQueryTrace = {
      roundTrips: 0,
      batchCalls: 0,
      queries: [],
    };
    const page1Res = await app.request(
      `/api/posts?listId=${listId}&limit=2&offset=0`,
      { headers: { Cookie: ownerCookie } },
      { DB: createTracingD1(db, page1Trace) },
    );
    assert.equal(page1Res.status, 200);
    assert.equal(
      page1Trace.roundTrips,
      2,
      `Expected 2 D1 round-trips (batched session+list + bounded list feed), got ${page1Trace.roundTrips}`,
    );
    assert.equal(page1Trace.batchCalls, 2);
    const listQueryExecuted = page1Trace.queries.find((q) =>
      q.sql.includes('WITH list_events AS'),
    );
    assert.ok(listQueryExecuted, 'Expected list_events CTE query');
    assert.match(
      listQueryExecuted.sql,
      /ORDER BY p\.created_at DESC, p\.id DESC\s+LIMIT \?/,
    );
    assert.match(
      listQueryExecuted.sql,
      /ORDER BY pr\.created_at DESC, pr\.post_id DESC\s+LIMIT \?/,
    );

    const page1 = (await page1Res.json()) as {
      posts: Array<{ id: string; repostedBy?: { userId: string } }>;
      hasMore: boolean;
      total: number;
    };
    assert.equal(page1.hasMore, true);
    assert.equal(page1.total, 3);
    assert.deepEqual(
      page1.posts.map((p) => p.id),
      [`p_a1_${runId}`, `p_out1_${runId}`],
    );

    // 6. Page 2 reaches the end cleanly with hasMore = false and no fallback round-trip
    const page2Trace: ListQueryTrace = {
      roundTrips: 0,
      batchCalls: 0,
      queries: [],
    };
    const page2Res = await app.request(
      `/api/posts?listId=${listId}&limit=2&offset=2`,
      { headers: { Cookie: ownerCookie } },
      { DB: createTracingD1(db, page2Trace) },
    );
    assert.equal(page2Res.status, 200);
    assert.equal(page2Trace.roundTrips, 2);
    const page2 = (await page2Res.json()) as {
      posts: Array<{ id: string }>;
      hasMore: boolean;
      total: number;
    };
    assert.equal(page2.hasMore, false);
    assert.equal(page2.total, 3);
    assert.deepEqual(
      page2.posts.map((p) => p.id),
      [`p_b1_${runId}`],
    );

    // Cleanup list
    await app.request(
      `/api/lists/${listId}`,
      { method: 'DELETE', headers: { Cookie: ownerCookie } },
      { DB: db },
    );
  });

  it('supports pinning, unpinning, atomic batch reorder, max 8 pinned limit, permission checks, and pinned index query plan', async () => {
    const createdIds: string[] = [];
    for (let i = 1; i <= MAX_PINNED_LISTS_PER_USER + 1; i++) {
      const res = await app.request(
        '/api/lists',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: ownerCookie,
          },
          body: JSON.stringify({ name: `固定测试_${i}` }),
        },
        { DB: db },
      );
      assert.equal(res.status, 201);
      const data = (await res.json()) as {
        list: { id: string; isPinned: boolean; pinOrder: number };
      };
      assert.equal(data.list.isPinned, false);
      assert.equal(data.list.pinOrder, 0);
      createdIds.push(data.list.id);
    }

    try {
      // Pin first 3 lists and check auto-incrementing pinOrder
      for (let i = 0; i < 3; i++) {
        const pinRes = await app.request(
          `/api/lists/${createdIds[i]}`,
          {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Cookie: ownerCookie,
            },
            body: JSON.stringify({ isPinned: true }),
          },
          { DB: db },
        );
        assert.equal(pinRes.status, 200);
        const pinData = (await pinRes.json()) as {
          list: { id: string; isPinned: boolean; pinOrder: number };
        };
        assert.equal(pinData.list.isPinned, true);
        assert.equal(pinData.list.pinOrder, i + 1);
      }

      // Verify GET /api/lists returns pinned lists first sorted by pinOrder ASC
      const listRes = await app.request(
        '/api/lists',
        { headers: { Cookie: ownerCookie } },
        { DB: db },
      );
      assert.equal(listRes.status, 200);
      const listData = (await listRes.json()) as {
        lists: Array<{ id: string; isPinned: boolean; pinOrder: number }>;
      };
      assert.deepEqual(
        listData.lists.slice(0, 3).map((l) => l.id),
        [createdIds[0], createdIds[1], createdIds[2]],
      );
      assert.deepEqual(
        listData.lists.slice(0, 3).map((l) => l.pinOrder),
        [1, 2, 3],
      );

      // Verify GET /api/lists/memberships/:userId and GET /api/lists/:id/members include isPinned & pinOrder
      const memRes = await app.request(
        `/api/lists/memberships/${memberAId}`,
        { headers: { Cookie: ownerCookie } },
        { DB: db },
      );
      assert.equal(memRes.status, 200);
      const memData = (await memRes.json()) as {
        lists: Array<{ id: string; isPinned: boolean; pinOrder: number }>;
      };
      assert.equal(memData.lists[0]?.id, createdIds[0]);
      assert.equal(memData.lists[0]?.isPinned, true);
      assert.equal(memData.lists[0]?.pinOrder, 1);

      const membersRes = await app.request(
        `/api/lists/${createdIds[1]}/members`,
        { headers: { Cookie: ownerCookie } },
        { DB: db },
      );
      assert.equal(membersRes.status, 200);
      const membersData = (await membersRes.json()) as {
        list: { isPinned: boolean; pinOrder: number };
      };
      assert.equal(membersData.list.isPinned, true);
      assert.equal(membersData.list.pinOrder, 2);

      // Atomic batch reorder via PUT /api/lists/pinned-order
      const reorderTrace: ListQueryTrace = {
        roundTrips: 0,
        batchCalls: 0,
        queries: [],
      };
      const reorderRes = await app.request(
        '/api/lists/pinned-order',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Cookie: ownerCookie,
          },
          body: JSON.stringify({
            listIds: [createdIds[2], createdIds[0], createdIds[1]],
          }),
        },
        { DB: createTracingD1(db, reorderTrace) },
      );
      assert.equal(reorderRes.status, 200);
      assert.equal(reorderTrace.batchCalls, 1);
      const reorderData = (await reorderRes.json()) as {
        ok: boolean;
        lists: Array<{ id: string; isPinned: boolean; pinOrder: number }>;
      };
      assert.deepEqual(
        reorderData.lists.slice(0, 3).map((l) => l.id),
        [createdIds[2], createdIds[0], createdIds[1]],
      );
      assert.deepEqual(
        reorderData.lists.slice(0, 3).map((l) => l.pinOrder),
        [1, 2, 3],
      );

      // Unpin createdIds[0] -> resets pinOrder to 0 and drops out of pinned prefix
      const unpinRes = await app.request(
        `/api/lists/${createdIds[0]}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: ownerCookie,
          },
          body: JSON.stringify({ isPinned: false }),
        },
        { DB: db },
      );
      assert.equal(unpinRes.status, 200);
      const unpinData = (await unpinRes.json()) as {
        list: { isPinned: boolean; pinOrder: number };
      };
      assert.equal(unpinData.list.isPinned, false);
      assert.equal(unpinData.list.pinOrder, 0);

      // Permission & validation checks on PUT /api/lists/pinned-order
      const unauthReorder = await app.request(
        '/api/lists/pinned-order',
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ listIds: [createdIds[2]] }),
        },
        { DB: db },
      );
      assert.equal(unauthReorder.status, 401);

      const otherUserReorder = await app.request(
        '/api/lists/pinned-order',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Cookie: otherCookie,
          },
          body: JSON.stringify({ listIds: [createdIds[2], createdIds[1]] }),
        },
        { DB: db },
      );
      assert.equal(otherUserReorder.status, 403);

      const nonexistentReorder = await app.request(
        '/api/lists/pinned-order',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Cookie: ownerCookie,
          },
          body: JSON.stringify({ listIds: [createdIds[2], 'nonexistent-id'] }),
        },
        { DB: db },
      );
      assert.equal(nonexistentReorder.status, 404);

      const unpinnedReorder = await app.request(
        '/api/lists/pinned-order',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Cookie: ownerCookie,
          },
          body: JSON.stringify({ listIds: [createdIds[0]] }),
        },
        { DB: db },
      );
      assert.equal(unpinnedReorder.status, 400);

      const dupReorder = await app.request(
        '/api/lists/pinned-order',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Cookie: ownerCookie,
          },
          body: JSON.stringify({ listIds: [createdIds[2], createdIds[2]] }),
        },
        { DB: db },
      );
      assert.equal(dupReorder.status, 400);

      // Pin up to MAX_PINNED_LISTS_PER_USER (8) and verify 9th fails with 400
      // Currently 2 are pinned (createdIds[1], createdIds[2]); pin createdIds[0], [3..7]
      for (const id of [
        createdIds[0],
        createdIds[3],
        createdIds[4],
        createdIds[5],
        createdIds[6],
        createdIds[7],
      ]) {
        const res = await app.request(
          `/api/lists/${id}`,
          {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Cookie: ownerCookie,
            },
            body: JSON.stringify({ isPinned: true }),
          },
          { DB: db },
        );
        assert.equal(res.status, 200);
      }

      const overflowPinRes = await app.request(
        `/api/lists/${createdIds[8]}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: ownerCookie,
          },
          body: JSON.stringify({ isPinned: true }),
        },
        { DB: db },
      );
      assert.equal(overflowPinRes.status, 400);
      const overflowBody = (await overflowPinRes.json()) as { error: string };
      assert.match(overflowBody.error, /8/);

      // Verify EXPLAIN QUERY PLAN uses idx_user_lists_owner_pinned
      const planPinned = await db
        .prepare(
          'EXPLAIN QUERY PLAN SELECT * FROM user_lists WHERE owner_id = ? ORDER BY is_pinned DESC, pin_order ASC, updated_at DESC',
        )
        .bind(ownerId)
        .all<{ detail: string }>();
      const planPinnedText = (planPinned.results ?? [])
        .map((r) => r.detail)
        .join('\n');
      assert.match(planPinnedText, /idx_user_lists_owner_pinned/);
    } finally {
      for (const id of createdIds) {
        await app.request(
          `/api/lists/${id}`,
          { method: 'DELETE', headers: { Cookie: ownerCookie } },
          { DB: db },
        );
      }
    }
  });
});
