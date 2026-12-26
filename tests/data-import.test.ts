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
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  CsvParseError,
  parseCsv,
  serializeCsv,
  UTF8_BOM,
  unescapeCsvFormulaCell,
} from '../src/lib/csv';
import {
  type CsvImportExecuteResult,
  type CsvImportPreviewResult,
  executeCategoryCsvImport,
  previewCategoryCsvImport,
} from '../src/lib/data-import';
import { exportRoutes } from '../src/routes/exports';
import { importRoutes } from '../src/routes/imports';
import type { AppEnv, Bindings } from '../src/types';

interface QueryStats {
  roundTrips: number;
  statementsExecuted: number;
  maxParamsPerStatement: number;
  batchCalls: number;
  singleCalls: number;
}

function createStats(): QueryStats {
  return {
    roundTrips: 0,
    statementsExecuted: 0,
    maxParamsPerStatement: 0,
    batchCalls: 0,
    singleCalls: 0,
  };
}

function createInstrumentedD1(
  rawDb: D1Database,
  stats: QueryStats,
  maxAllowedParams = 100,
): D1Database {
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
    boundParams = 0,
  ): D1PreparedStatement {
    return new Proxy(stmt, {
      get(target, prop, receiver) {
        if (prop === 'bind') {
          return (...values: unknown[]) => {
            const bound = target.bind(...values);
            return wrapStatement(bound, values.length);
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
            stats.roundTrips += 1;
            stats.singleCalls += 1;
            stats.statementsExecuted += 1;
            return (target[prop] as (...a: unknown[]) => unknown)(...args);
          };
        }
        if (prop === '__rawStmt') return target;
        if (prop === '__boundParams') return boundParams;
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });
  }

  return new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === 'prepare') {
        return (query: string) => wrapStatement(target.prepare(query), 0);
      }
      if (prop === 'batch') {
        return <T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
          stats.roundTrips += 1;
          stats.batchCalls += 1;
          stats.statementsExecuted += statements.length;
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __boundParams?: number;
            };
            recordParams(wrapped.__boundParams ?? 0);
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

function createTestApp() {
  const app = new Hono<AppEnv>();
  app.route('/api/exports', exportRoutes);
  app.route('/api/imports', importRoutes);
  return app;
}

async function seedUserWithSession(
  db: D1Database,
  id: string,
  nickname: string,
  options?: { isPrivate?: boolean; status?: string; isOfficial?: boolean },
): Promise<{ cookie: string; email: string }> {
  const now = new Date().toISOString();
  const email = `${id}@test.local`;
  const token = `tok_${id}_${crypto.randomUUID()}`;
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + 86400 * 1000).toISOString();
  const isPrivate = options?.isPrivate ? 1 : 0;
  const status = options?.status ?? 'active';

  const stmts = [
    db
      .prepare(
        `INSERT OR REPLACE INTO users (
           id, email, nickname, nickname_lower, avatar_seed, status, is_private, followers_count, created_at, updated_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      )
      .bind(
        id,
        email,
        nickname,
        nickname.toLowerCase(),
        id,
        status,
        isPrivate,
        now,
        now,
      ),
    db
      .prepare(
        `INSERT OR REPLACE INTO user_profiles (user_id, avatar_url, bio, dm_policy, updated_at)
         VALUES (?, '', '', 'following', ?)`,
      )
      .bind(id, now),
    db
      .prepare(
        `INSERT OR REPLACE INTO sessions (id, user_id, token_hash, expires_at, created_at, last_active_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(`sess_${id}`, id, tokenHash, expiresAt, now, now),
  ];

  if (options?.isOfficial) {
    stmts.push(
      db
        .prepare(
          `INSERT OR REPLACE INTO official_accounts (user_id, handle, badge_label, created_at)
           VALUES (?, ?, '官方', ?)`,
        )
        .bind(id, `official_${id}`, now),
    );
  }

  await db.batch(stmts);
  return { cookie: `${USER_SESSION_COOKIE}=${token}`, email };
}

describe('RFC 4180 CSV parser unit tests', () => {
  it('parses UTF-8 BOM, quoted commas, escaped quotes, embedded newlines, and reverses formula escaping', () => {
    const csv = serializeCsv(
      ['user_id', 'nickname', 'bio'],
      [
        ['u1', '=Formula, "Name"\nLine2', '+cmd'],
        ['u2', '@mention', '  =1+1'],
        ['u3', "'normal_apostrophe", 'plain'],
      ],
    );
    assert.ok(csv.startsWith(UTF8_BOM));

    const parsed = parseCsv(csv);
    assert.deepEqual(parsed.headers, ['user_id', 'nickname', 'bio']);
    assert.equal(parsed.rows.length, 3);
    assert.deepEqual(parsed.rows[0].values, [
      'u1',
      '=Formula, "Name"\nLine2',
      '+cmd',
    ]);
    assert.deepEqual(parsed.rows[1].values, ['u2', '@mention', '  =1+1']);
    assert.deepEqual(parsed.rows[2].values, [
      'u3',
      "'normal_apostrophe",
      'plain',
    ]);
    assert.equal(unescapeCsvFormulaCell("'-123"), '-123');
    assert.equal(unescapeCsvFormulaCell("'hello"), "'hello");
  });

  it('rejects unclosed quotes and enforces maxDataRows', () => {
    assert.throws(
      () => parseCsv('user_id,nickname\n"u1,unclosed'),
      (err: unknown) => err instanceof CsvParseError && err.lineNumber === 2,
    );

    assert.throws(
      () => parseCsv('user_id\nu1\nu2\nu3\n', { maxDataRows: 2 }),
      (err: unknown) => err instanceof CsvParseError,
    );
  });
});

describe('CSV batch import API integration tests', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let db: D1Database;
  const app = createTestApp();
  const runId = crypto.randomUUID().slice(0, 8);

  const mainId = `imp_main_${runId}`;
  const pub1Id = `imp_pub1_${runId}`;
  const pub2Id = `imp_pub2_${runId}`;
  const privId = `imp_priv_${runId}`;
  const blockedPeerId = `imp_blk_${runId}`;
  const officialId = `imp_off_${runId}`;
  const inactiveId = `imp_inact_${runId}`;
  const rateLimitUserId = `imp_rl_${runId}`;

  let mainCookie = '';
  let rateLimitCookie = '';

  const createdUserIds = [
    mainId,
    pub1Id,
    pub2Id,
    privId,
    blockedPeerId,
    officialId,
    inactiveId,
    rateLimitUserId,
  ];

  function makeEnv(overrides?: Partial<Bindings>): Bindings {
    return {
      DB: db,
      EXPORT_CSV_MAX_PER_WINDOW: '50',
      IMPORT_CSV_MAX_PER_WINDOW: '50',
      ...overrides,
    };
  }

  async function req(
    urlPath: string,
    options?: {
      method?: string;
      cookie?: string;
      json?: unknown;
      formData?: FormData;
      envOverrides?: Partial<Bindings>;
    },
  ) {
    const headers = new Headers();
    if (options?.cookie) {
      headers.set('Cookie', options.cookie);
    }
    let body: BodyInit | undefined;
    if (options?.formData) {
      body = options.formData;
    } else if (options?.json !== undefined) {
      headers.set('Content-Type', 'application/json');
      body = JSON.stringify(options.json);
    }
    const request = new Request(`http://localhost${urlPath}`, {
      method: options?.method ?? 'GET',
      headers,
      body,
    });
    return app.fetch(request, makeEnv(options?.envOverrides));
  }

  before(async () => {
    proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    db = proxy.env.DB;

    mainCookie = (await seedUserWithSession(db, mainId, `Main_${runId}`))
      .cookie;
    await seedUserWithSession(db, pub1Id, `Pub1_${runId}`);
    await seedUserWithSession(db, pub2Id, `Pub2_${runId}`);
    await seedUserWithSession(db, privId, `Priv_${runId}`, { isPrivate: true });
    await seedUserWithSession(db, blockedPeerId, `BlockedPeer_${runId}`);
    await seedUserWithSession(db, officialId, `Official_${runId}`, {
      isOfficial: true,
    });
    await seedUserWithSession(db, inactiveId, `Inactive_${runId}`, {
      status: 'suspended',
    });
    rateLimitCookie = (
      await seedUserWithSession(db, rateLimitUserId, `RL_${runId}`)
    ).cookie;
  });

  after(async () => {
    try {
      const placeholders = createdUserIds.map(() => '?').join(', ');
      await db.batch([
        db
          .prepare(
            `DELETE FROM user_import_logs WHERE user_id IN (${placeholders})`,
          )
          .bind(...createdUserIds),
        db
          .prepare(
            `DELETE FROM user_export_logs WHERE user_id IN (${placeholders})`,
          )
          .bind(...createdUserIds),
        db
          .prepare(
            `DELETE FROM user_list_members WHERE list_id IN (SELECT id FROM user_lists WHERE owner_id IN (${placeholders}))`,
          )
          .bind(...createdUserIds),
        db
          .prepare(`DELETE FROM user_lists WHERE owner_id IN (${placeholders})`)
          .bind(...createdUserIds),
        db
          .prepare(
            `DELETE FROM user_muted_words WHERE user_id IN (${placeholders})`,
          )
          .bind(...createdUserIds),
        db
          .prepare(
            `DELETE FROM user_mutes WHERE muter_id IN (${placeholders}) OR muted_id IN (${placeholders})`,
          )
          .bind(...createdUserIds, ...createdUserIds),
        db
          .prepare(
            `DELETE FROM user_blocks WHERE blocker_id IN (${placeholders}) OR blocked_id IN (${placeholders})`,
          )
          .bind(...createdUserIds, ...createdUserIds),
        db
          .prepare(
            `DELETE FROM follow_requests WHERE requester_id IN (${placeholders}) OR target_id IN (${placeholders})`,
          )
          .bind(...createdUserIds, ...createdUserIds),
        db
          .prepare(
            `DELETE FROM user_follows WHERE follower_id IN (${placeholders}) OR following_id IN (${placeholders})`,
          )
          .bind(...createdUserIds, ...createdUserIds),
        db
          .prepare(
            `DELETE FROM official_accounts WHERE user_id IN (${placeholders})`,
          )
          .bind(...createdUserIds),
        db
          .prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`)
          .bind(...createdUserIds),
        db
          .prepare(
            `DELETE FROM user_profiles WHERE user_id IN (${placeholders})`,
          )
          .bind(...createdUserIds),
        db
          .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
          .bind(...createdUserIds),
      ]);
    } finally {
      await proxy?.dispose();
    }
  });

  it('enforces auth (401), Cache-Control: no-store, private, size/row limits (400), and rate limit (429)', async () => {
    const unauthRes = await req('/api/imports/csv/follows/preview', {
      method: 'POST',
      json: { csv: 'user_id\nu1\n', mode: 'merge' },
    });
    assert.equal(unauthRes.status, 401);
    assert.equal(unauthRes.headers.get('Cache-Control'), 'no-store, private');

    const badCatRes = await req('/api/imports/csv/unknown/preview', {
      method: 'POST',
      cookie: mainCookie,
      json: { csv: 'user_id\nu1\n' },
    });
    assert.equal(badCatRes.status, 400);

    const badHeaderRes = await req('/api/imports/csv/follows/preview', {
      method: 'POST',
      cookie: mainCookie,
      json: { csv: 'wrong_col\nabc\n' },
    });
    assert.equal(badHeaderRes.status, 400);

    const oversizedCsv = `user_id\n${'a'.repeat(1024 * 1024 + 100)}`;
    const oversizedRes = await req('/api/imports/csv/follows/preview', {
      method: 'POST',
      cookie: mainCookie,
      json: { csv: oversizedCsv },
    });
    assert.equal(oversizedRes.status, 400);

    const tooManyRows = [
      'user_id',
      ...Array.from({ length: 2001 }, (_, i) => `u_${i}`),
    ].join('\n');
    const tooManyRes = await req('/api/imports/csv/follows/preview', {
      method: 'POST',
      cookie: mainCookie,
      json: { csv: tooManyRows },
    });
    assert.equal(tooManyRes.status, 400);

    // Rate limit test with maxPerWindow = 1
    const firstExec = await req('/api/imports/csv/follows', {
      method: 'POST',
      cookie: rateLimitCookie,
      json: { csv: `user_id\n${pub1Id}\n`, mode: 'merge' },
      envOverrides: {
        IMPORT_CSV_MAX_PER_WINDOW: '1',
        IMPORT_CSV_WINDOW_SECONDS: '60',
      },
    });
    assert.equal(firstExec.status, 200);

    const secondExec = await req('/api/imports/csv/follows', {
      method: 'POST',
      cookie: rateLimitCookie,
      json: { csv: `user_id\n${pub2Id}\n`, mode: 'merge' },
      envOverrides: {
        IMPORT_CSV_MAX_PER_WINDOW: '1',
        IMPORT_CSV_WINDOW_SECONDS: '60',
      },
    });
    assert.equal(secondExec.status, 429);
    assert.equal(secondExec.headers.get('Cache-Control'), 'no-store, private');
    assert.ok(Number(secondExec.headers.get('Retry-After')) >= 1);
    const rlBody = (await secondExec.json()) as { code: string };
    assert.equal(rlBody.code, 'IMPORT_RATE_LIMITED');
  });

  it('supports follows export -> clear -> preview -> merge & overwrite with private follow_requests and followers_count invariants', async () => {
    const now = new Date().toISOString();
    // Seed initial follows and a mutual block with blockedPeerId
    await db.batch([
      db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(mainId, pub1Id, now),
      db
        .prepare(
          'UPDATE users SET followers_count = followers_count + 1 WHERE id = ?',
        )
        .bind(pub1Id),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(blockedPeerId, mainId, now),
    ]);

    // Export CSV
    const exportRes = await req('/api/exports/csv/follows', {
      cookie: mainCookie,
    });
    assert.equal(exportRes.status, 200);
    const exportedCsv = await exportRes.text();
    assert.ok(exportedCsv.includes(pub1Id));

    // Clear follow and decrement followers_count
    await db.batch([
      db.prepare('DELETE FROM user_follows WHERE follower_id = ?').bind(mainId),
      db
        .prepare(
          'UPDATE users SET followers_count = MAX(0, followers_count - 1) WHERE id = ?',
        )
        .bind(pub1Id),
    ]);

    const pub1CountBefore = await db
      .prepare('SELECT followers_count FROM users WHERE id = ?')
      .bind(pub1Id)
      .first<{ followers_count: number }>();

    // Preview with mixed valid (public + private) and invalid (self, inactive, blocked, missing, duplicate) rows
    const mixedCsv = [
      exportedCsv.trimEnd(),
      `${pub1Id},dup,,`,
      `${pub2Id},Pub2,,`,
      `${privId},Priv,,`,
      `${mainId},Self,,`,
      `${inactiveId},Inactive,,`,
      `${blockedPeerId},Blocked,,`,
      `non_existent_${runId},Ghost,,`,
    ].join('\r\n');

    const previewRes = await req('/api/imports/csv/follows/preview', {
      method: 'POST',
      cookie: mainCookie,
      json: { csv: mixedCsv, mode: 'merge' },
    });
    assert.equal(previewRes.status, 200);
    const preview = (await previewRes.json()) as CsvImportPreviewResult;
    assert.equal(preview.summary.toAdd, 2); // pub1Id, pub2Id
    assert.equal(preview.summary.toRequest, 1); // privId
    assert.equal(preview.summary.toSkip, 1); // duplicate pub1Id
    assert.equal(preview.summary.toFail, 4); // self, inactive, blocked, ghost

    // Confirm preview did not modify DB
    const followsAfterPreview = await db
      .prepare('SELECT COUNT(*) AS cnt FROM user_follows WHERE follower_id = ?')
      .bind(mainId)
      .first<{ cnt: number }>();
    assert.equal(followsAfterPreview?.cnt, 0);

    // Execute merge import
    const execRes = await req('/api/imports/csv/follows', {
      method: 'POST',
      cookie: mainCookie,
      json: { csv: mixedCsv, mode: 'merge' },
    });
    assert.equal(execRes.status, 200);
    const execBody = (await execRes.json()) as CsvImportExecuteResult;
    assert.equal(execBody.summary.imported, 2);
    assert.equal(execBody.summary.requested, 1);
    assert.equal(execBody.summary.skipped, 1);
    assert.equal(execBody.summary.failed, 4);

    // Check followers_count incremented & private account created follow_request instead of follow
    const [pub1After, privReq, privFollow] = await db.batch([
      db.prepare('SELECT followers_count FROM users WHERE id = ?').bind(pub1Id),
      db
        .prepare(
          'SELECT 1 AS ok FROM follow_requests WHERE requester_id = ? AND target_id = ?',
        )
        .bind(mainId, privId),
      db
        .prepare(
          'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ?',
        )
        .bind(mainId, privId),
    ]);
    assert.equal(
      (pub1After.results?.[0] as { followers_count: number } | undefined)
        ?.followers_count,
      (pub1CountBefore?.followers_count ?? 0) + 1,
    );
    assert.equal((privReq.results?.[0] as { ok: number } | undefined)?.ok, 1);
    assert.equal(privFollow.results?.length ?? 0, 0);

    // Overwrite mode with only pub1Id removes pub2Id and decrements pub2Id.followers_count
    const pub2BeforeOverwrite = await db
      .prepare('SELECT followers_count FROM users WHERE id = ?')
      .bind(pub2Id)
      .first<{ followers_count: number }>();

    const overwriteRes = await req('/api/imports/csv/follows', {
      method: 'POST',
      cookie: mainCookie,
      json: { csv: exportedCsv, mode: 'overwrite' },
    });
    assert.equal(overwriteRes.status, 200);
    const overwriteBody = (await overwriteRes.json()) as CsvImportExecuteResult;
    assert.equal(overwriteBody.summary.removed, 1);
    assert.equal(overwriteBody.summary.skipped, 1); // pub1Id already followed

    const pub2AfterOverwrite = await db
      .prepare('SELECT followers_count FROM users WHERE id = ?')
      .bind(pub2Id)
      .first<{ followers_count: number }>();
    assert.equal(
      pub2AfterOverwrite?.followers_count,
      Math.max(0, (pub2BeforeOverwrite?.followers_count ?? 1) - 1),
    );
  });

  it('supports blocks import enforcing official account rejection and bidirectional follow/request cleanup', async () => {
    const now = new Date().toISOString();
    // Ensure mutual follow between mainId and pub1Id + follow_request to privId
    await db.batch([
      db
        .prepare(
          'INSERT OR IGNORE INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(pub1Id, mainId, now),
      db
        .prepare(
          'UPDATE users SET followers_count = followers_count + 1 WHERE id = ?',
        )
        .bind(mainId),
    ]);

    const mainFollowersBefore = await db
      .prepare('SELECT followers_count FROM users WHERE id = ?')
      .bind(mainId)
      .first<{ followers_count: number }>();
    const pub1FollowersBefore = await db
      .prepare('SELECT followers_count FROM users WHERE id = ?')
      .bind(pub1Id)
      .first<{ followers_count: number }>();

    const blocksCsv = serializeCsv(
      ['user_id', 'nickname', 'blocked_at'],
      [
        [pub1Id, 'Pub1', now],
        [privId, 'Priv', now],
        [officialId, 'Official', now],
        [mainId, 'Self', now],
      ],
    );

    const res = await req('/api/imports/csv/blocks', {
      method: 'POST',
      cookie: mainCookie,
      json: { csv: blocksCsv, mode: 'merge' },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as CsvImportExecuteResult;
    assert.equal(body.summary.imported, 2); // pub1Id, privId
    assert.equal(body.summary.failed, 2); // officialId, mainId
    assert.ok(
      body.issues.some(
        (i) => i.identifier === officialId && i.reason.includes('官方'),
      ),
    );

    // Verify mutual follows and follow_requests are cleaned up and followers_count decremented
    const [followsLeft, reqsLeft, mainFollowersAfter, pub1FollowersAfter] =
      await db.batch([
        db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM user_follows
             WHERE (follower_id = ? AND following_id = ?) OR (follower_id = ? AND following_id = ?)`,
          )
          .bind(mainId, pub1Id, pub1Id, mainId),
        db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM follow_requests
             WHERE (requester_id = ? AND target_id = ?) OR (requester_id = ? AND target_id = ?)`,
          )
          .bind(mainId, privId, privId, mainId),
        db
          .prepare('SELECT followers_count FROM users WHERE id = ?')
          .bind(mainId),
        db
          .prepare('SELECT followers_count FROM users WHERE id = ?')
          .bind(pub1Id),
      ]);

    assert.equal(
      (followsLeft.results?.[0] as { cnt: number } | undefined)?.cnt,
      0,
    );
    assert.equal(
      (reqsLeft.results?.[0] as { cnt: number } | undefined)?.cnt,
      0,
    );
    assert.equal(
      (
        mainFollowersAfter.results?.[0] as
          | { followers_count: number }
          | undefined
      )?.followers_count,
      Math.max(0, (mainFollowersBefore?.followers_count ?? 1) - 1),
    );
    assert.equal(
      (
        pub1FollowersAfter.results?.[0] as
          | { followers_count: number }
          | undefined
      )?.followers_count,
      Math.max(0, (pub1FollowersBefore?.followers_count ?? 1) - 1),
    );

    // Export blocks CSV and test overwrite mode with empty list to clear blocks
    const exportRes = await req('/api/exports/csv/blocks', {
      cookie: mainCookie,
    });
    const exportedBlocksCsv = await exportRes.text();
    assert.ok(exportedBlocksCsv.includes(pub1Id));

    const clearRes = await req('/api/imports/csv/blocks', {
      method: 'POST',
      cookie: mainCookie,
      json: { csv: 'user_id,nickname,blocked_at\r\n', mode: 'overwrite' },
    });
    assert.equal(clearRes.status, 200);
    const clearBody = (await clearRes.json()) as CsvImportExecuteResult;
    assert.equal(clearBody.summary.removed, 2);
  });

  it('supports mutes, muted_words (50 cap + formula round-trip), and lists (block check + overwrite)', async () => {
    const futureIso = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
    const pastIso = new Date(Date.now() - 3600 * 1000).toISOString();

    // 1. Mutes
    const mutesCsv = serializeCsv(
      ['user_id', 'nickname', 'mute_notifications', 'expires_at', 'muted_at'],
      [
        [pub1Id, 'Pub1', 'false', futureIso, ''],
        [pub2Id, 'Pub2', 'true', pastIso, ''], // expired -> skipped
      ],
    );
    const muteRes = await req('/api/imports/csv/mutes', {
      method: 'POST',
      cookie: mainCookie,
      json: { csv: mutesCsv, mode: 'merge' },
    });
    assert.equal(muteRes.status, 200);
    const muteBody = (await muteRes.json()) as CsvImportExecuteResult;
    assert.equal(muteBody.summary.imported, 1);
    assert.equal(muteBody.summary.skipped, 1);

    // Export mutes -> overwrite with updated mute_notifications
    const muteExportRes = await req('/api/exports/csv/mutes', {
      cookie: mainCookie,
    });
    const exportedMutes = await muteExportRes.text();
    assert.ok(exportedMutes.includes(pub1Id));
    assert.ok(exportedMutes.includes('false'));

    // 2. Muted words (formula-escaped keyword + 50 cap + invalid target)
    const mwRows: Array<Array<string>> = [
      ['+promo_word', 'content', 'exclude_following', 'true', futureIso, ''],
      ['invalid_target_word', 'bad_target', 'all', 'false', '', ''],
      ...Array.from({ length: 51 }, (_, i) => [
        `kw_${i}_${runId}`,
        'both',
        'all',
        'false',
        '',
        '',
      ]),
    ];
    const mwCsv = serializeCsv(
      [
        'keyword',
        'target',
        'actor_scope',
        'mute_notifications',
        'expires_at',
        'created_at',
      ],
      mwRows,
    );
    const mwRes = await req('/api/imports/csv/muted_words', {
      method: 'POST',
      cookie: mainCookie,
      json: { csv: mwCsv, mode: 'merge' },
    });
    assert.equal(mwRes.status, 200);
    const mwBody = (await mwRes.json()) as CsvImportExecuteResult;
    assert.equal(mwBody.summary.imported, 50);
    // 1 invalid target + 2 over-limit keywords (51 + 1 = 52 valid -> 2 over cap)
    assert.equal(mwBody.summary.failed, 3);

    // Export muted words and verify formula-escaped '+promo_word' round-trips via overwrite
    const mwExportRes = await req('/api/exports/csv/muted_words', {
      cookie: mainCookie,
    });
    const exportedMwCsv = await mwExportRes.text();
    assert.ok(exportedMwCsv.includes("'+promo_word"));

    const mwOverwriteRes = await req('/api/imports/csv/muted_words', {
      method: 'POST',
      cookie: mainCookie,
      json: {
        csv: serializeCsv(
          [
            'keyword',
            'target',
            'actor_scope',
            'mute_notifications',
            'expires_at',
          ],
          [['+promo_word', 'both', 'all', 'false', '']],
        ),
        mode: 'overwrite',
      },
    });
    assert.equal(mwOverwriteRes.status, 200);
    const mwOverwriteBody =
      (await mwOverwriteRes.json()) as CsvImportExecuteResult;
    assert.equal(mwOverwriteBody.summary.updated, 1);
    assert.equal(mwOverwriteBody.summary.removed, 49);

    // 3. Lists (with member, empty list, blocked member rejected, export round-trip, overwrite)
    const listsCsv = serializeCsv(
      [
        'list_id',
        'list_name',
        'list_description',
        'member_user_id',
        'member_nickname',
        'added_at',
      ],
      [
        ['', '核心创作者', '高质量账号', pub1Id, 'Pub1', ''],
        ['', '核心创作者', '高质量账号', blockedPeerId, 'Blocked', ''], // blocked -> fail
        ['', '空列表分组', '暂时为空', '', '', ''],
      ],
    );
    const listRes = await req('/api/imports/csv/lists', {
      method: 'POST',
      cookie: mainCookie,
      json: { csv: listsCsv, mode: 'merge' },
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as CsvImportExecuteResult;
    assert.equal(listBody.summary.imported, 2); // 1 member + 1 empty list
    assert.equal(listBody.summary.failed, 1); // blockedPeerId

    // Export lists CSV, delete lists, re-import via multipart/form-data
    const listsExportRes = await req('/api/exports/csv/lists', {
      cookie: mainCookie,
    });
    const exportedListsCsv = await listsExportRes.text();
    assert.ok(exportedListsCsv.includes('核心创作者'));
    assert.ok(exportedListsCsv.includes('空列表分组'));
    assert.ok(exportedListsCsv.includes(pub1Id));

    await db.batch([
      db
        .prepare(
          'DELETE FROM user_list_members WHERE list_id IN (SELECT id FROM user_lists WHERE owner_id = ?)',
        )
        .bind(mainId),
      db.prepare('DELETE FROM user_lists WHERE owner_id = ?').bind(mainId),
    ]);

    const formData = new FormData();
    formData.append(
      'file',
      new File([exportedListsCsv], 'atd-lists.csv', { type: 'text/csv' }),
    );
    formData.append('mode', 'overwrite');
    const reimportListsRes = await req('/api/imports/csv/lists', {
      method: 'POST',
      cookie: mainCookie,
      formData,
    });
    assert.equal(reimportListsRes.status, 200);
    const reimportListsBody =
      (await reimportListsRes.json()) as CsvImportExecuteResult;
    assert.equal(reimportListsBody.summary.imported, 2);
    assert.equal(reimportListsBody.summary.failed, 0);

    // Check audit logs recorded
    const logCount = await db
      .prepare('SELECT COUNT(*) AS cnt FROM user_import_logs WHERE user_id = ?')
      .bind(mainId)
      .first<{ cnt: number }>();
    assert.ok((logCount?.cnt ?? 0) >= 6);
  });

  it('preserves missing-header errors, mute option header aliases, defaults, and issue messages', async () => {
    const futureIso = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    const pastIso = new Date(Date.now() - 7200 * 1000).toISOString();

    // Missing required user_id header error messages per category
    const missingHeaderCases: Array<[string, string]> = [
      ['follows', '关注名单 CSV 缺少必需表头列：user_id'],
      ['blocks', '拉黑名单 CSV 缺少必需表头列：user_id'],
      ['mutes', '屏蔽名单 CSV 缺少必需表头列：user_id'],
    ];
    for (const [category, expectedError] of missingHeaderCases) {
      const res = await req(`/api/imports/csv/${category}/preview`, {
        method: 'POST',
        cookie: mainCookie,
        json: { csv: 'nickname\nAlice\n', mode: 'merge' },
      });
      assert.equal(res.status, 400);
      const body = (await res.json()) as { error: string };
      assert.equal(body.error, expectedError);
    }

    // Mutes preview: hide_notifications alias, empty user_id, duplicate, self-mute, invalid bool, invalid date, expired
    const mutesAliasCsv = serializeCsv(
      ['user_id', 'hide_notifications', 'expire_at'],
      [
        ['', 'true', ''],
        [pub2Id, 'false', futureIso],
        [pub2Id, 'true', futureIso],
        [mainId, 'true', ''],
        [privId, 'maybe', ''],
        [blockedPeerId, 'true', 'invalid-date'],
        [officialId, 'true', pastIso],
      ],
    );
    const mutesPreviewRes = await req('/api/imports/csv/mutes/preview', {
      method: 'POST',
      cookie: mainCookie,
      json: { csv: mutesAliasCsv, mode: 'merge' },
    });
    assert.equal(mutesPreviewRes.status, 200);
    const mutesPreview =
      (await mutesPreviewRes.json()) as CsvImportPreviewResult;
    assert.equal(mutesPreview.summary.totalRows, 7);
    assert.equal(mutesPreview.summary.toAdd, 1);
    assert.equal(mutesPreview.summary.toSkip, 2);
    assert.equal(mutesPreview.summary.toFail, 4);
    assert.deepEqual(
      mutesPreview.issues.map((i) => ({
        kind: i.kind,
        identifier: i.identifier,
        reason: i.reason,
      })),
      [
        { kind: 'failed', identifier: '(空)', reason: '缺少 user_id 字段' },
        {
          kind: 'skipped',
          identifier: pub2Id,
          reason: 'CSV 中存在重复记录',
        },
        { kind: 'failed', identifier: mainId, reason: '不能屏蔽自己' },
        {
          kind: 'failed',
          identifier: privId,
          reason: 'mute_notifications 必须为 true 或 false',
        },
        {
          kind: 'failed',
          identifier: blockedPeerId,
          reason: 'expires_at 时间格式无效',
        },
        {
          kind: 'skipped',
          identifier: officialId,
          reason: '屏蔽规则已过期，已跳过',
        },
      ],
    );

    // Muted words preview: mutenotifications alias, invalid bool, invalid date, expired
    const mwAliasCsv = serializeCsv(
      ['keyword', 'mutenotifications', 'expire_at'],
      [
        [`alias_ok_${runId}`, 'true', futureIso],
        [`alias_bad_bool_${runId}`, 'not_bool', ''],
        [`alias_bad_date_${runId}`, 'false', 'not-a-date'],
        [`alias_expired_${runId}`, 'true', pastIso],
      ],
    );
    const mwPreviewRes = await req('/api/imports/csv/muted_words/preview', {
      method: 'POST',
      cookie: mainCookie,
      json: { csv: mwAliasCsv, mode: 'merge' },
    });
    assert.equal(mwPreviewRes.status, 200);
    const mwPreview = (await mwPreviewRes.json()) as CsvImportPreviewResult;
    assert.equal(mwPreview.summary.totalRows, 4);
    assert.equal(mwPreview.summary.toAdd, 1);
    assert.equal(mwPreview.summary.toSkip, 1);
    assert.equal(mwPreview.summary.toFail, 2);
    assert.deepEqual(
      mwPreview.issues.map((i) => ({ kind: i.kind, reason: i.reason })),
      [
        { kind: 'failed', reason: 'mute_notifications 必须为 true 或 false' },
        { kind: 'failed', reason: 'expires_at 时间格式无效' },
        { kind: 'skipped', reason: '屏蔽词规则已过期，已跳过' },
      ],
    );
  });
});

describe('CSV batch import large-scale D1 batching & bind-param regression tests', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let rawDb: D1Database;
  const runId = crypto.randomUUID().slice(0, 8);
  const actorId = `bulk_actor_${runId}`;
  const targetCount = 2000;
  const targetIds = Array.from(
    { length: targetCount },
    (_, i) => `bulk_t_${runId}_${String(i).padStart(4, '0')}`,
  );
  const privateStartIdx = 1950; // last 50 targets are private accounts
  const allUserIds = [actorId, ...targetIds];

  function chunk<T>(items: readonly T[], size: number): T[][] {
    const out: T[][] = [];
    for (let i = 0; i < items.length; i += size) {
      out.push(items.slice(i, i + size));
    }
    return out;
  }

  before(async () => {
    proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    rawDb = proxy.env.DB;

    const now = new Date().toISOString();
    const seedStmts: D1PreparedStatement[] = [];
    // Insert actor + 2000 target users in multi-row VALUES chunks (10 cols * 9 rows = 90 params)
    for (const batch of chunk(allUserIds, 9)) {
      const tuples = batch
        .map(() => '(?, ?, ?, ?, ?, ?, ?, 0, ?, ?)')
        .join(', ');
      const bindings: unknown[] = [];
      for (const id of batch) {
        const isPrivate =
          id !== actorId && Number.parseInt(id.slice(-4), 10) >= privateStartIdx
            ? 1
            : 0;
        bindings.push(
          id,
          `${id}@bulk.local`,
          id,
          id.toLowerCase(),
          id,
          'active',
          isPrivate,
          now,
          now,
        );
      }
      seedStmts.push(
        rawDb
          .prepare(
            `INSERT OR REPLACE INTO users (
               id, email, nickname, nickname_lower, avatar_seed, status, is_private, followers_count, created_at, updated_at
             ) VALUES ${tuples}`,
          )
          .bind(...bindings),
      );
    }
    for (const stmtChunk of chunk(seedStmts, 100)) {
      await rawDb.batch(stmtChunk);
    }
  });

  after(async () => {
    try {
      const delStmts: D1PreparedStatement[] = [];
      for (const idChunk of chunk(allUserIds, 90)) {
        const ph = idChunk.map(() => '?').join(', ');
        delStmts.push(
          rawDb
            .prepare(
              `DELETE FROM user_list_members WHERE list_id IN (SELECT id FROM user_lists WHERE owner_id IN (${ph}))`,
            )
            .bind(...idChunk),
          rawDb
            .prepare(`DELETE FROM user_lists WHERE owner_id IN (${ph})`)
            .bind(...idChunk),
          rawDb
            .prepare(`DELETE FROM user_muted_words WHERE user_id IN (${ph})`)
            .bind(...idChunk),
          rawDb
            .prepare(`DELETE FROM user_mutes WHERE muter_id IN (${ph})`)
            .bind(...idChunk),
          rawDb
            .prepare(`DELETE FROM user_blocks WHERE blocker_id IN (${ph})`)
            .bind(...idChunk),
          rawDb
            .prepare(
              `DELETE FROM follow_requests WHERE requester_id IN (${ph})`,
            )
            .bind(...idChunk),
          rawDb
            .prepare(`DELETE FROM user_follows WHERE follower_id IN (${ph})`)
            .bind(...idChunk),
          rawDb
            .prepare(`DELETE FROM user_follows WHERE following_id IN (${ph})`)
            .bind(...idChunk),
          rawDb
            .prepare(`DELETE FROM users WHERE id IN (${ph})`)
            .bind(...idChunk),
        );
      }
      for (const stmtChunk of chunk(delStmts, 100)) {
        await rawDb.batch(stmtChunk);
      }
    } finally {
      await proxy?.dispose();
    }
  });

  it('keeps 2000-row follows preview <= 2 roundTrips and merge/overwrite execute <= 10 roundTrips with exact followers_count', async () => {
    const csv2000 = `user_id\n${targetIds.join('\n')}\n`;

    // 1. Preview 2000 rows (1950 public + 50 private)
    const previewStats = createStats();
    const previewDb = createInstrumentedD1(rawDb, previewStats, 100);
    const preview = await previewCategoryCsvImport(
      previewDb,
      actorId,
      'follows',
      csv2000,
      'merge',
    );
    assert.equal(preview.summary.totalRows, 2000);
    assert.equal(preview.summary.toAdd, 1950);
    assert.equal(preview.summary.toRequest, 50);
    assert.equal(preview.summary.toFail, 0);
    assert.ok(
      previewStats.roundTrips <= 2,
      `expected 2000-row follows preview roundTrips <= 2, got ${previewStats.roundTrips}`,
    );
    assert.ok(previewStats.maxParamsPerStatement <= 100);

    // 2. Execute 2000-row merge
    const mergeStats = createStats();
    const mergeDb = createInstrumentedD1(rawDb, mergeStats, 100);
    const mergeRes = await executeCategoryCsvImport(
      mergeDb,
      actorId,
      'follows',
      csv2000,
      'merge',
    );
    assert.equal(mergeRes.summary.imported, 1950);
    assert.equal(mergeRes.summary.requested, 50);
    assert.equal(mergeRes.summary.failed, 0);
    assert.ok(
      mergeStats.roundTrips <= 10,
      `expected 2000-row follows merge roundTrips <= 10, got ${mergeStats.roundTrips}`,
    );
    assert.ok(mergeStats.maxParamsPerStatement <= 100);

    // Verify DB state & followers_count
    const [followsCnt, reqCnt, samplePublic, samplePrivate] = await rawDb.batch(
      [
        rawDb
          .prepare(
            'SELECT COUNT(*) AS cnt FROM user_follows WHERE follower_id = ?',
          )
          .bind(actorId),
        rawDb
          .prepare(
            'SELECT COUNT(*) AS cnt FROM follow_requests WHERE requester_id = ?',
          )
          .bind(actorId),
        rawDb
          .prepare('SELECT followers_count FROM users WHERE id = ?')
          .bind(targetIds[0]),
        rawDb
          .prepare('SELECT followers_count FROM users WHERE id = ?')
          .bind(targetIds[privateStartIdx]),
      ],
    );
    assert.equal(
      (followsCnt.results?.[0] as { cnt: number } | undefined)?.cnt,
      1950,
    );
    assert.equal((reqCnt.results?.[0] as { cnt: number } | undefined)?.cnt, 50);
    assert.equal(
      (samplePublic.results?.[0] as { followers_count: number } | undefined)
        ?.followers_count,
      1,
    );
    assert.equal(
      (samplePrivate.results?.[0] as { followers_count: number } | undefined)
        ?.followers_count,
      0,
    );

    // 3. Execute overwrite replacing 1950 follows with first 500 (removing 1450)
    const csv500 = `user_id\n${targetIds.slice(0, 500).join('\n')}\n`;
    const overwriteStats = createStats();
    const overwriteDb = createInstrumentedD1(rawDb, overwriteStats, 100);
    const overwriteRes = await executeCategoryCsvImport(
      overwriteDb,
      actorId,
      'follows',
      csv500,
      'overwrite',
    );
    assert.equal(overwriteRes.summary.removed, 1450);
    assert.equal(overwriteRes.summary.skipped, 500);
    assert.equal(overwriteRes.summary.imported, 0);
    assert.ok(
      overwriteStats.roundTrips <= 10,
      `expected follows overwrite roundTrips <= 10, got ${overwriteStats.roundTrips}`,
    );
    assert.ok(overwriteStats.maxParamsPerStatement <= 100);

    const [keptTarget, removedTarget] = await rawDb.batch([
      rawDb
        .prepare('SELECT followers_count FROM users WHERE id = ?')
        .bind(targetIds[0]),
      rawDb
        .prepare('SELECT followers_count FROM users WHERE id = ?')
        .bind(targetIds[500]),
    ]);
    assert.equal(
      (keptTarget.results?.[0] as { followers_count: number } | undefined)
        ?.followers_count,
      1,
    );
    assert.equal(
      (removedTarget.results?.[0] as { followers_count: number } | undefined)
        ?.followers_count,
      0,
    );
  });

  it('keeps 2000-row blocks execute <= 10 roundTrips with bidirectional follow/request cleanup and accurate followers_count', async () => {
    const now = new Date().toISOString();
    // Actor currently follows targetIds[0..499] and has 50 follow_requests to targetIds[1950..1999].
    // Seed 200 targets (targetIds[0..199]) also following actorId (mutual follows -> actorId has 200 followers).
    const reverseFollowIds = targetIds.slice(0, 200);
    const setupStmts: D1PreparedStatement[] = [];
    for (const batch of chunk(reverseFollowIds, 30)) {
      const tuples = batch.map(() => '(?, ?, ?)').join(', ');
      const bindings: unknown[] = [];
      for (const followerId of batch) {
        bindings.push(followerId, actorId, now);
      }
      setupStmts.push(
        rawDb
          .prepare(
            `INSERT OR IGNORE INTO user_follows (follower_id, following_id, created_at) VALUES ${tuples}`,
          )
          .bind(...bindings),
      );
    }
    setupStmts.push(
      rawDb
        .prepare('UPDATE users SET followers_count = 200 WHERE id = ?')
        .bind(actorId),
    );
    await rawDb.batch(setupStmts);

    const blocksCsv2000 = `user_id\n${targetIds.join('\n')}\n`;
    const blockStats = createStats();
    const blockDb = createInstrumentedD1(rawDb, blockStats, 100);
    const blockRes = await executeCategoryCsvImport(
      blockDb,
      actorId,
      'blocks',
      blocksCsv2000,
      'merge',
    );
    assert.equal(blockRes.summary.imported, 2000);
    assert.equal(blockRes.summary.failed, 0);
    assert.ok(
      blockStats.roundTrips <= 10,
      `expected 2000-row blocks execute roundTrips <= 10, got ${blockStats.roundTrips}`,
    );
    assert.ok(blockStats.maxParamsPerStatement <= 100);

    // Verify blocks inserted, bidirectional follows & requests removed, and followers_count decremented to 0
    const [
      blocksCnt,
      followsFromActor,
      followsToActor,
      reqsCnt,
      actorCount,
      target0Count,
    ] = await rawDb.batch([
      rawDb
        .prepare('SELECT COUNT(*) AS cnt FROM user_blocks WHERE blocker_id = ?')
        .bind(actorId),
      rawDb
        .prepare(
          'SELECT COUNT(*) AS cnt FROM user_follows WHERE follower_id = ?',
        )
        .bind(actorId),
      rawDb
        .prepare(
          'SELECT COUNT(*) AS cnt FROM user_follows WHERE following_id = ?',
        )
        .bind(actorId),
      rawDb
        .prepare(
          'SELECT COUNT(*) AS cnt FROM follow_requests WHERE requester_id = ?',
        )
        .bind(actorId),
      rawDb
        .prepare('SELECT followers_count FROM users WHERE id = ?')
        .bind(actorId),
      rawDb
        .prepare('SELECT followers_count FROM users WHERE id = ?')
        .bind(targetIds[0]),
    ]);
    assert.equal(
      (blocksCnt.results?.[0] as { cnt: number } | undefined)?.cnt,
      2000,
    );
    assert.equal(
      (followsFromActor.results?.[0] as { cnt: number } | undefined)?.cnt,
      0,
    );
    assert.equal(
      (followsToActor.results?.[0] as { cnt: number } | undefined)?.cnt,
      0,
    );
    assert.equal((reqsCnt.results?.[0] as { cnt: number } | undefined)?.cnt, 0);
    assert.equal(
      (actorCount.results?.[0] as { followers_count: number } | undefined)
        ?.followers_count,
      0,
    );
    assert.equal(
      (target0Count.results?.[0] as { followers_count: number } | undefined)
        ?.followers_count,
      0,
    );

    // Clear all 2000 blocks via overwrite with empty CSV and verify roundTrips <= 10
    const unblockStats = createStats();
    const unblockDb = createInstrumentedD1(rawDb, unblockStats, 100);
    const unblockRes = await executeCategoryCsvImport(
      unblockDb,
      actorId,
      'blocks',
      'user_id\n',
      'overwrite',
    );
    assert.equal(unblockRes.summary.removed, 2000);
    assert.ok(
      unblockStats.roundTrips <= 10,
      `expected 2000-row blocks overwrite clear roundTrips <= 10, got ${unblockStats.roundTrips}`,
    );
    assert.ok(unblockStats.maxParamsPerStatement <= 100);
  });

  it('keeps 500-row mutes, muted_words, and lists batch imports <= 10 roundTrips and <= 100 params per statement', async () => {
    const subset500 = targetIds.slice(0, 500);

    // 1. 500-row mutes merge & overwrite
    const mutesCsv500 = [
      'user_id,mute_notifications',
      ...subset500.map((id) => `${id},true`),
    ].join('\n');
    const muteStats = createStats();
    const muteDb = createInstrumentedD1(rawDb, muteStats, 100);
    const muteRes = await executeCategoryCsvImport(
      muteDb,
      actorId,
      'mutes',
      mutesCsv500,
      'merge',
    );
    assert.equal(muteRes.summary.imported, 500);
    assert.ok(
      muteStats.roundTrips <= 10,
      `expected 500-row mutes merge roundTrips <= 10, got ${muteStats.roundTrips}`,
    );
    assert.ok(muteStats.maxParamsPerStatement <= 100);

    const mutesOverwriteCsv = [
      'user_id,mute_notifications',
      ...subset500.slice(0, 100).map((id) => `${id},false`),
    ].join('\n');
    const muteOvStats = createStats();
    const muteOvDb = createInstrumentedD1(rawDb, muteOvStats, 100);
    const muteOvRes = await executeCategoryCsvImport(
      muteOvDb,
      actorId,
      'mutes',
      mutesOverwriteCsv,
      'overwrite',
    );
    assert.equal(muteOvRes.summary.updated, 100);
    assert.equal(muteOvRes.summary.removed, 400);
    assert.ok(
      muteOvStats.roundTrips <= 10,
      `expected 500-row mutes overwrite roundTrips <= 10, got ${muteOvStats.roundTrips}`,
    );
    assert.ok(muteOvStats.maxParamsPerStatement <= 100);

    // 2. muted_words merge (50 cap) & overwrite
    const mwCsv = [
      'keyword,target,actor_scope,mute_notifications',
      ...Array.from({ length: 50 }, (_, i) => `bulk_kw_${i},both,all,false`),
    ].join('\n');
    const mwStats = createStats();
    const mwDb = createInstrumentedD1(rawDb, mwStats, 100);
    const mwRes = await executeCategoryCsvImport(
      mwDb,
      actorId,
      'muted_words',
      mwCsv,
      'merge',
    );
    assert.equal(mwRes.summary.imported, 50);
    assert.ok(
      mwStats.roundTrips <= 10,
      `expected muted_words merge roundTrips <= 10, got ${mwStats.roundTrips}`,
    );
    assert.ok(mwStats.maxParamsPerStatement <= 100);

    // 3. 500-row lists import across 5 lists (100 members each) + overwrite
    const listRows = subset500.map(
      (id, idx) => `BulkList_${Math.floor(idx / 100)},Desc,${id}`,
    );
    const listsCsv500 = [
      'list_name,list_description,member_user_id',
      ...listRows,
    ].join('\n');
    const listStats = createStats();
    const listDb = createInstrumentedD1(rawDb, listStats, 100);
    const listRes = await executeCategoryCsvImport(
      listDb,
      actorId,
      'lists',
      listsCsv500,
      'merge',
    );
    assert.equal(listRes.summary.imported, 500);
    assert.ok(
      listStats.roundTrips <= 10,
      `expected 500-row lists merge roundTrips <= 10, got ${listStats.roundTrips}`,
    );
    assert.ok(listStats.maxParamsPerStatement <= 100);

    const listOverwriteCsv = [
      'list_name,list_description,member_user_id',
      ...subset500.slice(0, 50).map((id) => `BulkList_0,UpdatedDesc,${id}`),
    ].join('\n');
    const listOvStats = createStats();
    const listOvDb = createInstrumentedD1(rawDb, listOvStats, 100);
    const listOvRes = await executeCategoryCsvImport(
      listOvDb,
      actorId,
      'lists',
      listOverwriteCsv,
      'overwrite',
    );
    assert.equal(listOvRes.summary.updated, 1);
    // 4 deleted lists + 50 removed members from BulkList_0 = 54
    assert.equal(listOvRes.summary.removed, 54);
    assert.ok(
      listOvStats.roundTrips <= 10,
      `expected 500-row lists overwrite roundTrips <= 10, got ${listOvStats.roundTrips}`,
    );
    assert.ok(listOvStats.maxParamsPerStatement <= 100);
  });
});
