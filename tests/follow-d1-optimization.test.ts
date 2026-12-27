import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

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

const FULL_FOLLOWERS_COUNT_RE =
  /SELECT\s+COUNT\(\*\)\s+AS\s+cnt\s+FROM\s+user_follows\s+WHERE\s+following_id\s*=/i;
const WRITE_SQL_RE = /^\s*(INSERT|UPDATE|DELETE)\b/i;

describe('POST /api/users/:id/follow two-phase D1 batch optimization', () => {
  let disposeProxy: () => Promise<void>;
  let rawDb: D1Database;

  const app = new Hono<AppEnv>();
  app.route('/api/users', userRoutes);

  const prefix = `follow_opt_${Date.now()}`;
  const actorId = `${prefix}_actor`;
  const publicTargetId = `${prefix}_public`;
  const privateTargetId = `${prefix}_private`;
  const blockedTargetId = `${prefix}_blocked`;
  const raceTargetId = `${prefix}_race`;

  const actorToken = `${prefix}_actor_tok_123456`;
  const actorCookie = `session_token=${actorToken}`;

  async function postFollow(
    targetId: string,
    stats: D1Stats,
    exec: ReturnType<typeof createMockExecutionCtx>,
  ): Promise<Response> {
    const wrappedExecCtx = {
      waitUntil(promise: Promise<unknown>) {
        stats.frozen = true;
        exec.ctx.waitUntil(promise);
      },
      passThroughOnException() {
        exec.ctx.passThroughOnException();
      },
    };
    const res = await app.fetch(
      new Request(`http://127.0.0.1/api/users/${targetId}/follow`, {
        method: 'POST',
        headers: { cookie: actorCookie },
      }),
      {
        DB: createInstrumentedD1(rawDb, stats),
      } as never,
      wrappedExecCtx as never,
    );
    stats.frozen = true;
    return res;
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    rawDb = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const now = new Date().toISOString();
    const actorHash = await sha256Hex(actorToken);

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, is_private, followers_count, created_at, updated_at)
           VALUES (?, ?, 'FollowOptActor', 'followoptactor', 'seed1', 0, 0, ?, ?)`,
        )
        .bind(actorId, `${actorId}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, is_private, followers_count, created_at, updated_at)
           VALUES (?, ?, 'FollowOptPublic', 'followoptpublic', 'seed2', 0, 5, ?, ?)`,
        )
        .bind(publicTargetId, `${publicTargetId}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, is_private, followers_count, created_at, updated_at)
           VALUES (?, ?, 'FollowOptPrivate', 'followoptprivate', 'seed3', 1, 7, ?, ?)`,
        )
        .bind(privateTargetId, `${privateTargetId}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, is_private, followers_count, created_at, updated_at)
           VALUES (?, ?, 'FollowOptBlocked', 'followoptblocked', 'seed4', 0, 3, ?, ?)`,
        )
        .bind(blockedTargetId, `${blockedTargetId}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, is_private, followers_count, created_at, updated_at)
           VALUES (?, ?, 'FollowOptRace', 'followoptrace', 'seed5', 0, 0, ?, ?)`,
        )
        .bind(raceTargetId, `${raceTargetId}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at, last_active_at)
           VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?, ?)`,
        )
        .bind(actorHash, actorId, now, now),
      rawDb
        .prepare(
          `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(blockedTargetId, actorId, now),
    ]);
  });

  after(async () => {
    try {
      const userIds = [
        actorId,
        publicTargetId,
        privateTargetId,
        blockedTargetId,
        raceTargetId,
      ];
      const placeholders = userIds.map(() => '?').join(', ');
      await rawDb.batch([
        rawDb
          .prepare(
            `DELETE FROM notifications WHERE recipient_id IN (${placeholders}) OR actor_id IN (${placeholders})`,
          )
          .bind(...userIds, ...userIds),
        rawDb
          .prepare(
            `DELETE FROM user_follows WHERE follower_id IN (${placeholders}) OR following_id IN (${placeholders})`,
          )
          .bind(...userIds, ...userIds),
        rawDb
          .prepare(
            `DELETE FROM follow_requests WHERE requester_id IN (${placeholders}) OR target_id IN (${placeholders})`,
          )
          .bind(...userIds, ...userIds),
        rawDb
          .prepare(
            `DELETE FROM user_endorsed_accounts WHERE user_id IN (${placeholders}) OR target_user_id IN (${placeholders})`,
          )
          .bind(...userIds, ...userIds),
        rawDb
          .prepare(
            `DELETE FROM user_blocks WHERE blocker_id IN (${placeholders}) OR blocked_id IN (${placeholders})`,
          )
          .bind(...userIds, ...userIds),
        rawDb
          .prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`)
          .bind(...userIds),
        rawDb
          .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
          .bind(...userIds),
      ]);
    } finally {
      await disposeProxy?.();
    }
  });

  it('caps all 4 follow/unfollow/private-request paths at 3 D1 round-trips without full followers COUNT(*) or blind DELETE', async () => {
    const exec = createMockExecutionCtx();

    // 1. Public follow
    const followStats = createD1Stats();
    const followRes = await postFollow(publicTargetId, followStats, exec);
    assert.equal(followRes.status, 200);
    assert.deepEqual(await followRes.json(), {
      ok: true,
      following: true,
      notifyOnPost: false,
      requested: false,
      followRequestStatus: 'none',
      followersCount: 6,
      followingCount: 1,
    });
    assert.equal(
      followStats.roundTrips,
      3,
      `Public follow should use 3 D1 RTTs, got ${followStats.roundTrips}`,
    );
    assert.equal(
      followStats.sqls.some((s) => FULL_FOLLOWERS_COUNT_RE.test(s)),
      false,
      'Public follow must not run full COUNT(*) on following_id',
    );
    assert.equal(
      followStats.sqls.some((s) => /^\s*DELETE\b/i.test(s)),
      false,
      'First public follow must not execute any DELETE statement',
    );
    assert.equal(exec.pending.length, 1);
    await exec.flush();

    // 2. Unfollow
    const unfollowStats = createD1Stats();
    const unfollowRes = await postFollow(publicTargetId, unfollowStats, exec);
    assert.equal(unfollowRes.status, 200);
    assert.deepEqual(await unfollowRes.json(), {
      ok: true,
      following: false,
      notifyOnPost: false,
      requested: false,
      followRequestStatus: 'none',
      followersCount: 5,
      followingCount: 0,
    });
    assert.equal(
      unfollowStats.roundTrips,
      3,
      `Unfollow should use 3 D1 RTTs, got ${unfollowStats.roundTrips}`,
    );
    assert.equal(
      unfollowStats.sqls.some((s) => FULL_FOLLOWERS_COUNT_RE.test(s)),
      false,
      'Unfollow must not run full COUNT(*) on following_id',
    );
    assert.equal(exec.pending.length, 1);
    await exec.flush();

    // 3. Private account follow request
    const reqStats = createD1Stats();
    const reqRes = await postFollow(privateTargetId, reqStats, exec);
    assert.equal(reqRes.status, 200);
    assert.deepEqual(await reqRes.json(), {
      ok: true,
      following: false,
      notifyOnPost: false,
      requested: true,
      followRequestStatus: 'pending',
      followersCount: 7,
      followingCount: 0,
    });
    assert.equal(
      reqStats.roundTrips,
      3,
      `Private follow request should use 3 D1 RTTs, got ${reqStats.roundTrips}`,
    );
    assert.equal(
      reqStats.sqls.some((s) => FULL_FOLLOWERS_COUNT_RE.test(s)),
      false,
      'Private follow request must not run full COUNT(*) on following_id',
    );
    assert.equal(
      reqStats.sqls.some((s) => /^\s*DELETE\b/i.test(s)),
      false,
      'First private follow request must not execute any DELETE statement',
    );
    assert.equal(exec.pending.length, 1);
    await exec.flush();

    // 4. Cancel private account follow request
    const cancelStats = createD1Stats();
    const cancelRes = await postFollow(privateTargetId, cancelStats, exec);
    assert.equal(cancelRes.status, 200);
    assert.deepEqual(await cancelRes.json(), {
      ok: true,
      following: false,
      notifyOnPost: false,
      requested: false,
      followRequestStatus: 'none',
      followersCount: 7,
      followingCount: 0,
    });
    assert.equal(
      cancelStats.roundTrips,
      3,
      `Cancel private follow request should use 3 D1 RTTs, got ${cancelStats.roundTrips}`,
    );
    assert.equal(
      cancelStats.sqls.some((s) => FULL_FOLLOWERS_COUNT_RE.test(s)),
      false,
      'Cancel private follow request must not run full COUNT(*) on following_id',
    );
    assert.equal(exec.pending.length, 1);
    await exec.flush();
  });

  it('returns 403 for blocked targets and 404 for missing targets in 2 RTTs with 0 write statements', async () => {
    const exec = createMockExecutionCtx();

    const blockedStats = createD1Stats();
    const blockedRes = await postFollow(blockedTargetId, blockedStats, exec);
    assert.equal(blockedRes.status, 403);
    assert.equal(blockedStats.roundTrips, 2);
    assert.equal(
      blockedStats.sqls.some((s) => WRITE_SQL_RE.test(s)),
      false,
      'Blocked follow must not execute any write statements',
    );

    const missingStats = createD1Stats();
    const missingRes = await postFollow(
      `${prefix}_nonexistent`,
      missingStats,
      exec,
    );
    assert.equal(missingRes.status, 404);
    assert.equal(missingStats.roundTrips, 2);
    assert.equal(
      missingStats.sqls.some((s) => WRITE_SQL_RE.test(s)),
      false,
      'Missing target follow must not execute any write statements',
    );
    assert.equal(exec.pending.length, 0);
  });

  it('preserves followers_count consistency and single notification delivery under concurrent duplicate follow and unfollow', async () => {
    const exec = createMockExecutionCtx();

    // Concurrent duplicate follow
    const followStatsA = createD1Stats();
    const followStatsB = createD1Stats();
    const [followResA, followResB] = await Promise.all([
      postFollow(raceTargetId, followStatsA, exec),
      postFollow(raceTargetId, followStatsB, exec),
    ]);
    assert.equal(followResA.status, 200);
    assert.equal(followResB.status, 200);
    const followBodyA = (await followResA.json()) as {
      following: boolean;
      followersCount: number;
    };
    const followBodyB = (await followResB.json()) as {
      following: boolean;
      followersCount: number;
    };
    assert.equal(followBodyA.following, true);
    assert.equal(followBodyB.following, true);
    assert.equal(followBodyA.followersCount, 1);
    assert.equal(followBodyB.followersCount, 1);
    assert.equal(
      exec.pending.length,
      1,
      'Only the winning concurrent follow should enqueue a notification',
    );
    await exec.flush();

    const afterFollowRow = await rawDb
      .prepare(
        `SELECT u.followers_count,
                (SELECT COUNT(*) FROM user_follows WHERE following_id = u.id) AS actual_count
         FROM users u WHERE u.id = ?`,
      )
      .bind(raceTargetId)
      .first<{ followers_count: number; actual_count: number }>();
    assert.equal(afterFollowRow?.followers_count, 1);
    assert.equal(afterFollowRow?.actual_count, 1);

    // Concurrent duplicate unfollow
    const unfollowStatsA = createD1Stats();
    const unfollowStatsB = createD1Stats();
    const [unfollowResA, unfollowResB] = await Promise.all([
      postFollow(raceTargetId, unfollowStatsA, exec),
      postFollow(raceTargetId, unfollowStatsB, exec),
    ]);
    assert.equal(unfollowResA.status, 200);
    assert.equal(unfollowResB.status, 200);
    const unfollowBodyA = (await unfollowResA.json()) as {
      following: boolean;
      followersCount: number;
    };
    const unfollowBodyB = (await unfollowResB.json()) as {
      following: boolean;
      followersCount: number;
    };
    assert.equal(unfollowBodyA.following, false);
    assert.equal(unfollowBodyB.following, false);
    assert.equal(unfollowBodyA.followersCount, 0);
    assert.equal(unfollowBodyB.followersCount, 0);
    assert.equal(
      exec.pending.length,
      1,
      'Only the winning concurrent unfollow should enqueue notification cleanup',
    );
    await exec.flush();

    const afterUnfollowRow = await rawDb
      .prepare(
        `SELECT u.followers_count,
                (SELECT COUNT(*) FROM user_follows WHERE following_id = u.id) AS actual_count
         FROM users u WHERE u.id = ?`,
      )
      .bind(raceTargetId)
      .first<{ followers_count: number; actual_count: number }>();
    assert.equal(afterUnfollowRow?.followers_count, 0);
    assert.equal(afterUnfollowRow?.actual_count, 0);
  });
});
