import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { markerRoutes } from '../src/routes/markers';
import {
  ANCHOR_CONTEXT_NEWER_COUNT_CAP,
  ANCHOR_CONTEXT_NEWER_COUNT_SCAN_LIMIT,
  buildAfterCursorClause,
  buildAnchorContextNewerCountSpec,
  buildAnchorContextSelectSpecs,
  buildBeforeCursorClause,
  postRoutes,
} from '../src/routes/posts';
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

  it('preserves strict (created_at, id) ordering across same-second ties for latest and following cursors', async () => {
    const tiePrefix = `${prefix}_tie`;
    const tieTimestamp = '2099-02-01T12:00:00.000Z';
    const beforeTimestamp = '2099-02-01T11:59:59.000Z';
    const afterTimestamp = '2099-02-01T12:00:01.000Z';
    const now = new Date().toISOString();

    const tiePosts = [
      { id: `${tiePrefix}_00_before`, authorId: userBId, ts: beforeTimestamp },
      { id: `${tiePrefix}_01`, authorId: userAId, ts: tieTimestamp },
      { id: `${tiePrefix}_02`, authorId: userBId, ts: tieTimestamp },
      { id: `${tiePrefix}_03`, authorId: userAId, ts: tieTimestamp },
      { id: `${tiePrefix}_04`, authorId: userBId, ts: tieTimestamp },
      { id: `${tiePrefix}_05`, authorId: userAId, ts: tieTimestamp },
      { id: `${tiePrefix}_06_after`, authorId: userBId, ts: afterTimestamp },
    ];

    await db.batch([
      db
        .prepare(
          `INSERT OR IGNORE INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(userAId, userBId, now),
      ...tiePosts.map((item) =>
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, created_at, updated_at)
             VALUES (?, ?, ?, 'public', ?, ?)`,
          )
          .bind(
            item.id,
            item.authorId,
            `Same-second tie post ${item.id}`,
            item.ts,
            item.ts,
          ),
      ),
    ]);

    try {
      for (const sort of ['latest', 'following'] as const) {
        // Around tie_03: newer = [05, 04], anchor = 03, older = [02, 01]
        const aroundRes = await requestApi(
          `/api/posts/anchor-context?anchorId=${encodeURIComponent(`${tiePrefix}_03`)}&sort=${sort}&before=2&after=2`,
          { userToken: userAToken },
        );
        assert.equal(aroundRes.status, 200);
        const aroundData = (await aroundRes.json()) as {
          posts: Array<{ id: string }>;
          resolvedAnchorId: string | null;
          hasNewer: boolean;
          hasOlder: boolean;
          newerCount: number;
          newerCountCapped?: boolean;
        };
        assert.equal(aroundData.resolvedAnchorId, `${tiePrefix}_03`);
        assert.deepEqual(
          aroundData.posts.map((p) => p.id),
          [
            `${tiePrefix}_05`,
            `${tiePrefix}_04`,
            `${tiePrefix}_03`,
            `${tiePrefix}_02`,
            `${tiePrefix}_01`,
          ],
        );
        assert.equal(aroundData.hasNewer, true);
        assert.equal(aroundData.hasOlder, true);
        assert.equal(aroundData.newerCount, 3);
        assert.equal(aroundData.newerCountCapped, false);

        // Upward pagination across same-second boundary without duplicates or omissions
        const up1Res = await requestApi(
          `/api/posts/anchor-context?direction=newer&cursorId=${encodeURIComponent(`${tiePrefix}_02`)}&cursorAt=${encodeURIComponent(tieTimestamp)}&sort=${sort}&limit=2`,
          { userToken: userAToken },
        );
        assert.equal(up1Res.status, 200);
        const up1 = (await up1Res.json()) as typeof aroundData;
        assert.deepEqual(
          up1.posts.map((p) => p.id),
          [`${tiePrefix}_04`, `${tiePrefix}_03`],
        );
        assert.equal(up1.hasNewer, true);
        assert.equal(up1.newerCount, 2);

        const up2Res = await requestApi(
          `/api/posts/anchor-context?direction=newer&cursorId=${encodeURIComponent(`${tiePrefix}_04`)}&cursorAt=${encodeURIComponent(tieTimestamp)}&sort=${sort}&limit=2`,
          { userToken: userAToken },
        );
        assert.equal(up2Res.status, 200);
        const up2 = (await up2Res.json()) as typeof aroundData;
        assert.deepEqual(
          up2.posts.map((p) => p.id),
          [`${tiePrefix}_06_after`, `${tiePrefix}_05`],
        );
        assert.equal(up2.hasNewer, false);
        assert.equal(up2.newerCount, 0);

        // Downward pagination across same-second boundary without duplicates or omissions
        const down1Res = await requestApi(
          `/api/posts/anchor-context?direction=older&cursorId=${encodeURIComponent(`${tiePrefix}_04`)}&cursorAt=${encodeURIComponent(tieTimestamp)}&sort=${sort}&limit=2`,
          { userToken: userAToken },
        );
        assert.equal(down1Res.status, 200);
        const down1 = (await down1Res.json()) as typeof aroundData;
        assert.deepEqual(
          down1.posts.map((p) => p.id),
          [`${tiePrefix}_03`, `${tiePrefix}_02`],
        );
        assert.equal(down1.hasOlder, true);

        const down2Res = await requestApi(
          `/api/posts/anchor-context?direction=older&cursorId=${encodeURIComponent(`${tiePrefix}_02`)}&cursorAt=${encodeURIComponent(tieTimestamp)}&sort=${sort}&limit=2`,
          { userToken: userAToken },
        );
        assert.equal(down2Res.status, 200);
        const down2 = (await down2Res.json()) as typeof aroundData;
        assert.deepEqual(
          down2.posts.map((p) => p.id),
          [`${tiePrefix}_01`, `${tiePrefix}_00_before`],
        );
      }
    } finally {
      const tiePlaceholders = tiePosts.map(() => '?').join(', ');
      await db.batch([
        db
          .prepare(`DELETE FROM posts WHERE id IN (${tiePlaceholders})`)
          .bind(...tiePosts.map((p) => p.id)),
        db
          .prepare(
            'DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?',
          )
          .bind(userAId, userBId),
      ]);
    }
  });

  it('enforces following visibility, reply preference, and safety filters on sort=following anchor-context', async () => {
    const folPrefix = `${prefix}_fol`;
    const userCId = `${folPrefix}_unfollowed`;
    const userDId = `${folPrefix}_muted_followed`;
    const now = new Date().toISOString();
    const mutedWordId = `${folPrefix}_mw_1`;
    const mutedKeyword = `secretmute_${folPrefix}`;

    // Unauthenticated sort=following must return 401
    const unauthRes = await requestApi(
      `/api/posts/anchor-context?anchorId=${encodeURIComponent(createdPostIds[0])}&sort=following`,
    );
    assert.equal(unauthRes.status, 401);

    const baseMs = Date.parse('2099-03-01T12:00:00.000Z');
    const tsAt = (idx: number) => new Date(baseMs + idx * 60_000).toISOString();

    const pSelfPublic = `${folPrefix}_01_self_pub`;
    const pSelfFollowers = `${folPrefix}_02_self_fol`;
    const pFollowedUnlisted = `${folPrefix}_03_fol_unlisted`;
    const pFollowedFollowers = `${folPrefix}_04_fol_followers`;
    const pUnfollowedFollowers = `${folPrefix}_05_unfol_followers`;
    const pUnfollowedPublic = `${folPrefix}_06_unfol_public`;
    const pMutedAuthor = `${folPrefix}_07_muted_author`;
    const pHiddenPost = `${folPrefix}_08_hidden_post`;
    const pMutedWordPost = `${folPrefix}_09_muted_word`;
    const pFollowedReply = `${folPrefix}_10_fol_reply`;
    const pSelfUnlisted = `${folPrefix}_11_self_unlisted`;

    const allFolPostIds = [
      pSelfPublic,
      pSelfFollowers,
      pFollowedUnlisted,
      pFollowedFollowers,
      pUnfollowedFollowers,
      pUnfollowedPublic,
      pMutedAuthor,
      pHiddenPost,
      pMutedWordPost,
      pFollowedReply,
      pSelfUnlisted,
    ];

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          userCId,
          `${folPrefix}_c@example.com`,
          `Unfollowed_${folPrefix}`,
          'seed-c',
          now,
          now,
          userDId,
          `${folPrefix}_d@example.com`,
          `MutedFollowed_${folPrefix}`,
          'seed-d',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT OR IGNORE INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?), (?, ?, ?)`,
        )
        .bind(userAId, userBId, now, userAId, userDId, now),
      db
        .prepare(
          `INSERT INTO user_mutes (muter_id, muted_id, mute_notifications, created_at)
           VALUES (?, ?, 1, ?)`,
        )
        .bind(userAId, userDId, now),
      db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, created_at)
           VALUES (?, ?, ?, 'both', 'all', ?)`,
        )
        .bind(mutedWordId, userAId, mutedKeyword, now),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, visibility, parent_post_id, created_at, updated_at)
           VALUES
             (?, ?, 'self public', 'public', NULL, ?, ?),
             (?, ?, 'self followers', 'followers', NULL, ?, ?),
             (?, ?, 'followed unlisted', 'unlisted', NULL, ?, ?),
             (?, ?, 'followed followers', 'followers', NULL, ?, ?),
             (?, ?, 'unfollowed followers secret', 'followers', NULL, ?, ?),
             (?, ?, 'unfollowed public', 'public', NULL, ?, ?),
             (?, ?, 'muted followed author post', 'public', NULL, ?, ?),
             (?, ?, 'hidden followed post', 'public', NULL, ?, ?),
             (?, ?, ?, 'public', NULL, ?, ?),
             (?, ?, 'followed reply', 'public', ?, ?, ?),
             (?, ?, 'self unlisted', 'unlisted', NULL, ?, ?)`,
        )
        .bind(
          pSelfPublic,
          userAId,
          tsAt(1),
          tsAt(1),
          pSelfFollowers,
          userAId,
          tsAt(2),
          tsAt(2),
          pFollowedUnlisted,
          userBId,
          tsAt(3),
          tsAt(3),
          pFollowedFollowers,
          userBId,
          tsAt(4),
          tsAt(4),
          pUnfollowedFollowers,
          userCId,
          tsAt(5),
          tsAt(5),
          pUnfollowedPublic,
          userCId,
          tsAt(6),
          tsAt(6),
          pMutedAuthor,
          userDId,
          tsAt(7),
          tsAt(7),
          pHiddenPost,
          userBId,
          tsAt(8),
          tsAt(8),
          pMutedWordPost,
          userBId,
          `contains ${mutedKeyword} keyword`,
          tsAt(9),
          tsAt(9),
          pFollowedReply,
          userBId,
          pFollowedUnlisted,
          tsAt(10),
          tsAt(10),
          pSelfUnlisted,
          userAId,
          tsAt(11),
          tsAt(11),
        ),
      db
        .prepare(
          `INSERT INTO user_hidden_posts (user_id, post_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(userAId, pHiddenPost, now),
    ]);

    try {
      // Anchor at pFollowedFollowers: should include self & followed public/unlisted/followers + reply,
      // and exclude unfollowed (both public & followers), muted author, hidden post, and muted-word post.
      const ctxRes = await requestApi(
        `/api/posts/anchor-context?anchorId=${encodeURIComponent(pFollowedFollowers)}&sort=following&before=10&after=3`,
        { userToken: userAToken },
      );
      assert.equal(ctxRes.status, 200);
      const ctx = (await ctxRes.json()) as {
        posts: Array<{ id: string }>;
        anchorFound: boolean;
        fallbackByTimestamp: boolean;
        resolvedAnchorId: string | null;
        newerCount: number;
      };
      assert.equal(ctx.anchorFound, true);
      assert.equal(ctx.resolvedAnchorId, pFollowedFollowers);
      assert.equal(ctx.newerCount, 2);
      assert.deepEqual(
        ctx.posts.map((p) => p.id),
        [
          pSelfUnlisted,
          pFollowedReply,
          pFollowedFollowers,
          pFollowedUnlisted,
          pSelfFollowers,
          pSelfPublic,
        ],
      );

      // Attempting to anchor directly on unfollowed user's followers-only post must NOT resolve it
      const leakedRes = await requestApi(
        `/api/posts/anchor-context?anchorId=${encodeURIComponent(pUnfollowedFollowers)}&anchorAt=${encodeURIComponent(tsAt(5))}&sort=following&before=2&after=1`,
        { userToken: userAToken },
      );
      assert.equal(leakedRes.status, 200);
      const leaked = (await leakedRes.json()) as typeof ctx;
      assert.equal(leaked.anchorFound, false);
      assert.equal(leaked.fallbackByTimestamp, true);
      assert.equal(leaked.resolvedAnchorId, pFollowedFollowers);
      assert.ok(!leaked.posts.some((p) => p.id === pUnfollowedFollowers));

      // Enabling following_hide_replies hides pFollowedReply in sort=following
      await db
        .prepare('UPDATE users SET following_hide_replies = 1 WHERE id = ?')
        .bind(userAId)
        .run();
      const hideRepliesRes = await requestApi(
        `/api/posts/anchor-context?anchorId=${encodeURIComponent(pFollowedFollowers)}&sort=following&before=10&after=3`,
        { userToken: userAToken },
      );
      assert.equal(hideRepliesRes.status, 200);
      const hideReplies = (await hideRepliesRes.json()) as typeof ctx;
      assert.equal(hideReplies.newerCount, 1);
      assert.deepEqual(
        hideReplies.posts.map((p) => p.id),
        [
          pSelfUnlisted,
          pFollowedFollowers,
          pFollowedUnlisted,
          pSelfFollowers,
          pSelfPublic,
        ],
      );
    } finally {
      const placeholders = allFolPostIds.map(() => '?').join(', ');
      await db.batch([
        db
          .prepare('UPDATE users SET following_hide_replies = 0 WHERE id = ?')
          .bind(userAId),
        db
          .prepare('DELETE FROM user_hidden_posts WHERE user_id = ?')
          .bind(userAId),
        db
          .prepare('DELETE FROM user_muted_words WHERE id = ?')
          .bind(mutedWordId),
        db.prepare('DELETE FROM user_mutes WHERE muter_id = ?').bind(userAId),
        db
          .prepare('DELETE FROM user_follows WHERE follower_id = ?')
          .bind(userAId),
        db
          .prepare(`DELETE FROM posts WHERE id IN (${placeholders})`)
          .bind(...allFolPostIds),
        db
          .prepare('DELETE FROM users WHERE id IN (?, ?)')
          .bind(userCId, userDId),
      ]);
    }
  });

  it('caps newerCount at 50 (scanning at most 51 rows) when more than 50 newer posts exist', async () => {
    const capPrefix = `${prefix}_cap`;
    const now = new Date().toISOString();
    const baseMs = Date.parse('2099-04-01T12:00:00.000Z');
    // Seed 56 posts: index 0 is anchor, indices 1..55 are 55 newer posts above index 0
    const capPostIds: string[] = [];
    const stmts: D1PreparedStatement[] = [
      db
        .prepare(
          `INSERT OR IGNORE INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(userAId, userBId, now),
    ];

    for (let i = 0; i < 56; i += 1) {
      const postId = `${capPrefix}_${String(i).padStart(2, '0')}`;
      capPostIds.push(postId);
      const createdAt = new Date(baseMs + i * 1000).toISOString();
      const authorId = i % 2 === 0 ? userAId : userBId;
      stmts.push(
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, created_at, updated_at)
             VALUES (?, ?, ?, 'public', ?, ?)`,
          )
          .bind(postId, authorId, `Cap test post ${i}`, createdAt, createdAt),
      );
    }
    await db.batch(stmts);

    try {
      for (const sort of ['latest', 'following'] as const) {
        // 55 newer posts above index 0 -> capped at 50 with newerCountCapped=true
        const cappedRes = await requestApi(
          `/api/posts/anchor-context?anchorId=${encodeURIComponent(capPostIds[0])}&sort=${sort}&before=3&after=1`,
          { userToken: userAToken },
        );
        assert.equal(cappedRes.status, 200);
        const capped = (await cappedRes.json()) as {
          posts: Array<{ id: string }>;
          hasNewer: boolean;
          newerCount: number;
          remainingNewerCount?: number;
          newerCountCapped?: boolean;
        };
        assert.equal(capped.hasNewer, true);
        assert.equal(capped.newerCount, ANCHOR_CONTEXT_NEWER_COUNT_CAP);
        assert.equal(
          capped.remainingNewerCount,
          ANCHOR_CONTEXT_NEWER_COUNT_CAP - 3,
        );
        assert.equal(capped.newerCountCapped, true);

        // Exactly 50 newer posts above index 5 -> exact 50 with newerCountCapped=false
        const exact50Res = await requestApi(
          `/api/posts/anchor-context?anchorId=${encodeURIComponent(capPostIds[5])}&sort=${sort}&before=2&after=1`,
          { userToken: userAToken },
        );
        assert.equal(exact50Res.status, 200);
        const exact50 = (await exact50Res.json()) as typeof capped;
        assert.equal(exact50.hasNewer, true);
        assert.equal(exact50.newerCount, 50);
        assert.equal(exact50.remainingNewerCount, 48);
        assert.equal(exact50.newerCountCapped, false);

        // direction=newer from index 0 with >50 posts above cursor -> capped and hasNewer=true
        const dirNewerRes = await requestApi(
          `/api/posts/anchor-context?direction=newer&cursorId=${encodeURIComponent(capPostIds[0])}&cursorAt=${encodeURIComponent(new Date(baseMs).toISOString())}&sort=${sort}&limit=5`,
          { userToken: userAToken },
        );
        assert.equal(dirNewerRes.status, 200);
        const dirNewer = (await dirNewerRes.json()) as typeof capped;
        assert.equal(dirNewer.hasNewer, true);
        assert.equal(dirNewer.newerCountCapped, true);
        assert.equal(dirNewer.newerCount, ANCHOR_CONTEXT_NEWER_COUNT_CAP - 5);
      }
    } finally {
      const placeholders = capPostIds.map(() => '?').join(', ');
      await db.batch([
        db
          .prepare(`DELETE FROM posts WHERE id IN (${placeholders})`)
          .bind(...capPostIds),
        db
          .prepare(
            'DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?',
          )
          .bind(userAId, userBId),
      ]);
    }
  });

  it('uses index range scans without MULTI-INDEX OR or unbounded temp B-tree in parameterized EXPLAIN QUERY PLAN', async () => {
    const pivotAt = '2099-01-01T12:04:00.000Z';
    const pivotId = createdPostIds[4];
    const newerCursor = buildAfterCursorClause(
      'p.created_at',
      'p.id',
      pivotAt,
      pivotId,
    );
    const olderCursor = buildBeforeCursorClause(
      'p.created_at',
      'p.id',
      pivotAt,
      pivotId,
    );

    const explainDetails = async (
      sql: string,
      params: (string | number)[],
    ): Promise<string[]> => {
      const res = await db
        .prepare(`EXPLAIN QUERY PLAN ${sql}`)
        .bind(...params)
        .all<{ detail: string }>();
      return (res.results ?? []).map((row) => row.detail);
    };

    // 1. sort=latest newerQuery -> idx_posts_visibility_created_at with created_at>?
    const [latestNewerSpec] = buildAnchorContextSelectSpecs({
      sort: 'latest',
      viewerId: userAId,
      commonConditions: [],
      commonParams: [],
      extraConditions: newerCursor.clauses,
      extraParams: newerCursor.params,
      order: 'asc',
      limit: 6,
    });
    const latestNewerPlan = await explainDetails(
      latestNewerSpec.sql,
      latestNewerSpec.params,
    );
    assert.ok(
      latestNewerPlan.some(
        (line) =>
          line.includes('idx_posts_visibility_created_at') &&
          line.includes('visibility=?') &&
          line.includes('created_at>?'),
      ),
      `Expected idx_posts_visibility_created_at range seek for latest newerQuery, got: ${latestNewerPlan.join(' | ')}`,
    );
    assert.ok(
      !latestNewerPlan.some((line) =>
        line.includes('USE TEMP B-TREE FOR ORDER BY'),
      ),
      `Unexpected full temp B-tree for latest newerQuery: ${latestNewerPlan.join(' | ')}`,
    );

    // 2. sort=latest olderQuery -> idx_posts_visibility_created_at with created_at<?
    const [latestOlderSpec] = buildAnchorContextSelectSpecs({
      sort: 'latest',
      viewerId: userAId,
      commonConditions: [],
      commonParams: [],
      extraConditions: olderCursor.clauses,
      extraParams: olderCursor.params,
      order: 'desc',
      limit: 15,
    });
    const latestOlderPlan = await explainDetails(
      latestOlderSpec.sql,
      latestOlderSpec.params,
    );
    assert.ok(
      latestOlderPlan.some(
        (line) =>
          line.includes('idx_posts_visibility_created_at') &&
          line.includes('visibility=?') &&
          line.includes('created_at<?'),
      ),
      `Expected idx_posts_visibility_created_at range seek for latest olderQuery, got: ${latestOlderPlan.join(' | ')}`,
    );
    assert.ok(
      !latestOlderPlan.some((line) =>
        line.includes('USE TEMP B-TREE FOR ORDER BY'),
      ),
      `Unexpected full temp B-tree for latest olderQuery: ${latestOlderPlan.join(' | ')}`,
    );

    // 3. sort=latest newerCount -> bounded LIMIT 51 + idx_posts_visibility_created_at range seek
    const latestCountSpec = buildAnchorContextNewerCountSpec({
      sort: 'latest',
      viewerId: userAId,
      commonConditions: [],
      commonParams: [],
      cursorConditions: newerCursor.clauses,
      cursorParams: newerCursor.params,
    });
    assert.equal(
      latestCountSpec.params.at(-1),
      ANCHOR_CONTEXT_NEWER_COUNT_SCAN_LIMIT,
    );
    const latestCountPlan = await explainDetails(
      latestCountSpec.sql,
      latestCountSpec.params,
    );
    assert.ok(
      latestCountPlan.some(
        (line) =>
          line.includes('idx_posts_visibility_created_at') &&
          line.includes('visibility=?') &&
          line.includes('created_at>?'),
      ),
      `Expected idx_posts_visibility_created_at range seek for latest newerCount, got: ${latestCountPlan.join(' | ')}`,
    );

    // 4. sort=following split branches (newer & older): no MULTI-INDEX OR, no full temp B-tree
    for (const [label, cursor, order, op] of [
      ['newer', newerCursor, 'asc' as const, 'created_at>?'],
      ['older', olderCursor, 'desc' as const, 'created_at<?'],
    ] as const) {
      const followingSpecs = buildAnchorContextSelectSpecs({
        sort: 'following',
        viewerId: userAId,
        commonConditions: [],
        commonParams: [],
        extraConditions: cursor.clauses,
        extraParams: cursor.params,
        order,
        limit: 15,
      });
      assert.equal(followingSpecs.length, 2);

      const selfPlan = await explainDetails(
        followingSpecs[0].sql,
        followingSpecs[0].params,
      );
      assert.ok(
        selfPlan.some(
          (line) =>
            line.includes('idx_posts_author_created') &&
            line.includes('author_id=?') &&
            line.includes(op),
        ),
        `Expected idx_posts_author_created range seek for following self ${label}, got: ${selfPlan.join(' | ')}`,
      );
      assert.ok(
        !selfPlan.some(
          (line) =>
            line.includes('MULTI-INDEX OR') ||
            line.includes('USE TEMP B-TREE FOR ORDER BY'),
        ),
        `Unexpected MULTI-INDEX OR or full temp B-tree in following self ${label}: ${selfPlan.join(' | ')}`,
      );

      const followedPlan = await explainDetails(
        followingSpecs[1].sql,
        followingSpecs[1].params,
      );
      assert.ok(
        followedPlan.some(
          (line) => line.includes('idx_posts_created_at') && line.includes(op),
        ),
        `Expected idx_posts_created_at range seek for following followed ${label}, got: ${followedPlan.join(' | ')}`,
      );
      assert.ok(
        followedPlan.some((line) =>
          line.includes('sqlite_autoindex_user_follows_1'),
        ),
        `Expected covering index lookup on user_follows for following followed ${label}, got: ${followedPlan.join(' | ')}`,
      );
      assert.ok(
        !followedPlan.some(
          (line) =>
            line.includes('MULTI-INDEX OR') ||
            line.includes('USE TEMP B-TREE FOR ORDER BY'),
        ),
        `Unexpected MULTI-INDEX OR or full temp B-tree in following followed ${label}: ${followedPlan.join(' | ')}`,
      );
    }

    // 5. sort=following newerCount -> bounded UNION ALL with scan limit 51, no MULTI-INDEX OR
    const followingCountSpec = buildAnchorContextNewerCountSpec({
      sort: 'following',
      viewerId: userAId,
      commonConditions: [],
      commonParams: [],
      cursorConditions: newerCursor.clauses,
      cursorParams: newerCursor.params,
    });
    assert.equal(
      followingCountSpec.params.at(-1),
      ANCHOR_CONTEXT_NEWER_COUNT_SCAN_LIMIT,
    );
    const followingCountPlan = await explainDetails(
      followingCountSpec.sql,
      followingCountSpec.params,
    );
    assert.ok(
      followingCountPlan.some((line) =>
        line.includes('idx_posts_author_created'),
      ) &&
        followingCountPlan.some((line) =>
          line.includes('idx_posts_created_at'),
        ) &&
        followingCountPlan.some((line) =>
          line.includes('sqlite_autoindex_user_follows_1'),
        ),
      `Expected split index range scans in following newerCount, got: ${followingCountPlan.join(' | ')}`,
    );
    assert.ok(
      !followingCountPlan.some(
        (line) =>
          line.includes('MULTI-INDEX OR') ||
          line.includes('USE TEMP B-TREE FOR ORDER BY'),
      ),
      `Unexpected MULTI-INDEX OR or full temp B-tree in following newerCount: ${followingCountPlan.join(' | ')}`,
    );
  });
});
