import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  DurableObjectNamespace,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  DEFAULT_PUSH_ALERTS,
  notificationTypeToPushAlertKey,
} from '../shared/web-push';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  evaluateNotificationPolicy,
  type NotificationPreferences,
} from '../src/lib/notifications';
import { buildNotificationWebPushPayload } from '../src/lib/web-push';
import { notificationRoutes } from '../src/routes/notifications';
import {
  POST_EDIT_NOTIFICATION_MAX_RECIPIENTS,
  postRoutes,
} from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);
app.route('/api/notifications', notificationRoutes);

interface CapturedRealtimePush {
  userId: string;
  event: {
    type: string;
    unreadCount?: number;
    unreadByType?: Record<string, number>;
    notification?: {
      id: string;
      type: string;
      contentPreview: string;
    };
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

describe('Post edit notifications (post_edit), preferences & history current version', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `pen_${Date.now()}`;
  const authorId = `${prefix}_author`;
  const reposterId = `${prefix}_reposter`;
  const bookmarkerId = `${prefix}_bookmarker`;
  const bothInteractorId = `${prefix}_both`;
  const optOutUserId = `${prefix}_optout`;
  const blockedUserId = `${prefix}_blocked`;
  const mutedUserId = `${prefix}_muted`;

  const authorToken = `${prefix}_author_token`;
  const reposterToken = `${prefix}_reposter_token`;
  const optOutToken = `${prefix}_optout_token`;
  const now = '2026-06-10T00:00:00.000Z';

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const [authorHash, reposterHash, optOutHash] = await Promise.all([
      sha256Hex(authorToken),
      sha256Hex(reposterToken),
      sha256Hex(optOutToken),
    ]);

    const users = [
      { id: authorId, nick: `${prefix}Author` },
      { id: reposterId, nick: `${prefix}Reposter` },
      { id: bookmarkerId, nick: `${prefix}Bookmarker` },
      { id: bothInteractorId, nick: `${prefix}Both` },
      { id: optOutUserId, nick: `${prefix}OptOut` },
      { id: blockedUserId, nick: `${prefix}Blocked` },
      { id: mutedUserId, nick: `${prefix}Muted` },
    ];

    await db.batch([
      ...users.map((u, idx) =>
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            u.id,
            `${u.id}@example.com`,
            u.nick,
            u.nick.toLowerCase(),
            `seed-${idx}`,
            now,
            now,
          ),
      ),
      db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, last_active_at, created_at)
           VALUES (?, ?, '2027-01-01T00:00:00.000Z', ?, ?)`,
        )
        .bind(authorHash, authorId, now, now),
      db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, last_active_at, created_at)
           VALUES (?, ?, '2027-01-01T00:00:00.000Z', ?, ?)`,
        )
        .bind(reposterHash, reposterId, now, now),
      db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, last_active_at, created_at)
           VALUES (?, ?, '2027-01-01T00:00:00.000Z', ?, ?)`,
        )
        .bind(optOutHash, optOutUserId, now, now),
      // Opt-out user disables notify_post_edit
      db
        .prepare(
          `INSERT INTO user_notification_preferences (user_id, notify_post_edit, updated_at)
           VALUES (?, 0, ?)`,
        )
        .bind(optOutUserId, now),
      // Reposter has strict stranger filters enabled, yet post_edit should pass through
      db
        .prepare(
          `INSERT INTO user_notification_preferences (
             user_id, notify_post_edit, only_from_following,
             for_not_following, for_not_followers, for_new_accounts, for_no_avatar, updated_at
           )
           VALUES (?, 1, 1, 'drop', 'drop', 'drop', 'drop', ?)`,
        )
        .bind(reposterId, now),
      // Blocked user blocks author
      db
        .prepare(
          `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(blockedUserId, authorId, now),
      // Muted user mutes author
      db
        .prepare(
          `INSERT INTO user_mutes (muter_id, muted_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(mutedUserId, authorId, now),
    ]);
  });

  after(async () => {
    try {
      const userIds = [
        authorId,
        reposterId,
        bookmarkerId,
        bothInteractorId,
        optOutUserId,
        blockedUserId,
        mutedUserId,
      ];
      const ph = userIds.map(() => '?').join(', ');
      await db.batch([
        db
          .prepare(
            `DELETE FROM notifications WHERE recipient_id IN (${ph}) OR actor_id IN (${ph})`,
          )
          .bind(...userIds, ...userIds),
        db
          .prepare(`DELETE FROM post_edit_history WHERE editor_id IN (${ph})`)
          .bind(...userIds),
        db
          .prepare(`DELETE FROM post_reposts WHERE user_id IN (${ph})`)
          .bind(...userIds),
        db
          .prepare(`DELETE FROM post_bookmarks WHERE user_id IN (${ph})`)
          .bind(...userIds),
        db
          .prepare(`DELETE FROM posts WHERE author_id IN (${ph})`)
          .bind(...userIds),
        db
          .prepare(
            `DELETE FROM user_notification_preferences WHERE user_id IN (${ph})`,
          )
          .bind(...userIds),
        db
          .prepare(
            `DELETE FROM user_blocks WHERE blocker_id IN (${ph}) OR blocked_id IN (${ph})`,
          )
          .bind(...userIds, ...userIds),
        db
          .prepare(
            `DELETE FROM user_mutes WHERE muter_id IN (${ph}) OR muted_id IN (${ph})`,
          )
          .bind(...userIds, ...userIds),
        db
          .prepare(`DELETE FROM sessions WHERE user_id IN (${ph})`)
          .bind(...userIds),
        db.prepare(`DELETE FROM users WHERE id IN (${ph})`).bind(...userIds),
      ]);
    } finally {
      await disposeProxy();
    }
  });

  it('migration 0090 adds notify_post_edit column, extends notifications.type CHECK, and preserves all indexes', async () => {
    const prefCols = await db
      .prepare('PRAGMA table_info(user_notification_preferences)')
      .all<{ name: string }>();
    const prefColNames = (prefCols.results ?? []).map((r) => r.name);
    assert.ok(prefColNames.includes('notify_post_edit'));

    const indexes = await db
      .prepare("PRAGMA index_list('notifications')")
      .all<{ name: string }>();
    const indexNames = new Set((indexes.results ?? []).map((r) => r.name));
    assert.ok(indexNames.has('idx_notifications_recipient_created'));
    assert.ok(indexNames.has('idx_notifications_recipient_type_created'));
    assert.ok(indexNames.has('idx_notifications_recipient_unread'));
    assert.ok(indexNames.has('idx_notifications_post_id'));
    assert.ok(indexNames.has('idx_notifications_dedup'));
    assert.ok(indexNames.has('idx_notifications_recipient_type_post_created'));
    assert.ok(indexNames.has('idx_notifications_recipient_filtered_created'));
    assert.ok(indexNames.has('idx_notifications_recipient_unread_type_actor'));
    assert.ok(indexNames.has('idx_notifications_recipient_filtered_covering'));
  });

  it('evaluateNotificationPolicy uses direct pass-through for post_edit and Web Push maps post_edit cleanly', () => {
    const strictPrefs: NotificationPreferences = {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      postEdit: true,
      onlyFromFollowing: true,
      forNotFollowing: 'drop',
      forNotFollowers: 'drop',
      forNewAccounts: 'drop',
      forNoAvatar: 'drop',
    };
    const strangerActor = {
      recipientFollowsActor: false,
      actorFollowsRecipient: false,
      actorCreatedAt: new Date().toISOString(),
      actorAvatarUrl: '',
    };

    assert.deepEqual(
      evaluateNotificationPolicy(strictPrefs, 'post_edit', strangerActor),
      { action: 'accept', reason: null },
    );
    assert.deepEqual(
      evaluateNotificationPolicy(
        { ...strictPrefs, postEdit: false },
        'post_edit',
        strangerActor,
      ),
      { action: 'drop', reason: null },
    );

    assert.equal(notificationTypeToPushAlertKey('post_edit'), 'post_edit');
    assert.equal(DEFAULT_PUSH_ALERTS.post_edit, true);

    const pushPayload = buildNotificationWebPushPayload({
      id: 'notif-1',
      type: 'post_edit',
      postId: 'post-1',
      contentPreview: '更新后的内容摘要',
      actor: { id: authorId, nickname: '原作者' },
    });
    assert.equal(pushPayload.type, 'post_edit');
    assert.equal(pushPayload.title, '原作者 编辑了动态');
    assert.equal(pushPayload.body, '更新后的内容摘要');
    assert.equal(pushPayload.url, '/posts/post-1');
  });

  it('fans out post_edit notifications on substantive edit, deduplicates unread edits, skips metadata-only edits, and returns current version in history', async () => {
    const postId = `${prefix}_post_1`;
    await db.batch([
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, reply_policy, quote_policy, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', ?, 'public', 'everyone', 'everyone', ?, ?)`,
        )
        .bind(
          postId,
          authorId,
          '初始版本内容 #旧标签',
          JSON.stringify(['旧标签']),
          now,
          now,
        ),
      // Reposters: author (self - must be excluded), reposter, bothInteractor, optOut, blocked, muted
      db
        .prepare(
          `INSERT INTO post_reposts (post_id, user_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(postId, authorId, now),
      db
        .prepare(
          `INSERT INTO post_reposts (post_id, user_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(postId, reposterId, now),
      db
        .prepare(
          `INSERT INTO post_reposts (post_id, user_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(postId, bothInteractorId, now),
      db
        .prepare(
          `INSERT INTO post_reposts (post_id, user_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(postId, optOutUserId, now),
      db
        .prepare(
          `INSERT INTO post_reposts (post_id, user_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(postId, blockedUserId, now),
      db
        .prepare(
          `INSERT INTO post_reposts (post_id, user_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(postId, mutedUserId, now),
      // Bookmarkers: bookmarker, bothInteractor (dedup with reposter), author (self - excluded)
      db
        .prepare(
          `INSERT INTO post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(postId, bookmarkerId, now),
      db
        .prepare(
          `INSERT INTO post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(postId, bothInteractorId, now),
      db
        .prepare(
          `INSERT INTO post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(postId, authorId, now),
    ]);

    const capturedRealtime: CapturedRealtimePush[] = [];
    const bgTasks: Promise<unknown>[] = [];
    const env = {
      DB: db,
      USER_REALTIME: createMockRealtimeNamespace(capturedRealtime),
    } as unknown as AppEnv['Bindings'];
    const execCtx = {
      waitUntil(promise: Promise<unknown>) {
        bgTasks.push(promise);
      },
      passThroughOnException() {},
    } as unknown as ExecutionContext;

    // 1. Metadata-only edit (replyPolicy) must NOT trigger edit history or post_edit notification
    const metaRes = await app.fetch(
      new Request(`http://localhost/api/posts/${postId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${authorToken}`,
        },
        body: JSON.stringify({
          content: '初始版本内容 #旧标签',
          tags: ['旧标签'],
          replyPolicy: 'mentioned',
        }),
      }),
      env,
      execCtx,
    );
    assert.equal(metaRes.status, 200);
    await Promise.all(bgTasks.splice(0));

    const notifsAfterMeta = await db
      .prepare(
        `SELECT id FROM notifications WHERE post_id = ? AND type = 'post_edit'`,
      )
      .bind(postId)
      .all();
    assert.equal((notifsAfterMeta.results ?? []).length, 0);

    // 2. First substantive edit -> fans out to reposter, bookmarker, bothInteractor (once each)
    const edit1Res = await app.fetch(
      new Request(`http://localhost/api/posts/${postId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${authorToken}`,
        },
        body: JSON.stringify({
          content: '第一次修订后的内容 #新标签',
          tags: ['新标签'],
        }),
      }),
      env,
      execCtx,
    );
    assert.equal(edit1Res.status, 200);
    await Promise.all(bgTasks.splice(0));

    const notifsAfterEdit1 = await db
      .prepare(
        `SELECT id, recipient_id, actor_id, type, content_preview, filtered_reason, created_at
         FROM notifications
         WHERE post_id = ? AND type = 'post_edit'`,
      )
      .bind(postId)
      .all<{
        id: string;
        recipient_id: string;
        actor_id: string;
        type: string;
        content_preview: string;
        filtered_reason: string | null;
        created_at: string;
      }>();

    const rows1 = notifsAfterEdit1.results ?? [];
    const recipientSet1 = new Set(rows1.map((r) => r.recipient_id));
    assert.equal(rows1.length, 3);
    assert.ok(recipientSet1.has(reposterId));
    assert.ok(recipientSet1.has(bookmarkerId));
    assert.ok(recipientSet1.has(bothInteractorId));
    assert.ok(
      !recipientSet1.has(authorId),
      'author must not receive own post_edit',
    );
    assert.ok(
      !recipientSet1.has(optOutUserId),
      'notify_post_edit=0 must suppress',
    );
    assert.ok(
      !recipientSet1.has(blockedUserId),
      'blocked user must not receive',
    );
    assert.ok(!recipientSet1.has(mutedUserId), 'muted user must not receive');

    for (const row of rows1) {
      assert.equal(
        row.filtered_reason,
        null,
        'post_edit must bypass stranger filters',
      );
      assert.ok(row.content_preview.includes('第一次修订后的内容'));
    }

    const reposterNotifId1 = rows1.find(
      (r) => r.recipient_id === reposterId,
    )?.id;
    assert.ok(reposterNotifId1);

    // 3. Second substantive edit while unread -> updates existing unread rows in place (no duplicates)
    const edit2Res = await app.fetch(
      new Request(`http://localhost/api/posts/${postId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${authorToken}`,
        },
        body: JSON.stringify({
          content: '第二次修订后的最终内容 #最终标签',
          tags: ['最终标签'],
        }),
      }),
      env,
      execCtx,
    );
    assert.equal(edit2Res.status, 200);
    await Promise.all(bgTasks.splice(0));

    const notifsAfterEdit2 = await db
      .prepare(
        `SELECT id, recipient_id, content_preview
         FROM notifications
         WHERE post_id = ? AND type = 'post_edit'`,
      )
      .bind(postId)
      .all<{ id: string; recipient_id: string; content_preview: string }>();
    const rows2 = notifsAfterEdit2.results ?? [];
    assert.equal(
      rows2.length,
      3,
      'unread dedup must update in place without duplicates',
    );
    const reposterRow2 = rows2.find((r) => r.recipient_id === reposterId);
    assert.equal(reposterRow2?.id, reposterNotifId1);
    assert.ok(reposterRow2?.content_preview.includes('第二次修订后的最终内容'));

    // 4. GET /api/notifications?type=post_edit returns the notification and unreadByType.post_edit
    const listRes = await app.fetch(
      new Request('http://localhost/api/notifications?type=post_edit', {
        headers: { Cookie: `${USER_SESSION_COOKIE}=${reposterToken}` },
      }),
      env,
      execCtx,
    );
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as {
      notifications: Array<{
        id: string;
        type: string;
        contentPreview: string;
      }>;
      unreadByType: { post_edit: number };
    };
    assert.equal(listJson.unreadByType.post_edit, 1);
    assert.equal(listJson.notifications.length, 1);
    assert.equal(listJson.notifications[0]?.type, 'post_edit');

    // 5. GET /api/posts/:id/history returns currentContent, currentTags, currentImages + history
    const histRes = await app.fetch(
      new Request(`http://localhost/api/posts/${postId}/history`, {
        headers: { Cookie: `${USER_SESSION_COOKIE}=${reposterToken}` },
      }),
      env,
      execCtx,
    );
    assert.equal(histRes.status, 200);
    const histJson = (await histRes.json()) as {
      postId: string;
      currentContent: string;
      currentTags: string[];
      currentImages: unknown[];
      history: Array<{ previousContent: string; previousTags: string[] }>;
    };
    assert.equal(histJson.postId, postId);
    assert.equal(histJson.currentContent, '第二次修订后的最终内容 #最终标签');
    assert.deepEqual(histJson.currentTags, ['最终标签']);
    assert.deepEqual(histJson.currentImages, []);
    assert.equal(histJson.history.length, 2);
    assert.equal(
      histJson.history[0]?.previousContent,
      '第一次修订后的内容 #新标签',
    );
    assert.equal(histJson.history[1]?.previousContent, '初始版本内容 #旧标签');

    // 6. PUT /api/notifications/preferences toggles postEdit
    const putPrefRes = await app.fetch(
      new Request('http://localhost/api/notifications/preferences', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${optOutToken}`,
        },
        body: JSON.stringify({
          ...DEFAULT_NOTIFICATION_PREFERENCES,
          postEdit: true,
        }),
      }),
      env,
      execCtx,
    );
    assert.equal(putPrefRes.status, 200);
    const putPrefJson = (await putPrefRes.json()) as {
      ok: true;
      preferences: NotificationPreferences;
    };
    assert.equal(putPrefJson.preferences.postEdit, true);
  });

  it('bounds PATCH /api/posts/:id interactor query with explicit LIMIT', async () => {
    const postId = `${prefix}_post_limit`;
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, created_at, updated_at)
         VALUES (?, ?, '测试 LIMIT 初始内容', ?, ?)`,
      )
      .bind(postId, authorId, now, now)
      .run();
    await db
      .prepare(
        `INSERT INTO post_reposts (post_id, user_id, created_at) VALUES (?, ?, ?)`,
      )
      .bind(postId, reposterId, now)
      .run();

    const capturedInteractorQueries: Array<{ sql: string; params: unknown[] }> =
      [];
    const wrapStmt = (
      stmt: D1PreparedStatement,
      sql: string,
      params: unknown[] = [],
    ): D1PreparedStatement =>
      new Proxy(stmt, {
        get(target, prop, receiver) {
          if (prop === 'bind') {
            return (...values: unknown[]) =>
              wrapStmt(target.bind(...values), sql, values);
          }
          if (prop === 'all') {
            return (...args: unknown[]) => {
              if (
                /\bpost_reposts\b/i.test(sql) &&
                /\bpost_bookmarks\b/i.test(sql)
              ) {
                capturedInteractorQueries.push({ sql, params });
              }
              return (target.all as (...a: unknown[]) => unknown)(...args);
            };
          }
          if (prop === '__rawStmt') return target;
          const val = Reflect.get(target, prop, receiver);
          return typeof val === 'function' ? val.bind(target) : val;
        },
      });

    const tracingDb = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === 'prepare') {
          return (sql: string) => wrapStmt(target.prepare(sql), sql, []);
        }
        if (prop === 'batch') {
          return (statements: D1PreparedStatement[]) =>
            target.batch(
              statements.map(
                (s) =>
                  (s as unknown as { __rawStmt?: D1PreparedStatement })
                    .__rawStmt ?? s,
              ),
            );
        }
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });

    const pending: Promise<unknown>[] = [];
    const execCtx = {
      waitUntil(promise: Promise<unknown>) {
        pending.push(promise);
      },
      passThroughOnException() {},
    } as unknown as ExecutionContext;

    const editRes = await app.fetch(
      new Request(`http://localhost/api/posts/${postId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${authorToken}`,
        },
        body: JSON.stringify({ content: '测试 LIMIT 更新后内容' }),
      }),
      {
        DB: tracingDb,
        USER_REALTIME: createMockRealtimeNamespace([]),
      } as AppEnv['Bindings'],
      execCtx,
    );
    assert.equal(editRes.status, 200);
    await Promise.all(pending);

    assert.equal(capturedInteractorQueries.length, 1);
    assert.match(capturedInteractorQueries[0].sql, /\bLIMIT\s+\?/i);
    assert.equal(
      capturedInteractorQueries[0].params.at(-1),
      POST_EDIT_NOTIFICATION_MAX_RECIPIENTS,
    );
  });
});
