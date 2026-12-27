import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);

describe('Comment and reply inline edit routes', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `cedit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const postAuthorId = `${prefix}_post_author`;
  const commenterId = `${prefix}_commenter`;
  const replierId = `${prefix}_replier`;
  const bystanderId = `${prefix}_bystander`;
  const mentionOldId = `${prefix}_mention_old`;
  const mentionNewId = `${prefix}_mention_new`;

  const postAuthorToken = `${prefix}_tok_post_author`;
  const commenterToken = `${prefix}_tok_commenter`;
  const replierToken = `${prefix}_tok_replier`;
  const bystanderToken = `${prefix}_tok_bystander`;

  const mentionOldNick = `OldMention_${prefix.slice(-5)}`;
  const mentionNewNick = `NewMention_${prefix.slice(-5)}`;

  const postId = `${prefix}_post`;
  const commentId = `${prefix}_comment`;
  const replyId = `${prefix}_reply`;
  const ticketId = `${prefix}_ticket`;
  const ticketCommentId = `${prefix}_ticket_comment`;
  const ticketEventId = `${prefix}_ticket_event`;

  const now = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  function makeCookie(token: string) {
    return `${USER_SESSION_COOKIE}=${token}`;
  }

  async function runRequest(
    urlPath: string,
    init: {
      method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
      token?: string | null;
      body?: unknown;
      rawBody?: string;
    },
  ): Promise<{ res: Response; waitUntilPromises: Promise<unknown>[] }> {
    const headers = new Headers();
    if (init.token) {
      headers.set('Cookie', makeCookie(init.token));
    }
    let bodyStr: string | undefined;
    if (init.rawBody !== undefined) {
      headers.set('Content-Type', 'application/json');
      bodyStr = init.rawBody;
    } else if (init.body !== undefined) {
      headers.set('Content-Type', 'application/json');
      bodyStr = JSON.stringify(init.body);
    }

    const waitUntilPromises: Promise<unknown>[] = [];
    const executionCtx = {
      waitUntil(promise: Promise<unknown>) {
        waitUntilPromises.push(promise);
      },
      passThroughOnException() {},
    } as unknown as ExecutionContext;

    const res = await app.request(
      `http://localhost${urlPath}`,
      {
        method: init.method,
        headers,
        ...(bodyStr !== undefined ? { body: bodyStr } : {}),
      },
      { DB: db },
      executionCtx,
    );
    await Promise.allSettled(waitUntilPromises);
    return { res, waitUntilPromises };
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const users = [
      {
        id: postAuthorId,
        nick: `PostAuthor_${prefix.slice(-5)}`,
        tok: postAuthorToken,
      },
      {
        id: commenterId,
        nick: `Commenter_${prefix.slice(-5)}`,
        tok: commenterToken,
      },
      { id: replierId, nick: `Replier_${prefix.slice(-5)}`, tok: replierToken },
      {
        id: bystanderId,
        nick: `Bystander_${prefix.slice(-5)}`,
        tok: bystanderToken,
      },
      { id: mentionOldId, nick: mentionOldNick, tok: null },
      { id: mentionNewId, nick: mentionNewNick, tok: null },
    ];

    const stmts = [];
    for (const u of users) {
      stmts.push(
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            u.id,
            `${u.id}@test.local`,
            u.nick,
            u.nick.toLowerCase(),
            u.id,
            now,
            now,
          ),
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

    stmts.push(
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 0, 3, ?, ?)`,
        )
        .bind(postId, postAuthorId, '测试评论编辑主帖', now, now),
      db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          commentId,
          postId,
          commenterId,
          `初始评论内容 @${mentionOldNick}`,
          now,
        ),
      db
        .prepare(
          `INSERT INTO comment_mentions (target_type, target_id, post_id, mentioned_user_id, matched_text, created_at)
           VALUES ('comment', ?, ?, ?, ?, ?)`,
        )
        .bind(commentId, postId, mentionOldId, mentionOldNick, now),
      db
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          replyId,
          commentId,
          postId,
          replierId,
          commenterId,
          `初始二级回复 @${mentionOldNick}`,
          now,
        ),
      db
        .prepare(
          `INSERT INTO comment_mentions (target_type, target_id, post_id, mentioned_user_id, matched_text, created_at)
           VALUES ('reply', ?, ?, ?, ?, ?)`,
        )
        .bind(replyId, postId, mentionOldId, mentionOldNick, now),
      db
        .prepare(
          `INSERT INTO feedback_tickets (id, post_id, author_id, feedback_queue_id, content, status, status_note, created_at, updated_at)
           VALUES (?, ?, ?, '', '工单反馈内容', 'received', '', ?, ?)`,
        )
        .bind(ticketId, postId, postAuthorId, now, now),
      db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(ticketCommentId, postId, commenterId, '工单状态流转记录', now),
      db
        .prepare(
          `INSERT INTO comment_ticket_events (id, comment_id, post_id, ticket_id, from_status, to_status, created_at)
           VALUES (?, ?, ?, ?, 'received', 'in_progress', ?)`,
        )
        .bind(ticketEventId, ticketCommentId, postId, ticketId, now),
    );

    await db.batch(stmts);
  });

  after(async () => {
    const userIds = [
      postAuthorId,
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
        .prepare('DELETE FROM comment_ticket_events WHERE post_id = ?')
        .bind(postId),
      db.prepare('DELETE FROM feedback_tickets WHERE post_id = ?').bind(postId),
      db.prepare('DELETE FROM comment_mentions WHERE post_id = ?').bind(postId),
      db.prepare('DELETE FROM comment_replies WHERE post_id = ?').bind(postId),
      db.prepare('DELETE FROM comments WHERE post_id = ?').bind(postId),
      db.prepare('DELETE FROM posts WHERE id = ?').bind(postId),
      db
        .prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`)
        .bind(...userIds),
      db
        .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
        .bind(...userIds),
    ]);
    await disposeProxy();
  });

  it('rejects unauthenticated, non-author, ticket-event, missing-resource, and invalid-length edits', async () => {
    // 401 unauthenticated
    const unauthComment = await runRequest(
      `/api/posts/${postId}/comments/${commentId}`,
      { method: 'PATCH', body: { content: '未登录修改' } },
    );
    assert.equal(unauthComment.res.status, 401);

    const unauthReply = await runRequest(
      `/api/posts/${postId}/comments/${commentId}/replies/${replyId}`,
      { method: 'PATCH', body: { content: '未登录修改回复' } },
    );
    assert.equal(unauthReply.res.status, 401);

    // 404 not found
    const missingComment = await runRequest(
      `/api/posts/${postId}/comments/nonexistent_comment`,
      {
        method: 'PATCH',
        token: commenterToken,
        body: { content: '修改不存在评论' },
      },
    );
    assert.equal(missingComment.res.status, 404);

    const missingReply = await runRequest(
      `/api/posts/${postId}/comments/${commentId}/replies/nonexistent_reply`,
      {
        method: 'PATCH',
        token: replierToken,
        body: { content: '修改不存在回复' },
      },
    );
    assert.equal(missingReply.res.status, 404);

    // 403 non-author (bystander & post author)
    const bystanderComment = await runRequest(
      `/api/posts/${postId}/comments/${commentId}`,
      {
        method: 'PATCH',
        token: bystanderToken,
        body: { content: '旁观者修改' },
      },
    );
    assert.equal(bystanderComment.res.status, 403);

    const postAuthorEditComment = await runRequest(
      `/api/posts/${postId}/comments/${commentId}`,
      {
        method: 'PATCH',
        token: postAuthorToken,
        body: { content: '帖主越权修改' },
      },
    );
    assert.equal(postAuthorEditComment.res.status, 403);

    const postAuthorEditReply = await runRequest(
      `/api/posts/${postId}/comments/${commentId}/replies/${replyId}`,
      {
        method: 'PATCH',
        token: postAuthorToken,
        body: { content: '帖主越权修改回复' },
      },
    );
    assert.equal(postAuthorEditReply.res.status, 403);

    // 403 ticket-event comment even for author
    const ticketCommentEdit = await runRequest(
      `/api/posts/${postId}/comments/${ticketCommentId}`,
      {
        method: 'PATCH',
        token: commenterToken,
        body: { content: '试图修改工单记录' },
      },
    );
    assert.equal(ticketCommentEdit.res.status, 403);

    // 400 invalid content
    const emptyComment = await runRequest(
      `/api/posts/${postId}/comments/${commentId}`,
      {
        method: 'PATCH',
        token: commenterToken,
        body: { content: '   \n\t  ' },
      },
    );
    assert.equal(emptyComment.res.status, 400);

    const tooLongComment = await runRequest(
      `/api/posts/${postId}/comments/${commentId}`,
      {
        method: 'PATCH',
        token: commenterToken,
        body: { content: '字'.repeat(1001) },
      },
    );
    assert.equal(tooLongComment.res.status, 400);

    const tooLongReply = await runRequest(
      `/api/posts/${postId}/comments/${commentId}/replies/${replyId}`,
      {
        method: 'PATCH',
        token: replierToken,
        body: { content: '回'.repeat(1001) },
      },
    );
    assert.equal(tooLongReply.res.status, 400);

    const badJson = await runRequest(
      `/api/posts/${postId}/comments/${commentId}`,
      { method: 'PATCH', token: commenterToken, rawBody: '[1,2,3]' },
    );
    assert.equal(badJson.res.status, 400);
  });

  it('returns 200 without setting edited_at or notifying when trimmed content is unchanged', async () => {
    const noopComment = await runRequest(
      `/api/posts/${postId}/comments/${commentId}`,
      {
        method: 'PATCH',
        token: commenterToken,
        body: { content: `  初始评论内容 @${mentionOldNick}  ` },
      },
    );
    assert.equal(noopComment.res.status, 200);
    const noopJson = (await noopComment.res.json()) as {
      ok: boolean;
      comment: {
        content: string;
        editedAt: string | null;
        mentions: Array<{ userId: string }>;
      };
    };
    assert.equal(noopJson.ok, true);
    assert.equal(noopJson.comment.editedAt, null);
    assert.equal(noopJson.comment.mentions.length, 1);
    assert.equal(noopJson.comment.mentions[0]?.userId, mentionOldId);

    const notifCount = await db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM notifications WHERE post_id = ? AND type = 'mention'",
      )
      .bind(postId)
      .first<{ cnt: number }>();
    assert.equal(Number(notifCount?.cnt ?? 0), 0);
  });

  it('edits top-level comment, updates mentions, notifies only newly added mentions, and preserves replies and counts', async () => {
    const nextContent = `修订后的评论内容 @${mentionOldNick} @${mentionNewNick}`;
    const { res } = await runRequest(
      `/api/posts/${postId}/comments/${commentId}`,
      {
        method: 'PATCH',
        token: commenterToken,
        body: { content: nextContent },
      },
    );
    assert.equal(res.status, 200);
    const json = (await res.json()) as {
      ok: boolean;
      comment: {
        id: string;
        content: string;
        editedAt: string | null;
        createdAt: string;
        mentions: Array<{ userId: string }>;
      };
    };
    assert.equal(json.ok, true);
    assert.equal(json.comment.content, nextContent);
    assert.ok(json.comment.editedAt, 'editedAt should be set');
    assert.ok(
      Date.parse(json.comment.editedAt) > Date.parse(json.comment.createdAt),
      'editedAt should be after createdAt',
    );
    assert.deepEqual(
      json.comment.mentions.map((m) => m.userId).sort(),
      [mentionNewId, mentionOldId].sort(),
    );

    // Only mentionNewId should receive a mention notification (mentionOldId already existed)
    const notifRows = await db
      .prepare(
        `SELECT recipient_id, actor_id, type, comment_id
         FROM notifications
         WHERE post_id = ? AND type = 'mention'`,
      )
      .bind(postId)
      .all<{
        recipient_id: string;
        actor_id: string;
        type: string;
        comment_id: string | null;
      }>();
    assert.equal(notifRows.results.length, 1);
    assert.equal(notifRows.results[0]?.recipient_id, mentionNewId);
    assert.equal(notifRows.results[0]?.actor_id, commenterId);
    assert.equal(notifRows.results[0]?.comment_id, commentId);

    // Subsequent edit removing old mention updates comment_mentions cleanly
    const secondContent = `再次修订仅保留 @${mentionNewNick}`;
    const secondEdit = await runRequest(
      `/api/posts/${postId}/comments/${commentId}`,
      {
        method: 'PATCH',
        token: commenterToken,
        body: { content: secondContent },
      },
    );
    assert.equal(secondEdit.res.status, 200);
    const secondJson = (await secondEdit.res.json()) as {
      comment: {
        content: string;
        editedAt: string;
        mentions: Array<{ userId: string }>;
      };
    };
    assert.deepEqual(
      secondJson.comment.mentions.map((m) => m.userId),
      [mentionNewId],
    );

    // Verify GET /api/posts/:id returns editedAt, preserves reply, and keeps commentsCount unchanged
    const detail = await runRequest(`/api/posts/${postId}`, {
      method: 'GET',
      token: commenterToken,
    });
    assert.equal(detail.res.status, 200);
    const detailJson = (await detail.res.json()) as {
      post: { commentsCount: number };
      comments: Array<{
        id: string;
        content: string;
        editedAt: string | null;
        replies: Array<{ id: string; editedAt: string | null }>;
      }>;
    };
    assert.equal(detailJson.post.commentsCount, 3);
    const updatedComment = detailJson.comments.find(
      (cm) => cm.id === commentId,
    );
    assert.ok(updatedComment);
    assert.equal(updatedComment.content, secondContent);
    assert.equal(updatedComment.editedAt, secondJson.comment.editedAt);
    assert.equal(updatedComment.replies.length, 1);
    assert.equal(updatedComment.replies[0]?.id, replyId);
    assert.equal(updatedComment.replies[0]?.editedAt, null);

    // Verify comment context endpoint also returns editedAt
    const ctxRes = await runRequest(
      `/api/posts/${postId}/comments/${commentId}/context`,
      { method: 'GET', token: commenterToken },
    );
    assert.equal(ctxRes.res.status, 200);
    const ctxJson = (await ctxRes.res.json()) as {
      comment: { id: string; editedAt: string | null };
    };
    assert.equal(ctxJson.comment.editedAt, secondJson.comment.editedAt);
  });

  it('edits second-level reply, updates mentions & incremental notifications, and persists editedAt', async () => {
    // Clear previous mention notifications to isolate reply edit notifications
    await db
      .prepare(
        "DELETE FROM notifications WHERE post_id = ? AND type = 'mention'",
      )
      .bind(postId)
      .run();

    // No-op first
    const noopReply = await runRequest(
      `/api/posts/${postId}/comments/${commentId}/replies/${replyId}`,
      {
        method: 'PATCH',
        token: replierToken,
        body: { content: `  初始二级回复 @${mentionOldNick}  ` },
      },
    );
    assert.equal(noopReply.res.status, 200);
    const noopJson = (await noopReply.res.json()) as {
      reply: { editedAt: string | null };
    };
    assert.equal(noopJson.reply.editedAt, null);

    // Real edit adding @mentionNewNick
    const nextReplyContent = `修订后的二级回复 @${mentionOldNick} @${mentionNewNick}`;
    const { res } = await runRequest(
      `/api/posts/${postId}/comments/${commentId}/replies/${replyId}`,
      {
        method: 'PATCH',
        token: replierToken,
        body: { content: nextReplyContent },
      },
    );
    assert.equal(res.status, 200);
    const json = (await res.json()) as {
      ok: boolean;
      reply: {
        id: string;
        commentId: string;
        content: string;
        editedAt: string | null;
        createdAt: string;
        mentions: Array<{ userId: string }>;
      };
    };
    assert.equal(json.ok, true);
    assert.equal(json.reply.content, nextReplyContent);
    assert.ok(json.reply.editedAt);
    assert.ok(
      Date.parse(json.reply.editedAt) > Date.parse(json.reply.createdAt),
    );
    assert.deepEqual(
      json.reply.mentions.map((m) => m.userId).sort(),
      [mentionNewId, mentionOldId].sort(),
    );

    // Only mentionNewId notified
    const notifRows = await db
      .prepare(
        `SELECT recipient_id, actor_id, comment_id
         FROM notifications
         WHERE post_id = ? AND type = 'mention'`,
      )
      .bind(postId)
      .all<{
        recipient_id: string;
        actor_id: string;
        comment_id: string | null;
      }>();
    assert.equal(notifRows.results.length, 1);
    assert.equal(notifRows.results[0]?.recipient_id, mentionNewId);
    assert.equal(notifRows.results[0]?.actor_id, replierId);
    assert.equal(notifRows.results[0]?.comment_id, commentId);

    // Verify GET /api/posts/:id/comments returns reply editedAt
    const commentsRes = await runRequest(`/api/posts/${postId}/comments`, {
      method: 'GET',
      token: replierToken,
    });
    assert.equal(commentsRes.res.status, 200);
    const commentsJson = (await commentsRes.res.json()) as {
      comments: Array<{
        id: string;
        replies: Array<{
          id: string;
          content: string;
          editedAt: string | null;
        }>;
      }>;
    };
    const parent = commentsJson.comments.find((cm) => cm.id === commentId);
    const updatedReply = parent?.replies.find((rp) => rp.id === replyId);
    assert.ok(updatedReply);
    assert.equal(updatedReply.content, nextReplyContent);
    assert.equal(updatedReply.editedAt, json.reply.editedAt);
  });
});
