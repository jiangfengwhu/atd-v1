import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  DEFAULT_POST_CLEANUP_AGE_SECONDS,
  POST_CLEANUP_AGE_OPTIONS,
} from '../shared/post-cleanup';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  previewPostCleanup,
  runPostCleanupBatch,
  upsertUserPostCleanupPolicy,
} from '../src/lib/post-cleanup';
import {
  dispatchScheduledCron,
  POST_CLEANUP_CRON,
  SCHEDULED_POSTS_CRON,
} from '../src/lib/scheduled-cron';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/users', userRoutes);

describe('dispatchScheduledCron routing for POST_CLEANUP_CRON', () => {
  it('dispatches 0 * * * * exclusively to runPostCleanup', async () => {
    const promises: Array<Promise<unknown>> = [];
    const ctx = {
      waitUntil: (p: Promise<unknown>) => {
        promises.push(p);
      },
    };
    const fakeEnv = { DB: {} as D1Database } as AppEnv['Bindings'];

    let trendsCalls = 0;
    let scheduledPostsCalls = 0;
    let cleanupCalls = 0;

    dispatchScheduledCron(
      { cron: POST_CLEANUP_CRON, scheduledTime: Date.now() },
      fakeEnv,
      ctx,
      {
        runTrends: async () => {
          trendsCalls += 1;
          return {} as never;
        },
        runScheduledPosts: async () => {
          scheduledPostsCalls += 1;
          return {} as never;
        },
        runPostCleanup: async () => {
          cleanupCalls += 1;
          return {
            usersScanned: 0,
            usersProcessed: 0,
            deletedCount: 0,
            failedCount: 0,
            deletedPostIds: [],
          };
        },
      },
    );
    await Promise.all(promises);
    assert.equal(cleanupCalls, 1);
    assert.equal(trendsCalls, 0);
    assert.equal(scheduledPostsCalls, 0);

    // Ensure other crons do not trigger cleanup
    promises.length = 0;
    dispatchScheduledCron(
      { cron: SCHEDULED_POSTS_CRON, scheduledTime: Date.now() },
      fakeEnv,
      ctx,
      {
        runScheduledPosts: async () => {
          scheduledPostsCalls += 1;
          return {} as never;
        },
        runPostCleanup: async () => {
          cleanupCalls += 1;
          return {} as never;
        },
      },
    );
    await Promise.all(promises);
    assert.equal(cleanupCalls, 1);
    assert.equal(scheduledPostsCalls, 1);
  });
});

describe('Post auto-cleanup policy API, exceptions, and batch cron', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<AppEnv['Bindings']>>>;
  let db: D1Database;
  let env: AppEnv['Bindings'];

  const prefix = `cleanup_${Date.now()}`;
  const userA = `${prefix}_user_a`;
  const userB = `${prefix}_user_b`;
  const userC = `${prefix}_user_c`;
  const otherUser = `${prefix}_other`;
  const tokenA = `${prefix}_token_a`;
  const tokenB = `${prefix}_token_b`;
  const nowIso = '2026-12-25T10:00:00.000Z';
  const nowMs = Date.parse(nowIso);

  function isoDaysAgo(days: number): string {
    return new Date(nowMs - days * 86400 * 1000).toISOString();
  }

  async function seedUser(id: string, email: string, token?: string) {
    await db
      .prepare(
        `INSERT INTO users (id, email, nickname, avatar_seed, posts_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`,
      )
      .bind(id, email, `Nick_${id}`, id, nowIso, nowIso)
      .run();

    await db
      .prepare(
        `INSERT INTO user_profiles (user_id, bio, updated_at)
         VALUES (?, '', ?)`,
      )
      .bind(id, nowIso)
      .run();

    if (token) {
      const tokenHash = await sha256Hex(token);
      await db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, '2099-01-01T00:00:00.000Z', ?)`,
        )
        .bind(`${id}_sess`, id, tokenHash, nowIso)
        .run();
    }
  }

  async function seedPost(opts: {
    id: string;
    authorId: string;
    createdAt: string;
    imageUrl?: string;
    imagesJson?: string;
    likesCount?: number;
    repostsCount?: number;
    tag?: string;
  }) {
    const tag = opts.tag ?? '';
    await db.batch([
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'cleanup test post', ?, ?, ?, ?, 0, ?, ?)`,
        )
        .bind(
          opts.id,
          opts.authorId,
          opts.imageUrl ?? '',
          opts.imagesJson ?? '[]',
          tag ? JSON.stringify([tag]) : '[]',
          opts.likesCount ?? 0,
          opts.createdAt,
          opts.createdAt,
        ),
      db
        .prepare('UPDATE users SET posts_count = posts_count + 1 WHERE id = ?')
        .bind(opts.authorId),
    ]);

    if (opts.repostsCount !== undefined) {
      await db
        .prepare(
          `INSERT INTO post_metrics (post_id, views_count, bookmarks_count, shares_count, reposts_count, quotes_count, updated_at)
           VALUES (?, 0, 0, 0, ?, 0, ?)`,
        )
        .bind(opts.id, opts.repostsCount, opts.createdAt)
        .run();
    }
    if (tag) {
      await db
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
        )
        .bind(opts.id, tag, opts.createdAt)
        .run();
    }
  }

  async function authedRequest(
    urlPath: string,
    token: string,
    init?: RequestInit,
  ) {
    const headers = new Headers(init?.headers);
    headers.set('Cookie', `${USER_SESSION_COOKIE}=${token}`);
    if (init?.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return app.fetch(
      new Request(`http://127.0.0.1${urlPath}`, { ...init, headers }),
      env,
    );
  }

  before(async () => {
    proxy = await getPlatformProxy<AppEnv['Bindings']>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    env = proxy.env;
    db = env.DB;

    await seedUser(userA, `${userA}@example.com`, tokenA);
    await seedUser(userB, `${userB}@example.com`, tokenB);
    await seedUser(userC, `${userC}@example.com`);
    await seedUser(otherUser, `${otherUser}@example.com`);
  });

  after(async () => {
    const ids = [userA, userB, userC, otherUser];
    const placeholders = ids.map(() => '?').join(', ');
    await db.batch([
      db
        .prepare(
          `DELETE FROM user_post_cleanup_policies WHERE user_id IN (${placeholders})`,
        )
        .bind(...ids),
      db
        .prepare(
          `DELETE FROM user_pinned_posts WHERE user_id IN (${placeholders})`,
        )
        .bind(...ids),
      db
        .prepare(`DELETE FROM post_polls WHERE post_id LIKE ?`)
        .bind(`${prefix}%`),
      db
        .prepare(`DELETE FROM post_likes WHERE post_id LIKE ?`)
        .bind(`${prefix}%`),
      db
        .prepare(`DELETE FROM post_bookmarks WHERE post_id LIKE ?`)
        .bind(`${prefix}%`),
      db
        .prepare(`DELETE FROM post_metrics WHERE post_id LIKE ?`)
        .bind(`${prefix}%`),
      db
        .prepare(`DELETE FROM post_tags WHERE post_id LIKE ?`)
        .bind(`${prefix}%`),
      db
        .prepare(`DELETE FROM comments WHERE post_id LIKE ?`)
        .bind(`${prefix}%`),
      db
        .prepare(`DELETE FROM posts WHERE author_id IN (${placeholders})`)
        .bind(...ids),
      db
        .prepare(`DELETE FROM user_profiles WHERE user_id IN (${placeholders})`)
        .bind(...ids),
      db
        .prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`)
        .bind(...ids),
      db
        .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
        .bind(...ids),
    ]);
    await proxy.dispose();
  });

  it('1. requires authentication (401) for GET, PUT, and POST preview', async () => {
    const getRes = await app.fetch(
      new Request('http://127.0.0.1/api/users/me/post-cleanup-policy'),
      env,
    );
    assert.equal(getRes.status, 401);

    const putRes = await app.fetch(
      new Request('http://127.0.0.1/api/users/me/post-cleanup-policy', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }),
      env,
    );
    assert.equal(putRes.status, 401);

    const previewRes = await app.fetch(
      new Request('http://127.0.0.1/api/users/me/post-cleanup-policy/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }),
      env,
    );
    assert.equal(previewRes.status, 401);
  });

  it('2. returns default disabled policy on GET, validates 400 errors, and persists PUT', async () => {
    const getRes = await authedRequest(
      '/api/users/me/post-cleanup-policy',
      tokenA,
    );
    assert.equal(getRes.status, 200);
    const getJson = (await getRes.json()) as {
      ok: boolean;
      policy: {
        enabled: boolean;
        minPostAgeSeconds: number;
        keepPinned: boolean;
      };
    };
    assert.equal(getJson.ok, true);
    assert.equal(getJson.policy.enabled, false);
    assert.equal(
      getJson.policy.minPostAgeSeconds,
      DEFAULT_POST_CLEANUP_AGE_SECONDS,
    );
    assert.equal(getJson.policy.keepPinned, true);

    // Invalid age tier -> 400
    const badAge = await authedRequest(
      '/api/users/me/post-cleanup-policy',
      tokenA,
      {
        method: 'PUT',
        body: JSON.stringify({
          enabled: true,
          minPostAgeSeconds: 123456,
          keepPinned: true,
          keepPolls: false,
          keepMedia: false,
          keepSelfLiked: false,
          keepSelfBookmarked: false,
          minLikes: null,
          minReposts: null,
        }),
      },
    );
    assert.equal(badAge.status, 400);

    // Negative minLikes -> 400
    const badLikes = await authedRequest(
      '/api/users/me/post-cleanup-policy/preview',
      tokenA,
      {
        method: 'POST',
        body: JSON.stringify({
          minPostAgeSeconds: POST_CLEANUP_AGE_OPTIONS[0].seconds,
          keepPinned: true,
          keepPolls: false,
          keepMedia: false,
          keepSelfLiked: false,
          keepSelfBookmarked: false,
          minLikes: -1,
          minReposts: null,
        }),
      },
    );
    assert.equal(badLikes.status, 400);

    // Float minReposts -> 400
    const badReposts = await authedRequest(
      '/api/users/me/post-cleanup-policy',
      tokenA,
      {
        method: 'PUT',
        body: JSON.stringify({
          enabled: true,
          minPostAgeSeconds: POST_CLEANUP_AGE_OPTIONS[0].seconds,
          keepPinned: true,
          keepPolls: false,
          keepMedia: false,
          keepSelfLiked: false,
          keepSelfBookmarked: false,
          minLikes: 5,
          minReposts: 2.5,
        }),
      },
    );
    assert.equal(badReposts.status, 400);

    // DB CHECK constraint rejects invalid min_post_age_seconds directly
    await assert.rejects(
      db
        .prepare(
          `INSERT INTO user_post_cleanup_policies (user_id, enabled, min_post_age_seconds, created_at, updated_at)
           VALUES (?, 1, 999, ?, ?)`,
        )
        .bind(userC, nowIso, nowIso)
        .run(),
    );

    // Valid PUT persists
    const putRes = await authedRequest(
      '/api/users/me/post-cleanup-policy',
      tokenA,
      {
        method: 'PUT',
        body: JSON.stringify({
          enabled: true,
          minPostAgeSeconds: 90 * 86400, // 3 months
          keepPinned: true,
          keepPolls: true,
          keepMedia: true,
          keepSelfLiked: true,
          keepSelfBookmarked: true,
          minLikes: 10,
          minReposts: 5,
        }),
      },
    );
    assert.equal(putRes.status, 200);
    const putJson = (await putRes.json()) as {
      ok: boolean;
      policy: {
        enabled: boolean;
        minPostAgeSeconds: number;
        keepPinned: boolean;
        keepPolls: boolean;
        keepMedia: boolean;
        keepSelfLiked: boolean;
        keepSelfBookmarked: boolean;
        minLikes: number | null;
        minReposts: number | null;
      };
    };
    assert.equal(putJson.policy.enabled, true);
    assert.equal(putJson.policy.minPostAgeSeconds, 90 * 86400);
    assert.equal(putJson.policy.minLikes, 10);
    assert.equal(putJson.policy.minReposts, 5);
  });

  it('3. enforces all keep exceptions (including multi-pin user_pinned_posts & legacy pinned_post_id) consistently in preview and batch cleanup', async () => {
    const oldDate = isoDaysAgo(40); // older than 30 days
    const olderDate = isoDaysAgo(50);
    const freshDate = isoDaysAgo(5);

    const pPlain = `${prefix}_a_plain`;
    const pFresh = `${prefix}_a_fresh`;
    const pPinnedMulti1 = `${prefix}_a_pin_multi_1`;
    const pPinnedMulti2 = `${prefix}_a_pin_multi_2`;
    const pPinnedLegacy = `${prefix}_a_pin_legacy`;
    const pPoll = `${prefix}_a_poll`;
    const pMediaUrl = `${prefix}_a_media_url`;
    const pMediaJson = `${prefix}_a_media_json`;
    const pSelfLiked = `${prefix}_a_self_liked`;
    const pOtherLiked = `${prefix}_a_other_liked`;
    const pSelfBookmarked = `${prefix}_a_self_bookmarked`;
    const pHighLikes = `${prefix}_a_high_likes`;
    const pHighReposts = `${prefix}_a_high_reposts`;

    await seedPost({
      id: pPlain,
      authorId: userA,
      createdAt: olderDate,
      tag: 'cleanup_tag',
    });
    await seedPost({ id: pFresh, authorId: userA, createdAt: freshDate });
    await seedPost({ id: pPinnedMulti1, authorId: userA, createdAt: oldDate });
    await seedPost({ id: pPinnedMulti2, authorId: userA, createdAt: oldDate });
    await seedPost({ id: pPinnedLegacy, authorId: userA, createdAt: oldDate });
    await seedPost({ id: pPoll, authorId: userA, createdAt: oldDate });
    await seedPost({
      id: pMediaUrl,
      authorId: userA,
      createdAt: oldDate,
      imageUrl: '/api/uploads/img1.png',
    });
    await seedPost({
      id: pMediaJson,
      authorId: userA,
      createdAt: oldDate,
      imagesJson: JSON.stringify([{ url: '/api/uploads/img2.png', alt: 'x' }]),
    });
    await seedPost({ id: pSelfLiked, authorId: userA, createdAt: oldDate });
    await seedPost({
      id: pOtherLiked,
      authorId: userA,
      createdAt: oldDate,
      likesCount: 1,
    });
    await seedPost({
      id: pSelfBookmarked,
      authorId: userA,
      createdAt: oldDate,
    });
    await seedPost({
      id: pHighLikes,
      authorId: userA,
      createdAt: oldDate,
      likesCount: 10,
    });
    await seedPost({
      id: pHighReposts,
      authorId: userA,
      createdAt: oldDate,
      repostsCount: 5,
    });

    // Add comment on pPlain to verify cascade delete
    await db
      .prepare(
        `INSERT INTO comments (id, post_id, author_id, content, created_at)
         VALUES (?, ?, ?, 'old comment', ?)`,
      )
      .bind(`${pPlain}_c1`, pPlain, otherUser, olderDate)
      .run();

    // Multi-pin: pPinnedMulti1 (pin_order=0) and pPinnedMulti2 (pin_order=1) in user_pinned_posts
    await db.batch([
      db
        .prepare(
          `INSERT INTO user_pinned_posts (user_id, post_id, pin_order, pinned_at)
           VALUES (?, ?, 0, ?)`,
        )
        .bind(userA, pPinnedMulti1, oldDate),
      db
        .prepare(
          `INSERT INTO user_pinned_posts (user_id, post_id, pin_order, pinned_at)
           VALUES (?, ?, 1, ?)`,
        )
        .bind(userA, pPinnedMulti2, oldDate),
      // Legacy pinned_post_id ONLY pointing to pPinnedLegacy (not in user_pinned_posts)
      db
        .prepare(
          `UPDATE user_profiles SET pinned_post_id = ? WHERE user_id = ?`,
        )
        .bind(pPinnedLegacy, userA),
      // Poll
      db
        .prepare(
          `INSERT INTO post_polls (id, post_id, multiple, expires_at, created_at)
           VALUES (?, ?, 0, ?, ?)`,
        )
        .bind(`${pPoll}_poll`, pPoll, nowIso, oldDate),
      // Self-like & other-like
      db
        .prepare(
          `INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(pSelfLiked, userA, oldDate),
      db
        .prepare(
          `INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(pOtherLiked, otherUser, oldDate),
      // Self-bookmark
      db
        .prepare(
          `INSERT INTO post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(pSelfBookmarked, userA, oldDate),
    ]);

    const rules = {
      minPostAgeSeconds: 30 * 86400, // 1 month
      keepPinned: true,
      keepPolls: true,
      keepMedia: true,
      keepSelfLiked: true,
      keepSelfBookmarked: true,
      minLikes: 10,
      minReposts: 5,
    };

    // Only pPlain and pOtherLiked should match!
    const preview = await previewPostCleanup(db, userA, rules, nowMs);
    assert.equal(preview.matchedCount, 2);
    assert.equal(preview.oldestMatchedAt, olderDate);

    // Save policy for userA
    await upsertUserPostCleanupPolicy(
      db,
      userA,
      { enabled: true, ...rules },
      nowIso,
    );

    // Run batch cleanup
    let cacheInvalidated = 0;
    const batchRes = await runPostCleanupBatch(env, {
      now: new Date(nowMs),
      globalLimit: 60,
      perAccountLimit: 10,
      invalidateCache: () => {
        cacheInvalidated += 1;
      },
    });

    assert.equal(batchRes.deletedCount, 2);
    assert.deepEqual(
      new Set(batchRes.deletedPostIds),
      new Set([pPlain, pOtherLiked]),
    );
    assert.equal(cacheInvalidated, 1);

    // Verify cascade deleted comments & tags for pPlain
    const remainingComments = await db
      .prepare('SELECT COUNT(*) AS cnt FROM comments WHERE post_id = ?')
      .bind(pPlain)
      .first<{ cnt: number }>();
    assert.equal(Number(remainingComments?.cnt ?? 0), 0);

    // Verify ALL exempted posts + fresh post still exist
    const survivingIds = [
      pFresh,
      pPinnedMulti1,
      pPinnedMulti2,
      pPinnedLegacy,
      pPoll,
      pMediaUrl,
      pMediaJson,
      pSelfLiked,
      pSelfBookmarked,
      pHighLikes,
      pHighReposts,
    ];
    const survivingRes = await db
      .prepare(`SELECT id FROM posts WHERE author_id = ?`)
      .bind(userA)
      .all<{ id: string }>();
    assert.deepEqual(
      new Set((survivingRes.results ?? []).map((r) => r.id)),
      new Set(survivingIds),
    );

    // Verify users.posts_count decremented from 13 to 11
    const userRow = await db
      .prepare('SELECT posts_count FROM users WHERE id = ?')
      .bind(userA)
      .first<{ posts_count: number }>();
    assert.equal(Number(userRow?.posts_count ?? 0), 11);

    // Verify policy last_run_at, last_deleted_count, total_deleted_count updated
    const policyRow = await db
      .prepare(
        `SELECT last_run_at, last_deleted_count, total_deleted_count
         FROM user_post_cleanup_policies WHERE user_id = ?`,
      )
      .bind(userA)
      .first<{
        last_run_at: string | null;
        last_deleted_count: number;
        total_deleted_count: number;
      }>();
    assert.equal(policyRow?.last_run_at, nowIso);
    assert.equal(Number(policyRow?.last_deleted_count ?? 0), 2);
    assert.equal(Number(policyRow?.total_deleted_count ?? 0), 2);

    // Preview should now return 0
    const previewAfter = await previewPostCleanup(db, userA, rules, nowMs);
    assert.equal(previewAfter.matchedCount, 0);
    assert.equal(previewAfter.oldestMatchedAt, null);
  });

  it('4. enforces per-account and global quotas, isolates single-post errors, and skips disabled policies', async () => {
    const oldDate = isoDaysAgo(20);
    // Seed 5 expired posts for userB and 5 expired posts for userC
    for (let i = 0; i < 5; i += 1) {
      await seedPost({
        id: `${prefix}_b_p${i}`,
        authorId: userB,
        createdAt: new Date(Date.parse(oldDate) + i * 1000).toISOString(),
      });
      await seedPost({
        id: `${prefix}_c_p${i}`,
        authorId: userC,
        createdAt: new Date(Date.parse(oldDate) + i * 1000).toISOString(),
      });
    }

    // Enable policy for userB and userC (disable userA so it doesn't interfere)
    await upsertUserPostCleanupPolicy(
      db,
      userA,
      {
        enabled: false,
        minPostAgeSeconds: 7 * 86400,
        keepPinned: false,
        keepPolls: false,
        keepMedia: false,
        keepSelfLiked: false,
        keepSelfBookmarked: false,
        minLikes: null,
        minReposts: null,
      },
      nowIso,
    );
    await upsertUserPostCleanupPolicy(
      db,
      userB,
      {
        enabled: true,
        minPostAgeSeconds: 7 * 86400,
        keepPinned: false,
        keepPolls: false,
        keepMedia: false,
        keepSelfLiked: false,
        keepSelfBookmarked: false,
        minLikes: null,
        minReposts: null,
      },
      nowIso,
    );
    await upsertUserPostCleanupPolicy(
      db,
      userC,
      {
        enabled: true,
        minPostAgeSeconds: 7 * 86400,
        keepPinned: false,
        keepPolls: false,
        keepMedia: false,
        keepSelfLiked: false,
        keepSelfBookmarked: false,
        minLikes: null,
        minReposts: null,
      },
      nowIso,
    );

    // Run with perAccountLimit = 2, globalLimit = 3
    const res1 = await runPostCleanupBatch(env, {
      now: new Date(nowMs),
      perAccountLimit: 2,
      globalLimit: 3,
      invalidateCache: () => {},
    });
    assert.equal(res1.deletedCount, 3);
    assert.equal(res1.usersProcessed, 2);

    // Disable userB -> next batch should NOT delete any more of userB's posts
    await upsertUserPostCleanupPolicy(
      db,
      userB,
      {
        enabled: false,
        minPostAgeSeconds: 7 * 86400,
        keepPinned: false,
        keepPolls: false,
        keepMedia: false,
        keepSelfLiked: false,
        keepSelfBookmarked: false,
        minLikes: null,
        minReposts: null,
      },
      nowIso,
    );

    const bCountBefore = await db
      .prepare('SELECT COUNT(*) AS cnt FROM posts WHERE author_id = ?')
      .bind(userB)
      .first<{ cnt: number }>();

    // Simulate single post failure for first candidate of userC, ensure remaining succeed
    let threwOnce = false;
    const res2 = await runPostCleanupBatch(env, {
      now: new Date(nowMs + 1000),
      perAccountLimit: 10,
      globalLimit: 10,
      invalidateCache: () => {},
      deletePost: async (deleteEnv, postId, bgCtx) => {
        if (!threwOnce) {
          threwOnce = true;
          throw new Error('simulated transient D1 error');
        }
        const { deletePostCascade } = await import('../src/lib/posts');
        await deletePostCascade(deleteEnv, postId, bgCtx);
      },
    });
    assert.equal(res2.failedCount, 1);
    assert.ok(res2.deletedCount >= 1);

    // userB count must be unchanged because policy was disabled
    const bCountAfter = await db
      .prepare('SELECT COUNT(*) AS cnt FROM posts WHERE author_id = ?')
      .bind(userB)
      .first<{ cnt: number }>();
    assert.equal(Number(bCountAfter?.cnt ?? 0), Number(bCountBefore?.cnt ?? 0));
  });
});
