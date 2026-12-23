import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { adminRoutes } from '../src/routes/admin';
import { authRoutes } from '../src/routes/auth';
import {
  DISCOVER_RECOMMENDED_USERS_QUERIES,
  discoverRoutes,
} from '../src/routes/discover';
import { postRoutes } from '../src/routes/posts';
import { MENTION_CANDIDATE_QUERIES, userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/admin', adminRoutes);
app.route('/api/discover', discoverRoutes);
app.route('/api/posts', postRoutes);
app.route('/api/users', userRoutes);

const RUN_PREFIX = `uc_${Math.random().toString(36).slice(2, 8)}`;
const UNICODE_PREFIX_UPPER_SUFFIX = '\u{10FFFF}';

interface QueryPlanRow {
  detail: string;
}

async function getQueryPlan(
  db: D1Database,
  sql: string,
  params: (string | number)[] = [],
): Promise<string[]> {
  const res = await db
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .bind(...params)
    .all<QueryPlanRow>();
  return (res.results ?? []).map((r) => String(r.detail));
}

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

async function registerUser(
  env: AppEnv['Bindings'],
  email: string,
  nickname: string,
): Promise<{ id: string; cookie: string }> {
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
      body: JSON.stringify({ email, code: sendData.devCode, nickname }),
    },
    env,
  );
  assert.equal(verifyRes.status, 200);
  const verifyData = (await verifyRes.json()) as { user: { id: string } };
  return {
    id: verifyData.user.id,
    cookie: extractCookieHeader(verifyRes),
  };
}

describe('Materialized user counters & indexed discover/mention queries', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy>>;
  let db: D1Database;
  let env: AppEnv['Bindings'];
  const createdUserIds: string[] = [];
  const createdPostIds: string[] = [];

  before(async () => {
    proxy = await getPlatformProxy({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: {
        path: path.resolve(process.cwd(), '.wrangler/state/v3'),
      },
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
      await db.prepare('DELETE FROM posts WHERE id = ?').bind(postId).run();
    }
    for (const userId of createdUserIds) {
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
        .prepare(
          'DELETE FROM notifications WHERE recipient_id = ? OR actor_id = ?',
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
    await proxy.dispose();
  });

  it('EXPLAIN QUERY PLAN regressions: no correlated count subqueries and no temp B-tree sorts', async () => {
    const discoverGuestPlan = await getQueryPlan(
      db,
      DISCOVER_RECOMMENDED_USERS_QUERIES.guest,
      [5],
    );
    const discoverGuestText = discoverGuestPlan.join('\n');
    assert.match(discoverGuestText, /USING INDEX idx_users_discover_rank/);
    assert.doesNotMatch(discoverGuestText, /CORRELATED SCALAR SUBQUERY/i);
    assert.doesNotMatch(discoverGuestText, /USE TEMP B-TREE FOR ORDER BY/i);

    const discoverAuthPlan = await getQueryPlan(
      db,
      DISCOVER_RECOMMENDED_USERS_QUERIES.authenticated,
      ['viewer_1', 'viewer_1', 'viewer_1', 'viewer_1', 5],
    );
    const discoverAuthText = discoverAuthPlan.join('\n');
    assert.match(discoverAuthText, /USING INDEX idx_users_discover_rank/);
    assert.doesNotMatch(discoverAuthText, /CORRELATED SCALAR SUBQUERY/i);
    assert.doesNotMatch(discoverAuthText, /USE TEMP B-TREE FOR ORDER BY/i);

    const mentionEmptyPlan = await getQueryPlan(
      db,
      MENTION_CANDIDATE_QUERIES.emptyTopUsers,
      [9],
    );
    const mentionEmptyText = mentionEmptyPlan.join('\n');
    assert.match(mentionEmptyText, /USING INDEX idx_users_followers_created/);
    assert.doesNotMatch(mentionEmptyText, /CORRELATED SCALAR SUBQUERY/i);
    assert.doesNotMatch(mentionEmptyText, /USE TEMP B-TREE FOR ORDER BY/i);

    const mentionPrefixPlan = await getQueryPlan(
      db,
      MENTION_CANDIDATE_QUERIES.prefixUsers,
      ['alice', `alice${UNICODE_PREFIX_UPPER_SUFFIX}`, 9],
    );
    const mentionPrefixText = mentionPrefixPlan.join('\n');
    assert.match(
      mentionPrefixText,
      /SEARCH u USING INDEX idx_users_nickname_lower_rank/,
    );
    assert.doesNotMatch(mentionPrefixText, /CORRELATED SCALAR SUBQUERY/i);

    const mentionInfixPlan = await getQueryPlan(
      db,
      MENTION_CANDIDATE_QUERIES.infixUsers,
      ['%漫步%', '漫步', `漫步${UNICODE_PREFIX_UPPER_SUFFIX}`, 9],
    );
    const mentionInfixText = mentionInfixPlan.join('\n');
    assert.doesNotMatch(mentionInfixText, /CORRELATED SCALAR SUBQUERY/i);
    assert.doesNotMatch(mentionInfixText, /USE TEMP B-TREE FOR ORDER BY/i);
  });

  it('maintains followers_count, posts_count, and nickname_lower across all write paths', async () => {
    const u1 = await registerUser(
      env,
      `${RUN_PREFIX}_u1@example.com`,
      `Alpha_${RUN_PREFIX}`,
    );
    const u2 = await registerUser(
      env,
      `${RUN_PREFIX}_u2@example.com`,
      `Beta_${RUN_PREFIX}`,
    );
    createdUserIds.push(u1.id, u2.id);

    const initialRow = await db
      .prepare(
        'SELECT nickname, nickname_lower, followers_count, posts_count FROM users WHERE id = ?',
      )
      .bind(u1.id)
      .first<{
        nickname: string;
        nickname_lower: string;
        followers_count: number;
        posts_count: number;
      }>();
    assert.equal(
      initialRow?.nickname_lower,
      `alpha_${RUN_PREFIX}`.toLowerCase(),
    );
    assert.equal(initialRow?.followers_count, 0);
    assert.equal(initialRow?.posts_count, 0);

    // Rename u1 and verify nickname_lower updates
    const renamed = `Gamma_${RUN_PREFIX}`;
    const renameRes = await app.request(
      'http://localhost/api/auth/profile',
      {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          cookie: u1.cookie,
        },
        body: JSON.stringify({ nickname: renamed }),
      },
      env,
    );
    assert.equal(renameRes.status, 200);
    const afterRename = await db
      .prepare('SELECT nickname_lower FROM users WHERE id = ?')
      .bind(u1.id)
      .first<{ nickname_lower: string }>();
    assert.equal(afterRename?.nickname_lower, renamed.toLowerCase());

    // Follow u1 from u2 -> followers_count becomes 1
    const followRes = await app.request(
      `http://localhost/api/users/${u1.id}/follow`,
      {
        method: 'POST',
        headers: { cookie: u2.cookie },
      },
      env,
    );
    assert.equal(followRes.status, 200);
    const afterFollow = await db
      .prepare('SELECT followers_count FROM users WHERE id = ?')
      .bind(u1.id)
      .first<{ followers_count: number }>();
    assert.equal(afterFollow?.followers_count, 1);

    // Unfollow u1 from u2 -> followers_count becomes 0
    const unfollowRes = await app.request(
      `http://localhost/api/users/${u1.id}/follow`,
      {
        method: 'POST',
        headers: { cookie: u2.cookie },
      },
      env,
    );
    assert.equal(unfollowRes.status, 200);
    const afterUnfollow = await db
      .prepare('SELECT followers_count FROM users WHERE id = ?')
      .bind(u1.id)
      .first<{ followers_count: number }>();
    assert.equal(afterUnfollow?.followers_count, 0);

    // Create two posts as u1 -> posts_count becomes 2
    const postIds: string[] = [];
    for (let i = 0; i < 2; i++) {
      const createPostRes = await app.request(
        'http://localhost/api/posts',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: u1.cookie,
          },
          body: JSON.stringify({ content: `Counter test post #${i}` }),
        },
        env,
      );
      assert.equal(createPostRes.status, 201);
      const data = (await createPostRes.json()) as { post: { id: string } };
      postIds.push(data.post.id);
      createdPostIds.push(data.post.id);
    }

    const afterCreatePosts = await db
      .prepare('SELECT posts_count FROM users WHERE id = ?')
      .bind(u1.id)
      .first<{ posts_count: number }>();
    assert.equal(afterCreatePosts?.posts_count, 2);

    // User deletes first post -> posts_count becomes 1
    const delRes = await app.request(
      `http://localhost/api/posts/${postIds[0]}`,
      {
        method: 'DELETE',
        headers: { cookie: u1.cookie },
      },
      env,
    );
    assert.equal(delRes.status, 200);
    const afterUserDelete = await db
      .prepare('SELECT posts_count FROM users WHERE id = ?')
      .bind(u1.id)
      .first<{ posts_count: number }>();
    assert.equal(afterUserDelete?.posts_count, 1);

    // Admin deletes second post -> posts_count becomes 0
    const adminToken = `${RUN_PREFIX}_admin_tok`;
    const adminTokenBuf = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(adminToken),
    );
    const adminTokenHash = Array.from(new Uint8Array(adminTokenBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    await db
      .prepare(
        `INSERT INTO admin_sessions (id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?)`,
      )
      .bind(
        `${RUN_PREFIX}_as`,
        adminTokenHash,
        new Date(Date.now() + 3600_000).toISOString(),
        new Date().toISOString(),
      )
      .run();

    const adminDelRes = await app.request(
      `http://localhost/api/admin/posts/${postIds[1]}`,
      {
        method: 'DELETE',
        headers: { cookie: `admin_session=${adminToken}` },
      },
      env,
    );
    assert.equal(adminDelRes.status, 200);
    await db
      .prepare('DELETE FROM admin_sessions WHERE id = ?')
      .bind(`${RUN_PREFIX}_as`)
      .run();

    const afterAdminDelete = await db
      .prepare('SELECT posts_count FROM users WHERE id = ?')
      .bind(u1.id)
      .first<{ posts_count: number }>();
    assert.equal(afterAdminDelete?.posts_count, 0);
  });

  it('returns identical ordering for discover & mention-candidates across guest, auth, empty, prefix, Chinese infix, and self-demotion', async () => {
    const tag = `q_${RUN_PREFIX.slice(-6)}`;
    // Create test users with controlled nicknames and counters
    const viewer = await registerUser(
      env,
      `${RUN_PREFIX}_viewer@example.com`,
      `${tag}SelfUser`,
    );
    const prefixHigh = await registerUser(
      env,
      `${RUN_PREFIX}_ph@example.com`,
      `${tag}PrefixHigh`,
    );
    const prefixLow = await registerUser(
      env,
      `${RUN_PREFIX}_pl@example.com`,
      `${tag}PrefixLow`,
    );
    const cjkInfixHigh = await registerUser(
      env,
      `${RUN_PREFIX}_cih@example.com`,
      `清风${tag}星辰`,
    );
    const cjkInfixLow = await registerUser(
      env,
      `${RUN_PREFIX}_cil@example.com`,
      `微雨${tag}星辰`,
    );
    createdUserIds.push(
      viewer.id,
      prefixHigh.id,
      prefixLow.id,
      cjkInfixHigh.id,
      cjkInfixLow.id,
    );

    // Set high followers_count on viewer to test self-demotion explicitly
    await db.batch([
      db
        .prepare(
          'UPDATE users SET followers_count = 99999, posts_count = 50 WHERE id = ?',
        )
        .bind(viewer.id),
      db
        .prepare(
          'UPDATE users SET followers_count = 50000, posts_count = 20 WHERE id = ?',
        )
        .bind(prefixHigh.id),
      db
        .prepare(
          'UPDATE users SET followers_count = 40000, posts_count = 10 WHERE id = ?',
        )
        .bind(prefixLow.id),
      db
        .prepare(
          'UPDATE users SET followers_count = 80000, posts_count = 30 WHERE id = ?',
        )
        .bind(cjkInfixHigh.id),
      db
        .prepare(
          'UPDATE users SET followers_count = 30000, posts_count = 5 WHERE id = ?',
        )
        .bind(cjkInfixLow.id),
    ]);

    // 1. Discover guest: viewer (99999) > cjkInfixHigh (80000) > prefixHigh (50000) > prefixLow (40000) > cjkInfixLow (30000)
    const discoverGuestRes = await app.request(
      'http://localhost/api/discover/recommended-users?limit=5',
      {},
      env,
    );
    assert.equal(discoverGuestRes.status, 200);
    const discoverGuestBody = (await discoverGuestRes.json()) as {
      users: Array<{ id: string; followersCount: number; postsCount: number }>;
    };
    assert.deepEqual(
      discoverGuestBody.users.map((u) => u.id),
      [viewer.id, cjkInfixHigh.id, prefixHigh.id, prefixLow.id, cjkInfixLow.id],
    );

    // Viewer follows cjkInfixHigh -> discover auth must exclude BOTH viewer and cjkInfixHigh
    await db
      .prepare(
        'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(viewer.id, cjkInfixHigh.id, new Date().toISOString())
      .run();

    const discoverAuthRes = await app.request(
      'http://localhost/api/discover/recommended-users?limit=3',
      { headers: { cookie: viewer.cookie } },
      env,
    );
    assert.equal(discoverAuthRes.status, 200);
    const discoverAuthBody = (await discoverAuthRes.json()) as {
      users: Array<Record<string, unknown> & { id: string }>;
    };
    assert.deepEqual(
      discoverAuthBody.users.map((u) => u.id),
      [prefixHigh.id, prefixLow.id, cjkInfixLow.id],
    );
    for (const u of discoverAuthBody.users) {
      assert.equal(
        'topicPostsCount' in u,
        false,
        'GET /recommended-users should not include topicPostsCount',
      );
    }

    // Bidirectional user_blocks exclusion: viewer blocks prefixHigh, prefixLow blocks viewer
    await db.batch([
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(viewer.id, prefixHigh.id, new Date().toISOString()),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(prefixLow.id, viewer.id, new Date().toISOString()),
    ]);

    const discoverBlockedRes = await app.request(
      'http://localhost/api/discover/recommended-users?limit=3',
      { headers: { cookie: viewer.cookie } },
      env,
    );
    assert.equal(discoverBlockedRes.status, 200);
    const discoverBlockedBody = (await discoverBlockedRes.json()) as {
      users: Array<{ id: string }>;
    };
    const blockedResultIds = discoverBlockedBody.users.map((u) => u.id);
    assert.ok(
      !blockedResultIds.includes(prefixHigh.id),
      'should exclude users blocked by viewer',
    );
    assert.ok(
      !blockedResultIds.includes(prefixLow.id),
      'should exclude users who blocked viewer',
    );
    assert.equal(
      blockedResultIds[0],
      cjkInfixLow.id,
      'unblocked highest-ranked user should remain first',
    );

    await db
      .prepare('DELETE FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?')
      .bind(viewer.id, viewer.id)
      .run();

    // 2. Empty mention-candidates (logged in as viewer): official accounts first, then top non-self users, viewer demoted
    const mentionEmptyRes = await app.request(
      'http://localhost/api/users/mention-candidates?limit=6',
      { headers: { cookie: viewer.cookie } },
      env,
    );
    assert.equal(mentionEmptyRes.status, 200);
    const mentionEmptyBody = (await mentionEmptyRes.json()) as {
      users: Array<{ id: string; isOfficial: boolean }>;
    };
    assert.ok(mentionEmptyBody.users[0]?.isOfficial);
    assert.ok(
      !mentionEmptyBody.users.slice(0, 5).some((u) => u.id === viewer.id),
      'viewer should be demoted behind non-self users in empty mention-candidates',
    );

    // 3. Prefix + infix mention-candidates for `tag` (logged in as viewer):
    // Prefix non-self (prefixHigh, prefixLow) -> Prefix self (viewer, even though followers_count=99999)
    // -> Infix non-self (cjkInfixHigh, cjkInfixLow)
    const mentionTagRes = await app.request(
      `http://localhost/api/users/mention-candidates?q=${encodeURIComponent(tag.toUpperCase())}&limit=10`,
      { headers: { cookie: viewer.cookie } },
      env,
    );
    assert.equal(mentionTagRes.status, 200);
    const mentionTagBody = (await mentionTagRes.json()) as {
      users: Array<{ id: string }>;
    };
    assert.deepEqual(
      mentionTagBody.users.map((u) => u.id),
      [prefixHigh.id, prefixLow.id, viewer.id, cjkInfixHigh.id, cjkInfixLow.id],
    );

    // 4. Chinese substring query (`星辰`): infix fallback matches both Chinese nicknames ordered by followers_count DESC
    const mentionCjkRes = await app.request(
      `http://localhost/api/users/mention-candidates?q=${encodeURIComponent(`${tag}星辰`)}&limit=5`,
      { headers: { cookie: viewer.cookie } },
      env,
    );
    assert.equal(mentionCjkRes.status, 200);
    const mentionCjkBody = (await mentionCjkRes.json()) as {
      users: Array<{ id: string }>;
    };
    assert.deepEqual(
      mentionCjkBody.users.map((u) => u.id),
      [cjkInfixHigh.id, cjkInfixLow.id],
    );

    // 5. Validation errors preserved
    const badDiscoverRes = await app.request(
      'http://localhost/api/discover/recommended-users?limit=0',
      {},
      env,
    );
    assert.equal(badDiscoverRes.status, 400);

    const badMentionRes = await app.request(
      'http://localhost/api/users/mention-candidates?limit=25',
      {},
      env,
    );
    assert.equal(badMentionRes.status, 400);
  });
});
