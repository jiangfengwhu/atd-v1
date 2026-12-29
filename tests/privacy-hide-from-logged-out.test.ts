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
import {
  buildCuratedListSeoDocument,
  buildHomeSeoDocument,
  buildPostSeoDocument,
  buildStarterPackSeoDocument,
  buildTopicSeoDocument,
  buildUserSeoDocument,
} from '../src/lib/edge-seo';
import { invalidatePublicApiCache } from '../src/lib/public-api-cache';
import { authRoutes } from '../src/routes/auth';
import { discoverRoutes } from '../src/routes/discover';
import { listRoutes } from '../src/routes/lists';
import { oembedRoutes } from '../src/routes/oembed';
import {
  invalidatePublicPostCountCache,
  postRoutes,
} from '../src/routes/posts';
import { searchRoutes } from '../src/routes/search';
import { seoRoutes } from '../src/routes/seo';
import { starterPackRoutes } from '../src/routes/starter-packs';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);
app.route('/api/posts', postRoutes);
app.route('/api/search', searchRoutes);
app.route('/api/discover', discoverRoutes);
app.route('/api/starter-packs', starterPackRoutes);
app.route('/api/lists', listRoutes);
app.route('/', oembedRoutes);
app.route('/', seoRoutes);

interface CapturedQuery {
  sql: string;
  params: unknown[];
}

function createTracingD1(
  rawDb: D1Database,
  captured: CapturedQuery[],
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
          return (...args: unknown[]) => {
            captured.push({ sql, params });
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
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
              __params?: unknown[];
            };
            captured.push({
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

describe('Hide profile & posts from logged-out visitors (hide_from_logged_out)', () => {
  let disposeProxy: (() => Promise<void>) | undefined;
  let db: D1Database;

  const prefix = `hlo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const tagSuffix = Math.random().toString(36).slice(2, 7);
  const ownerId = `${prefix}_owner`;
  const viewerId = `${prefix}_viewer`;
  const peerId = `${prefix}_peer`;
  const ownerPostId = `${prefix}_owner_post`;
  const peerPostId = `${prefix}_peer_post`;
  const peerQuotePostId = `${prefix}_peer_quote_post`;
  const ownerCommentId = `${prefix}_owner_comment`;
  const ownerPackId = `${prefix}_owner_pack`;
  const peerPackId = `${prefix}_peer_pack`;
  const ownerListId = `${prefix}_owner_list`;
  const ownerPrivateListId = `${prefix}_owner_private_list`;
  const peerListId = `${prefix}_peer_list`;
  const exclusiveTag = `hloex${tagSuffix}`;
  const sharedTag = `hlosh${tagSuffix}`;
  const secretTokenWord = `HloSecretWord${tagSuffix}`;
  const secretBio = `机密个人简介内容_${tagSuffix}`;

  const ownerToken = `${prefix}_owner_tok`;
  const viewerToken = `${prefix}_viewer_tok`;
  const nowIso = '2026-06-15T12:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';
  const origin = 'https://community.example.com';

  const allUserIds = [ownerId, viewerId, peerId];

  async function req(
    pathname: string,
    options: {
      method?: string;
      token?: string;
      body?: unknown;
      dbOverride?: D1Database;
    } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    return app.fetch(
      new Request(`${origin}${pathname}`, {
        method: options.method ?? 'GET',
        headers,
        body:
          options.body !== undefined ? JSON.stringify(options.body) : undefined,
      }),
      { DB: options.dbOverride ?? db } as AppEnv['Bindings'],
    );
  }

  async function explainPlan(
    sql: string,
    params: unknown[],
  ): Promise<string[]> {
    const stmt = db.prepare(`EXPLAIN QUERY PLAN ${sql}`);
    const bound = params.length > 0 ? stmt.bind(...params) : stmt;
    const res = await bound.all<{ detail: string }>();
    return (res.results ?? []).map((row) => row.detail);
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const users = [
      {
        id: ownerId,
        nick: `HiddenOwner_${tagSuffix}`,
        bio: secretBio,
        postsCount: 1,
      },
      {
        id: viewerId,
        nick: `LoggedViewer_${tagSuffix}`,
        bio: 'Viewer bio',
        postsCount: 0,
      },
      {
        id: peerId,
        nick: `PublicPeer_${tagSuffix}`,
        bio: 'Public peer bio',
        postsCount: 2,
      },
    ];

    for (const u of users) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, is_private, hide_from_logged_out, posts_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', 0, 0, ?, ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.com`,
          u.nick,
          u.nick.toLowerCase(),
          `seed_${u.id}`,
          u.postsCount,
          nowIso,
          nowIso,
        )
        .run();

      await db
        .prepare(
          `INSERT INTO user_profiles (user_id, bio, updated_at)
           VALUES (?, ?, ?)`,
        )
        .bind(u.id, u.bio, nowIso)
        .run();
    }

    for (const [uid, tok] of [
      [ownerId, ownerToken],
      [viewerId, viewerToken],
    ] as const) {
      const tokenHash = await sha256Hex(tok);
      await db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at, last_active_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(`sess_${uid}`, uid, tokenHash, futureExp, nowIso, nowIso)
        .run();
    }

    // Social graph & endorsements
    await db
      .prepare(
        `INSERT INTO user_follows (follower_id, following_id, created_at)
         VALUES (?, ?, ?), (?, ?, ?)`,
      )
      .bind(ownerId, peerId, nowIso, peerId, ownerId, nowIso)
      .run();

    await db
      .prepare(
        `INSERT INTO user_endorsed_accounts (user_id, target_user_id, position, created_at)
         VALUES (?, ?, 0, ?)`,
      )
      .bind(ownerId, peerId, nowIso)
      .run();

    // Posts (far future timestamps so they appear on page 1 of default feeds)
    const ownerPostCreatedAt = '2099-07-15T12:00:02.000Z';
    const peerQuoteCreatedAt = '2099-07-15T12:00:01.000Z';
    const peerPostCreatedAt = '2099-07-15T12:00:00.000Z';

    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
         VALUES (?, ?, ?, '', ?, 'public', 1, 1, ?, ?)`,
      )
      .bind(
        ownerPostId,
        ownerId,
        `隐藏作者的公开动态 ${secretTokenWord} #${exclusiveTag} #${sharedTag}`,
        JSON.stringify([exclusiveTag, sharedTag]),
        ownerPostCreatedAt,
        ownerPostCreatedAt,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
         VALUES (?, ?, ?, '', ?, 'public', 0, 0, ?, ?)`,
      )
      .bind(
        peerPostId,
        peerId,
        `公开用户的普通动态 #${sharedTag}`,
        JSON.stringify([sharedTag]),
        peerPostCreatedAt,
        peerPostCreatedAt,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, quoted_post_id, likes_count, comments_count, created_at, updated_at)
         VALUES (?, ?, ?, '', ?, 'public', ?, 0, 0, ?, ?)`,
      )
      .bind(
        peerQuotePostId,
        peerId,
        `公开用户引用了隐藏作者的动态 #${sharedTag}`,
        JSON.stringify([sharedTag]),
        ownerPostId,
        peerQuoteCreatedAt,
        peerQuoteCreatedAt,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO post_tags (post_id, tag, post_created_at)
         VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?), (?, ?, ?)`,
      )
      .bind(
        ownerPostId,
        exclusiveTag,
        ownerPostCreatedAt,
        ownerPostId,
        sharedTag,
        ownerPostCreatedAt,
        peerPostId,
        sharedTag,
        peerPostCreatedAt,
        peerQuotePostId,
        sharedTag,
        peerQuoteCreatedAt,
      )
      .run();

    // Comment & like on ownerPost
    await db
      .prepare(
        `INSERT INTO comments (id, post_id, author_id, content, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(
        ownerCommentId,
        ownerPostId,
        peerId,
        `评论内容_${tagSuffix}`,
        ownerPostCreatedAt,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO post_likes (post_id, user_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(ownerPostId, peerId, ownerPostCreatedAt)
      .run();

    await db
      .prepare(
        `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
         VALUES (?, 10, 999999, ?), (?, 10, 999998, ?)`,
      )
      .bind(exclusiveTag, ownerPostCreatedAt, sharedTag, ownerPostCreatedAt)
      .run();

    // Starter packs (one by owner, one by peer containing owner + peer)
    await db
      .prepare(
        `INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        ownerPackId,
        ownerId,
        `OwnerPack_${tagSuffix}`,
        `隐藏作者创建的入门包 ${secretTokenWord}`,
        ownerPostCreatedAt,
        ownerPostCreatedAt,
        peerPackId,
        peerId,
        `PeerPack_${tagSuffix}`,
        `公开用户创建的入门包`,
        peerPostCreatedAt,
        peerPostCreatedAt,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO starter_pack_members (pack_id, member_user_id, added_at)
         VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?)`,
      )
      .bind(
        ownerPackId,
        peerId,
        ownerPostCreatedAt,
        peerPackId,
        peerId,
        peerPostCreatedAt,
        peerPackId,
        ownerId,
        peerPostCreatedAt,
      )
      .run();

    // Lists (one public list + one private list by owner, one public list by peer containing owner + peer)
    await db
      .prepare(
        `INSERT INTO user_lists (id, owner_id, name, description, visibility, is_pinned, pin_order, is_exclusive, replies_policy, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'public', 0, 0, 0, 'list', ?, ?), (?, ?, ?, ?, 'private', 0, 0, 0, 'list', ?, ?), (?, ?, ?, ?, 'public', 0, 0, 0, 'list', ?, ?)`,
      )
      .bind(
        ownerListId,
        ownerId,
        `OwnerList_${tagSuffix}`,
        `隐藏作者创建的清单 ${secretTokenWord}`,
        ownerPostCreatedAt,
        ownerPostCreatedAt,
        ownerPrivateListId,
        ownerId,
        `OwnerPrivateList_${tagSuffix}`,
        `隐藏作者创建的私密清单`,
        ownerPostCreatedAt,
        ownerPostCreatedAt,
        peerListId,
        peerId,
        `PeerList_${tagSuffix}`,
        `公开用户创建的清单`,
        peerPostCreatedAt,
        peerPostCreatedAt,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO user_list_members (list_id, member_user_id, added_at)
         VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?)`,
      )
      .bind(
        ownerListId,
        peerId,
        ownerPostCreatedAt,
        peerListId,
        peerId,
        peerPostCreatedAt,
        peerListId,
        ownerId,
        peerPostCreatedAt,
      )
      .run();
  });

  after(async () => {
    try {
      await db
        .prepare('DELETE FROM user_list_members WHERE list_id IN (?, ?, ?)')
        .bind(ownerListId, ownerPrivateListId, peerListId)
        .run();
      await db
        .prepare('DELETE FROM user_lists WHERE id IN (?, ?, ?)')
        .bind(ownerListId, ownerPrivateListId, peerListId)
        .run();
      await db
        .prepare('DELETE FROM starter_pack_members WHERE pack_id IN (?, ?)')
        .bind(ownerPackId, peerPackId)
        .run();
      await db
        .prepare('DELETE FROM starter_packs WHERE id IN (?, ?)')
        .bind(ownerPackId, peerPackId)
        .run();
      await db
        .prepare('DELETE FROM post_likes WHERE post_id IN (?, ?, ?)')
        .bind(ownerPostId, peerPostId, peerQuotePostId)
        .run();
      await db
        .prepare('DELETE FROM comments WHERE id = ?')
        .bind(ownerCommentId)
        .run();
      await db
        .prepare('DELETE FROM topic_stats WHERE tag IN (?, ?)')
        .bind(exclusiveTag, sharedTag)
        .run();
      await db
        .prepare('DELETE FROM post_tags WHERE post_id IN (?, ?, ?)')
        .bind(ownerPostId, peerPostId, peerQuotePostId)
        .run();
      await db
        .prepare('DELETE FROM posts WHERE id IN (?, ?, ?)')
        .bind(ownerPostId, peerPostId, peerQuotePostId)
        .run();
      await db
        .prepare(
          'DELETE FROM user_endorsed_accounts WHERE user_id = ? OR target_user_id = ?',
        )
        .bind(ownerId, ownerId)
        .run();
      await db
        .prepare(
          'DELETE FROM user_follows WHERE follower_id IN (?, ?, ?) OR following_id IN (?, ?, ?)',
        )
        .bind(...allUserIds, ...allUserIds)
        .run();
      await db
        .prepare('DELETE FROM sessions WHERE user_id IN (?, ?, ?)')
        .bind(...allUserIds)
        .run();
      await db
        .prepare('DELETE FROM user_profiles WHERE user_id IN (?, ?, ?)')
        .bind(...allUserIds)
        .run();
      await db
        .prepare('DELETE FROM users WHERE id IN (?, ?, ?)')
        .bind(...allUserIds)
        .run();
    } finally {
      await disposeProxy?.();
    }
  });

  it('toggles hideFromLoggedOut independently via PUT /api/users/me/privacy and exposes it in /api/auth/me', async () => {
    // Initially false
    const meBefore = await req('/api/auth/me', { token: ownerToken });
    assert.equal(meBefore.status, 200);
    const meBeforeJson = (await meBefore.json()) as {
      user: {
        isPrivate: boolean;
        hideCollections: boolean;
        noindex: boolean;
        hideFromLoggedOut: boolean;
      };
    };
    assert.equal(meBeforeJson.user.hideFromLoggedOut, false);
    assert.equal(meBeforeJson.user.isPrivate, false);
    assert.equal(meBeforeJson.user.noindex, false);

    // Enable hideFromLoggedOut only
    const putRes = await req('/api/users/me/privacy', {
      method: 'PUT',
      token: ownerToken,
      body: { hideFromLoggedOut: true },
    });
    assert.equal(putRes.status, 200);
    const putJson = (await putRes.json()) as {
      isPrivate: boolean;
      hideCollections: boolean;
      noindex: boolean;
      hideFromLoggedOut: boolean;
    };
    assert.equal(putJson.hideFromLoggedOut, true);
    assert.equal(putJson.isPrivate, false);
    assert.equal(putJson.hideCollections, false);
    assert.equal(putJson.noindex, false);

    // Verify /api/auth/me reflects the update
    const meAfter = await req('/api/auth/me', { token: ownerToken });
    assert.equal(meAfter.status, 200);
    const meAfterJson = (await meAfter.json()) as {
      user: { hideFromLoggedOut: boolean };
    };
    assert.equal(meAfterJson.user.hideFromLoggedOut, true);
  });

  it('intercepts unauthenticated user profile, card, activity, follows, and endorsements while allowing logged-in viewers', async () => {
    // 1. Guest GET /api/users/:id -> minimal placeholder with restrictedForLoggedOut
    const guestProfile = await req(`/api/users/${ownerId}`);
    assert.equal(guestProfile.status, 200);
    assert.match(guestProfile.headers.get('vary') ?? '', /Cookie/i);
    assert.match(
      guestProfile.headers.get('cache-control') ?? '',
      /private.*no-store/i,
    );
    const guestProfileJson = (await guestProfile.json()) as {
      user: {
        id: string;
        bio: string;
        postsCount: number;
        followersCount: number;
        hideFromLoggedOut: boolean;
        restrictedForLoggedOut: boolean;
      };
    };
    assert.equal(guestProfileJson.user.id, ownerId);
    assert.equal(guestProfileJson.user.restrictedForLoggedOut, true);
    assert.equal(guestProfileJson.user.hideFromLoggedOut, true);
    assert.equal(guestProfileJson.user.bio, '');
    assert.equal(guestProfileJson.user.postsCount, 0);
    assert.equal(guestProfileJson.user.followersCount, 0);

    // 2. Guest GET /api/users/:id/card -> 403
    const guestCard = await req(`/api/users/${ownerId}/card`);
    assert.equal(guestCard.status, 403);
    assert.match(guestCard.headers.get('vary') ?? '', /Cookie/i);
    const guestCardJson = (await guestCard.json()) as {
      requiresAuth?: boolean;
      restrictedForLoggedOut?: boolean;
    };
    assert.equal(guestCardJson.requiresAuth, true);
    assert.equal(guestCardJson.restrictedForLoggedOut, true);

    // 3. Guest GET /api/users/:id/activity -> empty + restrictedForLoggedOut
    const guestActivity = await req(`/api/users/${ownerId}/activity?tab=posts`);
    assert.equal(guestActivity.status, 200);
    assert.match(guestActivity.headers.get('vary') ?? '', /Cookie/i);
    const guestActivityJson = (await guestActivity.json()) as {
      items: unknown[];
      total: number;
      restrictedForLoggedOut?: boolean;
    };
    assert.equal(guestActivityJson.items.length, 0);
    assert.equal(guestActivityJson.total, 0);
    assert.equal(guestActivityJson.restrictedForLoggedOut, true);

    // 4. Guest GET /api/users/:id/follows -> empty + restrictedForLoggedOut
    const guestFollows = await req(
      `/api/users/${ownerId}/follows?type=following`,
    );
    assert.equal(guestFollows.status, 200);
    assert.match(guestFollows.headers.get('vary') ?? '', /Cookie/i);
    const guestFollowsJson = (await guestFollows.json()) as {
      users: unknown[];
      total: number;
      restrictedForLoggedOut?: boolean;
    };
    assert.equal(guestFollowsJson.users.length, 0);
    assert.equal(guestFollowsJson.total, 0);
    assert.equal(guestFollowsJson.restrictedForLoggedOut, true);

    // 5. Guest GET /api/users/:id/endorsements -> empty + restrictedForLoggedOut
    const guestEndorsements = await req(`/api/users/${ownerId}/endorsements`);
    assert.equal(guestEndorsements.status, 200);
    assert.match(guestEndorsements.headers.get('vary') ?? '', /Cookie/i);
    const guestEndorsementsJson = (await guestEndorsements.json()) as {
      endorsedAccounts: unknown[];
      endorsedAccountsCount: number;
      restrictedForLoggedOut?: boolean;
    };
    assert.equal(guestEndorsementsJson.endorsedAccounts.length, 0);
    assert.equal(guestEndorsementsJson.endorsedAccountsCount, 0);
    assert.equal(guestEndorsementsJson.restrictedForLoggedOut, true);

    // 6. Authenticated viewer CAN see full profile, card, activity, follows, endorsements
    const authProfile = await req(`/api/users/${ownerId}`, {
      token: viewerToken,
    });
    assert.equal(authProfile.status, 200);
    const authProfileJson = (await authProfile.json()) as {
      user: { bio: string; restrictedForLoggedOut?: boolean };
    };
    assert.equal(authProfileJson.user.bio, secretBio);
    assert.equal(authProfileJson.user.restrictedForLoggedOut, undefined);

    const authCard = await req(`/api/users/${ownerId}/card`, {
      token: viewerToken,
    });
    assert.equal(authCard.status, 200);

    const authActivity = await req(`/api/users/${ownerId}/activity?tab=posts`, {
      token: viewerToken,
    });
    assert.equal(authActivity.status, 200);
    const authActivityJson = (await authActivity.json()) as {
      items: Array<{ id: string }>;
    };
    assert.ok(authActivityJson.items.some((p) => p.id === ownerPostId));
  });

  it('filters hidden posts from guest feeds/search/lists, blocks post detail & sub-routes, and desensitizes quoted posts', async () => {
    // 1. Default public feed excludes ownerPostId, includes peerPostId & peerQuotePostId
    const guestFeed = await req('/api/posts?limit=20');
    assert.equal(guestFeed.status, 200);
    const guestFeedJson = (await guestFeed.json()) as {
      posts: Array<{
        id: string;
        quotedPost?: {
          unavailable?: boolean;
          requiresAuth?: boolean;
          content?: string;
        };
      }>;
    };
    assert.ok(!guestFeedJson.posts.some((p) => p.id === ownerPostId));
    assert.ok(guestFeedJson.posts.some((p) => p.id === peerPostId));
    const quotedEntry = guestFeedJson.posts.find(
      (p) => p.id === peerQuotePostId,
    );
    assert.ok(quotedEntry, 'peer quote post should still be visible');
    assert.equal(quotedEntry.quotedPost?.unavailable, true);
    assert.equal(quotedEntry.quotedPost?.requiresAuth, true);
    assert.equal(quotedEntry.quotedPost?.content, '');

    // 2. Tag feed excludes ownerPostId
    const guestTagFeed = await req(`/api/posts?tag=${sharedTag}&limit=20`);
    assert.equal(guestTagFeed.status, 200);
    const guestTagJson = (await guestTagFeed.json()) as {
      posts: Array<{ id: string }>;
    };
    assert.ok(!guestTagJson.posts.some((p) => p.id === ownerPostId));
    assert.ok(guestTagJson.posts.some((p) => p.id === peerPostId));

    // 3. List feed excludes ownerPostId
    const guestListFeed = await req(`/api/posts?listId=${peerListId}&limit=20`);
    assert.equal(guestListFeed.status, 200);
    const guestListFeedJson = (await guestListFeed.json()) as {
      posts: Array<{ id: string }>;
    };
    assert.ok(!guestListFeedJson.posts.some((p) => p.id === ownerPostId));
    assert.ok(guestListFeedJson.posts.some((p) => p.id === peerPostId));

    // 4. Guest post detail & sub-routes -> 403
    for (const subPath of [
      `/api/posts/${ownerPostId}`,
      `/api/posts/${ownerPostId}/comments`,
      `/api/posts/${ownerPostId}/history`,
      `/api/posts/${ownerPostId}/likes`,
      `/api/posts/${ownerPostId}/reposts`,
      `/api/posts/${ownerPostId}/quotes`,
    ]) {
      const res = await req(subPath);
      assert.equal(res.status, 403, `Expected 403 for guest ${subPath}`);
      assert.match(res.headers.get('vary') ?? '', /Cookie/i);
      assert.match(
        res.headers.get('cache-control') ?? '',
        /private.*no-store/i,
      );
      const body = (await res.json()) as {
        requiresAuth?: boolean;
        restrictedForLoggedOut?: boolean;
      };
      assert.equal(body.requiresAuth, true);
      assert.equal(body.restrictedForLoggedOut, true);
    }

    // 5. Authenticated viewer sees ownerPostId detail and full quotedPost in peerQuotePostId
    const authDetail = await req(`/api/posts/${ownerPostId}`, {
      token: viewerToken,
    });
    assert.equal(authDetail.status, 200);
    const authDetailJson = (await authDetail.json()) as {
      post: { id: string; content: string };
    };
    assert.equal(authDetailJson.post.id, ownerPostId);
    assert.ok(authDetailJson.post.content.includes(secretTokenWord));

    const authQuoteDetail = await req(`/api/posts/${peerQuotePostId}`, {
      token: viewerToken,
    });
    assert.equal(authQuoteDetail.status, 200);
    const authQuoteJson = (await authQuoteDetail.json()) as {
      post: {
        quotedPost?: { unavailable?: boolean; content?: string };
      };
    };
    assert.equal(authQuoteJson.post.quotedPost?.unavailable, false);
    assert.ok(
      authQuoteJson.post.quotedPost?.content?.includes(secretTokenWord),
    );
  });

  it('filters hidden users and their content from guest search, discover, lists, and starter packs', async () => {
    // 1. Search
    const guestSearch = await req(
      `/api/search?q=${encodeURIComponent(tagSuffix)}&type=all`,
    );
    assert.equal(guestSearch.status, 200);
    assert.match(guestSearch.headers.get('vary') ?? '', /Cookie/i);
    const guestSearchJson = (await guestSearch.json()) as {
      sections: {
        users: { items: Array<{ id: string }> };
        posts: { items: Array<{ id: string }> };
        lists: { items: Array<{ id: string }> };
        starter_packs: { items: Array<{ id: string }> };
      };
    };
    assert.ok(
      !guestSearchJson.sections.users.items.some((u) => u.id === ownerId),
    );
    assert.ok(
      !guestSearchJson.sections.posts.items.some((p) => p.id === ownerPostId),
    );
    assert.ok(
      !guestSearchJson.sections.lists.items.some((l) => l.id === ownerListId),
    );
    assert.ok(
      !guestSearchJson.sections.starter_packs.items.some(
        (p) => p.id === ownerPackId,
      ),
    );
    assert.ok(
      guestSearchJson.sections.users.items.some((u) => u.id === peerId),
    );

    // Authenticated search DOES find hidden user
    const authSearch = await req(
      `/api/search?q=${encodeURIComponent(tagSuffix)}&type=all`,
      { token: viewerToken },
    );
    assert.equal(authSearch.status, 200);
    const authSearchJson = (await authSearch.json()) as {
      sections: {
        users: { items: Array<{ id: string }> };
      };
    };
    assert.ok(
      authSearchJson.sections.users.items.some((u) => u.id === ownerId),
    );

    // 2. Starter pack detail for hidden creator -> 403 for guest, 200 for logged-in viewer
    const guestOwnerPack = await req(`/api/starter-packs/${ownerPackId}`);
    assert.equal(guestOwnerPack.status, 403);
    assert.match(guestOwnerPack.headers.get('vary') ?? '', /Cookie/i);
    const guestOwnerPackJson = (await guestOwnerPack.json()) as {
      requiresAuth?: boolean;
      restrictedForLoggedOut?: boolean;
    };
    assert.equal(guestOwnerPackJson.requiresAuth, true);
    assert.equal(guestOwnerPackJson.restrictedForLoggedOut, true);

    const authOwnerPack = await req(`/api/starter-packs/${ownerPackId}`, {
      token: viewerToken,
    });
    assert.equal(authOwnerPack.status, 200);

    // Public peer pack hides hidden member for guests
    const guestPeerPack = await req(`/api/starter-packs/${peerPackId}`);
    assert.equal(guestPeerPack.status, 200);
    const guestPeerPackJson = (await guestPeerPack.json()) as {
      members: Array<{ id: string }>;
    };
    assert.ok(!guestPeerPackJson.members.some((m) => m.id === ownerId));
    assert.ok(guestPeerPackJson.members.some((m) => m.id === peerId));

    // 3. Lists: hidden owner's public list returns 403 with requiresAuth & restrictedForLoggedOut for guest;
    // private list stays plain 403 without requiresAuth; peer's list filters hidden member
    const guestOwnerList = await req(`/api/lists/${ownerListId}`);
    assert.equal(guestOwnerList.status, 403);
    assert.match(guestOwnerList.headers.get('vary') ?? '', /Cookie/i);
    const guestOwnerListJson = (await guestOwnerList.json()) as {
      error?: string;
      requiresAuth?: boolean;
      restrictedForLoggedOut?: boolean;
    };
    assert.equal(guestOwnerListJson.requiresAuth, true);
    assert.equal(guestOwnerListJson.restrictedForLoggedOut, true);

    const guestOwnerListMembers = await req(
      `/api/lists/${ownerListId}/members`,
    );
    assert.equal(guestOwnerListMembers.status, 403);
    const guestOwnerListMembersJson = (await guestOwnerListMembers.json()) as {
      requiresAuth?: boolean;
      restrictedForLoggedOut?: boolean;
    };
    assert.equal(guestOwnerListMembersJson.requiresAuth, true);
    assert.equal(guestOwnerListMembersJson.restrictedForLoggedOut, true);

    const guestOwnerPrivateList = await req(`/api/lists/${ownerPrivateListId}`);
    assert.equal(guestOwnerPrivateList.status, 403);
    const guestOwnerPrivateListJson = (await guestOwnerPrivateList.json()) as {
      requiresAuth?: boolean;
      restrictedForLoggedOut?: boolean;
    };
    assert.equal(guestOwnerPrivateListJson.requiresAuth, undefined);
    assert.equal(guestOwnerPrivateListJson.restrictedForLoggedOut, undefined);

    const authOwnerList = await req(`/api/lists/${ownerListId}`, {
      token: viewerToken,
    });
    assert.equal(authOwnerList.status, 200);

    const guestPeerListMembers = await req(`/api/lists/${peerListId}/members`);
    assert.equal(guestPeerListMembers.status, 200);
    const guestPeerListMembersJson = (await guestPeerListMembers.json()) as {
      members: Array<{ id: string }>;
    };
    assert.ok(!guestPeerListMembersJson.members.some((m) => m.id === ownerId));
    assert.ok(guestPeerListMembersJson.members.some((m) => m.id === peerId));

    // 4. Discover excludes hidden user & hidden user's starter pack for guests
    const guestDiscoverPacks = await req('/api/discover/starter-packs?limit=8');
    assert.equal(guestDiscoverPacks.status, 200);
    const guestDiscoverPacksJson = (await guestDiscoverPacks.json()) as {
      packs?: Array<{ id: string }>;
      starterPacks?: Array<{ id: string }>;
    };
    const discoverPackItems =
      guestDiscoverPacksJson.packs ?? guestDiscoverPacksJson.starterPacks ?? [];
    assert.ok(!discoverPackItems.some((p) => p.id === ownerPackId));

    const guestDiscoverUsers = await req(
      '/api/discover/recommended-users?limit=10',
    );
    assert.equal(guestDiscoverUsers.status, 200);
    const guestDiscoverUsersJson = (await guestDiscoverUsers.json()) as {
      users: Array<{ id: string }>;
    };
    assert.ok(!guestDiscoverUsersJson.users.some((u) => u.id === ownerId));
  });

  it('protects Edge SSR, Sitemaps, RSS feeds, and oEmbed/Embed endpoints from leaking hidden content', async () => {
    // 1. Edge SSR documents
    const userDoc = await buildUserSeoDocument(db, origin, ownerId);
    assert.equal(userDoc.robots, 'noindex, nofollow');
    assert.equal(userDoc.cacheControl, 'private, no-store');
    assert.equal(userDoc.varyCookie, true);
    assert.equal(userDoc.canonicalUrl, undefined);
    assert.equal(userDoc.jsonLd, undefined);
    assert.ok(!userDoc.description.includes(secretBio));
    assert.ok(!userDoc.fallbackHtml.includes(secretBio));

    const postDoc = await buildPostSeoDocument(db, origin, ownerPostId);
    assert.equal(postDoc.robots, 'noindex, nofollow');
    assert.equal(postDoc.cacheControl, 'private, no-store');
    assert.equal(postDoc.varyCookie, true);
    assert.equal(postDoc.canonicalUrl, undefined);
    assert.equal(postDoc.oembedUrl, undefined);
    assert.equal(postDoc.jsonLd, undefined);
    assert.ok(!postDoc.description.includes(secretTokenWord));
    assert.ok(!postDoc.fallbackHtml.includes(secretTokenWord));

    const packDoc = await buildStarterPackSeoDocument(db, origin, ownerPackId);
    assert.equal(packDoc.robots, 'noindex, nofollow');
    assert.equal(packDoc.cacheControl, 'private, no-store');
    assert.equal(packDoc.varyCookie, true);
    assert.ok(!packDoc.fallbackHtml.includes(secretTokenWord));

    const listDoc = await buildCuratedListSeoDocument(db, origin, ownerListId);
    assert.equal(listDoc.robots, 'noindex, nofollow');
    assert.equal(listDoc.cacheControl, 'private, no-store');
    assert.equal(listDoc.varyCookie, true);
    assert.ok(!listDoc.fallbackHtml.includes(secretTokenWord));

    // Home & Topic SSR exclude hidden author's posts
    const homeDoc = await buildHomeSeoDocument(db, origin);
    assert.ok(!homeDoc.fallbackHtml.includes(secretTokenWord));
    const topicDoc = await buildTopicSeoDocument(db, origin, sharedTag);
    assert.ok(!topicDoc.fallbackHtml.includes(secretTokenWord));

    // 2. Sitemaps exclude hidden user, exclusive tag, hidden post, hidden pack, hidden list
    const sitemapPosts = await (await req('/sitemap-posts-1.xml')).text();
    assert.ok(!sitemapPosts.includes(`/posts/${ownerPostId}`));
    assert.ok(sitemapPosts.includes(`/posts/${peerPostId}`));

    const sitemapUsers = await (await req('/sitemap-users-1.xml')).text();
    assert.ok(!sitemapUsers.includes(`/users/${ownerId}`));
    assert.ok(sitemapUsers.includes(`/users/${peerId}`));

    const sitemapTopics = await (await req('/sitemap-topics-1.xml')).text();
    assert.ok(!sitemapTopics.includes(exclusiveTag));
    assert.ok(sitemapTopics.includes(sharedTag));

    const sitemapPacks = await (
      await req('/sitemap-starter-packs-1.xml')
    ).text();
    assert.ok(!sitemapPacks.includes(`/starter-packs/${ownerPackId}`));
    assert.ok(sitemapPacks.includes(`/starter-packs/${peerPackId}`));

    const sitemapLists = await (await req('/sitemap-lists-1.xml')).text();
    assert.ok(!sitemapLists.includes(`/lists/${ownerListId}`));
    assert.ok(sitemapLists.includes(`/lists/${peerListId}`));

    // 3. RSS feeds
    const siteRss = await (await req('/rss.xml')).text();
    assert.ok(!siteRss.includes(ownerPostId));
    assert.ok(!siteRss.includes(secretTokenWord));

    const topicRss = await (await req(`/topics/${sharedTag}/rss.xml`)).text();
    assert.ok(!topicRss.includes(ownerPostId));
    assert.ok(topicRss.includes(peerPostId));

    const userRss = await req(`/users/${ownerId}/rss.xml`);
    assert.equal(userRss.status, 404);
    assert.match(
      userRss.headers.get('cache-control') ?? '',
      /private.*no-store/i,
    );
    assert.equal(userRss.headers.get('x-robots-tag'), 'noindex, nofollow');

    // 4. oEmbed & Embed
    const oembedRes = await req(
      `/api/oembed?url=${encodeURIComponent(`${origin}/posts/${ownerPostId}`)}`,
    );
    assert.equal(oembedRes.status, 404);

    const embedRes = await req(`/embed/posts/${ownerPostId}`);
    assert.equal(embedRes.status, 404);
  });

  it('reuses joined users table in guest GET /api/posts home, tag, search, and out-of-bounds fallbackCountQuery without correlated users subquery', async () => {
    invalidatePublicApiCache();
    invalidatePublicPostCountCache();

    const expectedGuestPublicCountRow = await db
      .prepare(
        "SELECT COUNT(*) AS total FROM posts p JOIN users u ON u.id = p.author_id WHERE p.visibility = 'public' AND p.parent_post_id IS NULL AND COALESCE(u.hide_from_logged_out, 0) = 0",
      )
      .first<{ total: number }>();
    const expectedGuestPublicTotal = Number(
      expectedGuestPublicCountRow?.total ?? 0,
    );

    const assertSingleUsersIndexLookupWithoutCorrelatedUsersSubquery = (
      planLines: string[],
      label: string,
    ) => {
      const planText = planLines.join('\n');
      const usersAutoindexMatches =
        planText.match(/sqlite_autoindex_users_1/g) ?? [];
      assert.equal(
        usersAutoindexMatches.length,
        1,
        `${label}: expected sqlite_autoindex_users_1 to appear once, got ${usersAutoindexMatches.length}:\n${planText}`,
      );
      assert.doesNotMatch(
        planText,
        /CORRELATED SCALAR SUBQUERY[\s\S]*sqlite_autoindex_users_1|u_hlo/i,
        `${label}: unexpected correlated users subquery in plan:\n${planText}`,
      );
    };

    // 1. Guest home feed
    const homeCaptured: CapturedQuery[] = [];
    const homeRes = await req('/api/posts?limit=20', {
      dbOverride: createTracingD1(db, homeCaptured),
    });
    assert.equal(homeRes.status, 200);
    const homeJson = (await homeRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.ok(!homeJson.posts.some((p) => p.id === ownerPostId));
    assert.ok(homeJson.posts.some((p) => p.id === peerPostId));
    assert.ok(homeJson.posts.some((p) => p.id === peerQuotePostId));
    assert.equal(homeJson.total, expectedGuestPublicTotal);

    const homeListQueries = homeCaptured.filter(
      (q) =>
        q.sql.includes('JOIN users u ON u.id = p.author_id') &&
        q.sql.includes('ORDER BY p.created_at DESC'),
    );
    assert.equal(homeListQueries.length, 1);
    assert.match(
      homeListQueries[0].sql,
      /COALESCE\(u\.hide_from_logged_out,\s*0\)\s*=\s*0/,
    );
    assert.doesNotMatch(homeListQueries[0].sql, /u_hlo/);
    const homePlan = await explainPlan(
      homeListQueries[0].sql,
      homeListQueries[0].params,
    );
    assertSingleUsersIndexLookupWithoutCorrelatedUsersSubquery(
      homePlan,
      'guest home listQuery',
    );

    // 2. Guest tag feed
    invalidatePublicApiCache();
    const tagCaptured: CapturedQuery[] = [];
    const tagRes = await req(`/api/posts?tag=${sharedTag}&limit=20`, {
      dbOverride: createTracingD1(db, tagCaptured),
    });
    assert.equal(tagRes.status, 200);
    const tagJson = (await tagRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.ok(!tagJson.posts.some((p) => p.id === ownerPostId));
    assert.ok(tagJson.posts.some((p) => p.id === peerPostId));
    assert.ok(tagJson.posts.some((p) => p.id === peerQuotePostId));
    assert.equal(tagJson.total, 2);

    const tagListQueries = tagCaptured.filter(
      (q) =>
        q.sql.includes('JOIN users u ON u.id = p.author_id') &&
        q.sql.includes('ORDER BY pt.post_created_at DESC'),
    );
    assert.equal(tagListQueries.length, 1);
    assert.match(
      tagListQueries[0].sql,
      /COALESCE\(u\.hide_from_logged_out,\s*0\)\s*=\s*0/,
    );
    assert.doesNotMatch(tagListQueries[0].sql, /u_hlo/);
    const tagPlan = await explainPlan(
      tagListQueries[0].sql,
      tagListQueries[0].params,
    );
    assertSingleUsersIndexLookupWithoutCorrelatedUsersSubquery(
      tagPlan,
      'guest tag listQuery',
    );

    // 3. Guest keyword search (triggers useWindowCount)
    const searchCaptured: CapturedQuery[] = [];
    const searchRes = await req(
      `/api/posts?q=${encodeURIComponent(sharedTag)}&limit=20`,
      { dbOverride: createTracingD1(db, searchCaptured) },
    );
    assert.equal(searchRes.status, 200);
    const searchJson = (await searchRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.ok(!searchJson.posts.some((p) => p.id === ownerPostId));
    assert.ok(searchJson.posts.some((p) => p.id === peerPostId));
    assert.ok(searchJson.posts.some((p) => p.id === peerQuotePostId));
    assert.equal(searchJson.total, 2);

    const searchListQueries = searchCaptured.filter(
      (q) =>
        q.sql.includes('COUNT(*) OVER() AS total_count') &&
        q.sql.includes('JOIN users u ON u.id = p.author_id'),
    );
    assert.equal(searchListQueries.length, 1);
    assert.doesNotMatch(searchListQueries[0].sql, /u_hlo/);
    const searchPlan = await explainPlan(
      searchListQueries[0].sql,
      searchListQueries[0].params,
    );
    assertSingleUsersIndexLookupWithoutCorrelatedUsersSubquery(
      searchPlan,
      'guest search listQuery',
    );

    // Hidden-author-only keyword returns 0 for guest, 1 for logged-in viewer
    const secretGuestSearch = await req(
      `/api/posts?q=${encodeURIComponent(secretTokenWord)}&limit=20`,
    );
    assert.equal(secretGuestSearch.status, 200);
    const secretGuestJson = (await secretGuestSearch.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.equal(secretGuestJson.posts.length, 0);
    assert.equal(secretGuestJson.total, 0);

    const secretAuthSearch = await req(
      `/api/posts?q=${encodeURIComponent(secretTokenWord)}&limit=20`,
      { token: viewerToken },
    );
    assert.equal(secretAuthSearch.status, 200);
    const secretAuthJson = (await secretAuthSearch.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.ok(secretAuthJson.posts.some((p) => p.id === ownerPostId));
    assert.equal(secretAuthJson.total, 1);

    // 4. Guest out-of-bounds pagination triggers fallbackCountQuery (useWindowCount + offset > 0 + empty page)
    const fallbackCaptured: CapturedQuery[] = [];
    const fallbackRes = await req(
      `/api/posts?q=${encodeURIComponent(sharedTag)}&limit=20&offset=50`,
      { dbOverride: createTracingD1(db, fallbackCaptured) },
    );
    assert.equal(fallbackRes.status, 200);
    const fallbackJson = (await fallbackRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(fallbackJson.posts.length, 0);
    assert.equal(fallbackJson.hasMore, false);
    assert.equal(fallbackJson.total, 2);

    const fallbackCountQueries = fallbackCaptured.filter((q) =>
      q.sql.startsWith('SELECT COUNT(*) AS total FROM'),
    );
    assert.equal(
      fallbackCountQueries.length,
      1,
      `Expected 1 fallbackCountQuery, got ${fallbackCountQueries.length}`,
    );
    assert.match(
      fallbackCountQueries[0].sql,
      /JOIN users u ON u\.id = p\.author_id/,
    );
    assert.match(
      fallbackCountQueries[0].sql,
      /COALESCE\(u\.hide_from_logged_out,\s*0\)\s*=\s*0/,
    );
    assert.doesNotMatch(fallbackCountQueries[0].sql, /u_hlo/);
    const fallbackPlan = await explainPlan(
      fallbackCountQueries[0].sql,
      fallbackCountQueries[0].params,
    );
    const fallbackPlanText = fallbackPlan.join('\n');
    assert.doesNotMatch(
      fallbackPlanText,
      /CORRELATED SCALAR SUBQUERY/i,
      `fallbackCountQuery should not have CORRELATED SCALAR SUBQUERY:\n${fallbackPlanText}`,
    );
    assertSingleUsersIndexLookupWithoutCorrelatedUsersSubquery(
      fallbackPlan,
      'guest fallbackCountQuery',
    );

    // 5. Guest out-of-bounds pagination with tag + keyword also joins users u cleanly
    const tagFallbackRes = await req(
      `/api/posts?tag=${sharedTag}&q=${encodeURIComponent(sharedTag)}&limit=20&offset=50`,
    );
    assert.equal(tagFallbackRes.status, 200);
    const tagFallbackJson = (await tagFallbackRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(tagFallbackJson.posts.length, 0);
    assert.equal(tagFallbackJson.hasMore, false);
    assert.equal(tagFallbackJson.total, 2);
  });

  it('restores guest visibility when hideFromLoggedOut is toggled back to false', async () => {
    const putRes = await req('/api/users/me/privacy', {
      method: 'PUT',
      token: ownerToken,
      body: { hideFromLoggedOut: false },
    });
    assert.equal(putRes.status, 200);
    const putJson = (await putRes.json()) as { hideFromLoggedOut: boolean };
    assert.equal(putJson.hideFromLoggedOut, false);

    const guestProfile = await req(`/api/users/${ownerId}`);
    assert.equal(guestProfile.status, 200);
    const guestProfileJson = (await guestProfile.json()) as {
      user: { bio: string; restrictedForLoggedOut?: boolean };
    };
    assert.equal(guestProfileJson.user.bio, secretBio);
    assert.equal(guestProfileJson.user.restrictedForLoggedOut, undefined);

    const guestPost = await req(`/api/posts/${ownerPostId}`);
    assert.equal(guestPost.status, 200);
  });
});
