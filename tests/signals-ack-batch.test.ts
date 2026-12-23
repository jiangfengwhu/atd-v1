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
import { signalsRoutes } from '../src/routes/signals';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api', signalsRoutes);

const TEST_INGEST_TOKEN = 'test-signals-ack-token-secret';

interface QueryStats {
  syncBatchCalls: number;
  syncSingleCalls: number;
  syncStatementsExecuted: number;
  syncSqls: string[];
  bgBatchCalls: number;
  bgSingleCalls: number;
  bgStatementsExecuted: number;
  bgSqls: string[];
  maxParamsPerStatement: number;
  frozen: boolean;
}

function createStats(): QueryStats {
  return {
    syncBatchCalls: 0,
    syncSingleCalls: 0,
    syncStatementsExecuted: 0,
    syncSqls: [],
    bgBatchCalls: 0,
    bgSingleCalls: 0,
    bgStatementsExecuted: 0,
    bgSqls: [],
    maxParamsPerStatement: 0,
    frozen: false,
  };
}

function createInstrumentedD1(
  rawDb: D1Database,
  stats: QueryStats,
  options?: { maxAllowedParams?: number; failDeleteBatch?: boolean },
): D1Database {
  const maxAllowedParams = options?.maxAllowedParams ?? 100;

  function recordParams(count: number) {
    if (count > stats.maxParamsPerStatement) {
      stats.maxParamsPerStatement = count;
    }
    if (count > maxAllowedParams) {
      throw new Error(
        `D1_ERROR: too many SQL variables (bound ${count} > limit ${maxAllowedParams})`,
      );
    }
  }

  function wrapStatement(
    stmt: D1PreparedStatement,
    sql: string,
    boundParams = 0,
  ): D1PreparedStatement {
    return new Proxy(stmt, {
      get(target, prop, receiver) {
        if (prop === 'bind') {
          return (...values: unknown[]) => {
            const bound = target.bind(...values);
            return wrapStatement(bound, sql, values.length);
          };
        }
        if (
          prop === 'first' ||
          prop === 'all' ||
          prop === 'run' ||
          prop === 'raw'
        ) {
          return (...args: unknown[]) => {
            recordParams(boundParams);
            if (stats.frozen) {
              stats.bgSingleCalls += 1;
              stats.bgStatementsExecuted += 1;
              stats.bgSqls.push(sql);
            } else {
              stats.syncSingleCalls += 1;
              stats.syncStatementsExecuted += 1;
              stats.syncSqls.push(sql);
            }
            return (target[prop] as (...a: unknown[]) => unknown)(...args);
          };
        }
        if (prop === '__rawStmt') return target;
        if (prop === '__boundParams') return boundParams;
        if (prop === '__sql') return sql;
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });
  }

  return new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === 'prepare') {
        return (query: string) =>
          wrapStatement(target.prepare(query), query, 0);
      }
      if (prop === 'batch') {
        return <T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
          if (statements.length === 0) {
            return Promise.reject(
              new Error('D1_ERROR: batch() called with empty statements array'),
            );
          }
          const sqls: string[] = [];
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __boundParams?: number;
              __sql?: string;
            };
            recordParams(wrapped.__boundParams ?? 0);
            if (wrapped.__sql) {
              sqls.push(wrapped.__sql);
            }
            return wrapped.__rawStmt ?? s;
          });

          if (stats.frozen) {
            stats.bgBatchCalls += 1;
            stats.bgStatementsExecuted += statements.length;
            stats.bgSqls.push(...sqls);
          } else {
            stats.syncBatchCalls += 1;
            stats.syncStatementsExecuted += statements.length;
            stats.syncSqls.push(...sqls);
          }

          if (
            options?.failDeleteBatch &&
            sqls.some((sql) => /^DELETE\s+FROM\s+autodev_/i.test(sql))
          ) {
            return Promise.reject(new Error('Simulated D1 cleanup failure'));
          }

          return target.batch<T>(rawStatements);
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
}

function createMockExecutionCtx(stats: QueryStats) {
  const pending: Promise<unknown>[] = [];
  return {
    ctx: {
      waitUntil(promise: Promise<unknown>) {
        stats.frozen = true;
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

function ackRequest(body: unknown): Request {
  return new Request('http://127.0.0.1/api/signals/ack', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-autodev-ingest-token': TEST_INGEST_TOKEN,
    },
    body: JSON.stringify(body),
  });
}

describe('POST /api/signals/ack D1 batching and async retention cleanup', () => {
  let disposeProxy: () => Promise<void>;
  let rawDb: D1Database;
  const prefix = `sigack_${Date.now()}`;

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    rawDb = proxy.env.DB;
    disposeProxy = proxy.dispose;
  });

  after(async () => {
    await rawDb.batch([
      rawDb
        .prepare('DELETE FROM autodev_feedback_queue WHERE id LIKE ?')
        .bind(`${prefix}%`),
      rawDb
        .prepare('DELETE FROM autodev_error_queue WHERE id LIKE ?')
        .bind(`${prefix}%`),
    ]);
    await disposeProxy();
  });

  it('batches 100 feedbackIds + 100 errorIds into 1 sync DB.batch (<=50 params/stmt) and offloads 14-day cleanup to waitUntil', async () => {
    const nowIso = new Date().toISOString();
    const expiredIso = new Date(
      Date.now() - 20 * 24 * 60 * 60 * 1000,
    ).toISOString();

    const feedbackIds: string[] = [];
    const errorIds: string[] = [];
    const seedStmts: D1PreparedStatement[] = [];

    for (let i = 0; i < 100; i += 1) {
      const fbId = `${prefix}_full_fb_${i}`;
      const errId = `${prefix}_full_err_${i}`;
      feedbackIds.push(fbId);
      errorIds.push(errId);
      seedStmts.push(
        rawDb
          .prepare(
            `INSERT INTO autodev_feedback_queue
             (id, content, category, page_route, user_hash, app_version, metadata_json, synced, created_at)
             VALUES (?, ?, 'bug', '/', 'u1', '1.0.0', '{}', 0, ?)`,
          )
          .bind(fbId, `Feedback ${i}`, nowIso),
        rawDb
          .prepare(
            `INSERT INTO autodev_error_queue
             (id, source, error_name, message, stack, route, http_status, app_version, environment, user_hash, metadata_json, synced, created_at)
             VALUES (?, 'frontend', 'Error', ?, '', '/', 500, '1.0.0', 'production', 'u1', '{}', 0, ?)`,
          )
          .bind(errId, `Error ${i}`, nowIso),
      );
    }

    // Seed expired synced rows (should be deleted in waitUntil) and old unsynced rows (must stay)
    const expiredSyncedFb = `${prefix}_expired_synced_fb`;
    const expiredSyncedErr = `${prefix}_expired_synced_err`;
    const expiredUnsyncedFb = `${prefix}_expired_unsynced_fb`;
    seedStmts.push(
      rawDb
        .prepare(
          `INSERT INTO autodev_feedback_queue
           (id, content, category, page_route, user_hash, app_version, metadata_json, synced, created_at)
           VALUES (?, 'old synced', 'bug', '/', 'u1', '1.0.0', '{}', 1, ?)`,
        )
        .bind(expiredSyncedFb, expiredIso),
      rawDb
        .prepare(
          `INSERT INTO autodev_error_queue
           (id, source, error_name, message, stack, route, http_status, app_version, environment, user_hash, metadata_json, synced, created_at)
           VALUES (?, 'frontend', 'Error', 'old synced', '', '/', 500, '1.0.0', 'production', 'u1', '{}', 1, ?)`,
        )
        .bind(expiredSyncedErr, expiredIso),
      rawDb
        .prepare(
          `INSERT INTO autodev_feedback_queue
           (id, content, category, page_route, user_hash, app_version, metadata_json, synced, created_at)
           VALUES (?, 'old unsynced', 'bug', '/', 'u1', '1.0.0', '{}', 0, ?)`,
        )
        .bind(expiredUnsyncedFb, expiredIso),
    );
    await rawDb.batch(seedStmts);

    const stats = createStats();
    const exec = createMockExecutionCtx(stats);

    const res = await app.fetch(
      ackRequest({ feedbackIds, errorIds }),
      {
        DB: createInstrumentedD1(rawDb, stats, { maxAllowedParams: 50 }),
        AUTODEV_INGEST_TOKEN: TEST_INGEST_TOKEN,
      } as never,
      exec.ctx as never,
    );

    assert.equal(res.status, 200);
    const json = (await res.json()) as {
      ok: boolean;
      ackedFeedback: number;
      ackedErrors: number;
    };
    assert.deepEqual(json, {
      ok: true,
      ackedFeedback: 100,
      ackedErrors: 100,
    });

    // Synchronous path: exactly 1 DB.batch with 4 chunked UPDATEs, 0 single run() calls
    assert.equal(stats.syncBatchCalls, 1);
    assert.equal(stats.syncSingleCalls, 0);
    assert.equal(stats.syncStatementsExecuted, 4);
    assert.equal(stats.maxParamsPerStatement, 50);
    assert.equal(
      stats.syncSqls.some((sql) => /^DELETE/i.test(sql)),
      false,
      'Retention DELETE must not run on the synchronous response path',
    );
    assert.equal(exec.pending.length, 1);

    // All 200 items are synced immediately
    const [fbSyncedRow, errSyncedRow] = await rawDb.batch<{ cnt: number }>([
      rawDb
        .prepare(
          'SELECT COUNT(*) AS cnt FROM autodev_feedback_queue WHERE id LIKE ? AND synced = 1',
        )
        .bind(`${prefix}_full_fb_%`),
      rawDb
        .prepare(
          'SELECT COUNT(*) AS cnt FROM autodev_error_queue WHERE id LIKE ? AND synced = 1',
        )
        .bind(`${prefix}_full_err_%`),
    ]);
    assert.equal(fbSyncedRow.results?.[0]?.cnt, 100);
    assert.equal(errSyncedRow.results?.[0]?.cnt, 100);

    // Flush waitUntil and verify background cleanup executed as 1 DB.batch with 2 DELETEs
    await exec.flush();
    assert.equal(stats.bgBatchCalls, 1);
    assert.equal(stats.bgSingleCalls, 0);
    assert.equal(stats.bgStatementsExecuted, 2);

    const [deletedFb, deletedErr, keptUnsyncedFb] = await rawDb.batch([
      rawDb
        .prepare('SELECT id FROM autodev_feedback_queue WHERE id = ?')
        .bind(expiredSyncedFb),
      rawDb
        .prepare('SELECT id FROM autodev_error_queue WHERE id = ?')
        .bind(expiredSyncedErr),
      rawDb
        .prepare('SELECT id FROM autodev_feedback_queue WHERE id = ?')
        .bind(expiredUnsyncedFb),
    ]);
    assert.equal(deletedFb.results?.length, 0);
    assert.equal(deletedErr.results?.length, 0);
    assert.equal(keptUnsyncedFb.results?.length, 1);
  });

  it('skips synchronous UPDATE DB.batch when feedbackIds and errorIds are empty and runs cleanup in waitUntil', async () => {
    const stats = createStats();
    const exec = createMockExecutionCtx(stats);

    const res = await app.fetch(
      ackRequest({ feedbackIds: [], errorIds: [] }),
      {
        DB: createInstrumentedD1(rawDb, stats),
        AUTODEV_INGEST_TOKEN: TEST_INGEST_TOKEN,
      } as never,
      exec.ctx as never,
    );

    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), {
      ok: true,
      ackedFeedback: 0,
      ackedErrors: 0,
    });
    assert.equal(stats.syncBatchCalls, 0);
    assert.equal(stats.syncSingleCalls, 0);
    assert.equal(exec.pending.length, 1);

    await exec.flush();
    assert.equal(stats.bgBatchCalls, 1);
    assert.equal(stats.bgSingleCalls, 0);
    assert.equal(stats.bgStatementsExecuted, 2);
  });

  it('deduplicates repeated IDs after filtering and 100-item truncation', async () => {
    const nowIso = new Date().toISOString();
    const fb1 = `${prefix}_dup_fb_1`;
    const fb2 = `${prefix}_dup_fb_2`;
    const err1 = `${prefix}_dup_err_1`;

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO autodev_feedback_queue
           (id, content, category, page_route, user_hash, app_version, metadata_json, synced, created_at)
           VALUES (?, 'dup 1', 'bug', '/', 'u1', '1.0.0', '{}', 0, ?)`,
        )
        .bind(fb1, nowIso),
      rawDb
        .prepare(
          `INSERT INTO autodev_feedback_queue
           (id, content, category, page_route, user_hash, app_version, metadata_json, synced, created_at)
           VALUES (?, 'dup 2', 'bug', '/', 'u1', '1.0.0', '{}', 0, ?)`,
        )
        .bind(fb2, nowIso),
      rawDb
        .prepare(
          `INSERT INTO autodev_error_queue
           (id, source, error_name, message, stack, route, http_status, app_version, environment, user_hash, metadata_json, synced, created_at)
           VALUES (?, 'frontend', 'Error', 'dup err', '', '/', 500, '1.0.0', 'production', 'u1', '{}', 0, ?)`,
        )
        .bind(err1, nowIso),
    ]);

    const stats = createStats();
    const exec = createMockExecutionCtx(stats);

    const res = await app.fetch(
      ackRequest({
        feedbackIds: [fb1, fb2, fb1, '', 123, 'x'.repeat(65), fb2],
        errorIds: [err1, err1, null, err1],
      }),
      {
        DB: createInstrumentedD1(rawDb, stats),
        AUTODEV_INGEST_TOKEN: TEST_INGEST_TOKEN,
      } as never,
      exec.ctx as never,
    );

    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), {
      ok: true,
      ackedFeedback: 2,
      ackedErrors: 1,
    });
    assert.equal(stats.syncBatchCalls, 1);
    assert.equal(stats.syncSingleCalls, 0);
    assert.equal(stats.maxParamsPerStatement, 2);

    await exec.flush();

    const [fbRows, errRow] = await rawDb.batch<{ synced: number }>([
      rawDb
        .prepare('SELECT synced FROM autodev_feedback_queue WHERE id IN (?, ?)')
        .bind(fb1, fb2),
      rawDb
        .prepare('SELECT synced FROM autodev_error_queue WHERE id = ?')
        .bind(err1),
    ]);
    assert.deepEqual(
      (fbRows.results ?? []).map((r) => r.synced),
      [1, 1],
    );
    assert.equal(errRow.results?.[0]?.synced, 1);
  });

  it('falls back to a single synchronous DB.batch with updates + cleanup when executionCtx is unavailable', async () => {
    const nowIso = new Date().toISOString();
    const expiredIso = new Date(
      Date.now() - 20 * 24 * 60 * 60 * 1000,
    ).toISOString();
    const fbId = `${prefix}_fallback_fb`;
    const expiredFbId = `${prefix}_fallback_expired_fb`;

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO autodev_feedback_queue
           (id, content, category, page_route, user_hash, app_version, metadata_json, synced, created_at)
           VALUES (?, 'fallback', 'bug', '/', 'u1', '1.0.0', '{}', 0, ?)`,
        )
        .bind(fbId, nowIso),
      rawDb
        .prepare(
          `INSERT INTO autodev_feedback_queue
           (id, content, category, page_route, user_hash, app_version, metadata_json, synced, created_at)
           VALUES (?, 'fallback expired', 'bug', '/', 'u1', '1.0.0', '{}', 1, ?)`,
        )
        .bind(expiredFbId, expiredIso),
    ]);

    const stats = createStats();
    // Call app.fetch without 3rd executionCtx argument
    const res = await app.fetch(ackRequest({ feedbackIds: [fbId] }), {
      DB: createInstrumentedD1(rawDb, stats),
      AUTODEV_INGEST_TOKEN: TEST_INGEST_TOKEN,
    } as never);

    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), {
      ok: true,
      ackedFeedback: 1,
      ackedErrors: 0,
    });
    assert.equal(stats.syncBatchCalls, 1);
    assert.equal(stats.syncSingleCalls, 0);
    assert.equal(stats.syncStatementsExecuted, 3); // 1 UPDATE + 2 DELETE

    const [updatedRow, deletedRow] = await rawDb.batch<{ synced: number }>([
      rawDb
        .prepare('SELECT synced FROM autodev_feedback_queue WHERE id = ?')
        .bind(fbId),
      rawDb
        .prepare('SELECT synced FROM autodev_feedback_queue WHERE id = ?')
        .bind(expiredFbId),
    ]);
    assert.equal(updatedRow.results?.[0]?.synced, 1);
    assert.equal(deletedRow.results?.length, 0);
  });

  it('catches and logs waitUntil retention cleanup errors without failing the ACK response', async () => {
    const nowIso = new Date().toISOString();
    const fbId = `${prefix}_errlog_fb`;
    await rawDb
      .prepare(
        `INSERT INTO autodev_feedback_queue
         (id, content, category, page_route, user_hash, app_version, metadata_json, synced, created_at)
         VALUES (?, 'errlog', 'bug', '/', 'u1', '1.0.0', '{}', 0, ?)`,
      )
      .bind(fbId, nowIso)
      .run();

    const stats = createStats();
    const exec = createMockExecutionCtx(stats);
    const loggedErrors: unknown[][] = [];
    const originalConsoleError = console.error;
    console.error = (...args: unknown[]) => {
      loggedErrors.push(args);
    };

    try {
      const res = await app.fetch(
        ackRequest({ feedbackIds: [fbId] }),
        {
          DB: createInstrumentedD1(rawDb, stats, { failDeleteBatch: true }),
          AUTODEV_INGEST_TOKEN: TEST_INGEST_TOKEN,
        } as never,
        exec.ctx as never,
      );

      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), {
        ok: true,
        ackedFeedback: 1,
        ackedErrors: 0,
      });

      // waitUntil promise must resolve (error caught & logged, never rejected)
      await exec.flush();
      assert.equal(loggedErrors.length, 1);
      assert.match(String(loggedErrors[0][0]), /retention cleanup failed/);
    } finally {
      console.error = originalConsoleError;
    }
  });
});
