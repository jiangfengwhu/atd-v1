import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  DurableObjectNamespace,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { sha256Hex } from '../src/lib/crypto';
import { deletePostCascade } from '../src/lib/posts';
import type { SerializedPost } from '../src/lib/posts-query';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);

function createNoopRealtimeNamespace(): DurableObjectNamespace {
  return {
    idFromName(name: string) {
      return { name } as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get() {
      return {
        async fetch() {
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        },
      } as unknown as ReturnType<DurableObjectNamespace['get']>;
    },
  } as unknown as DurableObjectNamespace;
}

describe('D1 multi-post threads (atomic batch create, validation rollback, feed filtering, detail, partial delete)', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `threads_${Date.now()}`;
  const authorId = `${prefix}_author`;
  const authorToken = `${prefix}_author_tok`;
  const createdPostIds: string[] = [];

  function authedHeaders(token: string) {
    return {
      'Content-Type': 'application/json',
      Cookie: `session_token=${token}`,
    };
  }

  function makeEnv() {
    return {
      DB: db,
      USER_REALTIME: createNoopRealtimeNamespace(),
    } as AppEnv['Bindings'];
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve('wrangler.toml'),
      persist: { path: path.resolve('.wrangler/state/v3') },
    });
    disposeProxy = proxy.dispose;
    db = proxy.env.DB;

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 86400_000).toISOString();
    const authorHash = await sha256Hex(authorToken);

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, posts_count, created_at, updated_at)
           VALUES (?, ?, 'ThreadAuthor', 'seed_th', 0, ?, ?)`,
        )
        .bind(authorId, `${authorId}@example.com`, now, now),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(`${prefix}_sess`, authorId, authorHash, expiresAt, now),
    ]);
  });

  after(async () => {
    try {
      for (const postId of createdPostIds) {
        await deletePostCascade(makeEnv(), postId);
      }
      await db.batch([
        db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(authorId),
        db.prepare('DELETE FROM users WHERE id = ?').bind(authorId),
      ]);
    } finally {
      await disposeProxy();
    }
  });

  it('POST /api/posts/threads atomically creates 3 linked posts and increments users.posts_count by 3', async () => {
    const res = await app.request(
      'http://localhost/api/posts/threads',
      {
        method: 'POST',
        headers: authedHeaders(authorToken),
        body: JSON.stringify({
          replyPolicy: 'everyone',
          posts: [
            {
              content: `串联第 1 条：背景介绍 #ThreadTest_${prefix}`,
            },
            {
              content: `串联第 2 条：核心实现与图片说明`,
              images: [{ url: '/api/uploads/mock_img_1', alt: '架构图' }],
              contentWarning: '含代码截图',
            },
            {
              content: `串联第 3 条：总结与投票`,
              poll: {
                options: ['方案 A', '方案 B'],
                multiple: false,
                durationSeconds: 86400,
              },
            },
          ],
        }),
      },
      makeEnv(),
    );

    assert.equal(res.status, 201);
    const body = (await res.json()) as {
      ok: boolean;
      threadRootId: string;
      post: SerializedPost;
      posts: SerializedPost[];
    };

    assert.equal(body.ok, true);
    assert.equal(body.posts.length, 3);
    assert.equal(body.threadRootId, body.posts[0].id);
    assert.equal(body.post.id, body.posts[0].id);
    assert.equal(body.post.threadCount, 3);

    for (const p of body.posts) {
      createdPostIds.push(p.id);
    }

    const [p0, p1, p2] = body.posts;
    assert.equal(p0.threadRootId, p0.id);
    assert.equal(p0.parentPostId, null);
    assert.equal(p0.threadPosition, 0);
    assert.equal(p0.threadCount, 3);

    assert.equal(p1.threadRootId, p0.id);
    assert.equal(p1.parentPostId, p0.id);
    assert.equal(p1.threadPosition, 1);
    assert.equal(p1.contentWarning, '含代码截图');

    assert.equal(p2.threadRootId, p0.id);
    assert.equal(p2.parentPostId, p1.id);
    assert.equal(p2.threadPosition, 2);
    assert.ok(p2.poll);
    assert.equal(p2.poll?.options.length, 2);

    // Verify D1 persistence & users.posts_count incremented by 3
    const userRow = await db
      .prepare('SELECT posts_count FROM users WHERE id = ?')
      .bind(authorId)
      .first<{ posts_count: number }>();
    assert.equal(userRow?.posts_count, 3);

    // Verify GET /api/posts only returns the root post (filters non-root nodes)
    const feedRes = await app.request(
      `http://localhost/api/posts?author=${encodeURIComponent(authorId)}&limit=20`,
      { headers: authedHeaders(authorToken) },
      makeEnv(),
    );
    assert.equal(feedRes.status, 200);
    const feedBody = (await feedRes.json()) as { posts: SerializedPost[] };
    const returnedIds = feedBody.posts.map((p) => p.id);
    assert.deepEqual(returnedIds, [p0.id]);
    assert.equal(feedBody.posts[0]?.threadCount, 3);

    // Verify GET /api/posts/:id returns ordered threadPosts from any node (e.g., node 2)
    const detailRes = await app.request(
      `http://localhost/api/posts/${encodeURIComponent(p1.id)}`,
      { headers: authedHeaders(authorToken) },
      makeEnv(),
    );
    assert.equal(detailRes.status, 200);
    const detailBody = (await detailRes.json()) as {
      post: SerializedPost;
      threadPosts: SerializedPost[];
    };
    assert.equal(detailBody.post.id, p1.id);
    assert.deepEqual(
      detailBody.threadPosts.map((p) => p.id),
      [p0.id, p1.id, p2.id],
    );
    assert.deepEqual(
      detailBody.threadPosts.map((p) => p.threadPosition),
      [0, 1, 2],
    );

    // Delete middle node p1 and verify remaining nodes p0 and p2 still load cleanly
    const delRes = await app.request(
      `http://localhost/api/posts/${encodeURIComponent(p1.id)}`,
      {
        method: 'DELETE',
        headers: authedHeaders(authorToken),
      },
      makeEnv(),
    );
    assert.equal(delRes.status, 200);

    const afterDelDetail = await app.request(
      `http://localhost/api/posts/${encodeURIComponent(p2.id)}`,
      { headers: authedHeaders(authorToken) },
      makeEnv(),
    );
    assert.equal(afterDelDetail.status, 200);
    const afterDelBody = (await afterDelDetail.json()) as {
      post: SerializedPost;
      threadPosts: SerializedPost[];
    };
    assert.equal(afterDelBody.post.id, p2.id);
    assert.equal(afterDelBody.post.threadCount, 2);
    assert.deepEqual(
      afterDelBody.threadPosts.map((p) => p.id),
      [p0.id, p2.id],
    );
  });

  it('POST /api/posts/threads rejects invalid item 2 (empty content or image+poll conflict) with 400 and writes zero rows', async () => {
    const beforeCountRow = await db
      .prepare('SELECT COUNT(*) AS cnt FROM posts WHERE author_id = ?')
      .bind(authorId)
      .first<{ cnt: number }>();
    const beforeUserRow = await db
      .prepare('SELECT posts_count FROM users WHERE id = ?')
      .bind(authorId)
      .first<{ posts_count: number }>();

    // Case A: empty content on 2nd item
    const emptyRes = await app.request(
      'http://localhost/api/posts/threads',
      {
        method: 'POST',
        headers: authedHeaders(authorToken),
        body: JSON.stringify({
          posts: [{ content: '有效首帖' }, { content: '   ' }],
        }),
      },
      makeEnv(),
    );
    assert.equal(emptyRes.status, 400);

    // Case B: image + poll conflict on 2nd item
    const conflictRes = await app.request(
      'http://localhost/api/posts/threads',
      {
        method: 'POST',
        headers: authedHeaders(authorToken),
        body: JSON.stringify({
          posts: [
            { content: '有效首帖' },
            {
              content: '同时包含图片和投票的第二条',
              images: [{ url: '/api/uploads/conflict_img', alt: '' }],
              poll: {
                options: ['选项 1', '选项 2'],
                multiple: false,
                durationSeconds: 3600,
              },
            },
          ],
        }),
      },
      makeEnv(),
    );
    assert.equal(conflictRes.status, 400);

    // Case C: < 2 items or > 10 items
    const tooFewRes = await app.request(
      'http://localhost/api/posts/threads',
      {
        method: 'POST',
        headers: authedHeaders(authorToken),
        body: JSON.stringify({ posts: [{ content: '只有一条' }] }),
      },
      makeEnv(),
    );
    assert.equal(tooFewRes.status, 400);

    const tooManyRes = await app.request(
      'http://localhost/api/posts/threads',
      {
        method: 'POST',
        headers: authedHeaders(authorToken),
        body: JSON.stringify({
          posts: Array.from({ length: 11 }, (_, idx) => ({
            content: `第 ${idx + 1} 条`,
          })),
        }),
      },
      makeEnv(),
    );
    assert.equal(tooManyRes.status, 400);

    // Case D: quotedPostId on non-root item
    const quoteNonRootRes = await app.request(
      'http://localhost/api/posts/threads',
      {
        method: 'POST',
        headers: authedHeaders(authorToken),
        body: JSON.stringify({
          posts: [
            { content: '首帖' },
            { content: '次帖带引用', quotedPostId: 'some-post-id' },
          ],
        }),
      },
      makeEnv(),
    );
    assert.equal(quoteNonRootRes.status, 400);

    const afterCountRow = await db
      .prepare('SELECT COUNT(*) AS cnt FROM posts WHERE author_id = ?')
      .bind(authorId)
      .first<{ cnt: number }>();
    const afterUserRow = await db
      .prepare('SELECT posts_count FROM users WHERE id = ?')
      .bind(authorId)
      .first<{ posts_count: number }>();

    assert.equal(afterCountRow?.cnt, beforeCountRow?.cnt);
    assert.equal(afterUserRow?.posts_count, beforeUserRow?.posts_count);
  });

  it('POST /api/posts/threads persists per-item hideLinkPreview and omits primaryPreviewUrl in list mode when hidden', async () => {
    const createRes = await app.request(
      'http://localhost/api/posts/threads',
      {
        method: 'POST',
        headers: authedHeaders(authorToken),
        body: JSON.stringify({
          posts: [
            {
              content: '首帖隐藏链接卡片 https://example.com/thread-root',
              hideLinkPreview: true,
            },
            {
              content: '次帖保留链接卡片 https://example.com/thread-child',
              hideLinkPreview: false,
            },
          ],
        }),
      },
      makeEnv(),
    );
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      ok: boolean;
      threadRootId: string;
      post: SerializedPost;
      posts: SerializedPost[];
    };
    assert.equal(created.posts.length, 2);
    assert.equal(created.posts[0].hideLinkPreview, true);
    assert.equal(created.posts[1].hideLinkPreview, false);

    // Detail endpoint returns hideLinkPreview per thread post
    const detailRes = await app.request(
      `http://localhost/api/posts/${created.threadRootId}`,
      { headers: authedHeaders(authorToken) },
      makeEnv(),
    );
    assert.equal(detailRes.status, 200);
    const detail = (await detailRes.json()) as {
      post: SerializedPost;
      threadPosts: SerializedPost[];
    };
    assert.equal(detail.post.hideLinkPreview, true);
    assert.equal(detail.threadPosts[0].hideLinkPreview, true);
    assert.equal(Boolean(detail.threadPosts[1].hideLinkPreview), false);

    // Feed list returns hideLinkPreview: true and omits primaryPreviewUrl for root post
    const listRes = await app.request(
      'http://localhost/api/posts?sort=latest&limit=20&offset=0',
      { headers: authedHeaders(authorToken) },
      makeEnv(),
    );
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      posts: Array<{
        id: string;
        hideLinkPreview?: boolean;
        primaryPreviewUrl?: string;
      }>;
    };
    const rootInList = listBody.posts.find(
      (p) => p.id === created.threadRootId,
    );
    assert.ok(rootInList, 'expected thread root post in feed list');
    assert.equal(rootInList.hideLinkPreview, true);
    assert.equal(rootInList.primaryPreviewUrl, undefined);
  });
});
