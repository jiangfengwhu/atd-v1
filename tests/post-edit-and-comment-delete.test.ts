import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  DurableObjectNamespace,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { ADMIN_SESSION_COOKIE, USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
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

describe('Post inline edit and comment/reply deletion routes', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `editdel_${Date.now()}`;
  const tagPrefix = `ed${String(Date.now()).slice(-6)}`;
  const authorId = `${prefix}_author`;
  const commenterId = `${prefix}_commenter`;
  const replierId = `${prefix}_replier`;
  const bystanderId = `${prefix}_bystander`;
  const mentionOldId = `${prefix}_mention_old`;
  const mentionNewId = `${prefix}_mention_new`;

  const authorToken = `${prefix}_author_tok`;
  const commenterToken = `${prefix}_commenter_tok`;
  const replierToken = `${prefix}_replier_tok`;
  const bystanderToken = `${prefix}_bystander_tok`;
  const adminToken = `${prefix}_admin_tok`;

  const mentionOldNick = `OldUser_${prefix.slice(-5)}`;
  const mentionNewNick = `NewUser_${prefix.slice(-5)}`;

  const now = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const users = [
      { id: authorId, nick: 'PostAuthor', tok: authorToken },
      { id: commenterId, nick: 'CommentAuthor', tok: commenterToken },
      { id: replierId, nick: 'ReplyAuthor', tok: replierToken },
      { id: bystanderId, nick: 'Bystander', tok: bystanderToken },
      { id: mentionOldId, nick: mentionOldNick, tok: null },
      { id: mentionNewId, nick: mentionNewNick, tok: null },
    ];

    const stmts = [];
    for (const u of users) {
      stmts.push(
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .bind(u.id, `${u.id}@test.local`, u.nick, u.id, now, now),
      );
      if (u.tok) {
        const hash = await sha256Hex(u.tok);
        stmts.push(
          db
            .prepare(
              `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
               VALUES (?, ?, ?, ?, ?)`,
            )
            .bind(`sess_${u.id}`, u.id, hash, futureExp, now),
        );
      }
    }

    const adminHash = await sha256Hex(adminToken);
    stmts.push(
      db
        .prepare(
          `INSERT INTO admin_sessions (id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(`asess_${prefix}`, adminHash, futureExp, now),
    );

    await db.batch(stmts);
  });

  after(async () => {
    const userIds = [
      authorId,
      commenterId,
      replierId,
      bystanderId,
      mentionOldId,
      mentionNewId,
    ];
    const placeholders = userIds.map(() => '?').join(', ');
    await db.batch([
      db
        .prepare(
          `DELETE FROM notifications WHERE actor_id IN (${placeholders}) OR recipient_id IN (${placeholders})`,
        )
        .bind(...userIds, ...userIds),
      db
        .prepare(`DELETE FROM comment_ticket_events WHERE post_id LIKE ?`)
        .bind(`${prefix}%`),
      db
        .prepare(`DELETE FROM feedback_tickets WHERE post_id LIKE ?`)
        .bind(`${prefix}%`),
      db
        .prepare(`DELETE FROM comment_mentions WHERE post_id LIKE ?`)
        .bind(`${prefix}%`),
      db
        .prepare(`DELETE FROM post_mentions WHERE post_id LIKE ?`)
        .bind(`${prefix}%`),
      db
        .prepare(`DELETE FROM comment_replies WHERE post_id LIKE ?`)
        .bind(`${prefix}%`),
      db
        .prepare(`DELETE FROM comments WHERE post_id LIKE ?`)
        .bind(`${prefix}%`),
      db
        .prepare(`DELETE FROM post_bookmarks WHERE post_id LIKE ?`)
        .bind(`${prefix}%`),
      db
        .prepare(`DELETE FROM post_metrics WHERE post_id LIKE ?`)
        .bind(`${prefix}%`),
      db
        .prepare(`DELETE FROM post_likes WHERE post_id LIKE ?`)
        .bind(`${prefix}%`),
      db
        .prepare(`DELETE FROM post_tags WHERE post_id LIKE ?`)
        .bind(`${prefix}%`),
      db
        .prepare(`DELETE FROM topic_stats WHERE tag LIKE ?`)
        .bind(`${tagPrefix}%`),
      db.prepare(`DELETE FROM posts WHERE id LIKE ?`).bind(`${prefix}%`),
      db
        .prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`)
        .bind(...userIds),
      db
        .prepare('DELETE FROM admin_sessions WHERE id = ?')
        .bind(`asess_${prefix}`),
      db
        .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
        .bind(...userIds),
    ]);
    await disposeProxy();
  });

  it('PATCH /api/posts/:id enforces auth, ownership, validation, and preserves metrics/tickets while differentially syncing tags & mentions', async () => {
    const postId = `${prefix}_post_edit`;
    const otherPostId = `${prefix}_post_other_for_tag`;
    const keepTag = `${tagPrefix}_keep`;
    const removeSoleTag = `${tagPrefix}_sole`;
    const removeSharedTag = `${tagPrefix}_shrd`;
    const addTag = `${tagPrefix}_add`;
    const ticketId = `${prefix}_ticket_1`;

    // Seed post with existing engagement, ticket, tags, and an existing mention
    await db.batch([
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', ?, 5, 2, ?, ?)`,
        )
        .bind(
          postId,
          authorId,
          `Original body @${mentionOldNick} #${keepTag} #${removeSoleTag} #${removeSharedTag}`,
          JSON.stringify([keepTag, removeSoleTag, removeSharedTag]),
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Other post', '', ?, 0, 0, ?, ?)`,
        )
        .bind(
          otherPostId,
          bystanderId,
          JSON.stringify([removeSharedTag]),
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO post_metrics (post_id, views_count, bookmarks_count, shares_count, updated_at)
           VALUES (?, 42, 7, 3, ?)`,
        )
        .bind(postId, now),
      db
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
        )
        .bind(postId, keepTag, now),
      db
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
        )
        .bind(postId, removeSoleTag, now),
      db
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
        )
        .bind(postId, removeSharedTag, now),
      db
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
        )
        .bind(otherPostId, removeSharedTag, now),
      // Post heat = 10 + 5*3 + 2*4 + 42*1 + 7*3 + 3*3 = 10 + 15 + 8 + 42 + 21 + 9 = 105
      db
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at) VALUES (?, 1, 105, ?)`,
        )
        .bind(keepTag, now),
      db
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at) VALUES (?, 1, 105, ?)`,
        )
        .bind(removeSoleTag, now),
      // Shared tag has otherPost (heat 10) + postId (heat 105) = 115
      db
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at) VALUES (?, 2, 115, ?)`,
        )
        .bind(removeSharedTag, now),
      db
        .prepare(
          `INSERT INTO post_mentions (post_id, mentioned_user_id, matched_text, created_at)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(postId, mentionOldId, mentionOldNick, now),
      db
        .prepare(
          `INSERT INTO feedback_tickets (id, post_id, author_id, official_user_id, feedback_queue_id, content, status, status_note, updated_by_admin, created_at, updated_at)
           VALUES (?, ?, ?, 'official_feedback', 'fq_1', 'Original', 'confirmed', '', 0, ?, ?)`,
        )
        .bind(ticketId, postId, authorId, now, now),
    ]);

    const captured: CapturedRealtimePush[] = [];
    const env = {
      DB: db,
      USER_REALTIME: createMockRealtimeNamespace(captured),
    };

    // 1. Unauthenticated -> 401
    const unauthRes = await app.request(
      `/api/posts/${postId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: 'Updated' }),
      },
      env as unknown as AppEnv['Bindings'],
    );
    assert.equal(unauthRes.status, 401);

    // 2. Non-author -> 403
    const forbiddenRes = await app.request(
      `/api/posts/${postId}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${bystanderToken}`,
        },
        body: JSON.stringify({ content: 'Hijack' }),
      },
      env as unknown as AppEnv['Bindings'],
    );
    assert.equal(forbiddenRes.status, 403);

    // 3. Invalid imageUrl -> 400
    const badImgRes = await app.request(
      `/api/posts/${postId}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${authorToken}`,
        },
        body: JSON.stringify({
          content: 'Valid content',
          imageUrl: 'javascript:alert(1)',
        }),
      },
      env as unknown as AppEnv['Bindings'],
    );
    assert.equal(badImgRes.status, 400);

    // 4. Author edits content, image, tags, keeps @mentionOldNick, adds @mentionNewNick
    const editRes = await app.request(
      `/api/posts/${postId}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${authorToken}`,
        },
        body: JSON.stringify({
          content: `Updated body @${mentionOldNick} @${mentionNewNick} #${keepTag}`,
          imageUrl: 'https://example.com/updated.png',
          tags: [addTag],
        }),
      },
      env as unknown as AppEnv['Bindings'],
    );
    assert.equal(editRes.status, 200);
    const editJson = (await editRes.json()) as {
      ok: boolean;
      post: {
        content: string;
        imageUrl: string;
        tags: string[];
        likesCount: number;
        commentsCount: number;
        bookmarksCount: number;
        viewsCount: number;
        sharesCount: number;
        createdAt: string;
        updatedAt: string;
        feedbackTicket: { id: string; status: string } | null;
      };
    };

    assert.equal(editJson.ok, true);
    assert.equal(editJson.post.imageUrl, 'https://example.com/updated.png');
    assert.deepEqual(editJson.post.tags, [keepTag, addTag]);
    assert.ok(
      Date.parse(editJson.post.updatedAt) > Date.parse(editJson.post.createdAt),
      'updatedAt should be strictly later than createdAt',
    );
    // Engagement counters & feedback ticket preserved
    assert.equal(editJson.post.likesCount, 5);
    assert.equal(editJson.post.commentsCount, 2);
    assert.equal(editJson.post.bookmarksCount, 7);
    assert.equal(editJson.post.viewsCount, 42);
    assert.equal(editJson.post.sharesCount, 3);
    assert.equal(editJson.post.feedbackTicket?.id, ticketId);
    assert.equal(editJson.post.feedbackTicket?.status, 'confirmed');

    // Verify topic_stats accuracy
    const keepStat = await db
      .prepare('SELECT posts_count, heat_score FROM topic_stats WHERE tag = ?')
      .bind(keepTag)
      .first<{ posts_count: number; heat_score: number }>();
    assert.deepEqual(keepStat, { posts_count: 1, heat_score: 105 });

    const soleStat = await db
      .prepare('SELECT posts_count, heat_score FROM topic_stats WHERE tag = ?')
      .bind(removeSoleTag)
      .first();
    assert.equal(soleStat, null, 'sole removed tag should be pruned');

    const sharedStat = await db
      .prepare('SELECT posts_count, heat_score FROM topic_stats WHERE tag = ?')
      .bind(removeSharedTag)
      .first<{ posts_count: number; heat_score: number }>();
    assert.deepEqual(sharedStat, { posts_count: 1, heat_score: 10 });

    const addedStat = await db
      .prepare('SELECT posts_count, heat_score FROM topic_stats WHERE tag = ?')
      .bind(addTag)
      .first<{ posts_count: number; heat_score: number }>();
    assert.deepEqual(addedStat, { posts_count: 1, heat_score: 10 });

    // Verify mentions: mentionNewId gets a notification, mentionOldId does NOT
    const oldNotifs = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM notifications WHERE post_id = ? AND recipient_id = ? AND type = 'mention'`,
      )
      .bind(postId, mentionOldId)
      .first<{ cnt: number }>();
    assert.equal(
      oldNotifs?.cnt,
      0,
      'existing mention should not be re-notified',
    );

    const newNotifs = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM notifications WHERE post_id = ? AND recipient_id = ? AND type = 'mention'`,
      )
      .bind(postId, mentionNewId)
      .first<{ cnt: number }>();
    assert.equal(newNotifs?.cnt, 1, 'newly added mention should be notified');

    // Verify no duplicate feedback ticket was created
    const ticketCount = await db
      .prepare('SELECT COUNT(*) AS cnt FROM feedback_tickets WHERE post_id = ?')
      .bind(postId)
      .first<{ cnt: number }>();
    assert.equal(ticketCount?.cnt, 1);
  });

  it('DELETE comment with 3 replies atomically cascades, updates counts & topic heat, syncs notifications, and guards ticket events', async () => {
    const postId = `${prefix}_post_comments`;
    const tag = `${tagPrefix}_ctag`;
    const commentWithRepliesId = `${prefix}_cm_with_replies`;
    const ticketCommentId = `${prefix}_cm_ticket`;
    const reply1Id = `${prefix}_rp_1`;
    const reply2Id = `${prefix}_rp_2`;
    const reply3Id = `${prefix}_rp_3`;

    // Post starts with 5 total comments: commentWithReplies (1) + 3 replies (3) + ticketComment (1) = 5
    // Topic heat: base 10 + 5 * 4 = 30
    await db.batch([
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Post with comments', '', ?, 0, 5, ?, ?)`,
        )
        .bind(postId, authorId, JSON.stringify([tag]), now, now),
      db
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
        )
        .bind(postId, tag, now),
      db
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at) VALUES (?, 1, 30, ?)`,
        )
        .bind(tag, now),
      db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at) VALUES (?, ?, ?, 'Top comment', ?)`,
        )
        .bind(commentWithRepliesId, postId, commenterId, now),
      db
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
           VALUES (?, ?, ?, ?, ?, 'Reply one', ?)`,
        )
        .bind(
          reply1Id,
          commentWithRepliesId,
          postId,
          replierId,
          commenterId,
          now,
        ),
      db
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
           VALUES (?, ?, ?, ?, ?, 'Reply two', ?)`,
        )
        .bind(
          reply2Id,
          commentWithRepliesId,
          postId,
          replierId,
          commenterId,
          now,
        ),
      db
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
           VALUES (?, ?, ?, ?, ?, 'Reply three', ?)`,
        )
        .bind(reply3Id, commentWithRepliesId, postId, authorId, replierId, now),
      db
        .prepare(
          `INSERT INTO comment_mentions (target_type, target_id, post_id, mentioned_user_id, matched_text, created_at)
           VALUES ('comment', ?, ?, ?, 'old', ?)`,
        )
        .bind(commentWithRepliesId, postId, mentionOldId, now),
      db
        .prepare(
          `INSERT INTO comment_mentions (target_type, target_id, post_id, mentioned_user_id, matched_text, created_at)
           VALUES ('reply', ?, ?, ?, 'new', ?)`,
        )
        .bind(reply1Id, postId, mentionNewId, now),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'comment', ?, ?, 'Top comment', 0, ?)`,
        )
        .bind(
          `${prefix}_n1`,
          authorId,
          commenterId,
          postId,
          commentWithRepliesId,
          now,
        ),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'comment', ?, ?, 'Reply one', 0, ?)`,
        )
        .bind(
          `${prefix}_n2`,
          commenterId,
          replierId,
          postId,
          commentWithRepliesId,
          now,
        ),
      // Ticket-linked comment
      db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at) VALUES (?, ?, ?, 'Ticket status changed', ?)`,
        )
        .bind(ticketCommentId, postId, commenterId, now),
      db
        .prepare(
          `INSERT INTO comment_ticket_events (id, comment_id, ticket_id, post_id, from_status, to_status, actor_type, created_at)
           VALUES (?, ?, 'tkt_x', ?, 'pending', 'confirmed', 'admin', ?)`,
        )
        .bind(`${prefix}_te1`, ticketCommentId, postId, now),
    ]);

    const captured: CapturedRealtimePush[] = [];
    const env = {
      DB: db,
      USER_REALTIME: createMockRealtimeNamespace(captured),
    };

    // 1. Bystander cannot delete comment -> 403
    const forbiddenRes = await app.request(
      `/api/posts/${postId}/comments/${commentWithRepliesId}`,
      {
        method: 'DELETE',
        headers: { Cookie: `${USER_SESSION_COOKIE}=${bystanderToken}` },
      },
      env as unknown as AppEnv['Bindings'],
    );
    assert.equal(forbiddenRes.status, 403);

    // 2. Non-admin (even post author or comment author) cannot delete ticket-event comment -> 403
    const ticketGuardRes = await app.request(
      `/api/posts/${postId}/comments/${ticketCommentId}`,
      {
        method: 'DELETE',
        headers: { Cookie: `${USER_SESSION_COOKIE}=${authorToken}` },
      },
      env as unknown as AppEnv['Bindings'],
    );
    assert.equal(ticketGuardRes.status, 403);

    // 3. Post author deletes commentWithRepliesId (has 3 replies -> 4 total removed)
    const delRes = await app.request(
      `/api/posts/${postId}/comments/${commentWithRepliesId}`,
      {
        method: 'DELETE',
        headers: { Cookie: `${USER_SESSION_COOKIE}=${authorToken}` },
      },
      env as unknown as AppEnv['Bindings'],
    );
    assert.equal(delRes.status, 200);
    const delJson = (await delRes.json()) as {
      ok: boolean;
      deletedCount: number;
      commentsCount: number;
    };
    assert.equal(delJson.ok, true);
    assert.equal(delJson.deletedCount, 4);
    assert.equal(delJson.commentsCount, 1);

    // Verify DB state: comment, 3 replies, mentions, notifications all removed
    const [remCm, remRp, remMentions, remNotifs, topicStat] = await Promise.all(
      [
        db
          .prepare('SELECT COUNT(*) AS cnt FROM comments WHERE id = ?')
          .bind(commentWithRepliesId)
          .first<{ cnt: number }>(),
        db
          .prepare(
            'SELECT COUNT(*) AS cnt FROM comment_replies WHERE comment_id = ?',
          )
          .bind(commentWithRepliesId)
          .first<{ cnt: number }>(),
        db
          .prepare(
            'SELECT COUNT(*) AS cnt FROM comment_mentions WHERE post_id = ?',
          )
          .bind(postId)
          .first<{ cnt: number }>(),
        db
          .prepare(
            'SELECT COUNT(*) AS cnt FROM notifications WHERE post_id = ? AND comment_id = ?',
          )
          .bind(postId, commentWithRepliesId)
          .first<{ cnt: number }>(),
        db
          .prepare('SELECT heat_score FROM topic_stats WHERE tag = ?')
          .bind(tag)
          .first<{ heat_score: number }>(),
      ],
    );

    assert.equal(remCm?.cnt, 0);
    assert.equal(remRp?.cnt, 0);
    assert.equal(remMentions?.cnt, 0);
    assert.equal(remNotifs?.cnt, 0);
    assert.equal(topicStat?.heat_score, 30 - 4 * 4);

    // Realtime notification:read pushed to both authorId and commenterId
    const pushedUsers = new Set(
      captured
        .filter((p) => p.event.type === 'notification:read')
        .map((p) => p.userId),
    );
    assert.ok(pushedUsers.has(authorId));
    assert.ok(pushedUsers.has(commenterId));

    // 4. Admin CAN delete ticket-event comment via admin route
    const adminDelRes = await app.request(
      `/api/admin/posts/${postId}/comments/${ticketCommentId}`,
      {
        method: 'DELETE',
        headers: { Cookie: `${ADMIN_SESSION_COOKIE}=${adminToken}` },
      },
      env as unknown as AppEnv['Bindings'],
    );
    assert.equal(adminDelRes.status, 200);
    const adminDelJson = (await adminDelRes.json()) as {
      ok: boolean;
      deletedCount: number;
      commentsCount: number;
    };
    assert.equal(adminDelJson.deletedCount, 1);
    assert.equal(adminDelJson.commentsCount, 0);
  });

  it('DELETE reply enforces permissions and cleans up only reply mentions & reply notifications', async () => {
    const postId = `${prefix}_post_replies`;
    const tag = `${tagPrefix}_rtag`;
    const commentId = `${prefix}_cm_parent`;
    const replyAId = `${prefix}_rp_a`;
    const replyBId = `${prefix}_rp_b`;

    await db.batch([
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Post for reply delete', '', ?, 0, 3, ?, ?)`,
        )
        .bind(postId, authorId, JSON.stringify([tag]), now, now),
      db
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
        )
        .bind(postId, tag, now),
      db
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at) VALUES (?, 1, 22, ?)`,
        )
        .bind(tag, now),
      db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at) VALUES (?, ?, ?, 'Parent comment', ?)`,
        )
        .bind(commentId, postId, commenterId, now),
      db
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
           VALUES (?, ?, ?, ?, ?, 'Reply A content', ?)`,
        )
        .bind(replyAId, commentId, postId, replierId, commenterId, now),
      db
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
           VALUES (?, ?, ?, ?, ?, 'Reply B content', ?)`,
        )
        .bind(replyBId, commentId, postId, commenterId, replierId, now),
      db
        .prepare(
          `INSERT INTO comment_mentions (target_type, target_id, post_id, mentioned_user_id, matched_text, created_at)
           VALUES ('reply', ?, ?, ?, 'old', ?)`,
        )
        .bind(replyAId, postId, mentionOldId, now),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'comment', ?, ?, 'Parent comment', 0, ?)`,
        )
        .bind(
          `${prefix}_rn_parent`,
          authorId,
          commenterId,
          postId,
          commentId,
          now,
        ),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'comment', ?, ?, 'Reply A content', 0, ?)`,
        )
        .bind(`${prefix}_rn_a`, commenterId, replierId, postId, commentId, now),
    ]);

    const captured: CapturedRealtimePush[] = [];
    const env = {
      DB: db,
      USER_REALTIME: createMockRealtimeNamespace(captured),
    };

    // Bystander -> 403
    const forbiddenRes = await app.request(
      `/api/posts/${postId}/comments/${commentId}/replies/${replyAId}`,
      {
        method: 'DELETE',
        headers: { Cookie: `${USER_SESSION_COOKIE}=${bystanderToken}` },
      },
      env as unknown as AppEnv['Bindings'],
    );
    assert.equal(forbiddenRes.status, 403);

    // Reply author deletes reply A
    const delARes = await app.request(
      `/api/posts/${postId}/comments/${commentId}/replies/${replyAId}`,
      {
        method: 'DELETE',
        headers: { Cookie: `${USER_SESSION_COOKIE}=${replierToken}` },
      },
      env as unknown as AppEnv['Bindings'],
    );
    assert.equal(delARes.status, 200);
    const delAJson = (await delARes.json()) as {
      ok: boolean;
      deletedCount: number;
      commentsCount: number;
    };
    assert.equal(delAJson.deletedCount, 1);
    assert.equal(delAJson.commentsCount, 2);

    // Verify parent comment notification is preserved, while reply A notification & mention are deleted
    const [parentNotif, replyANotif, replyAMention, topicStat] =
      await Promise.all([
        db
          .prepare('SELECT id FROM notifications WHERE id = ?')
          .bind(`${prefix}_rn_parent`)
          .first(),
        db
          .prepare('SELECT id FROM notifications WHERE id = ?')
          .bind(`${prefix}_rn_a`)
          .first(),
        db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM comment_mentions WHERE target_type = 'reply' AND target_id = ?`,
          )
          .bind(replyAId)
          .first<{ cnt: number }>(),
        db
          .prepare('SELECT heat_score FROM topic_stats WHERE tag = ?')
          .bind(tag)
          .first<{ heat_score: number }>(),
      ]);

    assert.ok(parentNotif, 'parent comment notification must be preserved');
    assert.equal(replyANotif, null, 'reply A notification must be deleted');
    assert.equal(replyAMention?.cnt, 0);
    assert.equal(topicStat?.heat_score, 18);

    // Admin deletes reply B via admin route
    const adminDelB = await app.request(
      `/api/admin/posts/${postId}/comments/${commentId}/replies/${replyBId}`,
      {
        method: 'DELETE',
        headers: { Cookie: `${ADMIN_SESSION_COOKIE}=${adminToken}` },
      },
      env as unknown as AppEnv['Bindings'],
    );
    assert.equal(adminDelB.status, 200);
    const adminDelBJson = (await adminDelB.json()) as {
      ok: boolean;
      deletedCount: number;
      commentsCount: number;
    };
    assert.equal(adminDelBJson.deletedCount, 1);
    assert.equal(adminDelBJson.commentsCount, 1);
  });

  it('POST /api/posts and PATCH /api/posts/:id persist and toggle hideLinkPreview without requiring content edits', async () => {
    const env = { DB: db } as unknown as AppEnv['Bindings'];
    const cookieHeader = {
      Cookie: `${USER_SESSION_COOKIE}=${authorToken}`,
      'Content-Type': 'application/json',
    };

    // Create post with hideLinkPreview: true
    const createRes = await app.request(
      '/api/posts',
      {
        method: 'POST',
        headers: cookieHeader,
        body: JSON.stringify({
          content: '测试外链隐藏 https://example.com/docs/guide',
          hideLinkPreview: true,
        }),
      },
      env,
    );
    assert.equal(createRes.status, 201);
    const createdJson = (await createRes.json()) as {
      ok: boolean;
      post: { id: string; hideLinkPreview: boolean };
    };
    assert.equal(createdJson.post.hideLinkPreview, true);
    const postId = createdJson.post.id;

    try {
      // Invalid hideLinkPreview type on PATCH -> 400
      const badPatchRes = await app.request(
        `/api/posts/${postId}`,
        {
          method: 'PATCH',
          headers: cookieHeader,
          body: JSON.stringify({ hideLinkPreview: 'nope' }),
        },
        env,
      );
      assert.equal(badPatchRes.status, 400);

      // Toggle hideLinkPreview to false without providing content
      const showRes = await app.request(
        `/api/posts/${postId}`,
        {
          method: 'PATCH',
          headers: cookieHeader,
          body: JSON.stringify({ hideLinkPreview: false }),
        },
        env,
      );
      assert.equal(showRes.status, 200);
      const showJson = (await showRes.json()) as {
        ok: boolean;
        post: {
          id: string;
          content: string;
          hideLinkPreview: boolean;
          editedAt: string | null;
        };
      };
      assert.equal(Boolean(showJson.post.hideLinkPreview), false);
      assert.equal(
        showJson.post.content,
        '测试外链隐藏 https://example.com/docs/guide',
      );
      assert.equal(showJson.post.editedAt, null);

      // Verify list endpoint includes primaryPreviewUrl now
      const listVisibleRes = await app.request(
        '/api/posts?sort=latest&limit=20&offset=0',
        { headers: { Cookie: `${USER_SESSION_COOKIE}=${authorToken}` } },
        env,
      );
      assert.equal(listVisibleRes.status, 200);
      const listVisible = (await listVisibleRes.json()) as {
        posts: Array<{
          id: string;
          hideLinkPreview?: boolean;
          primaryPreviewUrl?: string;
        }>;
      };
      const visibleItem = listVisible.posts.find((p) => p.id === postId);
      assert.ok(visibleItem);
      assert.equal(visibleItem.hideLinkPreview, undefined);
      assert.equal(
        visibleItem.primaryPreviewUrl,
        'https://example.com/docs/guide',
      );

      // Toggle hideLinkPreview back to true without content
      const hideAgainRes = await app.request(
        `/api/posts/${postId}`,
        {
          method: 'PATCH',
          headers: cookieHeader,
          body: JSON.stringify({ hideLinkPreview: true }),
        },
        env,
      );
      assert.equal(hideAgainRes.status, 200);
      const hideAgainJson = (await hideAgainRes.json()) as {
        ok: boolean;
        post: { hideLinkPreview: boolean };
      };
      assert.equal(hideAgainJson.post.hideLinkPreview, true);

      const listHiddenRes = await app.request(
        '/api/posts?sort=latest&limit=20&offset=0',
        { headers: { Cookie: `${USER_SESSION_COOKIE}=${authorToken}` } },
        env,
      );
      assert.equal(listHiddenRes.status, 200);
      const listHidden = (await listHiddenRes.json()) as {
        posts: Array<{
          id: string;
          hideLinkPreview?: boolean;
          primaryPreviewUrl?: string;
        }>;
      };
      const hiddenItem = listHidden.posts.find((p) => p.id === postId);
      assert.ok(hiddenItem);
      assert.equal(hiddenItem.hideLinkPreview, true);
      assert.equal(hiddenItem.primaryPreviewUrl, undefined);
    } finally {
      await db.prepare('DELETE FROM posts WHERE id = ?').bind(postId).run();
    }
  });
});
