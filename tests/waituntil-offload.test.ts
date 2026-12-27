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
import { runInBackground } from '../src/lib/background';
import type { RealtimeServerEvent } from '../src/lib/realtime';
import { messageRoutes } from '../src/routes/messages';
import { notificationRoutes } from '../src/routes/notifications';
import { postRoutes } from '../src/routes/posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

let responseCompletedCallback: (() => void) | null = null;

const app = new Hono<AppEnv>();
app.use('*', async (_c, next) => {
  await next();
  responseCompletedCallback?.();
});
app.route('/api/posts', postRoutes);
app.route('/api/users', userRoutes);
app.route('/api/messages', messageRoutes);
app.route('/api/notifications', notificationRoutes);

interface D1Stats {
  roundTrips: number;
  statementsExecuted: number;
  sqls: string[];
  frozen: boolean;
}

function createD1Stats(): D1Stats {
  return {
    roundTrips: 0,
    statementsExecuted: 0,
    sqls: [],
    frozen: false,
  };
}

function createInstrumentedD1(rawDb: D1Database, stats: D1Stats): D1Database {
  function recordSingle(sql: string) {
    if (!stats.frozen) {
      stats.roundTrips += 1;
      stats.statementsExecuted += 1;
      stats.sqls.push(sql);
    }
  }

  function wrapStatement(
    stmt: D1PreparedStatement,
    sql: string,
  ): D1PreparedStatement {
    return new Proxy(stmt, {
      get(target, prop, receiver) {
        if (prop === 'bind') {
          return (...values: unknown[]) => {
            const bound = target.bind(...values);
            return wrapStatement(bound, sql);
          };
        }
        if (
          prop === 'first' ||
          prop === 'all' ||
          prop === 'run' ||
          prop === 'raw'
        ) {
          return (...args: unknown[]) => {
            recordSingle(sql);
            return (target[prop] as (...a: unknown[]) => unknown)(...args);
          };
        }
        if (prop === '__rawStmt') return target;
        if (prop === '__sql') return sql;
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });
  }

  return new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === 'prepare') {
        return (query: string) => wrapStatement(target.prepare(query), query);
      }
      if (prop === 'batch') {
        return <T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
          if (!stats.frozen) {
            stats.roundTrips += 1;
            stats.statementsExecuted += statements.length;
          }
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
            };
            if (!stats.frozen && wrapped.__sql) {
              stats.sqls.push(wrapped.__sql);
            }
            return wrapped.__rawStmt ?? s;
          });
          return target.batch<T>(rawStatements);
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
}

interface RealtimePushRecord {
  userId: string;
  event: RealtimeServerEvent;
}

function createMockRealtimeNamespace() {
  const pushes: RealtimePushRecord[] = [];
  let fetchCalls = 0;
  let responsePathFetchCalls = 0;
  let responseFrozen = false;
  let gatePromise: Promise<void> | null = null;
  let releaseGate: (() => void) | null = null;

  const namespace = {
    idFromName(name: string) {
      return { name } as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get(id: { name?: string }) {
      const userId = id.name ?? '';
      return {
        async fetch(_input: RequestInfo | URL, init?: RequestInit) {
          if (gatePromise) {
            await gatePromise;
          }
          fetchCalls += 1;
          if (!responseFrozen) {
            responsePathFetchCalls += 1;
          }
          const bodyText = typeof init?.body === 'string' ? init.body : '{}';
          const event = JSON.parse(bodyText) as RealtimeServerEvent;
          pushes.push({ userId, event });
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        },
      };
    },
  } as unknown as DurableObjectNamespace;

  return {
    namespace,
    pushes,
    getFetchCalls: () => fetchCalls,
    getResponsePathFetchCalls: () => responsePathFetchCalls,
    freezeResponsePath() {
      responseFrozen = true;
    },
    holdGate() {
      gatePromise = new Promise<void>((resolve) => {
        releaseGate = resolve;
      });
    },
    openGate() {
      releaseGate?.();
      gatePromise = null;
      releaseGate = null;
    },
    reset() {
      pushes.length = 0;
      fetchCalls = 0;
      responsePathFetchCalls = 0;
      responseFrozen = false;
      releaseGate?.();
      gatePromise = null;
      releaseGate = null;
    },
  };
}

async function fetchWithResponseSnapshot(
  req: Request,
  rawDb: D1Database,
  stats: D1Stats,
  realtime: ReturnType<typeof createMockRealtimeNamespace>,
  execCtx?: {
    waitUntil(p: Promise<unknown>): void;
    passThroughOnException(): void;
  },
): Promise<Response> {
  // Hold DO push gate open only AFTER HTTP response returns: if any route
  // synchronously awaits pushUserEvent, this fetch would hang and fail.
  realtime.holdGate();
  const wrappedExecCtx = execCtx
    ? {
        waitUntil(promise: Promise<unknown>) {
          stats.frozen = true;
          realtime.freezeResponsePath();
          execCtx.waitUntil(promise);
        },
        passThroughOnException() {
          execCtx.passThroughOnException();
        },
      }
    : undefined;
  responseCompletedCallback = () => {
    stats.frozen = true;
    realtime.freezeResponsePath();
  };
  try {
    const fetchPromise = app.fetch(
      req,
      {
        DB: createInstrumentedD1(rawDb, stats),
        USER_REALTIME: realtime.namespace,
      } as never,
      wrappedExecCtx as never,
    );
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      setTimeout(
        () =>
          reject(
            new Error(
              'HTTP response blocked waiting on gated background DO push!',
            ),
          ),
        2000,
      );
    });
    return await Promise.race([fetchPromise, timeoutPromise]);
  } finally {
    responseCompletedCallback = null;
    stats.frozen = true;
    realtime.freezeResponsePath();
    realtime.openGate();
  }
}

function createMockExecutionCtx() {
  const pending: Promise<unknown>[] = [];
  return {
    ctx: {
      waitUntil(promise: Promise<unknown>) {
        pending.push(promise);
      },
      passThroughOnException() {},
    },
    pending,
    async flush() {
      await Promise.all(pending.splice(0, pending.length));
    },
  };
}

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(input),
  );
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

describe('waitUntil notification & realtime push offloading', () => {
  let disposeProxy: () => Promise<void>;
  let rawDb: D1Database;

  const prefix = `wu_${Date.now()}`;
  const authorId = `${prefix}_author`;
  const actorId = `${prefix}_actor`;
  const replierId = `${prefix}_replier`;
  const recipientIds: string[] = [];
  const mentionUsers: Array<{ id: string; nickname: string }> = [];

  const authorToken = `${prefix}_author_tok_123456`;
  const actorToken = `${prefix}_actor_tok_123456`;
  const replierToken = `${prefix}_replier_tok_123456`;
  const adminToken = `${prefix}_admin_tok_123456`;
  const authorCookie = `session_token=${authorToken}`;
  const actorCookie = `session_token=${actorToken}`;
  const replierCookie = `session_token=${replierToken}`;
  const adminCookie = `admin_session=${adminToken}`;

  const mainPostId = `${prefix}_post_main`;
  const deletePostId = `${prefix}_post_delete`;
  const feedbackPostId = `${prefix}_post_feedback`;
  const feedbackTicketId = `${prefix}_ticket_feedback`;
  const feedbackQueueId = `${prefix}_queue_feedback`;
  const parentCommentId = `${prefix}_comment_parent`;

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    rawDb = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const now = '2026-03-01T00:00:00.000Z';
    const [authorHash, actorHash, replierHash, adminHash] = await Promise.all([
      sha256Hex(authorToken),
      sha256Hex(actorToken),
      sha256Hex(replierToken),
      sha256Hex(adminToken),
    ]);

    const seedStmts: D1PreparedStatement[] = [
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'AuthorUser', 'seedAuthor', ?, ?)`,
        )
        .bind(authorId, `${authorId}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'ActorUser', 'seedActor', ?, ?)`,
        )
        .bind(actorId, `${actorId}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'ReplierUser', 'seedReplier', ?, ?)`,
        )
        .bind(replierId, `${replierId}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at) VALUES (?, '', '', ?)`,
        )
        .bind(authorId, now),
      rawDb
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at) VALUES (?, '', '', ?)`,
        )
        .bind(actorId, now),
      rawDb
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at) VALUES (?, '', '', ?)`,
        )
        .bind(replierId, now),
      rawDb
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?)`,
        )
        .bind(authorHash, authorId, now),
      rawDb
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?)`,
        )
        .bind(actorHash, actorId, now),
      rawDb
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?)`,
        )
        .bind(replierHash, replierId, now),
      rawDb
        .prepare(
          `INSERT INTO admin_sessions (token_hash, expires_at, created_at)
           VALUES (?, '2030-01-01T00:00:00.000Z', ?)`,
        )
        .bind(adminHash, now),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Main test post for waitUntil offloading', '', '[]', 0, 1, ?, ?)`,
        )
        .bind(mainPostId, authorId, now, now),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Post to be deleted', '', '[]', 0, 0, ?, ?)`,
        )
        .bind(deletePostId, authorId, now, now),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Feedback ticket post for waitUntil offloading', '', '[]', 0, 0, ?, ?)`,
        )
        .bind(feedbackPostId, authorId, now, now),
      rawDb
        .prepare(
          `INSERT INTO feedback_tickets (id, post_id, author_id, feedback_queue_id, content, status, status_note, updated_by_admin, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'Feedback ticket content', 'pending', '', 0, ?, ?)`,
        )
        .bind(
          feedbackTicketId,
          feedbackPostId,
          authorId,
          feedbackQueueId,
          now,
          now,
        ),
      rawDb
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, 'Parent comment by actor', ?)`,
        )
        .bind(parentCommentId, mainPostId, actorId, now),
    ];

    for (let i = 0; i < 3; i++) {
      const mid = `${prefix}_mention_${i}`;
      const mNick = `${prefix}M${i}`;
      mentionUsers.push({ id: mid, nickname: mNick });
      seedStmts.push(
        rawDb
          .prepare(
            `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .bind(mid, `${mid}@example.com`, mNick, `seedM${i}`, now, now),
      );
    }

    for (let i = 0; i < 10; i++) {
      const rid = `${prefix}_recv_${i}`;
      recipientIds.push(rid);
      seedStmts.push(
        rawDb
          .prepare(
            `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .bind(rid, `${rid}@example.com`, `Recv${i}`, `seed${i}`, now, now),
      );
    }

    await rawDb.batch(seedStmts);
  });

  after(async () => {
    await disposeProxy();
  });

  it('POST /api/posts/:id/like skips pre-check & trailing SELECT, offloads notifications, and delivers DB + WS updates', async () => {
    const realtime = createMockRealtimeNamespace();
    const exec = createMockExecutionCtx();

    // --- LIKE ---
    const likeStats = createD1Stats();
    const likeRes = await fetchWithResponseSnapshot(
      new Request(`http://127.0.0.1/api/posts/${mainPostId}/like`, {
        method: 'POST',
        headers: { cookie: actorCookie },
      }),
      rawDb,
      likeStats,
      realtime,
      exec.ctx,
    );

    assert.equal(likeRes.status, 200);
    const likeJson = (await likeRes.json()) as {
      ok: boolean;
      liked: boolean;
      likesCount: number;
    };
    assert.deepEqual(likeJson, { ok: true, liked: true, likesCount: 1 });

    // Response-path assertions (fails immediately if synchronous await is restored)
    assert.equal(
      realtime.getResponsePathFetchCalls(),
      0,
      'Expected 0 DO stub.fetch calls before HTTP response',
    );
    assert.equal(
      likeStats.sqls.some((s) =>
        /SELECT\s+1\s+AS\s+ok\s+FROM\s+post_likes/i.test(s),
      ),
      false,
      'Must not execute pre-check SELECT 1 FROM post_likes',
    );
    assert.equal(
      likeStats.sqls.some((s) =>
        /SELECT\s+likes_count\s+FROM\s+posts/i.test(s),
      ),
      false,
      'Must not execute trailing SELECT likes_count FROM posts',
    );
    assert.equal(
      likeStats.sqls.some((s) =>
        /FROM\s+notifications|INTO\s+notifications/i.test(s),
      ),
      false,
      'Must not execute notification queries before HTTP response',
    );
    // Auth (1) + batch(SELECT post, DELETE) (1) + INSERT OR IGNORE (1) + batch(UPDATE RETURNING, topicHeat) (1) = 4 total (3 after auth)
    assert.ok(
      likeStats.roundTrips <= 4,
      `Expected <= 4 total D1 round-trips on like, got ${likeStats.roundTrips}`,
    );
    assert.equal(exec.pending.length, 1);

    // Flush waitUntil and verify notification persisted + pushed
    await exec.flush();
    const notifRow = await rawDb
      .prepare(
        `SELECT id, type, is_read FROM notifications
         WHERE recipient_id = ? AND actor_id = ? AND type = 'like' AND post_id = ?`,
      )
      .bind(authorId, actorId, mainPostId)
      .first<{ id: string; type: string; is_read: number }>();
    assert.ok(notifRow, 'Expected like notification row in DB after waitUntil');
    assert.equal(notifRow.is_read, 0);
    assert.equal(realtime.getFetchCalls(), 1);
    assert.equal(realtime.pushes[0].userId, authorId);
    assert.equal(realtime.pushes[0].event.type, 'notification:new');

    // --- UNLIKE ---
    realtime.reset();
    const unlikeStats = createD1Stats();
    const unlikeRes = await fetchWithResponseSnapshot(
      new Request(`http://127.0.0.1/api/posts/${mainPostId}/like`, {
        method: 'POST',
        headers: { cookie: actorCookie },
      }),
      rawDb,
      unlikeStats,
      realtime,
      exec.ctx,
    );

    assert.equal(unlikeRes.status, 200);
    const unlikeJson = (await unlikeRes.json()) as {
      ok: boolean;
      liked: boolean;
      likesCount: number;
    };
    assert.deepEqual(unlikeJson, { ok: true, liked: false, likesCount: 0 });
    assert.equal(realtime.getResponsePathFetchCalls(), 0);
    // Auth (1) + batch(SELECT post, DELETE) (1) + batch(UPDATE RETURNING, topicHeat) (1) = 3 total!
    assert.ok(
      unlikeStats.roundTrips <= 3,
      `Expected <= 3 total D1 round-trips on unlike, got ${unlikeStats.roundTrips}`,
    );
    assert.equal(
      unlikeStats.sqls.some((s) =>
        /SELECT\s+likes_count\s+FROM\s+posts/i.test(s),
      ),
      false,
    );

    await exec.flush();
    const clearedRow = await rawDb
      .prepare(
        `SELECT id FROM notifications
         WHERE recipient_id = ? AND actor_id = ? AND type = 'like' AND post_id = ? AND is_read = 0`,
      )
      .bind(authorId, actorId, mainPostId)
      .first();
    assert.equal(
      clearedRow,
      null,
      'Expected unread like notification to be cleared',
    );
    assert.equal(realtime.getFetchCalls(), 1);
    assert.equal(realtime.pushes[0].userId, authorId);
    assert.equal(realtime.pushes[0].event.type, 'notification:read');
  });

  it('POST /api/users/:id/follow uses two-phase D1 batching (3 RTTs), skips blind DELETE and full followers COUNT(*), offloads notifications, and delivers DB + WS updates', async () => {
    const realtime = createMockRealtimeNamespace();
    const exec = createMockExecutionCtx();

    // --- FOLLOW ---
    const followStats = createD1Stats();
    const followRes = await fetchWithResponseSnapshot(
      new Request(`http://127.0.0.1/api/users/${authorId}/follow`, {
        method: 'POST',
        headers: { cookie: actorCookie },
      }),
      rawDb,
      followStats,
      realtime,
      exec.ctx,
    );

    assert.equal(followRes.status, 200);
    const followJson = (await followRes.json()) as {
      ok: boolean;
      following: boolean;
      notifyOnPost: boolean;
      requested: boolean;
      followRequestStatus: string;
      followersCount: number;
      followingCount: number;
    };
    assert.deepEqual(followJson, {
      ok: true,
      following: true,
      notifyOnPost: false,
      requested: false,
      followRequestStatus: 'none',
      followersCount: 1,
      followingCount: 1,
    });
    assert.equal(
      followStats.roundTrips,
      3,
      `Expected 3 D1 round-trips for public follow, got ${followStats.roundTrips}`,
    );
    assert.equal(realtime.getResponsePathFetchCalls(), 0);
    assert.equal(
      followStats.sqls.some((s) => /DELETE\s+FROM\s+user_follows/i.test(s)),
      false,
      'First follow must not execute blind DELETE FROM user_follows',
    );
    assert.equal(
      followStats.sqls.some((s) =>
        /SELECT\s+COUNT\(\*\)\s+AS\s+cnt\s+FROM\s+user_follows\s+WHERE\s+following_id\s*=/i.test(
          s,
        ),
      ),
      false,
      'Must not execute full COUNT(*) scan by following_id',
    );
    assert.equal(
      followStats.sqls.some((s) => /notifications/i.test(s)),
      false,
      'Must not execute notification queries before HTTP response',
    );
    assert.equal(exec.pending.length, 1);

    await exec.flush();
    const followNotif = await rawDb
      .prepare(
        `SELECT id FROM notifications
         WHERE recipient_id = ? AND actor_id = ? AND type = 'follow' AND is_read = 0`,
      )
      .bind(authorId, actorId)
      .first();
    assert.ok(followNotif, 'Expected follow notification row after waitUntil');
    assert.equal(realtime.getFetchCalls(), 1);
    assert.equal(realtime.pushes[0].userId, authorId);
    assert.equal(realtime.pushes[0].event.type, 'notification:new');

    // --- UNFOLLOW ---
    realtime.reset();
    const unfollowStats = createD1Stats();
    const unfollowRes = await fetchWithResponseSnapshot(
      new Request(`http://127.0.0.1/api/users/${authorId}/follow`, {
        method: 'POST',
        headers: { cookie: actorCookie },
      }),
      rawDb,
      unfollowStats,
      realtime,
      exec.ctx,
    );

    assert.equal(unfollowRes.status, 200);
    const unfollowJson = (await unfollowRes.json()) as {
      ok: boolean;
      following: boolean;
      notifyOnPost: boolean;
      requested: boolean;
      followRequestStatus: string;
      followersCount: number;
      followingCount: number;
    };
    assert.deepEqual(unfollowJson, {
      ok: true,
      following: false,
      notifyOnPost: false,
      requested: false,
      followRequestStatus: 'none',
      followersCount: 0,
      followingCount: 0,
    });
    assert.equal(
      unfollowStats.roundTrips,
      3,
      `Expected 3 D1 round-trips for unfollow, got ${unfollowStats.roundTrips}`,
    );
    assert.equal(realtime.getResponsePathFetchCalls(), 0);
    assert.equal(
      unfollowStats.sqls.some((s) =>
        /SELECT\s+COUNT\(\*\)\s+AS\s+cnt\s+FROM\s+user_follows\s+WHERE\s+following_id\s*=/i.test(
          s,
        ),
      ),
      false,
      'Must not execute full COUNT(*) scan by following_id on unfollow',
    );
    assert.equal(
      unfollowStats.sqls.some((s) => /notifications/i.test(s)),
      false,
      'Must not execute notification queries before HTTP response on unfollow',
    );

    await exec.flush();
    assert.equal(realtime.getFetchCalls(), 1);
    assert.equal(realtime.pushes[0].event.type, 'notification:read');
  });

  it('POST /api/posts/:id/share-dm (10 recipients) runs 0 unread queries & 0 DO pushes before HTTP 201, then pushes 20 dm:new events', async () => {
    const realtime = createMockRealtimeNamespace();
    const exec = createMockExecutionCtx();
    const stats = createD1Stats();

    const res = await fetchWithResponseSnapshot(
      new Request(`http://127.0.0.1/api/posts/${mainPostId}/share-dm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: actorCookie,
        },
        body: JSON.stringify({
          recipientIds,
          note: 'Check this out!',
        }),
      }),
      rawDb,
      stats,
      realtime,
      exec.ctx,
    );

    assert.equal(res.status, 201);
    const json = (await res.json()) as {
      ok: boolean;
      postId: string;
      sharesCount: number;
      sentCount: number;
      messages: unknown[];
    };
    assert.equal(json.ok, true);
    assert.equal(json.postId, mainPostId);
    assert.equal(json.sentCount, 10);
    assert.equal(json.messages.length, 10);

    // 0 unread-count queries and 0 DO pushes before response
    assert.equal(realtime.getResponsePathFetchCalls(), 0);
    assert.equal(
      stats.sqls.some((s) =>
        /SELECT\s+COUNT\(\*\).*FROM\s+direct_messages/i.test(s),
      ),
      false,
      'Must run 0 direct_messages unread queries before HTTP 201',
    );
    assert.equal(exec.pending.length, 1);

    await exec.flush();
    // 10 recipients + 10 sender echoes = 20 dm:new pushes
    assert.equal(realtime.getFetchCalls(), 20);
    assert.ok(realtime.pushes.every((p) => p.event.type === 'dm:new'));
  });

  it('POST /api/posts/:id/comments offloads notification creation & push to waitUntil', async () => {
    const realtime = createMockRealtimeNamespace();
    const exec = createMockExecutionCtx();
    const stats = createD1Stats();

    const res = await fetchWithResponseSnapshot(
      new Request(`http://127.0.0.1/api/posts/${mainPostId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: actorCookie,
        },
        body: JSON.stringify({ content: 'Great post!' }),
      }),
      rawDb,
      stats,
      realtime,
      exec.ctx,
    );

    assert.equal(res.status, 201);
    const json = (await res.json()) as {
      ok: boolean;
      comment: { id: string; content: string };
    };
    assert.equal(json.ok, true);
    assert.equal(json.comment.content, 'Great post!');
    assert.equal(realtime.getResponsePathFetchCalls(), 0);
    assert.equal(
      stats.sqls.some((s) => /notifications/i.test(s)),
      false,
    );

    await exec.flush();
    const notif = await rawDb
      .prepare(
        `SELECT id FROM notifications
         WHERE recipient_id = ? AND actor_id = ? AND type = 'comment' AND comment_id = ?`,
      )
      .bind(authorId, actorId, json.comment.id)
      .first();
    assert.ok(notif);
    assert.equal(realtime.getFetchCalls(), 1);
    assert.equal(realtime.pushes[0].userId, authorId);
    assert.equal(realtime.pushes[0].event.type, 'notification:new');
  });

  it('POST /api/posts/:id/comments/:commentId/replies offloads multi-recipient fan-out to waitUntil', async () => {
    const realtime = createMockRealtimeNamespace();
    const exec = createMockExecutionCtx();
    const stats = createD1Stats();

    const res = await fetchWithResponseSnapshot(
      new Request(
        `http://127.0.0.1/api/posts/${mainPostId}/comments/${parentCommentId}/replies`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            cookie: replierCookie,
          },
          body: JSON.stringify({
            content: 'Replying to actor on author post',
            replyToUserId: actorId,
          }),
        },
      ),
      rawDb,
      stats,
      realtime,
      exec.ctx,
    );

    assert.equal(res.status, 201);
    const json = (await res.json()) as {
      ok: boolean;
      reply: { id: string; content: string };
    };
    assert.equal(json.ok, true);
    assert.equal(realtime.getResponsePathFetchCalls(), 0);
    assert.equal(
      stats.sqls.some((s) => /notifications/i.test(s)),
      false,
    );

    await exec.flush();
    // Both authorId and actorId should receive notification:new
    assert.equal(realtime.getFetchCalls(), 2);
    const notifiedUsers = new Set(realtime.pushes.map((p) => p.userId));
    assert.ok(notifiedUsers.has(authorId));
    assert.ok(notifiedUsers.has(actorId));
    assert.ok(
      realtime.pushes.every((p) => p.event.type === 'notification:new'),
    );
  });

  it('DELETE /api/posts/:id offloads pushNotificationReadSyncForUsers to waitUntil', async () => {
    // Seed an unread notification for authorId on deletePostId
    await rawDb
      .prepare(
        `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
         VALUES (?, ?, ?, 'like', ?, NULL, 'preview', 0, '2026-03-01T00:00:00.000Z')`,
      )
      .bind(`${prefix}_del_notif`, authorId, actorId, deletePostId)
      .run();

    const realtime = createMockRealtimeNamespace();
    const exec = createMockExecutionCtx();
    const stats = createD1Stats();

    const res = await fetchWithResponseSnapshot(
      new Request(`http://127.0.0.1/api/posts/${deletePostId}`, {
        method: 'DELETE',
        headers: { cookie: authorCookie },
      }),
      rawDb,
      stats,
      realtime,
      exec.ctx,
    );

    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
    assert.equal(realtime.getResponsePathFetchCalls(), 0);
    assert.equal(
      stats.sqls.some((s) => /GROUP\s+BY\s+type/i.test(s)),
      false,
      'Must not query unread notification counts before HTTP 200',
    );
    assert.equal(exec.pending.length, 1);

    await exec.flush();
    assert.equal(realtime.getFetchCalls(), 1);
    assert.equal(realtime.pushes[0].userId, authorId);
    assert.equal(realtime.pushes[0].event.type, 'notification:read');
  });

  it('Self-actions skip background notification scheduling and executionCtx fallback works without throwing', async () => {
    const realtime = createMockRealtimeNamespace();
    const exec = createMockExecutionCtx();

    // Author likes their own post -> 0 waitUntil tasks scheduled
    const selfLikeRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${mainPostId}/like`, {
        method: 'POST',
        headers: { cookie: authorCookie },
      }),
      { DB: rawDb, USER_REALTIME: realtime.namespace } as never,
      exec.ctx as never,
    );
    assert.equal(selfLikeRes.status, 200);
    assert.equal(
      exec.pending.length,
      0,
      'Self-like must not schedule a background notification task',
    );

    // Author comments on their own post -> 0 waitUntil tasks scheduled
    const selfCommentRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${mainPostId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: authorCookie,
        },
        body: JSON.stringify({ content: 'Author self comment' }),
      }),
      { DB: rawDb, USER_REALTIME: realtime.namespace } as never,
      exec.ctx as never,
    );
    assert.equal(selfCommentRes.status, 201);
    assert.equal(
      exec.pending.length,
      0,
      'Self-comment without mentions must not schedule a background notification task',
    );

    // Fallback when executionCtx is absent (no 3rd arg to app.fetch)
    const noCtxRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${mainPostId}/like`, {
        method: 'POST',
        headers: { cookie: actorCookie },
      }),
      { DB: rawDb, USER_REALTIME: realtime.namespace } as never,
    );
    assert.equal(noCtxRes.status, 200);
    // Allow detached fallback microtask to finish before teardown
    await new Promise((r) => setTimeout(r, 150));

    // Error handling: runInBackground catches both sync throws and async rejections
    const errors: unknown[] = [];
    const origError = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args);
    };
    try {
      const errExec = createMockExecutionCtx();
      runInBackground(
        { executionCtx: errExec.ctx },
        async () => {
          throw new Error('simulated async failure');
        },
        'test-async-err',
      );
      runInBackground(
        { executionCtx: errExec.ctx },
        () => {
          throw new Error('simulated sync failure');
        },
        'test-sync-err',
      );
      await errExec.flush();
      assert.equal(errors.length, 2);
    } finally {
      console.error = origError;
    }
  });

  it('POST /api/posts offloads multi-mention and quote notifications to waitUntil', async () => {
    const realtime = createMockRealtimeNamespace();
    const exec = createMockExecutionCtx();
    const stats = createD1Stats();

    const mentionText = mentionUsers.map((m) => `@${m.nickname}`).join(' ');
    const res = await fetchWithResponseSnapshot(
      new Request('http://127.0.0.1/api/posts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: actorCookie,
        },
        body: JSON.stringify({
          content: `Hello ${mentionText} quoting main post!`,
          quotedPostId: mainPostId,
        }),
      }),
      rawDb,
      stats,
      realtime,
      exec.ctx,
    );

    assert.equal(res.status, 201);
    const json = (await res.json()) as {
      ok: boolean;
      post: { id: string; quotedPost: { id: string } | null };
    };
    assert.equal(json.ok, true);
    assert.equal(json.post.quotedPost?.id, mainPostId);
    assert.equal(
      realtime.getResponsePathFetchCalls(),
      0,
      'Expected 0 DO pushes before HTTP 201 on POST /api/posts',
    );
    assert.equal(
      stats.sqls.some((s) => /notifications/i.test(s)),
      false,
      'Must not execute notification queries before HTTP 201 on POST /api/posts',
    );
    assert.equal(exec.pending.length, 1);

    await exec.flush();
    // 3 mention notifications + 1 quote notification = 4 pushes
    assert.equal(realtime.getFetchCalls(), 4);
    const notifRows = await rawDb
      .prepare(
        'SELECT recipient_id, type FROM notifications WHERE post_id = ? AND actor_id = ?',
      )
      .bind(json.post.id, actorId)
      .all<{ recipient_id: string; type: string }>();
    const results = notifRows.results ?? [];
    assert.equal(results.length, 4);
    for (const m of mentionUsers) {
      assert.ok(
        results.some((r) => r.recipient_id === m.id && r.type === 'mention'),
        `Expected mention notification for ${m.id}`,
      );
    }
    assert.ok(
      results.some((r) => r.recipient_id === authorId && r.type === 'quote'),
      'Expected quote notification for original post author',
    );

    // Plain post without mentions or quote schedules 0 background tasks
    const plainRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: actorCookie,
        },
        body: JSON.stringify({ content: 'Plain post without mentions' }),
      }),
      { DB: rawDb, USER_REALTIME: realtime.namespace } as never,
      exec.ctx as never,
    );
    assert.equal(plainRes.status, 201);
    assert.equal(
      exec.pending.length,
      0,
      'Plain post without mentions or quote must not schedule a background task',
    );
  });

  it('POST /api/posts/:id/comments (feedback ticket reply) offloads author and mention notifications to waitUntil', async () => {
    const realtime = createMockRealtimeNamespace();
    const exec = createMockExecutionCtx();
    const stats = createD1Stats();

    const targetMention = mentionUsers[0];
    const res = await fetchWithResponseSnapshot(
      new Request(`http://127.0.0.1/api/posts/${feedbackPostId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: adminCookie,
        },
        body: JSON.stringify({
          content: `工单已确认，请 @${targetMention.nickname} 协助跟进`,
          ticketStatus: 'confirmed',
          asOfficial: true,
        }),
      }),
      rawDb,
      stats,
      realtime,
      exec.ctx,
    );

    assert.equal(res.status, 201);
    const json = (await res.json()) as {
      ok: boolean;
      comment: { id: string };
      feedbackTicket: { status: string };
    };
    assert.equal(json.ok, true);
    assert.equal(json.feedbackTicket.status, 'confirmed');
    assert.equal(
      realtime.getResponsePathFetchCalls(),
      0,
      'Expected 0 DO pushes before HTTP 201 on feedback ticket comment reply',
    );
    assert.equal(
      stats.sqls.some((s) => /notifications/i.test(s)),
      false,
      'Must not execute notification queries before HTTP 201 on feedback ticket reply',
    );
    assert.equal(exec.pending.length, 1);

    await exec.flush();
    assert.equal(realtime.getFetchCalls(), 2);
    const notifRows = await rawDb
      .prepare(
        'SELECT recipient_id, type, content_preview FROM notifications WHERE comment_id = ?',
      )
      .bind(json.comment.id)
      .all<{ recipient_id: string; type: string; content_preview: string }>();
    const results = notifRows.results ?? [];
    assert.equal(results.length, 2);
    const authorNotif = results.find(
      (r) => r.recipient_id === authorId && r.type === 'comment',
    );
    assert.ok(authorNotif, 'Expected author comment notification');
    assert.ok(authorNotif.content_preview.startsWith('[工单已确认]'));
    const mentionNotif = results.find(
      (r) => r.recipient_id === targetMention.id && r.type === 'mention',
    );
    assert.ok(mentionNotif, 'Expected mention notification');
    assert.ok(mentionNotif.content_preview.startsWith('[工单已确认]'));
  });

  it('POST /api/messages/with/:peerId, GET /api/messages/with/:peerId, and POST /api/messages/with/:peerId/read offload realtime pushes to waitUntil', async () => {
    const realtime = createMockRealtimeNamespace();
    const exec = createMockExecutionCtx();

    // 1. POST /api/messages/with/:peerId (actor -> author)
    const sendStats = createD1Stats();
    const sendRes = await fetchWithResponseSnapshot(
      new Request(`http://127.0.0.1/api/messages/with/${authorId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: actorCookie,
        },
        body: JSON.stringify({ content: 'Hi author via DM!' }),
      }),
      rawDb,
      sendStats,
      realtime,
      exec.ctx,
    );

    assert.equal(sendRes.status, 201);
    const sendJson = (await sendRes.json()) as {
      ok: boolean;
      message: {
        id: string;
        content: string;
        senderId: string;
        receiverId: string;
      };
    };
    assert.equal(sendJson.ok, true);
    assert.equal(sendJson.message.content, 'Hi author via DM!');
    assert.equal(realtime.getResponsePathFetchCalls(), 0);
    assert.equal(
      sendStats.sqls.some((s) =>
        /SELECT\s+COUNT\(\*\).*FROM\s+direct_messages/i.test(s),
      ),
      false,
      'Must not query DM unread counts before HTTP 201 on POST /api/messages/with/:peerId',
    );
    assert.equal(exec.pending.length, 1);

    await exec.flush();
    assert.equal(realtime.getFetchCalls(), 2);
    assert.ok(realtime.pushes.every((p) => p.event.type === 'dm:new'));
    const pushedUsers = new Set(realtime.pushes.map((p) => p.userId));
    assert.ok(pushedUsers.has(authorId));
    assert.ok(pushedUsers.has(actorId));

    // 2. GET /api/messages/with/:peerId is strictly read-only (no UPDATE, no background dm:read push)
    realtime.reset();
    const getStats = createD1Stats();
    const getRes = await fetchWithResponseSnapshot(
      new Request(`http://127.0.0.1/api/messages/with/${actorId}`, {
        method: 'GET',
        headers: { cookie: authorCookie },
      }),
      rawDb,
      getStats,
      realtime,
      exec.ctx,
    );

    assert.equal(getRes.status, 200);
    const getJson = (await getRes.json()) as {
      messages: Array<{ id: string; isRead: boolean }>;
      total: number;
    };
    assert.ok(getJson.total >= 1);
    assert.ok(
      getJson.messages.some((m) => m.id === sendJson.message.id && !m.isRead),
    );
    assert.equal(realtime.getResponsePathFetchCalls(), 0);
    assert.equal(
      getStats.sqls.some((s) => /\bUPDATE\b/i.test(s)),
      false,
      'GET /api/messages/with/:peerId must not execute UPDATE statements',
    );
    assert.equal(
      exec.pending.length,
      0,
      'Read-only GET /api/messages/with/:peerId must not schedule background dm:read pushes',
    );

    // 3. POST /api/messages/with/:peerId/read marks unread as read and offloads dm:read + dm:peer_read
    realtime.reset();

    const readStats = createD1Stats();
    const readRes = await fetchWithResponseSnapshot(
      new Request(`http://127.0.0.1/api/messages/with/${actorId}/read`, {
        method: 'POST',
        headers: { cookie: authorCookie },
      }),
      rawDb,
      readStats,
      realtime,
      exec.ctx,
    );

    assert.equal(readRes.status, 200);
    assert.deepEqual(await readRes.json(), { ok: true, totalUnread: 0 });
    assert.equal(realtime.getResponsePathFetchCalls(), 0);
    assert.equal(exec.pending.length, 1);

    await exec.flush();
    const readPush = realtime.pushes.find((p) => p.event.type === 'dm:read');
    assert.ok(readPush);
    assert.equal(readPush.userId, authorId);
    assert.deepEqual(readPush.event, {
      type: 'dm:read',
      peerId: actorId,
      totalUnread: 0,
    });
    const peerReadPush = realtime.pushes.find(
      (p) => p.event.type === 'dm:peer_read',
    );
    assert.ok(peerReadPush);
    assert.equal(peerReadPush.userId, actorId);
    assert.equal(peerReadPush.event.type, 'dm:peer_read');
    assert.equal(peerReadPush.event.peerId, authorId);
  });

  it('POST /api/notifications/read offloads pushUserEvent across type, ids, and all branches', async () => {
    const now = '2026-03-02T00:00:00.000Z';
    const nLikeId = `${prefix}_n_like`;
    const nCommentId = `${prefix}_n_comment`;
    const nFollowId = `${prefix}_n_follow`;

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'like', ?, NULL, 'liked', 0, ?)`,
        )
        .bind(nLikeId, replierId, actorId, mainPostId, now),
      rawDb
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'comment', ?, NULL, 'commented', 0, ?)`,
        )
        .bind(nCommentId, replierId, actorId, mainPostId, now),
      rawDb
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'follow', NULL, NULL, 'followed', 0, ?)`,
        )
        .bind(nFollowId, replierId, actorId, now),
    ]);

    const realtime = createMockRealtimeNamespace();
    const exec = createMockExecutionCtx();

    // Branch 1: by type
    const byTypeRes = await fetchWithResponseSnapshot(
      new Request('http://127.0.0.1/api/notifications/read', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: replierCookie,
        },
        body: JSON.stringify({ type: 'like' }),
      }),
      rawDb,
      createD1Stats(),
      realtime,
      exec.ctx,
    );
    assert.equal(byTypeRes.status, 200);
    const byTypeJson = (await byTypeRes.json()) as {
      ok: boolean;
      unreadCount: number;
      unreadByType: Record<string, number>;
    };
    assert.equal(byTypeJson.ok, true);
    assert.equal(byTypeJson.unreadCount, 2);
    assert.equal(byTypeJson.unreadByType.like, 0);
    assert.equal(realtime.getResponsePathFetchCalls(), 0);
    assert.equal(exec.pending.length, 1);

    await exec.flush();
    assert.equal(realtime.getFetchCalls(), 1);
    assert.equal(realtime.pushes[0].userId, replierId);
    assert.equal(realtime.pushes[0].event.type, 'notification:read');
    assert.equal(
      (realtime.pushes[0].event as { category?: string }).category,
      'like',
    );

    // Branch 2: by ids
    realtime.reset();
    const byIdsRes = await fetchWithResponseSnapshot(
      new Request('http://127.0.0.1/api/notifications/read', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: replierCookie,
        },
        body: JSON.stringify({ ids: [nCommentId] }),
      }),
      rawDb,
      createD1Stats(),
      realtime,
      exec.ctx,
    );
    assert.equal(byIdsRes.status, 200);
    const byIdsJson = (await byIdsRes.json()) as {
      ok: boolean;
      unreadCount: number;
    };
    assert.equal(byIdsJson.ok, true);
    assert.equal(byIdsJson.unreadCount, 1);
    assert.equal(realtime.getResponsePathFetchCalls(), 0);
    assert.equal(exec.pending.length, 1);

    await exec.flush();
    assert.equal(realtime.getFetchCalls(), 1);
    assert.equal(realtime.pushes[0].userId, replierId);
    assert.deepEqual((realtime.pushes[0].event as { ids?: string[] }).ids, [
      nCommentId,
    ]);

    // Branch 3: all: true
    realtime.reset();
    const allRes = await fetchWithResponseSnapshot(
      new Request('http://127.0.0.1/api/notifications/read', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: replierCookie,
        },
        body: JSON.stringify({ all: true }),
      }),
      rawDb,
      createD1Stats(),
      realtime,
      exec.ctx,
    );
    assert.equal(allRes.status, 200);
    const allJson = (await allRes.json()) as {
      ok: boolean;
      unreadCount: number;
    };
    assert.equal(allJson.ok, true);
    assert.equal(allJson.unreadCount, 0);
    assert.equal(realtime.getResponsePathFetchCalls(), 0);
    assert.equal(exec.pending.length, 1);

    await exec.flush();
    assert.equal(realtime.getFetchCalls(), 1);
    assert.equal(realtime.pushes[0].userId, replierId);
    assert.equal((realtime.pushes[0].event as { all?: boolean }).all, true);
  });
});
