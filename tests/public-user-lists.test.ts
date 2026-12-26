import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { invalidateSiteNameCache } from '../src/lib/admin-config';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  buildCuratedListSeoDocument,
  classifySeoRoute,
} from '../src/lib/edge-seo';
import { listRoutes, MAX_PINNED_LISTS_PER_USER } from '../src/routes/lists';
import { postRoutes } from '../src/routes/posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

function createTestApp() {
  const app = new Hono<AppEnv>();
  app.route('/api/lists', listRoutes);
  app.route('/api/posts', postRoutes);
  app.route('/api/users', userRoutes);
  return app;
}

async function seedUserWithSession(
  db: D1Database,
  opts: {
    id: string;
    nickname: string;
    isPrivate?: boolean;
  },
): Promise<string> {
  const now = new Date().toISOString();
  const email = `${opts.id}@test.local`;
  const rawToken = `tok_${opts.id}_${Math.random().toString(36).slice(2)}`;
  const tokenHash = await sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 86400 * 1000).toISOString();

  await db.batch([
    db
      .prepare(
        `INSERT OR REPLACE INTO users (id, email, nickname, avatar_seed, is_private, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        opts.id,
        email,
        opts.nickname,
        opts.id,
        opts.isPrivate ? 1 : 0,
        now,
        now,
      ),
    db
      .prepare(
        `INSERT OR REPLACE INTO sessions (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(`sess_${opts.id}`, opts.id, tokenHash, expiresAt, now),
  ]);

  return `${USER_SESSION_COOKIE}=${rawToken}`;
}

async function seedPost(
  db: D1Database,
  opts: {
    id: string;
    authorId: string;
    content: string;
    visibility?: 'public' | 'unlisted' | 'followers';
    createdAt?: string;
  },
) {
  const now = opts.createdAt ?? new Date().toISOString();
  await db
    .prepare(
      `INSERT OR REPLACE INTO posts
         (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
       VALUES (?, ?, ?, '', '[]', ?, ?, ?)`,
    )
    .bind(
      opts.id,
      opts.authorId,
      opts.content,
      opts.visibility ?? 'public',
      now,
      now,
    )
    .run();
}

describe('public user lists, subscriptions, isolation & edge SEO', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy>>;
  let db: D1Database;
  const app = createTestApp();
  const runId = `pl${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 5)}`;

  const ownerId = `u_owner_${runId}`;
  const subscriberId = `u_sub_${runId}`;
  const outsiderId = `u_out_${runId}`;
  const blockedViewerId = `u_blk_${runId}`;
  const publicMemberId = `u_pubmem_${runId}`;
  const privateMemberId = `u_privmem_${runId}`;
  const mutedMemberId = `u_mutemem_${runId}`;

  let ownerCookie = '';
  let subscriberCookie = '';
  let outsiderCookie = '';
  let blockedViewerCookie = '';

  const createdPostIds: string[] = [];

  before(async () => {
    invalidateSiteNameCache();
    proxy = await getPlatformProxy({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    db = (proxy.env as { DB: D1Database }).DB;

    ownerCookie = await seedUserWithSession(db, {
      id: ownerId,
      nickname: `ListOwner_${runId}`,
    });
    subscriberCookie = await seedUserWithSession(db, {
      id: subscriberId,
      nickname: `ListSub_${runId}`,
    });
    outsiderCookie = await seedUserWithSession(db, {
      id: outsiderId,
      nickname: `ListOut_${runId}`,
    });
    blockedViewerCookie = await seedUserWithSession(db, {
      id: blockedViewerId,
      nickname: `ListBlk_${runId}`,
    });
    await seedUserWithSession(db, {
      id: publicMemberId,
      nickname: `PubMember_${runId}`,
    });
    await seedUserWithSession(db, {
      id: privateMemberId,
      nickname: `PrivMember_${runId}`,
      isPrivate: true,
    });
    await seedUserWithSession(db, {
      id: mutedMemberId,
      nickname: `MuteMember_${runId}`,
    });

    const now = new Date().toISOString();
    await db.batch([
      // Owner follows privateMember (so owner can see privateMember's posts,
      // but guests/outsiders must NOT see them through owner's public list!)
      db
        .prepare(
          'INSERT OR REPLACE INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(ownerId, privateMemberId, now),
      // Subscriber follows privateMember (so subscriber SHOULD see privateMember's posts)
      db
        .prepare(
          'INSERT OR REPLACE INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(subscriberId, privateMemberId, now),
      // Subscriber also follows publicMember (to verify is_exclusive does NOT hide from subscriber's following feed)
      db
        .prepare(
          'INSERT OR REPLACE INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(subscriberId, publicMemberId, now),
      // Owner blocks blockedViewer
      db
        .prepare(
          'INSERT OR REPLACE INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(ownerId, blockedViewerId, now),
      // Subscriber mutes mutedMember
      db
        .prepare(
          'INSERT OR REPLACE INTO user_mutes (muter_id, muted_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(subscriberId, mutedMemberId, now),
    ]);

    const postsToSeed = [
      {
        id: `p_pub_${runId}`,
        authorId: publicMemberId,
        content: `Public member post ${runId}`,
        visibility: 'public' as const,
        createdAt: '2026-12-21T10:00:00.000Z',
      },
      {
        id: `p_pub_followers_${runId}`,
        authorId: publicMemberId,
        content: `Public member followers-only post ${runId}`,
        visibility: 'followers' as const,
        createdAt: '2026-12-21T11:00:00.000Z',
      },
      {
        id: `p_priv_${runId}`,
        authorId: privateMemberId,
        content: `Private account post ${runId}`,
        visibility: 'public' as const,
        createdAt: '2026-12-21T12:00:00.000Z',
      },
      {
        id: `p_mute_${runId}`,
        authorId: mutedMemberId,
        content: `Muted member post ${runId}`,
        visibility: 'public' as const,
        createdAt: '2026-12-21T13:00:00.000Z',
      },
    ];
    for (const p of postsToSeed) {
      createdPostIds.push(p.id);
      await seedPost(db, p);
    }
  });

  after(async () => {
    const userIds = [
      ownerId,
      subscriberId,
      outsiderId,
      blockedViewerId,
      publicMemberId,
      privateMemberId,
      mutedMemberId,
    ];
    const uPlace = userIds.map(() => '?').join(',');
    const pPlace = createdPostIds.map(() => '?').join(',');
    await db.batch([
      db
        .prepare(
          `DELETE FROM user_list_subscriptions WHERE subscriber_id IN (${uPlace}) OR list_id IN (SELECT id FROM user_lists WHERE owner_id IN (${uPlace}))`,
        )
        .bind(...userIds, ...userIds),
      db
        .prepare(
          `DELETE FROM user_list_members WHERE list_id IN (SELECT id FROM user_lists WHERE owner_id IN (${uPlace}))`,
        )
        .bind(...userIds),
      db
        .prepare(`DELETE FROM user_lists WHERE owner_id IN (${uPlace})`)
        .bind(...userIds),
      db
        .prepare(`DELETE FROM posts WHERE id IN (${pPlace})`)
        .bind(...createdPostIds),
      db
        .prepare(
          `DELETE FROM user_follows WHERE follower_id IN (${uPlace}) OR following_id IN (${uPlace})`,
        )
        .bind(...userIds, ...userIds),
      db
        .prepare(
          `DELETE FROM user_blocks WHERE blocker_id IN (${uPlace}) OR blocked_id IN (${uPlace})`,
        )
        .bind(...userIds, ...userIds),
      db
        .prepare(
          `DELETE FROM user_mutes WHERE muter_id IN (${uPlace}) OR muted_id IN (${uPlace})`,
        )
        .bind(...userIds, ...userIds),
      db
        .prepare(`DELETE FROM sessions WHERE user_id IN (${uPlace})`)
        .bind(...userIds),
      db.prepare(`DELETE FROM users WHERE id IN (${uPlace})`).bind(...userIds),
    ]);
    await proxy.dispose();
  });

  it('supports visibility CRUD, profile public lists listing, publicListsCount, and block isolation', async () => {
    // 1. Default visibility is private
    const privRes = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({ name: `Private_${runId}` }),
      },
      { DB: db },
    );
    assert.equal(privRes.status, 201);
    const privData = (await privRes.json()) as {
      list: { id: string; visibility: string };
    };
    assert.equal(privData.list.visibility, 'private');

    // 2. Invalid visibility rejected with 400
    const badRes = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({ name: 'Bad', visibility: 'secret' }),
      },
      { DB: db },
    );
    assert.equal(badRes.status, 400);

    // 3. Create unlisted & public lists
    const unlistedRes = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({
          name: `Unlisted_${runId}`,
          description: 'Link only',
          visibility: 'unlisted',
        }),
      },
      { DB: db },
    );
    assert.equal(unlistedRes.status, 201);
    const unlistedId = ((await unlistedRes.json()) as { list: { id: string } })
      .list.id;

    const publicRes = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({
          name: `Public_${runId}`,
          description: 'Frontend curated list',
          visibility: 'public',
          isExclusive: true,
        }),
      },
      { DB: db },
    );
    assert.equal(publicRes.status, 201);
    const publicId = ((await publicRes.json()) as { list: { id: string } }).list
      .id;

    // Add members to public list
    for (const memberId of [publicMemberId, privateMemberId, mutedMemberId]) {
      const addRes = await app.request(
        `/api/lists/${publicId}/members`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
          body: JSON.stringify({ userId: memberId }),
        },
        { DB: db },
      );
      assert.equal(addRes.status, 200);
    }

    // 4. GET /api/lists?userId= returns ONLY public lists (unlisted & private excluded)
    const guestUserListsRes = await app.request(
      `/api/lists?userId=${ownerId}`,
      {},
      { DB: db },
    );
    assert.equal(guestUserListsRes.status, 200);
    const guestUserListsData = (await guestUserListsRes.json()) as {
      lists: Array<{ id: string; visibility: string }>;
    };
    assert.deepEqual(
      guestUserListsData.lists.map((l) => l.id),
      [publicId],
    );

    // 5. Blocked viewer gets empty list on GET /api/lists?userId= and 0 publicListsCount on GET /api/users/:id
    const blockedListsRes = await app.request(
      `/api/lists?userId=${ownerId}`,
      { headers: { Cookie: blockedViewerCookie } },
      { DB: db },
    );
    assert.equal(blockedListsRes.status, 200);
    const blockedListsData = (await blockedListsRes.json()) as {
      lists: unknown[];
    };
    assert.equal(blockedListsData.lists.length, 0);

    const guestProfileRes = await app.request(
      `/api/users/${ownerId}`,
      {},
      { DB: db },
    );
    assert.equal(guestProfileRes.status, 200);
    const guestProfileData = (await guestProfileRes.json()) as {
      user: { publicListsCount: number };
    };
    assert.equal(guestProfileData.user.publicListsCount, 1);

    const blockedProfileRes = await app.request(
      `/api/users/${ownerId}`,
      { headers: { Cookie: blockedViewerCookie } },
      { DB: db },
    );
    assert.equal(blockedProfileRes.status, 200);
    const blockedProfileData = (await blockedProfileRes.json()) as {
      user: { publicListsCount: number };
    };
    assert.equal(blockedProfileData.user.publicListsCount, 0);

    // 6. GET /api/lists/:id & paginated GET /api/lists/:id/members
    const guestDetailRes = await app.request(
      `/api/lists/${publicId}`,
      {},
      { DB: db },
    );
    assert.equal(guestDetailRes.status, 200);
    const guestDetailData = (await guestDetailRes.json()) as {
      list: {
        id: string;
        visibility: string;
        membersCount: number;
        owner: { id: string; nickname: string };
      };
    };
    assert.equal(guestDetailData.list.visibility, 'public');
    assert.equal(guestDetailData.list.membersCount, 3);
    assert.equal(guestDetailData.list.owner.id, ownerId);

    // Unlisted is accessible by direct ID
    const guestUnlistedRes = await app.request(
      `/api/lists/${unlistedId}`,
      {},
      { DB: db },
    );
    assert.equal(guestUnlistedRes.status, 200);

    // Private is rejected for guest & non-owner with 403
    const guestPrivRes = await app.request(
      `/api/lists/${privData.list.id}`,
      {},
      { DB: db },
    );
    assert.equal(guestPrivRes.status, 403);

    const outsiderPrivRes = await app.request(
      `/api/lists/${privData.list.id}`,
      { headers: { Cookie: outsiderCookie } },
      { DB: db },
    );
    assert.equal(outsiderPrivRes.status, 403);

    // Blocked viewer rejected on public list detail & members
    const blockedDetailRes = await app.request(
      `/api/lists/${publicId}`,
      { headers: { Cookie: blockedViewerCookie } },
      { DB: db },
    );
    assert.equal(blockedDetailRes.status, 403);

    // Paginated members for guest
    const page1Res = await app.request(
      `/api/lists/${publicId}/members?limit=2&offset=0`,
      {},
      { DB: db },
    );
    assert.equal(page1Res.status, 200);
    const page1 = (await page1Res.json()) as {
      members: Array<{ id: string }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(page1.members.length, 2);
    assert.equal(page1.total, 3);
    assert.equal(page1.hasMore, true);

    const page2Res = await app.request(
      `/api/lists/${publicId}/members?limit=2&offset=2`,
      {},
      { DB: db },
    );
    assert.equal(page2Res.status, 200);
    const page2 = (await page2Res.json()) as {
      members: Array<{ id: string }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(page2.members.length, 1);
    assert.equal(page2.hasMore, false);

    // 7. Edge SEO metadata checks
    assert.deepEqual(classifySeoRoute(`/lists/${publicId}`), {
      kind: 'curated_list',
      id: publicId,
    });
    const publicSeo = await buildCuratedListSeoDocument(
      db,
      'https://example.com',
      publicId,
    );
    assert.equal(publicSeo.status, 200);
    assert.ok(publicSeo.title.includes(`Public_${runId}`));
    assert.equal(
      publicSeo.canonicalUrl,
      `https://example.com/lists/${publicId}`,
    );

    const unlistedSeo = await buildCuratedListSeoDocument(
      db,
      'https://example.com',
      unlistedId,
    );
    assert.equal(unlistedSeo.status, 200);
    assert.equal(unlistedSeo.robots, 'noindex, nofollow');
    assert.equal(unlistedSeo.cacheControl, 'private, no-store');

    const privateSeo = await buildCuratedListSeoDocument(
      db,
      'https://example.com',
      privData.list.id,
    );
    assert.equal(privateSeo.status, 404);
    assert.ok(!privateSeo.title.includes(`Private_${runId}`));
  });

  it('enforces viewer-scoped private account & followers-only post non-leakage, blocks, mutes, and owner-only is_exclusive on public list timelines', async () => {
    const createRes = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({
          name: `TimelinePublic_${runId}`,
          visibility: 'public',
          isExclusive: true,
        }),
      },
      { DB: db },
    );
    assert.equal(createRes.status, 201);
    const listId = ((await createRes.json()) as { list: { id: string } }).list
      .id;

    for (const memberId of [publicMemberId, privateMemberId, mutedMemberId]) {
      const addRes = await app.request(
        `/api/lists/${listId}/members`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
          body: JSON.stringify({ userId: memberId }),
        },
        { DB: db },
      );
      assert.equal(addRes.status, 200);
    }

    // Guest sees public posts from publicMember & mutedMember, NOT privateMember's post or followers-only post
    const guestFeedRes = await app.request(
      `/api/posts?listId=${listId}`,
      {},
      { DB: db },
    );
    assert.equal(guestFeedRes.status, 200);
    const guestPostIds = (
      (await guestFeedRes.json()) as { posts: Array<{ id: string }> }
    ).posts.map((p) => p.id);
    assert.ok(guestPostIds.includes(`p_pub_${runId}`));
    assert.ok(guestPostIds.includes(`p_mute_${runId}`));
    assert.ok(!guestPostIds.includes(`p_priv_${runId}`));
    assert.ok(!guestPostIds.includes(`p_pub_followers_${runId}`));

    // Outsider (logged in, does NOT follow privateMember) also does NOT see privateMember's post or followers-only post
    const outsiderFeedRes = await app.request(
      `/api/posts?listId=${listId}`,
      { headers: { Cookie: outsiderCookie } },
      { DB: db },
    );
    assert.equal(outsiderFeedRes.status, 200);
    const outsiderPostIds = (
      (await outsiderFeedRes.json()) as { posts: Array<{ id: string }> }
    ).posts.map((p) => p.id);
    assert.ok(outsiderPostIds.includes(`p_pub_${runId}`));
    assert.ok(!outsiderPostIds.includes(`p_priv_${runId}`));
    assert.ok(!outsiderPostIds.includes(`p_pub_followers_${runId}`));

    // Subscriber (follows privateMember + publicMember, mutes mutedMember):
    // Sees p_pub, p_pub_followers, p_priv, and does NOT see p_mute
    const subFeedRes = await app.request(
      `/api/posts?listId=${listId}`,
      { headers: { Cookie: subscriberCookie } },
      { DB: db },
    );
    assert.equal(subFeedRes.status, 200);
    const subPostIds = (
      (await subFeedRes.json()) as { posts: Array<{ id: string }> }
    ).posts.map((p) => p.id);
    assert.ok(subPostIds.includes(`p_pub_${runId}`));
    assert.ok(subPostIds.includes(`p_pub_followers_${runId}`));
    assert.ok(subPostIds.includes(`p_priv_${runId}`));
    assert.ok(!subPostIds.includes(`p_mute_${runId}`));

    // Blocked viewer gets 403 on list timeline
    const blockedFeedRes = await app.request(
      `/api/posts?listId=${listId}`,
      { headers: { Cookie: blockedViewerCookie } },
      { DB: db },
    );
    assert.equal(blockedFeedRes.status, 403);

    // Subscribe to the exclusive public list, then verify subscriber's own following feed STILL includes publicMember
    const subRes = await app.request(
      `/api/lists/${listId}/subscribe`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: subscriberCookie,
        },
        body: JSON.stringify({ isPinned: true }),
      },
      { DB: db },
    );
    assert.equal(subRes.status, 200);

    const subFollowingRes = await app.request(
      '/api/posts?sort=following',
      { headers: { Cookie: subscriberCookie } },
      { DB: db },
    );
    assert.equal(subFollowingRes.status, 200);
    const subFollowingIds = (
      (await subFollowingRes.json()) as { posts: Array<{ id: string }> }
    ).posts.map((p) => p.id);
    assert.ok(subFollowingIds.includes(`p_pub_${runId}`));
  });

  it('supports subscriptions, unified pinned ordering, combined max 8 pin cap, revocation to private, and delete cascade', async () => {
    // Owner creates 2 public lists
    const listARes = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({ name: `SubA_${runId}`, visibility: 'public' }),
      },
      { DB: db },
    );
    const listAId = ((await listARes.json()) as { list: { id: string } }).list
      .id;

    const listBRes = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({ name: `SubB_${runId}`, visibility: 'public' }),
      },
      { DB: db },
    );
    const listBId = ((await listBRes.json()) as { list: { id: string } }).list
      .id;

    // Owner cannot subscribe to own list (400)
    const selfSubRes = await app.request(
      `/api/lists/${listAId}/subscribe`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({}),
      },
      { DB: db },
    );
    assert.equal(selfSubRes.status, 400);

    // Blocked viewer cannot subscribe (403)
    const blkSubRes = await app.request(
      `/api/lists/${listAId}/subscribe`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: blockedViewerCookie,
        },
        body: JSON.stringify({}),
      },
      { DB: db },
    );
    assert.equal(blkSubRes.status, 403);

    // Outsider creates 1 own pinned list + subscribes & pins listA & listB
    const ownListRes = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: outsiderCookie },
        body: JSON.stringify({ name: `OwnPin_${runId}` }),
      },
      { DB: db },
    );
    assert.equal(ownListRes.status, 201);
    const ownListId = ((await ownListRes.json()) as { list: { id: string } })
      .list.id;
    const pinOwnRes = await app.request(
      `/api/lists/${ownListId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: outsiderCookie },
        body: JSON.stringify({ isPinned: true }),
      },
      { DB: db },
    );
    assert.equal(pinOwnRes.status, 200);

    const subARes = await app.request(
      `/api/lists/${listAId}/subscribe`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: outsiderCookie },
        body: JSON.stringify({ isPinned: true }),
      },
      { DB: db },
    );
    assert.equal(subARes.status, 200);

    const subBRes = await app.request(
      `/api/lists/${listBId}/subscribe`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: outsiderCookie },
        body: JSON.stringify({ isPinned: false }),
      },
      { DB: db },
    );
    assert.equal(subBRes.status, 200);

    // Pin listB via PATCH /api/lists/:id/subscription
    const pinBRes = await app.request(
      `/api/lists/${listBId}/subscription`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: outsiderCookie },
        body: JSON.stringify({ isPinned: true }),
      },
      { DB: db },
    );
    assert.equal(pinBRes.status, 200);

    // Unified reorder across owned + subscribed pinned lists
    const reorderRes = await app.request(
      '/api/lists/pinned-order',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: outsiderCookie },
        body: JSON.stringify({ listIds: [listBId, ownListId, listAId] }),
      },
      { DB: db },
    );
    assert.equal(reorderRes.status, 200);
    const reorderData = (await reorderRes.json()) as {
      lists: Array<{ id: string; pinOrder: number }>;
      subscribedLists: Array<{
        id: string;
        pinOrder: number;
        subscription?: { isPinned: boolean; pinOrder: number };
      }>;
    };
    const ownAfter = reorderData.lists.find((l) => l.id === ownListId);
    const subBAfter = reorderData.subscribedLists.find((l) => l.id === listBId);
    const subAAfter = reorderData.subscribedLists.find((l) => l.id === listAId);
    assert.equal(subBAfter?.subscription?.pinOrder, 1);
    assert.equal(ownAfter?.pinOrder, 2);
    assert.equal(subAAfter?.subscription?.pinOrder, 3);

    // Combined MAX_PINNED_LISTS_PER_USER (8) cap: outsider currently has 3 pinned (1 own + 2 sub)
    // Create & pin 5 more own lists -> reaches 8, then pinning 6th fails with 400
    const extraOwnIds: string[] = [];
    for (let i = 0; i < MAX_PINNED_LISTS_PER_USER - 3; i++) {
      const r = await app.request(
        '/api/lists',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: outsiderCookie,
          },
          body: JSON.stringify({ name: `ExPin${i}_${runId}` }),
        },
        { DB: db },
      );
      assert.equal(r.status, 201);
      const id = ((await r.json()) as { list: { id: string } }).list.id;
      const p = await app.request(
        `/api/lists/${id}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: outsiderCookie,
          },
          body: JSON.stringify({ isPinned: true }),
        },
        { DB: db },
      );
      assert.equal(p.status, 200);
      extraOwnIds.push(id);
    }

    const overflowCreateRes = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: outsiderCookie },
        body: JSON.stringify({ name: `Over_${runId}` }),
      },
      { DB: db },
    );
    assert.equal(overflowCreateRes.status, 201);
    const overflowId = (
      (await overflowCreateRes.json()) as { list: { id: string } }
    ).list.id;
    const overflowRes = await app.request(
      `/api/lists/${overflowId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: outsiderCookie },
        body: JSON.stringify({ isPinned: true }),
      },
      { DB: db },
    );
    assert.equal(overflowRes.status, 400);

    // Revoking listA from public -> private immediately blocks outsider and hides from subscriptions
    const revokeRes = await app.request(
      `/api/lists/${listAId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({ visibility: 'private' }),
      },
      { DB: db },
    );
    assert.equal(revokeRes.status, 200);

    const revokedDetail = await app.request(
      `/api/lists/${listAId}`,
      { headers: { Cookie: outsiderCookie } },
      { DB: db },
    );
    assert.equal(revokedDetail.status, 403);

    const revokedFeed = await app.request(
      `/api/posts?listId=${listAId}`,
      { headers: { Cookie: outsiderCookie } },
      { DB: db },
    );
    assert.equal(revokedFeed.status, 403);

    const subsListRes = await app.request(
      '/api/lists/subscriptions',
      { headers: { Cookie: outsiderCookie } },
      { DB: db },
    );
    assert.equal(subsListRes.status, 200);
    const subsListData = (await subsListRes.json()) as {
      lists: Array<{ id: string }>;
    };
    assert.ok(!subsListData.lists.some((l) => l.id === listAId));
    assert.ok(subsListData.lists.some((l) => l.id === listBId));

    // Owner deletes listB -> cascade removes user_list_subscriptions row
    const delRes = await app.request(
      `/api/lists/${listBId}`,
      {
        method: 'DELETE',
        headers: { Cookie: ownerCookie },
      },
      { DB: db },
    );
    assert.equal(delRes.status, 200);

    const subRowAfterDelete = await db
      .prepare('SELECT 1 FROM user_list_subscriptions WHERE list_id = ?')
      .bind(listBId)
      .first();
    assert.equal(subRowAfterDelete, null);

    // Unsubscribe from revoked listA still succeeds cleanly (idempotent cleanup)
    const unsubRes = await app.request(
      `/api/lists/${listAId}/subscribe`,
      {
        method: 'DELETE',
        headers: { Cookie: outsiderCookie },
      },
      { DB: db },
    );
    assert.equal(unsubRes.status, 200);
  });
});
