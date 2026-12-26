import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  buildResolveMentionOfficialAccountsSql,
  buildResolveMentionUsersByNicknameSql,
  RESOLVE_MENTION_BY_USER_ID_SQL,
  resolveMentionedUsers,
} from '../src/lib/mentions';
import { adminRoutes } from '../src/routes/admin';
import { authRoutes } from '../src/routes/auth';
import {
  DISCOVER_RECOMMENDED_USERS_QUERIES,
  discoverRoutes,
} from '../src/routes/discover';
import {
  buildAuthorLookupByIdSql,
  buildAuthorLookupByNicknameLowerSql,
  postRoutes,
} from '../src/routes/posts';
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
      [
        'viewer_1',
        'viewer_1',
        'viewer_1',
        'viewer_1',
        'viewer_1',
        'viewer_1',
        5,
      ],
    );
    const discoverAuthText = discoverAuthPlan.join('\n');
    assert.match(discoverAuthText, /USING INDEX idx_users_discover_rank/);
    assert.doesNotMatch(discoverAuthText, /CORRELATED SCALAR SUBQUERY/i);
    assert.doesNotMatch(discoverAuthText, /USE TEMP B-TREE FOR ORDER BY/i);
    assert.doesNotMatch(discoverAuthText, /SCAN (?:fr|uf_rev)\b/i);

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

  it('EXPLAIN QUERY PLAN: mention resolution and posts author pre-resolution hit idx_users_nickname_lower_rank without scanning users', async () => {
    const mentionSinglePlan = await getQueryPlan(
      db,
      buildResolveMentionUsersByNicknameSql(1),
      ['alice'],
    );
    const mentionSingleText = mentionSinglePlan.join('\n');
    assert.match(
      mentionSingleText,
      /SEARCH u USING INDEX idx_users_nickname_lower_rank/,
    );
    assert.doesNotMatch(mentionSingleText, /SCAN u\b/);

    const mentionMultiPlan = await getQueryPlan(
      db,
      buildResolveMentionUsersByNicknameSql(2),
      ['alice', 'bob'],
    );
    const mentionMultiText = mentionMultiPlan.join('\n');
    assert.match(
      mentionMultiText,
      /SEARCH u USING INDEX idx_users_nickname_lower_rank/,
    );
    assert.doesNotMatch(mentionMultiText, /SCAN u\b/);

    const mentionOfficialPlan = await getQueryPlan(
      db,
      buildResolveMentionOfficialAccountsSql(2),
      ['official_feedback', '官方', 'official_feedback', '官方'],
    );
    const mentionOfficialText = mentionOfficialPlan.join('\n');
    assert.match(
      mentionOfficialText,
      /SEARCH u USING INDEX sqlite_autoindex_users_1/,
    );
    assert.doesNotMatch(mentionOfficialText, /SCAN u\b/);

    const mentionByIdPlan = await getQueryPlan(
      db,
      RESOLVE_MENTION_BY_USER_ID_SQL,
      ['official_feedback'],
    );
    const mentionByIdText = mentionByIdPlan.join('\n');
    assert.match(
      mentionByIdText,
      /SEARCH u USING INDEX sqlite_autoindex_users_1/,
    );
    assert.doesNotMatch(mentionByIdText, /SCAN u\b/);

    const authorNickSinglePlan = await getQueryPlan(
      db,
      buildAuthorLookupByNicknameLowerSql(1),
      ['alice'],
    );
    const authorNickSingleText = authorNickSinglePlan.join('\n');
    assert.match(
      authorNickSingleText,
      /SEARCH users USING COVERING INDEX idx_users_nickname_lower_rank/,
    );
    assert.doesNotMatch(authorNickSingleText, /SCAN users\b/);

    const authorNickMultiPlan = await getQueryPlan(
      db,
      buildAuthorLookupByNicknameLowerSql(2),
      ['alice', 'bob'],
    );
    const authorNickMultiText = authorNickMultiPlan.join('\n');
    assert.match(
      authorNickMultiText,
      /SEARCH users USING COVERING INDEX idx_users_nickname_lower_rank/,
    );
    assert.doesNotMatch(authorNickMultiText, /SCAN users\b/);

    const authorIdPlan = await getQueryPlan(db, buildAuthorLookupByIdSql(2), [
      'user_1',
      'user_2',
    ]);
    const authorIdText = authorIdPlan.join('\n');
    assert.match(
      authorIdText,
      /SEARCH users USING (COVERING )?INDEX sqlite_autoindex_users_1/,
    );
    assert.doesNotMatch(authorIdText, /SCAN users\b/);
  });

  it('resolveMentionedUsers preserves exact-match priority, created_at tie-breaking, and official feedback aliases', async () => {
    const upperNick = `CaseTest_${RUN_PREFIX}`;
    const lowerNick = `casetest_${RUN_PREFIX}`;

    const uUpper = await registerUser(
      env,
      `${RUN_PREFIX}_case_upper@example.com`,
      upperNick,
    );
    const uLower = await registerUser(
      env,
      `${RUN_PREFIX}_case_lower@example.com`,
      lowerNick,
    );
    createdUserIds.push(uUpper.id, uLower.id);

    // Force deterministic created_at order: uUpper is older than uLower
    await db.batch([
      db
        .prepare('UPDATE users SET created_at = ? WHERE id = ?')
        .bind('2026-01-01T00:00:00.000Z', uUpper.id),
      db
        .prepare('UPDATE users SET created_at = ? WHERE id = ?')
        .bind('2026-01-02T00:00:00.000Z', uLower.id),
    ]);

    // Exact match prefers uLower even though uUpper is older
    const exactRes = await resolveMentionedUsers(db, [lowerNick]);
    assert.equal(exactRes.length, 1);
    assert.equal(exactRes[0]?.userId, uLower.id);
    assert.equal(exactRes[0]?.nickname, lowerNick);

    // Case-insensitive match with no exact match picks older uUpper (created_at ASC)
    const ciRes = await resolveMentionedUsers(db, [upperNick.toUpperCase()]);
    assert.equal(ciRes.length, 1);
    assert.equal(ciRes[0]?.userId, uUpper.id);

    // Official aliases deduplicate to official_feedback with official metadata
    const officialRes = await resolveMentionedUsers(db, [
      '官方',
      'official_feedback',
      'official',
      upperNick,
      'definitely_missing_user_xyz',
    ]);
    assert.equal(officialRes.length, 2);
    assert.equal(officialRes[0]?.userId, 'official_feedback');
    assert.equal(officialRes[0]?.isOfficial, true);
    assert.equal(officialRes[0]?.isFeedbackAccount, true);
    assert.equal(officialRes[0]?.officialBadge, '官方');
    assert.equal(officialRes[1]?.userId, uUpper.id);
    assert.equal(officialRes[1]?.isOfficial, false);
  });

  it('GET /api/posts handles indexed multi-author AND filtering, short-circuiting, and keyword search pagination totals', async () => {
    const nickA = `FeedAlpha_${RUN_PREFIX}`;
    const nickB = `FeedBeta_${RUN_PREFIX}`;
    const kw = `kwtoken_${RUN_PREFIX}`;

    const uA = await registerUser(env, `${RUN_PREFIX}_fa@example.com`, nickA);
    const uB = await registerUser(env, `${RUN_PREFIX}_fb@example.com`, nickB);
    createdUserIds.push(uA.id, uB.id);

    // Create 3 posts by uA and 1 post by uB containing kw
    for (let i = 0; i < 3; i += 1) {
      const res = await app.request(
        'http://localhost/api/posts',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', cookie: uA.cookie },
          body: JSON.stringify({ content: `Alpha post #${i} ${kw}` }),
        },
        env,
      );
      assert.equal(res.status, 201);
      const body = (await res.json()) as { post: { id: string } };
      createdPostIds.push(body.post.id);
    }

    const resB = await app.request(
      'http://localhost/api/posts',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: uB.cookie },
        body: JSON.stringify({ content: `Beta post ${kw}` }),
      },
      env,
    );
    assert.equal(resB.status, 201);
    const bodyB = (await resB.json()) as { post: { id: string } };
    createdPostIds.push(bodyB.post.id);

    // 1. Single author by case-insensitive nickname & by user ID
    const byNickRes = await app.request(
      `http://localhost/api/posts?author=${encodeURIComponent(nickA.toLowerCase())}&limit=10`,
      {},
      env,
    );
    assert.equal(byNickRes.status, 200);
    const byNickBody = (await byNickRes.json()) as {
      posts: Array<{ author: { id: string } }>;
      total: number;
      siteName: string;
    };
    assert.equal(byNickBody.total, 3);
    assert.equal(byNickBody.posts.length, 3);
    assert.ok(byNickBody.posts.every((p) => p.author.id === uA.id));
    assert.ok(byNickBody.siteName.length > 0);

    const byIdRes = await app.request(
      `http://localhost/api/posts?author=${encodeURIComponent(uA.id)}&limit=10`,
      {},
      env,
    );
    assert.equal(byIdRes.status, 200);
    const byIdBody = (await byIdRes.json()) as { total: number };
    assert.equal(byIdBody.total, 3);

    // 2. Multi-author AND: conflicting authors short-circuit to empty
    const conflictRes = await app.request(
      `http://localhost/api/posts?author=${encodeURIComponent(nickA)}&q=${encodeURIComponent(`from:${nickB}`)}`,
      {},
      env,
    );
    assert.equal(conflictRes.status, 200);
    const conflictBody = (await conflictRes.json()) as {
      posts: unknown[];
      total: number;
      siteName: string;
    };
    assert.deepEqual(conflictBody.posts, []);
    assert.equal(conflictBody.total, 0);
    assert.ok(conflictBody.siteName.length > 0);

    // 3. Multi-author AND: same user via ID + nickname intersects to uA
    const sameUserRes = await app.request(
      `http://localhost/api/posts?author=${encodeURIComponent(uA.id)}&q=${encodeURIComponent(`from:${nickA.toUpperCase()}`)}`,
      {},
      env,
    );
    assert.equal(sameUserRes.status, 200);
    const sameUserBody = (await sameUserRes.json()) as { total: number };
    assert.equal(sameUserBody.total, 3);

    // 4. Non-existent author short-circuits to empty
    const missingAuthorRes = await app.request(
      `http://localhost/api/posts?author=${encodeURIComponent(`no_such_${RUN_PREFIX}`)}`,
      {},
      env,
    );
    assert.equal(missingAuthorRes.status, 200);
    const missingAuthorBody = (await missingAuthorRes.json()) as {
      posts: unknown[];
      total: number;
      siteName: string;
    };
    assert.deepEqual(missingAuthorBody.posts, []);
    assert.equal(missingAuthorBody.total, 0);
    assert.ok(missingAuthorBody.siteName.length > 0);

    // 5. Keyword search pagination totals: page 1, page 2, deep empty page (offset >= total), and 0-match
    const kwPage1 = await app.request(
      `http://localhost/api/posts?q=${encodeURIComponent(kw)}&limit=2&offset=0`,
      {},
      env,
    );
    assert.equal(kwPage1.status, 200);
    const kwPage1Body = (await kwPage1.json()) as {
      posts: unknown[];
      total: number;
    };
    assert.equal(kwPage1Body.posts.length, 2);
    assert.equal(kwPage1Body.total, 4);

    const kwPage2 = await app.request(
      `http://localhost/api/posts?q=${encodeURIComponent(kw)}&limit=2&offset=2`,
      {},
      env,
    );
    assert.equal(kwPage2.status, 200);
    const kwPage2Body = (await kwPage2.json()) as {
      posts: unknown[];
      total: number;
    };
    assert.equal(kwPage2Body.posts.length, 2);
    assert.equal(kwPage2Body.total, 4);

    const kwDeepEmpty = await app.request(
      `http://localhost/api/posts?q=${encodeURIComponent(kw)}&limit=2&offset=10`,
      {},
      env,
    );
    assert.equal(kwDeepEmpty.status, 200);
    const kwDeepEmptyBody = (await kwDeepEmpty.json()) as {
      posts: unknown[];
      total: number;
    };
    assert.equal(kwDeepEmptyBody.posts.length, 0);
    assert.equal(kwDeepEmptyBody.total, 4);

    const kwZero = await app.request(
      `http://localhost/api/posts?q=${encodeURIComponent(`no_match_${RUN_PREFIX}`)}&limit=2&offset=0`,
      {},
      env,
    );
    assert.equal(kwZero.status, 200);
    const kwZeroBody = (await kwZero.json()) as {
      posts: unknown[];
      total: number;
    };
    assert.equal(kwZeroBody.posts.length, 0);
    assert.equal(kwZeroBody.total, 0);

    // 6. Keyword search under sort=hot with author filter + deep empty page
    const hotRes = await app.request(
      `http://localhost/api/posts?sort=hot&author=${encodeURIComponent(nickA)}&q=${encodeURIComponent(kw)}&limit=2&offset=0`,
      {},
      env,
    );
    assert.equal(hotRes.status, 200);
    const hotBody = (await hotRes.json()) as {
      posts: unknown[];
      total: number;
    };
    assert.equal(hotBody.posts.length, 2);
    assert.equal(hotBody.total, 3);

    // 7. Keyword search under sort=following (uB follows uA)
    const followRes = await app.request(
      `http://localhost/api/users/${uA.id}/follow`,
      { method: 'POST', headers: { cookie: uB.cookie } },
      env,
    );
    assert.equal(followRes.status, 200);

    const followingPage1 = await app.request(
      `http://localhost/api/posts?sort=following&q=${encodeURIComponent(kw)}&limit=2&offset=0`,
      { headers: { cookie: uB.cookie } },
      env,
    );
    assert.equal(followingPage1.status, 200);
    const followingPage1Body = (await followingPage1.json()) as {
      posts: unknown[];
      total: number;
    };
    assert.equal(followingPage1Body.posts.length, 2);
    assert.equal(followingPage1Body.total, 3);

    const followingDeepEmpty = await app.request(
      `http://localhost/api/posts?sort=following&q=${encodeURIComponent(kw)}&limit=2&offset=5`,
      { headers: { cookie: uB.cookie } },
      env,
    );
    assert.equal(followingDeepEmpty.status, 200);
    const followingDeepEmptyBody = (await followingDeepEmpty.json()) as {
      posts: unknown[];
      total: number;
    };
    assert.equal(followingDeepEmptyBody.posts.length, 0);
    assert.equal(followingDeepEmptyBody.total, 3);
  });
});
