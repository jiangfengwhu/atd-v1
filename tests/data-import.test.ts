import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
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
import type {
  CsvImportExecuteResult,
  CsvImportPreviewResult,
} from '../src/lib/data-import';
import { exportRoutes } from '../src/routes/exports';
import { importRoutes } from '../src/routes/imports';
import type { AppEnv, Bindings } from '../src/types';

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
