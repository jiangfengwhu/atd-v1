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
import { listRoutes } from '../src/routes/lists';
import {
  MAX_MEMBERS_PER_STARTER_PACK,
  MAX_STARTER_PACKS_PER_USER,
  starterPackRoutes,
} from '../src/routes/starter-packs';
import type { AppEnv } from '../src/types';

interface CapturedQuery {
  sql: string;
  params: unknown[];
  rowCount: number;
  rowsRead?: number;
}

interface CapturedRoundTrip {
  kind: 'first' | 'all' | 'run' | 'batch';
  statementCount: number;
  sqls: string[];
}

function createQueryCapturingDb(db: D1Database): {
  db: D1Database;
  queries: CapturedQuery[];
  roundTrips: CapturedRoundTrip[];
} {
  const queries: CapturedQuery[] = [];
  const roundTrips: CapturedRoundTrip[] = [];
  const wrapped = new Proxy(db, {
    get(target, prop, receiver) {
      if (prop === 'prepare') {
        return (sql: string) => {
          const stmt = target.prepare(sql);
          let boundParams: unknown[] = [];
          const wrapStmt = (rawStmt: ReturnType<D1Database['prepare']>) =>
            new Proxy(rawStmt, {
              get(stmtTarget, stmtProp, stmtReceiver) {
                if (stmtProp === '__rawStmt') return stmtTarget;
                if (stmtProp === '__sql') return sql;
                if (stmtProp === '__params') return boundParams;
                if (stmtProp === 'bind') {
                  return (...params: unknown[]) => {
                    boundParams = params;
                    return wrapStmt(stmtTarget.bind(...params));
                  };
                }
                if (stmtProp === 'all') {
                  return async <T = Record<string, unknown>>() => {
                    const res = await stmtTarget.all<T>();
                    roundTrips.push({
                      kind: 'all',
                      statementCount: 1,
                      sqls: [sql],
                    });
                    queries.push({
                      sql,
                      params: boundParams,
                      rowCount: (res.results ?? []).length,
                      rowsRead: Number(res.meta?.rows_read ?? 0),
                    });
                    return res;
                  };
                }
                if (stmtProp === 'first') {
                  return async <T = unknown>(colName?: string) => {
                    const res =
                      colName !== undefined
                        ? await stmtTarget.first<T>(colName)
                        : await stmtTarget.first<T>();
                    roundTrips.push({
                      kind: 'first',
                      statementCount: 1,
                      sqls: [sql],
                    });
                    queries.push({
                      sql,
                      params: boundParams,
                      rowCount: res === null ? 0 : 1,
                    });
                    return res;
                  };
                }
                if (stmtProp === 'run') {
                  return async () => {
                    const res = await stmtTarget.run();
                    roundTrips.push({
                      kind: 'run',
                      statementCount: 1,
                      sqls: [sql],
                    });
                    queries.push({
                      sql,
                      params: boundParams,
                      rowCount: 0,
                      rowsRead: Number(res.meta?.rows_read ?? 0),
                    });
                    return res;
                  };
                }
                const val = Reflect.get(stmtTarget, stmtProp, stmtReceiver);
                return typeof val === 'function' ? val.bind(stmtTarget) : val;
              },
            });
          return wrapStmt(stmt);
        };
      }
      if (prop === 'batch') {
        return async <T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
          const metaList = statements.map((s) => {
            const wrappedStmt = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
              __params?: unknown[];
            };
            return {
              raw: wrappedStmt.__rawStmt ?? s,
              sql: wrappedStmt.__sql ?? '',
              params: wrappedStmt.__params ?? [],
            };
          });
          const results = await target.batch<T>(metaList.map((m) => m.raw));
          roundTrips.push({
            kind: 'batch',
            statementCount: metaList.length,
            sqls: metaList.map((m) => m.sql),
          });
          for (let i = 0; i < metaList.length; i += 1) {
            const res = results[i];
            queries.push({
              sql: metaList[i].sql,
              params: metaList[i].params,
              rowCount: (res?.results ?? []).length,
              rowsRead: Number(res?.meta?.rows_read ?? 0),
            });
          }
          return results;
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
  return { db: wrapped, queries, roundTrips };
}

async function explainQueryPlan(
  db: D1Database,
  sql: string,
  params: unknown[],
): Promise<string[]> {
  const res = await db
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .bind(...params)
    .all<{ detail: string }>();
  return (res.results ?? []).map((r) => String(r.detail));
}

function createTestApp() {
  const app = new Hono<AppEnv>();
  app.route('/api/starter-packs', starterPackRoutes);
  app.route('/api/lists', listRoutes);
  return app;
}

async function seedUser(
  db: D1Database,
  opts: {
    id: string;
    email: string;
    nickname: string;
    bio?: string;
    isPrivate?: boolean;
    status?: string;
  },
) {
  const nowIso = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, is_private, status, followers_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      )
      .bind(
        opts.id,
        opts.email,
        opts.nickname,
        opts.nickname.toLowerCase(),
        `seed-${opts.id}`,
        opts.isPrivate ? 1 : 0,
        opts.status ?? 'active',
        nowIso,
        nowIso,
      ),
    db
      .prepare(
        `INSERT INTO user_profiles (user_id, bio, avatar_url, updated_at)
         VALUES (?, ?, '', ?)`,
      )
      .bind(opts.id, opts.bio ?? '', nowIso),
  ]);
}

async function createSessionCookie(
  db: D1Database,
  userId: string,
): Promise<string> {
  const rawToken = `tok_${crypto.randomUUID()}`;
  const tokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
  await db
    .prepare(
      `INSERT INTO sessions (id, user_id, token_hash, created_at, expires_at, last_active_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(crypto.randomUUID(), userId, tokenHash, nowIso, expiresAt, nowIso)
    .run();
  return `${USER_SESSION_COOKIE}=${rawToken}`;
}

describe('User Starter Packs API (/api/starter-packs)', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy>> | null = null;
  let db: D1Database;
  const app = createTestApp();
  const runPrefix = `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const createdUserIds: string[] = [];

  const uid = (name: string) => {
    const id = `${runPrefix}_${name}`;
    if (!createdUserIds.includes(id)) createdUserIds.push(id);
    return id;
  };

  before(async () => {
    proxy = await getPlatformProxy({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    db = (proxy.env as { DB: D1Database }).DB;
  });

  after(async () => {
    try {
      if (db && createdUserIds.length > 0) {
        for (const id of createdUserIds) {
          await db.batch([
            db
              .prepare(
                'DELETE FROM starter_pack_members WHERE member_user_id = ? OR pack_id IN (SELECT id FROM starter_packs WHERE owner_id = ?)',
              )
              .bind(id, id),
            db.prepare('DELETE FROM starter_packs WHERE owner_id = ?').bind(id),
            db
              .prepare(
                'DELETE FROM user_list_members WHERE member_user_id = ? OR list_id IN (SELECT id FROM user_lists WHERE owner_id = ?)',
              )
              .bind(id, id),
            db.prepare('DELETE FROM user_lists WHERE owner_id = ?').bind(id),
            db
              .prepare(
                'DELETE FROM user_follows WHERE follower_id = ? OR following_id = ?',
              )
              .bind(id, id),
            db
              .prepare(
                'DELETE FROM follow_requests WHERE requester_id = ? OR target_id = ?',
              )
              .bind(id, id),
            db
              .prepare(
                'DELETE FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?',
              )
              .bind(id, id),
            db
              .prepare(
                'DELETE FROM notifications WHERE recipient_id = ? OR actor_id = ?',
              )
              .bind(id, id),
            db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
            db.prepare('DELETE FROM user_profiles WHERE user_id = ?').bind(id),
            db.prepare('DELETE FROM users WHERE id = ?').bind(id),
          ]);
        }
      }
    } finally {
      await proxy?.dispose();
    }
  });

  function req(
    urlPath: string,
    init?: RequestInit & { cookie?: string; customDb?: D1Database },
  ): Promise<Response> {
    const headers = new Headers(init?.headers);
    if (init?.cookie) {
      headers.set('Cookie', init.cookie);
    }
    if (init?.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const { cookie: _c, customDb, ...rest } = init ?? {};
    return Promise.resolve(
      app.fetch(
        new Request(`http://localhost${urlPath}`, { ...rest, headers }),
        { DB: customDb ?? db } as AppEnv['Bindings'],
      ),
    );
  }

  it('supports CRUD, member add/remove, public detail without sensitive info, and complete isolation from private user_lists', async () => {
    const creatorId = uid('creator1');
    const memberAId = uid('memberA');
    const memberBId = uid('memberB');
    const otherUserId = uid('other1');

    await seedUser(db, {
      id: creatorId,
      email: `${creatorId}@secret.example.com`,
      nickname: '策展人一号',
      bio: '前端与全栈创作者',
    });
    await seedUser(db, {
      id: memberAId,
      email: `${memberAId}@secret.example.com`,
      nickname: '开源作者甲',
      bio: '写 Rust 与 TypeScript',
    });
    await seedUser(db, {
      id: memberBId,
      email: `${memberBId}@secret.example.com`,
      nickname: '设计师乙',
      bio: '关注交互与动效',
    });
    await seedUser(db, {
      id: otherUserId,
      email: `${otherUserId}@secret.example.com`,
      nickname: '路人丙',
    });

    const creatorCookie = await createSessionCookie(db, creatorId);
    const otherCookie = await createSessionCookie(db, otherUserId);

    // Create a private user_list for creator to verify total isolation
    const privListRes = await req('/api/lists', {
      method: 'POST',
      cookie: creatorCookie,
      body: JSON.stringify({ name: '我的私密观察名单', description: '不公开' }),
    });
    assert.equal(privListRes.status, 201);

    // Validation: empty title rejected
    const badTitleRes = await req('/api/starter-packs', {
      method: 'POST',
      cookie: creatorCookie,
      body: JSON.stringify({ title: '   ' }),
    });
    assert.equal(badTitleRes.status, 400);

    // Create starter pack with initial memberA
    const createRes = await req('/api/starter-packs', {
      method: 'POST',
      cookie: creatorCookie,
      body: JSON.stringify({
        title: '独立开发者关注包',
        description: '精选值得关注的社区独立开发者',
        memberUserIds: [memberAId],
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      pack: {
        id: string;
        title: string;
        membersCount: number;
        isOwner: boolean;
      };
      members: Array<{ id: string }>;
    };
    assert.equal(created.pack.title, '独立开发者关注包');
    assert.equal(created.pack.membersCount, 1);
    assert.equal(created.pack.isOwner, true);
    assert.deepEqual(
      created.members.map((m) => m.id),
      [memberAId],
    );

    const packId = created.pack.id;

    // Public list by userId returns only starter packs, NEVER private user_lists
    const listRes = await req(`/api/starter-packs?userId=${creatorId}`);
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as {
      packs: Array<{ id: string; title: string }>;
    };
    assert.equal(listJson.packs.length, 1);
    assert.equal(listJson.packs[0].id, packId);
    assert.ok(!JSON.stringify(listJson).includes('我的私密观察名单'));

    // Add memberB via POST /:id/members
    const addRes = await req(`/api/starter-packs/${packId}/members`, {
      method: 'POST',
      cookie: creatorCookie,
      body: JSON.stringify({ userId: memberBId }),
    });
    assert.equal(addRes.status, 201);
    const addJson = (await addRes.json()) as {
      ok: boolean;
      added: boolean;
      membersCount: number;
    };
    assert.equal(addJson.added, true);
    assert.equal(addJson.membersCount, 2);

    // Non-owner cannot edit or delete
    const forbidPatch = await req(`/api/starter-packs/${packId}`, {
      method: 'PATCH',
      cookie: otherCookie,
      body: JSON.stringify({ title: '篡改标题' }),
    });
    assert.equal(forbidPatch.status, 403);

    const forbidDelete = await req(`/api/starter-packs/${packId}`, {
      method: 'DELETE',
      cookie: otherCookie,
    });
    assert.equal(forbidDelete.status, 403);

    // Anonymous guest can read public detail and NO email is exposed
    const guestDetailRes = await req(`/api/starter-packs/${packId}`);
    assert.equal(guestDetailRes.status, 200);
    const guestText = await guestDetailRes.text();
    assert.ok(!guestText.includes('@secret.example.com'));
    const guestDetail = JSON.parse(guestText) as {
      pack: { title: string; isOwner: boolean; membersCount: number };
      members: Array<{ id: string; nickname: string }>;
    };
    assert.equal(guestDetail.pack.isOwner, false);
    assert.equal(guestDetail.pack.membersCount, 2);
    assert.equal(guestDetail.members.length, 2);

    // Owner updates title/description
    const patchRes = await req(`/api/starter-packs/${packId}`, {
      method: 'PATCH',
      cookie: creatorCookie,
      body: JSON.stringify({
        title: '独立开发者精选包 v2',
        description: '更新后的简介',
      }),
    });
    assert.equal(patchRes.status, 200);
    const patched = (await patchRes.json()) as {
      pack: { title: string; description: string };
    };
    assert.equal(patched.pack.title, '独立开发者精选包 v2');
    assert.equal(patched.pack.description, '更新后的简介');

    // Remove memberA
    const rmRes = await req(
      `/api/starter-packs/${packId}/members/${memberAId}`,
      {
        method: 'DELETE',
        cookie: creatorCookie,
      },
    );
    assert.equal(rmRes.status, 200);
    const rmJson = (await rmRes.json()) as {
      removed: boolean;
      membersCount: number;
    };
    assert.equal(rmJson.removed, true);
    assert.equal(rmJson.membersCount, 1);

    // Delete pack
    const delRes = await req(`/api/starter-packs/${packId}`, {
      method: 'DELETE',
      cookie: creatorCookie,
    });
    assert.equal(delRes.status, 200);

    const afterDelRes = await req(`/api/starter-packs/${packId}`);
    assert.equal(afterDelRes.status, 404);
  });

  it('enforces block guards on member addition and filters blocked members for visitors', async () => {
    const ownerId = uid('blk_owner');
    const okMemberId = uid('blk_ok');
    const ownerBlockedId = uid('blk_by_owner');
    const viewerId = uid('blk_viewer');
    const viewerBlockedId = uid('blk_by_viewer');

    await Promise.all([
      seedUser(db, {
        id: ownerId,
        email: `${ownerId}@example.com`,
        nickname: '包主',
      }),
      seedUser(db, {
        id: okMemberId,
        email: `${okMemberId}@example.com`,
        nickname: '正常成员',
      }),
      seedUser(db, {
        id: ownerBlockedId,
        email: `${ownerBlockedId}@example.com`,
        nickname: '被包主拉黑',
      }),
      seedUser(db, {
        id: viewerId,
        email: `${viewerId}@example.com`,
        nickname: '访客用户',
      }),
      seedUser(db, {
        id: viewerBlockedId,
        email: `${viewerBlockedId}@example.com`,
        nickname: '被访客拉黑',
      }),
    ]);

    const nowIso = new Date().toISOString();
    await db.batch([
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(ownerId, ownerBlockedId, nowIso),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(viewerId, viewerBlockedId, nowIso),
    ]);

    const ownerCookie = await createSessionCookie(db, ownerId);
    const viewerCookie = await createSessionCookie(db, viewerId);

    // Cannot create pack with blocked user
    const createBlockedRes = await req('/api/starter-packs', {
      method: 'POST',
      cookie: ownerCookie,
      body: JSON.stringify({
        title: '拉黑测试包',
        memberUserIds: [ownerBlockedId],
      }),
    });
    assert.equal(createBlockedRes.status, 403);

    // Create pack with okMember and viewerBlocked
    const createRes = await req('/api/starter-packs', {
      method: 'POST',
      cookie: ownerCookie,
      body: JSON.stringify({
        title: '访客过滤测试包',
        memberUserIds: [okMemberId, viewerBlockedId],
      }),
    });
    assert.equal(createRes.status, 201);
    const { pack } = (await createRes.json()) as { pack: { id: string } };

    // Cannot add blocked user via POST /:id/members
    const addBlockedRes = await req(`/api/starter-packs/${pack.id}/members`, {
      method: 'POST',
      cookie: ownerCookie,
      body: JSON.stringify({ userId: ownerBlockedId }),
    });
    assert.equal(addBlockedRes.status, 403);

    // Visitor sees okMemberId but NOT viewerBlockedId
    const viewerDetailRes = await req(`/api/starter-packs/${pack.id}`, {
      cookie: viewerCookie,
    });
    assert.equal(viewerDetailRes.status, 200);
    const viewerDetail = (await viewerDetailRes.json()) as {
      pack: { membersCount: number };
      members: Array<{ id: string }>;
    };
    assert.deepEqual(
      viewerDetail.members.map((m) => m.id),
      [okMemberId],
    );
    assert.equal(viewerDetail.pack.membersCount, 1);
  });

  it('executes follow-all with batch semantics (public follow, private request, already following, self, blocked)', async () => {
    const ownerId = uid('fa_owner');
    const followerId = uid('fa_follower');
    const pubNewId = uid('fa_pub_new');
    const pubAlreadyId = uid('fa_pub_already');
    const privTargetId = uid('fa_priv');
    const blockedTargetId = uid('fa_blocked');

    await Promise.all([
      seedUser(db, {
        id: ownerId,
        email: `${ownerId}@example.com`,
        nickname: '关注包作者',
      }),
      seedUser(db, {
        id: followerId,
        email: `${followerId}@example.com`,
        nickname: '一键关注访客',
      }),
      seedUser(db, {
        id: pubNewId,
        email: `${pubNewId}@example.com`,
        nickname: '公开创作者',
      }),
      seedUser(db, {
        id: pubAlreadyId,
        email: `${pubAlreadyId}@example.com`,
        nickname: '已关注创作者',
      }),
      seedUser(db, {
        id: privTargetId,
        email: `${privTargetId}@example.com`,
        nickname: '私密创作者',
        isPrivate: true,
      }),
      seedUser(db, {
        id: blockedTargetId,
        email: `${blockedTargetId}@example.com`,
        nickname: '拉黑创作者',
      }),
    ]);

    const nowIso = new Date().toISOString();
    await db.batch([
      db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(followerId, pubAlreadyId, nowIso),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(blockedTargetId, followerId, nowIso),
    ]);

    const ownerCookie = await createSessionCookie(db, ownerId);
    const followerCookie = await createSessionCookie(db, followerId);

    const createRes = await req('/api/starter-packs', {
      method: 'POST',
      cookie: ownerCookie,
      body: JSON.stringify({
        title: '批量关注测试包',
        memberUserIds: [
          followerId,
          pubNewId,
          pubAlreadyId,
          privTargetId,
          blockedTargetId,
        ],
      }),
    });
    assert.equal(createRes.status, 201);
    const { pack } = (await createRes.json()) as { pack: { id: string } };

    // Guest cannot call follow-all
    const unauthRes = await req(`/api/starter-packs/${pack.id}/follow-all`, {
      method: 'POST',
    });
    assert.equal(unauthRes.status, 401);

    // Authenticated follower executes follow-all
    const followAllRes = await req(`/api/starter-packs/${pack.id}/follow-all`, {
      method: 'POST',
      cookie: followerCookie,
    });
    assert.equal(followAllRes.status, 200);
    const result = (await followAllRes.json()) as {
      ok: boolean;
      packId: string;
      followedCount: number;
      followedUserIds: string[];
      requestedCount: number;
      requestedUserIds: string[];
      alreadyFollowingCount: number;
      alreadyFollowingUserIds: string[];
      skippedCount: number;
      skippedUserIds: string[];
    };

    assert.equal(result.ok, true);
    assert.equal(result.packId, pack.id);
    assert.equal(result.followedCount, 1);
    assert.deepEqual(result.followedUserIds, [pubNewId]);
    assert.equal(result.requestedCount, 1);
    assert.deepEqual(result.requestedUserIds, [privTargetId]);
    assert.equal(result.alreadyFollowingCount, 1);
    assert.deepEqual(result.alreadyFollowingUserIds, [pubAlreadyId]);
    assert.equal(result.skippedCount, 2);
    assert.deepEqual(
      new Set(result.skippedUserIds),
      new Set([followerId, blockedTargetId]),
    );

    // Verify followers_count incremented for pubNewId
    const pubNewRow = await db
      .prepare('SELECT followers_count FROM users WHERE id = ?')
      .bind(pubNewId)
      .first<{ followers_count: number }>();
    assert.equal(Number(pubNewRow?.followers_count ?? 0), 1);
  });

  it('enforces max 20 starter packs per user and max 50 members per pack', async () => {
    const ownerId = uid('limit_owner');
    await seedUser(db, {
      id: ownerId,
      email: `${ownerId}@example.com`,
      nickname: '上限测试用户',
    });
    const ownerCookie = await createSessionCookie(db, ownerId);

    // Seed 20 starter packs directly
    const nowIso = new Date().toISOString();
    const inserts = [];
    for (let i = 0; i < MAX_STARTER_PACKS_PER_USER; i += 1) {
      inserts.push(
        db
          .prepare(
            'INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
          )
          .bind(
            `${runPrefix}_lim_${i}`,
            ownerId,
            `关注包 ${i + 1}`,
            '',
            nowIso,
            nowIso,
          ),
      );
    }
    await db.batch(inserts);

    // 21st pack must be rejected
    const overPackRes = await req('/api/starter-packs', {
      method: 'POST',
      cookie: ownerCookie,
      body: JSON.stringify({ title: '第21个关注包' }),
    });
    assert.equal(overPackRes.status, 400);

    // 51 member IDs on PATCH must be rejected
    const tooManyIds = Array.from(
      { length: MAX_MEMBERS_PER_STARTER_PACK + 1 },
      (_, idx) => `fake_member_${idx}`,
    );
    const overMembersRes = await req(`/api/starter-packs/${runPrefix}_lim_0`, {
      method: 'PATCH',
      cookie: ownerCookie,
      body: JSON.stringify({ memberUserIds: tooManyIds }),
    });
    assert.equal(overMembersRes.status, 400);
  });

  it('uses CROSS JOIN and SQL-level ROW_NUMBER() Top-5 truncation in GET /api/starter-packs with indexed EXPLAIN QUERY PLAN (anonymous & authenticated)', async () => {
    const ownerId = uid('qp_owner');
    const viewerId = uid('qp_viewer');
    const memberIds = Array.from({ length: 12 }, (_, idx) =>
      uid(`qp_member_${String(idx).padStart(2, '0')}`),
    );

    await Promise.all([
      seedUser(db, {
        id: ownerId,
        email: `${ownerId}@example.com`,
        nickname: '计划验证作者',
      }),
      seedUser(db, {
        id: viewerId,
        email: `${viewerId}@example.com`,
        nickname: '计划验证访客',
      }),
      ...memberIds.map((id, idx) =>
        seedUser(db, {
          id,
          email: `${id}@example.com`,
          nickname: `计划成员_${idx}`,
        }),
      ),
    ]);

    const viewerCookie = await createSessionCookie(db, viewerId);
    const nowIso = new Date().toISOString();
    const packIds = Array.from(
      { length: 4 },
      (_, i) => `${runPrefix}_qpp_${i}`,
    );

    const seedStmts = [];
    for (let p = 0; p < packIds.length; p += 1) {
      const ts = new Date(Date.now() + p * 1000).toISOString();
      seedStmts.push(
        db
          .prepare(
            'INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
          )
          .bind(packIds[p], ownerId, `性能包 ${p + 1}`, '', ts, ts),
      );
      for (let m = 0; m < memberIds.length; m += 1) {
        const addedAt = new Date(Date.now() + m * 100).toISOString();
        seedStmts.push(
          db
            .prepare(
              'INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES (?, ?, ?)',
            )
            .bind(packIds[p], memberIds[m], addedAt),
        );
      }
    }
    await db.batch(seedStmts);

    // 1. Unauthenticated request: capture executed SQL & check EXPLAIN QUERY PLAN + cache headers
    const anonCapture = createQueryCapturingDb(db);
    const anonRes = await req(`/api/starter-packs?userId=${ownerId}`, {
      customDb: anonCapture.db,
    });
    assert.equal(anonRes.status, 200);
    assert.equal(anonRes.headers.get('vary'), 'Cookie');
    assert.equal(
      anonRes.headers.get('cache-control'),
      'public, max-age=30, stale-while-revalidate=60',
    );
    const anonJson = (await anonRes.json()) as {
      packs: Array<{
        id: string;
        membersCount: number;
        previewMembers: Array<{ id: string }>;
      }>;
      total: number;
      maxPacksPerUser: number;
    };
    assert.equal(anonJson.total, packIds.length);
    assert.equal(anonJson.maxPacksPerUser, MAX_STARTER_PACKS_PER_USER);
    for (const pack of anonJson.packs) {
      assert.equal(pack.membersCount, memberIds.length);
      assert.equal(pack.previewMembers.length, 5);
    }

    const anonMainQuery = anonCapture.queries.find((q) =>
      q.sql.includes('FROM starter_packs sp'),
    );
    const anonPreviewQuery = anonCapture.queries.find((q) =>
      q.sql.includes('WITH ranked_members AS'),
    );
    assert.ok(anonMainQuery, 'expected main starter_packs query');
    assert.ok(anonPreviewQuery, 'expected CTE preview query');
    assert.equal(
      anonPreviewQuery.rowCount,
      packIds.length * 5,
      'SQL layer must truncate preview rows to at most 5 per pack',
    );

    const anonMainPlan = await explainQueryPlan(
      db,
      anonMainQuery.sql,
      anonMainQuery.params,
    );
    const anonMainPlanText = anonMainPlan.join('\n');
    assert.ok(
      !anonMainPlanText.includes('idx_users_status'),
      `main query must not invert to idx_users_status:\n${anonMainPlanText}`,
    );

    const anonPreviewPlan = await explainQueryPlan(
      db,
      anonPreviewQuery.sql,
      anonPreviewQuery.params,
    );
    const anonPreviewPlanText = anonPreviewPlan.join('\n');
    assert.ok(
      anonPreviewPlanText.includes('idx_starter_pack_members_pack_added'),
      `anonymous preview query must drive from idx_starter_pack_members_pack_added:\n${anonPreviewPlanText}`,
    );
    assert.ok(
      !anonPreviewPlanText.includes('idx_users_status'),
      `anonymous preview query must not scan idx_users_status:\n${anonPreviewPlanText}`,
    );
    assert.ok(
      anonPreviewPlanText.includes(
        'SEARCH u USING INDEX sqlite_autoindex_users_1',
      ),
      `anonymous preview query must look up users by PK:\n${anonPreviewPlanText}`,
    );

    // 2. Authenticated request: capture executed SQL & check EXPLAIN QUERY PLAN + cache headers
    const authCapture = createQueryCapturingDb(db);
    const authRes = await req(`/api/starter-packs?userId=${ownerId}`, {
      cookie: viewerCookie,
      customDb: authCapture.db,
    });
    assert.equal(authRes.status, 200);
    assert.equal(authRes.headers.get('vary'), 'Cookie');
    assert.equal(authRes.headers.get('cache-control'), 'private, no-store');

    const authPreviewQuery = authCapture.queries.find((q) =>
      q.sql.includes('WITH ranked_members AS'),
    );
    assert.ok(authPreviewQuery, 'expected authenticated CTE preview query');
    assert.equal(authPreviewQuery.rowCount, packIds.length * 5);

    const authPreviewPlan = await explainQueryPlan(
      db,
      authPreviewQuery.sql,
      authPreviewQuery.params,
    );
    const authPreviewPlanText = authPreviewPlan.join('\n');
    assert.ok(
      authPreviewPlanText.includes('idx_starter_pack_members_pack_added'),
      `authenticated preview query must drive from idx_starter_pack_members_pack_added:\n${authPreviewPlanText}`,
    );
    assert.ok(
      !authPreviewPlanText.includes('idx_users_status'),
      `authenticated preview query must not scan idx_users_status:\n${authPreviewPlanText}`,
    );
    assert.ok(
      !authPreviewPlanText.includes('MULTI-INDEX OR'),
      `authenticated preview query must split user_blocks OR into two NOT EXISTS:\n${authPreviewPlanText}`,
    );
    const blockCoveringLookups = authPreviewPlan.filter(
      (line) =>
        line.includes('SEARCH ub USING COVERING INDEX') &&
        (line.includes('sqlite_autoindex_user_blocks_1') ||
          line.includes('idx_user_blocks_blocked')),
    );
    assert.equal(
      blockCoveringLookups.length,
      2,
      `authenticated preview query must execute 2 covering-index lookups on user_blocks:\n${authPreviewPlanText}`,
    );

    // 3. Compare returned row count & timing between legacy query and optimized query
    const placeholders = packIds.map(() => '?').join(', ');
    const legacySql = `SELECT spm.pack_id, u.id, u.nickname, u.avatar_seed,
                              COALESCE(up.avatar_url, '') AS avatar_url
                       FROM starter_pack_members spm
                       JOIN users u ON u.id = spm.member_user_id AND u.status = 'active'
                       LEFT JOIN user_profiles up ON up.user_id = u.id
                       WHERE spm.pack_id IN (${placeholders})
                         AND NOT EXISTS (
                           SELECT 1 FROM user_blocks ub
                           WHERE (ub.blocker_id = ? AND ub.blocked_id = u.id)
                              OR (ub.blocker_id = u.id AND ub.blocked_id = ?)
                         )
                       ORDER BY spm.added_at ASC, u.id ASC`;
    const legacyStart = performance.now();
    const legacyRes = await db
      .prepare(legacySql)
      .bind(...packIds, viewerId, viewerId)
      .all();
    const legacyMs = performance.now() - legacyStart;
    const legacyRows = (legacyRes.results ?? []).length;

    const optStart = performance.now();
    const optRes = await db
      .prepare(authPreviewQuery.sql)
      .bind(...authPreviewQuery.params)
      .all();
    const optMs = performance.now() - optStart;
    const optRows = (optRes.results ?? []).length;

    console.info(
      `[starter-packs preview benchmark] packs=${packIds.length} membersPerPack=${memberIds.length} legacyRows=${legacyRows} (${legacyMs.toFixed(2)}ms) vs optimizedRows=${optRows} (${optMs.toFixed(2)}ms) now=${nowIso}`,
    );
    assert.equal(legacyRows, packIds.length * memberIds.length);
    assert.equal(optRows, packIds.length * 5);
    assert.ok(optRows < legacyRows);
  });

  it('handles >5 members, inactive members, bidirectional block backfill, empty visible previews, and deterministic u.id ASC tie-breaking', async () => {
    const ownerId = uid('edge_owner');
    const viewerId = uid('edge_viewer');

    // Pack 1 members: 8 total
    // pos 0: active (m1)
    // pos 1: inactive/suspended (m2) -> excluded for everyone & excluded from membersCount
    // pos 2: blocked by viewer (m3) -> excluded for viewer, visible to anonymous
    // pos 3: blocked viewer (m4) -> excluded for viewer, visible to anonymous
    // pos 4: active (m5)
    // pos 5: active (m6)
    // pos 6: active (m7)
    // pos 7: active (m8)
    const m1 = uid('edge_m1');
    const m2Inactive = uid('edge_m2_inactive');
    const m3BlockedByViewer = uid('edge_m3_blk_by_v');
    const m4BlockedViewer = uid('edge_m4_blk_v');
    const m5 = uid('edge_m5');
    const m6 = uid('edge_m6');
    const m7 = uid('edge_m7');
    const m8 = uid('edge_m8');

    // Pack 2 members: 6 active members with IDENTICAL added_at to verify deterministic u.id ASC tie-breaking
    const tieIds = ['f', 'b', 'd', 'a', 'e', 'c'].map((ch) =>
      uid(`edge_tie_${ch}`),
    );
    const sortedTieIds = [...tieIds].sort();

    // Pack 3 members: only inactive + blocked members -> viewer sees previewMembers: []
    const onlyBlockedId = uid('edge_only_blk');
    const onlyInactiveId = uid('edge_only_inact');

    await Promise.all([
      seedUser(db, {
        id: ownerId,
        email: `${ownerId}@example.com`,
        nickname: '边界测试作者',
      }),
      seedUser(db, {
        id: viewerId,
        email: `${viewerId}@example.com`,
        nickname: '边界测试访客',
      }),
      seedUser(db, { id: m1, email: `${m1}@example.com`, nickname: '成员1' }),
      seedUser(db, {
        id: m2Inactive,
        email: `${m2Inactive}@example.com`,
        nickname: '停用成员2',
        status: 'suspended',
      }),
      seedUser(db, {
        id: m3BlockedByViewer,
        email: `${m3BlockedByViewer}@example.com`,
        nickname: '被访客拉黑3',
      }),
      seedUser(db, {
        id: m4BlockedViewer,
        email: `${m4BlockedViewer}@example.com`,
        nickname: '拉黑访客4',
      }),
      seedUser(db, { id: m5, email: `${m5}@example.com`, nickname: '成员5' }),
      seedUser(db, { id: m6, email: `${m6}@example.com`, nickname: '成员6' }),
      seedUser(db, { id: m7, email: `${m7}@example.com`, nickname: '成员7' }),
      seedUser(db, { id: m8, email: `${m8}@example.com`, nickname: '成员8' }),
      ...tieIds.map((id) =>
        seedUser(db, {
          id,
          email: `${id}@example.com`,
          nickname: `同刻_${id}`,
        }),
      ),
      seedUser(db, {
        id: onlyBlockedId,
        email: `${onlyBlockedId}@example.com`,
        nickname: '全拉黑成员',
      }),
      seedUser(db, {
        id: onlyInactiveId,
        email: `${onlyInactiveId}@example.com`,
        nickname: '全停用成员',
        status: 'suspended',
      }),
    ]);

    const nowIso = new Date().toISOString();
    await db.batch([
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(viewerId, m3BlockedByViewer, nowIso),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(m4BlockedViewer, viewerId, nowIso),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(viewerId, onlyBlockedId, nowIso),
    ]);

    const pack1Id = `${runPrefix}_edge_p1`;
    const pack2Id = `${runPrefix}_edge_p2`;
    const pack3Id = `${runPrefix}_edge_p3`;
    const baseMs = Date.now();
    const sameAddedAt = new Date(baseMs).toISOString();

    await db.batch([
      db
        .prepare(
          'INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(
          pack1Id,
          ownerId,
          '顺延补齐测试包',
          '',
          new Date(baseMs + 3000).toISOString(),
          new Date(baseMs + 3000).toISOString(),
        ),
      db
        .prepare(
          'INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(
          pack2Id,
          ownerId,
          '同时间戳稳定排序包',
          '',
          new Date(baseMs + 2000).toISOString(),
          new Date(baseMs + 2000).toISOString(),
        ),
      db
        .prepare(
          'INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(
          pack3Id,
          ownerId,
          '空可见预览包',
          '',
          new Date(baseMs + 1000).toISOString(),
          new Date(baseMs + 1000).toISOString(),
        ),
      ...[
        m1,
        m2Inactive,
        m3BlockedByViewer,
        m4BlockedViewer,
        m5,
        m6,
        m7,
        m8,
      ].map((memberId, idx) =>
        db
          .prepare(
            'INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES (?, ?, ?)',
          )
          .bind(pack1Id, memberId, new Date(baseMs + idx * 100).toISOString()),
      ),
      ...tieIds.map((memberId) =>
        db
          .prepare(
            'INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES (?, ?, ?)',
          )
          .bind(pack2Id, memberId, sameAddedAt),
      ),
      db
        .prepare(
          'INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(pack3Id, onlyBlockedId, sameAddedAt),
      db
        .prepare(
          'INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(pack3Id, onlyInactiveId, sameAddedAt),
    ]);

    const viewerCookie = await createSessionCookie(db, viewerId);

    // Authenticated viewer: blocked members excluded BEFORE ROW_NUMBER(), backfilling m7 and m8
    const authRes = await req(`/api/starter-packs?userId=${ownerId}`, {
      cookie: viewerCookie,
    });
    assert.equal(authRes.status, 200);
    const authJson = (await authRes.json()) as {
      packs: Array<{
        id: string;
        membersCount: number;
        previewMembers: Array<{ id: string }>;
      }>;
    };
    const authById = new Map(authJson.packs.map((p) => [p.id, p]));

    const authP1 = authById.get(pack1Id);
    assert.ok(authP1);
    assert.equal(
      authP1.membersCount,
      7,
      'membersCount counts active members (excluding suspended m2) unchanged from baseline semantics',
    );
    assert.deepEqual(
      authP1.previewMembers.map((m) => m.id),
      [m1, m5, m6, m7, m8],
      'bidirectional blocks & inactive members must be filtered before Top-5 ranking so m7 and m8 backfill',
    );

    const authP2 = authById.get(pack2Id);
    assert.ok(authP2);
    assert.equal(authP2.membersCount, 6);
    assert.deepEqual(
      authP2.previewMembers.map((m) => m.id),
      sortedTieIds.slice(0, 5),
      'identical added_at must deterministically sort by u.id ASC',
    );

    const authP3 = authById.get(pack3Id);
    assert.ok(authP3);
    assert.equal(authP3.membersCount, 1);
    assert.deepEqual(
      authP3.previewMembers,
      [],
      'pack with all members blocked or inactive returns empty previewMembers',
    );

    // Anonymous guest: sees m3 & m4 (no viewer blocks), still excludes suspended m2
    const anonRes = await req(`/api/starter-packs?userId=${ownerId}`);
    assert.equal(anonRes.status, 200);
    const anonJson = (await anonRes.json()) as {
      packs: Array<{
        id: string;
        membersCount: number;
        previewMembers: Array<{ id: string }>;
      }>;
    };
    const anonById = new Map(anonJson.packs.map((p) => [p.id, p]));
    const anonP1 = anonById.get(pack1Id);
    assert.ok(anonP1);
    assert.equal(anonP1.membersCount, 7);
    assert.deepEqual(
      anonP1.previewMembers.map((m) => m.id),
      [m1, m3BlockedByViewer, m4BlockedViewer, m5, m6],
    );
  });

  it('serves anonymous paginated GET /api/starter-packs/directory filtering private/inactive creators and 0-member packs', async () => {
    const pubOwnerId = uid('dir_pub_owner');
    const privOwnerId = uid('dir_priv_owner');
    const member1Id = uid('dir_member_1');
    const member2Id = uid('dir_member_2');

    await Promise.all([
      seedUser(db, {
        id: pubOwnerId,
        email: `${pubOwnerId}@example.com`,
        nickname: '广场公开策展人',
      }),
      seedUser(db, {
        id: privOwnerId,
        email: `${privOwnerId}@example.com`,
        nickname: '广场私密策展人',
        isPrivate: true,
      }),
      seedUser(db, {
        id: member1Id,
        email: `${member1Id}@example.com`,
        nickname: '广场成员甲',
      }),
      seedUser(db, {
        id: member2Id,
        email: `${member2Id}@example.com`,
        nickname: '广场成员乙',
      }),
    ]);

    const futureBase = Date.now() + 3_600_000;
    const t1 = new Date(futureBase + 1000).toISOString();
    const t2 = new Date(futureBase + 2000).toISOString();
    const t3 = new Date(futureBase + 3000).toISOString();
    const t4 = new Date(futureBase + 4000).toISOString();

    const validPackA = `${runPrefix}_dir_a`;
    const validPackB = `${runPrefix}_dir_b`;
    const emptyPack = `${runPrefix}_dir_empty`;
    const privOwnerPack = `${runPrefix}_dir_priv`;

    await db.batch([
      db
        .prepare(
          'INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(validPackA, pubOwnerId, '广场测试包A', 'desc A', t1, t1),
      db
        .prepare(
          'INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(validPackB, pubOwnerId, '广场测试包B', 'desc B', t2, t2),
      db
        .prepare(
          'INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(emptyPack, pubOwnerId, '广场零成员包', 'empty', t3, t3),
      db
        .prepare(
          'INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(privOwnerPack, privOwnerId, '广场私密作者包', 'priv', t4, t4),
      db
        .prepare(
          'INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(validPackA, member1Id, t1),
      db
        .prepare(
          'INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(validPackB, member1Id, t2),
      db
        .prepare(
          'INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(validPackB, member2Id, t2),
      db
        .prepare(
          'INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(privOwnerPack, member1Id, t4),
    ]);

    const res1 = await req('/api/starter-packs/directory?page=1&limit=1');
    assert.equal(res1.status, 200);
    assert.equal(res1.headers.get('vary'), 'Cookie');
    assert.equal(
      res1.headers.get('cache-control'),
      'public, max-age=30, stale-while-revalidate=60',
    );
    const json1 = (await res1.json()) as {
      packs: Array<{
        id: string;
        membersCount: number;
        previewMembers: Array<{ id: string }>;
      }>;
      pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
        hasPrev: boolean;
        hasNext: boolean;
      };
    };
    assert.equal(json1.pagination.page, 1);
    assert.equal(json1.pagination.limit, 1);
    assert.ok(json1.pagination.total >= 2);
    assert.equal(json1.pagination.hasPrev, false);
    assert.equal(json1.pagination.hasNext, true);
    assert.equal(json1.packs[0].id, validPackB);
    assert.equal(json1.packs[0].membersCount, 2);
    assert.equal(json1.packs[0].previewMembers.length, 2);

    const res2 = await req('/api/starter-packs/directory?page=2&limit=1');
    assert.equal(res2.status, 200);
    const json2 = (await res2.json()) as {
      packs: Array<{ id: string }>;
      pagination: {
        page: number;
        hasPrev: boolean;
      };
    };
    assert.equal(json2.pagination.page, 2);
    assert.equal(json2.pagination.hasPrev, true);
    assert.equal(json2.packs[0].id, validPackA);

    const resAll = await req('/api/starter-packs/directory?page=1&limit=36');
    assert.equal(resAll.status, 200);
    const allIds = (
      (await resAll.json()) as { packs: Array<{ id: string }> }
    ).packs.map((p) => p.id);
    assert.ok(allIds.includes(validPackA));
    assert.ok(allIds.includes(validPackB));
    assert.ok(!allIds.includes(emptyPack));
    assert.ok(!allIds.includes(privOwnerPack));
  });

  it('EXPLAIN QUERY PLAN: GET /api/starter-packs/directory uses idx_starter_packs_updated_created_id with CROSS JOIN users and zero temp B-tree sort', async () => {
    const idxRow = await db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_starter_packs_updated_created_id'`,
      )
      .first<{ name: string }>();
    assert.equal(
      idxRow?.name,
      'idx_starter_packs_updated_created_id',
      'Migration 0100 index idx_starter_packs_updated_created_id must exist',
    );

    const viewerId = uid('eqp_dir_viewer');
    await seedUser(db, {
      id: viewerId,
      email: `${viewerId}@example.com`,
      nickname: 'EQP目录观察者',
    });
    const viewerCookie = await createSessionCookie(db, viewerId);

    // 1. Anonymous directory request
    const anonCapture = createQueryCapturingDb(db);
    const anonRes = await app.fetch(
      new Request(
        'https://community.example.com/api/starter-packs/directory?page=1&limit=12',
      ),
      { DB: anonCapture.db } as AppEnv['Bindings'],
    );
    assert.equal(anonRes.status, 200);

    const anonCountQuery = anonCapture.queries.find(
      (q) =>
        q.sql.includes('COUNT(*) AS cnt') &&
        q.sql.includes('FROM starter_packs sp'),
    );
    const anonListQuery = anonCapture.queries.find(
      (q) =>
        q.sql.includes('FROM starter_packs sp') &&
        q.sql.includes(
          'ORDER BY sp.updated_at DESC, sp.created_at DESC, sp.id DESC',
        ),
    );
    assert.ok(anonCountQuery, 'Expected directory count query to be captured');
    assert.ok(anonListQuery, 'Expected directory list query to be captured');
    assert.ok(
      anonListQuery.sql.includes('CROSS JOIN users u ON u.id = sp.owner_id'),
      'Expected directory list query to use CROSS JOIN users u',
    );
    assert.ok(
      anonCountQuery.sql.includes('CROSS JOIN users u ON u.id = sp.owner_id'),
      'Expected directory count query to use CROSS JOIN users u',
    );

    const anonListPlan = await explainQueryPlan(
      db,
      anonListQuery.sql,
      anonListQuery.params,
    );
    const anonListPlanText = anonListPlan.join(' | ');
    assert.ok(
      anonListPlanText.includes(
        'SCAN sp USING INDEX idx_starter_packs_updated_created_id',
      ),
      `Expected directory list EQP to scan idx_starter_packs_updated_created_id, got: ${anonListPlanText}`,
    );
    assert.ok(
      anonListPlanText.includes(
        'SEARCH u USING INDEX sqlite_autoindex_users_1 (id=?)',
      ),
      `Expected directory list EQP to search u by PK, got: ${anonListPlanText}`,
    );
    assert.ok(
      !anonListPlanText.includes('idx_users_status'),
      `Expected directory list EQP not to use idx_users_status, got: ${anonListPlanText}`,
    );
    assert.ok(
      !anonListPlanText.includes('USE TEMP B-TREE FOR ORDER BY'),
      `Expected directory list EQP not to use temp B-tree for ORDER BY, got: ${anonListPlanText}`,
    );

    const anonCountPlan = await explainQueryPlan(
      db,
      anonCountQuery.sql,
      anonCountQuery.params,
    );
    const anonCountPlanText = anonCountPlan.join(' | ');
    assert.ok(
      anonCountPlanText.includes(
        'SEARCH u USING INDEX sqlite_autoindex_users_1 (id=?)',
      ),
      `Expected directory count EQP to search u by PK, got: ${anonCountPlanText}`,
    );
    assert.ok(
      !anonCountPlanText.includes('idx_users_status'),
      `Expected directory count EQP not to use idx_users_status, got: ${anonCountPlanText}`,
    );

    // 2. Authenticated directory request (with bidirectional user_blocks filters)
    const authCapture = createQueryCapturingDb(db);
    const authRes = await app.fetch(
      new Request(
        'https://community.example.com/api/starter-packs/directory?page=1&limit=12',
        { headers: { Cookie: viewerCookie } },
      ),
      { DB: authCapture.db } as AppEnv['Bindings'],
    );
    assert.equal(authRes.status, 200);
    assert.equal(authRes.headers.get('cache-control'), 'private, no-store');

    const authListQuery = authCapture.queries.find(
      (q) =>
        q.sql.includes('FROM starter_packs sp') &&
        q.sql.includes(
          'ORDER BY sp.updated_at DESC, sp.created_at DESC, sp.id DESC',
        ),
    );
    assert.ok(
      authListQuery,
      'Expected authenticated directory list query to be captured',
    );
    const authListPlan = await explainQueryPlan(
      db,
      authListQuery.sql,
      authListQuery.params,
    );
    const authListPlanText = authListPlan.join(' | ');
    assert.ok(
      authListPlanText.includes(
        'SCAN sp USING INDEX idx_starter_packs_updated_created_id',
      ),
      `Expected authenticated directory list EQP to scan idx_starter_packs_updated_created_id, got: ${authListPlanText}`,
    );
    assert.ok(
      authListPlanText.includes(
        'SEARCH u USING INDEX sqlite_autoindex_users_1 (id=?)',
      ),
      `Expected authenticated directory list EQP to search u by PK, got: ${authListPlanText}`,
    );
    assert.ok(
      !authListPlanText.includes('idx_users_status'),
      `Expected authenticated directory list EQP not to use idx_users_status, got: ${authListPlanText}`,
    );
    assert.ok(
      !authListPlanText.includes('USE TEMP B-TREE FOR ORDER BY'),
      `Expected authenticated directory list EQP not to use temp B-tree for ORDER BY, got: ${authListPlanText}`,
    );
  });

  it('benchmark: bounds directory list rows_read and latency with 1,000+ active users and 50+ starter packs', async () => {
    const benchPrefix = `${runPrefix}_bench`;
    const activeUserCount = 1050;
    const starterPackCount = 60;
    const baseMs = Date.now() + 7_200_000;

    try {
      // Seed 1,050 active users in chunks
      const userChunkSize = 150;
      for (let start = 0; start < activeUserCount; start += userChunkSize) {
        const stmts: D1PreparedStatement[] = [];
        const end = Math.min(activeUserCount, start + userChunkSize);
        for (let i = start; i < end; i += 1) {
          const userId = `${benchPrefix}_u_${i}`;
          const iso = new Date(baseMs + i * 1000).toISOString();
          stmts.push(
            db
              .prepare(
                `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, is_private, status, followers_count, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, 0, 'active', 0, ?, ?)`,
              )
              .bind(
                userId,
                `${userId}@example.com`,
                `BenchUser${i}`,
                `benchuser${i}`,
                `seed-${userId}`,
                iso,
                iso,
              ),
          );
        }
        await db.batch(stmts);
      }

      // Seed 60 starter packs (each with 1 active member)
      const packStmts: D1PreparedStatement[] = [];
      for (let i = 0; i < starterPackCount; i += 1) {
        const packId = `${benchPrefix}_p_${i}`;
        const ownerId = `${benchPrefix}_u_${i}`;
        const memberId = `${benchPrefix}_u_${(i + 1) % activeUserCount}`;
        const iso = new Date(baseMs + 2_000_000 + i * 1000).toISOString();
        packStmts.push(
          db
            .prepare(
              `INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?)`,
            )
            .bind(packId, ownerId, `Bench Pack ${i}`, `desc ${i}`, iso, iso),
        );
        packStmts.push(
          db
            .prepare(
              `INSERT INTO starter_pack_members (pack_id, member_user_id, added_at)
               VALUES (?, ?, ?)`,
            )
            .bind(packId, memberId, iso),
        );
      }
      await db.batch(packStmts);

      // Legacy plan (pre-optimization: driving from users via idx_users_status + temp B-tree sort)
      const legacySql = `SELECT sp.id, sp.owner_id, sp.title, sp.description, sp.created_at, sp.updated_at,
                                u.nickname AS creator_nickname,
                                u.avatar_seed AS creator_avatar_seed,
                                COALESCE(up.avatar_url, '') AS creator_avatar_url,
                                COALESCE(up.bio, '') AS creator_bio,
                                CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS creator_is_official,
                                COALESCE(oa.badge_label, '') AS creator_official_badge,
                                (SELECT COUNT(*)
                                 FROM starter_pack_members spm
                                 CROSS JOIN users mu ON mu.id = spm.member_user_id AND mu.status = 'active'
                                 WHERE spm.pack_id = sp.id) AS members_count
                         FROM users u INDEXED BY idx_users_status
                         CROSS JOIN starter_packs sp ON sp.owner_id = u.id
                         LEFT JOIN user_profiles up ON up.user_id = u.id
                         LEFT JOIN official_accounts oa ON oa.user_id = u.id
                         WHERE u.status = 'active'
                           AND u.is_private = 0
                           AND EXISTS (
                             SELECT 1
                             FROM starter_pack_members spm
                             JOIN users mu ON mu.id = spm.member_user_id AND mu.status = 'active'
                             WHERE spm.pack_id = sp.id
                           )
                         ORDER BY sp.updated_at DESC, sp.created_at DESC, sp.id DESC
                         LIMIT ? OFFSET ?`;

      // Optimized plan (idx_starter_packs_updated_created_id + CROSS JOIN users u)
      const optimizedSql = `SELECT sp.id, sp.owner_id, sp.title, sp.description, sp.created_at, sp.updated_at,
                                   u.nickname AS creator_nickname,
                                   u.avatar_seed AS creator_avatar_seed,
                                   COALESCE(up.avatar_url, '') AS creator_avatar_url,
                                   COALESCE(up.bio, '') AS creator_bio,
                                   CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS creator_is_official,
                                   COALESCE(oa.badge_label, '') AS creator_official_badge,
                                   (SELECT COUNT(*)
                                    FROM starter_pack_members spm
                                    CROSS JOIN users mu ON mu.id = spm.member_user_id AND mu.status = 'active'
                                    WHERE spm.pack_id = sp.id) AS members_count
                            FROM starter_packs sp
                            CROSS JOIN users u ON u.id = sp.owner_id
                            LEFT JOIN user_profiles up ON up.user_id = u.id
                            LEFT JOIN official_accounts oa ON oa.user_id = u.id
                            WHERE u.status = 'active'
                              AND u.is_private = 0
                              AND EXISTS (
                                SELECT 1
                                FROM starter_pack_members spm
                                JOIN users mu ON mu.id = spm.member_user_id AND mu.status = 'active'
                                WHERE spm.pack_id = sp.id
                              )
                            ORDER BY sp.updated_at DESC, sp.created_at DESC, sp.id DESC
                            LIMIT ? OFFSET ?`;

      const legacyPlan = await explainQueryPlan(db, legacySql, [12, 0]);
      assert.ok(
        legacyPlan.join(' | ').includes('USE TEMP B-TREE FOR ORDER BY'),
        `Expected legacy plan to trigger temp B-tree sort, got: ${legacyPlan.join(' | ')}`,
      );

      const legacyStart = performance.now();
      const legacyRes = await db
        .prepare(legacySql)
        .bind(12, 0)
        .all<{ id: string }>();
      const legacyMs = performance.now() - legacyStart;
      const legacyRowsRead = Number(legacyRes.meta?.rows_read ?? 0);

      const optStart = performance.now();
      const optRes = await db
        .prepare(optimizedSql)
        .bind(12, 0)
        .all<{ id: string }>();
      const optMs = performance.now() - optStart;
      const optRowsRead = Number(optRes.meta?.rows_read ?? 0);

      console.log(
        `[starter-packs directory benchmark] users=${activeUserCount} packs=${starterPackCount} | legacy: rows_read=${legacyRowsRead} (${legacyMs.toFixed(2)}ms) -> optimized: rows_read=${optRowsRead} (${optMs.toFixed(2)}ms)`,
      );

      // Exact result parity
      assert.deepEqual(
        (optRes.results ?? []).map((r) => r.id),
        (legacyRes.results ?? []).map((r) => r.id),
      );
      assert.equal((optRes.results ?? []).length, 12);

      // Verify rows_read is bounded to O(LIMIT) and does not scale with 1,050 active users
      assert.ok(
        legacyRowsRead >= activeUserCount,
        `Expected legacy rows_read (${legacyRowsRead}) >= ${activeUserCount} active users`,
      );
      assert.ok(
        optRowsRead < legacyRowsRead * 0.2,
        `Expected optimized rows_read (${optRowsRead}) to be < 20% of legacy rows_read (${legacyRowsRead})`,
      );
      assert.ok(
        optRowsRead < 200,
        `Expected optimized rows_read (${optRowsRead}) to stay bounded for LIMIT 12`,
      );
    } finally {
      await db.batch([
        db
          .prepare('DELETE FROM starter_pack_members WHERE pack_id LIKE ?')
          .bind(`${benchPrefix}_%`),
        db
          .prepare('DELETE FROM starter_packs WHERE id LIKE ?')
          .bind(`${benchPrefix}_%`),
        db
          .prepare('DELETE FROM users WHERE id LIKE ?')
          .bind(`${benchPrefix}_%`),
      ]);
    }
  });

  it('batches D1 queries in POST/DELETE /:id/members and GET /:id while preserving semantics and avoiding full-pack scans', async () => {
    const ownerId = uid('batch_owner');
    const viewerId = uid('batch_viewer');
    const hiddenOwnerId = uid('batch_hidden_owner');
    const newMemberId = uid('batch_new_member');
    const inactiveBlockedId = uid('batch_inactive_blocked');
    const blockedUserId = uid('batch_blocked_user');
    const blockedAfterJoinId = uid('batch_blocked_after');
    const inactiveInPackId = uid('batch_inactive_in_pack');
    const extraUserId = uid('batch_extra_user');
    const fillMemberIds = Array.from({ length: 47 }, (_, idx) =>
      uid(`batch_fill_${String(idx).padStart(2, '0')}`),
    );

    await Promise.all([
      seedUser(db, {
        id: ownerId,
        email: `${ownerId}@example.com`,
        nickname: '批处理包主',
      }),
      seedUser(db, {
        id: viewerId,
        email: `${viewerId}@example.com`,
        nickname: '批处理访客',
      }),
      seedUser(db, {
        id: hiddenOwnerId,
        email: `${hiddenOwnerId}@example.com`,
        nickname: '未登录隐藏作者',
      }),
      seedUser(db, {
        id: newMemberId,
        email: `${newMemberId}@example.com`,
        nickname: '新成员',
        bio: '新成员简介',
      }),
      seedUser(db, {
        id: inactiveBlockedId,
        email: `${inactiveBlockedId}@example.com`,
        nickname: '停用且拉黑',
        status: 'suspended',
      }),
      seedUser(db, {
        id: blockedUserId,
        email: `${blockedUserId}@example.com`,
        nickname: '拉黑用户',
      }),
      seedUser(db, {
        id: blockedAfterJoinId,
        email: `${blockedAfterJoinId}@example.com`,
        nickname: '加入后拉黑',
      }),
      seedUser(db, {
        id: inactiveInPackId,
        email: `${inactiveInPackId}@example.com`,
        nickname: '包内停用成员',
        status: 'suspended',
      }),
      seedUser(db, {
        id: extraUserId,
        email: `${extraUserId}@example.com`,
        nickname: '超限候选人',
      }),
      ...fillMemberIds.map((id, idx) =>
        seedUser(db, {
          id,
          email: `${id}@example.com`,
          nickname: `填充成员_${idx}`,
        }),
      ),
    ]);

    const nowIso = new Date().toISOString();
    await db.batch([
      db
        .prepare('UPDATE users SET hide_from_logged_out = 1 WHERE id = ?')
        .bind(hiddenOwnerId),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(ownerId, inactiveBlockedId, nowIso),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(blockedUserId, ownerId, nowIso),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(ownerId, blockedAfterJoinId, nowIso),
    ]);

    const ownerCookie = await createSessionCookie(db, ownerId);
    const viewerCookie = await createSessionCookie(db, viewerId);

    const packId = `${runPrefix}_batch_pack`;
    const hiddenPackId = `${runPrefix}_batch_hidden_pack`;
    const baseMs = Date.now();
    await db.batch([
      db
        .prepare(
          'INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(
          packId,
          ownerId,
          '批处理回归包',
          '验证 D1 批处理',
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          'INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(
          hiddenPackId,
          hiddenOwnerId,
          '隐藏作者包',
          '仅登录后可见',
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          'INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(packId, blockedAfterJoinId, new Date(baseMs).toISOString()),
      db
        .prepare(
          'INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(packId, inactiveInPackId, new Date(baseMs + 10).toISOString()),
      db
        .prepare(
          'INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(hiddenPackId, newMemberId, nowIso),
      ...fillMemberIds
        .slice(0, 5)
        .map((memberId, idx) =>
          db
            .prepare(
              'INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES (?, ?, ?)',
            )
            .bind(
              packId,
              memberId,
              new Date(baseMs + 100 + idx * 10).toISOString(),
            ),
        ),
    ]);

    // 1. POST /:id/members (new member): 4 D1 round-trips, O(1) single-member readback, no full-pack scan
    const addCapture = createQueryCapturingDb(db);
    const addRes = await req(`/api/starter-packs/${packId}/members`, {
      method: 'POST',
      cookie: ownerCookie,
      customDb: addCapture.db,
      body: JSON.stringify({ userId: newMemberId }),
    });
    assert.equal(addRes.status, 201);
    const addJson = (await addRes.json()) as {
      ok: boolean;
      added: boolean;
      member: { id: string; nickname: string; bio: string; isSelf: boolean };
      membersCount: number;
    };
    assert.equal(addJson.ok, true);
    assert.equal(addJson.added, true);
    assert.equal(addJson.member.id, newMemberId);
    assert.equal(addJson.member.nickname, '新成员');
    assert.equal(addJson.member.bio, '新成员简介');
    assert.equal(addJson.member.isSelf, false);
    // 5 active fill members + 1 newly added = 6 (excludes inactiveInPackId & blockedAfterJoinId)
    assert.equal(addJson.membersCount, 6);
    assert.equal(
      addCapture.roundTrips.length,
      4,
      `POST /:id/members (new) must execute in 4 D1 round-trips, got ${addCapture.roundTrips.length}`,
    );
    assert.equal(
      addCapture.queries.some((q) =>
        q.sql.includes('ORDER BY spm.added_at ASC, u.id ASC'),
      ),
      false,
      'POST /:id/members must not execute full-pack fetchPackMembers scan',
    );
    const addSingleMemberQuery = addCapture.queries.find(
      (q) =>
        q.sql.includes('spm.member_user_id = ?') &&
        q.sql.includes('LIMIT 1') &&
        q.sql.includes('FROM starter_pack_members spm'),
    );
    assert.ok(
      addSingleMemberQuery,
      'expected O(1) single-member readback query',
    );
    assert.equal(addSingleMemberQuery.rowCount, 1);

    // 2. POST /:id/members (idempotent duplicate): 4 D1 round-trips, no full-pack scan
    const dupCapture = createQueryCapturingDb(db);
    const dupRes = await req(`/api/starter-packs/${packId}/members`, {
      method: 'POST',
      cookie: ownerCookie,
      customDb: dupCapture.db,
      body: JSON.stringify({ userId: newMemberId }),
    });
    assert.equal(dupRes.status, 200);
    const dupJson = (await dupRes.json()) as {
      ok: boolean;
      added: boolean;
      member: { id: string };
      membersCount: number;
    };
    assert.equal(dupJson.ok, true);
    assert.equal(dupJson.added, false);
    assert.equal(dupJson.member.id, newMemberId);
    assert.equal(dupJson.membersCount, 6);
    assert.equal(
      dupCapture.roundTrips.length,
      4,
      `POST /:id/members (duplicate) must execute in 4 D1 round-trips, got ${dupCapture.roundTrips.length}`,
    );
    assert.equal(
      dupCapture.queries.some((q) =>
        q.sql.includes('ORDER BY spm.added_at ASC, u.id ASC'),
      ),
      false,
      'duplicate POST /:id/members must not execute full-pack fetchPackMembers scan',
    );

    // 3. POST /:id/members (add self): skips user_blocks check in precheck batch, 4 round-trips
    const selfCapture = createQueryCapturingDb(db);
    const selfRes = await req(`/api/starter-packs/${packId}/members`, {
      method: 'POST',
      cookie: ownerCookie,
      customDb: selfCapture.db,
      body: JSON.stringify({ userId: ownerId }),
    });
    assert.equal(selfRes.status, 201);
    const selfJson = (await selfRes.json()) as {
      ok: boolean;
      added: boolean;
      member: { id: string; isSelf: boolean; isFollowing: boolean };
      membersCount: number;
    };
    assert.equal(selfJson.added, true);
    assert.equal(selfJson.member.id, ownerId);
    assert.equal(selfJson.member.isSelf, true);
    assert.equal(selfJson.member.isFollowing, false);
    assert.equal(selfJson.membersCount, 7);
    assert.equal(selfCapture.roundTrips.length, 4);
    const selfPrecheckBatch = selfCapture.roundTrips[2];
    assert.equal(selfPrecheckBatch.kind, 'batch');
    assert.equal(
      selfPrecheckBatch.statementCount,
      3,
      'self-add precheck batch must skip user_blocks statement',
    );
    assert.equal(
      selfPrecheckBatch.sqls.some((sql) => sql.includes('user_blocks')),
      false,
    );

    // 4. Error precedence: non-existent -> 404 (3 RTs), inactive+blocked -> 404 over 403
    const missingCapture = createQueryCapturingDb(db);
    const missingRes = await req(`/api/starter-packs/${packId}/members`, {
      method: 'POST',
      cookie: ownerCookie,
      customDb: missingCapture.db,
      body: JSON.stringify({ userId: `${runPrefix}_does_not_exist` }),
    });
    assert.equal(missingRes.status, 404);
    assert.equal(missingCapture.roundTrips.length, 3);

    const inactiveBlockedRes = await req(
      `/api/starter-packs/${packId}/members`,
      {
        method: 'POST',
        cookie: ownerCookie,
        body: JSON.stringify({ userId: inactiveBlockedId }),
      },
    );
    assert.equal(
      inactiveBlockedRes.status,
      404,
      'inactive user must return 404 before 403 block check',
    );

    // Fill pack to MAX_MEMBERS_PER_STARTER_PACK (50 total rows: currently 9 rows -> add 41 more)
    await db.batch(
      fillMemberIds
        .slice(5, 46)
        .map((memberId, idx) =>
          db
            .prepare(
              'INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES (?, ?, ?)',
            )
            .bind(
              packId,
              memberId,
              new Date(baseMs + 2000 + idx * 10).toISOString(),
            ),
        ),
    );

    // On a full 50-member pack: blocked user -> 403 (403 takes priority over 400 limit)
    const blockedFullRes = await req(`/api/starter-packs/${packId}/members`, {
      method: 'POST',
      cookie: ownerCookie,
      body: JSON.stringify({ userId: blockedUserId }),
    });
    assert.equal(
      blockedFullRes.status,
      403,
      'blocked user must return 403 before 400 max-members check',
    );

    // On a full 50-member pack: existing member -> 200 idempotent
    const fullDupRes = await req(`/api/starter-packs/${packId}/members`, {
      method: 'POST',
      cookie: ownerCookie,
      body: JSON.stringify({ userId: newMemberId }),
    });
    assert.equal(fullDupRes.status, 200);
    const fullDupJson = (await fullDupRes.json()) as {
      added: boolean;
      membersCount: number;
    };
    assert.equal(fullDupJson.added, false);
    assert.equal(fullDupJson.membersCount, 48);

    // On a full 50-member pack: new active non-blocked user -> 400 (3 RTs)
    const fullNewCapture = createQueryCapturingDb(db);
    const fullNewRes = await req(`/api/starter-packs/${packId}/members`, {
      method: 'POST',
      cookie: ownerCookie,
      customDb: fullNewCapture.db,
      body: JSON.stringify({ userId: extraUserId }),
    });
    assert.equal(fullNewRes.status, 400);
    assert.equal(fullNewCapture.roundTrips.length, 3);

    // 5. DELETE /:id/members/:userId: 3 D1 round-trips (auth + ownership + single batch of 3 statements)
    const delCapture = createQueryCapturingDb(db);
    const delRes = await req(
      `/api/starter-packs/${packId}/members/${newMemberId}`,
      {
        method: 'DELETE',
        cookie: ownerCookie,
        customDb: delCapture.db,
      },
    );
    assert.equal(delRes.status, 200);
    const delJson = (await delRes.json()) as {
      ok: boolean;
      removed: boolean;
      membersCount: number;
    };
    assert.equal(delJson.ok, true);
    assert.equal(delJson.removed, true);
    // 49 remaining rows - 1 inactiveInPackId = 48 active members
    assert.equal(delJson.membersCount, 48);
    assert.equal(
      delCapture.roundTrips.length,
      3,
      `DELETE /:id/members/:userId must execute in 3 D1 round-trips, got ${delCapture.roundTrips.length}`,
    );
    assert.equal(delCapture.roundTrips[2].kind, 'batch');
    assert.equal(delCapture.roundTrips[2].statementCount, 3);

    // Removing an absent member returns removed: false in 3 round-trips
    const delAbsentCapture = createQueryCapturingDb(db);
    const delAbsentRes = await req(
      `/api/starter-packs/${packId}/members/${newMemberId}`,
      {
        method: 'DELETE',
        cookie: ownerCookie,
        customDb: delAbsentCapture.db,
      },
    );
    assert.equal(delAbsentRes.status, 200);
    const delAbsentJson = (await delAbsentRes.json()) as {
      ok: boolean;
      removed: boolean;
      membersCount: number;
    };
    assert.equal(delAbsentJson.removed, false);
    assert.equal(delAbsentJson.membersCount, 48);
    assert.equal(delAbsentCapture.roundTrips.length, 3);

    // 6. GET /:id: single batch after auth (1 RT anonymous, 2 RT authenticated) & hide_from_logged_out 403
    const anonDetailCapture = createQueryCapturingDb(db);
    const anonDetailRes = await req(`/api/starter-packs/${packId}`, {
      customDb: anonDetailCapture.db,
    });
    assert.equal(anonDetailRes.status, 200);
    assert.equal(anonDetailRes.headers.get('vary'), 'Cookie');
    assert.equal(
      anonDetailRes.headers.get('cache-control'),
      'public, max-age=30, stale-while-revalidate=60',
    );
    assert.equal(
      anonDetailCapture.roundTrips.length,
      1,
      `anonymous GET /:id must execute in 1 D1 round-trip, got ${anonDetailCapture.roundTrips.length}`,
    );
    assert.equal(anonDetailCapture.roundTrips[0].kind, 'batch');
    assert.equal(anonDetailCapture.roundTrips[0].statementCount, 2);

    const authDetailCapture = createQueryCapturingDb(db);
    const authDetailRes = await req(`/api/starter-packs/${packId}`, {
      cookie: viewerCookie,
      customDb: authDetailCapture.db,
    });
    assert.equal(authDetailRes.status, 200);
    assert.equal(authDetailRes.headers.get('vary'), 'Cookie');
    assert.equal(
      authDetailRes.headers.get('cache-control'),
      'private, no-store',
    );
    assert.equal(
      authDetailCapture.roundTrips.length,
      2,
      `authenticated GET /:id must execute in 2 D1 round-trips, got ${authDetailCapture.roundTrips.length}`,
    );
    assert.equal(authDetailCapture.roundTrips[1].kind, 'batch');
    assert.equal(authDetailCapture.roundTrips[1].statementCount, 2);

    const notFoundCapture = createQueryCapturingDb(db);
    const notFoundRes = await req(
      `/api/starter-packs/${runPrefix}_missing_pack`,
      { customDb: notFoundCapture.db },
    );
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundCapture.roundTrips.length, 1);

    const hiddenAnonCapture = createQueryCapturingDb(db);
    const hiddenAnonRes = await req(`/api/starter-packs/${hiddenPackId}`, {
      customDb: hiddenAnonCapture.db,
    });
    assert.equal(hiddenAnonRes.status, 403);
    assert.equal(hiddenAnonRes.headers.get('vary'), 'Cookie');
    assert.equal(
      hiddenAnonRes.headers.get('cache-control'),
      'private, no-store',
    );
    const hiddenAnonBody = (await hiddenAnonRes.json()) as {
      error: string;
      requiresAuth: boolean;
      restrictedForLoggedOut: boolean;
      members?: unknown;
    };
    assert.equal(hiddenAnonBody.requiresAuth, true);
    assert.equal(hiddenAnonBody.restrictedForLoggedOut, true);
    assert.equal(hiddenAnonBody.members, undefined);
    assert.equal(hiddenAnonCapture.roundTrips.length, 1);

    const hiddenAuthCapture = createQueryCapturingDb(db);
    const hiddenAuthRes = await req(`/api/starter-packs/${hiddenPackId}`, {
      cookie: viewerCookie,
      customDb: hiddenAuthCapture.db,
    });
    assert.equal(hiddenAuthRes.status, 200);
    const hiddenAuthBody = (await hiddenAuthRes.json()) as {
      pack: { id: string; membersCount: number };
      members: Array<{ id: string }>;
    };
    assert.equal(hiddenAuthBody.pack.id, hiddenPackId);
    assert.equal(hiddenAuthBody.pack.membersCount, 1);
    assert.deepEqual(
      hiddenAuthBody.members.map((m) => m.id),
      [newMemberId],
    );
    assert.equal(hiddenAuthCapture.roundTrips.length, 2);
  });
});
