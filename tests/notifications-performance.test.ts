import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
  DurableObjectNamespace,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  buildNotificationsUnreadByTypeQuery,
  buildNotificationsUnreadByTypeStatement,
  createOrUpdateNotification,
  getNotificationsUnreadByType,
  type UnreadByType,
} from '../src/lib/notifications';
import { notificationRoutes } from '../src/routes/notifications';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/notifications', notificationRoutes);

interface CapturedStatement {
  sql: string;
  params: unknown[];
}

interface QueryTrace {
  roundTrips: number;
  batchCalls: number;
  singleCalls: number;
  statementsExecuted: number;
  standaloneMutedWordQueries: number;
  batches: CapturedStatement[][];
  singles: CapturedStatement[];
}

function createTrace(): QueryTrace {
  return {
    roundTrips: 0,
    batchCalls: 0,
    singleCalls: 0,
    statementsExecuted: 0,
    standaloneMutedWordQueries: 0,
    batches: [],
    singles: [],
  };
}

function isStandaloneMutedWordQuery(sql: string): boolean {
  return (
    /\bFROM\s+user_muted_words\b/i.test(sql) &&
    !/\bFROM\s+(?:sessions|notifications)\b/i.test(sql)
  );
}

function isStandaloneMutedThreadQuery(sql: string): boolean {
  return (
    /\bFROM\s+user_muted_threads\b/i.test(sql) &&
    !/\bFROM\s+(?:sessions|notifications)\b/i.test(sql)
  );
}

function createTracingD1(rawDb: D1Database, trace: QueryTrace): D1Database {
  function wrapStmt(
    stmt: D1PreparedStatement,
    sql: string,
    params: unknown[] = [],
  ): D1PreparedStatement {
    return new Proxy(stmt, {
      get(target, prop, receiver) {
        if (prop === 'bind') {
          return (...values: unknown[]) =>
            wrapStmt(target.bind(...values), sql, values);
        }
        if (
          prop === 'first' ||
          prop === 'all' ||
          prop === 'run' ||
          prop === 'raw'
        ) {
          return (...args: unknown[]) => {
            trace.roundTrips += 1;
            trace.singleCalls += 1;
            trace.statementsExecuted += 1;
            trace.singles.push({ sql, params });
            if (isStandaloneMutedWordQuery(sql)) {
              trace.standaloneMutedWordQueries += 1;
            }
            return (target[prop] as (...a: unknown[]) => unknown)(...args);
          };
        }
        if (prop === '__rawStmt') return target;
        if (prop === '__sql') return sql;
        if (prop === '__params') return params;
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });
  }

  return new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === 'prepare') {
        return (sql: string) => wrapStmt(target.prepare(sql), sql, []);
      }
      if (prop === 'batch') {
        return <T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
          trace.roundTrips += 1;
          trace.batchCalls += 1;
          trace.statementsExecuted += statements.length;
          const capturedBatch: CapturedStatement[] = [];
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
              __params?: unknown[];
            };
            const sql = wrapped.__sql ?? '';
            const params = wrapped.__params ?? [];
            capturedBatch.push({ sql, params });
            if (isStandaloneMutedWordQuery(sql)) {
              trace.standaloneMutedWordQueries += 1;
            }
            return wrapped.__rawStmt ?? s;
          });
          trace.batches.push(capturedBatch);
          return target.batch<T>(rawStatements);
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
}

function isMutedWordExistenceCheckQuery(sql: string): boolean {
  return (
    /\bFROM\s+user_muted_words\b/i.test(sql) &&
    !/\bLEFT\s+JOIN\s+posts\b/i.test(sql) &&
    !/\bFROM\s+(?:sessions|notifications)\b/i.test(sql)
  );
}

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

async function getQueryPlan(
  db: D1Database,
  sql: string,
  params: (string | number)[] = [],
): Promise<string[]> {
  const res = await db
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .bind(...params)
    .all<{ detail: string }>();
  return (res.results ?? []).map((r) => String(r.detail));
}

describe('Notifications unread partial covering index & 2-hop D1 batching', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `np_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const viewerId = `${prefix}_viewer`;
  const actorNormalId = `${prefix}_normal`;
  const actorFollowedId = `${prefix}_followed`;
  const actorBlockedByMeId = `${prefix}_blocked_by_me`;
  const actorBlockedMeId = `${prefix}_blocked_me`;
  const actorMutedId = `${prefix}_muted`;
  const actorExpiredMuteId = `${prefix}_expired_mute`;
  const benchUserId = `${prefix}_bench_user`;

  const viewerToken = `${prefix}_viewer_tok`;
  const now = '2026-06-01T12:00:00.000Z';
  const pastIso = '2020-01-01T00:00:00.000Z';
  const futureIso = '2099-01-01T00:00:00.000Z';

  const postNormalId = `${prefix}_post_normal`;
  const postSpoilerId = `${prefix}_post_spoiler`;
  const postTagId = `${prefix}_post_tag`;
  const spoilerKeyword = `spoil_${prefix.slice(-5)}`;
  const mutedTag = `mtag_${prefix.slice(-5)}`;

  const allUserIds = [
    viewerId,
    actorNormalId,
    actorFollowedId,
    actorBlockedByMeId,
    actorBlockedMeId,
    actorMutedId,
    actorExpiredMuteId,
    benchUserId,
  ];
  const allPostIds = [postNormalId, postSpoilerId, postTagId];

  async function req(
    pathname: string,
    targetDb: D1Database,
    options: { method?: string; token?: string; body?: unknown } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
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
      { DB: targetDb } as never,
    );
  }

  async function seedViewerNotifications() {
    await db
      .prepare('DELETE FROM notifications WHERE recipient_id = ?')
      .bind(viewerId)
      .run();

    const rows: Array<{
      id: string;
      actorId: string;
      type: 'comment' | 'like' | 'follow' | 'mention' | 'repost' | 'quote';
      postId: string | null;
      preview: string;
      isRead: number;
      createdAt: string;
    }> = [
      // Visible unread notifications
      {
        id: `${prefix}_n_like_1`,
        actorId: actorNormalId,
        type: 'like',
        postId: postNormalId,
        preview: '赞了你的正常动态',
        isRead: 0,
        createdAt: '2026-06-01T12:10:00.000Z',
      },
      {
        id: `${prefix}_n_like_2`,
        actorId: actorExpiredMuteId,
        type: 'like',
        postId: postNormalId,
        preview: '已过期静音用户赞了你的动态',
        isRead: 0,
        createdAt: '2026-06-01T12:09:00.000Z',
      },
      {
        id: `${prefix}_n_comment_1`,
        actorId: actorNormalId,
        type: 'comment',
        postId: postNormalId,
        preview: '评论了你的动态',
        isRead: 0,
        createdAt: '2026-06-01T12:08:00.000Z',
      },
      {
        id: `${prefix}_n_follow_1`,
        actorId: actorFollowedId,
        type: 'follow',
        postId: null,
        preview: '关注了你',
        isRead: 0,
        createdAt: '2026-06-01T12:07:00.000Z',
      },
      // Muted-word match from stranger (hidden only when muted word rule is active)
      {
        id: `${prefix}_n_mention_spoiler`,
        actorId: actorNormalId,
        type: 'mention',
        postId: postSpoilerId,
        preview: `提到了 ${spoilerKeyword} 内容`,
        isRead: 0,
        createdAt: '2026-06-01T12:06:00.000Z',
      },
      // Muted-tag match from stranger (hidden only when muted tag rule is active)
      {
        id: `${prefix}_n_repost_tag`,
        actorId: actorNormalId,
        type: 'repost',
        postId: postTagId,
        preview: '转发了话题动态',
        isRead: 0,
        createdAt: '2026-06-01T12:05:00.000Z',
      },
      // Muted-word match from followed actor (still visible under exclude_following rule)
      {
        id: `${prefix}_n_quote_followed_spoiler`,
        actorId: actorFollowedId,
        type: 'quote',
        postId: postSpoilerId,
        preview: `已关注好友引用了 ${spoilerKeyword}`,
        isRead: 0,
        createdAt: '2026-06-01T12:04:00.000Z',
      },
      // Hidden by bidirectional block & active mute
      {
        id: `${prefix}_n_blocked_by_me`,
        actorId: actorBlockedByMeId,
        type: 'like',
        postId: postNormalId,
        preview: '被我拉黑的点赞',
        isRead: 0,
        createdAt: '2026-06-01T12:03:00.000Z',
      },
      {
        id: `${prefix}_n_blocked_me`,
        actorId: actorBlockedMeId,
        type: 'comment',
        postId: postNormalId,
        preview: '拉黑我的评论',
        isRead: 0,
        createdAt: '2026-06-01T12:02:00.000Z',
      },
      {
        id: `${prefix}_n_muted_actor`,
        actorId: actorMutedId,
        type: 'mention',
        postId: postNormalId,
        preview: '静音用户的提及',
        isRead: 0,
        createdAt: '2026-06-01T12:01:00.000Z',
      },
      // Already read notification (must never be counted as unread)
      {
        id: `${prefix}_n_already_read`,
        actorId: actorNormalId,
        type: 'like',
        postId: postNormalId,
        preview: '历史已读点赞',
        isRead: 1,
        createdAt: '2026-06-01T11:00:00.000Z',
      },
    ];

    await db.batch(
      rows.map((r) =>
        db
          .prepare(
            `INSERT INTO notifications
             (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
             VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
          )
          .bind(
            r.id,
            viewerId,
            r.actorId,
            r.type,
            r.postId,
            r.preview,
            r.isRead,
            r.createdAt,
          ),
      ),
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const tokenHash = await sha256Hex(viewerToken);
    const seedStmts: D1PreparedStatement[] = [];

    for (const uid of allUserIds) {
      seedStmts.push(
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            uid,
            `${uid}@example.com`,
            uid,
            uid.toLowerCase(),
            `seed_${uid}`,
            now,
            now,
          ),
      );
    }

    seedStmts.push(
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), viewerId, tokenHash, futureIso, now),
      db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(viewerId, actorFollowedId, now),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(viewerId, actorBlockedByMeId, now),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(actorBlockedMeId, viewerId, now),
      db
        .prepare(
          'INSERT INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at) VALUES (?, ?, 1, NULL, ?)',
        )
        .bind(viewerId, actorMutedId, now),
      db
        .prepare(
          'INSERT INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at) VALUES (?, ?, 1, ?, ?)',
        )
        .bind(viewerId, actorExpiredMuteId, pastIso, now),
      // Posts
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, '普通动态内容', '', '[]', 0, 0, ?, ?)`,
        )
        .bind(postNormalId, viewerId, now, now),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 0, 0, ?, ?)`,
        )
        .bind(
          postSpoilerId,
          viewerId,
          `包含 ${spoilerKeyword} 的动态`,
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, '只带屏蔽标签的动态', '', ?, 0, 0, ?, ?)`,
        )
        .bind(postTagId, viewerId, JSON.stringify([mutedTag]), now, now),
      db
        .prepare(
          'INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
        )
        .bind(postTagId, mutedTag, now),
      // Direct messages: 2 unread from normal actor, 1 unread from blocked actor (excluded), 1 read
      db
        .prepare(
          `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, is_read, created_at)
           VALUES (?, ?, ?, ?, 'Unread DM 1', 0, ?)`,
        )
        .bind(
          `${prefix}_dm_1`,
          `${actorNormalId}:${viewerId}`,
          actorNormalId,
          viewerId,
          now,
        ),
      db
        .prepare(
          `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, is_read, created_at)
           VALUES (?, ?, ?, ?, 'Unread DM 2', 0, ?)`,
        )
        .bind(
          `${prefix}_dm_2`,
          `${actorFollowedId}:${viewerId}`,
          actorFollowedId,
          viewerId,
          now,
        ),
      db
        .prepare(
          `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, is_read, created_at)
           VALUES (?, ?, ?, ?, 'Blocked DM', 0, ?)`,
        )
        .bind(
          `${prefix}_dm_blocked`,
          `${actorBlockedByMeId}:${viewerId}`,
          actorBlockedByMeId,
          viewerId,
          now,
        ),
      db
        .prepare(
          `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, is_read, created_at)
           VALUES (?, ?, ?, ?, 'Read DM', 1, ?)`,
        )
        .bind(
          `${prefix}_dm_read`,
          `${actorNormalId}:${viewerId}`,
          actorNormalId,
          viewerId,
          now,
        ),
    );

    await db.batch(seedStmts);
    await seedViewerNotifications();
  });

  after(async () => {
    const userPh = allUserIds.map(() => '?').join(', ');
    const postPh = allPostIds.map(() => '?').join(', ');
    await db.batch([
      db
        .prepare(
          `DELETE FROM notifications WHERE recipient_id IN (${userPh}) OR actor_id IN (${userPh})`,
        )
        .bind(...allUserIds, ...allUserIds),
      db
        .prepare(
          `DELETE FROM direct_messages WHERE sender_id IN (${userPh}) OR receiver_id IN (${userPh})`,
        )
        .bind(...allUserIds, ...allUserIds),
      db
        .prepare(
          `DELETE FROM user_notification_preferences WHERE user_id IN (${userPh})`,
        )
        .bind(...allUserIds),
      db
        .prepare(`DELETE FROM user_muted_words WHERE user_id IN (${userPh})`)
        .bind(...allUserIds),
      db
        .prepare(`DELETE FROM user_muted_threads WHERE user_id IN (${userPh})`)
        .bind(...allUserIds),
      db
        .prepare(`DELETE FROM post_tags WHERE post_id IN (${postPh})`)
        .bind(...allPostIds),
      db
        .prepare(`DELETE FROM posts WHERE id IN (${postPh})`)
        .bind(...allPostIds),
      db
        .prepare(
          `DELETE FROM user_blocks WHERE blocker_id IN (${userPh}) OR blocked_id IN (${userPh})`,
        )
        .bind(...allUserIds, ...allUserIds),
      db
        .prepare(
          `DELETE FROM user_mutes WHERE muter_id IN (${userPh}) OR muted_id IN (${userPh})`,
        )
        .bind(...allUserIds, ...allUserIds),
      db
        .prepare(
          `DELETE FROM user_follows WHERE follower_id IN (${userPh}) OR following_id IN (${userPh})`,
        )
        .bind(...allUserIds, ...allUserIds),
      db
        .prepare(`DELETE FROM sessions WHERE user_id IN (${userPh})`)
        .bind(...allUserIds),
      db
        .prepare(`DELETE FROM users WHERE id IN (${userPh})`)
        .bind(...allUserIds),
    ]);
    await disposeProxy();
  });

  it('EXPLAIN QUERY PLAN hits partial covering index idx_notifications_recipient_unread_type_actor without temp B-tree', async () => {
    // 1. Without muted words and without muted threads -> pure COVERING INDEX scan, no posts join, no TEMP B-TREE
    const noMuted = buildNotificationsUnreadByTypeQuery(viewerId, {
      nowIso: now,
      hasMutedWordRules: false,
      hasMutedThreads: false,
    });
    assert.doesNotMatch(
      noMuted.sql,
      /\bLEFT\s+JOIN\s+posts\b/i,
      `Expected no posts LEFT JOIN on fast path:\n${noMuted.sql}`,
    );
    const noMutedPlan = await getQueryPlan(db, noMuted.sql, noMuted.params);
    const noMutedPlanText = noMutedPlan.join('\n');
    assert.match(
      noMutedPlanText,
      /USING COVERING INDEX idx_notifications_recipient_unread_type_actor/,
      `Expected covering index idx_notifications_recipient_unread_type_actor:\n${noMutedPlanText}`,
    );
    assert.doesNotMatch(
      noMutedPlanText,
      /\b(?:SEARCH|SCAN)\s+p\b|sqlite_autoindex_posts_1|user_muted_threads/i,
      `Unexpected posts or user_muted_threads lookup on fast path:\n${noMutedPlanText}`,
    );
    assert.doesNotMatch(
      noMutedPlanText,
      /USE TEMP B-TREE FOR GROUP BY/i,
      `Unexpected temp B-tree for GROUP BY:\n${noMutedPlanText}`,
    );
    assert.doesNotMatch(
      noMutedPlanText,
      /SCAN n\b/i,
      `Unexpected full table scan on notifications:\n${noMutedPlanText}`,
    );

    // 2. With muted threads only -> joins posts and hits exact composite PK (user_id=? AND root_post_id=?) point lookups
    const withMutedThreads = buildNotificationsUnreadByTypeQuery(viewerId, {
      nowIso: now,
      hasMutedWordRules: false,
      hasMutedThreads: true,
    });
    const withMutedThreadsPlan = await getQueryPlan(
      db,
      withMutedThreads.sql,
      withMutedThreads.params,
    );
    const withMutedThreadsPlanText = withMutedThreadsPlan.join('\n');
    assert.match(
      withMutedThreadsPlanText,
      /USING COVERING INDEX idx_notifications_recipient_unread_type_actor/,
      `Expected covering index on notifications with muted threads:\n${withMutedThreadsPlanText}`,
    );
    assert.match(
      withMutedThreadsPlanText,
      /SEARCH umt USING COVERING INDEX sqlite_autoindex_user_muted_threads_1 \(user_id=\? AND root_post_id=\?\)/,
      `Expected exact composite PK lookup on umt:\n${withMutedThreadsPlanText}`,
    );
    assert.match(
      withMutedThreadsPlanText,
      /SEARCH umt_q USING COVERING INDEX sqlite_autoindex_user_muted_threads_1 \(user_id=\? AND root_post_id=\?\)/,
      `Expected exact composite PK lookup on umt_q:\n${withMutedThreadsPlanText}`,
    );
    assert.doesNotMatch(
      withMutedThreadsPlanText,
      /user_muted_threads_1 \(user_id=\?\)/,
      `Unexpected user_id-only range scan on user_muted_threads:\n${withMutedThreadsPlanText}`,
    );

    // 3. With muted words -> still uses indexed lookup on notifications without TEMP B-TREE or table scan
    const withMuted = buildNotificationsUnreadByTypeQuery(viewerId, {
      nowIso: now,
      hasMutedWordRules: true,
      hasMutedThreads: false,
    });
    const withMutedPlan = await getQueryPlan(
      db,
      withMuted.sql,
      withMuted.params,
    );
    const withMutedPlanText = withMutedPlan.join('\n');
    assert.match(
      withMutedPlanText,
      /SEARCH n USING (?:COVERING )?INDEX idx_notifications_recipient_/,
      `Expected indexed lookup on notifications with muted words:\n${withMutedPlanText}`,
    );
    assert.doesNotMatch(
      withMutedPlanText,
      /user_muted_threads/i,
      `Unexpected user_muted_threads lookup when hasMutedThreads=false:\n${withMutedPlanText}`,
    );
    assert.doesNotMatch(
      withMutedPlanText,
      /USE TEMP B-TREE FOR GROUP BY/i,
      `Unexpected temp B-tree for GROUP BY with muted words:\n${withMutedPlanText}`,
    );
    assert.doesNotMatch(
      withMutedPlanText,
      /SCAN n\b/i,
      `Unexpected full table scan on notifications with muted words:\n${withMutedPlanText}`,
    );
  });

  it('GET /api/notifications and /unread-count execute in <= 2 D1 round-trips with 0 standalone muted-word queries (no muted rules)', async () => {
    // Ensure no active notification muted-word rules (add an expired one and a mute_notifications=0 one to test filtering)
    await db.batch([
      db
        .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
        .bind(viewerId),
      db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
           VALUES (?, ?, ?, 'both', 'all', 1, ?, ?)`,
        )
        .bind(`${prefix}_mw_expired`, viewerId, spoilerKeyword, pastIso, now),
      db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
           VALUES (?, ?, ?, 'both', 'all', 0, NULL, ?)`,
        )
        .bind(`${prefix}_mw_feed_only`, viewerId, mutedTag, now),
    ]);

    const listTrace = createTrace();
    const listRes = await req(
      '/api/notifications',
      createTracingD1(db, listTrace),
      { token: viewerToken },
    );
    assert.equal(listRes.status, 200);
    assert.ok(
      listTrace.roundTrips <= 2,
      `Expected <= 2 round-trips for GET /api/notifications, got ${listTrace.roundTrips}`,
    );
    assert.equal(listTrace.batchCalls, 1);
    assert.equal(listTrace.standaloneMutedWordQueries, 0);
    // Verify fast path skips LEFT JOIN posts on both count & unread queries when no muted words or muted threads exist
    assert.doesNotMatch(
      listTrace.batches[0]?.[0]?.sql ?? '',
      /\bLEFT\s+JOIN\s+posts\b/i,
    );
    assert.doesNotMatch(
      listTrace.batches[0]?.[1]?.sql ?? '',
      /\bLEFT\s+JOIN\s+posts\b/i,
    );
    assert.ok(
      !listTrace.singles.some((s) => isStandaloneMutedThreadQuery(s.sql)),
      'Expected no standalone user_muted_threads query for GET /api/notifications',
    );

    const listBody = (await listRes.json()) as {
      notifications: Array<{ id: string }>;
      total: number;
      unreadCount: number;
      unreadByType: UnreadByType;
    };
    assert.equal(listBody.total, 6); // 3 likes on postNormalId grouped into 1 + 5 other visible notifications
    assert.equal(listBody.unreadCount, 7);
    assert.deepEqual(listBody.unreadByType, {
      like: 2,
      comment: 1,
      follow: 1,
      follow_request: 0,
      mention: 1,
      repost: 1,
      quote: 1,
    });

    // Verify grouped=false preserves raw ungrouped total (7 visible unread + 1 visible read = 8)
    const rawListRes = await req('/api/notifications?grouped=false', db, {
      token: viewerToken,
    });
    assert.equal(rawListRes.status, 200);
    const rawListBody = (await rawListRes.json()) as { total: number };
    assert.equal(rawListBody.total, 8);

    // Unread-count endpoint
    const ucTrace = createTrace();
    const ucRes = await req(
      '/api/notifications/unread-count',
      createTracingD1(db, ucTrace),
      { token: viewerToken },
    );
    assert.equal(ucRes.status, 200);
    assert.ok(
      ucTrace.roundTrips <= 2,
      `Expected <= 2 round-trips for GET /api/notifications/unread-count, got ${ucTrace.roundTrips}`,
    );
    assert.equal(ucTrace.batchCalls, 1);
    assert.equal(ucTrace.standaloneMutedWordQueries, 0);
    assert.doesNotMatch(
      ucTrace.batches[0]?.[0]?.sql ?? '',
      /\bLEFT\s+JOIN\s+posts\b/i,
    );
    assert.ok(
      !ucTrace.singles.some((s) => isStandaloneMutedThreadQuery(s.sql)),
      'Expected no standalone user_muted_threads query for GET /api/notifications/unread-count',
    );

    const ucBody = (await ucRes.json()) as {
      notificationsUnread: number;
      unreadByType: UnreadByType;
      messagesUnread: number;
      totalUnread: number;
    };
    assert.equal(ucBody.notificationsUnread, 7);
    assert.deepEqual(ucBody.unreadByType, listBody.unreadByType);
    assert.equal(ucBody.messagesUnread, 2); // excludes blocked sender & read DM
    assert.equal(ucBody.totalUnread, 9);

    // getNotificationsUnreadByType backward-compatibility check (without options vs with hasMutedWordRules)
    const compatUnread = await getNotificationsUnreadByType(db, viewerId);
    assert.deepEqual(compatUnread, listBody.unreadByType);

    const fastTrace = createTrace();
    const fastUnread = await getNotificationsUnreadByType(
      createTracingD1(db, fastTrace),
      viewerId,
      { hasMutedWordRules: false },
    );
    assert.deepEqual(fastUnread, listBody.unreadByType);
    assert.equal(fastTrace.roundTrips, 1);
    assert.equal(fastTrace.standaloneMutedWordQueries, 0);
  });

  it('preserves muted-word filtering semantics in <= 2 round-trips when active notification muted words exist', async () => {
    await db.batch([
      db
        .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
        .bind(viewerId),
      db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
           VALUES (?, ?, ?, 'content', 'exclude_following', 1, NULL, ?)`,
        )
        .bind(`${prefix}_mw_spoiler`, viewerId, spoilerKeyword, now),
      db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
           VALUES (?, ?, ?, 'tag', 'all', 1, ?, ?)`,
        )
        .bind(`${prefix}_mw_tag`, viewerId, mutedTag, futureIso, now),
    ]);

    const listTrace = createTrace();
    const listRes = await req(
      '/api/notifications',
      createTracingD1(db, listTrace),
      { token: viewerToken },
    );
    assert.equal(listRes.status, 200);
    assert.ok(listTrace.roundTrips <= 2);
    assert.equal(listTrace.batchCalls, 1);
    assert.equal(listTrace.standaloneMutedWordQueries, 0);

    const listBody = (await listRes.json()) as {
      notifications: Array<{ id: string }>;
      total: number;
      unreadCount: number;
      unreadByType: UnreadByType;
    };
    // Stranger spoiler mention & stranger muted-tag repost are hidden; followed quote remains visible
    // 3 likes on postNormalId grouped into 1 + comment + follow + quote = 4 groups
    assert.equal(listBody.total, 4);
    assert.equal(listBody.unreadCount, 5);
    assert.deepEqual(listBody.unreadByType, {
      like: 2,
      comment: 1,
      follow: 1,
      follow_request: 0,
      mention: 0,
      repost: 0,
      quote: 1,
    });
    const returnedIds = new Set(listBody.notifications.map((n) => n.id));
    assert.ok(!returnedIds.has(`${prefix}_n_mention_spoiler`));
    assert.ok(!returnedIds.has(`${prefix}_n_repost_tag`));
    assert.ok(returnedIds.has(`${prefix}_n_quote_followed_spoiler`));

    const ucTrace = createTrace();
    const ucRes = await req(
      '/api/notifications/unread-count',
      createTracingD1(db, ucTrace),
      { token: viewerToken },
    );
    assert.equal(ucRes.status, 200);
    assert.ok(ucTrace.roundTrips <= 2);
    assert.equal(ucTrace.batchCalls, 1);
    assert.equal(ucTrace.standaloneMutedWordQueries, 0);

    const ucBody = (await ucRes.json()) as {
      notificationsUnread: number;
      unreadByType: UnreadByType;
      messagesUnread: number;
      totalUnread: number;
    };
    assert.equal(ucBody.notificationsUnread, 5);
    assert.deepEqual(ucBody.unreadByType, listBody.unreadByType);
    assert.equal(ucBody.totalUnread, 7);
  });

  it('POST /api/notifications/read executes UPDATE before unread SELECT in a single DB.batch (<= 2 round-trips) for ids, type, and all', async () => {
    // Keep active muted words from previous test; re-seed clean notifications
    await seedViewerNotifications();

    // 1. Mark single ID as read
    const idsTrace = createTrace();
    const idsRes = await req(
      '/api/notifications/read',
      createTracingD1(db, idsTrace),
      {
        method: 'POST',
        token: viewerToken,
        body: { ids: [`${prefix}_n_like_1`] },
      },
    );
    assert.equal(idsRes.status, 200);
    assert.ok(
      idsTrace.roundTrips <= 2,
      `Expected <= 2 round-trips for read by ids, got ${idsTrace.roundTrips}`,
    );
    assert.equal(idsTrace.batchCalls, 1);
    assert.equal(idsTrace.standaloneMutedWordQueries, 0);
    assert.equal(idsTrace.batches[0]?.length, 2);
    assert.match(idsTrace.batches[0]?.[0]?.sql ?? '', /^UPDATE notifications/i);
    assert.match(idsTrace.batches[0]?.[1]?.sql ?? '', /^SELECT n\.type/i);

    const idsBody = (await idsRes.json()) as {
      ok: boolean;
      unreadCount: number;
      unreadByType: UnreadByType;
    };
    assert.equal(idsBody.ok, true);
    assert.equal(idsBody.unreadCount, 4);
    assert.equal(idsBody.unreadByType.like, 1);

    // 2. Mark category ('like') as read
    const typeTrace = createTrace();
    const typeRes = await req(
      '/api/notifications/read',
      createTracingD1(db, typeTrace),
      {
        method: 'POST',
        token: viewerToken,
        body: { type: 'like' },
      },
    );
    assert.equal(typeRes.status, 200);
    assert.ok(typeTrace.roundTrips <= 2);
    assert.equal(typeTrace.batchCalls, 1);
    assert.equal(typeTrace.standaloneMutedWordQueries, 0);
    assert.match(
      typeTrace.batches[0]?.[0]?.sql ?? '',
      /^UPDATE notifications/i,
    );
    assert.match(typeTrace.batches[0]?.[1]?.sql ?? '', /^SELECT n\.type/i);

    const typeBody = (await typeRes.json()) as {
      ok: boolean;
      unreadCount: number;
      unreadByType: UnreadByType;
    };
    assert.equal(typeBody.ok, true);
    assert.equal(typeBody.unreadCount, 3);
    assert.equal(typeBody.unreadByType.like, 0);

    // 3. Mark all as read (all: true)
    const allTrace = createTrace();
    const allRes = await req(
      '/api/notifications/read',
      createTracingD1(db, allTrace),
      {
        method: 'POST',
        token: viewerToken,
        body: { all: true },
      },
    );
    assert.equal(allRes.status, 200);
    assert.ok(allTrace.roundTrips <= 2);
    assert.equal(allTrace.batchCalls, 1);
    assert.equal(allTrace.standaloneMutedWordQueries, 0);
    assert.match(allTrace.batches[0]?.[0]?.sql ?? '', /^UPDATE notifications/i);
    assert.match(allTrace.batches[0]?.[1]?.sql ?? '', /^SELECT n\.type/i);

    const allBody = (await allRes.json()) as {
      ok: boolean;
      unreadCount: number;
      unreadByType: UnreadByType;
    };
    assert.equal(allBody.ok, true);
    assert.equal(allBody.unreadCount, 0);
    assert.deepEqual(allBody.unreadByType, {
      like: 0,
      comment: 0,
      follow: 0,
      follow_request: 0,
      mention: 0,
      repost: 0,
      quote: 0,
    });
  });

  it('gates posts join via folded hasMutedThreads without extra round-trips and reacts immediately on mute/unmute', async () => {
    await db.batch([
      db
        .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
        .bind(viewerId),
      db
        .prepare('DELETE FROM user_muted_threads WHERE user_id = ?')
        .bind(viewerId),
    ]);
    await seedViewerNotifications();

    // Mute postNormalId (no muted words active) -> must engage posts LEFT JOIN and filter 3 unread + 1 read on postNormalId
    await db
      .prepare(
        'INSERT INTO user_muted_threads (user_id, root_post_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(viewerId, postNormalId, now)
      .run();

    try {
      const listTrace = createTrace();
      const listRes = await req(
        '/api/notifications',
        createTracingD1(db, listTrace),
        { token: viewerToken },
      );
      assert.equal(listRes.status, 200);
      assert.ok(listTrace.roundTrips <= 2);
      assert.equal(listTrace.batchCalls, 1);
      assert.equal(listTrace.standaloneMutedWordQueries, 0);
      assert.ok(
        !listTrace.singles.some((s) => isStandaloneMutedThreadQuery(s.sql)),
      );
      assert.match(
        listTrace.batches[0]?.[0]?.sql ?? '',
        /\bLEFT\s+JOIN\s+posts\b/i,
      );
      assert.match(
        listTrace.batches[0]?.[1]?.sql ?? '',
        /\bLEFT\s+JOIN\s+posts\b/i,
      );

      const listBody = (await listRes.json()) as {
        notifications: Array<{ id: string }>;
        total: number;
        unreadCount: number;
        unreadByType: UnreadByType;
      };
      // 8 visible total - 4 on postNormalId (2 unread likes, 1 unread comment, 1 read like) = 4
      assert.equal(listBody.total, 4);
      assert.equal(listBody.unreadCount, 4);
      assert.deepEqual(listBody.unreadByType, {
        like: 0,
        comment: 0,
        follow: 1,
        follow_request: 0,
        mention: 1,
        repost: 1,
        quote: 1,
      });

      const ucTrace = createTrace();
      const ucRes = await req(
        '/api/notifications/unread-count',
        createTracingD1(db, ucTrace),
        { token: viewerToken },
      );
      assert.equal(ucRes.status, 200);
      assert.ok(ucTrace.roundTrips <= 2);
      assert.equal(ucTrace.batchCalls, 1);
      assert.deepEqual(
        ((await ucRes.json()) as { unreadByType: UnreadByType }).unreadByType,
        listBody.unreadByType,
      );

      // Internal non-session callers (omitting flags or omitting hasMutedThreads) must also exclude muted threads
      const autoDetectUnread = await getNotificationsUnreadByType(db, viewerId);
      assert.deepEqual(autoDetectUnread, listBody.unreadByType);

      const fallbackTrace = createTrace();
      const fallbackUnread = await getNotificationsUnreadByType(
        createTracingD1(db, fallbackTrace),
        viewerId,
        { hasMutedWordRules: false },
      );
      assert.deepEqual(fallbackUnread, listBody.unreadByType);
      assert.equal(fallbackTrace.roundTrips, 1);

      // POST /api/notifications/read also respects folded hasMutedThreads in <= 2 round-trips
      const readTrace = createTrace();
      const readRes = await req(
        '/api/notifications/read',
        createTracingD1(db, readTrace),
        {
          method: 'POST',
          token: viewerToken,
          body: { ids: [`${prefix}_n_follow_1`] },
        },
      );
      assert.equal(readRes.status, 200);
      assert.ok(readTrace.roundTrips <= 2);
      assert.equal(readTrace.batchCalls, 1);
      const readBody = (await readRes.json()) as {
        unreadCount: number;
        unreadByType: UnreadByType;
      };
      assert.equal(readBody.unreadCount, 3);
      assert.equal(readBody.unreadByType.follow, 0);
    } finally {
      await db
        .prepare('DELETE FROM user_muted_threads WHERE user_id = ?')
        .bind(viewerId)
        .run();
    }

    // Immediately after removing last muted thread, fast path (no posts LEFT JOIN) is restored
    const restoredTrace = createTrace();
    const restoredRes = await req(
      '/api/notifications/unread-count',
      createTracingD1(db, restoredTrace),
      { token: viewerToken },
    );
    assert.equal(restoredRes.status, 200);
    assert.ok(restoredTrace.roundTrips <= 2);
    assert.doesNotMatch(
      restoredTrace.batches[0]?.[0]?.sql ?? '',
      /\bLEFT\s+JOIN\s+posts\b/i,
    );
    const restoredBody = (await restoredRes.json()) as {
      notificationsUnread: number;
    };
    // 7 original unread - 1 follow marked read = 6
    assert.equal(restoredBody.notificationsUnread, 6);
  });

  it('bounds rows_read to unread rows only even when user has 1,000+ historical read notifications', async () => {
    const types = ['like', 'comment', 'follow', 'mention', 'repost', 'quote'];
    const totalRead = 1000;
    const totalUnread = 20;

    for (let offset = 0; offset < totalRead + totalUnread; offset += 250) {
      const stmts: D1PreparedStatement[] = [];
      const end = Math.min(offset + 250, totalRead + totalUnread);
      for (let i = offset; i < end; i += 1) {
        const isRead = i < totalRead ? 1 : 0;
        stmts.push(
          db
            .prepare(
              `INSERT INTO notifications
               (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
               VALUES (?, ?, ?, ?, NULL, NULL, ?, ?, ?)`,
            )
            .bind(
              `${prefix}_bench_n_${i}`,
              benchUserId,
              actorNormalId,
              types[i % types.length],
              `bench ${i}`,
              isRead,
              now,
            ),
        );
      }
      await db.batch(stmts);
    }

    const res = await buildNotificationsUnreadByTypeStatement(db, benchUserId, {
      nowIso: now,
      hasMutedWordRules: false,
    }).all<{ type: string; cnt: number }>();

    const totalCount = (res.results ?? []).reduce(
      (acc, r) => acc + Number(r.cnt ?? 0),
      0,
    );
    assert.equal(totalCount, totalUnread);

    const rowsRead = Number(res.meta?.rows_read ?? 0);
    assert.ok(
      rowsRead > 0 && rowsRead <= totalUnread * 2,
      `Expected rows_read to be bounded near ${totalUnread} unread rows (not ${totalRead + totalUnread}), got ${rowsRead}`,
    );
  });

  it('createOrUpdateNotification executes in 3 D1 round-trips without active muted words (create & deduplicate) and uses covering-index fast path', async () => {
    await db.batch([
      db
        .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
        .bind(viewerId),
      db
        .prepare('DELETE FROM user_muted_threads WHERE user_id = ?')
        .bind(viewerId),
      db
        .prepare('DELETE FROM user_notification_preferences WHERE user_id = ?')
        .bind(viewerId),
      // Expired & feed-only rules must NOT trigger the 4th round-trip
      db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
           VALUES (?, ?, ?, 'both', 'all', 1, ?, ?)`,
        )
        .bind(
          `${prefix}_mw_wr_expired`,
          viewerId,
          spoilerKeyword,
          pastIso,
          now,
        ),
      db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
           VALUES (?, ?, ?, 'both', 'all', 0, NULL, ?)`,
        )
        .bind(`${prefix}_mw_wr_feed_only`, viewerId, mutedTag, now),
    ]);
    await seedViewerNotifications();

    const realtime = createMockRealtimeTracker();

    // 1. Create new comment notification -> 3 round-trips (precheck batch + INSERT + post-write batch)
    const createNotifTrace = createTrace();
    await createOrUpdateNotification(
      {
        DB: createTracingD1(db, createNotifTrace),
        USER_REALTIME: realtime.namespace,
      },
      {
        recipientId: viewerId,
        actorId: actorNormalId,
        type: 'comment',
        postId: postNormalId,
        contentPreview: '新的测试评论内容',
      },
    );

    assert.equal(createNotifTrace.roundTrips, 3);
    assert.equal(createNotifTrace.batchCalls, 2);
    assert.equal(createNotifTrace.singleCalls, 1);
    assert.match(
      createNotifTrace.singles[0]?.sql ?? '',
      /^INSERT INTO notifications/i,
    );

    const createAllSqls = [
      ...createNotifTrace.batches.flat().map((s) => s.sql),
      ...createNotifTrace.singles.map((s) => s.sql),
    ];
    assert.equal(
      createAllSqls.filter(isMutedWordExistenceCheckQuery).length,
      1,
      'Expected exactly 1 hasActiveMutedWords check in precheck batch',
    );
    // Post-write unread-by-type statement takes covering-index fast path (no LEFT JOIN posts)
    assert.doesNotMatch(
      createNotifTrace.batches[1]?.[1]?.sql ?? '',
      /\bLEFT\s+JOIN\s+posts\b/i,
    );

    assert.equal(realtime.pushedEvents.length, 1);
    const createPayload = realtime.pushedEvents[0]?.payload as {
      type: string;
      notification: { type: string; contentPreview: string };
      unreadCount: number;
      unreadByType: UnreadByType;
    };
    assert.equal(createPayload.type, 'notification:new');
    assert.equal(createPayload.notification.type, 'comment');
    assert.equal(createPayload.notification.contentPreview, '新的测试评论内容');
    assert.equal(createPayload.unreadCount, 8);
    assert.equal(createPayload.unreadByType.comment, 2);

    // 2. Deduplicate existing unread like notification -> 3 round-trips (precheck batch + UPDATE + post-write batch)
    realtime.clear();
    const dedupeLikeTrace = createTrace();
    await createOrUpdateNotification(
      {
        DB: createTracingD1(db, dedupeLikeTrace),
        USER_REALTIME: realtime.namespace,
      },
      {
        recipientId: viewerId,
        actorId: actorNormalId,
        type: 'like',
        postId: postNormalId,
        contentPreview: '更新后的点赞预览',
      },
    );

    assert.equal(dedupeLikeTrace.roundTrips, 3);
    assert.equal(dedupeLikeTrace.batchCalls, 2);
    assert.equal(dedupeLikeTrace.singleCalls, 1);
    assert.match(
      dedupeLikeTrace.singles[0]?.sql ?? '',
      /^UPDATE notifications/i,
    );
    assert.equal(realtime.pushedEvents.length, 1);
    const dedupeLikePayload = realtime.pushedEvents[0]?.payload as {
      notification: { id: string; contentPreview: string };
      unreadCount: number;
      unreadByType: UnreadByType;
    };
    assert.equal(dedupeLikePayload.notification.id, `${prefix}_n_like_1`);
    assert.equal(
      dedupeLikePayload.notification.contentPreview,
      '更新后的点赞预览',
    );
    assert.equal(dedupeLikePayload.unreadCount, 8);
    assert.equal(dedupeLikePayload.unreadByType.like, 2);

    // 3. Deduplicate existing unread follow notification -> 3 round-trips
    realtime.clear();
    const dedupeFollowTrace = createTrace();
    await createOrUpdateNotification(
      {
        DB: createTracingD1(db, dedupeFollowTrace),
        USER_REALTIME: realtime.namespace,
      },
      {
        recipientId: viewerId,
        actorId: actorFollowedId,
        type: 'follow',
        contentPreview: '再次关注了你',
      },
    );

    assert.equal(dedupeFollowTrace.roundTrips, 3);
    assert.equal(dedupeFollowTrace.batchCalls, 2);
    assert.match(
      dedupeFollowTrace.singles[0]?.sql ?? '',
      /^UPDATE notifications/i,
    );
    assert.equal(realtime.pushedEvents.length, 1);
    const dedupeFollowPayload = realtime.pushedEvents[0]?.payload as {
      notification: { id: string; contentPreview: string };
      unreadCount: number;
    };
    assert.equal(dedupeFollowPayload.notification.id, `${prefix}_n_follow_1`);
    assert.equal(dedupeFollowPayload.unreadCount, 8);
  });

  it('createOrUpdateNotification executes in <= 4 D1 round-trips with active muted words and never duplicates hasActiveMutedWords', async () => {
    await db.batch([
      db
        .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
        .bind(viewerId),
      db
        .prepare('DELETE FROM user_muted_threads WHERE user_id = ?')
        .bind(viewerId),
      db
        .prepare('DELETE FROM user_notification_preferences WHERE user_id = ?')
        .bind(viewerId),
      db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
           VALUES (?, ?, ?, 'content', 'exclude_following', 1, NULL, ?)`,
        )
        .bind(`${prefix}_mw_wr_spoiler`, viewerId, spoilerKeyword, now),
      db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
           VALUES (?, ?, ?, 'tag', 'all', 1, ?, ?)`,
        )
        .bind(`${prefix}_mw_wr_tag`, viewerId, mutedTag, futureIso, now),
    ]);
    await seedViewerNotifications();

    const realtime = createMockRealtimeTracker();

    // 1. Active muted words exist, notification does NOT match -> 4 round-trips (precheck + INSERT + match + post-write)
    const passTrace = createTrace();
    await createOrUpdateNotification(
      { DB: createTracingD1(db, passTrace), USER_REALTIME: realtime.namespace },
      {
        recipientId: viewerId,
        actorId: actorNormalId,
        type: 'comment',
        postId: postNormalId,
        contentPreview: '不含屏蔽词的正常评论',
      },
    );

    assert.equal(passTrace.roundTrips, 4);
    assert.equal(passTrace.batchCalls, 2);
    assert.equal(passTrace.singleCalls, 2);
    const passAllSqls = [
      ...passTrace.batches.flat().map((s) => s.sql),
      ...passTrace.singles.map((s) => s.sql),
    ];
    assert.equal(
      passAllSqls.filter(isMutedWordExistenceCheckQuery).length,
      1,
      'Expected exactly 1 hasActiveMutedWords check across entire call chain',
    );
    assert.equal(realtime.pushedEvents.length, 1);
    const passPayload = realtime.pushedEvents[0]?.payload as {
      unreadCount: number;
      unreadByType: UnreadByType;
    };
    // 5 visible unread from seed (spoiler mention & muted-tag repost excluded) + 1 new comment = 6
    assert.equal(passPayload.unreadCount, 6);
    assert.equal(passPayload.unreadByType.comment, 2);
    assert.equal(passPayload.unreadByType.mention, 0);
    assert.equal(passPayload.unreadByType.repost, 0);

    // 2. Active muted words exist and notification matches content keyword -> 3 round-trips, push suppressed
    realtime.clear();
    const suppressContentTrace = createTrace();
    await createOrUpdateNotification(
      {
        DB: createTracingD1(db, suppressContentTrace),
        USER_REALTIME: realtime.namespace,
      },
      {
        recipientId: viewerId,
        actorId: actorNormalId,
        type: 'comment',
        postId: postNormalId,
        contentPreview: `触发 ${spoilerKeyword} 的评论`,
      },
    );

    assert.equal(suppressContentTrace.roundTrips, 3);
    assert.equal(suppressContentTrace.batchCalls, 1);
    assert.equal(realtime.pushedEvents.length, 0);

    // 3. Active muted words exist and post matches muted tag -> 3 round-trips, push suppressed
    realtime.clear();
    const suppressTagTrace = createTrace();
    await createOrUpdateNotification(
      {
        DB: createTracingD1(db, suppressTagTrace),
        USER_REALTIME: realtime.namespace,
      },
      {
        recipientId: viewerId,
        actorId: actorNormalId,
        type: 'like',
        postId: postTagId,
        contentPreview: '赞了带屏蔽标签的动态',
      },
    );

    assert.equal(suppressTagTrace.roundTrips, 3);
    assert.equal(suppressTagTrace.batchCalls, 1);
    assert.equal(realtime.pushedEvents.length, 0);
  });

  it('createOrUpdateNotification returns in 1 D1 round-trip on block/mute/preference/thread-mute interception and preserves hasMutedThreads gating', async () => {
    const quoteOfNormalPostId = `${prefix}_post_quote_normal`;
    await db.batch([
      db
        .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
        .bind(viewerId),
      db
        .prepare('DELETE FROM user_muted_threads WHERE user_id = ?')
        .bind(viewerId),
      db
        .prepare('DELETE FROM user_notification_preferences WHERE user_id = ?')
        .bind(viewerId),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, quoted_post_id, created_at, updated_at)
           VALUES (?, ?, '引用普通动态', '', '[]', 0, 0, ?, ?, ?)`,
        )
        .bind(quoteOfNormalPostId, actorNormalId, postNormalId, now, now),
    ]);
    await seedViewerNotifications();

    const realtime = createMockRealtimeTracker();

    try {
      // 1. Blocked by me -> 1 round-trip
      const blockedByMeTrace = createTrace();
      await createOrUpdateNotification(
        {
          DB: createTracingD1(db, blockedByMeTrace),
          USER_REALTIME: realtime.namespace,
        },
        {
          recipientId: viewerId,
          actorId: actorBlockedByMeId,
          type: 'comment',
          postId: postNormalId,
          contentPreview: '被拉黑评论',
        },
      );
      assert.equal(blockedByMeTrace.roundTrips, 1);
      assert.equal(blockedByMeTrace.batchCalls, 1);
      assert.equal(blockedByMeTrace.singleCalls, 0);
      assert.equal(realtime.pushedEvents.length, 0);

      // 2. Blocked me -> 1 round-trip
      const blockedMeTrace = createTrace();
      await createOrUpdateNotification(
        {
          DB: createTracingD1(db, blockedMeTrace),
          USER_REALTIME: realtime.namespace,
        },
        {
          recipientId: viewerId,
          actorId: actorBlockedMeId,
          type: 'comment',
          postId: postNormalId,
          contentPreview: '反向拉黑评论',
        },
      );
      assert.equal(blockedMeTrace.roundTrips, 1);
      assert.equal(blockedMeTrace.singleCalls, 0);
      assert.equal(realtime.pushedEvents.length, 0);

      // 3. Muted with mute_notifications = 1 -> 1 round-trip
      const mutedTrace = createTrace();
      await createOrUpdateNotification(
        {
          DB: createTracingD1(db, mutedTrace),
          USER_REALTIME: realtime.namespace,
        },
        {
          recipientId: viewerId,
          actorId: actorMutedId,
          type: 'mention',
          postId: postNormalId,
          contentPreview: '静音用户提及',
        },
      );
      assert.equal(mutedTrace.roundTrips, 1);
      assert.equal(mutedTrace.singleCalls, 0);
      assert.equal(realtime.pushedEvents.length, 0);

      // 4. Preference disabled (like = false) & onlyFromFollowing -> 1 round-trip each
      await db
        .prepare(
          `INSERT INTO user_notification_preferences
           (user_id, allow_like, allow_comment, allow_mention, allow_repost, allow_quote, allow_follow, only_from_following, updated_at)
           VALUES (?, 0, 1, 1, 1, 1, 1, 1, ?)`,
        )
        .bind(viewerId, now)
        .run();

      const prefDisabledTrace = createTrace();
      await createOrUpdateNotification(
        {
          DB: createTracingD1(db, prefDisabledTrace),
          USER_REALTIME: realtime.namespace,
        },
        {
          recipientId: viewerId,
          actorId: actorFollowedId,
          type: 'like',
          postId: postNormalId,
          contentPreview: '关闭点赞偏好',
        },
      );
      assert.equal(prefDisabledTrace.roundTrips, 1);
      assert.equal(prefDisabledTrace.singleCalls, 0);

      const onlyFollowingTrace = createTrace();
      await createOrUpdateNotification(
        {
          DB: createTracingD1(db, onlyFollowingTrace),
          USER_REALTIME: realtime.namespace,
        },
        {
          recipientId: viewerId,
          actorId: actorNormalId,
          type: 'comment',
          postId: postNormalId,
          contentPreview: '未关注用户评论',
        },
      );
      assert.equal(onlyFollowingTrace.roundTrips, 1);
      assert.equal(onlyFollowingTrace.singleCalls, 0);
      assert.equal(realtime.pushedEvents.length, 0);

      // Reset preferences, mute postNormalId thread
      await db.batch([
        db
          .prepare(
            'DELETE FROM user_notification_preferences WHERE user_id = ?',
          )
          .bind(viewerId),
        db
          .prepare(
            'INSERT INTO user_muted_threads (user_id, root_post_id, created_at) VALUES (?, ?, ?)',
          )
          .bind(viewerId, postNormalId, now),
      ]);

      // 5. Direct post thread muted -> 1 round-trip
      const threadMutedTrace = createTrace();
      await createOrUpdateNotification(
        {
          DB: createTracingD1(db, threadMutedTrace),
          USER_REALTIME: realtime.namespace,
        },
        {
          recipientId: viewerId,
          actorId: actorNormalId,
          type: 'comment',
          postId: postNormalId,
          contentPreview: '静音主题下的评论',
        },
      );
      assert.equal(threadMutedTrace.roundTrips, 1);
      assert.equal(threadMutedTrace.singleCalls, 0);
      assert.equal(realtime.pushedEvents.length, 0);

      // 6. Quote of muted thread -> 1 round-trip
      const quoteMutedTrace = createTrace();
      await createOrUpdateNotification(
        {
          DB: createTracingD1(db, quoteMutedTrace),
          USER_REALTIME: realtime.namespace,
        },
        {
          recipientId: viewerId,
          actorId: actorNormalId,
          type: 'quote',
          postId: quoteOfNormalPostId,
          contentPreview: '引用了静音主题',
        },
      );
      assert.equal(quoteMutedTrace.roundTrips, 1);
      assert.equal(quoteMutedTrace.singleCalls, 0);
      assert.equal(realtime.pushedEvents.length, 0);

      // 7. Follow notification while postNormalId is muted -> 3 round-trips, AND post-write unreadByType
      //    must engage hasMutedThreads=true to exclude the 3 unread notifications on muted postNormalId
      const followWithMutedThreadTrace = createTrace();
      await createOrUpdateNotification(
        {
          DB: createTracingD1(db, followWithMutedThreadTrace),
          USER_REALTIME: realtime.namespace,
        },
        {
          recipientId: viewerId,
          actorId: actorNormalId,
          type: 'follow',
          contentPreview: '新关注者关注了你',
        },
      );
      assert.equal(followWithMutedThreadTrace.roundTrips, 3);
      assert.equal(followWithMutedThreadTrace.batchCalls, 2);
      assert.match(
        followWithMutedThreadTrace.batches[1]?.[1]?.sql ?? '',
        /\bLEFT\s+JOIN\s+posts\b/i,
      );
      assert.equal(realtime.pushedEvents.length, 1);
      const followPayload = realtime.pushedEvents[0]?.payload as {
        unreadCount: number;
        unreadByType: UnreadByType;
      };
      // 7 seeded visible unread - 3 on muted postNormalId + 1 new follow = 5
      assert.equal(followPayload.unreadCount, 5);
      assert.deepEqual(followPayload.unreadByType, {
        like: 0,
        comment: 0,
        follow: 2,
        follow_request: 0,
        mention: 1,
        repost: 1,
        quote: 1,
      });
    } finally {
      await db.batch([
        db
          .prepare('DELETE FROM user_muted_threads WHERE user_id = ?')
          .bind(viewerId),
        db
          .prepare(
            'DELETE FROM user_notification_preferences WHERE user_id = ?',
          )
          .bind(viewerId),
        db.prepare('DELETE FROM posts WHERE id = ?').bind(quoteOfNormalPostId),
      ]);
    }
  });
});

describe('NotificationsView memoization & immutable reference isolation', () => {
  it('keeps unaffected notification object references strictly equal on single-item read and incoming merge', async () => {
    const {
      applyNotificationReadEvent,
      getNotificationItemKey,
      mergeIncomingNotification,
    } = await import('../client/src/lib/notificationGrouping');

    const items = Array.from({ length: 5 }, (_, idx) => ({
      id: `notif-${idx + 1}`,
      groupKey: idx === 0 ? 'like:post-grouped' : undefined,
      type: (idx === 0 ? 'like' : 'comment') as 'like' | 'comment',
      isRead: false,
      contentPreview: `通知内容 ${idx + 1}`,
      createdAt: `2026-06-01T12:0${idx}:00.000Z`,
      actor: {
        id: `actor-${idx + 1}`,
        nickname: `用户${idx + 1}`,
        avatarSeed: `seed-${idx + 1}`,
      },
      actors:
        idx === 0
          ? [
              { id: 'actor-1', nickname: '用户1', avatarSeed: 'seed-1' },
              { id: 'actor-1b', nickname: '用户1B', avatarSeed: 'seed-1b' },
            ]
          : undefined,
      actorCount: idx === 0 ? 2 : 1,
      post: { id: idx === 0 ? 'post-grouped' : `post-${idx + 1}` },
    }));

    // 1. Marking a single notification read only changes target item reference (O(1) React.memo invalidation)
    const afterSingleRead = applyNotificationReadEvent(items, {
      ids: ['notif-3'],
    });
    assert.notEqual(afterSingleRead[2], items[2]);
    assert.equal(afterSingleRead[2].isRead, true);
    assert.equal(afterSingleRead[0], items[0]);
    assert.equal(afterSingleRead[1], items[1]);
    assert.equal(afterSingleRead[3], items[3]);
    assert.equal(afterSingleRead[4], items[4]);

    // 2. Marking a grouped notification read by groupKey only changes the grouped item reference
    const groupedKey = getNotificationItemKey(items[0]);
    const afterGroupRead = applyNotificationReadEvent(items, {
      groupKey: groupedKey,
    });
    assert.notEqual(afterGroupRead[0], items[0]);
    assert.equal(afterGroupRead[0].isRead, true);
    for (let i = 1; i < items.length; i += 1) {
      assert.equal(afterGroupRead[i], items[i]);
    }

    // 3. Merging an incoming notification into an existing group preserves all other item references
    const merged = mergeIncomingNotification(items, {
      id: 'notif-new-like',
      groupKey: 'like:post-grouped',
      type: 'like',
      isRead: false,
      contentPreview: '赞了你的动态',
      createdAt: '2026-06-01T12:20:00.000Z',
      actor: { id: 'actor-99', nickname: '新点赞用户', avatarSeed: 'seed-99' },
      actors: [
        { id: 'actor-99', nickname: '新点赞用户', avatarSeed: 'seed-99' },
      ],
      actorCount: 1,
      post: { id: 'post-grouped' },
    });
    assert.equal(merged.mergedIntoExisting, true);
    assert.equal(merged.items.length, items.length);
    assert.notEqual(merged.items[0], items[0]);
    assert.equal(merged.items[0].actorCount, 3);
    for (let i = 1; i < items.length; i += 1) {
      assert.equal(merged.items[i], items[i]);
    }
  });

  it('extracts React.memo NotificationListItem, caches panelId, preserves PR #546 lazy boundaries and interaction invariants', async () => {
    const fs = await import('node:fs');
    const source = fs.readFileSync(
      path.resolve(
        process.cwd(),
        'client/src/components/NotificationsView.tsx',
      ),
      'utf8',
    );

    // React.memo on NotificationsView & NotificationListItem
    assert.match(
      source,
      /export const NotificationListItem = React\.memo\(/,
      'NotificationListItem must be wrapped with React.memo',
    );
    assert.match(
      source,
      /export const NotificationsView = React\.memo\(/,
      'NotificationsView must be wrapped with React.memo',
    );

    // Cached panelId computation via useMemo
    assert.match(
      source,
      /const panelId = React\.useMemo\(\s*\(\) => `notif-group-actors-\$\{itemKey\.replace\(\/\[\^a-zA-Z0-9_-\]\/g, '_'\)\}`/,
      'panelId must be cached with React.useMemo inside NotificationListItem',
    );

    // PR #546 lazy boundaries preserved
    assert.match(source, /<LazyDialogBoundary[\s\S]*?<LazyConfirmDialog/);
    assert.match(
      source,
      /<LazyDialogBoundary[\s\S]*?<LazyNotificationPreferencesDialog/,
    );

    // Per-item props passed instead of whole state maps
    assert.match(
      source,
      /<NotificationListItem[\s\S]*?expandedState=\{expandedState\}/,
    );
    assert.match(
      source,
      /<NotificationListItem[\s\S]*?filteredBusyAction=\{filteredActionBusyIds\[item\.id\]\}/,
    );
    assert.match(
      source,
      /<NotificationListItem[\s\S]*?requestBusyAction=\{requestActionBusyIds\[item\.actor\.id\]\}/,
    );
    assert.doesNotMatch(
      source,
      /<NotificationListItem[\s\S]*?(expandedGroups|filteredActionBusyIds|requestActionBusyIds)=\{/,
    );

    // Key interaction invariants preserved
    assert.match(source, /data-group-key=\{itemKey\}/);
    assert.match(source, /data-testid="notification-group-actors-panel"/);
    assert.match(
      source,
      /closest\(\s*'\[data-testid="notification-group-actors-panel"\]'\s*,?\s*\)/,
    );
    assert.match(source, /tabIndex=\{isDeletedPost \? undefined : 0\}/);
    assert.match(source, /role=\{isDeletedPost \? undefined : 'button'\}/);
    assert.match(
      source,
      /onKeyDown=\{isDeletedPost \? undefined : handleArticleKeyDown\}/,
    );
  });
});
