import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { markerRoutes } from '../src/routes/markers';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/markers', markerRoutes);
app.route('/api/posts', postRoutes);

describe('Reading markers API (/api/markers) and posts anchor-context', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `rm_${Date.now()}`;
  const userAId = `${prefix}_user_a`;
  const userBId = `${prefix}_user_b`;
  const userAToken = `${prefix}_user_a_token`;
  const userBToken = `${prefix}_user_b_token`;
  const createdPostIds: string[] = [];

  async function requestApi(
    pathname: string,
    options?: {
      method?: string;
      body?: unknown;
      userToken?: string | null;
      contentType?: string;
    },
  ) {
    const headers = new Headers();
    if (options?.userToken) {
      headers.set('Cookie', `${USER_SESSION_COOKIE}=${options.userToken}`);
    }
    if (options?.body !== undefined) {
      headers.set('Content-Type', options.contentType ?? 'application/json');
    }
    const req = new Request(`http://127.0.0.1${pathname}`, {
      method: options?.method ?? 'GET',
      headers,
      ...(options?.body !== undefined
        ? {
            body:
              typeof options.body === 'string'
                ? options.body
                : JSON.stringify(options.body),
          }
        : {}),
    });
    return app.fetch(req, { DB: db } as AppEnv['Bindings']);
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    disposeProxy = proxy.dispose;
    db = proxy.env.DB;

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 3600_000).toISOString();
    const [userAHash, userBHash] = await Promise.all([
      sha256Hex(userAToken),
      sha256Hex(userBToken),
    ]);

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          userAId,
          `${prefix}_a@example.com`,
          `MarkerUserA_${prefix}`,
          'seed-a',
          now,
          now,
          userBId,
          `${prefix}_b@example.com`,
          `MarkerUserB_${prefix}`,
          'seed-b',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)`,
        )
        .bind(
          `${prefix}_sess_a`,
          userAId,
          userAHash,
          expiresAt,
          now,
          `${prefix}_sess_b`,
          userBId,
          userBHash,
          expiresAt,
          now,
        ),
    ]);

    // Seed 12 posts with future timestamps so they sit deterministically at the top of the timeline
    const baseMs = Date.parse('2099-01-01T12:00:00.000Z');
    const postStmts = [];
    for (let i = 0; i < 12; i += 1) {
      const postId = `${prefix}_post_${String(i).padStart(2, '0')}`;
      createdPostIds.push(postId);
      const createdAt = new Date(baseMs + i * 60_000).toISOString();
      postStmts.push(
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, created_at, updated_at)
             VALUES (?, ?, ?, 'public', ?, ?)`,
          )
          .bind(
            postId,
            userBId,
            `Content for marker test post ${i}`,
            createdAt,
            createdAt,
          ),
      );
    }
    await db.batch(postStmts);
  });

  after(async () => {
    try {
      const placeholders = createdPostIds.map(() => '?').join(', ');
      await db.batch([
        db
          .prepare('DELETE FROM user_reading_markers WHERE user_id IN (?, ?)')
          .bind(userAId, userBId),
        ...(createdPostIds.length > 0
          ? [
              db
                .prepare(`DELETE FROM posts WHERE id IN (${placeholders})`)
                .bind(...createdPostIds),
            ]
          : []),
        db
          .prepare('DELETE FROM sessions WHERE user_id IN (?, ?)')
          .bind(userAId, userBId),
        db
          .prepare('DELETE FROM users WHERE id IN (?, ?)')
          .bind(userAId, userBId),
      ]);
    } finally {
      await disposeProxy();
    }
  });

  it('rejects unauthenticated GET and POST /api/markers with 401', async () => {
    const getRes = await requestApi(
      '/api/markers?timeline[]=home&timeline[]=notifications',
    );
    assert.equal(getRes.status, 401);

    const postRes = await requestApi('/api/markers', {
      method: 'POST',
      body: {
        home: {
          last_read_id: createdPostIds[0],
          last_read_at: '2099-01-01T12:00:00.000Z',
        },
      },
    });
    assert.equal(postRes.status, 401);
  });

  it('creates, reads, and advances home & notifications markers with optimistic locking and anti-regression', async () => {
    // Initially empty
    const emptyRes = await requestApi(
      '/api/markers?timeline[]=home&timeline[]=notifications',
      { userToken: userAToken },
    );
    assert.equal(emptyRes.status, 200);
    const emptyData = (await emptyRes.json()) as Record<string, unknown>;
    assert.deepEqual(emptyData, {});

    // Create initial markers for both home and notifications (also supports text/plain sendBeacon body)
    const t1 = '2099-01-01T12:03:00.000Z';
    const n1 = '2099-01-01T12:04:00.000Z';
    const createRes = await requestApi('/api/markers', {
      method: 'POST',
      userToken: userAToken,
      contentType: 'text/plain',
      body: JSON.stringify({
        home: { last_read_id: createdPostIds[3], last_read_at: t1 },
        notifications: { last_read_id: `${prefix}_notif_1`, last_read_at: n1 },
      }),
    });
    assert.equal(createRes.status, 200);
    const created = (await createRes.json()) as Record<
      string,
      {
        last_read_id: string;
        last_read_at: string;
        version: number;
        updated_at: string;
      }
    >;
    assert.equal(created.home.last_read_id, createdPostIds[3]);
    assert.equal(created.home.last_read_at, t1);
    assert.equal(created.home.version, 1);
    assert.ok(created.home.updated_at);
    assert.equal(created.notifications.last_read_id, `${prefix}_notif_1`);
    assert.equal(created.notifications.version, 1);

    // GET returns both dimensions
    const getRes = await requestApi(
      '/api/markers?timeline[]=home&timeline[]=notifications',
      { userToken: userAToken },
    );
    assert.equal(getRes.status, 200);
    const fetched = (await getRes.json()) as typeof created;
    assert.equal(fetched.home.last_read_id, createdPostIds[3]);
    assert.equal(fetched.notifications.last_read_id, `${prefix}_notif_1`);

    // Forward advancement with matching version increments version to 2
    const t2 = '2099-01-01T12:08:00.000Z';
    const advanceRes = await requestApi('/api/markers', {
      method: 'POST',
      userToken: userAToken,
      body: {
        home: {
          last_read_id: createdPostIds[8],
          last_read_at: t2,
          version: 1,
        },
      },
    });
    assert.equal(advanceRes.status, 200);
    const advanced = (await advanceRes.json()) as typeof created;
    assert.equal(advanced.home.last_read_id, createdPostIds[8]);
    assert.equal(advanced.home.version, 2);

    // Older timestamp submission from a stale tab does NOT regress progress or bump version
    const regressRes = await requestApi('/api/markers', {
      method: 'POST',
      userToken: userAToken,
      body: {
        home: {
          last_read_id: createdPostIds[2],
          last_read_at: '2099-01-01T12:02:00.000Z',
          version: 2,
        },
      },
    });
    assert.equal(regressRes.status, 200);
    const regressed = (await regressRes.json()) as typeof created;
    assert.equal(regressed.home.last_read_id, createdPostIds[8]);
    assert.equal(regressed.home.version, 2);

    // Stale version submission (version 1 < server version 2) does NOT overwrite even with newer timestamp
    const staleVersionRes = await requestApi('/api/markers', {
      method: 'POST',
      userToken: userAToken,
      body: {
        home: {
          last_read_id: createdPostIds[10],
          last_read_at: '2099-01-01T12:10:00.000Z',
          version: 1,
        },
      },
    });
    assert.equal(staleVersionRes.status, 200);
    const staleResult = (await staleVersionRes.json()) as typeof created;
    assert.equal(staleResult.home.last_read_id, createdPostIds[8]);
    assert.equal(staleResult.home.version, 2);

    // Explicit reset with current version succeeds and increments version
    const resetRes = await requestApi('/api/markers', {
      method: 'POST',
      userToken: userAToken,
      body: {
        home: {
          last_read_id: createdPostIds[4],
          last_read_at: '2099-01-01T12:04:00.000Z',
          version: 2,
          reset: true,
        },
      },
    });
    assert.equal(resetRes.status, 200);
    const resetData = (await resetRes.json()) as typeof created;
    assert.equal(resetData.home.last_read_id, createdPostIds[4]);
    assert.equal(resetData.home.version, 3);

    // Invalid timeline dimension returns 400
    const badRes = await requestApi('/api/markers?timeline[]=invalid_dim', {
      userToken: userAToken,
    });
    assert.equal(badRes.status, 400);

    // Notifications marker without explicit last_read_at resolves from notifications.created_at via recipient_id
    const notifFallbackId = `${prefix}_notif_fallback`;
    const notifFallbackAt = '2099-01-01T12:15:00.000Z';
    await db
      .prepare(
        `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, is_read, created_at)
         VALUES (?, ?, ?, 'follow', NULL, 0, ?)`,
      )
      .bind(notifFallbackId, userAId, userBId, notifFallbackAt)
      .run();
    try {
      const notifNoAtRes = await requestApi('/api/markers', {
        method: 'POST',
        userToken: userAToken,
        body: {
          notifications: { last_read_id: notifFallbackId, version: 1 },
        },
      });
      assert.equal(notifNoAtRes.status, 200);
      const notifNoAtData = (await notifNoAtRes.json()) as typeof created;
      assert.equal(notifNoAtData.notifications.last_read_id, notifFallbackId);
      assert.equal(notifNoAtData.notifications.last_read_at, notifFallbackAt);
      assert.equal(notifNoAtData.notifications.version, 2);
    } finally {
      await db
        .prepare('DELETE FROM notifications WHERE id = ?')
        .bind(notifFallbackId)
        .run();
    }
  });

  it('locates anchor context window via GET /api/posts/anchor-context and falls back on deleted anchor', async () => {
    // Anchor at post index 4 (posts 11..5 are 7 newer posts above it, posts 3..0 are older)
    const targetAnchorId = createdPostIds[4];
    const ctxRes = await requestApi(
      `/api/posts/anchor-context?anchorId=${encodeURIComponent(targetAnchorId)}&sort=latest&before=2&after=3`,
      { userToken: userAToken },
    );
    assert.equal(ctxRes.status, 200);
    const ctx = (await ctxRes.json()) as {
      posts: Array<{ id: string }>;
      anchorFound: boolean;
      fallbackByTimestamp: boolean;
      resolvedAnchorId: string | null;
      hasNewer: boolean;
      hasOlder: boolean;
      newerCount: number;
    };
    assert.equal(ctx.anchorFound, true);
    assert.equal(ctx.fallbackByTimestamp, false);
    assert.equal(ctx.resolvedAnchorId, targetAnchorId);
    assert.equal(ctx.hasNewer, true);
    assert.equal(ctx.newerCount, 7);
    assert.equal(
      (ctx as { remainingNewerCount?: number }).remainingNewerCount,
      5,
    );
    // Expected order DESC: post_06, post_05, post_04 (anchor), post_03, post_02, post_01
    assert.deepEqual(
      ctx.posts.map((p) => p.id),
      [
        createdPostIds[6],
        createdPostIds[5],
        createdPostIds[4],
        createdPostIds[3],
        createdPostIds[2],
        createdPostIds[1],
      ],
    );

    // Bidirectional cursor pagination: upward (direction=newer) from top of anchor window (post_06)
    const newerPage1Res = await requestApi(
      `/api/posts/anchor-context?direction=newer&cursorId=${encodeURIComponent(createdPostIds[6])}&cursorAt=${encodeURIComponent('2099-01-01T12:06:00.000Z')}&sort=latest&limit=3`,
      { userToken: userAToken },
    );
    assert.equal(newerPage1Res.status, 200);
    const newerPage1 = (await newerPage1Res.json()) as typeof ctx & {
      remainingNewerCount?: number;
    };
    assert.deepEqual(
      newerPage1.posts.map((p) => p.id),
      [createdPostIds[9], createdPostIds[8], createdPostIds[7]],
    );
    assert.equal(newerPage1.hasNewer, true);
    assert.equal(newerPage1.newerCount, 2);
    assert.equal(newerPage1.remainingNewerCount, 2);

    const newerPage2Res = await requestApi(
      `/api/posts/anchor-context?direction=newer&cursorId=${encodeURIComponent(createdPostIds[9])}&cursorAt=${encodeURIComponent('2099-01-01T12:09:00.000Z')}&sort=latest&limit=3`,
      { userToken: userAToken },
    );
    assert.equal(newerPage2Res.status, 200);
    const newerPage2 = (await newerPage2Res.json()) as typeof ctx & {
      remainingNewerCount?: number;
    };
    assert.deepEqual(
      newerPage2.posts.map((p) => p.id),
      [createdPostIds[11], createdPostIds[10]],
    );
    assert.equal(newerPage2.hasNewer, false);
    assert.equal(newerPage2.newerCount, 0);
    assert.equal(newerPage2.remainingNewerCount, 0);

    // Bidirectional cursor pagination: downward (direction=older) from post_03
    const olderPage1Res = await requestApi(
      `/api/posts/anchor-context?direction=older&cursorId=${encodeURIComponent(createdPostIds[3])}&cursorAt=${encodeURIComponent('2099-01-01T12:03:00.000Z')}&sort=latest&limit=2`,
      { userToken: userAToken },
    );
    assert.equal(olderPage1Res.status, 200);
    const olderPage1 = (await olderPage1Res.json()) as typeof ctx;
    assert.deepEqual(
      olderPage1.posts.map((p) => p.id),
      [createdPostIds[2], createdPostIds[1]],
    );
    assert.equal(olderPage1.hasOlder, true);

    const olderPage2Res = await requestApi(
      `/api/posts/anchor-context?direction=older&cursorId=${encodeURIComponent(createdPostIds[1])}&cursorAt=${encodeURIComponent('2099-01-01T12:01:00.000Z')}&sort=latest&limit=2`,
      { userToken: userAToken },
    );
    assert.equal(olderPage2Res.status, 200);
    const olderPage2 = (await olderPage2Res.json()) as typeof ctx;
    assert.equal(olderPage2.posts[0]?.id, createdPostIds[0]);

    // Validation on invalid directional params
    const badDirectionRes = await requestApi(
      '/api/posts/anchor-context?direction=sideways&cursorAt=2099-01-01T12:00:00.000Z',
      { userToken: userAToken },
    );
    assert.equal(badDirectionRes.status, 400);

    const missingCursorAtRes = await requestApi(
      '/api/posts/anchor-context?direction=newer&limit=5',
      { userToken: userAToken },
    );
    assert.equal(missingCursorAtRes.status, 400);

    const badLimitRes = await requestApi(
      '/api/posts/anchor-context?direction=older&cursorAt=2099-01-01T12:00:00.000Z&limit=99',
      { userToken: userAToken },
    );
    assert.equal(badLimitRes.status, 400);

    // Deleted/missing anchor falls back to closest post at or before anchorAt
    const deletedCtxRes = await requestApi(
      `/api/posts/anchor-context?anchorId=nonexistent_deleted_post&anchorAt=${encodeURIComponent('2099-01-01T12:05:30.000Z')}&sort=latest&before=1&after=1`,
      { userToken: userAToken },
    );
    assert.equal(deletedCtxRes.status, 200);
    const deletedCtx = (await deletedCtxRes.json()) as typeof ctx;
    assert.equal(deletedCtx.anchorFound, false);
    assert.equal(deletedCtx.fallbackByTimestamp, true);
    assert.equal(deletedCtx.resolvedAnchorId, createdPostIds[5]);

    // Existing GET /api/posts limit/offset and /api/posts/new-count contracts remain intact
    const listRes = await requestApi('/api/posts?sort=latest&limit=3&offset=0');
    assert.equal(listRes.status, 200);
    const listData = (await listRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(listData.posts.length, 3);
    assert.equal(typeof listData.total, 'number');
    assert.equal(typeof listData.hasMore, 'boolean');

    const newCountRes = await requestApi(
      `/api/posts/new-count?sort=latest&afterAt=${encodeURIComponent('2099-01-01T12:08:00.000Z')}&afterId=${encodeURIComponent(createdPostIds[8])}`,
      { userToken: userAToken },
    );
    assert.equal(newCountRes.status, 200);
    const newCountData = (await newCountRes.json()) as {
      mode: string;
      count: number;
    };
    assert.equal(newCountData.mode, 'count');
    assert.equal(newCountData.count, 3);
  });
});
