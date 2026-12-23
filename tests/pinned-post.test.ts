import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { deletePostCascade } from '../src/lib/posts';
import { postRoutes } from '../src/routes/posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/users', userRoutes);
app.route('/api/posts', postRoutes);

describe('Profile pinned post API, ordering, deduplication, and cascade cleanup', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `pinpost_${Date.now()}`;
  const aliceId = `${prefix}_alice`;
  const bobId = `${prefix}_bob`;
  const aliceToken = `${prefix}_alice_tok`;
  const bobToken = `${prefix}_bob_tok`;

  const post1Id = `${prefix}_post1`; // oldest
  const post2Id = `${prefix}_post2`; // middle
  const post3Id = `${prefix}_post3`; // newest
  const bobPostId = `${prefix}_bob_post`;

  const t1 = '2026-06-01T00:01:00.000Z';
  const t2 = '2026-06-01T00:02:00.000Z';
  const t3 = '2026-06-01T00:03:00.000Z';
  const t4 = '2026-06-01T00:04:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  async function req(
    pathname: string,
    options: { method?: string; token?: string; body?: unknown } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    return app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: options.method ?? 'GET',
        headers,
        body:
          options.body !== undefined ? JSON.stringify(options.body) : undefined,
      }),
      { DB: db },
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const users = [
      { id: aliceId, nick: `Alice_${prefix.slice(-5)}`, token: aliceToken },
      { id: bobId, nick: `Bob_${prefix.slice(-5)}`, token: bobToken },
    ];

    for (const u of users) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.com`,
          u.nick,
          u.nick.toLowerCase(),
          `seed_${u.id}`,
          t1,
          t1,
        )
        .run();

      const tokenHash = await sha256Hex(u.token);
      await db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), u.id, tokenHash, futureExp, t1)
        .run();
    }

    const posts = [
      { id: post1Id, authorId: aliceId, content: '第一条较早动态', ts: t1 },
      { id: post2Id, authorId: aliceId, content: '第二条中间动态', ts: t2 },
      { id: post3Id, authorId: aliceId, content: '第三条最新动态', ts: t3 },
      { id: bobPostId, authorId: bobId, content: 'Bob 的动态', ts: t2 },
    ];

    for (const p of posts) {
      await db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, created_at, updated_at)
           VALUES (?, ?, ?, '', ?, ?)`,
        )
        .bind(p.id, p.authorId, p.content, p.ts, p.ts)
        .run();
    }
  });

  after(async () => {
    await db.batch([
      db
        .prepare('DELETE FROM post_reposts WHERE user_id IN (?, ?)')
        .bind(aliceId, bobId),
      db
        .prepare('DELETE FROM user_profiles WHERE user_id IN (?, ?)')
        .bind(aliceId, bobId),
      db
        .prepare('DELETE FROM posts WHERE author_id IN (?, ?)')
        .bind(aliceId, bobId),
      db
        .prepare('DELETE FROM sessions WHERE user_id IN (?, ?)')
        .bind(aliceId, bobId),
      db.prepare('DELETE FROM users WHERE id IN (?, ?)').bind(aliceId, bobId),
    ]);
    await disposeProxy();
  });

  it('rejects unauthenticated, invalid, nonexistent, and non-author pin requests', async () => {
    const unauthPut = await req('/api/users/me/pinned-post', {
      method: 'PUT',
      body: { postId: post1Id },
    });
    assert.equal(unauthPut.status, 401);

    const unauthDelete = await req('/api/users/me/pinned-post', {
      method: 'DELETE',
    });
    assert.equal(unauthDelete.status, 401);

    const badBody = await req('/api/users/me/pinned-post', {
      method: 'PUT',
      token: aliceToken,
      body: { postId: '   ' },
    });
    assert.equal(badBody.status, 400);

    const missingPost = await req('/api/users/me/pinned-post', {
      method: 'PUT',
      token: aliceToken,
      body: { postId: `${prefix}_does_not_exist` },
    });
    assert.equal(missingPost.status, 404);

    const forbiddenPost = await req('/api/users/me/pinned-post', {
      method: 'PUT',
      token: aliceToken,
      body: { postId: bobPostId },
    });
    assert.equal(forbiddenPost.status, 403);
  });

  it('pins, replaces, and unpins posts while reflecting state in profile and post detail', async () => {
    // Initially null
    const initialProfileRes = await req(`/api/users/${aliceId}`);
    assert.equal(initialProfileRes.status, 200);
    const initialProfile = (await initialProfileRes.json()) as {
      user: { pinnedPostId: string | null };
    };
    assert.equal(initialProfile.user.pinnedPostId, null);

    // Pin oldest post (post1)
    const pinRes = await req('/api/users/me/pinned-post', {
      method: 'PUT',
      token: aliceToken,
      body: { postId: post1Id },
    });
    assert.equal(pinRes.status, 200);
    assert.deepEqual(await pinRes.json(), { ok: true, pinnedPostId: post1Id });

    // Profile returns pinnedPostId
    const profileRes = await req(`/api/users/${aliceId}`);
    const profileBody = (await profileRes.json()) as {
      user: { pinnedPostId: string | null };
    };
    assert.equal(profileBody.user.pinnedPostId, post1Id);

    // Post detail returns isPinned: true for post1 and false for post2
    const detail1Res = await req(`/api/posts/${post1Id}`);
    const detail1 = (await detail1Res.json()) as {
      post: { id: string; isPinned: boolean };
    };
    assert.equal(detail1.post.isPinned, true);

    const detail2Res = await req(`/api/posts/${post2Id}`);
    const detail2 = (await detail2Res.json()) as {
      post: { id: string; isPinned: boolean };
    };
    assert.equal(detail2.post.isPinned, false);

    // Replace pin with post2 directly without unpinning first
    const replaceRes = await req('/api/users/me/pinned-post', {
      method: 'PUT',
      token: aliceToken,
      body: { postId: post2Id },
    });
    assert.equal(replaceRes.status, 200);
    assert.deepEqual(await replaceRes.json(), {
      ok: true,
      pinnedPostId: post2Id,
    });

    const detail1AfterReplace = (await (
      await req(`/api/posts/${post1Id}`)
    ).json()) as { post: { isPinned: boolean } };
    const detail2AfterReplace = (await (
      await req(`/api/posts/${post2Id}`)
    ).json()) as { post: { isPinned: boolean } };
    assert.equal(detail1AfterReplace.post.isPinned, false);
    assert.equal(detail2AfterReplace.post.isPinned, true);

    // Unpin
    const unpinRes = await req('/api/users/me/pinned-post', {
      method: 'DELETE',
      token: aliceToken,
    });
    assert.equal(unpinRes.status, 200);
    assert.deepEqual(await unpinRes.json(), { ok: true, pinnedPostId: null });

    const profileAfterUnpin = (await (
      await req(`/api/users/${aliceId}`)
    ).json()) as { user: { pinnedPostId: string | null } };
    assert.equal(profileAfterUnpin.user.pinnedPostId, null);
  });

  it('places pinned post first on page 1, deduplicates on page 2, and preserves original row when self-reposted', async () => {
    // Pin oldest post1
    const pinRes = await req('/api/users/me/pinned-post', {
      method: 'PUT',
      token: aliceToken,
      body: { postId: post1Id },
    });
    assert.equal(pinRes.status, 200);

    // Author reposts their own pinned post later (t4 > t1)
    await db
      .prepare(
        `INSERT INTO post_reposts (post_id, user_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(post1Id, aliceId, t4)
      .run();

    // Page 1 (limit=2, offset=0): should be [post1 (pinned, original), post3 (newest)]
    const page1Res = await req(
      `/api/users/${aliceId}/activity?tab=posts&limit=2&offset=0`,
      { token: aliceToken },
    );
    assert.equal(page1Res.status, 200);
    const page1 = (await page1Res.json()) as {
      items: Array<{ id: string; isPinned: boolean; repostedBy?: unknown }>;
      total: number;
    };
    assert.equal(page1.total, 3);
    assert.deepEqual(
      page1.items.map((item) => item.id),
      [post1Id, post3Id],
    );
    assert.equal(page1.items[0].isPinned, true);
    assert.equal(page1.items[0].repostedBy, undefined);
    assert.equal(page1.items[1].isPinned, false);

    // Page 2 (limit=2, offset=2): should be [post2] only (post1 deduplicated)
    const page2Res = await req(
      `/api/users/${aliceId}/activity?tab=posts&limit=2&offset=2`,
    );
    assert.equal(page2Res.status, 200);
    const page2 = (await page2Res.json()) as {
      items: Array<{ id: string; isPinned: boolean }>;
      total: number;
    };
    assert.equal(page2.total, 3);
    assert.deepEqual(
      page2.items.map((item) => item.id),
      [post2Id],
    );
    assert.equal(page2.items[0].isPinned, false);

    // Clean up self-repost
    await db
      .prepare('DELETE FROM post_reposts WHERE post_id = ? AND user_id = ?')
      .bind(post1Id, aliceId)
      .run();
  });

  it('falls back to null when pinned_post_id has a stale/foreign reference', async () => {
    // Simulate dirty DB state pointing to another user's post
    await db
      .prepare(`UPDATE user_profiles SET pinned_post_id = ? WHERE user_id = ?`)
      .bind(bobPostId, aliceId)
      .run();

    const profileRes = await req(`/api/users/${aliceId}`);
    const profileBody = (await profileRes.json()) as {
      user: { pinnedPostId: string | null };
    };
    assert.equal(profileBody.user.pinnedPostId, null);
  });

  it('clears user_profiles.pinned_post_id atomically when deletePostCascade deletes the pinned post', async () => {
    const tempPostId = `${prefix}_temp_pinned`;
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, created_at, updated_at)
         VALUES (?, ?, '即将删除的置顶动态', '', ?, ?)`,
      )
      .bind(tempPostId, aliceId, t4, t4)
      .run();

    const pinRes = await req('/api/users/me/pinned-post', {
      method: 'PUT',
      token: aliceToken,
      body: { postId: tempPostId },
    });
    assert.equal(pinRes.status, 200);

    await deletePostCascade({ DB: db }, tempPostId);

    const profileRow = await db
      .prepare('SELECT pinned_post_id FROM user_profiles WHERE user_id = ?')
      .bind(aliceId)
      .first<{ pinned_post_id: string | null }>();
    assert.equal(profileRow?.pinned_post_id, null);

    const profileRes = await req(`/api/users/${aliceId}`);
    const profileBody = (await profileRes.json()) as {
      user: { pinnedPostId: string | null };
    };
    assert.equal(profileBody.user.pinnedPostId, null);
  });
});
