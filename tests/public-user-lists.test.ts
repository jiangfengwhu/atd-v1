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

interface CapturedQuery {
  sql: string;
  params: unknown[];
}

interface RoundTripTrace {
  roundTrips: number;
  batchCalls: number;
  queries: CapturedQuery[];
}

function createTracingD1(
  rawDb: D1Database,
  queries: CapturedQuery[],
  trace?: RoundTripTrace,
): D1Database {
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
          return async (...args: unknown[]) => {
            if (trace) trace.roundTrips += 1;
            queries.push({ sql, params });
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
        return async <T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
          if (trace) {
            trace.roundTrips += 1;
            trace.batchCalls += 1;
          }
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
              __params?: unknown[];
            };
            queries.push({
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
    assert.equal(publicSeo.robots, 'index, follow, max-image-preview:large');
    assert.ok(publicSeo.title.includes(`Public_${runId}`));
    assert.equal(
      publicSeo.canonicalUrl,
      `https://example.com/lists/${publicId}`,
    );
    // CollectionPage + ItemList JSON-LD
    assert.equal(publicSeo.jsonLd?.['@type'], 'CollectionPage');
    assert.equal(publicSeo.jsonLd?.name, `Public_${runId}`);
    assert.equal(
      publicSeo.jsonLd?.url,
      `https://example.com/lists/${publicId}`,
    );
    const listAuthor = publicSeo.jsonLd?.author as Record<string, unknown>;
    assert.equal(listAuthor?.['@type'], 'Person');
    assert.equal(listAuthor?.url, `https://example.com/users/${ownerId}`);
    const mainEntity = publicSeo.jsonLd?.mainEntity as Record<string, unknown>;
    assert.equal(mainEntity?.['@type'], 'ItemList');
    assert.equal(mainEntity?.numberOfItems, 3);
    const itemListElements = mainEntity?.itemListElement as Array<
      Record<string, unknown>
    >;
    assert.equal(itemListElements.length, 3);
    assert.ok(
      itemListElements.some(
        (item) => item.url === `https://example.com/users/${publicMemberId}`,
      ),
    );
    // BreadcrumbList in extraJsonLd
    assert.equal(publicSeo.extraJsonLd?.length, 1);
    const breadcrumb = publicSeo.extraJsonLd?.[0] as Record<string, unknown>;
    assert.equal(breadcrumb?.['@type'], 'BreadcrumbList');
    const breadcrumbItems = breadcrumb?.itemListElement as Array<
      Record<string, unknown>
    >;
    assert.equal(breadcrumbItems.length, 3);
    assert.equal(breadcrumbItems[0]?.item, 'https://example.com/');
    assert.equal(
      breadcrumbItems[1]?.item,
      `https://example.com/users/${ownerId}`,
    );
    assert.equal(
      breadcrumbItems[2]?.item,
      `https://example.com/lists/${publicId}`,
    );
    // Crawler fallbackHtml: breadcrumbs, members, and recent public posts (excluding private/followers-only)
    assert.ok(publicSeo.fallbackHtml.includes('<nav aria-label="面包屑">'));
    assert.ok(
      publicSeo.fallbackHtml.includes('<section aria-label="列表成员">'),
    );
    assert.ok(
      publicSeo.fallbackHtml.includes(
        `<a href="/users/${encodeURIComponent(publicMemberId)}">`,
      ),
    );
    assert.ok(
      publicSeo.fallbackHtml.includes('<section aria-label="近期公开动态">'),
    );
    assert.ok(
      publicSeo.fallbackHtml.includes(
        `<a href="/posts/${encodeURIComponent(`p_pub_${runId}`)}">`,
      ),
    );
    assert.ok(
      !publicSeo.fallbackHtml.includes(`p_pub_followers_${runId}`),
      'followers-only posts must not appear in curated list SSR fallbackHtml',
    );
    assert.ok(
      !publicSeo.fallbackHtml.includes(`p_priv_${runId}`),
      'posts from private members must not appear in curated list SSR fallbackHtml',
    );

    // Browser mode omits fallbackHtml while keeping CollectionPage JSON-LD
    const publicSeoBrowser = await buildCuratedListSeoDocument(
      db,
      'https://example.com',
      publicId,
      { visitorMode: 'browser' },
    );
    assert.equal(publicSeoBrowser.fallbackHtml, '');
    assert.equal(publicSeoBrowser.jsonLd?.['@type'], 'CollectionPage');

    const unlistedSeo = await buildCuratedListSeoDocument(
      db,
      'https://example.com',
      unlistedId,
    );
    assert.equal(unlistedSeo.status, 200);
    assert.equal(unlistedSeo.robots, 'noindex, nofollow');
    assert.equal(unlistedSeo.cacheControl, 'private, no-store');
    assert.equal(unlistedSeo.canonicalUrl, undefined);
    assert.equal(unlistedSeo.jsonLd, undefined);
    assert.equal(unlistedSeo.extraJsonLd, undefined);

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

  it('uses bounded ulm-driven query without viewer-state LEFT JOINs for guest public list feeds, search, and boundedFallback', async () => {
    const createRes = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({
          name: `GuestOpt_${runId}`,
          visibility: 'public',
          repliesPolicy: 'list',
        }),
      },
      { DB: db },
    );
    assert.equal(createRes.status, 201);
    const optListId = ((await createRes.json()) as { list: { id: string } })
      .list.id;

    for (const memberId of [publicMemberId, privateMemberId, mutedMemberId]) {
      const addRes = await app.request(
        `/api/lists/${optListId}/members`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
          body: JSON.stringify({ userId: memberId }),
        },
        { DB: db },
      );
      assert.equal(addRes.status, 200);
    }

    const optPrefix = `gopt_${runId}`;
    const unlistedPostId = `${optPrefix}_unlisted`;
    const searchablePostId = `${optPrefix}_search_hit`;
    const replyPostId = `${optPrefix}_reply_to_member`;
    const externalPostId = `${optPrefix}_external_reposted`;
    const externalPrivRepostTargetId = `${optPrefix}_priv_repost_target`;
    const searchToken = `NeedleListToken${runId}`;
    const noiseCount = 400;
    const extraPostIds = [
      unlistedPostId,
      searchablePostId,
      replyPostId,
      externalPostId,
      externalPrivRepostTargetId,
    ];

    try {
      // Seed additional posts: unlisted, searchable, reply-to-member, external repost targets
      await db.batch([
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
             VALUES (?, ?, ?, '', '[]', 'unlisted', '2026-12-21T14:00:00.000Z', '2026-12-21T14:00:00.000Z')`,
          )
          .bind(
            unlistedPostId,
            publicMemberId,
            `Unlisted member post ${runId}`,
          ),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
             VALUES (?, ?, ?, '', '[]', 'public', '2026-12-21T15:00:00.000Z', '2026-12-21T15:00:00.000Z')`,
          )
          .bind(
            searchablePostId,
            publicMemberId,
            `Searchable public list post ${searchToken}`,
          ),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, parent_post_id, thread_root_id, created_at, updated_at)
             VALUES (?, ?, ?, '', '[]', 'public', ?, ?, '2026-12-21T15:30:00.000Z', '2026-12-21T15:30:00.000Z')`,
          )
          .bind(
            replyPostId,
            publicMemberId,
            `Reply to member ${searchToken}`,
            `p_pub_${runId}`,
            `p_pub_${runId}`,
          ),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
             VALUES (?, ?, ?, '', '[]', 'public', '2026-12-21T09:00:00.000Z', '2026-12-21T09:00:00.000Z')`,
          )
          .bind(
            externalPostId,
            outsiderId,
            `Outsider post reposted by public member ${runId}`,
          ),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
             VALUES (?, ?, ?, '', '[]', 'public', '2026-12-21T09:30:00.000Z', '2026-12-21T09:30:00.000Z')`,
          )
          .bind(
            externalPrivRepostTargetId,
            outsiderId,
            `Outsider post reposted only by private member ${runId}`,
          ),
        // Reposts:
        // 1) publicMember reposts externalPostId -> visible to guest
        db
          .prepare(
            `INSERT INTO post_reposts (post_id, user_id, created_at)
             VALUES (?, ?, '2026-12-21T16:00:00.000Z')`,
          )
          .bind(externalPostId, publicMemberId),
        // 2) mutedMember reposts searchablePostId (already authored by publicMember) -> deduped to 1 row
        db
          .prepare(
            `INSERT INTO post_reposts (post_id, user_id, created_at)
             VALUES (?, ?, '2026-12-21T16:30:00.000Z')`,
          )
          .bind(searchablePostId, mutedMemberId),
        // 3) privateMember reposts externalPrivRepostTargetId -> hidden from guest
        db
          .prepare(
            `INSERT INTO post_reposts (post_id, user_id, created_at)
             VALUES (?, ?, '2026-12-21T17:00:00.000Z')`,
          )
          .bind(externalPrivRepostTargetId, privateMemberId),
        // 4) publicMember reposts privateMember's post -> hidden from guest
        db
          .prepare(
            `INSERT INTO post_reposts (post_id, user_id, created_at)
             VALUES (?, ?, '2026-12-21T17:30:00.000Z')`,
          )
          .bind(`p_priv_${runId}`, publicMemberId),
        // Subscriber likes searchablePostId so we can verify logged-in viewer state still works
        db
          .prepare(
            `INSERT INTO post_likes (post_id, user_id, created_at)
             VALUES (?, ?, '2026-12-21T18:00:00.000Z')`,
          )
          .bind(searchablePostId, subscriberId),
      ]);

      // Seed 400 non-list top-level posts by outsiderId to verify scan cost does not scale with non-list posts
      const noiseStmts: D1PreparedStatement[] = [];
      for (let i = 0; i < noiseCount; i += 10) {
        const chunk = Array.from({ length: Math.min(10, noiseCount - i) });
        const valuesSql = chunk
          .map(() => "(?, ?, ?, '', '[]', 'public', ?, ?)")
          .join(', ');
        const bindings: string[] = [];
        for (let j = 0; j < chunk.length; j += 1) {
          const idx = i + j;
          const pid = `${optPrefix}_noise_${idx}`;
          const ts = new Date(
            Date.parse('2026-12-20T00:00:00.000Z') + idx * 1000,
          ).toISOString();
          bindings.push(
            pid,
            outsiderId,
            idx === 0
              ? `Non-list noise post ${searchToken}`
              : `Non-list noise post ${idx}`,
            ts,
            ts,
          );
        }
        noiseStmts.push(
          db
            .prepare(
              `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
               VALUES ${valuesSql}`,
            )
            .bind(...bindings),
        );
      }
      await db.batch(noiseStmts);

      const assertGuestPlanClean = async (
        captured: CapturedQuery,
        label: string,
      ) => {
        // Must NOT contain viewer-state LEFT JOINs or empty-string bindings
        assert.doesNotMatch(
          captured.sql,
          /LEFT JOIN post_likes pl_me/i,
          `${label}: should omit post_likes viewer-state LEFT JOIN`,
        );
        assert.doesNotMatch(
          captured.sql,
          /LEFT JOIN post_bookmarks pb_me/i,
          `${label}: should omit post_bookmarks viewer-state LEFT JOIN`,
        );
        assert.doesNotMatch(
          captured.sql,
          /LEFT JOIN post_reposts pr_me/i,
          `${label}: should omit post_reposts viewer-state LEFT JOIN`,
        );
        assert.doesNotMatch(
          captured.sql,
          /LEFT JOIN user_muted_threads umt_me/i,
          `${label}: should omit user_muted_threads viewer-state LEFT JOIN`,
        );
        assert.equal(
          captured.params.includes(''),
          false,
          `${label}: guest bindings must not contain empty-string viewer IDs`,
        );

        const planRes = await db
          .prepare(`EXPLAIN QUERY PLAN ${captured.sql}`)
          .bind(...captured.params)
          .all<{ detail: string }>();
        const planText = (planRes.results ?? [])
          .map((r) => r.detail)
          .join('\n');

        assert.match(
          planText,
          /SEARCH ulm USING COVERING INDEX sqlite_autoindex_user_list_members_1 \(list_id=\?\)/,
          `${label}: expected ulm covering index as driving table, got:\n${planText}`,
        );
        assert.doesNotMatch(
          planText,
          /SEARCH p USING INDEX idx_posts_parent_post_id/,
          `${label}: must not scan posts via idx_posts_parent_post_id, got:\n${planText}`,
        );
        assert.doesNotMatch(
          planText,
          /LEFT-JOIN\s+(post_likes|post_bookmarks|post_reposts|user_muted_threads)/i,
          `${label}: must not execute viewer-state LEFT JOINs in query plan, got:\n${planText}`,
        );
        return planText;
      };

      // 1) Guest paginated feed (page 1 & page 2): bounded CTE, dedup, privacy, replies, viewer-state literals
      const guestPage1Queries: CapturedQuery[] = [];
      const guestPage1Res = await app.request(
        `/api/posts?listId=${optListId}&limit=2&offset=0`,
        {},
        { DB: createTracingD1(db, guestPage1Queries) },
      );
      assert.equal(guestPage1Res.status, 200);
      const guestPage1Data = (await guestPage1Res.json()) as {
        posts: Array<{
          id: string;
          likedByMe: boolean;
          bookmarkedByMe: boolean;
          repostedByMe?: boolean;
          isThreadMuted?: boolean;
        }>;
        hasMore: boolean;
      };
      assert.equal(guestPage1Data.posts.length, 2);
      assert.equal(guestPage1Data.hasMore, true);

      const boundedCaptured = guestPage1Queries.find((q) =>
        q.sql.includes('WITH list_events AS'),
      );
      assert.ok(boundedCaptured, 'Expected guest list query to execute');
      assert.match(
        boundedCaptured.sql,
        /ORDER BY p\.created_at DESC, p\.id DESC\s+LIMIT \?/,
        'Guest public list query should enter buildBoundedCte',
      );
      assert.match(
        boundedCaptured.sql,
        /ORDER BY pr\.created_at DESC, pr\.post_id DESC\s+LIMIT \?/,
      );
      await assertGuestPlanClean(boundedCaptured, 'guest bounded page 1');

      // Raw SQL row returns literal 0 for viewer-state fields
      const rawBoundedRows = await db
        .prepare(boundedCaptured.sql)
        .bind(...boundedCaptured.params)
        .all<{
          id: string;
          liked_by_me: number;
          bookmarked_by_me: number;
          reposted_by_me: number;
          is_thread_muted: number;
        }>();
      for (const row of rawBoundedRows.results ?? []) {
        assert.equal(row.liked_by_me, 0);
        assert.equal(row.bookmarked_by_me, 0);
        assert.equal(row.reposted_by_me, 0);
        assert.equal(row.is_thread_muted, 0);
      }

      const guestPage2Res = await app.request(
        `/api/posts?listId=${optListId}&limit=10&offset=2`,
        {},
        { DB: db },
      );
      assert.equal(guestPage2Res.status, 200);
      const guestPage2Data = (await guestPage2Res.json()) as {
        posts: Array<{
          id: string;
          likedByMe: boolean;
          bookmarkedByMe: boolean;
          repostedByMe?: boolean;
          isThreadMuted?: boolean;
        }>;
        hasMore: boolean;
      };
      assert.equal(guestPage2Data.hasMore, false);

      const allGuestPosts = [...guestPage1Data.posts, ...guestPage2Data.posts];
      const allGuestIds = allGuestPosts.map((p) => p.id);
      // Expected visible posts in chronological event order (deduped):
      // searchablePostId (reposted at 16:30, deduped with original at 15:00),
      // externalPostId (reposted at 16:00),
      // unlistedPostId (14:00),
      // p_mute (13:00),
      // p_pub (10:00)
      assert.deepEqual(allGuestIds, [
        searchablePostId,
        externalPostId,
        unlistedPostId,
        `p_mute_${runId}`,
        `p_pub_${runId}`,
      ]);
      // Verify no duplicates and all viewer-state booleans are false/falsy
      assert.equal(new Set(allGuestIds).size, allGuestIds.length);
      for (const post of allGuestPosts) {
        assert.equal(post.likedByMe, false);
        assert.equal(post.bookmarkedByMe, false);
        assert.equal(Boolean(post.repostedByMe), false);
        assert.equal(Boolean(post.isThreadMuted), false);
      }
      // Explicitly verify excluded items: private post, private repost, followers-only post, reply
      assert.equal(allGuestIds.includes(`p_priv_${runId}`), false);
      assert.equal(allGuestIds.includes(externalPrivRepostTargetId), false);
      assert.equal(allGuestIds.includes(`p_pub_followers_${runId}`), false);
      assert.equal(allGuestIds.includes(replyPostId), false);

      // 2) Guest search inside public list -> unbounded CTE, still driven by ulm, no viewer-state LEFT JOINs
      const guestSearchQueries: CapturedQuery[] = [];
      const guestSearchRes = await app.request(
        `/api/posts?listId=${optListId}&q=${encodeURIComponent(searchToken)}&limit=10&offset=0`,
        {},
        { DB: createTracingD1(db, guestSearchQueries) },
      );
      assert.equal(guestSearchRes.status, 200);
      const guestSearchData = (await guestSearchRes.json()) as {
        posts: Array<{ id: string }>;
        total: number;
      };
      assert.deepEqual(
        guestSearchData.posts.map((p) => p.id),
        [searchablePostId],
      );
      assert.equal(guestSearchData.total, 1);

      const searchCaptured = guestSearchQueries.find((q) =>
        q.sql.includes('WITH list_events AS'),
      );
      assert.ok(searchCaptured, 'Expected guest list search query');
      assert.match(
        searchCaptured.sql,
        /FROM user_list_members ulm\s+CROSS JOIN posts p ON p\.author_id = ulm\.member_user_id/,
      );
      assert.match(
        searchCaptured.sql,
        /FROM user_list_members ulm\s+CROSS JOIN post_reposts pr ON pr\.user_id = ulm\.member_user_id/,
      );
      await assertGuestPlanClean(searchCaptured, 'guest unbounded search');

      // 3) Guest boundedFallback (offset past end triggers fallback to unbounded CTE)
      const guestFallbackQueries: CapturedQuery[] = [];
      const guestFallbackRes = await app.request(
        `/api/posts?listId=${optListId}&limit=2&offset=20`,
        {},
        { DB: createTracingD1(db, guestFallbackQueries) },
      );
      assert.equal(guestFallbackRes.status, 200);
      const fallbackListQueries = guestFallbackQueries.filter((q) =>
        q.sql.includes('WITH list_events AS'),
      );
      assert.equal(
        fallbackListQueries.length,
        2,
        'Expected bounded primary query + unbounded fallback query on empty non-zero offset',
      );
      await assertGuestPlanClean(
        fallbackListQueries[0],
        'guest bounded before fallback',
      );
      await assertGuestPlanClean(
        fallbackListQueries[1],
        'guest unbounded fallback',
      );

      // 4) Logged-in viewer retains viewer-state LEFT JOINs, likedByMe=true, and list replies_policy='list'
      const subQueries: CapturedQuery[] = [];
      const subRes = await app.request(
        `/api/posts?listId=${optListId}&limit=20&offset=0`,
        { headers: { Cookie: subscriberCookie } },
        { DB: createTracingD1(db, subQueries) },
      );
      assert.equal(subRes.status, 200);
      const subData = (await subRes.json()) as {
        posts: Array<{ id: string; likedByMe: boolean }>;
      };
      const subListCaptured = subQueries.find((q) =>
        q.sql.includes('WITH list_events AS'),
      );
      assert.ok(subListCaptured);
      assert.match(subListCaptured.sql, /LEFT JOIN post_likes pl_me/i);
      const likedRow = subData.posts.find((p) => p.id === searchablePostId);
      assert.equal(likedRow?.likedByMe, true);
      assert.ok(
        subData.posts.some((p) => p.id === replyPostId),
        'Logged-in viewer should see replies under replies_policy=list',
      );
      assert.ok(
        subData.posts.some((p) => p.id === `p_priv_${runId}`),
        'Logged-in subscriber who follows privateMember should see private post',
      );
      assert.equal(
        subData.posts.some((p) => p.id === `p_mute_${runId}`),
        false,
        'Logged-in subscriber should not see muted member post',
      );

      // 5) Compare rows_read on 400 non-list posts: new bounded query vs legacy full-table-scan SQL
      const legacyUnboundedSql = `WITH list_events AS (
        SELECT p.id AS post_id, p.created_at AS event_at, NULL AS repost_user_id, 0 AS is_repost, 0 AS branch_type, NULL AS matched_topic_tag
        FROM posts p
        JOIN user_list_members ulm ON ulm.member_user_id = p.author_id AND ulm.list_id = ?
        WHERE (p.visibility IN ('public', 'unlisted') AND NOT EXISTS (SELECT 1 FROM users u_priv WHERE u_priv.id = p.author_id AND COALESCE(u_priv.is_private, 0) = 1))
          AND p.parent_post_id IS NULL
        UNION ALL
        SELECT pr.post_id AS post_id, pr.created_at AS event_at, pr.user_id AS repost_user_id, 1 AS is_repost, 1 AS branch_type, NULL AS matched_topic_tag
        FROM post_reposts pr
        JOIN user_list_members ulm ON ulm.member_user_id = pr.user_id AND ulm.list_id = ?
        JOIN posts p ON p.id = pr.post_id
        WHERE p.parent_post_id IS NULL AND p.visibility IN ('public', 'unlisted')
          AND NOT EXISTS (SELECT 1 FROM users u_rpriv WHERE u_rpriv.id = pr.user_id AND COALESCE(u_rpriv.is_private, 0) = 1)
          AND NOT EXISTS (SELECT 1 FROM users u_apriv WHERE u_apriv.id = p.author_id AND COALESCE(u_apriv.is_private, 0) = 1)
      ),
      ranked_events AS (
        SELECT post_id, event_at, repost_user_id, matched_topic_tag,
               ROW_NUMBER() OVER (PARTITION BY post_id ORDER BY event_at DESC, is_repost ASC) AS rn
        FROM list_events
      ),
      deduped_events AS (
        SELECT post_id, event_at, repost_user_id, matched_topic_tag
        FROM ranked_events
        WHERE rn = 1
      )
      SELECT p.id
      FROM deduped_events de
      JOIN posts p ON p.id = de.post_id
      LEFT JOIN post_likes pl_me ON pl_me.post_id = p.id AND pl_me.user_id = ?
      LEFT JOIN post_bookmarks pb_me ON pb_me.post_id = p.id AND pb_me.user_id = ?
      LEFT JOIN post_reposts pr_me ON pr_me.post_id = p.id AND pr_me.user_id = ?
      LEFT JOIN user_muted_threads umt_me ON umt_me.user_id = ? AND umt_me.root_post_id = COALESCE(p.thread_root_id, p.id)
      WHERE p.parent_post_id IS NULL
      ORDER BY de.event_at DESC, p.id DESC
      LIMIT 3 OFFSET 0`;
      const legacyExec = await db
        .prepare(legacyUnboundedSql)
        .bind(optListId, optListId, '', '', '', '')
        .all<{ id: string }>();
      const newRowsRead = Number(rawBoundedRows.meta?.rows_read ?? 0);
      const legacyRowsRead = Number(legacyExec.meta?.rows_read ?? 0);
      if (newRowsRead > 0 && legacyRowsRead > 0) {
        assert.ok(
          newRowsRead < legacyRowsRead,
          `Expected optimized guest list rows_read (${newRowsRead}) < legacy full-scan (${legacyRowsRead})`,
        );
      }
    } finally {
      const likePattern = `${optPrefix}_%`;
      const extraPlaceholders = extraPostIds.map(() => '?').join(',');
      await db.batch([
        db
          .prepare(
            `DELETE FROM post_likes WHERE post_id IN (${extraPlaceholders})`,
          )
          .bind(...extraPostIds),
        db
          .prepare(
            `DELETE FROM post_reposts WHERE post_id IN (${extraPlaceholders}) OR post_id = ?`,
          )
          .bind(...extraPostIds, `p_priv_${runId}`),
        db.prepare('DELETE FROM posts WHERE id LIKE ?').bind(likePattern),
        db
          .prepare('DELETE FROM user_list_members WHERE list_id = ?')
          .bind(optListId),
        db.prepare('DELETE FROM user_lists WHERE id = ?').bind(optListId),
      ]);
    }
  });

  it('keeps D1 serial round-trips bounded for getAccessibleList, subscribe, and subscription pin toggle', async () => {
    const createRes = await app.request(
      '/api/lists',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({
          name: `RtOpt_${runId}`,
          description: 'Round-trip regression check',
          visibility: 'public',
        }),
      },
      { DB: db },
    );
    assert.equal(createRes.status, 201);
    const listId = ((await createRes.json()) as { list: { id: string } }).list
      .id;

    const newTrace = (): RoundTripTrace => ({
      roundTrips: 0,
      batchCalls: 0,
      queries: [],
    });

    try {
      // 1. GET /api/lists/:id by logged-in non-owner: 1 session + 1 getAccessibleList = 2 round-trips
      const detailTrace = newTrace();
      const detailRes = await app.request(
        `/api/lists/${listId}`,
        { headers: { Cookie: subscriberCookie } },
        { DB: createTracingD1(db, detailTrace.queries, detailTrace) },
      );
      assert.equal(detailRes.status, 200);
      assert.equal(
        detailTrace.roundTrips,
        2,
        `Expected 2 D1 round-trips for logged-in non-owner GET /api/lists/:id, got ${detailTrace.roundTrips}`,
      );

      // 2. GET /api/lists/:id by blocked viewer: 403 in 2 round-trips (inlined block check)
      const blockedTrace = newTrace();
      const blockedRes = await app.request(
        `/api/lists/${listId}`,
        { headers: { Cookie: blockedViewerCookie } },
        { DB: createTracingD1(db, blockedTrace.queries, blockedTrace) },
      );
      assert.equal(blockedRes.status, 403);
      const blockedBody = (await blockedRes.json()) as { error: string };
      assert.equal(blockedBody.error, '由于拉黑关系，无法访问该列表');
      assert.equal(
        blockedTrace.roundTrips,
        2,
        `Expected 2 D1 round-trips for blocked viewer GET /api/lists/:id, got ${blockedTrace.roundTrips}`,
      );

      // 3. POST /api/lists/:id/subscribe (new subscribe + pin): <= 4 round-trips (down from 9)
      const subPinTrace = newTrace();
      const subPinRes = await app.request(
        `/api/lists/${listId}/subscribe`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: subscriberCookie,
          },
          body: JSON.stringify({ isPinned: true }),
        },
        { DB: createTracingD1(db, subPinTrace.queries, subPinTrace) },
      );
      assert.equal(subPinRes.status, 200);
      const subPinData = (await subPinRes.json()) as {
        ok: boolean;
        subscribed: boolean;
        subscribersCount: number;
        subscription: { isPinned: boolean; pinOrder: number };
        list: {
          id: string;
          isSubscribed: boolean;
          isPinned: boolean;
          pinOrder: number;
          subscribersCount: number;
        } | null;
      };
      assert.equal(subPinData.ok, true);
      assert.equal(subPinData.subscribed, true);
      assert.equal(subPinData.subscribersCount, 1);
      assert.equal(subPinData.subscription.isPinned, true);
      assert.ok(subPinData.subscription.pinOrder >= 1);
      assert.equal(subPinData.list?.id, listId);
      assert.equal(subPinData.list?.isSubscribed, true);
      assert.equal(subPinData.list?.isPinned, true);
      assert.equal(subPinData.list?.pinOrder, subPinData.subscription.pinOrder);
      assert.equal(subPinData.list?.subscribersCount, 1);
      assert.ok(
        subPinTrace.roundTrips <= 4,
        `Expected <= 4 D1 round-trips for POST /api/lists/:id/subscribe (new+pin), got ${subPinTrace.roundTrips}`,
      );

      // 4. PATCH /api/lists/:id/subscription (unpin): <= 3 round-trips
      const unpinTrace = newTrace();
      const unpinRes = await app.request(
        `/api/lists/${listId}/subscription`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: subscriberCookie,
          },
          body: JSON.stringify({ isPinned: false }),
        },
        { DB: createTracingD1(db, unpinTrace.queries, unpinTrace) },
      );
      assert.equal(unpinRes.status, 200);
      const unpinData = (await unpinRes.json()) as {
        ok: boolean;
        subscription: { isPinned: boolean; pinOrder: number };
        list: { isPinned: boolean; pinOrder: number } | null;
      };
      assert.equal(unpinData.ok, true);
      assert.equal(unpinData.subscription.isPinned, false);
      assert.equal(unpinData.subscription.pinOrder, 0);
      assert.equal(unpinData.list?.isPinned, false);
      assert.equal(unpinData.list?.pinOrder, 0);
      assert.ok(
        unpinTrace.roundTrips <= 3,
        `Expected <= 3 D1 round-trips for PATCH /api/lists/:id/subscription (unpin), got ${unpinTrace.roundTrips}`,
      );

      // 5. PATCH /api/lists/:id/subscription (re-pin): <= 4 round-trips (down from 8)
      const repinTrace = newTrace();
      const repinRes = await app.request(
        `/api/lists/${listId}/subscription`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: subscriberCookie,
          },
          body: JSON.stringify({ isPinned: true }),
        },
        { DB: createTracingD1(db, repinTrace.queries, repinTrace) },
      );
      assert.equal(repinRes.status, 200);
      const repinData = (await repinRes.json()) as {
        ok: boolean;
        subscription: { isPinned: boolean; pinOrder: number };
        list: { isPinned: boolean; pinOrder: number } | null;
      };
      assert.equal(repinData.ok, true);
      assert.equal(repinData.subscription.isPinned, true);
      assert.ok(repinData.subscription.pinOrder >= 1);
      assert.equal(repinData.list?.isPinned, true);
      assert.equal(repinData.list?.pinOrder, repinData.subscription.pinOrder);
      assert.ok(
        repinTrace.roundTrips <= 4,
        `Expected <= 4 D1 round-trips for PATCH /api/lists/:id/subscription (pin), got ${repinTrace.roundTrips}`,
      );

      // 6. PATCH /api/lists/:id/subscription on unsubscribed list returns 404
      const notSubRes = await app.request(
        `/api/lists/${listId}/subscription`,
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
      assert.equal(notSubRes.status, 404);
      assert.equal(
        ((await notSubRes.json()) as { error: string }).error,
        '尚未订阅该列表',
      );

      // 7. After owner revokes list to private: unpinning still succeeds with list: null, re-pinning fails with 403
      const revokeRes = await app.request(
        `/api/lists/${listId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
          body: JSON.stringify({ visibility: 'private' }),
        },
        { DB: db },
      );
      assert.equal(revokeRes.status, 200);

      const unpinRevokedRes = await app.request(
        `/api/lists/${listId}/subscription`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: subscriberCookie,
          },
          body: JSON.stringify({ isPinned: false }),
        },
        { DB: db },
      );
      assert.equal(unpinRevokedRes.status, 200);
      const unpinRevokedData = (await unpinRevokedRes.json()) as {
        ok: boolean;
        subscription: { isPinned: boolean };
        list: unknown;
      };
      assert.equal(unpinRevokedData.ok, true);
      assert.equal(unpinRevokedData.subscription.isPinned, false);
      assert.equal(unpinRevokedData.list, null);

      const repinRevokedRes = await app.request(
        `/api/lists/${listId}/subscription`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: subscriberCookie,
          },
          body: JSON.stringify({ isPinned: true }),
        },
        { DB: db },
      );
      assert.equal(repinRevokedRes.status, 403);
    } finally {
      await db.batch([
        db
          .prepare('DELETE FROM user_list_subscriptions WHERE list_id = ?')
          .bind(listId),
        db.prepare('DELETE FROM user_lists WHERE id = ?').bind(listId),
      ]);
    }
  });
});
