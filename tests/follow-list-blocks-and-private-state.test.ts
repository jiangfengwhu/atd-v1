import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/users', userRoutes);

interface FollowUserDto {
  id: string;
  nickname: string;
  isPrivate: boolean;
  isFollowing: boolean;
  followsYou: boolean;
  hasRequestedFollow: boolean;
}

interface FollowsResponse {
  type?: 'following' | 'followers';
  users: FollowUserDto[];
  total: number;
}

describe('Follow list bidirectional blocks and private follow-request state', () => {
  let disposeProxy: (() => Promise<void>) | undefined;
  let db: D1Database;

  const prefix = `flb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const viewerId = `${prefix}_viewer`;
  const hubId = `${prefix}_hub`;
  const blockedTargetId = `${prefix}_blocked_target`;
  const blockerTargetId = `${prefix}_blocker_target`;
  const privateUserId = `${prefix}_private`;
  const publicUserId = `${prefix}_public`;
  const blockedItemByViewerId = `${prefix}_blocked_by_viewer`;
  const blockerItemOfViewerId = `${prefix}_blocker_of_viewer`;
  const knownPrivateId = `${prefix}_known_private`;

  const viewerToken = `${prefix}_viewer_tok`;
  const privateToken = `${prefix}_private_tok`;
  const nowIso = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  const allUserIds = [
    viewerId,
    hubId,
    blockedTargetId,
    blockerTargetId,
    privateUserId,
    publicUserId,
    blockedItemByViewerId,
    blockerItemOfViewerId,
    knownPrivateId,
  ];

  async function req(
    pathname: string,
    options: { method?: string; token?: string } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    return app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: options.method ?? 'GET',
        headers,
      }),
      { DB: db } as AppEnv['Bindings'],
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const usersToInsert = [
      { id: viewerId, nick: 'Viewer', isPrivate: 0 },
      { id: hubId, nick: 'HubUser', isPrivate: 0 },
      { id: blockedTargetId, nick: 'BlockedTarget', isPrivate: 0 },
      { id: blockerTargetId, nick: 'BlockerTarget', isPrivate: 0 },
      { id: privateUserId, nick: 'PrivateUser', isPrivate: 1 },
      { id: publicUserId, nick: 'PublicUser', isPrivate: 0 },
      { id: blockedItemByViewerId, nick: 'BlockedItem', isPrivate: 0 },
      { id: blockerItemOfViewerId, nick: 'BlockerItem', isPrivate: 0 },
      { id: knownPrivateId, nick: 'KnownPrivate', isPrivate: 1 },
    ];

    for (const u of usersToInsert) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, is_private, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.com`,
          u.nick,
          u.nick.toLowerCase(),
          `seed_${u.id}`,
          u.isPrivate,
          nowIso,
          nowIso,
        )
        .run();
    }

    for (const [uid, tok] of [
      [viewerId, viewerToken],
      [privateUserId, privateToken],
    ] as const) {
      const tokenHash = await sha256Hex(tok);
      await db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(`sess_${uid}`, uid, tokenHash, futureExp, nowIso)
        .run();
    }

    // Hub follows 4 users (private, public, blockedByViewer, blockerOfViewer)
    // and all 4 follow Hub back.
    const hubPeers = [
      privateUserId,
      publicUserId,
      blockedItemByViewerId,
      blockerItemOfViewerId,
    ];
    for (const peerId of hubPeers) {
      await db
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?), (?, ?, ?)`,
        )
        .bind(hubId, peerId, nowIso, peerId, hubId, nowIso)
        .run();
    }

    // blockedTarget and blockerTarget each have followers/following that must not leak
    await db
      .prepare(
        `INSERT INTO user_follows (follower_id, following_id, created_at)
         VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?), (?, ?, ?)`,
      )
      .bind(
        blockedTargetId,
        publicUserId,
        nowIso,
        publicUserId,
        blockedTargetId,
        nowIso,
        blockerTargetId,
        publicUserId,
        nowIso,
        publicUserId,
        blockerTargetId,
        nowIso,
      )
      .run();

    // Known followers of hubId: viewer follows publicUserId and knownPrivateId;
    // both follow hubId.
    await db
      .prepare(
        `INSERT INTO user_follows (follower_id, following_id, created_at)
         VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?)`,
      )
      .bind(
        viewerId,
        publicUserId,
        nowIso,
        viewerId,
        knownPrivateId,
        nowIso,
        knownPrivateId,
        hubId,
        nowIso,
      )
      .run();

    // Bidirectional blocks involving viewer
    await db
      .prepare(
        `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
         VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?), (?, ?, ?)`,
      )
      .bind(
        viewerId,
        blockedTargetId,
        nowIso,
        blockerTargetId,
        viewerId,
        nowIso,
        viewerId,
        blockedItemByViewerId,
        nowIso,
        blockerItemOfViewerId,
        viewerId,
        nowIso,
      )
      .run();
  });

  after(async () => {
    try {
      const placeholders = allUserIds.map(() => '?').join(', ');
      await db
        .prepare(
          `DELETE FROM follow_requests WHERE requester_id IN (${placeholders}) OR target_id IN (${placeholders})`,
        )
        .bind(...allUserIds, ...allUserIds)
        .run();
      await db
        .prepare(
          `DELETE FROM user_blocks WHERE blocker_id IN (${placeholders}) OR blocked_id IN (${placeholders})`,
        )
        .bind(...allUserIds, ...allUserIds)
        .run();
      await db
        .prepare(
          `DELETE FROM user_follows WHERE follower_id IN (${placeholders}) OR following_id IN (${placeholders})`,
        )
        .bind(...allUserIds, ...allUserIds)
        .run();
      await db
        .prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`)
        .bind(...allUserIds)
        .run();
      await db
        .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
        .bind(...allUserIds)
        .run();
    } finally {
      await disposeProxy?.();
    }
  });

  it('returns empty follows list when viewer has blocked target or target has blocked viewer', async () => {
    for (const target of [blockedTargetId, blockerTargetId]) {
      for (const type of ['following', 'followers'] as const) {
        const res = await req(`/api/users/${target}/follows?type=${type}`, {
          token: viewerToken,
        });
        assert.equal(res.status, 200);
        const body = (await res.json()) as FollowsResponse;
        assert.equal(body.type, type);
        assert.deepEqual(body.users, []);
        assert.equal(body.total, 0);
      }
    }
  });

  it('filters bidirectionally blocked accounts from third-party follows list and total count', async () => {
    for (const type of ['following', 'followers'] as const) {
      const res = await req(`/api/users/${hubId}/follows?type=${type}`, {
        token: viewerToken,
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as FollowsResponse;
      const ids = body.users.map((u) => u.id);

      assert.equal(ids.includes(blockedItemByViewerId), false);
      assert.equal(ids.includes(blockerItemOfViewerId), false);
      assert.equal(ids.includes(privateUserId), true);
      assert.equal(ids.includes(publicUserId), true);
      assert.equal(body.total, body.users.length);
    }
  });

  it('returns isPrivate and tracks hasRequestedFollow across request and withdrawal in follows', async () => {
    // Initially not requested
    const beforeRes = await req(`/api/users/${hubId}/follows?type=following`, {
      token: viewerToken,
    });
    assert.equal(beforeRes.status, 200);
    const beforeBody = (await beforeRes.json()) as FollowsResponse;
    const privBefore = beforeBody.users.find((u) => u.id === privateUserId);
    const pubBefore = beforeBody.users.find((u) => u.id === publicUserId);
    assert.ok(privBefore);
    assert.ok(pubBefore);
    assert.equal(privBefore.isPrivate, true);
    assert.equal(privBefore.isFollowing, false);
    assert.equal(privBefore.hasRequestedFollow, false);
    assert.equal(pubBefore.isPrivate, false);
    assert.equal(pubBefore.hasRequestedFollow, false);

    // Send follow request to private user
    const toggleReqRes = await req(`/api/users/${privateUserId}/follow`, {
      method: 'POST',
      token: viewerToken,
    });
    assert.equal(toggleReqRes.status, 200);
    const toggleReqBody = (await toggleReqRes.json()) as {
      following: boolean;
      requested?: boolean;
    };
    assert.equal(toggleReqBody.following, false);
    assert.equal(toggleReqBody.requested, true);

    // Follows list now reports hasRequestedFollow: true
    const pendingRes = await req(`/api/users/${hubId}/follows?type=following`, {
      token: viewerToken,
    });
    assert.equal(pendingRes.status, 200);
    const pendingBody = (await pendingRes.json()) as FollowsResponse;
    const privPending = pendingBody.users.find((u) => u.id === privateUserId);
    assert.ok(privPending);
    assert.equal(privPending.isPrivate, true);
    assert.equal(privPending.isFollowing, false);
    assert.equal(privPending.hasRequestedFollow, true);

    // Withdraw follow request
    const withdrawRes = await req(`/api/users/${privateUserId}/follow`, {
      method: 'POST',
      token: viewerToken,
    });
    assert.equal(withdrawRes.status, 200);
    const withdrawBody = (await withdrawRes.json()) as {
      following: boolean;
      requested?: boolean;
    };
    assert.equal(withdrawBody.following, false);
    assert.equal(withdrawBody.requested, false);

    // Follows list now reports hasRequestedFollow: false
    const afterRes = await req(`/api/users/${hubId}/follows?type=following`, {
      token: viewerToken,
    });
    assert.equal(afterRes.status, 200);
    const afterBody = (await afterRes.json()) as FollowsResponse;
    const privAfter = afterBody.users.find((u) => u.id === privateUserId);
    assert.ok(privAfter);
    assert.equal(privAfter.isPrivate, true);
    assert.equal(privAfter.isFollowing, false);
    assert.equal(privAfter.hasRequestedFollow, false);
  });

  it('returns isPrivate and hasRequestedFollow in known-followers and anonymous follows', async () => {
    const kfRes = await req(`/api/users/${hubId}/known-followers`, {
      token: viewerToken,
    });
    assert.equal(kfRes.status, 200);
    const kfBody = (await kfRes.json()) as FollowsResponse;
    const kfPrivate = kfBody.users.find((u) => u.id === knownPrivateId);
    const kfPublic = kfBody.users.find((u) => u.id === publicUserId);
    assert.ok(kfPrivate);
    assert.ok(kfPublic);
    assert.equal(kfPrivate.isPrivate, true);
    assert.equal(kfPrivate.isFollowing, true);
    assert.equal(kfPrivate.hasRequestedFollow, false);
    assert.equal(kfPublic.isPrivate, false);
    assert.equal(kfPublic.hasRequestedFollow, false);

    // Unauthenticated caller on follows sees isPrivate and hasRequestedFollow: false
    const anonRes = await req(`/api/users/${hubId}/follows?type=following`);
    assert.equal(anonRes.status, 200);
    const anonBody = (await anonRes.json()) as FollowsResponse;
    const anonPriv = anonBody.users.find((u) => u.id === privateUserId);
    assert.ok(anonPriv);
    assert.equal(anonPriv.isPrivate, true);
    assert.equal(anonPriv.hasRequestedFollow, false);
  });
});
