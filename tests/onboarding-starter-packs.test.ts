import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { authRoutes } from '../src/routes/auth';
import { discoverRoutes } from '../src/routes/discover';
import { postRoutes } from '../src/routes/posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/discover', discoverRoutes);
app.route('/api/posts', postRoutes);
app.route('/api/users', userRoutes);

const RUN_PREFIX = `ob_${Math.random().toString(36).slice(2, 8)}`;

function createEnv(db: D1Database): AppEnv['Bindings'] {
  return {
    DB: db,
    ASSETS: {
      fetch: async () => new Response('Not Found', { status: 404 }),
    },
  } as unknown as AppEnv['Bindings'];
}

function extractCookieHeader(res: Response): string {
  const raw = res.headers.get('set-cookie') || '';
  const parts = raw
    .split(/,(?=[^;]+?=)/)
    .map((c) => c.split(';')[0].trim())
    .filter(Boolean);
  return parts.join('; ');
}

async function loginOrRegister(
  env: AppEnv['Bindings'],
  email: string,
  nickname?: string,
): Promise<{ id: string; isNewUser: boolean; cookie: string }> {
  const sendRes = await app.request(
    'http://localhost/api/auth/send-code',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email }),
    },
    env,
  );
  assert.equal(sendRes.status, 200);
  const sendData = (await sendRes.json()) as { devCode: string };
  assert.ok(sendData.devCode);

  const verifyRes = await app.request(
    'http://localhost/api/auth/verify-code',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email,
        code: sendData.devCode,
        ...(nickname ? { nickname } : {}),
      }),
    },
    env,
  );
  assert.equal(verifyRes.status, 200);
  const verifyData = (await verifyRes.json()) as {
    ok: boolean;
    isNewUser: boolean;
    user: { id: string };
  };
  assert.equal(verifyData.ok, true);
  return {
    id: verifyData.user.id,
    isNewUser: verifyData.isNewUser,
    cookie: extractCookieHeader(verifyRes),
  };
}

describe('Onboarding isNewUser, batch follow & starter packs API', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy>>;
  let db: D1Database;
  let env: AppEnv['Bindings'];
  const createdUserIds: string[] = [];
  const createdPostIds: string[] = [];
  const createdEmails: string[] = [];
  const createdTags: string[] = [];

  before(async () => {
    proxy = await getPlatformProxy({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: '.wrangler/state/v3' },
    });
    db = (proxy.env as { DB: D1Database }).DB;
    env = createEnv(db);
  });

  after(async () => {
    for (const postId of createdPostIds) {
      await db
        .prepare('DELETE FROM post_tags WHERE post_id = ?')
        .bind(postId)
        .run();
      await db
        .prepare('DELETE FROM post_metrics WHERE post_id = ?')
        .bind(postId)
        .run();
      await db.prepare('DELETE FROM posts WHERE id = ?').bind(postId).run();
    }
    for (const tag of createdTags) {
      await db.prepare('DELETE FROM topic_stats WHERE tag = ?').bind(tag).run();
    }
    for (const userId of createdUserIds) {
      await db
        .prepare(
          'DELETE FROM notifications WHERE recipient_id = ? OR actor_id = ?',
        )
        .bind(userId, userId)
        .run();
      await db
        .prepare(
          'DELETE FROM user_follows WHERE follower_id = ? OR following_id = ?',
        )
        .bind(userId, userId)
        .run();
      await db
        .prepare(
          'DELETE FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?',
        )
        .bind(userId, userId)
        .run();
      await db
        .prepare('DELETE FROM sessions WHERE user_id = ?')
        .bind(userId)
        .run();
      await db
        .prepare('DELETE FROM user_profiles WHERE user_id = ?')
        .bind(userId)
        .run();
      await db.prepare('DELETE FROM users WHERE id = ?').bind(userId).run();
    }
    for (const email of createdEmails) {
      await db
        .prepare('DELETE FROM email_otps WHERE email = ?')
        .bind(email)
        .run();
    }
    await proxy.dispose();
  });

  it('returns isNewUser: true on first signup and isNewUser: false on subsequent login', async () => {
    const email = `${RUN_PREFIX}_signup@example.com`;
    createdEmails.push(email);

    const first = await loginOrRegister(env, email, `${RUN_PREFIX}_first`);
    createdUserIds.push(first.id);
    assert.equal(first.isNewUser, true);

    // Clear rate-limit window by removing consumed OTP created_at restriction
    await db
      .prepare('DELETE FROM email_otps WHERE email = ?')
      .bind(email)
      .run();

    const second = await loginOrRegister(env, email);
    assert.equal(second.id, first.id);
    assert.equal(second.isNewUser, false);
  });

  it('validates and executes POST /api/users/follow-batch idempotently', async () => {
    const unauthRes = await app.request(
      'http://localhost/api/users/follow-batch',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userIds: ['u1'] }),
      },
      env,
    );
    assert.equal(unauthRes.status, 401);

    const emailA = `${RUN_PREFIX}_follower@example.com`;
    const emailB = `${RUN_PREFIX}_target1@example.com`;
    const emailC = `${RUN_PREFIX}_target2@example.com`;
    const emailBlocked = `${RUN_PREFIX}_blocked@example.com`;
    createdEmails.push(emailA, emailB, emailC, emailBlocked);

    const userA = await loginOrRegister(env, emailA, `${RUN_PREFIX}_A`);
    const userB = await loginOrRegister(env, emailB, `${RUN_PREFIX}_B`);
    const userC = await loginOrRegister(env, emailC, `${RUN_PREFIX}_C`);
    const userBlocked = await loginOrRegister(
      env,
      emailBlocked,
      `${RUN_PREFIX}_Blocked`,
    );
    createdUserIds.push(userA.id, userB.id, userC.id, userBlocked.id);

    // Block userBlocked so follow-batch filters them out
    await db
      .prepare(
        'INSERT OR IGNORE INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(userA.id, userBlocked.id, new Date().toISOString())
      .run();

    // Reject empty array
    const emptyRes = await app.request(
      'http://localhost/api/users/follow-batch',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: userA.cookie,
        },
        body: JSON.stringify({ userIds: [] }),
      },
      env,
    );
    assert.equal(emptyRes.status, 400);

    // Reject > 30 items
    const tooManyRes = await app.request(
      'http://localhost/api/users/follow-batch',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: userA.cookie,
        },
        body: JSON.stringify({
          userIds: Array.from({ length: 31 }, (_, i) => `id-${i}`),
        }),
      },
      env,
    );
    assert.equal(tooManyRes.status, 400);

    // Valid batch containing duplicates, self ID, nonexistent ID, and blocked user ID
    const batchRes = await app.request(
      'http://localhost/api/users/follow-batch',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: userA.cookie,
        },
        body: JSON.stringify({
          userIds: [
            userB.id,
            userB.id,
            userA.id,
            'non-existent-user-id',
            userBlocked.id,
            userC.id,
          ],
        }),
      },
      env,
    );
    assert.equal(batchRes.status, 200);
    const batchData = (await batchRes.json()) as {
      ok: boolean;
      followedCount: number;
      followedUserIds: string[];
      alreadyFollowingUserIds: string[];
      skippedUserIds: string[];
      followingCount: number;
    };
    assert.equal(batchData.ok, true);
    assert.equal(batchData.followedCount, 2);
    assert.deepEqual(batchData.followedUserIds, [userB.id, userC.id]);
    assert.deepEqual(batchData.alreadyFollowingUserIds, []);
    assert.deepEqual(batchData.skippedUserIds, [
      userA.id,
      'non-existent-user-id',
      userBlocked.id,
    ]);
    assert.equal(batchData.followingCount, 2);

    const bCountRow = await db
      .prepare('SELECT followers_count FROM users WHERE id = ?')
      .bind(userB.id)
      .first<{ followers_count: number }>();
    assert.equal(Number(bCountRow?.followers_count ?? 0), 1);

    // Repeat identical batch call -> idempotent, reports alreadyFollowingUserIds & skippedUserIds without follower_count inflation
    const repeatRes = await app.request(
      'http://localhost/api/users/follow-batch',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: userA.cookie,
        },
        body: JSON.stringify({
          userIds: [userB.id, userC.id, userBlocked.id],
        }),
      },
      env,
    );
    assert.equal(repeatRes.status, 200);
    const repeatData = (await repeatRes.json()) as {
      ok: boolean;
      followedCount: number;
      followedUserIds: string[];
      alreadyFollowingUserIds: string[];
      skippedUserIds: string[];
      followingCount: number;
    };
    assert.equal(repeatData.followedCount, 0);
    assert.deepEqual(repeatData.followedUserIds, []);
    assert.deepEqual(repeatData.alreadyFollowingUserIds, [userB.id, userC.id]);
    assert.deepEqual(repeatData.skippedUserIds, [userBlocked.id]);
    assert.equal(repeatData.followingCount, 2);

    const bCountAfterRow = await db
      .prepare('SELECT followers_count FROM users WHERE id = ?')
      .bind(userB.id)
      .first<{ followers_count: number }>();
    assert.equal(Number(bCountAfterRow?.followers_count ?? 0), 1);
  });

  it('returns topic-grouped starter packs and excludes self & already-followed creators', async () => {
    const emailViewer = `${RUN_PREFIX}_viewer@example.com`;
    const emailAuthor1 = `${RUN_PREFIX}_author1@example.com`;
    const emailAuthor2 = `${RUN_PREFIX}_author2@example.com`;
    createdEmails.push(emailViewer, emailAuthor1, emailAuthor2);

    const viewer = await loginOrRegister(env, emailViewer, `${RUN_PREFIX}_V`);
    const author1 = await loginOrRegister(
      env,
      emailAuthor1,
      `${RUN_PREFIX}_A1`,
    );
    const author2 = await loginOrRegister(
      env,
      emailAuthor2,
      `${RUN_PREFIX}_A2`,
    );
    createdUserIds.push(viewer.id, author1.id, author2.id);

    const uniqueTag = `入门包话题_${RUN_PREFIX}`;
    createdTags.push(uniqueTag);

    // Author1 & Author2 publish posts under uniqueTag
    for (const author of [author1, author2]) {
      const postRes = await app.request(
        'http://localhost/api/posts',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: author.cookie,
          },
          body: JSON.stringify({
            content: `分享一个工程实战经验 #${uniqueTag}`,
          }),
        },
        env,
      );
      assert.equal(postRes.status, 201);
      const postData = (await postRes.json()) as { post: { id: string } };
      createdPostIds.push(postData.post.id);
    }

    // Boost topic heat_score so uniqueTag ranks at top for deterministic verification
    await db
      .prepare('UPDATE topic_stats SET heat_score = 999999 WHERE tag = ?')
      .bind(uniqueTag)
      .run();

    // Viewer already follows author1
    const followRes = await app.request(
      'http://localhost/api/users/follow-batch',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: viewer.cookie,
        },
        body: JSON.stringify({ userIds: [author1.id] }),
      },
      env,
    );
    assert.equal(followRes.status, 200);

    const packsRes = await app.request(
      'http://localhost/api/discover/starter-packs?limit=4&usersPerPack=6',
      {
        headers: { cookie: viewer.cookie },
      },
      env,
    );
    assert.equal(packsRes.status, 200);
    const packsData = (await packsRes.json()) as {
      packs: Array<{
        id: string;
        tag: string;
        users: Array<{ id: string; nickname: string; topicPostsCount: number }>;
      }>;
    };

    const targetPack = packsData.packs.find((p) => p.tag === uniqueTag);
    assert.ok(targetPack, `Expected starter pack for tag ${uniqueTag}`);
    const idsInPack = targetPack.users.map((u) => u.id);
    assert.ok(
      idsInPack.includes(author2.id),
      'Should include unfollowed topic author2',
    );
    const author2Entry = targetPack.users.find((u) => u.id === author2.id);
    assert.equal(
      author2Entry?.topicPostsCount,
      1,
      'Starter pack topic user should retain topicPostsCount',
    );
    for (const u of targetPack.users) {
      assert.equal(
        typeof u.topicPostsCount,
        'number',
        'Every starter pack user should include numeric topicPostsCount',
      );
    }
    assert.ok(
      !idsInPack.includes(author1.id),
      'Should exclude already-followed author1',
    );
    assert.ok(!idsInPack.includes(viewer.id), 'Should exclude self');
  });
});
