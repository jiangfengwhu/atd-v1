import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  buildSerializedNotificationStatement,
  NOTIFICATION_POST_CONTENT_PREVIEW_SQL,
  type NotificationRow,
  serializeNotification,
} from '../src/lib/notifications';
import { makeContentPreview } from '../src/lib/validation';
import { notificationRoutes } from '../src/routes/notifications';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/notifications', notificationRoutes);

describe('Notification post payload trimming and preview consistency', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `notifpayload_${Date.now()}`;
  const recipientId = `${prefix}_rec`;
  const actorId = `${prefix}_act`;
  const recipientToken = `${prefix}_rec_tok`;

  const longPostId = `${prefix}_post_long`;
  const whitespacePostId = `${prefix}_post_ws`;
  const leadingWsPostId = `${prefix}_post_leadws`;
  const mutedPostId = `${prefix}_post_muted`;
  const deletedPostId = `${prefix}_post_deleted`;

  const longNotifId = `${prefix}_notif_long`;
  const whitespaceNotifId = `${prefix}_notif_ws`;
  const leadingWsNotifId = `${prefix}_notif_leadws`;
  const mutedNotifId = `${prefix}_notif_muted`;
  const deletedPostNotifId = `${prefix}_notif_deleted`;
  const followNotifId = `${prefix}_notif_follow`;

  const benchPrefix = `${prefix}_bench`;
  const benchPostIds: string[] = [];

  const now = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  const longPostContent =
    `长帖开头摘要：${'这是一段用于验证通知载荷裁剪的长正文内容。'.repeat(260)}`.slice(
      0,
      5000,
    );
  const whitespacePostContent = `第一行内容\n\n\n   \t  第二行内容   \r\n\r\n   第三行内容 ${'尾部补充文字'.repeat(200)}`;
  const leadingWsPostContent = `${' \t\r\n'.repeat(60)}前导空白超过两百字符后的正文开头，用于验证 LTRIM 配合 240 字符前缀窗口仍能完整生成八十字符预览。${'后续正文内容'.repeat(300)}`;
  const mutedKeyword = `mutetoken_${prefix.slice(-6)}`;
  const mutedPostContent = `${'正常前置正文内容'.repeat(450)} ${mutedKeyword} 结尾文本`;

  async function req(pathname: string): Promise<Response> {
    return app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: 'GET',
        headers: {
          Cookie: `${USER_SESSION_COOKIE}=${recipientToken}`,
        },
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
      { id: recipientId, nick: `Rec_${prefix.slice(-5)}` },
      { id: actorId, nick: `Act_${prefix.slice(-5)}` },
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
    }

    const tokenHash = await sha256Hex(recipientToken);
    await db
      .prepare(
        `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(crypto.randomUUID(), recipientId, tokenHash, futureExp, now)
      .run();

    const posts = [
      {
        id: longPostId,
        content: longPostContent,
        imageUrl: '/api/uploads/sample-long.png',
      },
      {
        id: whitespacePostId,
        content: whitespacePostContent,
        imageUrl: '',
      },
      {
        id: leadingWsPostId,
        content: leadingWsPostContent,
        imageUrl: '/api/uploads/sample-ws.png',
      },
      {
        id: mutedPostId,
        content: mutedPostContent,
        imageUrl: '',
      },
    ];
    for (const p of posts) {
      await db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(p.id, recipientId, p.content, p.imageUrl, now, now)
        .run();
    }

    const notifications = [
      {
        id: longNotifId,
        type: 'like',
        postId: longPostId,
        createdAt: '2026-06-01T00:00:06.000Z',
      },
      {
        id: whitespaceNotifId,
        type: 'comment',
        postId: whitespacePostId,
        createdAt: '2026-06-01T00:00:05.000Z',
      },
      {
        id: leadingWsNotifId,
        type: 'repost',
        postId: leadingWsPostId,
        createdAt: '2026-06-01T00:00:04.000Z',
      },
      {
        id: mutedNotifId,
        type: 'mention',
        postId: mutedPostId,
        createdAt: '2026-06-01T00:00:03.000Z',
      },
      {
        id: deletedPostNotifId,
        type: 'like',
        postId: deletedPostId, // intentionally absent from posts table
        createdAt: '2026-06-01T00:00:02.000Z',
      },
      {
        id: followNotifId,
        type: 'follow',
        postId: null,
        createdAt: '2026-06-01T00:00:01.000Z',
      },
    ];
    for (const n of notifications) {
      await db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, ?, ?, NULL, '', 0, ?)`,
        )
        .bind(n.id, recipientId, actorId, n.type, n.postId, n.createdAt)
        .run();
    }
  });

  after(async () => {
    try {
      await db
        .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
        .bind(recipientId)
        .run();
      await db
        .prepare(
          'DELETE FROM notifications WHERE recipient_id = ? OR actor_id = ?',
        )
        .bind(recipientId, actorId)
        .run();
      const allPostIds = [
        longPostId,
        whitespacePostId,
        leadingWsPostId,
        mutedPostId,
        ...benchPostIds,
      ];
      for (const pid of allPostIds) {
        await db.prepare('DELETE FROM posts WHERE id = ?').bind(pid).run();
      }
      await db
        .prepare('DELETE FROM sessions WHERE user_id = ?')
        .bind(recipientId)
        .run();
      await db
        .prepare('DELETE FROM users WHERE id IN (?, ?)')
        .bind(recipientId, actorId)
        .run();
    } finally {
      await disposeProxy();
    }
  });

  it('omits post.content and preserves contentPreview & imageUrl in GET /api/notifications and buildSerializedNotificationStatement', async () => {
    const res = await req('/api/notifications?limit=20');
    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      notifications: Array<{
        id: string;
        post: Record<string, unknown> | null;
      }>;
    };

    const byId = new Map(data.notifications.map((n) => [n.id, n]));

    const longItem = byId.get(longNotifId);
    assert.ok(longItem?.post);
    assert.equal('content' in longItem.post, false);
    assert.deepEqual(longItem.post, {
      id: longPostId,
      contentPreview: makeContentPreview(longPostContent, 80),
      imageUrl: '/api/uploads/sample-long.png',
    });

    const wsItem = byId.get(whitespaceNotifId);
    assert.ok(wsItem?.post);
    assert.equal('content' in wsItem.post, false);
    assert.equal(
      wsItem.post.contentPreview,
      makeContentPreview(whitespacePostContent, 80),
    );

    const leadWsItem = byId.get(leadingWsNotifId);
    assert.ok(leadWsItem?.post);
    assert.equal('content' in leadWsItem.post, false);
    assert.equal(
      leadWsItem.post.contentPreview,
      makeContentPreview(leadingWsPostContent, 80),
    );
    assert.equal(leadWsItem.post.imageUrl, '/api/uploads/sample-ws.png');

    const deletedItem = byId.get(deletedPostNotifId);
    assert.ok(deletedItem);
    assert.equal(deletedItem.post, null);

    const followItem = byId.get(followNotifId);
    assert.ok(followItem);
    assert.equal(followItem.post, null);

    // Realtime statement + serializer match the same contract
    const rtLongRow = await buildSerializedNotificationStatement(
      db,
      longNotifId,
    ).first<NotificationRow>();
    const rtLong = rtLongRow ? serializeNotification(rtLongRow) : null;
    assert.ok(rtLong?.post);
    assert.equal('content' in rtLong.post, false);
    assert.deepEqual(rtLong.post, {
      id: longPostId,
      contentPreview: makeContentPreview(longPostContent, 80),
      imageUrl: '/api/uploads/sample-long.png',
    });

    const rtLeadingWsRow = await buildSerializedNotificationStatement(
      db,
      leadingWsNotifId,
    ).first<NotificationRow>();
    const rtLeadingWs = rtLeadingWsRow
      ? serializeNotification(rtLeadingWsRow)
      : null;
    assert.ok(rtLeadingWs?.post);
    assert.equal(
      rtLeadingWs.post.contentPreview,
      makeContentPreview(leadingWsPostContent, 80),
    );

    const rtDeletedRow = await buildSerializedNotificationStatement(
      db,
      deletedPostNotifId,
    ).first<NotificationRow>();
    const rtDeleted = rtDeletedRow ? serializeNotification(rtDeletedRow) : null;
    assert.ok(rtDeleted);
    assert.equal(rtDeleted.post, null);

    const rtMissingRow = await buildSerializedNotificationStatement(
      db,
      `${prefix}_missing`,
    ).first<NotificationRow>();
    assert.equal(rtMissingRow, null);
  });

  it('still filters muted words appearing past the 240-char SQL preview window', async () => {
    await db
      .prepare(
        `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
         VALUES (?, ?, ?, 'content', 'all', 1, NULL, ?)`,
      )
      .bind(`${prefix}_mw`, recipientId, mutedKeyword, now)
      .run();

    const res = await req('/api/notifications?limit=20');
    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      notifications: Array<{ id: string }>;
    };
    const ids = new Set(data.notifications.map((n) => n.id));
    assert.equal(ids.has(mutedNotifId), false);
    assert.equal(ids.has(longNotifId), true);

    await db
      .prepare('DELETE FROM user_muted_words WHERE id = ?')
      .bind(`${prefix}_mw`)
      .run();
  });

  it('dramatically reduces SQL post_content bytes and HTTP payload bytes for 50 long-post notifications', async () => {
    for (let i = 0; i < 50; i++) {
      const pid = `${benchPrefix}_p_${i}`;
      benchPostIds.push(pid);
      const len = 2000 + Math.floor((i * 3000) / 49);
      const content =
        `第${i + 1}条长帖正文：` +
        '测试内容片段'.repeat(Math.ceil(len / 6)).slice(0, len - 10);
      await db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, created_at, updated_at)
           VALUES (?, ?, ?, '', ?, ?)`,
        )
        .bind(pid, recipientId, content, now, now)
        .run();
      const createdAt = new Date(Date.UTC(2026, 5, 2, 0, 0, i)).toISOString();
      await db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'like', ?, NULL, '', 0, ?)`,
        )
        .bind(`${benchPrefix}_n_${i}`, recipientId, actorId, pid, createdAt)
        .run();
    }

    const [fullSqlRows, trimmedSqlRows] = await Promise.all([
      db
        .prepare(
          `SELECT p.content AS post_content
           FROM notifications n
           LEFT JOIN posts p ON p.id = n.post_id
           WHERE n.recipient_id = ? AND n.id LIKE ?
           ORDER BY n.created_at DESC
           LIMIT 50`,
        )
        .bind(recipientId, `${benchPrefix}_n_%`)
        .all<{ post_content: string | null }>(),
      db
        .prepare(
          `SELECT ${NOTIFICATION_POST_CONTENT_PREVIEW_SQL}
           FROM notifications n
           LEFT JOIN posts p ON p.id = n.post_id
           WHERE n.recipient_id = ? AND n.id LIKE ?
           ORDER BY n.created_at DESC
           LIMIT 50`,
        )
        .bind(recipientId, `${benchPrefix}_n_%`)
        .all<{ post_content: string | null }>(),
    ]);

    const fullSqlBytes = (fullSqlRows.results ?? []).reduce(
      (sum, r) => sum + Buffer.byteLength(r.post_content ?? '', 'utf8'),
      0,
    );
    const trimmedSqlBytes = (trimmedSqlRows.results ?? []).reduce(
      (sum, r) => sum + Buffer.byteLength(r.post_content ?? '', 'utf8'),
      0,
    );

    const res = await req('/api/notifications?limit=50');
    assert.equal(res.status, 200);
    const jsonText = await res.text();
    const payloadBytes = Buffer.byteLength(jsonText, 'utf8');
    const parsed = JSON.parse(jsonText) as {
      notifications: Array<{ post: Record<string, unknown> | null }>;
    };

    assert.equal(parsed.notifications.length, 50);
    for (const item of parsed.notifications) {
      assert.ok(item.post);
      assert.equal('content' in item.post, false);
    }

    // Trimmed SQL column bytes should drop by > 90% (from ~524 KB to ~36 KB)
    assert.ok(
      trimmedSqlBytes < fullSqlBytes * 0.1,
      `Expected trimmed SQL bytes (${trimmedSqlBytes}) < 10% of full SQL bytes (${fullSqlBytes})`,
    );
    // HTTP response payload should drop by > 90% (from ~555 KB to ~30 KB)
    assert.ok(
      payloadBytes < fullSqlBytes * 0.1,
      `Expected HTTP payload bytes (${payloadBytes}) < 10% of full SQL bytes (${fullSqlBytes})`,
    );
  });
});
