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
  applyNotificationDeletedEvent,
  applyNotificationReadEvent,
  applyNotificationUnreadEvent,
  computeClientNotificationGroupKey,
  formatGroupedActorsHeadline,
  getNotificationItemKey,
  mergeIncomingNotification,
  type NotificationItemLike,
} from '../client/src/lib/notificationGrouping';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  buildNotificationGroupKey,
  FOLLOW_REQUEST_APPROVED_PREVIEW,
  parseNotificationGroupKey,
  type UnreadByType,
} from '../src/lib/notifications';
import { notificationRoutes } from '../src/routes/notifications';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/notifications', notificationRoutes);

function createMockRealtimeTracker() {
  const pushedEvents: Array<{ userId: string; payload: unknown }> = [];
  const namespace = {
    idFromName(name: string) {
      return { name } as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get(id: ReturnType<DurableObjectNamespace['idFromName']>) {
      const userId = (id as unknown as { name: string }).name;
      return {
        async fetch(_input: RequestInfo | URL, init?: RequestInit) {
          const bodyText =
            typeof init?.body === 'string' ? init.body : undefined;
          pushedEvents.push({
            userId,
            payload: bodyText ? JSON.parse(bodyText) : null,
          });
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        },
      } as unknown as ReturnType<DurableObjectNamespace['get']>;
    },
  } as unknown as DurableObjectNamespace;

  return {
    namespace,
    pushedEvents,
    clear() {
      pushedEvents.length = 0;
    },
  };
}

interface GroupedNotifResponseItem {
  id: string;
  groupKey: string;
  type: string;
  isRead: boolean;
  contentPreview: string;
  createdAt: string;
  latestCreatedAt?: string;
  actorCount?: number;
  notificationCount?: number;
  actors?: Array<{
    id: string;
    nickname: string;
    avatarSeed: string;
    avatarUrl: string;
  }>;
  notificationIds?: string[];
  hasMoreActors?: boolean;
  actor: {
    id: string;
    nickname: string;
    avatarSeed: string;
    avatarUrl: string;
  };
  post: { id: string; contentPreview: string; imageUrl: string } | null;
}

describe('Grouped notifications API, actor expansion, groupKey mark-read, and client merging', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;
  const realtime = createMockRealtimeTracker();

  const prefix = `ngrp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const recipientId = `${prefix}_rec`;
  const recipientToken = `${prefix}_rec_tok`;
  const blockedActorId = `${prefix}_blocked`;
  const mutedActorId = `${prefix}_muted`;
  const actorIds = Array.from({ length: 120 }, (_, i) => `${prefix}_act_${i}`);
  const allUserIds = [recipientId, blockedActorId, mutedActorId, ...actorIds];

  const hotPostId = `${prefix}_post_hot`;
  const mutedThreadPostId = `${prefix}_post_muted_thread`;
  const deletedPostId = `${prefix}_post_deleted`;
  const allPostIds = [hotPostId, mutedThreadPostId];

  const baseNow = '2026-07-10T10:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  async function req(
    pathname: string,
    options: { method?: string; body?: unknown } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {
      Cookie: `${USER_SESSION_COOKIE}=${recipientToken}`,
    };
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
      { DB: db, USER_REALTIME: realtime.namespace } as never,
    );
  }

  async function clearRecipientNotifications() {
    await db
      .prepare('DELETE FROM notifications WHERE recipient_id = ?')
      .bind(recipientId)
      .run();
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const tokenHash = await sha256Hex(recipientToken);

    // Seed users in batches of 40
    for (let i = 0; i < allUserIds.length; i += 40) {
      const slice = allUserIds.slice(i, i + 40);
      await db.batch(
        slice.map((uid) =>
          db
            .prepare(
              `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              uid,
              `${uid}@example.com`,
              `Nick_${uid.slice(-6)}`,
              `nick_${uid.slice(-6)}`.toLowerCase(),
              `seed_${uid}`,
              baseNow,
              baseNow,
            ),
        ),
      );
    }

    await db.batch([
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), recipientId, tokenHash, futureExp, baseNow),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
           VALUES (?, ?, '热门测试动态正文', '', '[]', ?, ?)`,
        )
        .bind(hotPostId, recipientId, baseNow, baseNow),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
           VALUES (?, ?, '已静音对话动态正文', '', '[]', ?, ?)`,
        )
        .bind(mutedThreadPostId, recipientId, baseNow, baseNow),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(recipientId, blockedActorId, baseNow),
      db
        .prepare(
          'INSERT INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at) VALUES (?, ?, 1, NULL, ?)',
        )
        .bind(recipientId, mutedActorId, baseNow),
      db
        .prepare(
          'INSERT INTO user_muted_threads (user_id, root_post_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(recipientId, mutedThreadPostId, baseNow),
    ]);
  });

  after(async () => {
    try {
      await db
        .prepare('DELETE FROM notifications WHERE recipient_id = ?')
        .bind(recipientId)
        .run();
      await db
        .prepare('DELETE FROM user_muted_threads WHERE user_id = ?')
        .bind(recipientId)
        .run();
      await db
        .prepare('DELETE FROM user_blocks WHERE blocker_id = ?')
        .bind(recipientId)
        .run();
      await db
        .prepare('DELETE FROM user_mutes WHERE muter_id = ?')
        .bind(recipientId)
        .run();
      await db
        .prepare('DELETE FROM sessions WHERE user_id = ?')
        .bind(recipientId)
        .run();
      for (const pid of allPostIds) {
        await db.prepare('DELETE FROM posts WHERE id = ?').bind(pid).run();
      }
      for (let i = 0; i < allUserIds.length; i += 40) {
        const slice = allUserIds.slice(i, i + 40);
        const ph = slice.map(() => '?').join(', ');
        await db
          .prepare(`DELETE FROM users WHERE id IN (${ph})`)
          .bind(...slice)
          .run();
      }
    } finally {
      await disposeProxy();
    }
  });

  it('validates groupKey builder and parser edge cases', () => {
    assert.equal(
      buildNotificationGroupKey({
        id: 'n1',
        type: 'like',
        postId: 'post:123',
        createdAt: '2026-07-10T10:00:00.000Z',
      }),
      'like:post:123',
    );
    assert.deepEqual(parseNotificationGroupKey('like:post:123'), {
      kind: 'post',
      type: 'like',
      postId: 'post:123',
    });
    assert.equal(
      buildNotificationGroupKey({
        id: 'n2',
        type: 'follow',
        contentPreview: '关注了你',
        createdAt: '2026-07-10T23:59:59.000Z',
      }),
      'follow:2026-07-10',
    );
    assert.equal(
      buildNotificationGroupKey({
        id: 'n3',
        type: 'follow',
        contentPreview: FOLLOW_REQUEST_APPROVED_PREVIEW,
        createdAt: '2026-07-10T23:59:59.000Z',
      }),
      'single:n3',
    );
    assert.deepEqual(parseNotificationGroupKey('follow:2026-12-31'), {
      kind: 'follow_window',
      type: 'follow',
      day: '2026-12-31',
      windowStart: '2026-12-31T00:00:00.000Z',
      windowEnd: '2027-01-01T00:00:00.000Z',
    });
    assert.equal(parseNotificationGroupKey('follow:2026-02-30'), null);
    assert.equal(parseNotificationGroupKey('invalid'), null);
    assert.equal(parseNotificationGroupKey('comment:abc'), null);
  });

  it('groups 30+ likes and reposts on the same post without splitting across pagination, keeps comments standalone, and enforces safety filters', async () => {
    await clearRecipientNotifications();

    const stmts: D1PreparedStatement[] = [];
    // 32 visible likes on hotPostId
    for (let i = 0; i < 32; i++) {
      const ts = new Date(Date.UTC(2026, 6, 10, 12, 0, i)).toISOString();
      stmts.push(
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
             VALUES (?, ?, ?, 'like', ?, NULL, '赞了你的动态', 0, ?)`,
          )
          .bind(`${prefix}_like_${i}`, recipientId, actorIds[i], hotPostId, ts),
      );
    }
    // 2 hidden likes (blocked + muted) on hotPostId -> must be excluded from count & actors
    stmts.push(
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'like', ?, NULL, '赞了你的动态', 0, ?)`,
        )
        .bind(
          `${prefix}_like_blocked`,
          recipientId,
          blockedActorId,
          hotPostId,
          '2026-07-10T12:05:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'like', ?, NULL, '赞了你的动态', 0, ?)`,
        )
        .bind(
          `${prefix}_like_muted`,
          recipientId,
          mutedActorId,
          hotPostId,
          '2026-07-10T12:05:01.000Z',
        ),
      // Muted thread like -> must be completely excluded
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'like', ?, NULL, '赞了静音对话', 0, ?)`,
        )
        .bind(
          `${prefix}_like_muted_thread`,
          recipientId,
          actorIds[0],
          mutedThreadPostId,
          '2026-07-10T12:06:00.000Z',
        ),
    );

    // 4 reposts on hotPostId
    for (let i = 0; i < 4; i++) {
      const ts = new Date(Date.UTC(2026, 6, 10, 11, 0, i)).toISOString();
      stmts.push(
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
             VALUES (?, ?, ?, 'repost', ?, NULL, '转发了你的动态', 0, ?)`,
          )
          .bind(
            `${prefix}_repost_${i}`,
            recipientId,
            actorIds[i],
            hotPostId,
            ts,
          ),
      );
    }

    // 2 comments on hotPostId (interleaved, must stay standalone)
    stmts.push(
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'comment', ?, 'c1', '第一条评论', 0, ?)`,
        )
        .bind(
          `${prefix}_comment_1`,
          recipientId,
          actorIds[0],
          hotPostId,
          '2026-07-10T12:00:15.000Z',
        ),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'comment', ?, 'c2', '第二条评论', 0, ?)`,
        )
        .bind(
          `${prefix}_comment_2`,
          recipientId,
          actorIds[1],
          hotPostId,
          '2026-07-10T11:30:00.000Z',
        ),
    );

    await db.batch(stmts);

    // Page 1 (limit=2) and Page 2 (limit=2, offset=2): total must be 4 groups (1 like + 2 comments + 1 repost)
    const p1Res = await req('/api/notifications?limit=2&offset=0');
    assert.equal(p1Res.status, 200);
    const p1 = (await p1Res.json()) as {
      notifications: GroupedNotifResponseItem[];
      total: number;
      unreadCount: number;
      unreadByType: UnreadByType;
    };
    assert.equal(p1.total, 4);
    assert.equal(p1.unreadCount, 32 + 4 + 2);
    assert.equal(p1.unreadByType.like, 32);
    assert.equal(p1.unreadByType.repost, 4);
    assert.equal(p1.unreadByType.comment, 2);
    assert.equal(p1.notifications.length, 2);

    const p2Res = await req('/api/notifications?limit=2&offset=2');
    assert.equal(p2Res.status, 200);
    const p2 = (await p2Res.json()) as {
      notifications: GroupedNotifResponseItem[];
      total: number;
    };
    assert.equal(p2.total, 4);
    assert.equal(p2.notifications.length, 2);

    const allGroups = [...p1.notifications, ...p2.notifications];
    const groupKeys = allGroups.map((g) => g.groupKey);
    assert.equal(new Set(groupKeys).size, 4);

    const likeGroup = allGroups.find((g) => g.groupKey === `like:${hotPostId}`);
    assert.ok(likeGroup);
    assert.equal(likeGroup.actorCount, 32);
    assert.equal(likeGroup.actors?.length, 5);
    assert.equal(likeGroup.hasMoreActors, true);
    assert.equal(likeGroup.actors?.[0]?.id, actorIds[31]); // newest first
    assert.ok(
      !likeGroup.actors?.some(
        (a) => a.id === blockedActorId || a.id === mutedActorId,
      ),
    );

    // Verify grouped=false returns all 38 raw visible rows
    const rawRes = await req('/api/notifications?grouped=false&limit=50');
    assert.equal(rawRes.status, 200);
    const rawData = (await rawRes.json()) as {
      notifications: GroupedNotifResponseItem[];
      total: number;
    };
    assert.equal(rawData.total, 38);
    assert.equal(rawData.notifications.length, 38);

    // Verify invalid grouped parameter returns 400
    const badGroupedRes = await req('/api/notifications?grouped=maybe');
    assert.equal(badGroupedRes.status, 400);

    // Verify actor expansion endpoint paginates all 32 visible actors and excludes blocked/muted
    const actorsP1Res = await req(
      `/api/notifications/groups/${encodeURIComponent(`like:${hotPostId}`)}/actors?limit=20&offset=0`,
    );
    assert.equal(actorsP1Res.status, 200);
    const actorsP1 = (await actorsP1Res.json()) as {
      actors: Array<{ id: string }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(actorsP1.total, 32);
    assert.equal(actorsP1.actors.length, 20);
    assert.equal(actorsP1.hasMore, true);
    assert.equal(actorsP1.actors[0]?.id, actorIds[31]);

    const actorsP2Res = await req(
      `/api/notifications/groups/${encodeURIComponent(`like:${hotPostId}`)}/actors?limit=20&offset=20`,
    );
    assert.equal(actorsP2Res.status, 200);
    const actorsP2 = (await actorsP2Res.json()) as {
      actors: Array<{ id: string }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(actorsP2.total, 32);
    assert.equal(actorsP2.actors.length, 12);
    assert.equal(actorsP2.hasMore, false);
    const expandedActorIds = new Set([
      ...actorsP1.actors.map((a) => a.id),
      ...actorsP2.actors.map((a) => a.id),
    ]);
    assert.equal(expandedActorIds.size, 32);
    assert.equal(expandedActorIds.has(blockedActorId), false);
    assert.equal(expandedActorIds.has(mutedActorId), false);

    // Muted thread group actors must return 0
    const mutedActorsRes = await req(
      `/api/notifications/groups/${encodeURIComponent(`like:${mutedThreadPostId}`)}/actors`,
    );
    assert.equal(mutedActorsRes.status, 200);
    const mutedActors = (await mutedActorsRes.json()) as {
      actors: unknown[];
      total: number;
    };
    assert.equal(mutedActors.total, 0);
    assert.equal(mutedActors.actors.length, 0);
  });

  it('groups normal follows by UTC day while keeping follow_request and follow-request-approved standalone', async () => {
    await clearRecipientNotifications();

    await db.batch([
      // 3 normal follows on 2026-07-10
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'follow', NULL, NULL, '关注了你', 0, '2026-07-10T08:00:00.000Z')`,
        )
        .bind(`${prefix}_f1`, recipientId, actorIds[0]),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'follow', NULL, NULL, '关注了你', 0, '2026-07-10T09:00:00.000Z')`,
        )
        .bind(`${prefix}_f2`, recipientId, actorIds[1]),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'follow', NULL, NULL, '关注了你', 0, '2026-07-10T10:00:00.000Z')`,
        )
        .bind(`${prefix}_f3`, recipientId, actorIds[2]),
      // 1 normal follow on previous day 2026-07-09 -> separate bucket
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'follow', NULL, NULL, '关注了你', 0, '2026-07-09T23:00:00.000Z')`,
        )
        .bind(`${prefix}_f_prev`, recipientId, actorIds[3]),
      // Follow-request-approved notice on same day -> MUST stay standalone
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'follow', NULL, NULL, ?, 0, '2026-07-10T10:30:00.000Z')`,
        )
        .bind(
          `${prefix}_f_approved`,
          recipientId,
          actorIds[4],
          FOLLOW_REQUEST_APPROVED_PREVIEW,
        ),
      // Pending follow_request -> MUST stay standalone
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'follow_request', NULL, NULL, '申请关注你', 0, '2026-07-10T10:40:00.000Z')`,
        )
        .bind(`${prefix}_fr_1`, recipientId, actorIds[5]),
    ]);

    const res = await req('/api/notifications?limit=20');
    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      notifications: GroupedNotifResponseItem[];
      total: number;
      unreadCount: number;
      unreadByType: UnreadByType;
    };

    // 4 items: follow_request + follow-approved + follow:2026-07-10 (3 actors) + follow:2026-07-09 (1 actor)
    assert.equal(data.total, 4);
    assert.equal(data.unreadCount, 6);
    assert.equal(data.unreadByType.follow, 5);
    assert.equal(data.unreadByType.follow_request, 1);

    const todayFollow = data.notifications.find(
      (n) => n.groupKey === 'follow:2026-07-10',
    );
    assert.ok(todayFollow);
    assert.equal(todayFollow.actorCount, 3);
    assert.equal(todayFollow.actors?.length, 3);

    const approvedFollow = data.notifications.find(
      (n) => n.id === `${prefix}_f_approved`,
    );
    assert.ok(approvedFollow);
    assert.equal(approvedFollow.groupKey, `single:${prefix}_f_approved`);
    assert.equal(approvedFollow.actorCount, 1);

    const followReq = data.notifications.find((n) => n.id === `${prefix}_fr_1`);
    assert.ok(followReq);
    assert.equal(followReq.groupKey, `single:${prefix}_fr_1`);

    // Marking follow:2026-07-10 read MUST NOT mark follow-approved or 2026-07-09 follow read
    const readRes = await req('/api/notifications/read', {
      method: 'POST',
      body: { groupKey: 'follow:2026-07-10' },
    });
    assert.equal(readRes.status, 200);
    const readData = (await readRes.json()) as {
      ok: boolean;
      unreadCount: number;
      unreadByType: UnreadByType;
    };
    assert.equal(readData.ok, true);
    assert.equal(readData.unreadCount, 3); // approved + prev day + follow_request
    assert.equal(readData.unreadByType.follow, 2);
    assert.equal(readData.unreadByType.follow_request, 1);
  });

  it('marks >100 notifications in a single group as read via groupKey and broadcasts notification:read with groupKey', async () => {
    await clearRecipientNotifications();
    realtime.clear();

    // Insert 115 unread likes on hotPostId + 2 unread likes on deletedPostId
    for (let i = 0; i < 115; i += 30) {
      const batch: D1PreparedStatement[] = [];
      for (let j = i; j < Math.min(i + 30, 115); j++) {
        const ts = new Date(Date.UTC(2026, 6, 11, 0, 0, j)).toISOString();
        batch.push(
          db
            .prepare(
              `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
               VALUES (?, ?, ?, 'like', ?, NULL, '赞了你的动态', 0, ?)`,
            )
            .bind(
              `${prefix}_big_${j}`,
              recipientId,
              actorIds[j],
              hotPostId,
              ts,
            ),
        );
      }
      await db.batch(batch);
    }

    await db.batch([
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'like', ?, NULL, '赞了已删除动态', 0, '2026-07-11T01:00:00.000Z')`,
        )
        .bind(`${prefix}_del_1`, recipientId, actorIds[0], deletedPostId),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'like', ?, NULL, '赞了已删除动态', 0, '2026-07-11T01:01:00.000Z')`,
        )
        .bind(`${prefix}_del_2`, recipientId, actorIds[1], deletedPostId),
    ]);

    const readRes = await req('/api/notifications/read', {
      method: 'POST',
      body: { groupKey: `like:${hotPostId}` },
    });
    assert.equal(readRes.status, 200);
    const readData = (await readRes.json()) as {
      ok: boolean;
      unreadCount: number;
      unreadByType: UnreadByType;
    };
    assert.equal(readData.ok, true);
    assert.equal(readData.unreadCount, 2); // only the 2 deleted-post likes remain unread
    assert.equal(readData.unreadByType.like, 2);

    // Verify realtime event broadcast
    const push = realtime.pushedEvents.find(
      (e) =>
        e.userId === recipientId &&
        (e.payload as { type?: string }).type === 'notification:read',
    );
    assert.ok(push);
    assert.equal(
      (push.payload as { groupKey?: string }).groupKey,
      `like:${hotPostId}`,
    );
    assert.equal((push.payload as { unreadCount?: number }).unreadCount, 2);

    // Also test `{ type, postId }` payload for deleted-post group
    const readDelRes = await req('/api/notifications/read', {
      method: 'POST',
      body: { type: 'like', postId: deletedPostId },
    });
    assert.equal(readDelRes.status, 200);
    const readDelData = (await readDelRes.json()) as {
      unreadCount: number;
      unreadByType: UnreadByType;
    };
    assert.equal(readDelData.unreadCount, 0);
    assert.equal(readDelData.unreadByType.like, 0);
  });

  it('uses composite index idx_notifications_recipient_type_post_created for group-level queries', async () => {
    const planRes = await db
      .prepare(
        `EXPLAIN QUERY PLAN
         SELECT id FROM notifications
         WHERE recipient_id = ? AND type = 'like' AND post_id = ?
         ORDER BY created_at DESC`,
      )
      .bind(recipientId, hotPostId)
      .all<{ detail: string }>();
    const planText = (planRes.results ?? []).map((r) => r.detail).join('\n');
    assert.match(
      planText,
      /idx_notifications_recipient_type_post_created/,
      `Expected composite index idx_notifications_recipient_type_post_created:\n${planText}`,
    );
  });

  it('merges incoming realtime notifications in-place and applies groupKey read events on client', () => {
    const baseItem: NotificationItemLike = {
      id: 'n1',
      groupKey: 'like:p1',
      type: 'like',
      isRead: true,
      contentPreview: '测试动态',
      createdAt: '2026-07-10T10:00:00.000Z',
      latestCreatedAt: '2026-07-10T10:00:00.000Z',
      actorCount: 2,
      notificationCount: 2,
      actor: { id: 'u2', nickname: '用户B', avatarSeed: 's2', avatarUrl: '' },
      actors: [
        { id: 'u2', nickname: '用户B', avatarSeed: 's2', avatarUrl: '' },
        { id: 'u1', nickname: '用户A', avatarSeed: 's1', avatarUrl: '' },
      ],
      notificationIds: ['n1', 'n0'],
      hasMoreActors: false,
      post: { id: 'p1' },
    };

    const otherComment: NotificationItemLike = {
      id: 'c1',
      groupKey: 'single:c1',
      type: 'comment',
      isRead: false,
      contentPreview: '好帖',
      createdAt: '2026-07-10T10:05:00.000Z',
      actor: { id: 'u9', nickname: '评论者', avatarSeed: 's9', avatarUrl: '' },
      post: { id: 'p1' },
    };

    const incomingLike: NotificationItemLike = {
      id: 'n2',
      groupKey: 'like:p1',
      type: 'like',
      isRead: false,
      contentPreview: '测试动态',
      createdAt: '2026-07-10T10:10:00.000Z',
      actor: { id: 'u3', nickname: '用户C', avatarSeed: 's3', avatarUrl: '' },
      post: { id: 'p1' },
    };

    // Merging incomingLike into [otherComment, baseItem] must move like:p1 to top, bump actorCount to 3, mark unread
    const merged = mergeIncomingNotification(
      [otherComment, baseItem],
      incomingLike,
    );
    assert.equal(merged.mergedIntoExisting, true);
    assert.equal(merged.items.length, 2);
    assert.equal(merged.items[0]?.groupKey, 'like:p1');
    assert.equal(merged.items[0]?.actorCount, 3);
    assert.equal(merged.items[0]?.isRead, false);
    assert.equal(merged.items[0]?.actors?.[0]?.id, 'u3');
    assert.equal(
      formatGroupedActorsHeadline(
        merged.items[0]?.actors ?? [],
        merged.items[0]?.actorCount ?? 1,
      ),
      '用户C、用户B 等 3 人',
    );

    // Duplicate actor from same user must NOT double-increment actorCount
    const dup = mergeIncomingNotification(merged.items, {
      ...incomingLike,
      id: 'n3',
      createdAt: '2026-07-10T10:11:00.000Z',
    });
    assert.equal(dup.items[0]?.actorCount, 3);

    // Applying notification:read with groupKey marks only that group read
    const afterRead = applyNotificationReadEvent(dup.items, {
      groupKey: 'like:p1',
    });
    assert.equal(afterRead[0]?.isRead, true);
    assert.equal(afterRead[1]?.isRead, false);
  });

  it('isolates filtered notifications with unique single:<id> groupKeys and restores grouping on approve', async () => {
    await clearRecipientNotifications();
    realtime.clear();

    const filteredLikeIds = [
      `${prefix}_flike_1`,
      `${prefix}_flike_2`,
      `${prefix}_flike_3`,
    ];
    const filteredFollowIds = [`${prefix}_ffollow_1`, `${prefix}_ffollow_2`];
    const normalLikeId = `${prefix}_nlike_1`;

    await db.batch([
      ...filteredLikeIds.map((id, idx) =>
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at, filtered_reason)
             VALUES (?, ?, ?, 'like', ?, NULL, '热门测试动态正文', 0, ?, 'not_following')`,
          )
          .bind(
            id,
            recipientId,
            actorIds[idx],
            hotPostId,
            `2026-07-10T12:0${idx}:00.000Z`,
          ),
      ),
      ...filteredFollowIds.map((id, idx) =>
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at, filtered_reason)
             VALUES (?, ?, ?, 'follow', NULL, NULL, '关注了你', 0, ?, 'new_account')`,
          )
          .bind(
            id,
            recipientId,
            actorIds[10 + idx],
            `2026-07-10T12:1${idx}:00.000Z`,
          ),
      ),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at, filtered_reason)
           VALUES (?, ?, ?, 'like', ?, NULL, '热门测试动态正文', 0, '2026-07-10T11:50:00.000Z', NULL)`,
        )
        .bind(normalLikeId, recipientId, actorIds[20], hotPostId),
    ]);

    // GET /api/notifications?type=filtered must return all 5 filtered items with unique single:<id> groupKeys
    const filteredRes = await req('/api/notifications?type=filtered&limit=50');
    assert.equal(filteredRes.status, 200);
    const filteredData = (await filteredRes.json()) as {
      notifications: Array<
        GroupedNotifResponseItem & { filteredReason?: string }
      >;
      total: number;
      filteredCount: number;
    };
    assert.equal(filteredData.total, 5);
    assert.equal(filteredData.filteredCount, 5);
    assert.equal(filteredData.notifications.length, 5);

    const groupKeys = filteredData.notifications.map((n) => n.groupKey);
    assert.equal(new Set(groupKeys).size, 5);
    for (const item of filteredData.notifications) {
      assert.equal(item.groupKey, `single:${item.id}`);
      assert.ok(item.filteredReason);
    }

    // Approve one filtered like -> groupKey must restore to like:<hotPostId> and group normally in main inbox
    const approveRes = await req(
      `/api/notifications/${filteredLikeIds[0]}/approve`,
      { method: 'POST' },
    );
    assert.equal(approveRes.status, 200);
    const approveData = (await approveRes.json()) as {
      ok: true;
      filteredCount: number;
      notification:
        | (GroupedNotifResponseItem & { filteredReason?: string })
        | null;
    };
    assert.equal(approveData.filteredCount, 4);
    assert.ok(approveData.notification);
    assert.equal(approveData.notification.groupKey, `like:${hotPostId}`);
    assert.equal(approveData.notification.filteredReason, undefined);

    // Main grouped inbox should merge the approved like with the existing normal like on hotPostId
    const mainRes = await req('/api/notifications?type=all&grouped=true');
    assert.equal(mainRes.status, 200);
    const mainData = (await mainRes.json()) as {
      notifications: GroupedNotifResponseItem[];
      total: number;
      filteredCount: number;
    };
    assert.equal(mainData.filteredCount, 4);
    const hotLikeGroup = mainData.notifications.find(
      (n) => n.groupKey === `like:${hotPostId}`,
    );
    assert.ok(hotLikeGroup);
    assert.equal(hotLikeGroup.actorCount, 2);
  });

  it('forces single:<id> key on client when filteredReason is present', () => {
    const filteredLikeWithCollidingKey: NotificationItemLike = {
      id: 'fl-1',
      groupKey: 'like:post-99',
      type: 'like',
      isRead: false,
      contentPreview: '测试',
      createdAt: '2026-07-10T10:00:00.000Z',
      filteredReason: 'not_following',
      actor: { id: 'u1', nickname: '陌生人A', avatarSeed: 's1', avatarUrl: '' },
      post: { id: 'post-99' },
    };
    const filteredFollowWithoutKey: NotificationItemLike = {
      id: 'ff-2',
      type: 'follow',
      isRead: false,
      contentPreview: '关注了你',
      createdAt: '2026-07-10T10:05:00.000Z',
      filteredReason: 'new_account',
      actor: { id: 'u2', nickname: '陌生人B', avatarSeed: 's2', avatarUrl: '' },
      post: null,
    };
    const normalLike: NotificationItemLike = {
      id: 'nl-3',
      type: 'like',
      isRead: false,
      contentPreview: '测试',
      createdAt: '2026-07-10T10:10:00.000Z',
      filteredReason: null,
      actor: { id: 'u3', nickname: '好友C', avatarSeed: 's3', avatarUrl: '' },
      post: { id: 'post-99' },
    };

    assert.equal(
      computeClientNotificationGroupKey(filteredLikeWithCollidingKey),
      'single:fl-1',
    );
    assert.equal(
      getNotificationItemKey(filteredLikeWithCollidingKey),
      'single:fl-1',
    );
    assert.equal(
      computeClientNotificationGroupKey(filteredFollowWithoutKey),
      'single:ff-2',
    );
    assert.equal(
      getNotificationItemKey(filteredFollowWithoutKey),
      'single:ff-2',
    );
    assert.equal(computeClientNotificationGroupKey(normalLike), 'like:post-99');
    assert.equal(getNotificationItemKey(normalLike), 'like:post-99');
  });

  it('filters unread notifications with unreadOnly=1 in grouped and ungrouped modes and rejects invalid values', async () => {
    await clearRecipientNotifications();
    realtime.clear();

    const readCommentId = `${prefix}_uo_c_read`;
    const unreadCommentId = `${prefix}_uo_c_unread`;
    const readLikeIds = [`${prefix}_uo_l_read_1`, `${prefix}_uo_l_read_2`];
    const unreadLikeIds = [
      `${prefix}_uo_l_unread_1`,
      `${prefix}_uo_l_unread_2`,
      `${prefix}_uo_l_unread_3`,
    ];
    const readRepostId = `${prefix}_uo_r_read`;
    const filteredReadId = `${prefix}_uo_f_read`;

    await db.batch([
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'comment', ?, NULL, '已读评论', 1, '2026-07-10T10:01:00.000Z')`,
        )
        .bind(readCommentId, recipientId, actorIds[0], hotPostId),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'comment', ?, NULL, '未读评论', 0, '2026-07-10T10:02:00.000Z')`,
        )
        .bind(unreadCommentId, recipientId, actorIds[1], hotPostId),
      ...readLikeIds.map((id, idx) =>
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
             VALUES (?, ?, ?, 'like', ?, NULL, '热门测试动态正文', 1, ?)`,
          )
          .bind(
            id,
            recipientId,
            actorIds[10 + idx],
            hotPostId,
            `2026-07-10T10:03:0${idx}.000Z`,
          ),
      ),
      ...unreadLikeIds.map((id, idx) =>
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
             VALUES (?, ?, ?, 'like', ?, NULL, '热门测试动态正文', 0, ?)`,
          )
          .bind(
            id,
            recipientId,
            actorIds[20 + idx],
            hotPostId,
            `2026-07-10T10:04:0${idx}.000Z`,
          ),
      ),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'repost', ?, NULL, '热门测试动态正文', 1, '2026-07-10T10:05:00.000Z')`,
        )
        .bind(readRepostId, recipientId, actorIds[30], hotPostId),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at, filtered_reason)
           VALUES (?, ?, ?, 'comment', ?, NULL, '已过滤已读评论', 1, '2026-07-10T10:06:00.000Z', 'not_following')`,
        )
        .bind(filteredReadId, recipientId, actorIds[31], hotPostId),
    ]);

    // Invalid unreadOnly parameter -> 400
    const invalidRes = await req('/api/notifications?unreadOnly=maybe');
    assert.equal(invalidRes.status, 400);

    // Grouped mode with unreadOnly=1: excludes fully-read repost & read comment,
    // and only aggregates the 3 unread likes in the hotPostId like group
    const groupedUnreadRes = await req(
      '/api/notifications?type=all&grouped=true&unreadOnly=1',
    );
    assert.equal(groupedUnreadRes.status, 200);
    const groupedUnreadData = (await groupedUnreadRes.json()) as {
      notifications: GroupedNotifResponseItem[];
      total: number;
      unreadCount: number;
      unreadByType: UnreadByType;
    };
    assert.equal(groupedUnreadData.total, 2);
    assert.equal(groupedUnreadData.unreadCount, 4);
    assert.equal(groupedUnreadData.unreadByType.like, 3);
    assert.equal(groupedUnreadData.unreadByType.comment, 1);
    assert.equal(groupedUnreadData.notifications.length, 2);
    for (const item of groupedUnreadData.notifications) {
      assert.equal(item.isRead, false);
    }
    const unreadLikeGroup = groupedUnreadData.notifications.find(
      (n) => n.groupKey === `like:${hotPostId}`,
    );
    assert.ok(unreadLikeGroup);
    assert.equal(unreadLikeGroup.actorCount, 3);
    assert.equal(unreadLikeGroup.notificationCount, 3);

    // Ungrouped mode with unreadOnly=true
    const ungroupedUnreadRes = await req(
      '/api/notifications?type=all&grouped=false&unreadOnly=true',
    );
    assert.equal(ungroupedUnreadRes.status, 200);
    const ungroupedUnreadData = (await ungroupedUnreadRes.json()) as {
      notifications: GroupedNotifResponseItem[];
      total: number;
    };
    assert.equal(ungroupedUnreadData.total, 4);
    assert.equal(ungroupedUnreadData.notifications.length, 4);
    assert.ok(ungroupedUnreadData.notifications.every((n) => !n.isRead));

    // Category filter combined with unreadOnly=1
    const commentUnreadRes = await req(
      '/api/notifications?type=comment&grouped=true&unreadOnly=1',
    );
    assert.equal(commentUnreadRes.status, 200);
    const commentUnreadData = (await commentUnreadRes.json()) as {
      notifications: GroupedNotifResponseItem[];
      total: number;
    };
    assert.equal(commentUnreadData.total, 1);
    assert.equal(commentUnreadData.notifications[0]?.id, unreadCommentId);

    // Filtered inbox ignores unreadOnly=1 so isolated notifications remain visible
    const filteredRes = await req(
      '/api/notifications?type=filtered&unreadOnly=1',
    );
    assert.equal(filteredRes.status, 200);
    const filteredData = (await filteredRes.json()) as {
      notifications: GroupedNotifResponseItem[];
      total: number;
    };
    assert.equal(filteredData.total, 1);
    assert.equal(filteredData.notifications[0]?.id, filteredReadId);
  });

  it('marks notifications unread via POST /api/notifications/unread (ids & groupKey), isolates users and filtered items, and pushes notification:unread', async () => {
    await clearRecipientNotifications();
    realtime.clear();

    const otherUserId = actorIds[0];
    const readCommentId = `${prefix}_mu_comment_1`;
    const readLikeIds = [`${prefix}_mu_like_1`, `${prefix}_mu_like_2`];
    const otherUserNotifId = `${prefix}_mu_other_user`;
    const filteredReadNotifId = `${prefix}_mu_filtered_read`;

    await db.batch([
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'comment', ?, NULL, '可标未读评论', 1, '2026-07-10T11:00:00.000Z')`,
        )
        .bind(readCommentId, recipientId, actorIds[1], hotPostId),
      ...readLikeIds.map((id, idx) =>
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
             VALUES (?, ?, ?, 'like', ?, NULL, '热门测试动态正文', 1, ?)`,
          )
          .bind(
            id,
            recipientId,
            actorIds[2 + idx],
            hotPostId,
            `2026-07-10T11:01:0${idx}.000Z`,
          ),
      ),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'comment', ?, NULL, '他人通知', 1, '2026-07-10T11:02:00.000Z')`,
        )
        .bind(otherUserNotifId, otherUserId, actorIds[4], hotPostId),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at, filtered_reason)
           VALUES (?, ?, ?, 'comment', ?, NULL, '已过滤通知', 1, '2026-07-10T11:03:00.000Z', 'not_following')`,
        )
        .bind(filteredReadNotifId, recipientId, actorIds[5], hotPostId),
    ]);

    try {
      // Validation errors -> 400
      assert.equal(
        (await req('/api/notifications/unread', { method: 'POST', body: {} }))
          .status,
        400,
      );
      assert.equal(
        (
          await req('/api/notifications/unread', {
            method: 'POST',
            body: { ids: [] },
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await req('/api/notifications/unread', {
            method: 'POST',
            body: { groupKey: 'bad:key' },
          })
        ).status,
        400,
      );

      // Mark single notification unread by ids (including cross-user & filtered IDs that must be ignored)
      const byIdsRes = await req('/api/notifications/unread', {
        method: 'POST',
        body: {
          ids: [readCommentId, otherUserNotifId, filteredReadNotifId],
        },
      });
      assert.equal(byIdsRes.status, 200);
      const byIdsData = (await byIdsRes.json()) as {
        ok: true;
        unreadCount: number;
        unreadByType: UnreadByType;
      };
      assert.equal(byIdsData.ok, true);
      assert.equal(byIdsData.unreadCount, 1);
      assert.equal(byIdsData.unreadByType.comment, 1);

      // Verify cross-user & filtered rows remain is_read = 1
      const isolatedRows = await db
        .prepare('SELECT id, is_read FROM notifications WHERE id IN (?, ?)')
        .bind(otherUserNotifId, filteredReadNotifId)
        .all<{ id: string; is_read: number }>();
      for (const row of isolatedRows.results ?? []) {
        assert.equal(row.is_read, 1);
      }

      // Verify realtime notification:unread event pushed for ids
      const idsEvent = realtime.pushedEvents.find(
        (e) =>
          e.userId === recipientId &&
          (e.payload as { type?: string }).type === 'notification:unread',
      );
      assert.ok(idsEvent);
      assert.equal(
        (idsEvent.payload as { unreadCount?: number }).unreadCount,
        1,
      );
      assert.deepEqual((idsEvent.payload as { ids?: string[] }).ids, [
        readCommentId,
        otherUserNotifId,
        filteredReadNotifId,
      ]);

      // Idempotent repeat call keeps unreadCount accurate
      const repeatRes = await req('/api/notifications/unread', {
        method: 'POST',
        body: { ids: [readCommentId] },
      });
      assert.equal(repeatRes.status, 200);
      const repeatData = (await repeatRes.json()) as { unreadCount: number };
      assert.equal(repeatData.unreadCount, 1);

      // Mark grouped likes unread by groupKey
      realtime.clear();
      const groupKey = `like:${hotPostId}`;
      const byGroupRes = await req('/api/notifications/unread', {
        method: 'POST',
        body: { groupKey },
      });
      assert.equal(byGroupRes.status, 200);
      const byGroupData = (await byGroupRes.json()) as {
        ok: true;
        unreadCount: number;
        unreadByType: UnreadByType;
      };
      assert.equal(byGroupData.unreadCount, 3);
      assert.equal(byGroupData.unreadByType.like, 2);
      assert.equal(byGroupData.unreadByType.comment, 1);

      const groupEvent = realtime.pushedEvents.find(
        (e) =>
          e.userId === recipientId &&
          (e.payload as { type?: string }).type === 'notification:unread' &&
          (e.payload as { groupKey?: string }).groupKey === groupKey,
      );
      assert.ok(groupEvent);
      assert.equal(
        (groupEvent.payload as { unreadCount?: number }).unreadCount,
        3,
      );
    } finally {
      await db
        .prepare('DELETE FROM notifications WHERE id = ?')
        .bind(otherUserNotifId)
        .run();
    }
  });

  it('applies notification:unread events by groupKey and ids on client', () => {
    const items: NotificationItemLike[] = [
      {
        id: 'n-like-2',
        groupKey: 'like:post-1',
        type: 'like',
        isRead: true,
        contentPreview: '测试',
        createdAt: '2026-07-10T10:05:00.000Z',
        actorCount: 2,
        notificationCount: 2,
        notificationIds: ['n-like-2', 'n-like-1'],
        actor: { id: 'u2', nickname: '用户B', avatarSeed: 's2', avatarUrl: '' },
        post: { id: 'post-1' },
      },
      {
        id: 'n-comment-1',
        groupKey: 'single:n-comment-1',
        type: 'comment',
        isRead: true,
        contentPreview: '评论内容',
        createdAt: '2026-07-10T10:04:00.000Z',
        actor: { id: 'u3', nickname: '用户C', avatarSeed: 's3', avatarUrl: '' },
        post: { id: 'post-1' },
      },
    ];

    // By groupKey
    const afterGroupUnread = applyNotificationUnreadEvent(items, {
      groupKey: 'like:post-1',
    });
    assert.equal(afterGroupUnread[0]?.isRead, false);
    assert.equal(afterGroupUnread[1]?.isRead, true);

    // By direct id
    const afterIdUnread = applyNotificationUnreadEvent(items, {
      ids: ['n-comment-1'],
    });
    assert.equal(afterIdUnread[0]?.isRead, true);
    assert.equal(afterIdUnread[1]?.isRead, false);

    // By member id inside grouped notificationIds
    const afterMemberIdUnread = applyNotificationUnreadEvent(items, {
      ids: ['n-like-1'],
    });
    assert.equal(afterMemberIdUnread[0]?.isRead, false);
    assert.equal(afterMemberIdUnread[1]?.isRead, true);

    // No-op when already unread returns same object reference
    const alreadyUnread = applyNotificationUnreadEvent(afterGroupUnread, {
      groupKey: 'like:post-1',
    });
    assert.strictEqual(alreadyUnread[0], afterGroupUnread[0]);
  });

  it('supports DELETE /api/notifications/:id (single & groupKey) and DELETE /api/notifications (category & all) without touching filtered or other users', async () => {
    await clearRecipientNotifications();
    realtime.clear();

    const singleCommentId = `${prefix}_del_comment_1`;
    const groupedLike1Id = `${prefix}_del_like_1`;
    const groupedLike2Id = `${prefix}_del_like_2`;
    const followId = `${prefix}_del_follow_1`;
    const filteredNotifId = `${prefix}_del_filtered_1`;
    const otherUserNotifId = `${prefix}_del_other_user_1`;

    await db.batch([
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, filtered_reason, created_at)
           VALUES (?, ?, ?, 'comment', ?, '待删除单条评论', 0, NULL, ?)`,
        )
        .bind(
          singleCommentId,
          recipientId,
          actorIds[0],
          hotPostId,
          '2026-07-10T11:00:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, filtered_reason, created_at)
           VALUES (?, ?, ?, 'like', ?, '点赞1', 0, NULL, ?)`,
        )
        .bind(
          groupedLike1Id,
          recipientId,
          actorIds[1],
          hotPostId,
          '2026-07-10T11:01:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, filtered_reason, created_at)
           VALUES (?, ?, ?, 'like', ?, '点赞2', 0, NULL, ?)`,
        )
        .bind(
          groupedLike2Id,
          recipientId,
          actorIds[2],
          hotPostId,
          '2026-07-10T11:02:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, filtered_reason, created_at)
           VALUES (?, ?, ?, 'follow', NULL, '', 0, NULL, ?)`,
        )
        .bind(followId, recipientId, actorIds[3], '2026-07-10T11:03:00.000Z'),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, filtered_reason, created_at)
           VALUES (?, ?, ?, 'like', ?, '已过滤点赞', 0, 'not_following', ?)`,
        )
        .bind(
          filteredNotifId,
          recipientId,
          actorIds[4],
          hotPostId,
          '2026-07-10T11:04:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, filtered_reason, created_at)
           VALUES (?, ?, ?, 'comment', ?, '其他用户的通知', 0, NULL, ?)`,
        )
        .bind(
          otherUserNotifId,
          actorIds[5],
          actorIds[0],
          hotPostId,
          '2026-07-10T11:05:00.000Z',
        ),
    ]);

    try {
      // 1) Invalid groupKey returns 400
      const badGroupRes = await req(
        `/api/notifications/${singleCommentId}?groupKey=invalid:key`,
        { method: 'DELETE' },
      );
      assert.equal(badGroupRes.status, 400);

      // 2) Cannot delete another user's notification or a filtered notification via DELETE /:id
      const otherUserRes = await req(`/api/notifications/${otherUserNotifId}`, {
        method: 'DELETE',
      });
      assert.equal(otherUserRes.status, 404);

      const filteredViaMainRes = await req(
        `/api/notifications/${filteredNotifId}`,
        { method: 'DELETE' },
      );
      assert.equal(filteredViaMainRes.status, 404);

      // 3) Delete single main notification
      const singleRes = await req(`/api/notifications/${singleCommentId}`, {
        method: 'DELETE',
      });
      assert.equal(singleRes.status, 200);
      const singleData = (await singleRes.json()) as {
        ok: true;
        id: string;
        deletedCount: number;
        unreadCount: number;
        unreadByType: UnreadByType;
      };
      assert.equal(singleData.ok, true);
      assert.equal(singleData.id, singleCommentId);
      assert.equal(singleData.deletedCount, 1);
      assert.equal(singleData.unreadCount, 3);
      assert.equal(singleData.unreadByType.comment, 0);
      assert.equal(singleData.unreadByType.like, 2);
      assert.equal(singleData.unreadByType.follow, 1);

      const singleEvent = realtime.pushedEvents.find(
        (e) =>
          e.userId === recipientId &&
          (e.payload as { type?: string }).type === 'notification:deleted' &&
          (e.payload as { id?: string }).id === singleCommentId,
      );
      assert.ok(singleEvent);
      assert.equal(
        (singleEvent.payload as { unreadCount?: number }).unreadCount,
        3,
      );

      // Repeating delete returns 404
      const repeatSingleRes = await req(
        `/api/notifications/${singleCommentId}`,
        { method: 'DELETE' },
      );
      assert.equal(repeatSingleRes.status, 404);

      // 4) Delete grouped likes via groupKey (must not delete filtered like on same post!)
      realtime.clear();
      const groupKey = `like:${hotPostId}`;
      const groupRes = await req(
        `/api/notifications/${groupedLike2Id}?groupKey=${encodeURIComponent(groupKey)}`,
        { method: 'DELETE' },
      );
      assert.equal(groupRes.status, 200);
      const groupData = (await groupRes.json()) as {
        ok: true;
        groupKey: string;
        deletedCount: number;
        unreadCount: number;
        unreadByType: UnreadByType;
      };
      assert.equal(groupData.ok, true);
      assert.equal(groupData.groupKey, groupKey);
      assert.equal(groupData.deletedCount, 2);
      assert.equal(groupData.unreadCount, 1);
      assert.equal(groupData.unreadByType.like, 0);
      assert.equal(groupData.unreadByType.follow, 1);

      const groupEvent = realtime.pushedEvents.find(
        (e) =>
          e.userId === recipientId &&
          (e.payload as { type?: string }).type === 'notification:deleted' &&
          (e.payload as { groupKey?: string }).groupKey === groupKey,
      );
      assert.ok(groupEvent);

      // 5) Validate DELETE / rejects type=filtered and invalid type
      const filteredTypeRes = await req('/api/notifications?type=filtered', {
        method: 'DELETE',
      });
      assert.equal(filteredTypeRes.status, 400);

      const invalidTypeRes = await req('/api/notifications?type=unknown', {
        method: 'DELETE',
      });
      assert.equal(invalidTypeRes.status, 400);

      // Seed one comment + one mention to test category clear vs full clear
      const catCommentId = `${prefix}_del_cat_comment`;
      const catMentionId = `${prefix}_del_cat_mention`;
      await db.batch([
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, filtered_reason, created_at)
             VALUES (?, ?, ?, 'comment', ?, '分类清空评论', 0, NULL, ?)`,
          )
          .bind(
            catCommentId,
            recipientId,
            actorIds[0],
            hotPostId,
            '2026-07-10T11:06:00.000Z',
          ),
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, filtered_reason, created_at)
             VALUES (?, ?, ?, 'mention', ?, '分类保留提及', 0, NULL, ?)`,
          )
          .bind(
            catMentionId,
            recipientId,
            actorIds[1],
            hotPostId,
            '2026-07-10T11:07:00.000Z',
          ),
      ]);

      // 6) Clear single category (comment)
      realtime.clear();
      const clearCatRes = await req('/api/notifications?type=comment', {
        method: 'DELETE',
      });
      assert.equal(clearCatRes.status, 200);
      const clearCatData = (await clearCatRes.json()) as {
        ok: true;
        deletedCount: number;
        unreadCount: number;
        unreadByType: UnreadByType;
      };
      assert.equal(clearCatData.deletedCount, 1);
      assert.equal(clearCatData.unreadCount, 2);
      assert.equal(clearCatData.unreadByType.comment, 0);
      assert.equal(clearCatData.unreadByType.mention, 1);
      assert.equal(clearCatData.unreadByType.follow, 1);

      const catEvent = realtime.pushedEvents.find(
        (e) =>
          e.userId === recipientId &&
          (e.payload as { type?: string }).type === 'notification:deleted' &&
          (e.payload as { category?: string }).category === 'comment',
      );
      assert.ok(catEvent);

      // 7) Clear all remaining main notifications
      realtime.clear();
      const clearAllRes = await req('/api/notifications', {
        method: 'DELETE',
      });
      assert.equal(clearAllRes.status, 200);
      const clearAllData = (await clearAllRes.json()) as {
        ok: true;
        deletedCount: number;
        unreadCount: number;
        unreadByType: UnreadByType;
      };
      assert.equal(clearAllData.deletedCount, 2);
      assert.equal(clearAllData.unreadCount, 0);
      assert.equal(clearAllData.unreadByType.mention, 0);
      assert.equal(clearAllData.unreadByType.follow, 0);

      const allEvent = realtime.pushedEvents.find(
        (e) =>
          e.userId === recipientId &&
          (e.payload as { type?: string }).type === 'notification:deleted' &&
          (e.payload as { all?: boolean }).all === true,
      );
      assert.ok(allEvent);

      // 8) Verify filtered notification and other user's notification were NOT deleted
      const surviving = await db
        .prepare('SELECT id FROM notifications WHERE id IN (?, ?)')
        .bind(filteredNotifId, otherUserNotifId)
        .all<{ id: string }>();
      assert.equal(surviving.results?.length, 2);

      // 9) Verify static DELETE /api/notifications/filtered still routes to filtered clear
      const clearFilteredRes = await req('/api/notifications/filtered', {
        method: 'DELETE',
      });
      assert.equal(clearFilteredRes.status, 200);
      const clearFilteredData = (await clearFilteredRes.json()) as {
        ok: true;
        deletedCount: number;
        filteredCount: number;
      };
      assert.equal(clearFilteredData.deletedCount, 1);
      assert.equal(clearFilteredData.filteredCount, 0);
    } finally {
      await db
        .prepare('DELETE FROM notifications WHERE id = ?')
        .bind(otherUserNotifId)
        .run();
    }
  });

  it('applies notification:deleted events by id, groupKey, category, and all on client', () => {
    const items: NotificationItemLike[] = [
      {
        id: 'n-like-2',
        groupKey: 'like:post-1',
        type: 'like',
        isRead: false,
        contentPreview: '测试',
        createdAt: '2026-07-10T10:05:00.000Z',
        actorCount: 2,
        notificationCount: 2,
        notificationIds: ['n-like-2', 'n-like-1'],
        actor: { id: 'u2', nickname: '用户B', avatarSeed: 's2', avatarUrl: '' },
        post: { id: 'post-1' },
      },
      {
        id: 'n-comment-1',
        groupKey: 'single:n-comment-1',
        type: 'comment',
        isRead: false,
        contentPreview: '评论内容',
        createdAt: '2026-07-10T10:04:00.000Z',
        actor: { id: 'u3', nickname: '用户C', avatarSeed: 's3', avatarUrl: '' },
        post: { id: 'post-1' },
      },
    ];

    assert.deepEqual(
      applyNotificationDeletedEvent(items, { id: 'n-comment-1' }).map(
        (i) => i.id,
      ),
      ['n-like-2'],
    );
    assert.deepEqual(
      applyNotificationDeletedEvent(items, { groupKey: 'like:post-1' }).map(
        (i) => i.id,
      ),
      ['n-comment-1'],
    );
    assert.deepEqual(
      applyNotificationDeletedEvent(items, { category: 'like' }).map(
        (i) => i.id,
      ),
      ['n-comment-1'],
    );
    assert.deepEqual(applyNotificationDeletedEvent(items, { all: true }), []);

    const mixedReadItems: NotificationItemLike[] = [
      {
        ...items[0],
        id: 'n-like-unread',
        groupKey: 'like:post-unread',
        isRead: false,
      },
      {
        ...items[0],
        id: 'n-like-read',
        groupKey: 'like:post-read',
        isRead: true,
      },
      {
        ...items[1],
        id: 'n-comment-unread',
        groupKey: 'single:n-comment-unread',
        isRead: false,
      },
      {
        ...items[1],
        id: 'n-comment-read',
        groupKey: 'single:n-comment-read',
        isRead: true,
      },
    ];
    assert.deepEqual(
      applyNotificationDeletedEvent(mixedReadItems, {
        category: 'like',
        unreadOnly: true,
      }).map((i) => i.id),
      ['n-like-read', 'n-comment-unread', 'n-comment-read'],
    );
    assert.deepEqual(
      applyNotificationDeletedEvent(mixedReadItems, {
        all: true,
        unreadOnly: true,
      }).map((i) => i.id),
      ['n-like-read', 'n-comment-read'],
    );
  });

  it('supports DELETE /api/notifications?unreadOnly=true (category & all) while preserving read history and filtered records', async () => {
    await db
      .prepare('DELETE FROM notifications WHERE recipient_id = ?')
      .bind(recipientId)
      .run();

    const unreadCommentId = `${prefix}_uo_unread_comment`;
    const readCommentId = `${prefix}_uo_read_comment`;
    const unreadLikeId = `${prefix}_uo_unread_like`;
    const readLikeId = `${prefix}_uo_read_like`;
    const unreadFilteredId = `${prefix}_uo_unread_filtered`;

    await db.batch([
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, filtered_reason, created_at)
           VALUES (?, ?, ?, 'comment', ?, '未读评论', 0, NULL, ?)`,
        )
        .bind(
          unreadCommentId,
          recipientId,
          actorIds[0],
          hotPostId,
          '2026-07-11T10:01:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, filtered_reason, created_at)
           VALUES (?, ?, ?, 'comment', ?, '已读历史评论', 1, NULL, ?)`,
        )
        .bind(
          readCommentId,
          recipientId,
          actorIds[1],
          hotPostId,
          '2026-07-11T10:02:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, filtered_reason, created_at)
           VALUES (?, ?, ?, 'like', ?, '未读点赞', 0, NULL, ?)`,
        )
        .bind(
          unreadLikeId,
          recipientId,
          actorIds[2],
          hotPostId,
          '2026-07-11T10:03:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, filtered_reason, created_at)
           VALUES (?, ?, ?, 'like', ?, '已读历史点赞', 1, NULL, ?)`,
        )
        .bind(
          readLikeId,
          recipientId,
          actorIds[3],
          hotPostId,
          '2026-07-11T10:04:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, filtered_reason, created_at)
           VALUES (?, ?, ?, 'comment', ?, '已过滤未读评论', 0, 'non_followers', ?)`,
        )
        .bind(
          unreadFilteredId,
          recipientId,
          actorIds[4],
          hotPostId,
          '2026-07-11T10:05:00.000Z',
        ),
    ]);

    // Reject invalid unreadOnly parameter
    const invalidRes = await req('/api/notifications?unreadOnly=maybe', {
      method: 'DELETE',
    });
    assert.equal(invalidRes.status, 400);

    // 1) Clear unread only in category=comment -> deletes unreadCommentId only, keeps readCommentId & others
    realtime.clear();
    const clearCommentUnreadRes = await req(
      '/api/notifications?type=comment&unreadOnly=true',
      { method: 'DELETE' },
    );
    assert.equal(clearCommentUnreadRes.status, 200);
    const clearCommentUnreadData = (await clearCommentUnreadRes.json()) as {
      ok: true;
      deletedCount: number;
      unreadCount: number;
      unreadByType: UnreadByType;
    };
    assert.equal(clearCommentUnreadData.deletedCount, 1);
    assert.equal(clearCommentUnreadData.unreadCount, 1);
    assert.equal(clearCommentUnreadData.unreadByType.comment, 0);
    assert.equal(clearCommentUnreadData.unreadByType.like, 1);

    const commentUnreadEvent = realtime.pushedEvents.find(
      (e) =>
        e.userId === recipientId &&
        (e.payload as { type?: string }).type === 'notification:deleted' &&
        (e.payload as { category?: string }).category === 'comment' &&
        (e.payload as { unreadOnly?: boolean }).unreadOnly === true,
    );
    assert.ok(commentUnreadEvent);

    // 2) Clear all unread -> deletes unreadLikeId only, preserves readCommentId, readLikeId, and unreadFilteredId
    realtime.clear();
    const clearAllUnreadRes = await req('/api/notifications?unreadOnly=true', {
      method: 'DELETE',
    });
    assert.equal(clearAllUnreadRes.status, 200);
    const clearAllUnreadData = (await clearAllUnreadRes.json()) as {
      ok: true;
      deletedCount: number;
      unreadCount: number;
      unreadByType: UnreadByType;
    };
    assert.equal(clearAllUnreadData.deletedCount, 1);
    assert.equal(clearAllUnreadData.unreadCount, 0);
    assert.equal(clearAllUnreadData.unreadByType.like, 0);

    const allUnreadEvent = realtime.pushedEvents.find(
      (e) =>
        e.userId === recipientId &&
        (e.payload as { type?: string }).type === 'notification:deleted' &&
        (e.payload as { all?: boolean }).all === true &&
        (e.payload as { unreadOnly?: boolean }).unreadOnly === true,
    );
    assert.ok(allUnreadEvent);

    // Verify all read history + filtered notification survived intact
    const survivingRows = await db
      .prepare(
        'SELECT id FROM notifications WHERE recipient_id = ? ORDER BY id ASC',
      )
      .bind(recipientId)
      .all<{ id: string }>();
    assert.deepEqual(
      (survivingRows.results ?? []).map((r) => r.id).sort(),
      [readCommentId, readLikeId, unreadFilteredId].sort(),
    );

    // 3) Backwards compatibility: unreadOnly=false clears all main notifications including read history
    realtime.clear();
    const clearAllCompatRes = await req('/api/notifications?unreadOnly=false', {
      method: 'DELETE',
    });
    assert.equal(clearAllCompatRes.status, 200);
    const clearAllCompatData = (await clearAllCompatRes.json()) as {
      ok: true;
      deletedCount: number;
      unreadCount: number;
    };
    assert.equal(clearAllCompatData.deletedCount, 2);
    assert.equal(clearAllCompatData.unreadCount, 0);

    const compatEvent = realtime.pushedEvents.find(
      (e) =>
        e.userId === recipientId &&
        (e.payload as { type?: string }).type === 'notification:deleted' &&
        (e.payload as { all?: boolean }).all === true,
    );
    assert.ok(compatEvent);
    assert.equal(
      (compatEvent.payload as { unreadOnly?: boolean }).unreadOnly,
      undefined,
    );

    // Filtered notification still survives
    const filteredSurviving = await db
      .prepare('SELECT id FROM notifications WHERE recipient_id = ?')
      .bind(recipientId)
      .all<{ id: string }>();
    assert.deepEqual(
      (filteredSurviving.results ?? []).map((r) => r.id),
      [unreadFilteredId],
    );
  });
});
