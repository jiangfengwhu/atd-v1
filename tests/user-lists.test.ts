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

    // 1. Unauthenticated without cookie on private list -> 401 after 1 visibility lookup round-trip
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
    assert.equal(noCookieTrace.roundTrips, 1);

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

  it('validates and persists isExclusive and repliesPolicy across list CRUD endpoints', async () => {
    const createdIds: string[] = [];
    try {
      // 1. Default values when omitted
      const defaultRes = await app.request(
        '/api/lists',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: ownerCookie,
          },
          body: JSON.stringify({ name: '默认列表' }),
        },
        { DB: db },
      );
      assert.equal(defaultRes.status, 201);
      const defaultData = (await defaultRes.json()) as {
        list: { id: string; isExclusive: boolean; repliesPolicy: string };
      };
      createdIds.push(defaultData.list.id);
      assert.equal(defaultData.list.isExclusive, false);
      assert.equal(defaultData.list.repliesPolicy, 'list');

      // 2. Explicit valid values on POST
      const explicitRes = await app.request(
        '/api/lists',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: ownerCookie,
          },
          body: JSON.stringify({
            name: '独占资讯',
            isExclusive: true,
            repliesPolicy: 'none',
          }),
        },
        { DB: db },
      );
      assert.equal(explicitRes.status, 201);
      const explicitData = (await explicitRes.json()) as {
        list: { id: string; isExclusive: boolean; repliesPolicy: string };
      };
      createdIds.push(explicitData.list.id);
      assert.equal(explicitData.list.isExclusive, true);
      assert.equal(explicitData.list.repliesPolicy, 'none');

      // 3. Invalid types / enum values on POST return 400
      for (const badBody of [
        { name: '非法独占1', isExclusive: 'true' },
        { name: '非法独占2', isExclusive: 1 },
        { name: '非法独占3', isExclusive: null },
        { name: '非法策略1', repliesPolicy: 'all' },
        { name: '非法策略2', repliesPolicy: 123 },
        { name: '非法策略3', repliesPolicy: null },
      ]) {
        const res = await app.request(
          '/api/lists',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Cookie: ownerCookie,
            },
            body: JSON.stringify(badBody),
          },
          { DB: db },
        );
        assert.equal(res.status, 400);
      }

      // 4. PATCH valid & invalid updates
      for (const badPatch of [
        { isExclusive: 'yes' },
        { repliesPolicy: 'invalid' },
        { repliesPolicy: null },
      ]) {
        const res = await app.request(
          `/api/lists/${explicitData.list.id}`,
          {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Cookie: ownerCookie,
            },
            body: JSON.stringify(badPatch),
          },
          { DB: db },
        );
        assert.equal(res.status, 400);
      }

      const patchRes = await app.request(
        `/api/lists/${explicitData.list.id}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: ownerCookie,
          },
          body: JSON.stringify({
            isExclusive: false,
            repliesPolicy: 'followed',
            isPinned: true,
          }),
        },
        { DB: db },
      );
      assert.equal(patchRes.status, 200);
      const patchData = (await patchRes.json()) as {
        list: {
          isExclusive: boolean;
          repliesPolicy: string;
          isPinned: boolean;
        };
      };
      assert.equal(patchData.list.isExclusive, false);
      assert.equal(patchData.list.repliesPolicy, 'followed');
      assert.equal(patchData.list.isPinned, true);

      // 5. GET /api/lists and GET /api/lists/memberships/:userId serialize both fields
      const listRes = await app.request(
        '/api/lists',
        { headers: { Cookie: ownerCookie } },
        { DB: db },
      );
      assert.equal(listRes.status, 200);
      const listData = (await listRes.json()) as {
        lists: Array<{
          id: string;
          isExclusive: boolean;
          repliesPolicy: string;
        }>;
      };
      const foundExplicit = listData.lists.find(
        (l) => l.id === explicitData.list.id,
      );
      assert.ok(foundExplicit);
      assert.equal(foundExplicit.isExclusive, false);
      assert.equal(foundExplicit.repliesPolicy, 'followed');

      const membershipsRes = await app.request(
        `/api/lists/memberships/${memberAId}`,
        { headers: { Cookie: ownerCookie } },
        { DB: db },
      );
      assert.equal(membershipsRes.status, 200);
      const membershipsData = (await membershipsRes.json()) as {
        lists: Array<{
          id: string;
          isExclusive: boolean;
          repliesPolicy: string;
        }>;
      };
      const foundMembership = membershipsData.lists.find(
        (l) => l.id === explicitData.list.id,
      );
      assert.ok(foundMembership);
      assert.equal(foundMembership.repliesPolicy, 'followed');

      // 6. PUT /api/lists/pinned-order also preserves isExclusive & repliesPolicy
      const reorderRes = await app.request(
        '/api/lists/pinned-order',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Cookie: ownerCookie,
          },
          body: JSON.stringify({ listIds: [explicitData.list.id] }),
        },
        { DB: db },
      );
      assert.equal(reorderRes.status, 200);
      const reorderData = (await reorderRes.json()) as {
        lists: Array<{
          id: string;
          isExclusive: boolean;
          repliesPolicy: string;
        }>;
      };
      const foundReordered = reorderData.lists.find(
        (l) => l.id === explicitData.list.id,
      );
      assert.ok(foundReordered);
      assert.equal(foundReordered.isExclusive, false);
      assert.equal(foundReordered.repliesPolicy, 'followed');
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

  it('excludes exclusive list members (posts and reposts) from owner following feed in bounded and unbounded CTEs, with multi-list union and restoration', async () => {
    const exclusiveTag = `ex_${runId}`;
    const postOrigId = `p_ex_orig_${runId}`;
    const postOtherOrigId = `p_ex_other_${runId}`;
    const createdListIds: string[] = [];
    const now = new Date().toISOString();

    try {
      // Seed posts and a repost by memberAId (who ownerId already follows)
      await seedPost(db, {
        id: postOrigId,
        authorId: memberAId,
        content: `ExclusiveMember original ${exclusiveTag}`,
        tags: [exclusiveTag],
        createdAt: '2026-12-22T10:00:00.000Z',
      });
      await seedPost(db, {
        id: postOtherOrigId,
        authorId: outsiderId,
        content: `Outsider reposted by MemberA ${exclusiveTag}`,
        tags: [exclusiveTag],
        createdAt: '2026-12-22T09:00:00.000Z',
      });
      await db.batch([
        db
          .prepare(
            'INSERT OR REPLACE INTO post_reposts (user_id, post_id, created_at) VALUES (?, ?, ?)',
          )
          .bind(memberAId, postOtherOrigId, '2026-12-22T11:00:00.000Z'),
        // otherId also follows memberAId to verify owner isolation
        db
          .prepare(
            'INSERT OR REPLACE INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
          )
          .bind(otherId, memberAId, now),
      ]);

      // Baseline: memberAId's post & repost appear in owner's following feed (bounded & unbounded)
      const fetchFollowingIds = async (cookie: string, query = '') => {
        const res = await app.request(
          `/api/posts?sort=following&limit=50${query}`,
          { headers: { Cookie: cookie } },
          { DB: db },
        );
        assert.equal(res.status, 200);
        const data = (await res.json()) as {
          posts: Array<{ id: string }>;
        };
        return new Set(data.posts.map((p) => p.id));
      };

      const baseBounded = await fetchFollowingIds(ownerCookie);
      assert.equal(baseBounded.has(postOrigId), true);
      assert.equal(baseBounded.has(postOtherOrigId), true);

      const baseUnbounded = await fetchFollowingIds(
        ownerCookie,
        `&q=${encodeURIComponent(exclusiveTag)}`,
      );
      assert.equal(baseUnbounded.has(postOrigId), true);
      assert.equal(baseUnbounded.has(postOtherOrigId), true);

      // Create a normal list + an exclusive list; add memberAId to BOTH (multi-list union)
      const normalListRes = await app.request(
        '/api/lists',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
          body: JSON.stringify({ name: '普通列表', isExclusive: false }),
        },
        { DB: db },
      );
      const normalListId = (
        (await normalListRes.json()) as { list: { id: string } }
      ).list.id;
      createdListIds.push(normalListId);

      const exclusiveListRes = await app.request(
        '/api/lists',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
          body: JSON.stringify({ name: '独占列表', isExclusive: true }),
        },
        { DB: db },
      );
      const exclusiveListId = (
        (await exclusiveListRes.json()) as { list: { id: string } }
      ).list.id;
      createdListIds.push(exclusiveListId);

      for (const lid of [normalListId, exclusiveListId]) {
        const addRes = await app.request(
          `/api/lists/${lid}/members`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Cookie: ownerCookie,
            },
            body: JSON.stringify({ userId: memberAId }),
          },
          { DB: db },
        );
        assert.equal(addRes.status, 200);
      }

      // Now memberAId's posts & reposts are hidden from owner's following feed (bounded & unbounded)
      const hiddenBounded = await fetchFollowingIds(ownerCookie);
      assert.equal(hiddenBounded.has(postOrigId), false);
      assert.equal(hiddenBounded.has(postOtherOrigId), false);

      const hiddenUnbounded = await fetchFollowingIds(
        ownerCookie,
        `&q=${encodeURIComponent(exclusiveTag)}`,
      );
      assert.equal(hiddenUnbounded.has(postOrigId), false);
      assert.equal(hiddenUnbounded.has(postOtherOrigId), false);

      // Still visible in list timeline, public latest feed, and otherId's following feed
      const listTimelineRes = await app.request(
        `/api/posts?listId=${encodeURIComponent(exclusiveListId)}&limit=50`,
        { headers: { Cookie: ownerCookie } },
        { DB: db },
      );
      assert.equal(listTimelineRes.status, 200);
      const listTimelineIds = new Set(
        (
          (await listTimelineRes.json()) as { posts: Array<{ id: string }> }
        ).posts.map((p) => p.id),
      );
      assert.equal(listTimelineIds.has(postOrigId), true);
      assert.equal(listTimelineIds.has(postOtherOrigId), true);

      const latestRes = await app.request(
        `/api/posts?sort=latest&q=${encodeURIComponent(exclusiveTag)}`,
        { headers: { Cookie: ownerCookie } },
        { DB: db },
      );
      assert.equal(latestRes.status, 200);
      const latestIds = new Set(
        (
          (await latestRes.json()) as { posts: Array<{ id: string }> }
        ).posts.map((p) => p.id),
      );
      assert.equal(latestIds.has(postOrigId), true);

      const otherFollowingIds = await fetchFollowingIds(otherCookie);
      assert.equal(otherFollowingIds.has(postOrigId), true);
      assert.equal(otherFollowingIds.has(postOtherOrigId), true);

      // Disabling isExclusive restores visibility in owner's following feed
      const disableRes = await app.request(
        `/api/lists/${exclusiveListId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
          body: JSON.stringify({ isExclusive: false }),
        },
        { DB: db },
      );
      assert.equal(disableRes.status, 200);
      const restoredAfterToggle = await fetchFollowingIds(ownerCookie);
      assert.equal(restoredAfterToggle.has(postOrigId), true);
      assert.equal(restoredAfterToggle.has(postOtherOrigId), true);

      // Re-enable exclusive, then remove member -> restores visibility
      await app.request(
        `/api/lists/${exclusiveListId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
          body: JSON.stringify({ isExclusive: true }),
        },
        { DB: db },
      );
      assert.equal(
        (await fetchFollowingIds(ownerCookie)).has(postOrigId),
        false,
      );

      await app.request(
        `/api/lists/${exclusiveListId}/members/${memberAId}`,
        { method: 'DELETE', headers: { Cookie: ownerCookie } },
        { DB: db },
      );
      const restoredAfterRemove = await fetchFollowingIds(ownerCookie);
      assert.equal(restoredAfterRemove.has(postOrigId), true);
      assert.equal(restoredAfterRemove.has(postOtherOrigId), true);

      // Verify EXPLAIN QUERY PLAN uses idx_user_lists_owner_exclusive
      const planExclusive = await db
        .prepare(
          `EXPLAIN QUERY PLAN
           SELECT 1
           FROM user_lists ul_ex
           JOIN user_list_members ulm_ex ON ulm_ex.list_id = ul_ex.id
           WHERE ul_ex.owner_id = ?
             AND ul_ex.is_exclusive = 1
             AND ulm_ex.member_user_id = ?`,
        )
        .bind(ownerId, memberAId)
        .all<{ detail: string }>();
      const planExclusiveText = (planExclusive.results ?? [])
        .map((r) => r.detail)
        .join('\n');
      assert.match(planExclusiveText, /idx_user_lists_owner_exclusive/);
    } finally {
      for (const id of createdListIds) {
        await app.request(
          `/api/lists/${id}`,
          { method: 'DELETE', headers: { Cookie: ownerCookie } },
          { DB: db },
        );
      }
      await db.batch([
        db
          .prepare(
            'DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?',
          )
          .bind(otherId, memberAId),
        db
          .prepare('DELETE FROM post_reposts WHERE user_id = ? AND post_id = ?')
          .bind(memberAId, postOtherOrigId),
        db
          .prepare('DELETE FROM post_tags WHERE post_id IN (?, ?)')
          .bind(postOrigId, postOtherOrigId),
        db
          .prepare('DELETE FROM posts WHERE id IN (?, ?)')
          .bind(postOrigId, postOtherOrigId),
      ]);
    }
  });

  it('filters list timeline replies according to replies_policy (none, list, followed) in bounded and unbounded CTEs without extra D1 round trips', async () => {
    const policyTag = `rp_${runId}`;
    const followedOutsiderId = `ulist_f_out_${runId}`;
    const parentInListId = `p_rp_parent_list_${runId}`;
    const parentFollowedId = `p_rp_parent_followed_${runId}`;
    const parentUnfollowedId = `p_rp_parent_unfollowed_${runId}`;
    const replyToListMemberId = `p_rp_reply_list_${runId}`;
    const replyToFollowedId = `p_rp_reply_followed_${runId}`;
    const replyToUnfollowedId = `p_rp_reply_unfollowed_${runId}`;
    const topLevelMemberPostId = `p_rp_top_${runId}`;
    let listId = '';

    try {
      await seedUserWithSession(
        db,
        followedOutsiderId,
        `FollowedOutsider_${runId}`,
      );
      const now = new Date().toISOString();
      // owner follows followedOutsiderId (NOT in list), does NOT follow memberBId (IN list) or outsiderId
      await db
        .prepare(
          'INSERT OR REPLACE INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(ownerId, followedOutsiderId, now)
        .run();

      // Seed parent posts
      await seedPost(db, {
        id: parentInListId,
        authorId: memberBId,
        content: `Parent by list member B ${policyTag}`,
        tags: [policyTag],
        createdAt: '2026-12-23T08:00:00.000Z',
      });
      await seedPost(db, {
        id: parentFollowedId,
        authorId: followedOutsiderId,
        content: `Parent by followed outsider ${policyTag}`,
        tags: [policyTag],
        createdAt: '2026-12-23T08:01:00.000Z',
      });
      await seedPost(db, {
        id: parentUnfollowedId,
        authorId: outsiderId,
        content: `Parent by unfollowed outsider ${policyTag}`,
        tags: [policyTag],
        createdAt: '2026-12-23T08:02:00.000Z',
      });

      // Top-level post by memberAId
      await seedPost(db, {
        id: topLevelMemberPostId,
        authorId: memberAId,
        content: `Top-level by member A ${policyTag}`,
        tags: [policyTag],
        createdAt: '2026-12-23T09:00:00.000Z',
      });

      // Seed 3 reply posts authored by memberAId
      const seedReply = async (
        id: string,
        parentId: string,
        content: string,
        createdAt: string,
      ) => {
        await db.batch([
          db
            .prepare(
              `INSERT INTO posts (id, author_id, content, image_url, tags_json, parent_post_id, thread_root_id, created_at, updated_at)
               VALUES (?, ?, ?, '', ?, ?, ?, ?, ?)`,
            )
            .bind(
              id,
              memberAId,
              content,
              JSON.stringify([policyTag]),
              parentId,
              parentId,
              createdAt,
              createdAt,
            ),
          db
            .prepare(
              'INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
            )
            .bind(id, policyTag, createdAt),
        ]);
      };

      await seedReply(
        replyToListMemberId,
        parentInListId,
        `Reply to list member B ${policyTag}`,
        '2026-12-23T10:00:00.000Z',
      );
      await seedReply(
        replyToFollowedId,
        parentFollowedId,
        `Reply to followed outsider ${policyTag}`,
        '2026-12-23T10:01:00.000Z',
      );
      await seedReply(
        replyToUnfollowedId,
        parentUnfollowedId,
        `Reply to unfollowed outsider ${policyTag}`,
        '2026-12-23T10:02:00.000Z',
      );

      // Create list with memberAId and memberBId
      const createRes = await app.request(
        '/api/lists',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
          body: JSON.stringify({
            name: '回复策略测试列表',
            repliesPolicy: 'none',
          }),
        },
        { DB: db },
      );
      assert.equal(createRes.status, 201);
      listId = ((await createRes.json()) as { list: { id: string } }).list.id;

      for (const uid of [memberAId, memberBId]) {
        await app.request(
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
      }

      const fetchListPostIds = async (query = '') => {
        const res = await app.request(
          `/api/posts?listId=${encodeURIComponent(listId)}&limit=50${query}`,
          { headers: { Cookie: ownerCookie } },
          { DB: db },
        );
        assert.equal(res.status, 200);
        const data = (await res.json()) as { posts: Array<{ id: string }> };
        return new Set(data.posts.map((p) => p.id));
      };

      // Mode 1: replies_policy = 'none'
      for (const extraQuery of ['', `&q=${encodeURIComponent(policyTag)}`]) {
        const ids = await fetchListPostIds(extraQuery);
        assert.equal(ids.has(topLevelMemberPostId), true);
        assert.equal(ids.has(replyToListMemberId), false);
        assert.equal(ids.has(replyToFollowedId), false);
        assert.equal(ids.has(replyToUnfollowedId), false);
      }

      // Mode 2: replies_policy = 'list'
      await app.request(
        `/api/lists/${listId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
          body: JSON.stringify({ repliesPolicy: 'list' }),
        },
        { DB: db },
      );
      for (const extraQuery of ['', `&q=${encodeURIComponent(policyTag)}`]) {
        const ids = await fetchListPostIds(extraQuery);
        assert.equal(ids.has(topLevelMemberPostId), true);
        assert.equal(ids.has(replyToListMemberId), true);
        assert.equal(ids.has(replyToFollowedId), false);
        assert.equal(ids.has(replyToUnfollowedId), false);
      }

      // Mode 3: replies_policy = 'followed'
      await app.request(
        `/api/lists/${listId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
          body: JSON.stringify({ repliesPolicy: 'followed' }),
        },
        { DB: db },
      );
      for (const extraQuery of ['', `&q=${encodeURIComponent(policyTag)}`]) {
        const ids = await fetchListPostIds(extraQuery);
        assert.equal(ids.has(topLevelMemberPostId), true);
        assert.equal(ids.has(replyToListMemberId), false);
        assert.equal(ids.has(replyToFollowedId), true);
        assert.equal(ids.has(replyToUnfollowedId), false);
      }

      // Verify zero extra D1 round trips: user_lists query runs inside the initial session batch
      const trace: ListQueryTrace = {
        roundTrips: 0,
        batchCalls: 0,
        queries: [],
      };
      const tracedRes = await app.request(
        `/api/posts?listId=${encodeURIComponent(listId)}&limit=10`,
        { headers: { Cookie: ownerCookie } },
        { DB: createTracingD1(db, trace) },
      );
      assert.equal(tracedRes.status, 200);
      const listSelectQueries = trace.queries.filter((q) =>
        q.sql.includes('FROM user_lists WHERE id = ?'),
      );
      assert.equal(listSelectQueries.length, 1);
      assert.match(listSelectQueries[0].sql, /replies_policy/);
    } finally {
      if (listId) {
        await app.request(
          `/api/lists/${listId}`,
          { method: 'DELETE', headers: { Cookie: ownerCookie } },
          { DB: db },
        );
      }
      const cleanupPostIds = [
        parentInListId,
        parentFollowedId,
        parentUnfollowedId,
        replyToListMemberId,
        replyToFollowedId,
        replyToUnfollowedId,
        topLevelMemberPostId,
      ];
      const ph = cleanupPostIds.map(() => '?').join(',');
      await db.batch([
        db
          .prepare(`DELETE FROM post_tags WHERE post_id IN (${ph})`)
          .bind(...cleanupPostIds),
        db
          .prepare(`DELETE FROM posts WHERE id IN (${ph})`)
          .bind(...cleanupPostIds),
        db
          .prepare(
            'DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?',
          )
          .bind(ownerId, followedOutsiderId),
        db
          .prepare('DELETE FROM sessions WHERE user_id = ?')
          .bind(followedOutsiderId),
        db.prepare('DELETE FROM users WHERE id = ?').bind(followedOutsiderId),
      ]);
    }
  });

  it('gates exclusive list subquery via getSessionUserForFeed has_exclusive_lists across no-list, disabled-list, enabled-list, and following filter toggle combinations', async () => {
    const gateTag = `exgate_${runId}`;
    const postMemberOrigId = `p_exgate_orig_${runId}`;
    const postOutsiderRepostedId = `p_exgate_repost_${runId}`;
    let listId = '';

    const runTracedFollowing = async (query = '') => {
      const trace: ListQueryTrace = {
        roundTrips: 0,
        batchCalls: 0,
        queries: [],
      };
      const res = await app.request(
        `/api/posts?sort=following&limit=50${query}`,
        { headers: { Cookie: ownerCookie } },
        { DB: createTracingD1(db, trace) },
      );
      assert.equal(res.status, 200);
      const data = (await res.json()) as { posts: Array<{ id: string }> };
      const sessionQuery = trace.queries.find((q) =>
        q.sql.includes('has_exclusive_lists'),
      );
      const followingQuery = trace.queries.find((q) =>
        q.sql.includes('WITH following_events AS'),
      );
      assert.ok(
        sessionQuery,
        'Expected session query to select has_exclusive_lists',
      );
      assert.ok(
        followingQuery,
        'Expected following feed query with following_events CTE',
      );
      const planRes = await db
        .prepare(`EXPLAIN QUERY PLAN ${followingQuery.sql}`)
        .bind(...followingQuery.params)
        .all<{ detail: string }>();
      const planText = (planRes.results ?? []).map((r) => r.detail).join('\n');
      return {
        postIds: new Set(data.posts.map((p) => p.id)),
        sessionQuery,
        followingQuery,
        planText,
      };
    };

    try {
      await seedPost(db, {
        id: postMemberOrigId,
        authorId: memberAId,
        content: `Gate test original ${gateTag}`,
        tags: [gateTag],
        createdAt: '2026-12-23T10:00:00.000Z',
      });
      await seedPost(db, {
        id: postOutsiderRepostedId,
        authorId: outsiderId,
        content: `Gate test reposted ${gateTag}`,
        tags: [gateTag],
        createdAt: '2026-12-23T09:00:00.000Z',
      });
      await db
        .prepare(
          'INSERT OR REPLACE INTO post_reposts (user_id, post_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(memberAId, postOutsiderRepostedId, '2026-12-23T11:00:00.000Z')
        .run();

      // 1. User has NO exclusive lists -> pruned SQL & EQP for bounded and unbounded CTEs
      const noListBounded = await runTracedFollowing();
      assert.equal(noListBounded.postIds.has(postMemberOrigId), true);
      assert.equal(noListBounded.postIds.has(postOutsiderRepostedId), true);
      assert.doesNotMatch(
        noListBounded.followingQuery.sql,
        /\buser_lists\b|\buser_list_members\b/,
      );
      assert.doesNotMatch(
        noListBounded.planText,
        /user_lists|user_list_members|idx_user_lists_owner_exclusive/,
      );

      // Verify session query EXPLAIN QUERY PLAN hits covering index idx_user_lists_owner_exclusive
      const sessionPlanRes = await db
        .prepare(`EXPLAIN QUERY PLAN ${noListBounded.sessionQuery.sql}`)
        .bind(...noListBounded.sessionQuery.params)
        .all<{ detail: string }>();
      const sessionPlanText = (sessionPlanRes.results ?? [])
        .map((r) => r.detail)
        .join('\n');
      assert.match(
        sessionPlanText,
        /SEARCH ul USING COVERING INDEX idx_user_lists_owner_exclusive \(owner_id=\? AND is_exclusive=\?\)/,
      );

      const noListUnbounded = await runTracedFollowing(
        `&q=${encodeURIComponent(gateTag)}`,
      );
      assert.equal(noListUnbounded.postIds.has(postMemberOrigId), true);
      assert.equal(noListUnbounded.postIds.has(postOutsiderRepostedId), true);
      assert.doesNotMatch(
        noListUnbounded.followingQuery.sql,
        /\buser_lists\b|\buser_list_members\b/,
      );
      assert.doesNotMatch(
        noListUnbounded.planText,
        /user_lists|user_list_members|idx_user_lists_owner_exclusive/,
      );

      // 2. User has a non-exclusive list (is_exclusive = 0) -> still takes pruned path
      const createRes = await app.request(
        '/api/lists',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
          body: JSON.stringify({ name: '非独占门控列表', isExclusive: false }),
        },
        { DB: db },
      );
      assert.equal(createRes.status, 201);
      listId = ((await createRes.json()) as { list: { id: string } }).list.id;

      const addMemberRes = await app.request(
        `/api/lists/${listId}/members`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
          body: JSON.stringify({ userId: memberAId }),
        },
        { DB: db },
      );
      assert.equal(addMemberRes.status, 200);

      for (const extra of ['', `&q=${encodeURIComponent(gateTag)}`]) {
        const disabledResult = await runTracedFollowing(extra);
        assert.equal(disabledResult.postIds.has(postMemberOrigId), true);
        assert.equal(disabledResult.postIds.has(postOutsiderRepostedId), true);
        assert.doesNotMatch(
          disabledResult.followingQuery.sql,
          /\buser_lists\b|\buser_list_members\b/,
        );
        assert.doesNotMatch(
          disabledResult.planText,
          /user_lists|user_list_members|idx_user_lists_owner_exclusive/,
        );
      }

      // 3. Enable is_exclusive = 1 -> subquery injected and member posts/reposts excluded
      const enableRes = await app.request(
        `/api/lists/${listId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
          body: JSON.stringify({ isExclusive: true }),
        },
        { DB: db },
      );
      assert.equal(enableRes.status, 200);

      for (const extra of ['', `&q=${encodeURIComponent(gateTag)}`]) {
        const enabledResult = await runTracedFollowing(extra);
        assert.equal(enabledResult.postIds.has(postMemberOrigId), false);
        assert.equal(enabledResult.postIds.has(postOutsiderRepostedId), false);
        assert.match(enabledResult.followingQuery.sql, /\buser_lists\b/);
        assert.match(enabledResult.followingQuery.sql, /\buser_list_members\b/);
        assert.match(enabledResult.planText, /idx_user_lists_owner_exclusive/);
      }

      // 4. Verify binding alignment across following_hide_reposts / replies / quotes toggles
      for (const toggleState of [
        { hideReposts: 1, hideReplies: 1, hideQuotes: 1 },
        { hideReposts: 0, hideReplies: 1, hideQuotes: 1 },
      ]) {
        await db
          .prepare(
            `UPDATE users
                SET following_hide_reposts = ?,
                    following_hide_replies = ?,
                    following_hide_quotes = ?
              WHERE id = ?`,
          )
          .bind(
            toggleState.hideReposts,
            toggleState.hideReplies,
            toggleState.hideQuotes,
            ownerId,
          )
          .run();

        for (const extra of ['', `&q=${encodeURIComponent(gateTag)}`]) {
          const withExclusive = await runTracedFollowing(extra);
          assert.equal(withExclusive.postIds.has(postMemberOrigId), false);
          assert.equal(
            withExclusive.postIds.has(postOutsiderRepostedId),
            false,
          );
          assert.match(withExclusive.followingQuery.sql, /\buser_lists\b/);
        }
      }

      // 5. Disable is_exclusive back to 0 -> immediately returns to pruned path with toggles active
      const disableAgainRes = await app.request(
        `/api/lists/${listId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
          body: JSON.stringify({ isExclusive: false }),
        },
        { DB: db },
      );
      assert.equal(disableAgainRes.status, 200);

      for (const extra of ['', `&q=${encodeURIComponent(gateTag)}`]) {
        const rePruned = await runTracedFollowing(extra);
        assert.equal(rePruned.postIds.has(postMemberOrigId), true);
        assert.equal(rePruned.postIds.has(postOutsiderRepostedId), true);
        assert.doesNotMatch(
          rePruned.followingQuery.sql,
          /\buser_lists\b|\buser_list_members\b/,
        );
        assert.doesNotMatch(
          rePruned.planText,
          /user_lists|user_list_members|idx_user_lists_owner_exclusive/,
        );
      }
    } finally {
      await db
        .prepare(
          `UPDATE users
              SET following_hide_reposts = 0,
                  following_hide_replies = 0,
                  following_hide_quotes = 0
            WHERE id = ?`,
        )
        .bind(ownerId)
        .run();
      if (listId) {
        await app.request(
          `/api/lists/${listId}`,
          { method: 'DELETE', headers: { Cookie: ownerCookie } },
          { DB: db },
        );
      }
      await db.batch([
        db
          .prepare('DELETE FROM post_reposts WHERE user_id = ? AND post_id = ?')
          .bind(memberAId, postOutsiderRepostedId),
        db
          .prepare('DELETE FROM post_tags WHERE post_id IN (?, ?)')
          .bind(postMemberOrigId, postOutsiderRepostedId),
        db
          .prepare('DELETE FROM posts WHERE id IN (?, ?)')
          .bind(postMemberOrigId, postOutsiderRepostedId),
      ]);
    }
  });

  it('batches member validation and count refresh to keep POST/DELETE member round-trips within <= 4 and <= 3', async () => {
    const createRes = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: ownerCookie,
        },
        body: JSON.stringify({ name: `成员批处理_${runId}` }),
      },
      { DB: db },
    );
    assert.equal(createRes.status, 201);
    const listId = ((await createRes.json()) as { list: { id: string } }).list
      .id;

    const newTrace = (): ListQueryTrace => ({
      roundTrips: 0,
      batchCalls: 0,
      queries: [],
    });

    try {
      // 1. Add new member: <= 4 round-trips (session + getOwnedList + batched validation + batched write&count)
      const addTrace = newTrace();
      const addRes = await app.request(
        `/api/lists/${listId}/members`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: ownerCookie,
          },
          body: JSON.stringify({ userId: memberAId }),
        },
        { DB: createTracingD1(db, addTrace) },
      );
      assert.equal(addRes.status, 200);
      const addData = (await addRes.json()) as {
        ok: boolean;
        added: boolean;
        membersCount: number;
      };
      assert.equal(addData.ok, true);
      assert.equal(addData.added, true);
      assert.equal(addData.membersCount, 1);
      assert.ok(
        addTrace.roundTrips <= 4,
        `Expected <= 4 D1 round-trips for POST /api/lists/:id/members, got ${addTrace.roundTrips}`,
      );
      assert.ok(
        addTrace.batchCalls >= 2,
        `Expected >= 2 batched D1 calls (validation + write/count), got ${addTrace.batchCalls}`,
      );

      // 2. Duplicate member: 200 added=false in <= 3 round-trips
      const dupTrace = newTrace();
      const dupRes = await app.request(
        `/api/lists/${listId}/members`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: ownerCookie,
          },
          body: JSON.stringify({ userId: memberAId }),
        },
        { DB: createTracingD1(db, dupTrace) },
      );
      assert.equal(dupRes.status, 200);
      const dupData = (await dupRes.json()) as {
        ok: boolean;
        added: boolean;
        membersCount: number;
      };
      assert.equal(dupData.added, false);
      assert.equal(dupData.membersCount, 1);
      assert.ok(
        dupTrace.roundTrips <= 3,
        `Expected <= 3 D1 round-trips for duplicate POST /api/lists/:id/members, got ${dupTrace.roundTrips}`,
      );

      // 3. Blocked user: 403 in <= 3 round-trips
      const blkTrace = newTrace();
      const blkRes = await app.request(
        `/api/lists/${listId}/members`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: ownerCookie,
          },
          body: JSON.stringify({ userId: blockedId }),
        },
        { DB: createTracingD1(db, blkTrace) },
      );
      assert.equal(blkRes.status, 403);
      assert.equal(
        ((await blkRes.json()) as { error: string }).error,
        '无法将已拉黑或拉黑您的用户加入列表',
      );
      assert.ok(
        blkTrace.roundTrips <= 3,
        `Expected <= 3 D1 round-trips for blocked POST /api/lists/:id/members, got ${blkTrace.roundTrips}`,
      );

      // 4. Non-existent user: 404 in <= 3 round-trips
      const missingTrace = newTrace();
      const missingRes = await app.request(
        `/api/lists/${listId}/members`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: ownerCookie,
          },
          body: JSON.stringify({ userId: 'nonexistent-user-id-xyz' }),
        },
        { DB: createTracingD1(db, missingTrace) },
      );
      assert.equal(missingRes.status, 404);
      assert.equal(
        ((await missingRes.json()) as { error: string }).error,
        '目标用户不存在',
      );
      assert.ok(
        missingTrace.roundTrips <= 3,
        `Expected <= 3 D1 round-trips for 404 POST /api/lists/:id/members, got ${missingTrace.roundTrips}`,
      );

      // 5. Remove existing member: <= 3 round-trips (session + getOwnedList + batched delete&update&count)
      const delTrace = newTrace();
      const delRes = await app.request(
        `/api/lists/${listId}/members/${memberAId}`,
        {
          method: 'DELETE',
          headers: { Cookie: ownerCookie },
        },
        { DB: createTracingD1(db, delTrace) },
      );
      assert.equal(delRes.status, 200);
      const delData = (await delRes.json()) as {
        ok: boolean;
        removed: boolean;
        membersCount: number;
      };
      assert.equal(delData.ok, true);
      assert.equal(delData.removed, true);
      assert.equal(delData.membersCount, 0);
      assert.ok(
        delTrace.roundTrips <= 3,
        `Expected <= 3 D1 round-trips for DELETE /api/lists/:id/members/:userId, got ${delTrace.roundTrips}`,
      );
      assert.equal(delTrace.batchCalls, 1);

      // 6. Remove non-member: removed=false, membersCount=0, <= 3 round-trips
      const delMissTrace = newTrace();
      const delMissRes = await app.request(
        `/api/lists/${listId}/members/${memberAId}`,
        {
          method: 'DELETE',
          headers: { Cookie: ownerCookie },
        },
        { DB: createTracingD1(db, delMissTrace) },
      );
      assert.equal(delMissRes.status, 200);
      const delMissData = (await delMissRes.json()) as {
        ok: boolean;
        removed: boolean;
        membersCount: number;
      };
      assert.equal(delMissData.removed, false);
      assert.equal(delMissData.membersCount, 0);
      assert.ok(
        delMissTrace.roundTrips <= 3,
        `Expected <= 3 D1 round-trips for idempotent DELETE /api/lists/:id/members/:userId, got ${delMissTrace.roundTrips}`,
      );
    } finally {
      await app.request(
        `/api/lists/${listId}`,
        { method: 'DELETE', headers: { Cookie: ownerCookie } },
        { DB: db },
      );
    }
  });
});
