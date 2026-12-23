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
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);

interface CapturedRealtimePush {
  userId: string;
  event: {
    type: string;
    unreadCount?: number;
  };
}

function createMockRealtimeNamespace(
  captured: CapturedRealtimePush[],
): DurableObjectNamespace {
  return {
    idFromName(name: string) {
      return { name } as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get(id: ReturnType<DurableObjectNamespace['idFromName']>) {
      const userId = (id as unknown as { name: string }).name;
      return {
        async fetch(_input: unknown, init?: { body?: string }) {
          if (typeof init?.body === 'string') {
            captured.push({
              userId,
              event: JSON.parse(init.body),
            });
          }
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        },
      } as unknown as ReturnType<DurableObjectNamespace['get']>;
    },
  } as unknown as DurableObjectNamespace;
}

describe('Post in-place edit, edit history, and comment/reply deletion', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `pehc_${Date.now()}`;
  const authorId = `${prefix}_author`;
  const commenterId = `${prefix}_commenter`;
  const replierId = `${prefix}_replier`;
  const bystanderId = `${prefix}_bystander`;
  const mentionedOldId = `${prefix}_mold`;
  const mentionedNewId = `${prefix}_mnew`;

  const authorToken = `${prefix}_author_token`;
  const commenterToken = `${prefix}_commenter_token`;
  const replierToken = `${prefix}_replier_token`;
  const bystanderToken = `${prefix}_bystander_token`;
  const adminToken = `${prefix}_admin_token`;
  const now = '2026-06-01T00:00:00.000Z';

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const [authorHash, commenterHash, replierHash, bystanderHash, adminHash] =
      await Promise.all([
        sha256Hex(authorToken),
        sha256Hex(commenterToken),
        sha256Hex(replierToken),
        sha256Hex(bystanderToken),
        sha256Hex(adminToken),
      ]);

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, 's1', ?, ?)`,
        )
        .bind(authorId, `${authorId}@example.com`, `${prefix}Author`, now, now),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, 's2', ?, ?)`,
        )
        .bind(
          commenterId,
          `${commenterId}@example.com`,
          `${prefix}Commenter`,
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, 's3', ?, ?)`,
        )
        .bind(
          replierId,
          `${replierId}@example.com`,
          `${prefix}Replier`,
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, 's4', ?, ?)`,
        )
        .bind(
          bystanderId,
          `${bystanderId}@example.com`,
          `${prefix}Bystander`,
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, 's5', ?, ?)`,
        )
        .bind(
          mentionedOldId,
          `${mentionedOldId}@example.com`,
          `${prefix}OldMention`,
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, 's6', ?, ?)`,
        )
        .bind(
          mentionedNewId,
          `${mentionedNewId}@example.com`,
          `${prefix}NewMention`,
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, '2030-01-01T00:00:00.000Z', ?)`,
        )
        .bind(`${prefix}_sess_author`, authorId, authorHash, now),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, '2030-01-01T00:00:00.000Z', ?)`,
        )
        .bind(`${prefix}_sess_commenter`, commenterId, commenterHash, now),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, '2030-01-01T00:00:00.000Z', ?)`,
        )
        .bind(`${prefix}_sess_replier`, replierId, replierHash, now),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, '2030-01-01T00:00:00.000Z', ?)`,
        )
        .bind(`${prefix}_sess_bystander`, bystanderId, bystanderHash, now),
      db
        .prepare(
          `INSERT INTO admin_sessions (id, token_hash, expires_at, created_at)
           VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?)`,
        )
        .bind(`${prefix}_sess_admin`, adminHash, now),
    ]);
  });

  after(async () => {
    await db.batch([
      db
        .prepare('DELETE FROM post_edit_history WHERE editor_id LIKE ?')
        .bind(`${prefix}%`),
      db
        .prepare(
          'DELETE FROM notifications WHERE actor_id LIKE ? OR recipient_id LIKE ?',
        )
        .bind(`${prefix}%`, `${prefix}%`),
      db
        .prepare(
          'DELETE FROM comment_ticket_events WHERE post_id IN (SELECT id FROM posts WHERE author_id LIKE ?)',
        )
        .bind(`${prefix}%`),
      db
        .prepare('DELETE FROM feedback_tickets WHERE author_id LIKE ?')
        .bind(`${prefix}%`),
      db
        .prepare(
          'DELETE FROM autodev_feedback_queue WHERE metadata_json LIKE ?',
        )
        .bind(`%${prefix}%`),
      db
        .prepare(
          'DELETE FROM comment_mentions WHERE post_id IN (SELECT id FROM posts WHERE author_id LIKE ?)',
        )
        .bind(`${prefix}%`),
      db
        .prepare(
          'DELETE FROM post_mentions WHERE post_id IN (SELECT id FROM posts WHERE author_id LIKE ?)',
        )
        .bind(`${prefix}%`),
      db
        .prepare(
          'DELETE FROM post_tags WHERE post_id IN (SELECT id FROM posts WHERE author_id LIKE ?)',
        )
        .bind(`${prefix}%`),
      db.prepare('DELETE FROM topic_stats WHERE tag LIKE ?').bind(`${prefix}%`),
      db
        .prepare('DELETE FROM post_bookmarks WHERE user_id LIKE ?')
        .bind(`${prefix}%`),
      db
        .prepare('DELETE FROM post_likes WHERE user_id LIKE ?')
        .bind(`${prefix}%`),
      db
        .prepare(
          'DELETE FROM post_metrics WHERE post_id IN (SELECT id FROM posts WHERE author_id LIKE ?)',
        )
        .bind(`${prefix}%`),
      db
        .prepare('DELETE FROM comment_replies WHERE author_id LIKE ?')
        .bind(`${prefix}%`),
      db
        .prepare('DELETE FROM comments WHERE author_id LIKE ?')
        .bind(`${prefix}%`),
      db.prepare('DELETE FROM posts WHERE author_id LIKE ?').bind(`${prefix}%`),
      db.prepare('DELETE FROM sessions WHERE id LIKE ?').bind(`${prefix}%`),
      db
        .prepare('DELETE FROM admin_sessions WHERE id LIKE ?')
        .bind(`${prefix}%`),
      db.prepare('DELETE FROM users WHERE id LIKE ?').bind(`${prefix}%`),
    ]);
    await disposeProxy();
  });

  it('PATCH /api/posts/:id enforces auth/ownership/validation, preserves engagement, records history, syncs tags, and notifies only new mentions', async () => {
    const pushes: CapturedRealtimePush[] = [];
    const env = { DB: db, USER_REALTIME: createMockRealtimeNamespace(pushes) };
    const shortSuffix = Date.now().toString(36);
    const tagOld = `old_${shortSuffix}`;
    const tagNew = `new_${shortSuffix}`;

    const createRes = await app.request(
      '/api/posts',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: `session_token=${authorToken}`,
        },
        body: JSON.stringify({
          content: `初始正文 @${prefix}OldMention #${tagOld}`,
          imageUrl: 'https://example.com/old.png',
        }),
      },
      env,
    );
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      ok: true;
      post: { id: string; editedAt: string | null; updatedAt: string };
    };
    const postId = created.post.id;
    assert.equal(created.post.editedAt, null);
    assert.ok(created.post.updatedAt);

    // Add engagement (like, bookmark, view) to verify preservation
    await app.request(
      `/api/posts/${postId}/like`,
      {
        method: 'POST',
        headers: { cookie: `session_token=${bystanderToken}` },
      },
      env,
    );
    await app.request(
      `/api/posts/${postId}/bookmark`,
      {
        method: 'POST',
        headers: { cookie: `session_token=${bystanderToken}` },
      },
      env,
    );
    await app.request(`/api/posts/${postId}/view`, { method: 'POST' }, env);

    // Clear initial mention notifications count baseline
    const initialOldNotif = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM notifications WHERE recipient_id = ? AND post_id = ? AND type = 'mention'`,
      )
      .bind(mentionedOldId, postId)
      .first<{ cnt: number }>();
    assert.equal(initialOldNotif?.cnt, 1);

    // 401 when unauthenticated
    const unauthRes = await app.request(
      `/api/posts/${postId}`,
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ content: '未登录修改' }),
      },
      env,
    );
    assert.equal(unauthRes.status, 401);

    // 403 when non-author attempts edit
    const forbiddenRes = await app.request(
      `/api/posts/${postId}`,
      {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          cookie: `session_token=${bystanderToken}`,
        },
        body: JSON.stringify({ content: '他人修改' }),
      },
      env,
    );
    assert.equal(forbiddenRes.status, 403);

    // 400 on invalid content / imageUrl
    const badContentRes = await app.request(
      `/api/posts/${postId}`,
      {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          cookie: `session_token=${authorToken}`,
        },
        body: JSON.stringify({ content: '   ' }),
      },
      env,
    );
    assert.equal(badContentRes.status, 400);

    const badImageRes = await app.request(
      `/api/posts/${postId}`,
      {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          cookie: `session_token=${authorToken}`,
        },
        body: JSON.stringify({
          content: '有效正文',
          imageUrl: 'javascript:alert(1)',
        }),
      },
      env,
    );
    assert.equal(badImageRes.status, 400);

    // Perform first valid edit
    const pendingBg: Promise<unknown>[] = [];
    const executionCtx = {
      waitUntil(p: Promise<unknown>) {
        pendingBg.push(p);
      },
      passThroughOnException() {},
    };

    const editRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${postId}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          cookie: `session_token=${authorToken}`,
        },
        body: JSON.stringify({
          content: `更新后的正文 @${prefix}OldMention @${prefix}NewMention #${tagNew}`,
          imageUrl: 'https://example.com/new.png',
          tags: [],
        }),
      }),
      env as never,
      executionCtx as never,
    );
    assert.equal(editRes.status, 200);
    await Promise.all(pendingBg);

    const editJson = (await editRes.json()) as {
      ok: true;
      post: {
        content: string;
        imageUrl: string;
        tags: string[];
        likesCount: number;
        bookmarksCount: number;
        viewsCount: number;
        editedAt: string | null;
      };
    };
    assert.equal(
      editJson.post.content,
      `更新后的正文 @${prefix}OldMention @${prefix}NewMention #${tagNew}`,
    );
    assert.equal(editJson.post.imageUrl, 'https://example.com/new.png');
    assert.deepEqual(editJson.post.tags, [tagNew]);
    assert.equal(editJson.post.likesCount, 1);
    assert.equal(editJson.post.bookmarksCount, 1);
    assert.equal(editJson.post.viewsCount, 1);
    assert.ok(editJson.post.editedAt);

    // Verify tag sync: old tag pruned, new tag added with post's heat
    const oldTagStats = await db
      .prepare('SELECT posts_count FROM topic_stats WHERE tag = ?')
      .bind(tagOld)
      .first<{ posts_count: number }>();
    assert.equal(oldTagStats, null);

    const newTagStats = await db
      .prepare('SELECT posts_count, heat_score FROM topic_stats WHERE tag = ?')
      .bind(tagNew)
      .first<{ posts_count: number; heat_score: number }>();
    assert.equal(newTagStats?.posts_count, 1);
    assert.ok((newTagStats?.heat_score ?? 0) >= 10);

    // Verify mention notifications: old mention NOT duplicated, new mention notified
    const afterOldNotif = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM notifications WHERE recipient_id = ? AND post_id = ? AND type = 'mention'`,
      )
      .bind(mentionedOldId, postId)
      .first<{ cnt: number }>();
    assert.equal(afterOldNotif?.cnt, 1);

    const afterNewNotif = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM notifications WHERE recipient_id = ? AND post_id = ? AND type = 'mention'`,
      )
      .bind(mentionedNewId, postId)
      .first<{ cnt: number }>();
    assert.equal(afterNewNotif?.cnt, 1);

    // Verify GET /api/posts/:id/history returns snapshot
    const historyRes = await app.request(
      `/api/posts/${postId}/history`,
      { method: 'GET' },
      env,
    );
    assert.equal(historyRes.status, 200);
    const historyJson = (await historyRes.json()) as {
      postId: string;
      editedAt: string | null;
      history: Array<{
        previousContent: string;
        previousImageUrl: string;
        previousTags: string[];
        editor: { id: string; nickname: string };
      }>;
    };
    assert.equal(historyJson.postId, postId);
    assert.equal(historyJson.history.length, 1);
    assert.equal(
      historyJson.history[0]?.previousContent,
      `初始正文 @${prefix}OldMention #${tagOld}`,
    );
    assert.equal(
      historyJson.history[0]?.previousImageUrl,
      'https://example.com/old.png',
    );
    assert.deepEqual(historyJson.history[0]?.previousTags, [tagOld]);
    assert.equal(historyJson.history[0]?.editor.id, authorId);

    // 404 on missing post history
    const missingHistRes = await app.request(
      `/api/posts/${prefix}_missing/history`,
      { method: 'GET' },
      env,
    );
    assert.equal(missingHistRes.status, 404);
  });

  it('DELETE comment & reply routes enforce permissions, protect ticket events, and keep comments_count consistent', async () => {
    const pushes: CapturedRealtimePush[] = [];
    const env = { DB: db, USER_REALTIME: createMockRealtimeNamespace(pushes) };
    const tag = `${prefix}CommentDelTag`;

    // Create a post
    const createRes = await app.request(
      '/api/posts',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: `session_token=${authorToken}`,
        },
        body: JSON.stringify({ content: `测试评论删除 #${tag}` }),
      },
      env,
    );
    assert.equal(createRes.status, 201);
    const postId = ((await createRes.json()) as { post: { id: string } }).post
      .id;

    // Commenter adds comment 1
    const c1Res = await app.request(
      `/api/posts/${postId}/comments`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: `session_token=${commenterToken}`,
        },
        body: JSON.stringify({ content: '第一条评论' }),
      },
      env,
    );
    assert.equal(c1Res.status, 201);
    const comment1Id = ((await c1Res.json()) as { comment: { id: string } })
      .comment.id;

    // Replier adds 2 replies under comment 1
    const r1Res = await app.request(
      `/api/posts/${postId}/comments/${comment1Id}/replies`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: `session_token=${replierToken}`,
        },
        body: JSON.stringify({ content: '二级回复一' }),
      },
      env,
    );
    assert.equal(r1Res.status, 201);
    const reply1Id = ((await r1Res.json()) as { reply: { id: string } }).reply
      .id;

    const r2Res = await app.request(
      `/api/posts/${postId}/comments/${comment1Id}/replies`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: `session_token=${replierToken}`,
        },
        body: JSON.stringify({ content: '二级回复二' }),
      },
      env,
    );
    assert.equal(r2Res.status, 201);

    // Check comments_count = 3 (1 comment + 2 replies)
    const beforeCountRow = await db
      .prepare('SELECT comments_count FROM posts WHERE id = ?')
      .bind(postId)
      .first<{ comments_count: number }>();
    assert.equal(beforeCountRow?.comments_count, 3);

    // Bystander cannot delete reply1 (403)
    const forbidReplyDel = await app.request(
      `/api/posts/${postId}/comments/${comment1Id}/replies/${reply1Id}`,
      {
        method: 'DELETE',
        headers: { cookie: `session_token=${bystanderToken}` },
      },
      env,
    );
    assert.equal(forbidReplyDel.status, 403);

    // Unauthenticated cannot delete reply1 (401)
    const unauthReplyDel = await app.request(
      `/api/posts/${postId}/comments/${comment1Id}/replies/${reply1Id}`,
      { method: 'DELETE' },
      env,
    );
    assert.equal(unauthReplyDel.status, 401);

    // Replier deletes own reply1 -> comments_count becomes 2
    const okReplyDel = await app.request(
      `/api/posts/${postId}/comments/${comment1Id}/replies/${reply1Id}`,
      {
        method: 'DELETE',
        headers: { cookie: `session_token=${replierToken}` },
      },
      env,
    );
    assert.equal(okReplyDel.status, 200);
    const okReplyJson = (await okReplyDel.json()) as {
      ok: true;
      commentsCount: number;
    };
    assert.equal(okReplyJson.commentsCount, 2);

    // Bystander cannot delete comment1 (403)
    const forbidCommentDel = await app.request(
      `/api/posts/${postId}/comments/${comment1Id}`,
      {
        method: 'DELETE',
        headers: { cookie: `session_token=${bystanderToken}` },
      },
      env,
    );
    assert.equal(forbidCommentDel.status, 403);

    // Post author deletes comment1 (which still has 1 reply r2) -> comments_count becomes 0
    const okCommentDel = await app.request(
      `/api/posts/${postId}/comments/${comment1Id}`,
      {
        method: 'DELETE',
        headers: { cookie: `session_token=${authorToken}` },
      },
      env,
    );
    assert.equal(okCommentDel.status, 200);
    const okCommentJson = (await okCommentDel.json()) as {
      ok: true;
      deletedRepliesCount: number;
      commentsCount: number;
    };
    assert.equal(okCommentJson.deletedRepliesCount, 1);
    assert.equal(okCommentJson.commentsCount, 0);

    const remainingReplies = await db
      .prepare('SELECT COUNT(*) AS cnt FROM comment_replies WHERE post_id = ?')
      .bind(postId)
      .first<{ cnt: number }>();
    assert.equal(remainingReplies?.cnt, 0);

    // Ticket-event linked comment protection
    const ticketCommentId = `${prefix}_tkt_comment`;
    const ticketId = `${prefix}_tkt_1`;
    await db.batch([
      db
        .prepare(
          `INSERT INTO feedback_tickets (id, post_id, author_id, content, status, created_at, updated_at)
           VALUES (?, ?, ?, 'ticket', 'in_progress', ?, ?)`,
        )
        .bind(ticketId, postId, authorId, now, now),
      db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, '工单状态变更评论', ?)`,
        )
        .bind(ticketCommentId, postId, authorId, now),
      db
        .prepare(
          `INSERT INTO comment_ticket_events (id, comment_id, ticket_id, post_id, from_status, to_status, created_at)
           VALUES (?, ?, ?, ?, 'pending', 'in_progress', ?)`,
        )
        .bind(`${prefix}_evt_1`, ticketCommentId, ticketId, postId, now),
      db
        .prepare(
          'UPDATE posts SET comments_count = comments_count + 1 WHERE id = ?',
        )
        .bind(postId),
    ]);

    // Even post/comment author cannot delete ticket-event comment (403)
    const forbidTicketComment = await app.request(
      `/api/posts/${postId}/comments/${ticketCommentId}`,
      {
        method: 'DELETE',
        headers: { cookie: `session_token=${authorToken}` },
      },
      env,
    );
    assert.equal(forbidTicketComment.status, 403);

    // Admin can delete ticket-event comment (200)
    const adminTicketDel = await app.request(
      `/api/posts/${postId}/comments/${ticketCommentId}`,
      {
        method: 'DELETE',
        headers: { cookie: `admin_session=${adminToken}` },
      },
      env,
    );
    assert.equal(adminTicketDel.status, 200);
    const adminTicketJson = (await adminTicketDel.json()) as {
      ok: true;
      commentsCount: number;
    };
    assert.equal(adminTicketJson.commentsCount, 0);
  });

  it('PATCH /api/posts/:id & GET /api/posts/:id/history preserve multi-image arrays, Alt text, reorder/Alt-only edits, and legacy fallback', async () => {
    const env = { DB: db };
    const postId = `${prefix}_multi_img_post`;
    const initialImages = [
      { url: 'https://example.com/img-1.png', alt: '第一张图描述' },
      { url: 'https://example.com/img-2.png', alt: '第二张图描述' },
      { url: 'https://example.com/img-3.png', alt: '' },
    ];

    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, likes_count, comments_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, '[]', 0, 0, ?, ?)`,
      )
      .bind(
        postId,
        authorId,
        '多图动态初始正文',
        initialImages[0].url,
        JSON.stringify(initialImages),
        now,
        now,
      )
      .run();

    // 1. Validation: >4 images rejected
    const tooManyRes = await app.request(
      `/api/posts/${postId}`,
      {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          cookie: `session_token=${authorToken}`,
        },
        body: JSON.stringify({
          content: '多图动态初始正文',
          images: [
            { url: 'https://example.com/1.png', alt: '' },
            { url: 'https://example.com/2.png', alt: '' },
            { url: 'https://example.com/3.png', alt: '' },
            { url: 'https://example.com/4.png', alt: '' },
            { url: 'https://example.com/5.png', alt: '' },
          ],
        }),
      },
      env,
    );
    assert.equal(tooManyRes.status, 400);

    // 2. Content-only edit without images/imageUrl preserves all 3 images + Alt text
    const textOnlyRes = await app.request(
      `/api/posts/${postId}`,
      {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          cookie: `session_token=${authorToken}`,
        },
        body: JSON.stringify({
          content: '多图动态仅修改正文',
        }),
      },
      env,
    );
    assert.equal(textOnlyRes.status, 200);
    const textOnlyJson = (await textOnlyRes.json()) as {
      ok: true;
      post: {
        imageUrl: string;
        images: Array<{ url: string; alt: string }>;
        editedAt: string | null;
      };
    };
    assert.deepEqual(textOnlyJson.post.images, initialImages);
    assert.equal(textOnlyJson.post.imageUrl, initialImages[0].url);
    assert.ok(textOnlyJson.post.editedAt);

    // 3. Alt-only & reorder edit (same content, reordered images + modified Alt + 4th image)
    const reorderedImages = [
      { url: 'https://example.com/img-2.png', alt: '第二张图更新后的描述' },
      { url: 'https://example.com/img-1.png', alt: '第一张图描述' },
      { url: 'https://example.com/img-3.png', alt: '第三张图新增描述' },
      { url: 'https://example.com/img-4.png', alt: '第四张图描述' },
    ];
    const reorderRes = await app.request(
      `/api/posts/${postId}`,
      {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          cookie: `session_token=${authorToken}`,
        },
        body: JSON.stringify({
          content: '多图动态仅修改正文',
          images: reorderedImages,
        }),
      },
      env,
    );
    assert.equal(reorderRes.status, 200);
    const reorderJson = (await reorderRes.json()) as {
      ok: true;
      post: {
        imageUrl: string;
        images: Array<{ url: string; alt: string }>;
        editedAt: string | null;
      };
    };
    assert.deepEqual(reorderJson.post.images, reorderedImages);
    assert.equal(reorderJson.post.imageUrl, reorderedImages[0].url);
    assert.ok(reorderJson.post.editedAt);

    // 4. Alt-only change (no URL/order/content change) still records history & updates images
    const altOnlyImages = reorderedImages.map((img, idx) =>
      idx === 1 ? { ...img, alt: '第一张图全新Alt' } : img,
    );
    const altOnlyRes = await app.request(
      `/api/posts/${postId}`,
      {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          cookie: `session_token=${authorToken}`,
        },
        body: JSON.stringify({
          content: '多图动态仅修改正文',
          images: altOnlyImages,
        }),
      },
      env,
    );
    assert.equal(altOnlyRes.status, 200);
    const altOnlyJson = (await altOnlyRes.json()) as {
      ok: true;
      post: { images: Array<{ url: string; alt: string }> };
    };
    assert.deepEqual(altOnlyJson.post.images, altOnlyImages);

    // 5. Explicit empty images: [] clears all images
    const clearRes = await app.request(
      `/api/posts/${postId}`,
      {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          cookie: `session_token=${authorToken}`,
        },
        body: JSON.stringify({
          content: '多图动态仅修改正文',
          images: [],
        }),
      },
      env,
    );
    assert.equal(clearRes.status, 200);
    const clearJson = (await clearRes.json()) as {
      ok: true;
      post: { imageUrl: string; images: Array<{ url: string; alt: string }> };
    };
    assert.deepEqual(clearJson.post.images, []);
    assert.equal(clearJson.post.imageUrl, '');

    // 6. Insert a legacy history row (previous_images_json = '[]', previous_image_url = 'https://example.com/legacy.png')
    await db
      .prepare(
        `INSERT INTO post_edit_history
           (id, post_id, editor_id, previous_content, previous_image_url, previous_images_json, previous_tags_json, edited_at)
         VALUES (?, ?, ?, '更早的旧版记录', 'https://example.com/legacy.png', '[]', '[]', '2026-05-01T00:00:00.000Z')`,
      )
      .bind(`${prefix}_legacy_hist`, postId, authorId)
      .run();

    // 7. GET /api/posts/:id/history returns full previousImages snapshots & legacy fallback
    const historyRes = await app.request(
      `/api/posts/${postId}/history`,
      { method: 'GET' },
      env,
    );
    assert.equal(historyRes.status, 200);
    const historyJson = (await historyRes.json()) as {
      postId: string;
      history: Array<{
        id: string;
        previousImageUrl: string;
        previousImages: Array<{ url: string; alt: string }>;
      }>;
    };
    // 4 edits + 1 legacy row = 5 history records
    assert.equal(historyJson.history.length, 5);
    // Most recent snapshot before clearRes had altOnlyImages (4 images)
    assert.deepEqual(historyJson.history[0].previousImages, altOnlyImages);
    // Snapshot before altOnlyRes had reorderedImages
    assert.deepEqual(historyJson.history[1].previousImages, reorderedImages);
    // Oldest legacy row falls back to previousImageUrl
    const legacyEntry = historyJson.history[historyJson.history.length - 1];
    assert.equal(legacyEntry.id, `${prefix}_legacy_hist`);
    assert.deepEqual(legacyEntry.previousImages, [
      { url: 'https://example.com/legacy.png', alt: '' },
    ]);
  });
});
