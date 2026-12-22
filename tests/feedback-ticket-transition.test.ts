import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { sha256Hex } from '../src/lib/crypto';
import { replyAndTransitionFeedbackTicket } from '../src/lib/feedback-tickets';
import {
  getOfficialFeedbackAuthor,
  OFFICIAL_FEEDBACK_AUTHOR,
  OFFICIAL_FEEDBACK_BADGE,
  OFFICIAL_FEEDBACK_HANDLE,
  OFFICIAL_FEEDBACK_NICKNAME,
  OFFICIAL_FEEDBACK_USER_ID,
} from '../src/lib/official';
import { adminRoutes } from '../src/routes/admin';
import { postRoutes } from '../src/routes/posts';
import { signalsRoutes } from '../src/routes/signals';
import type { AppEnv, Bindings } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/admin', adminRoutes);
app.route('/api/posts', postRoutes);
app.route('/api', signalsRoutes);

describe('shared official feedback author definition', () => {
  it('exports consistent official author fields including empty avatarUrl', () => {
    assert.deepEqual(OFFICIAL_FEEDBACK_AUTHOR, {
      id: OFFICIAL_FEEDBACK_USER_ID,
      nickname: OFFICIAL_FEEDBACK_NICKNAME,
      avatarSeed: OFFICIAL_FEEDBACK_HANDLE,
      avatarUrl: '',
      isOfficial: true,
      officialBadge: OFFICIAL_FEEDBACK_BADGE,
    });
    assert.equal(Object.isFrozen(OFFICIAL_FEEDBACK_AUTHOR), true);

    const copy = getOfficialFeedbackAuthor();
    assert.deepEqual(copy, OFFICIAL_FEEDBACK_AUTHOR);
    copy.avatarUrl = 'https://example.com/mutated.png';
    assert.equal(OFFICIAL_FEEDBACK_AUTHOR.avatarUrl, '');
  });
});

describe('replyAndTransitionFeedbackTicket and route integration', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy>>;
  let db: D1Database;

  const prefix = `ft_test_${Date.now()}`;
  const authorUserId = `${prefix}_author`;
  const userSessionToken = `${prefix}_user_session_token_123456`;
  const adminSessionToken = `${prefix}_admin_session_token_123456`;
  const ingestToken = `${prefix}_ingest_secret_token`;

  const helperPostId = `${prefix}_post_helper`;
  const helperTicketId = `${prefix}_ticket_helper`;
  const helperQueueId = `${prefix}_queue_helper`;

  const routesPostId = `${prefix}_post_routes`;
  const routesTicketId = `${prefix}_ticket_routes`;
  const routesQueueId = `${prefix}_queue_routes`;

  function makeEnv(): Bindings {
    return {
      DB: db,
      ASSETS: {
        fetch: async () => new Response('Not Found', { status: 404 }),
      } as unknown as Bindings['ASSETS'],
      AUTODEV_INGEST_TOKEN: ingestToken,
    };
  }

  before(async () => {
    proxy = await getPlatformProxy({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: {
        path: path.resolve(process.cwd(), '.wrangler/state/v3'),
      },
    });
    db = (proxy.env as { DB: D1Database }).DB;

    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 3600_000).toISOString();
    const userTokenHash = await sha256Hex(userSessionToken);
    const adminTokenHash = await sha256Hex(adminSessionToken);

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          authorUserId,
          `${authorUserId}@example.com`,
          '反馈测试用户',
          'seed_ft',
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(userTokenHash, authorUserId, expiresAt, nowIso),
      db
        .prepare(
          `INSERT INTO admin_sessions (token_hash, expires_at, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(adminTokenHash, expiresAt, nowIso),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', 0, 0, ?, ?)`,
        )
        .bind(
          helperPostId,
          authorUserId,
          '@官方反馈 测试辅助函数工单',
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO feedback_tickets (id, post_id, author_id, feedback_queue_id, content, status, status_note, updated_by_admin, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'pending', '', 0, ?, ?)`,
        )
        .bind(
          helperTicketId,
          helperPostId,
          authorUserId,
          helperQueueId,
          '测试辅助函数工单',
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', 0, 0, ?, ?)`,
        )
        .bind(
          routesPostId,
          authorUserId,
          '@官方反馈 测试三路由一致性',
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO feedback_tickets (id, post_id, author_id, feedback_queue_id, content, status, status_note, updated_by_admin, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'pending', '', 0, ?, ?)`,
        )
        .bind(
          routesTicketId,
          routesPostId,
          authorUserId,
          routesQueueId,
          '测试三路由一致性',
          nowIso,
          nowIso,
        ),
    ]);
  });

  after(async () => {
    const postIds = [helperPostId, routesPostId];
    const placeholders = postIds.map(() => '?').join(', ');
    await db.batch([
      db
        .prepare(`DELETE FROM notifications WHERE post_id IN (${placeholders})`)
        .bind(...postIds),
      db
        .prepare(
          `DELETE FROM comment_ticket_events WHERE post_id IN (${placeholders})`,
        )
        .bind(...postIds),
      db
        .prepare(
          `DELETE FROM comment_mentions WHERE post_id IN (${placeholders})`,
        )
        .bind(...postIds),
      db
        .prepare(`DELETE FROM comments WHERE post_id IN (${placeholders})`)
        .bind(...postIds),
      db
        .prepare(
          `DELETE FROM feedback_tickets WHERE post_id IN (${placeholders})`,
        )
        .bind(...postIds),
      db
        .prepare(`DELETE FROM posts WHERE id IN (${placeholders})`)
        .bind(...postIds),
      db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(authorUserId),
      db
        .prepare('DELETE FROM admin_sessions WHERE token_hash = ?')
        .bind(await sha256Hex(adminSessionToken)),
      db.prepare('DELETE FROM users WHERE id = ?').bind(authorUserId),
    ]);
    await proxy.dispose();
  });

  it('transitions ticket and records actor_type=admin and actor_type=autodev', async () => {
    const env = makeEnv();
    const createdAt = new Date().toISOString();

    const adminResult = await replyAndTransitionFeedbackTicket(env, {
      ticket: {
        id: helperTicketId,
        post_id: helperPostId,
        feedback_queue_id: helperQueueId,
        status: 'pending',
        created_at: createdAt,
      },
      postAuthorId: authorUserId,
      content: '管理员已确认此反馈',
      toStatus: 'confirmed',
      actorType: 'admin',
      author: getOfficialFeedbackAuthor(),
    });

    assert.equal(adminResult.fromStatus, 'pending');
    assert.equal(adminResult.toStatus, 'confirmed');
    assert.equal(adminResult.author.avatarUrl, '');
    assert.equal(adminResult.ticket.status, 'confirmed');
    assert.equal(adminResult.ticket.statusLabel, '已确认');
    assert.equal(
      adminResult.notificationPreview,
      '[工单已确认] 管理员已确认此反馈',
    );

    const adminEvent = await db
      .prepare(
        'SELECT actor_type, from_status, to_status FROM comment_ticket_events WHERE comment_id = ?',
      )
      .bind(adminResult.commentId)
      .first<{ actor_type: string; from_status: string; to_status: string }>();
    assert.deepEqual(adminEvent, {
      actor_type: 'admin',
      from_status: 'pending',
      to_status: 'confirmed',
    });

    const adminNotif = await db
      .prepare(
        'SELECT recipient_id, actor_id, content_preview FROM notifications WHERE comment_id = ?',
      )
      .bind(adminResult.commentId)
      .first<{
        recipient_id: string;
        actor_id: string;
        content_preview: string;
      }>();
    assert.deepEqual(adminNotif, {
      recipient_id: authorUserId,
      actor_id: OFFICIAL_FEEDBACK_USER_ID,
      content_preview: '[工单已确认] 管理员已确认此反馈',
    });

    const autodevResult = await replyAndTransitionFeedbackTicket(env, {
      ticket: {
        id: helperTicketId,
        post_id: helperPostId,
        feedback_queue_id: helperQueueId,
        status: 'confirmed',
        created_at: createdAt,
      },
      postAuthorId: authorUserId,
      content: 'AutoDev 正在修复中',
      toStatus: 'in_progress',
      actorType: 'autodev',
      author: getOfficialFeedbackAuthor(),
    });

    assert.equal(autodevResult.fromStatus, 'confirmed');
    assert.equal(autodevResult.toStatus, 'in_progress');
    assert.equal(autodevResult.author.avatarUrl, '');
    assert.equal(autodevResult.ticket.status, 'in_progress');

    const autodevEvent = await db
      .prepare(
        'SELECT actor_type, from_status, to_status FROM comment_ticket_events WHERE comment_id = ?',
      )
      .bind(autodevResult.commentId)
      .first<{ actor_type: string; from_status: string; to_status: string }>();
    assert.deepEqual(autodevEvent, {
      actor_type: 'autodev',
      from_status: 'confirmed',
      to_status: 'in_progress',
    });

    const postRow = await db
      .prepare('SELECT comments_count FROM posts WHERE id = ?')
      .bind(helperPostId)
      .first<{ comments_count: number }>();
    assert.equal(Number(postRow?.comments_count), 2);

    const ticketRow = await db
      .prepare(
        'SELECT status, status_note, last_reply_comment_id, updated_by_admin FROM feedback_tickets WHERE id = ?',
      )
      .bind(helperTicketId)
      .first<{
        status: string;
        status_note: string;
        last_reply_comment_id: string;
        updated_by_admin: number;
      }>();
    assert.deepEqual(ticketRow, {
      status: 'in_progress',
      status_note: 'AutoDev 正在修复中',
      last_reply_comment_id: autodevResult.commentId,
      updated_by_admin: 1,
    });
  });

  it('keeps admin, posts, and signals routes consistent including avatarUrl and deduplication', async () => {
    const env = makeEnv();

    // 1. Admin route: POST /api/admin/feedback-tickets/:id/reply
    const adminRes = await app.fetch(
      new Request(
        `http://localhost/api/admin/feedback-tickets/${routesTicketId}/reply`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `admin_session=${adminSessionToken}`,
          },
          body: JSON.stringify({
            status: 'confirmed',
            content: '后台已确认该反馈',
          }),
        },
      ),
      env,
    );
    assert.equal(adminRes.status, 201);
    const adminBody = (await adminRes.json()) as {
      ok: boolean;
      ticket: { status: string };
      comment: { id: string; author: Record<string, unknown> };
    };
    assert.equal(adminBody.ok, true);
    assert.equal(adminBody.ticket.status, 'confirmed');
    assert.deepEqual(adminBody.comment.author, OFFICIAL_FEEDBACK_AUTHOR);

    // 2. Posts route with ticketStatus: POST /api/posts/:id/comments
    const postTicketRes = await app.fetch(
      new Request(`http://localhost/api/posts/${routesPostId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `admin_session=${adminSessionToken}`,
        },
        body: JSON.stringify({
          content: '帖子页更新为处理中',
          ticketStatus: 'in_progress',
          asOfficial: true,
        }),
      }),
      env,
    );
    assert.equal(postTicketRes.status, 201);
    const postTicketBody = (await postTicketRes.json()) as {
      ok: boolean;
      feedbackTicket: { status: string };
      comment: { id: string; author: Record<string, unknown> };
    };
    assert.equal(postTicketBody.ok, true);
    assert.equal(postTicketBody.feedbackTicket.status, 'in_progress');
    assert.deepEqual(postTicketBody.comment.author, OFFICIAL_FEEDBACK_AUTHOR);

    // 3. Posts route without ticketStatus (non-ticket comment preserved)
    const normalCommentRes = await app.fetch(
      new Request(`http://localhost/api/posts/${routesPostId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `session_token=${userSessionToken}`,
        },
        body: JSON.stringify({
          content: '普通用户跟帖评论',
        }),
      }),
      env,
    );
    assert.equal(normalCommentRes.status, 201);
    const normalCommentBody = (await normalCommentRes.json()) as {
      ok: boolean;
      feedbackTicket?: unknown;
      comment: { ticketEvent: unknown };
    };
    assert.equal(normalCommentBody.ok, true);
    assert.equal(normalCommentBody.comment.ticketEvent, null);
    assert.equal('feedbackTicket' in normalCommentBody, false);

    // 4. Signals route: POST /api/signals/feedback-reply
    const signalPayload = {
      postId: routesPostId,
      ticketStatus: 'launched',
      content: 'AutoDev 已修复并上线',
    };
    const signalRes = await app.fetch(
      new Request('http://localhost/api/signals/feedback-reply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-autodev-ingest-token': ingestToken,
        },
        body: JSON.stringify(signalPayload),
      }),
      env,
    );
    assert.equal(signalRes.status, 201);
    const signalBody = (await signalRes.json()) as {
      ok: boolean;
      commentId: string;
      author: Record<string, unknown>;
      feedbackTicket: { status: string };
    };
    assert.equal(signalBody.ok, true);
    assert.equal(signalBody.feedbackTicket.status, 'launched');
    assert.deepEqual(signalBody.author, OFFICIAL_FEEDBACK_AUTHOR);
    assert.equal(signalBody.author.avatarUrl, '');

    const signalEvent = await db
      .prepare(
        'SELECT actor_type FROM comment_ticket_events WHERE comment_id = ?',
      )
      .bind(signalBody.commentId)
      .first<{ actor_type: string }>();
    assert.equal(signalEvent?.actor_type, 'autodev');

    // 5. Signals route deduplication preserved
    const dupRes = await app.fetch(
      new Request('http://localhost/api/signals/feedback-reply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-autodev-ingest-token': ingestToken,
        },
        body: JSON.stringify(signalPayload),
      }),
      env,
    );
    assert.equal(dupRes.status, 200);
    const dupBody = (await dupRes.json()) as {
      ok: boolean;
      deduplicated: boolean;
      commentId: string;
    };
    assert.equal(dupBody.ok, true);
    assert.equal(dupBody.deduplicated, true);
    assert.equal(dupBody.commentId, signalBody.commentId);
  });
});
