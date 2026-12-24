import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  DurableObjectNamespace,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { createOrUpdateNotification } from '../src/lib/notifications';
import { notificationRoutes } from '../src/routes/notifications';
import { postRoutes } from '../src/routes/posts';
import { safetyRoutes } from '../src/routes/safety';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);
app.route('/api/notifications', notificationRoutes);
app.route('/api/safety', safetyRoutes);

describe('Per-post and per-thread notification muting', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `tm_${Date.now()}`;
  const authorId = `${prefix}_author`;
  const commenterId = `${prefix}_commenter`;
  const blockedId = `${prefix}_blocked`;
  const privateAuthorId = `${prefix}_private`;

  const authorToken = `${prefix}_author_tok`;
  const commenterToken = `${prefix}_commenter_tok`;

  const rootPostId = `${prefix}_root`;
  const childPostId = `${prefix}_child`;
  const singlePostId = `${prefix}_single`;
  const quotePostId = `${prefix}_quote`;
  const unrelatedPostId = `${prefix}_unrelated`;
  const followersOnlyPostId = `${prefix}_followers_only`;
  const blockedPostId = `${prefix}_blocked_post`;

  const now = '2026-06-15T12:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  let pushCount = 0;
  const mockNotifier = {
    idFromName(name: string) {
      return name as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get() {
      return {
        async fetch() {
          pushCount += 1;
          return new Response('ok', { status: 200 });
        },
      };
    },
  } as unknown as DurableObjectNamespace;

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
      { DB: db, USER_REALTIME: mockNotifier },
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const users = [
      { id: authorId, nick: `Author_${prefix.slice(-5)}`, token: authorToken },
      {
        id: commenterId,
        nick: `Commenter_${prefix.slice(-5)}`,
        token: commenterToken,
      },
      { id: blockedId, nick: `Blocked_${prefix.slice(-5)}`, token: null },
      {
        id: privateAuthorId,
        nick: `Private_${prefix.slice(-5)}`,
        token: null,
      },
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
          now,
          now,
        )
        .run();

      if (u.token) {
        const tokenHash = await sha256Hex(u.token);
        await db
          .prepare(
            `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(crypto.randomUUID(), u.id, tokenHash, futureExp, now)
          .run();
      }
    }

    // author blocks blockedId
    await db
      .prepare(
        'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(authorId, blockedId, now)
      .run();

    // Seed thread: root + child
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, thread_root_id, thread_position, visibility, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', 0, 0, ?, 1, 'public', ?, ?)`,
      )
      .bind(
        rootPostId,
        authorId,
        '串联根帖：关于社区静音通知的讨论 1/2',
        rootPostId,
        '2026-06-15T12:00:00.000Z',
        '2026-06-15T12:00:00.000Z',
      )
      .run();

    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, thread_root_id, thread_position, visibility, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', 0, 0, ?, 2, 'public', ?, ?)`,
      )
      .bind(
        childPostId,
        authorId,
        '串联续帖：补充说明 2/2',
        rootPostId,
        '2026-06-15T12:01:00.000Z',
        '2026-06-15T12:01:00.000Z',
      )
      .run();

    // Seed single post
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, visibility, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', 0, 0, 'public', ?, ?)`,
      )
      .bind(
        singlePostId,
        authorId,
        '单条帖子：测试普通单帖静音',
        '2026-06-15T12:02:00.000Z',
        '2026-06-15T12:02:00.000Z',
      )
      .run();

    // Seed quote post quoting childPostId (in rootPostId thread)
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, quoted_post_id, visibility, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', 0, 0, ?, 'public', ?, ?)`,
      )
      .bind(
        quotePostId,
        commenterId,
        '引用了串联续帖的讨论',
        childPostId,
        '2026-06-15T12:03:00.000Z',
        '2026-06-15T12:03:00.000Z',
      )
      .run();

    // Seed unrelated post
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, visibility, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', 0, 0, 'public', ?, ?)`,
      )
      .bind(
        unrelatedPostId,
        authorId,
        '不相关的另一条帖子',
        '2026-06-15T12:04:00.000Z',
        '2026-06-15T12:04:00.000Z',
      )
      .run();

    // Seed followers-only post by privateAuthorId (authorId does NOT follow)
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, visibility, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', 0, 0, 'followers', ?, ?)`,
      )
      .bind(
        followersOnlyPostId,
        privateAuthorId,
        '仅关注者可见的帖子',
        '2026-06-15T12:05:00.000Z',
        '2026-06-15T12:05:00.000Z',
      )
      .run();

    // Seed post by blocked user
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, visibility, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', 0, 0, 'public', ?, ?)`,
      )
      .bind(
        blockedPostId,
        blockedId,
        '被拉黑用户的帖子',
        '2026-06-15T12:06:00.000Z',
        '2026-06-15T12:06:00.000Z',
      )
      .run();
  });

  after(async () => {
    try {
      const userIds = [authorId, commenterId, blockedId, privateAuthorId];
      const postIds = [
        rootPostId,
        childPostId,
        singlePostId,
        quotePostId,
        unrelatedPostId,
        followersOnlyPostId,
        blockedPostId,
      ];
      for (const uid of userIds) {
        await db
          .prepare('DELETE FROM user_muted_threads WHERE user_id = ?')
          .bind(uid)
          .run();
        await db
          .prepare(
            'DELETE FROM notifications WHERE recipient_id = ? OR actor_id = ?',
          )
          .bind(uid, uid)
          .run();
        await db
          .prepare('DELETE FROM sessions WHERE user_id = ?')
          .bind(uid)
          .run();
        await db
          .prepare(
            'DELETE FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?',
          )
          .bind(uid, uid)
          .run();
      }
      for (const pid of postIds) {
        await db
          .prepare('DELETE FROM user_muted_threads WHERE root_post_id = ?')
          .bind(pid)
          .run();
        await db.prepare('DELETE FROM posts WHERE id = ?').bind(pid).run();
      }
      for (const uid of userIds) {
        await db.prepare('DELETE FROM users WHERE id = ?').bind(uid).run();
      }
    } finally {
      await disposeProxy();
    }
  });

  it('enforces authentication (401) and post access boundaries (404)', async () => {
    // 401 unauthenticated
    const r1 = await req(`/api/posts/${rootPostId}/mute-thread`, {
      method: 'POST',
    });
    assert.equal(r1.status, 401);

    const r2 = await req(`/api/posts/${rootPostId}/mute-thread`, {
      method: 'DELETE',
    });
    assert.equal(r2.status, 401);

    const r3 = await req('/api/safety/muted-threads');
    assert.equal(r3.status, 401);

    // 404 non-existent post
    const r4 = await req(`/api/posts/${prefix}_missing/mute-thread`, {
      method: 'POST',
      token: authorToken,
    });
    assert.equal(r4.status, 404);

    // 404 followers-only post without following
    const r5 = await req(`/api/posts/${followersOnlyPostId}/mute-thread`, {
      method: 'POST',
      token: authorToken,
    });
    assert.equal(r5.status, 404);

    // 404 blocked user post
    const r6 = await req(`/api/posts/${blockedPostId}/mute-thread`, {
      method: 'POST',
      token: authorToken,
    });
    assert.equal(r6.status, 404);
  });

  it('normalizes child post to rootPostId, is idempotent, and exposes private isThreadMuted state', async () => {
    // Mute via child post -> should normalize to rootPostId
    const muteRes = await req(`/api/posts/${childPostId}/mute-thread`, {
      method: 'POST',
      token: authorToken,
    });
    assert.equal(muteRes.status, 200);
    const muteData = (await muteRes.json()) as {
      ok: boolean;
      rootPostId: string;
      isThreadMuted: boolean;
    };
    assert.equal(muteData.ok, true);
    assert.equal(muteData.rootPostId, rootPostId);
    assert.equal(muteData.isThreadMuted, true);

    // Repeat POST is idempotent
    const muteAgainRes = await req(`/api/posts/${rootPostId}/mute-thread`, {
      method: 'POST',
      token: authorToken,
    });
    assert.equal(muteAgainRes.status, 200);
    const countRow = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM user_muted_threads WHERE user_id = ? AND root_post_id = ?',
      )
      .bind(authorId, rootPostId)
      .first<{ cnt: number }>();
    assert.equal(Number(countRow?.cnt ?? 0), 1);

    // Detail for both root and child shows isThreadMuted: true for author, false for commenter
    const authorDetail = (await (
      await req(`/api/posts/${rootPostId}`, { token: authorToken })
    ).json()) as { post: { id: string; isThreadMuted: boolean } };
    assert.equal(authorDetail.post.id, rootPostId);
    assert.equal(authorDetail.post.isThreadMuted, true);

    const authorChildDetail = (await (
      await req(`/api/posts/${childPostId}`, { token: authorToken })
    ).json()) as { post: { id: string; isThreadMuted: boolean } };
    assert.equal(authorChildDetail.post.id, childPostId);
    assert.equal(authorChildDetail.post.isThreadMuted, true);

    const otherDetail = (await (
      await req(`/api/posts/${rootPostId}`, { token: commenterToken })
    ).json()) as { post: { id: string; isThreadMuted: boolean } };
    assert.equal(otherDetail.post.isThreadMuted, false);

    // Unmute via child post -> idempotent DELETE
    const unmuteRes = await req(`/api/posts/${childPostId}/mute-thread`, {
      method: 'DELETE',
      token: authorToken,
    });
    assert.equal(unmuteRes.status, 200);
    const unmuteData = (await unmuteRes.json()) as {
      ok: boolean;
      rootPostId: string;
      isThreadMuted: boolean;
    };
    assert.equal(unmuteData.rootPostId, rootPostId);
    assert.equal(unmuteData.isThreadMuted, false);

    // Repeat DELETE is idempotent
    const unmuteAgainRes = await req(`/api/posts/${rootPostId}/mute-thread`, {
      method: 'DELETE',
      token: authorToken,
    });
    assert.equal(unmuteAgainRes.status, 200);
  });

  it('intercepts post-linked notifications while allowing follow notifications, and filters/restores existing unread counts', async () => {
    const env = { DB: db, USER_REALTIME: mockNotifier };

    // Seed pre-existing unread notifications before muting:
    // 1. like on rootPostId
    // 2. comment on childPostId
    // 3. quote referencing childPostId (via quotePostId)
    // 4. like on unrelatedPostId
    // 5. follow notification
    pushCount = 0;
    await createOrUpdateNotification(env, {
      recipientId: authorId,
      actorId: commenterId,
      type: 'like',
      postId: rootPostId,
      contentPreview: '赞了你的根帖',
    });
    await createOrUpdateNotification(env, {
      recipientId: authorId,
      actorId: commenterId,
      type: 'comment',
      postId: childPostId,
      contentPreview: '评论了串联续帖',
    });
    await createOrUpdateNotification(env, {
      recipientId: authorId,
      actorId: commenterId,
      type: 'quote',
      postId: quotePostId,
      contentPreview: '引用了串联续帖',
    });
    await createOrUpdateNotification(env, {
      recipientId: authorId,
      actorId: commenterId,
      type: 'like',
      postId: unrelatedPostId,
      contentPreview: '赞了不相关帖子',
    });
    await createOrUpdateNotification(env, {
      recipientId: authorId,
      actorId: commenterId,
      type: 'follow',
      postId: null,
      contentPreview: '关注了你',
    });

    const beforeNotifs = (await (
      await req('/api/notifications?limit=20', { token: authorToken })
    ).json()) as {
      notifications: Array<{ id: string; type: string }>;
      unreadCount: number;
      unreadByType: Record<string, number>;
    };
    assert.equal(beforeNotifs.unreadCount, 5);
    assert.equal(beforeNotifs.notifications.length, 5);
    assert.equal(beforeNotifs.unreadByType.like, 2);
    assert.equal(beforeNotifs.unreadByType.comment, 1);
    assert.equal(beforeNotifs.unreadByType.quote, 1);
    assert.equal(beforeNotifs.unreadByType.follow, 1);

    // Now mute the thread via childPostId
    const muteRes = await req(`/api/posts/${childPostId}/mute-thread`, {
      method: 'POST',
      token: authorToken,
    });
    assert.equal(muteRes.status, 200);
    const muteBody = (await muteRes.json()) as {
      rootPostId: string;
      isThreadMuted: boolean;
      unreadCount: number;
      unreadByType: Record<string, number>;
    };
    // 3 thread-related unread notifications (root like, child comment, quote of child) are now hidden!
    assert.equal(muteBody.unreadCount, 2);
    assert.equal(muteBody.unreadByType.like, 1);
    assert.equal(muteBody.unreadByType.comment, 0);
    assert.equal(muteBody.unreadByType.quote, 0);
    assert.equal(muteBody.unreadByType.follow, 1);

    // GET /api/notifications matches the filtered counts and items
    const mutedNotifs = (await (
      await req('/api/notifications?limit=20', { token: authorToken })
    ).json()) as {
      notifications: Array<{
        id: string;
        type: string;
        post?: { id: string } | null;
      }>;
      unreadCount: number;
    };
    assert.equal(mutedNotifs.unreadCount, 2);
    assert.equal(mutedNotifs.notifications.length, 2);

    // Attempt to create new notifications on muted thread -> intercepted (no DB insert, no WS push)
    const notifCountBeforeRow = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM notifications WHERE recipient_id = ?',
      )
      .bind(authorId)
      .first<{ cnt: number }>();
    const notifCountBefore = Number(notifCountBeforeRow?.cnt ?? 0);
    pushCount = 0;

    await createOrUpdateNotification(env, {
      recipientId: authorId,
      actorId: commenterId,
      type: 'mention',
      postId: rootPostId,
      contentPreview: '在根帖提到了你',
    });
    await createOrUpdateNotification(env, {
      recipientId: authorId,
      actorId: commenterId,
      type: 'repost',
      postId: childPostId,
      contentPreview: '转发了续帖',
    });
    await createOrUpdateNotification(env, {
      recipientId: authorId,
      actorId: commenterId,
      type: 'quote',
      postId: quotePostId,
      contentPreview: '再次引用续帖',
    });

    const notifCountAfterInterceptRow = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM notifications WHERE recipient_id = ?',
      )
      .bind(authorId)
      .first<{ cnt: number }>();
    assert.equal(
      Number(notifCountAfterInterceptRow?.cnt ?? 0),
      notifCountBefore,
    );
    assert.equal(pushCount, 0);

    // Follow notification must STILL pass while thread is muted
    await createOrUpdateNotification(env, {
      recipientId: authorId,
      actorId: privateAuthorId,
      type: 'follow',
      postId: null,
      contentPreview: '新用户关注了你',
    });
    assert.equal(pushCount, 1);

    // Unmute thread -> existing unread notifications reappear
    const unmuteRes = await req(`/api/posts/${rootPostId}/mute-thread`, {
      method: 'DELETE',
      token: authorToken,
    });
    assert.equal(unmuteRes.status, 200);
    const unmuteBody = (await unmuteRes.json()) as {
      unreadCount: number;
      unreadByType: Record<string, number>;
    };
    // Original 5 + 1 new follow = 6
    assert.equal(unmuteBody.unreadCount, 6);
    assert.equal(unmuteBody.unreadByType.follow, 2);
  });

  it('lists and paginates muted threads in GET /api/safety/muted-threads', async () => {
    // Mute two threads: rootPostId first, then singlePostId
    await req(`/api/posts/${rootPostId}/mute-thread`, {
      method: 'POST',
      token: authorToken,
    });
    // Ensure distinct timestamps by slightly updating created_at on the first mute
    await db
      .prepare(
        `UPDATE user_muted_threads SET created_at = '2026-06-15T12:00:00.000Z'
         WHERE user_id = ? AND root_post_id = ?`,
      )
      .bind(authorId, rootPostId)
      .run();

    await req(`/api/posts/${singlePostId}/mute-thread`, {
      method: 'POST',
      token: authorToken,
    });

    // Page 1 (limit=1) -> should return singlePostId first (most recently muted)
    const page1Res = await req('/api/safety/muted-threads?limit=1&offset=0', {
      token: authorToken,
    });
    assert.equal(page1Res.status, 200);
    const page1 = (await page1Res.json()) as {
      threads: Array<{
        rootPostId: string;
        mutedAt: string;
        contentPreview: string;
        threadCount: number;
      }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(page1.total, 2);
    assert.equal(page1.hasMore, true);
    assert.equal(page1.threads.length, 1);
    assert.equal(page1.threads[0].rootPostId, singlePostId);

    // Page 2 (limit=1, offset=1) -> should return rootPostId with threadCount === 2
    const page2Res = await req('/api/safety/muted-threads?limit=1&offset=1', {
      token: authorToken,
    });
    assert.equal(page2Res.status, 200);
    const page2 = (await page2Res.json()) as {
      threads: Array<{
        rootPostId: string;
        contentPreview: string;
        threadCount: number;
      }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(page2.total, 2);
    assert.equal(page2.hasMore, false);
    assert.equal(page2.threads.length, 1);
    assert.equal(page2.threads[0].rootPostId, rootPostId);
    assert.equal(page2.threads[0].threadCount, 2);

    // Unmute both and confirm list is empty
    await req(`/api/posts/${singlePostId}/mute-thread`, {
      method: 'DELETE',
      token: authorToken,
    });
    await req(`/api/posts/${rootPostId}/mute-thread`, {
      method: 'DELETE',
      token: authorToken,
    });

    const emptyRes = await req('/api/safety/muted-threads', {
      token: authorToken,
    });
    assert.equal(emptyRes.status, 200);
    const empty = (await emptyRes.json()) as {
      threads: unknown[];
      total: number;
    };
    assert.equal(empty.total, 0);
    assert.equal(empty.threads.length, 0);
  });
});
