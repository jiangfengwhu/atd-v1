import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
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
    init?: RequestInit & { cookie?: string },
  ): Promise<Response> {
    const headers = new Headers(init?.headers);
    if (init?.cookie) {
      headers.set('Cookie', init.cookie);
    }
    if (init?.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const { cookie: _c, ...rest } = init ?? {};
    return Promise.resolve(
      app.fetch(
        new Request(`http://localhost${urlPath}`, { ...rest, headers }),
        { DB: db } as AppEnv['Bindings'],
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
});
