import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  dispatchScheduledCron,
  SCHEDULED_POSTS_CRON,
  TRENDS_SYNC_CRON,
} from '../src/lib/scheduled-cron';
import {
  MAX_PENDING_SCHEDULED_POSTS_PER_USER,
  MAX_SCHEDULED_RETRY_COUNT,
  publishScheduledPostRecord,
  runScheduledPostsBatch,
  type ScheduledPostRow,
  validateScheduledAt,
} from '../src/lib/scheduled-posts';
import { postRoutes } from '../src/routes/posts';
import { scheduledPostRoutes } from '../src/routes/scheduled-posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);
app.route('/api/scheduled-posts', scheduledPostRoutes);

describe('scheduled-posts pure unit tests', () => {
  it('validates scheduledAt boundaries (<5m, >1y, invalid, valid)', () => {
    const now = Date.parse('2026-12-24T10:00:00.000Z');

    const emptyRes = validateScheduledAt('', now);
    assert.equal(emptyRes.ok, false);

    const invalidRes = validateScheduledAt('not-a-date', now);
    assert.equal(invalidRes.ok, false);

    const tooSoonRes = validateScheduledAt(
      new Date(now + 4 * 60 * 1000).toISOString(),
      now,
    );
    assert.equal(tooSoonRes.ok, false);
    if (!tooSoonRes.ok) {
      assert.match(tooSoonRes.error, /5 分钟/);
    }

    const tooFarRes = validateScheduledAt(
      new Date(now + 366 * 24 * 60 * 60 * 1000).toISOString(),
      now,
    );
    assert.equal(tooFarRes.ok, false);
    if (!tooFarRes.ok) {
      assert.match(tooFarRes.error, /1 年/);
    }

    const exactFiveMin = validateScheduledAt(
      new Date(now + 5 * 60 * 1000).toISOString(),
      now,
    );
    assert.equal(exactFiveMin.ok, true);
    if (exactFiveMin.ok) {
      assert.equal(exactFiveMin.scheduledAt, '2026-12-24T10:05:00.000Z');
    }
  });

  it('dispatches */5 * * * * to scheduled posts and 0 */4 * * * to trends sync', async () => {
    const promises: Array<Promise<unknown>> = [];
    const ctx = {
      waitUntil: (p: Promise<unknown>) => {
        promises.push(p);
      },
    };
    const fakeEnv = { DB: {} as D1Database } as AppEnv['Bindings'];

    let trendsCalls = 0;
    let scheduledPostsCalls = 0;

    dispatchScheduledCron(
      { cron: TRENDS_SYNC_CRON, scheduledTime: Date.now() },
      fakeEnv,
      ctx,
      {
        runTrends: async () => {
          trendsCalls += 1;
          return {
            ok: true,
            fetched: 0,
            selected: 0,
            published: 0,
            skipped: 0,
            failed: 0,
            message: 'ok',
          } as never;
        },
        runScheduledPosts: async () => {
          scheduledPostsCalls += 1;
          return {
            recoveredToPending: 0,
            recoveredToFailed: 0,
            scanned: 0,
            published: 0,
            failed: 0,
            skipped: 0,
            publishedPostIds: [],
          };
        },
      },
    );
    await Promise.all(promises);
    assert.equal(trendsCalls, 1);
    assert.equal(scheduledPostsCalls, 0);

    promises.length = 0;
    dispatchScheduledCron(
      { cron: SCHEDULED_POSTS_CRON, scheduledTime: Date.now() },
      fakeEnv,
      ctx,
      {
        runTrends: async () => {
          trendsCalls += 1;
          return {} as never;
        },
        runScheduledPosts: async () => {
          scheduledPostsCalls += 1;
          return {
            recoveredToPending: 0,
            recoveredToFailed: 0,
            scanned: 0,
            published: 0,
            failed: 0,
            skipped: 0,
            publishedPostIds: [],
          };
        },
      },
    );
    await Promise.all(promises);
    assert.equal(trendsCalls, 1);
    assert.equal(scheduledPostsCalls, 1);
  });
});

describe('scheduled-posts D1 API & Cron integration', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<AppEnv['Bindings']>>>;
  let db: D1Database;
  let env: AppEnv['Bindings'];

  const runSuffix = crypto.randomUUID().slice(0, 8);
  const userAId = `sched_user_a_${runSuffix}`;
  const userBId = `sched_user_b_${runSuffix}`;
  const userANickname = `SchedAuthorA_${runSuffix}`;
  const userBNickname = `SchedAuthorB_${runSuffix}`;
  const sessionAToken = `sess_a_${runSuffix}`;
  const sessionBToken = `sess_b_${runSuffix}`;
  const createdPostIds: string[] = [];
  const createdScheduledIds: string[] = [];

  async function createUserAndSession(
    id: string,
    nickname: string,
    token: string,
  ) {
    const nowIso = new Date().toISOString();
    const tokenHash = await sha256Hex(token);
    const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, posts_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
        )
        .bind(
          id,
          `${id}@example.test`,
          nickname,
          nickname.toLowerCase(),
          id,
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(`sid_${id}`, id, tokenHash, expiresAt, nowIso),
    ]);
  }

  function authCookie(token: string) {
    return `${USER_SESSION_COOKIE}=${token}`;
  }

  before(async () => {
    proxy = await getPlatformProxy<AppEnv['Bindings']>({
      configPath: path.resolve('wrangler.toml'),
      persist: { path: path.resolve('.wrangler/state/v3') },
    });
    env = proxy.env;
    db = env.DB;

    await createUserAndSession(userAId, userANickname, sessionAToken);
    await createUserAndSession(userBId, userBNickname, sessionBToken);
  });

  after(async () => {
    try {
      await db.batch([
        db
          .prepare('DELETE FROM scheduled_posts WHERE author_id IN (?, ?)')
          .bind(userAId, userBId),
        db
          .prepare('DELETE FROM posts WHERE author_id IN (?, ?)')
          .bind(userAId, userBId),
        db
          .prepare(
            'DELETE FROM notifications WHERE actor_id IN (?, ?) OR recipient_id IN (?, ?)',
          )
          .bind(userAId, userBId, userAId, userBId),
        db
          .prepare('DELETE FROM sessions WHERE user_id IN (?, ?)')
          .bind(userAId, userBId),
        db
          .prepare('DELETE FROM users WHERE id IN (?, ?)')
          .bind(userAId, userBId),
      ]);
      if (createdPostIds.length > 0) {
        await db.batch(
          createdPostIds.map((pid) =>
            db.prepare('DELETE FROM posts WHERE id = ?').bind(pid),
          ),
        );
      }
      if (createdScheduledIds.length > 0) {
        await db.batch(
          createdScheduledIds.map((sid) =>
            db.prepare('DELETE FROM scheduled_posts WHERE id = ?').bind(sid),
          ),
        );
      }
    } finally {
      await proxy.dispose();
    }
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await app.fetch(
      new Request('http://localhost/api/scheduled-posts'),
      env,
    );
    assert.equal(res.status, 401);

    const postRes = await app.fetch(
      new Request('http://localhost/api/scheduled-posts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          content: 'test',
          scheduledAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        }),
      }),
      env,
    );
    assert.equal(postRes.status, 401);
  });

  it('validates <5m and >1y boundaries and isolates scheduled posts from /api/posts', async () => {
    // < 5 min -> 400
    const tooSoon = await app.fetch(
      new Request('http://localhost/api/scheduled-posts', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: authCookie(sessionAToken),
        },
        body: JSON.stringify({
          content: `Too soon post ${runSuffix}`,
          scheduledAt: new Date(Date.now() + 2 * 60 * 1000).toISOString(),
        }),
      }),
      env,
    );
    assert.equal(tooSoon.status, 400);
    const tooSoonJson = (await tooSoon.json()) as { error: string };
    assert.match(tooSoonJson.error, /5 分钟/);

    // > 1 year -> 400
    const tooFar = await app.fetch(
      new Request('http://localhost/api/scheduled-posts', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: authCookie(sessionAToken),
        },
        body: JSON.stringify({
          content: `Too far post ${runSuffix}`,
          scheduledAt: new Date(
            Date.now() + 370 * 24 * 60 * 60 * 1000,
          ).toISOString(),
        }),
      }),
      env,
    );
    assert.equal(tooFar.status, 400);

    // Valid >= 5 min -> 201
    const futureIso = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const uniqueText = `Isolated scheduled post ${runSuffix}`;
    const createRes = await app.fetch(
      new Request('http://localhost/api/scheduled-posts', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: authCookie(sessionAToken),
        },
        body: JSON.stringify({
          content: uniqueText,
          visibility: 'public',
          replyPolicy: 'everyone',
          contentWarning: '剧透警告',
          scheduledAt: futureIso,
        }),
      }),
      env,
    );
    assert.equal(createRes.status, 201);
    const createData = (await createRes.json()) as {
      ok: boolean;
      scheduledPost: { id: string; status: string; scheduledAt: string };
    };
    assert.equal(createData.ok, true);
    assert.equal(createData.scheduledPost.status, 'pending');
    createdScheduledIds.push(createData.scheduledPost.id);

    // Must NOT leak into public /api/posts feed
    const feedRes = await app.fetch(
      new Request(
        `http://localhost/api/posts?q=${encodeURIComponent(uniqueText)}`,
      ),
      env,
    );
    assert.equal(feedRes.status, 200);
    const feedData = (await feedRes.json()) as {
      posts: Array<{ content: string }>;
    };
    assert.equal(
      feedData.posts.some((p) => p.content.includes(uniqueText)),
      false,
    );

    // User B cannot see, edit, or delete User A's scheduled post
    const listB = await app.fetch(
      new Request('http://localhost/api/scheduled-posts', {
        headers: { cookie: authCookie(sessionBToken) },
      }),
      env,
    );
    assert.equal(listB.status, 200);
    const listBData = (await listB.json()) as {
      scheduledPosts: Array<{ id: string }>;
    };
    assert.equal(
      listBData.scheduledPosts.some(
        (item) => item.id === createData.scheduledPost.id,
      ),
      false,
    );

    const patchB = await app.fetch(
      new Request(
        `http://localhost/api/scheduled-posts/${createData.scheduledPost.id}`,
        {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            cookie: authCookie(sessionBToken),
          },
          body: JSON.stringify({ content: 'hijack' }),
        },
      ),
      env,
    );
    assert.equal(patchB.status, 404);

    const deleteB = await app.fetch(
      new Request(
        `http://localhost/api/scheduled-posts/${createData.scheduledPost.id}`,
        {
          method: 'DELETE',
          headers: { cookie: authCookie(sessionBToken) },
        },
      ),
      env,
    );
    assert.equal(deleteB.status, 404);

    // User A can PATCH reschedule & content
    const newFutureIso = new Date(Date.now() + 90 * 60 * 1000).toISOString();
    const patchA = await app.fetch(
      new Request(
        `http://localhost/api/scheduled-posts/${createData.scheduledPost.id}`,
        {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            cookie: authCookie(sessionAToken),
          },
          body: JSON.stringify({
            content: `${uniqueText} updated`,
            scheduledAt: newFutureIso,
          }),
        },
      ),
      env,
    );
    assert.equal(patchA.status, 200);
    const patchAData = (await patchA.json()) as {
      scheduledPost: { content: string; scheduledAt: string };
    };
    assert.equal(patchAData.scheduledPost.content, `${uniqueText} updated`);
    assert.equal(patchAData.scheduledPost.scheduledAt, newFutureIso);

    // User A can DELETE
    const deleteA = await app.fetch(
      new Request(
        `http://localhost/api/scheduled-posts/${createData.scheduledPost.id}`,
        {
          method: 'DELETE',
          headers: { cookie: authCookie(sessionAToken) },
        },
      ),
      env,
    );
    assert.equal(deleteA.status, 200);
  });

  it('enforces per-user pending quota limit of 50', async () => {
    const futureIso = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const nowIso = new Date().toISOString();
    const seedStatements = [];
    const quotaIds: string[] = [];
    for (let i = 0; i < MAX_PENDING_SCHEDULED_POSTS_PER_USER; i += 1) {
      const sid = `quota_${runSuffix}_${i}`;
      quotaIds.push(sid);
      seedStatements.push(
        db
          .prepare(
            `INSERT INTO scheduled_posts (
               id, author_id, content, scheduled_at, status, created_at, updated_at
             ) VALUES (?, ?, ?, ?, 'pending', ?, ?)`,
          )
          .bind(sid, userBId, `Quota item ${i}`, futureIso, nowIso, nowIso),
      );
    }
    await db.batch(seedStatements);

    const overflowRes = await app.fetch(
      new Request('http://localhost/api/scheduled-posts', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: authCookie(sessionBToken),
        },
        body: JSON.stringify({
          content: '51st pending item',
          scheduledAt: futureIso,
        }),
      }),
      env,
    );
    assert.equal(overflowRes.status, 400);
    const overflowJson = (await overflowRes.json()) as { error: string };
    assert.match(overflowJson.error, /上限/);

    // Clean up user B quota rows
    await db
      .prepare('DELETE FROM scheduled_posts WHERE author_id = ?')
      .bind(userBId)
      .run();
  });

  it('publishes due scheduled posts idempotently with tags, mentions, poll, and quote metrics', async () => {
    // Create a quoted post by User B first
    const quotedPostId = `quoted_${runSuffix}`;
    const nowIso = new Date().toISOString();
    createdPostIds.push(quotedPostId);
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, reply_policy, likes_count, comments_count, created_at, updated_at)
         VALUES (?, ?, 'Original quoted post', '', '[]', '[]', 'public', 'everyone', 0, 0, ?, ?)`,
      )
      .bind(quotedPostId, userBId, nowIso, nowIso)
      .run();

    const schedId = `due_full_${runSuffix}`;
    createdScheduledIds.push(schedId);
    const dueIso = new Date(Date.now() - 60 * 1000).toISOString();
    const tag = `schedtag${runSuffix}`;
    const pollJson = JSON.stringify({
      options: ['Rust', 'TypeScript', 'Go'],
      multiple: false,
      durationSeconds: 86400,
    });

    await db
      .prepare(
        `INSERT INTO scheduled_posts (
           id, author_id, content, image_url, images_json, tags_json,
           content_warning, is_sensitive, quoted_post_id, reply_policy,
           visibility, poll_json, scheduled_at, status, created_at, updated_at
         ) VALUES (?, ?, ?, '', '[]', ?, '发布测试', 0, ?, 'following', 'public', ?, ?, 'pending', ?, ?)`,
      )
      .bind(
        schedId,
        userAId,
        `Hello @${userBNickname} check #${tag}`,
        JSON.stringify([tag]),
        quotedPostId,
        pollJson,
        dueIso,
        nowIso,
        nowIso,
      )
      .run();

    const beforeUser = await db
      .prepare('SELECT posts_count FROM users WHERE id = ?')
      .bind(userAId)
      .first<{ posts_count: number }>();

    // Run Cron batch
    const batchRes = await runScheduledPostsBatch(env, { now: new Date() });
    assert.ok(batchRes.published >= 1);

    const updatedSched = await db
      .prepare('SELECT * FROM scheduled_posts WHERE id = ?')
      .bind(schedId)
      .first<ScheduledPostRow>();
    assert.equal(updatedSched?.status, 'published');
    assert.ok(updatedSched?.published_post_id);
    const publishedPostId = updatedSched.published_post_id;
    createdPostIds.push(publishedPostId);

    // Verify posts, users.posts_count, post_tags, post_mentions, post_polls, post_metrics
    const postRow = await db
      .prepare('SELECT * FROM posts WHERE id = ?')
      .bind(publishedPostId)
      .first<{ id: string; reply_policy: string; quoted_post_id: string }>();
    assert.ok(postRow);
    assert.equal(postRow.reply_policy, 'following');
    assert.equal(postRow.quoted_post_id, quotedPostId);

    const afterUser = await db
      .prepare('SELECT posts_count FROM users WHERE id = ?')
      .bind(userAId)
      .first<{ posts_count: number }>();
    assert.equal(
      Number(afterUser?.posts_count ?? 0),
      Number(beforeUser?.posts_count ?? 0) + 1,
    );

    const tagRow = await db
      .prepare('SELECT tag FROM post_tags WHERE post_id = ? AND tag = ?')
      .bind(publishedPostId, tag)
      .first<{ tag: string }>();
    assert.equal(tagRow?.tag, tag);

    const mentionRow = await db
      .prepare(
        'SELECT mentioned_user_id FROM post_mentions WHERE post_id = ? AND mentioned_user_id = ?',
      )
      .bind(publishedPostId, userBId)
      .first<{ mentioned_user_id: string }>();
    assert.equal(mentionRow?.mentioned_user_id, userBId);

    const pollRow = await db
      .prepare('SELECT id FROM post_polls WHERE post_id = ?')
      .bind(publishedPostId)
      .first<{ id: string }>();
    assert.ok(pollRow);
    const pollOptionsCount = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM post_poll_options WHERE poll_id = ?',
      )
      .bind(pollRow.id)
      .first<{ cnt: number }>();
    assert.equal(Number(pollOptionsCount?.cnt ?? 0), 3);

    const quoteMetrics = await db
      .prepare('SELECT quotes_count FROM post_metrics WHERE post_id = ?')
      .bind(quotedPostId)
      .first<{ quotes_count: number }>();
    assert.equal(Number(quoteMetrics?.quotes_count ?? 0), 1);

    // Re-running publish on the same row must be idempotent (skipped, no duplicate post)
    const secondOutcome = await publishScheduledPostRecord(env, updatedSched);
    assert.equal(secondOutcome.status, 'skipped');

    const postCountForAuthor = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM posts WHERE author_id = ? AND content LIKE ?',
      )
      .bind(userAId, `%#${tag}%`)
      .first<{ cnt: number }>();
    assert.equal(Number(postCountForAuthor?.cnt ?? 0), 1);
  });

  it('marks task failed when quoted post was deleted and recovers stuck publishing tasks (>10m)', async () => {
    const now = new Date();
    const nowIso = now.toISOString();
    const dueIso = new Date(now.getTime() - 60 * 1000).toISOString();
    const stuckStartedIso = new Date(
      now.getTime() - 15 * 60 * 1000,
    ).toISOString();

    const deletedQuoteSchedId = `fail_quote_${runSuffix}`;
    const stuckRetryableId = `stuck_retry_${runSuffix}`;
    const stuckExhaustedId = `stuck_fail_${runSuffix}`;
    createdScheduledIds.push(
      deletedQuoteSchedId,
      stuckRetryableId,
      stuckExhaustedId,
    );

    await db.batch([
      // 1. Due post referencing non-existent quoted post
      db
        .prepare(
          `INSERT INTO scheduled_posts (
             id, author_id, content, quoted_post_id, scheduled_at, status, created_at, updated_at
           ) VALUES (?, ?, 'Deleted quote test', 'non_existent_post_id', ?, 'pending', ?, ?)`,
        )
        .bind(deletedQuoteSchedId, userAId, dueIso, nowIso, nowIso),
      // 2. Stuck in publishing > 10m with retry_count = 0 (should recover to pending & publish)
      db
        .prepare(
          `INSERT INTO scheduled_posts (
             id, author_id, content, scheduled_at, status, retry_count, publishing_started_at, created_at, updated_at
           ) VALUES (?, ?, 'Recovered stuck post', ?, 'publishing', 0, ?, ?, ?)`,
        )
        .bind(
          stuckRetryableId,
          userAId,
          dueIso,
          stuckStartedIso,
          nowIso,
          stuckStartedIso,
        ),
      // 3. Stuck in publishing > 10m with retry_count >= MAX (should be marked failed)
      db
        .prepare(
          `INSERT INTO scheduled_posts (
             id, author_id, content, scheduled_at, status, retry_count, publishing_started_at, created_at, updated_at
           ) VALUES (?, ?, 'Exhausted stuck post', ?, 'publishing', ?, ?, ?, ?)`,
        )
        .bind(
          stuckExhaustedId,
          userAId,
          dueIso,
          MAX_SCHEDULED_RETRY_COUNT,
          stuckStartedIso,
          nowIso,
          stuckStartedIso,
        ),
    ]);

    const res = await runScheduledPostsBatch(env, { now });
    assert.ok(res.recoveredToPending >= 1);
    assert.ok(res.recoveredToFailed >= 1);

    const deletedQuoteRow = await db
      .prepare('SELECT status, error_message FROM scheduled_posts WHERE id = ?')
      .bind(deletedQuoteSchedId)
      .first<{ status: string; error_message: string }>();
    assert.equal(deletedQuoteRow?.status, 'failed');
    assert.match(deletedQuoteRow?.error_message || '', /原引用动态已删除/);

    const retryableRow = await db
      .prepare(
        'SELECT status, retry_count, published_post_id FROM scheduled_posts WHERE id = ?',
      )
      .bind(stuckRetryableId)
      .first<{
        status: string;
        retry_count: number;
        published_post_id: string | null;
      }>();
    assert.equal(retryableRow?.status, 'published');
    assert.equal(Number(retryableRow?.retry_count), 1);
    assert.ok(retryableRow?.published_post_id);
    createdPostIds.push(retryableRow.published_post_id);

    const exhaustedRow = await db
      .prepare('SELECT status, error_message FROM scheduled_posts WHERE id = ?')
      .bind(stuckExhaustedId)
      .first<{ status: string; error_message: string }>();
    assert.equal(exhaustedRow?.status, 'failed');
    assert.match(exhaustedRow?.error_message || '', /超时/);

    // Verify failed item can be re-edited and rescheduled back to pending via PATCH
    const newFutureIso = new Date(Date.now() + 20 * 60 * 1000).toISOString();
    const reeditRes = await app.fetch(
      new Request(
        `http://localhost/api/scheduled-posts/${deletedQuoteSchedId}`,
        {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            cookie: authCookie(sessionAToken),
          },
          body: JSON.stringify({
            content: 'Re-edited without deleted quote',
            quotedPostId: null,
            scheduledAt: newFutureIso,
          }),
        },
      ),
      env,
    );
    assert.equal(reeditRes.status, 200);
    const reeditData = (await reeditRes.json()) as {
      scheduledPost: { status: string; errorMessage: string };
    };
    assert.equal(reeditData.scheduledPost.status, 'pending');
    assert.equal(reeditData.scheduledPost.errorMessage, '');
  });

  it('persists quotePolicy on create, update, and due/publish-now publication', async () => {
    const futureIso = new Date(Date.now() + 20 * 60 * 1000).toISOString();

    // Reject invalid quotePolicy
    const invalidRes = await app.fetch(
      new Request('http://localhost/api/scheduled-posts', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: authCookie(sessionAToken),
        },
        body: JSON.stringify({
          content: 'Invalid quote policy test',
          scheduledAt: futureIso,
          quotePolicy: 'invalid_value',
        }),
      }),
      env,
    );
    assert.equal(invalidRes.status, 400);

    // Create with quotePolicy = 'followers'
    const createRes = await app.fetch(
      new Request('http://localhost/api/scheduled-posts', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: authCookie(sessionAToken),
        },
        body: JSON.stringify({
          content: 'Scheduled post with custom quote policy',
          scheduledAt: futureIso,
          quotePolicy: 'followers',
        }),
      }),
      env,
    );
    assert.equal(createRes.status, 201);
    const createData = (await createRes.json()) as {
      scheduledPost: { id: string; quotePolicy: string };
    };
    assert.equal(createData.scheduledPost.quotePolicy, 'followers');
    const schedId = createData.scheduledPost.id;
    createdScheduledIds.push(schedId);

    // Update quotePolicy to 'nobody'
    const patchRes = await app.fetch(
      new Request(`http://localhost/api/scheduled-posts/${schedId}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          cookie: authCookie(sessionAToken),
        },
        body: JSON.stringify({
          content: 'Scheduled post updated to nobody quote policy',
          quotePolicy: 'nobody',
        }),
      }),
      env,
    );
    assert.equal(patchRes.status, 200);
    const patchData = (await patchRes.json()) as {
      scheduledPost: { quotePolicy: string };
    };
    assert.equal(patchData.scheduledPost.quotePolicy, 'nobody');

    // Publish now and verify the created post retains quote_policy = 'nobody'
    const pubNowRes = await app.fetch(
      new Request(
        `http://localhost/api/scheduled-posts/${schedId}/publish-now`,
        {
          method: 'POST',
          headers: {
            cookie: authCookie(sessionAToken),
          },
        },
      ),
      env,
    );
    assert.equal(pubNowRes.status, 200);
    const pubNowData = (await pubNowRes.json()) as {
      ok: boolean;
      postId: string;
    };
    assert.ok(pubNowData.postId);
    createdPostIds.push(pubNowData.postId);

    const postRow = await db
      .prepare('SELECT quote_policy FROM posts WHERE id = ?')
      .bind(pubNowData.postId)
      .first<{ quote_policy: string }>();
    assert.equal(postRow?.quote_policy, 'nobody');
  });

  it('enforces checkQuotePermission at schedule creation, update, and due publish stages', async () => {
    const nowIso = new Date().toISOString();
    const futureIso = new Date(Date.now() + 25 * 60 * 1000).toISOString();

    const nobodyPostId = `quote_nobody_${runSuffix}`;
    const followersOnlyQuotePostId = `quote_followers_${runSuffix}`;
    const revocablePostId = `quote_revocable_${runSuffix}`;
    createdPostIds.push(
      nobodyPostId,
      followersOnlyQuotePostId,
      revocablePostId,
    );

    await db.batch([
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, quote_policy, visibility, created_at, updated_at)
           VALUES (?, ?, 'Nobody can quote this', '', '[]', '[]', 'nobody', 'public', ?, ?)`,
        )
        .bind(nobodyPostId, userAId, nowIso, nowIso),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, quote_policy, visibility, created_at, updated_at)
           VALUES (?, ?, 'Followers can quote this', '', '[]', '[]', 'followers', 'public', ?, ?)`,
        )
        .bind(followersOnlyQuotePostId, userAId, nowIso, nowIso),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, quote_policy, visibility, created_at, updated_at)
           VALUES (?, ?, 'Initially quotable post', '', '[]', '[]', 'everyone', 'public', ?, ?)`,
        )
        .bind(revocablePostId, userAId, nowIso, nowIso),
    ]);

    // 1. User B cannot schedule a quote of User A's 'nobody' post -> 403
    const nobodySchedRes = await app.fetch(
      new Request('http://localhost/api/scheduled-posts', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: authCookie(sessionBToken),
        },
        body: JSON.stringify({
          content: 'Trying to quote nobody post via schedule',
          quotedPostId: nobodyPostId,
          scheduledAt: futureIso,
        }),
      }),
      env,
    );
    assert.equal(nobodySchedRes.status, 403);

    // 2. User B (not following A) cannot schedule a quote of User A's 'followers' post -> 403
    const followersSchedRes = await app.fetch(
      new Request('http://localhost/api/scheduled-posts', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: authCookie(sessionBToken),
        },
        body: JSON.stringify({
          content: 'Trying to quote followers-only post without following',
          quotedPostId: followersOnlyQuotePostId,
          scheduledAt: futureIso,
        }),
      }),
      env,
    );
    assert.equal(followersSchedRes.status, 403);

    // 3. Author A can self-quote their own 'nobody' post
    const selfQuoteRes = await app.fetch(
      new Request('http://localhost/api/scheduled-posts', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: authCookie(sessionAToken),
        },
        body: JSON.stringify({
          content: 'Author self-quoting own nobody post',
          quotedPostId: nobodyPostId,
          scheduledAt: futureIso,
        }),
      }),
      env,
    );
    assert.equal(selfQuoteRes.status, 201);
    const selfQuoteData = (await selfQuoteRes.json()) as {
      scheduledPost: { id: string };
    };
    createdScheduledIds.push(selfQuoteData.scheduledPost.id);

    // 4. User B schedules a quote of revocablePostId (currently 'everyone') -> 201
    const okSchedRes = await app.fetch(
      new Request('http://localhost/api/scheduled-posts', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: authCookie(sessionBToken),
        },
        body: JSON.stringify({
          content: 'Valid quote at schedule time',
          quotedPostId: revocablePostId,
          scheduledAt: futureIso,
        }),
      }),
      env,
    );
    assert.equal(okSchedRes.status, 201);
    const okSchedData = (await okSchedRes.json()) as {
      scheduledPost: { id: string };
    };
    const revocableSchedId = okSchedData.scheduledPost.id;
    createdScheduledIds.push(revocableSchedId);

    // 5. Updating scheduled post via PATCH to point to nobodyPostId -> 403
    const patchForbiddenRes = await app.fetch(
      new Request(`http://localhost/api/scheduled-posts/${revocableSchedId}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          cookie: authCookie(sessionBToken),
        },
        body: JSON.stringify({
          quotedPostId: nobodyPostId,
        }),
      }),
      env,
    );
    assert.equal(patchForbiddenRes.status, 403);

    // 6. Author A changes revocablePostId.quote_policy to 'nobody' before due time
    const dueIso = new Date(Date.now() - 60 * 1000).toISOString();
    await db.batch([
      db
        .prepare("UPDATE posts SET quote_policy = 'nobody' WHERE id = ?")
        .bind(revocablePostId),
      db
        .prepare('UPDATE scheduled_posts SET scheduled_at = ? WHERE id = ?')
        .bind(dueIso, revocableSchedId),
    ]);

    const batchRes = await runScheduledPostsBatch(env, { now: new Date() });
    assert.ok(batchRes.failed >= 1);

    const failedRow = await db
      .prepare(
        'SELECT status, error_message, published_post_id FROM scheduled_posts WHERE id = ?',
      )
      .bind(revocableSchedId)
      .first<{
        status: string;
        error_message: string;
        published_post_id: string | null;
      }>();
    assert.equal(failedRow?.status, 'failed');
    assert.equal(failedRow?.published_post_id, null);
    assert.match(failedRow?.error_message || '', /禁止.*引用/);

    // Confirm no post was written to posts table for this quoting attempt
    const leakedPost = await db
      .prepare(
        'SELECT id FROM posts WHERE author_id = ? AND quoted_post_id = ? LIMIT 1',
      )
      .bind(userBId, revocablePostId)
      .first<{ id: string }>();
    assert.equal(leakedPost, null);
  });
});
