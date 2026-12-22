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
import { adminRoutes } from '../src/routes/admin';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);
app.route('/api/admin', adminRoutes);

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

describe('Shared deletePostCascade helper and post deletion routes', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `cascade_${Date.now()}`;
  const authorId = `${prefix}_author`;
  const otherUserId = `${prefix}_other`;
  const unreadRecipientId = `${prefix}_unread`;
  const readRecipientId = `${prefix}_read`;
  const authorToken = `${prefix}_author_token`;
  const otherToken = `${prefix}_other_token`;
  const adminToken = `${prefix}_admin_token`;
  const now = '2026-06-01T00:00:00.000Z';

  async function seedFullPost(
    postId: string,
    tag: string,
    opts?: { withUnreadNotification?: boolean; withTrendTopic?: boolean },
  ) {
    const commentId = `${postId}_comment`;
    const replyId = `${postId}_reply`;
    const ticketId = `${postId}_ticket`;
    const eventId = `${postId}_event`;
    const stmts = [
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Content', '', ?, 1, 1, ?, ?)`,
        )
        .bind(postId, authorId, JSON.stringify([tag]), now, now),
      db
        .prepare('UPDATE users SET posts_count = posts_count + 1 WHERE id = ?')
        .bind(authorId),
      db
        .prepare(
          `INSERT INTO post_metrics (post_id, views_count, bookmarks_count, shares_count, updated_at)
           VALUES (?, 5, 1, 1, ?)`,
        )
        .bind(postId, now),
      db
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
        )
        .bind(postId, tag, now),
      db
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 1, 25, ?)`,
        )
        .bind(tag, now),
      db
        .prepare(
          `INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(postId, otherUserId, now),
      db
        .prepare(
          `INSERT INTO post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(postId, otherUserId, now),
      db
        .prepare(
          `INSERT INTO post_reposts (post_id, user_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(postId, otherUserId, now),
      db
        .prepare(
          `INSERT INTO post_edit_history (id, post_id, editor_id, previous_content, previous_image_url, previous_tags_json, edited_at)
           VALUES (?, ?, ?, 'Previous Content', '', ?, ?)`,
        )
        .bind(`${postId}_hist`, postId, authorId, JSON.stringify([tag]), now),
      db
        .prepare(
          `INSERT INTO post_mentions (post_id, mentioned_user_id, matched_text, created_at)
           VALUES (?, ?, '@other', ?)`,
        )
        .bind(postId, otherUserId, now),
      db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, 'A comment', ?)`,
        )
        .bind(commentId, postId, otherUserId, now),
      db
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
           VALUES (?, ?, ?, ?, ?, 'A reply', ?)`,
        )
        .bind(replyId, commentId, postId, authorId, otherUserId, now),
      db
        .prepare(
          `INSERT INTO comment_mentions (target_type, target_id, post_id, mentioned_user_id, matched_text, created_at)
           VALUES ('comment', ?, ?, ?, '@author', ?)`,
        )
        .bind(commentId, postId, authorId, now),
      db
        .prepare(
          `INSERT INTO feedback_tickets (id, post_id, author_id, content, status, created_at, updated_at)
           VALUES (?, ?, ?, 'Feedback', 'pending', ?, ?)`,
        )
        .bind(ticketId, postId, authorId, now, now),
      db
        .prepare(
          `INSERT INTO comment_ticket_events (id, comment_id, ticket_id, post_id, from_status, to_status, created_at)
           VALUES (?, ?, ?, ?, 'pending', 'in_progress', ?)`,
        )
        .bind(eventId, commentId, ticketId, postId, now),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'like', ?, NULL, 'liked', 1, ?)`,
        )
        .bind(
          `${postId}_notif_read`,
          readRecipientId,
          otherUserId,
          postId,
          now,
        ),
    ];

    if (opts?.withUnreadNotification !== false) {
      stmts.push(
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
             VALUES (?, ?, ?, 'comment', ?, ?, 'commented', 0, ?)`,
          )
          .bind(
            `${postId}_notif_unread`,
            unreadRecipientId,
            otherUserId,
            postId,
            commentId,
            now,
          ),
      );
    }

    if (opts?.withTrendTopic) {
      stmts.push(
        db
          .prepare(
            `INSERT INTO trend_topics (id, trend_key, geo, normalized_slug, raw_title, status, post_id, first_seen_at, last_seen_at, updated_at)
             VALUES (?, ?, 'US', ?, 'Trend Title', 'published', ?, ?, ?, ?)`,
          )
          .bind(
            `${postId}_trend`,
            `${postId}_key`,
            `${postId}_slug`,
            postId,
            now,
            now,
            now,
          ),
      );
    }

    await db.batch(stmts);
  }

  async function assertPostTablesEmpty(postId: string, tag: string) {
    const tablesByPostId = [
      'post_tags',
      'notifications',
      'comment_ticket_events',
      'feedback_tickets',
      'comment_mentions',
      'post_edit_history',
      'post_mentions',
      'post_bookmarks',
      'post_reposts',
      'post_metrics',
      'post_likes',
      'comment_replies',
      'comments',
    ] as const;

    for (const table of tablesByPostId) {
      const row = await db
        .prepare(`SELECT COUNT(*) AS cnt FROM ${table} WHERE post_id = ?`)
        .bind(postId)
        .first<{ cnt: number }>();
      assert.equal(
        row?.cnt ?? 0,
        0,
        `expected ${table} to have 0 rows for ${postId}`,
      );
    }

    const postRow = await db
      .prepare('SELECT COUNT(*) AS cnt FROM posts WHERE id = ?')
      .bind(postId)
      .first<{ cnt: number }>();
    assert.equal(postRow?.cnt ?? 0, 0, 'expected posts row to be deleted');

    const topicRow = await db
      .prepare('SELECT COUNT(*) AS cnt FROM topic_stats WHERE tag = ?')
      .bind(tag)
      .first<{ cnt: number }>();
    assert.equal(
      topicRow?.cnt ?? 0,
      0,
      'expected zero-post topic_stats row to be pruned',
    );

    const authorRow = await db
      .prepare('SELECT posts_count FROM users WHERE id = ?')
      .bind(authorId)
      .first<{ posts_count: number }>();
    assert.equal(
      authorRow?.posts_count,
      0,
      'expected author posts_count to decrement back to 0',
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const [authorHash, otherHash, adminHash] = await Promise.all([
      sha256Hex(authorToken),
      sha256Hex(otherToken),
      sha256Hex(adminToken),
    ]);

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'Author', 'seed1', ?, ?)`,
        )
        .bind(authorId, `${authorId}@example.com`, now, now),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'Other', 'seed2', ?, ?)`,
        )
        .bind(otherUserId, `${otherUserId}@example.com`, now, now),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'UnreadUser', 'seed3', ?, ?)`,
        )
        .bind(unreadRecipientId, `${unreadRecipientId}@example.com`, now, now),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'ReadUser', 'seed4', ?, ?)`,
        )
        .bind(readRecipientId, `${readRecipientId}@example.com`, now, now),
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
        .bind(`${prefix}_sess_other`, otherUserId, otherHash, now),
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
      db.prepare('DELETE FROM trend_topics WHERE id LIKE ?').bind(`${prefix}%`),
      db.prepare('DELETE FROM sessions WHERE id LIKE ?').bind(`${prefix}%`),
      db
        .prepare('DELETE FROM admin_sessions WHERE id LIKE ?')
        .bind(`${prefix}%`),
      db.prepare('DELETE FROM users WHERE id LIKE ?').bind(`${prefix}%`),
    ]);
    await disposeProxy();
  });

  it('deletePostCascade deletes all related rows, updates trend_topics, and syncs only unread recipients', async () => {
    const postId = `${prefix}_post_direct`;
    const tag = `${prefix}_tag_direct`;
    await seedFullPost(postId, tag, {
      withUnreadNotification: true,
      withTrendTopic: true,
    });

    const pushes: CapturedRealtimePush[] = [];
    const realtime = createMockRealtimeNamespace(pushes);

    await deletePostCascade({ DB: db, USER_REALTIME: realtime }, postId);

    await assertPostTablesEmpty(postId, tag);

    const trendRow = await db
      .prepare('SELECT status, post_id FROM trend_topics WHERE id = ?')
      .bind(`${postId}_trend`)
      .first<{ status: string; post_id: string | null }>();
    assert.deepEqual(trendRow, { status: 'removed', post_id: null });

    assert.equal(pushes.length, 1);
    assert.equal(pushes[0]?.userId, unreadRecipientId);
    assert.equal(pushes[0]?.event.type, 'notification:read');
    assert.equal(pushes[0]?.event.unreadCount, 0);
  });

  it('deletePostCascade skips realtime sync when there are no unread recipients', async () => {
    const postId = `${prefix}_post_no_unread`;
    const tag = `${prefix}_tag_no_unread`;
    await seedFullPost(postId, tag, { withUnreadNotification: false });

    const pushes: CapturedRealtimePush[] = [];
    const realtime = createMockRealtimeNamespace(pushes);

    await deletePostCascade({ DB: db, USER_REALTIME: realtime }, postId);

    await assertPostTablesEmpty(postId, tag);
    assert.equal(pushes.length, 0);
  });

  it('DELETE /api/posts/:id enforces auth/ownership and cascades via deletePostCascade', async () => {
    const postId = `${prefix}_post_user_route`;
    const tag = `${prefix}_tag_user_route`;
    await seedFullPost(postId, tag, { withUnreadNotification: true });

    const pushes: CapturedRealtimePush[] = [];
    const env = { DB: db, USER_REALTIME: createMockRealtimeNamespace(pushes) };

    const unauthRes = await app.request(
      `/api/posts/${postId}`,
      { method: 'DELETE' },
      env,
    );
    assert.equal(unauthRes.status, 401);

    const forbiddenRes = await app.request(
      `/api/posts/${postId}`,
      { method: 'DELETE', headers: { cookie: `session_token=${otherToken}` } },
      env,
    );
    assert.equal(forbiddenRes.status, 403);

    const notFoundRes = await app.request(
      `/api/posts/${prefix}_missing`,
      { method: 'DELETE', headers: { cookie: `session_token=${authorToken}` } },
      env,
    );
    assert.equal(notFoundRes.status, 404);

    const pendingBackground: Promise<unknown>[] = [];
    const executionCtx = {
      waitUntil(promise: Promise<unknown>) {
        pendingBackground.push(promise);
      },
      passThroughOnException() {},
    };

    const okRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${postId}`, {
        method: 'DELETE',
        headers: { cookie: `session_token=${authorToken}` },
      }),
      env as never,
      executionCtx as never,
    );
    assert.equal(okRes.status, 200);
    assert.deepEqual(await okRes.json(), { ok: true });

    await Promise.all(pendingBackground);
    await assertPostTablesEmpty(postId, tag);
    assert.equal(pushes.length, 1);
    assert.equal(pushes[0]?.userId, unreadRecipientId);
  });

  it('DELETE /api/admin/posts/:id enforces admin auth and cascades via deletePostCascade', async () => {
    const postId = `${prefix}_post_admin_route`;
    const tag = `${prefix}_tag_admin_route`;
    await seedFullPost(postId, tag, {
      withUnreadNotification: true,
      withTrendTopic: true,
    });

    const pushes: CapturedRealtimePush[] = [];
    const env = { DB: db, USER_REALTIME: createMockRealtimeNamespace(pushes) };

    const unauthRes = await app.request(
      `/api/admin/posts/${postId}`,
      { method: 'DELETE' },
      env,
    );
    assert.equal(unauthRes.status, 401);

    const notFoundRes = await app.request(
      `/api/admin/posts/${prefix}_missing`,
      { method: 'DELETE', headers: { cookie: `admin_session=${adminToken}` } },
      env,
    );
    assert.equal(notFoundRes.status, 404);

    const okRes = await app.request(
      `/api/admin/posts/${postId}`,
      { method: 'DELETE', headers: { cookie: `admin_session=${adminToken}` } },
      env,
    );
    assert.equal(okRes.status, 200);
    assert.deepEqual(await okRes.json(), { ok: true });

    await assertPostTablesEmpty(postId, tag);

    const trendRow = await db
      .prepare('SELECT status, post_id FROM trend_topics WHERE id = ?')
      .bind(`${postId}_trend`)
      .first<{ status: string; post_id: string | null }>();
    assert.deepEqual(trendRow, { status: 'removed', post_id: null });

    assert.equal(pushes.length, 1);
    assert.equal(pushes[0]?.userId, unreadRecipientId);
  });
});
