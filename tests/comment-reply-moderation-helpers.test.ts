import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { MAX_HIDDEN_REPLIES_PER_POST } from '../shared/comments';
import { ensureAdminConfig } from '../src/lib/admin-config';
import { ADMIN_SESSION_COOKIE, USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);

describe('Comment & reply moderation routes (shared helpers regression suite)', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let db: D1Database;
  let prevAdminIsDefault: number | null = null;

  const runId = `crm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const postAuthorId = `${runId}_post_author`;
  const commenterId = `${runId}_commenter`;
  const replierId = `${runId}_replier`;
  const outsiderId = `${runId}_outsider`;

  const postAuthorToken = `${runId}_tok_post_author`;
  const commenterToken = `${runId}_tok_commenter`;
  const replierToken = `${runId}_tok_replier`;
  const outsiderToken = `${runId}_tok_outsider`;
  const adminToken = `${runId}_tok_admin`;

  const postAuthorCookie = `${USER_SESSION_COOKIE}=${postAuthorToken}`;
  const commenterCookie = `${USER_SESSION_COOKIE}=${commenterToken}`;
  const replierCookie = `${USER_SESSION_COOKIE}=${replierToken}`;
  const outsiderCookie = `${USER_SESSION_COOKIE}=${outsiderToken}`;
  const adminCookie = `${ADMIN_SESSION_COOKIE}=${adminToken}`;

  const postId = `${runId}_post`;
  const capPostId = `${runId}_cap_post`;
  const ticketId = `${runId}_ticket`;
  const ticketCommentId = `${runId}_c_ticket`;
  const ticketEventId = `${runId}_te_1`;
  const commentId = `${runId}_c1`;
  const reply1Id = `${runId}_r1`;
  const reply2Id = `${runId}_r2`;
  const capCommentIds: string[] = [];
  const capExtraReplyId = `${runId}_cap_r_extra`;

  const userIds = [postAuthorId, commenterId, replierId, outsiderId];

  async function req(
    urlPath: string,
    method: 'POST' | 'DELETE',
    cookie: string | null = null,
  ) {
    const headers = new Headers();
    if (cookie) {
      headers.set('Cookie', cookie);
    }
    return app.request(
      `http://localhost${urlPath}`,
      { method, headers },
      { DB: db },
    );
  }

  before(async () => {
    proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: {
        path: path.resolve(process.cwd(), '.wrangler/state/v3'),
      },
    });
    db = proxy.env.DB;

    const existingAdminCfg = await db
      .prepare('SELECT is_default_password FROM admin_config WHERE id = 1')
      .first<{ is_default_password: number }>();
    prevAdminIsDefault = existingAdminCfg?.is_default_password ?? null;

    await ensureAdminConfig(db, 'test-admin-password-1234');
    await db
      .prepare('UPDATE admin_config SET is_default_password = 0 WHERE id = 1')
      .run();

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
    const [
      postAuthorHash,
      commenterHash,
      replierHash,
      outsiderHash,
      adminHash,
    ] = await Promise.all([
      sha256Hex(postAuthorToken),
      sha256Hex(commenterToken),
      sha256Hex(replierToken),
      sha256Hex(outsiderToken),
      sha256Hex(adminToken),
    ]);

    const statements: D1PreparedStatement[] = [
      ...userIds.map((uid, idx) =>
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            uid,
            `${uid}@example.com`,
            `User_${idx}_${runId}`,
            `user_${idx}_${runId}`.toLowerCase(),
            uid,
            now,
            now,
          ),
      ),
      db
        .prepare(
          `INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at, last_active_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          `${runId}_s_author`,
          postAuthorHash,
          postAuthorId,
          now,
          expiresAt,
          now,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at, last_active_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          `${runId}_s_commenter`,
          commenterHash,
          commenterId,
          now,
          expiresAt,
          now,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at, last_active_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          `${runId}_s_replier`,
          replierHash,
          replierId,
          now,
          expiresAt,
          now,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at, last_active_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          `${runId}_s_outsider`,
          outsiderHash,
          outsiderId,
          now,
          expiresAt,
          now,
        ),
      db
        .prepare(
          `INSERT INTO admin_sessions (id, token_hash, created_at, expires_at)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(`${runId}_s_admin`, adminHash, now, expiresAt),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '[]', 0, 4, ?, ?)`,
        )
        .bind(postId, postAuthorId, 'Moderation helper test post', now, now),
      db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(commentId, postId, commenterId, 'Normal comment', now),
      db
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(reply1Id, commentId, postId, replierId, 'Reply one content', now),
      db
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(reply2Id, commentId, postId, replierId, 'Reply two content', now),
      db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          ticketCommentId,
          postId,
          commenterId,
          'Official ticket reply',
          now,
        ),
      db
        .prepare(
          `INSERT INTO feedback_tickets (id, post_id, author_id, feedback_queue_id, content, status, status_note, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'confirmed', 'ok', ?, ?)`,
        )
        .bind(
          ticketId,
          postId,
          postAuthorId,
          `${runId}_fq_1`,
          'Ticket content',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO comment_ticket_events (id, comment_id, ticket_id, post_id, from_status, to_status, created_at)
           VALUES (?, ?, ?, ?, 'pending', 'confirmed', ?)`,
        )
        .bind(ticketEventId, ticketCommentId, ticketId, postId, now),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '[]', 0, ?, ?, ?)`,
        )
        .bind(
          capPostId,
          postAuthorId,
          'Cap test post',
          MAX_HIDDEN_REPLIES_PER_POST + 2,
          now,
          now,
        ),
    ];

    for (let i = 0; i <= MAX_HIDDEN_REPLIES_PER_POST; i += 1) {
      const cid = `${runId}_cap_c_${i}`;
      capCommentIds.push(cid);
      const isHidden = i < MAX_HIDDEN_REPLIES_PER_POST ? 1 : 0;
      statements.push(
        db
          .prepare(
            `INSERT INTO comments (id, post_id, author_id, content, hidden_by_author, hidden_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            cid,
            capPostId,
            commenterId,
            `Cap comment ${i}`,
            isHidden,
            isHidden ? '2026-01-01T00:00:00.000Z' : null,
            now,
          ),
      );
    }

    statements.push(
      db
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, content, hidden_by_author, hidden_at, created_at)
           VALUES (?, ?, ?, ?, ?, 0, NULL, ?)`,
        )
        .bind(
          capExtraReplyId,
          capCommentIds[0],
          capPostId,
          replierId,
          'Extra unhidden reply on capped post',
          now,
        ),
    );

    await db.batch(statements);
  });

  after(async () => {
    try {
      const adminHash = await sha256Hex(adminToken);
      const cleanup: D1PreparedStatement[] = [
        db
          .prepare('DELETE FROM comment_ticket_events WHERE id = ?')
          .bind(ticketEventId),
        db.prepare('DELETE FROM feedback_tickets WHERE id = ?').bind(ticketId),
        db
          .prepare('DELETE FROM comment_replies WHERE post_id IN (?, ?)')
          .bind(postId, capPostId),
        db
          .prepare('DELETE FROM comments WHERE post_id IN (?, ?)')
          .bind(postId, capPostId),
        db
          .prepare('DELETE FROM posts WHERE id IN (?, ?)')
          .bind(postId, capPostId),
        db
          .prepare('DELETE FROM admin_sessions WHERE token_hash = ?')
          .bind(adminHash),
        ...userIds.map((uid) =>
          db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid),
        ),
        ...userIds.map((uid) =>
          db.prepare('DELETE FROM users WHERE id = ?').bind(uid),
        ),
      ];
      if (prevAdminIsDefault !== null) {
        cleanup.push(
          db
            .prepare(
              'UPDATE admin_config SET is_default_password = ? WHERE id = 1',
            )
            .bind(prevAdminIsDefault),
        );
      }
      await db.batch(cleanup);
    } finally {
      await proxy.dispose();
    }
  });

  it('returns 401 for unauthenticated requests and 404 for missing targets across all 6 routes', async () => {
    const routes: Array<{
      path: string;
      method: 'POST' | 'DELETE';
      notFoundMsg: string;
    }> = [
      {
        path: `/api/posts/${postId}/comments/${commentId}/hide`,
        method: 'POST',
        notFoundMsg: '帖子或评论不存在',
      },
      {
        path: `/api/posts/${postId}/comments/${commentId}/hide`,
        method: 'DELETE',
        notFoundMsg: '帖子或评论不存在',
      },
      {
        path: `/api/posts/${postId}/comments/${commentId}/replies/${reply1Id}/hide`,
        method: 'POST',
        notFoundMsg: '帖子或回复不存在',
      },
      {
        path: `/api/posts/${postId}/comments/${commentId}/replies/${reply1Id}/hide`,
        method: 'DELETE',
        notFoundMsg: '帖子或回复不存在',
      },
      {
        path: `/api/posts/${postId}/comments/${commentId}`,
        method: 'DELETE',
        notFoundMsg: '帖子或评论不存在',
      },
      {
        path: `/api/posts/${postId}/comments/${commentId}/replies/${reply1Id}`,
        method: 'DELETE',
        notFoundMsg: '帖子或回复不存在',
      },
    ];

    for (const route of routes) {
      const unauth = await req(route.path, route.method, null);
      assert.equal(unauth.status, 401);
      assert.deepEqual(await unauth.json(), { error: '请先登录' });

      const missingPath = route.path
        .replace(commentId, 'nonexistent_comment')
        .replace(reply1Id, 'nonexistent_reply');
      const notFound = await req(missingPath, route.method, postAuthorCookie);
      assert.equal(notFound.status, 404);
      assert.deepEqual(await notFound.json(), { error: route.notFoundMsg });
    }
  });

  it('preserves exact check ordering for official ticket-event comments on hide vs delete', async () => {
    // POST hide: checks post author/admin BEFORE ticketEvent
    const outsiderHideTicket = await req(
      `/api/posts/${postId}/comments/${ticketCommentId}/hide`,
      'POST',
      outsiderCookie,
    );
    assert.equal(outsiderHideTicket.status, 403);
    assert.deepEqual(await outsiderHideTicket.json(), {
      error: '仅帖子作者或管理员可隐藏评论',
    });

    const authorHideTicket = await req(
      `/api/posts/${postId}/comments/${ticketCommentId}/hide`,
      'POST',
      postAuthorCookie,
    );
    assert.equal(authorHideTicket.status, 403);
    assert.deepEqual(await authorHideTicket.json(), {
      error: '该评论关联了官方工单状态记录，仅管理员可隐藏',
    });

    const adminHideTicket = await req(
      `/api/posts/${postId}/comments/${ticketCommentId}/hide`,
      'POST',
      adminCookie,
    );
    assert.equal(adminHideTicket.status, 200);
    const adminHideBody = (await adminHideTicket.json()) as {
      ok: boolean;
      commentId: string;
      hiddenByAuthor: boolean;
      hiddenAt: string;
    };
    assert.equal(adminHideBody.ok, true);
    assert.equal(adminHideBody.commentId, ticketCommentId);
    assert.equal(adminHideBody.hiddenByAuthor, true);
    assert.ok(typeof adminHideBody.hiddenAt === 'string');

    // DELETE comment: checks ticketEvent BEFORE delete permission
    const outsiderDeleteTicket = await req(
      `/api/posts/${postId}/comments/${ticketCommentId}`,
      'DELETE',
      outsiderCookie,
    );
    assert.equal(outsiderDeleteTicket.status, 403);
    assert.deepEqual(await outsiderDeleteTicket.json(), {
      error: '该评论关联了官方工单状态记录，仅管理员可删除',
    });

    const authorDeleteTicket = await req(
      `/api/posts/${postId}/comments/${ticketCommentId}`,
      'DELETE',
      postAuthorCookie,
    );
    assert.equal(authorDeleteTicket.status, 403);
    assert.deepEqual(await authorDeleteTicket.json(), {
      error: '该评论关联了官方工单状态记录，仅管理员可删除',
    });

    const adminDeleteTicket = await req(
      `/api/posts/${postId}/comments/${ticketCommentId}`,
      'DELETE',
      adminCookie,
    );
    assert.equal(adminDeleteTicket.status, 200);
    const adminDeleteBody = (await adminDeleteTicket.json()) as {
      ok: boolean;
      deletedCommentId: string;
      deletedCount: number;
    };
    assert.equal(adminDeleteBody.ok, true);
    assert.equal(adminDeleteBody.deletedCommentId, ticketCommentId);
    assert.equal(adminDeleteBody.deletedCount, 1);
  });

  it('enforces idempotent hide before cap check, cap limit 400, and unhide permissions/responses', async () => {
    // Re-hiding an already-hidden comment on a capped post returns 200 idempotently
    const idempotentRes = await req(
      `/api/posts/${capPostId}/comments/${capCommentIds[0]}/hide`,
      'POST',
      postAuthorCookie,
    );
    assert.equal(idempotentRes.status, 200);
    assert.deepEqual(await idempotentRes.json(), {
      ok: true,
      commentId: capCommentIds[0],
      hiddenByAuthor: true,
      hiddenAt: '2026-01-01T00:00:00.000Z',
    });

    // Hiding a new comment or reply on a capped post returns 400
    const capCommentRes = await req(
      `/api/posts/${capPostId}/comments/${capCommentIds[MAX_HIDDEN_REPLIES_PER_POST]}/hide`,
      'POST',
      postAuthorCookie,
    );
    assert.equal(capCommentRes.status, 400);
    assert.deepEqual(await capCommentRes.json(), {
      error: `单篇帖子最多可隐藏 ${MAX_HIDDEN_REPLIES_PER_POST} 条评论或回复`,
    });

    const capReplyRes = await req(
      `/api/posts/${capPostId}/comments/${capCommentIds[0]}/replies/${capExtraReplyId}/hide`,
      'POST',
      postAuthorCookie,
    );
    assert.equal(capReplyRes.status, 400);
    assert.deepEqual(await capReplyRes.json(), {
      error: `单篇帖子最多可隐藏 ${MAX_HIDDEN_REPLIES_PER_POST} 条评论或回复`,
    });

    // Reply hide/unhide permissions and exact JSON shapes
    const outsiderHideReply = await req(
      `/api/posts/${postId}/comments/${commentId}/replies/${reply1Id}/hide`,
      'POST',
      outsiderCookie,
    );
    assert.equal(outsiderHideReply.status, 403);
    assert.deepEqual(await outsiderHideReply.json(), {
      error: '仅帖子作者或管理员可隐藏回复',
    });

    const hideReply = await req(
      `/api/posts/${postId}/comments/${commentId}/replies/${reply1Id}/hide`,
      'POST',
      postAuthorCookie,
    );
    assert.equal(hideReply.status, 200);
    const hideReplyBody = (await hideReply.json()) as {
      ok: boolean;
      commentId: string;
      replyId: string;
      hiddenByAuthor: boolean;
      hiddenAt: string;
    };
    assert.equal(hideReplyBody.ok, true);
    assert.equal(hideReplyBody.commentId, commentId);
    assert.equal(hideReplyBody.replyId, reply1Id);
    assert.equal(hideReplyBody.hiddenByAuthor, true);

    const outsiderUnhideComment = await req(
      `/api/posts/${postId}/comments/${commentId}/hide`,
      'DELETE',
      outsiderCookie,
    );
    assert.equal(outsiderUnhideComment.status, 403);
    assert.deepEqual(await outsiderUnhideComment.json(), {
      error: '仅帖子作者或管理员可取消隐藏评论',
    });

    const outsiderUnhideReply = await req(
      `/api/posts/${postId}/comments/${commentId}/replies/${reply1Id}/hide`,
      'DELETE',
      outsiderCookie,
    );
    assert.equal(outsiderUnhideReply.status, 403);
    assert.deepEqual(await outsiderUnhideReply.json(), {
      error: '仅帖子作者或管理员可取消隐藏回复',
    });

    const unhideReply = await req(
      `/api/posts/${postId}/comments/${commentId}/replies/${reply1Id}/hide`,
      'DELETE',
      postAuthorCookie,
    );
    assert.equal(unhideReply.status, 200);
    assert.deepEqual(await unhideReply.json(), {
      ok: true,
      commentId,
      replyId: reply1Id,
      hiddenByAuthor: false,
      hiddenAt: null,
    });
  });

  it('enforces delete permissions and cascade deletion responses for replies and comments', async () => {
    const outsiderDelReply = await req(
      `/api/posts/${postId}/comments/${commentId}/replies/${reply1Id}`,
      'DELETE',
      outsiderCookie,
    );
    assert.equal(outsiderDelReply.status, 403);
    assert.deepEqual(await outsiderDelReply.json(), {
      error: '无权删除该回复',
    });

    const replierDelReply = await req(
      `/api/posts/${postId}/comments/${commentId}/replies/${reply1Id}`,
      'DELETE',
      replierCookie,
    );
    assert.equal(replierDelReply.status, 200);
    const replierDelBody = (await replierDelReply.json()) as {
      ok: boolean;
      deletedCount: number;
      deletedReplyId: string;
      commentId: string;
      commentsCount: number;
    };
    assert.equal(replierDelBody.ok, true);
    assert.equal(replierDelBody.deletedCount, 1);
    assert.equal(replierDelBody.deletedReplyId, reply1Id);
    assert.equal(replierDelBody.commentId, commentId);
    assert.equal(replierDelBody.commentsCount, 2);

    const outsiderDelComment = await req(
      `/api/posts/${postId}/comments/${commentId}`,
      'DELETE',
      outsiderCookie,
    );
    assert.equal(outsiderDelComment.status, 403);
    assert.deepEqual(await outsiderDelComment.json(), {
      error: '无权删除该评论',
    });

    const commenterDelComment = await req(
      `/api/posts/${postId}/comments/${commentId}`,
      'DELETE',
      commenterCookie,
    );
    assert.equal(commenterDelComment.status, 200);
    const commenterDelBody = (await commenterDelComment.json()) as {
      ok: boolean;
      deletedCount: number;
      deletedCommentId: string;
      deletedRepliesCount: number;
      commentsCount: number;
    };
    assert.equal(commenterDelBody.ok, true);
    assert.equal(commenterDelBody.deletedCount, 2);
    assert.equal(commenterDelBody.deletedCommentId, commentId);
    assert.equal(commenterDelBody.deletedRepliesCount, 1);
    assert.equal(commenterDelBody.commentsCount, 0);
  });
});
