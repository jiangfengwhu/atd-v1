import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { type APIRequestContext, expect, test } from '@playwright/test';
import { SHARE_RECIPIENTS_QUERIES } from '../../src/routes/messages';

interface SqliteStatement {
  all(...params: unknown[]): Array<Record<string, unknown>>;
  get(...params: unknown[]): Record<string, unknown> | undefined;
  run(...params: unknown[]): unknown;
}

interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

async function openInMemorySqlite(): Promise<SqliteDatabase> {
  const specifier = `node:${'sqlite'}`;
  const mod = (await import(specifier)) as {
    DatabaseSync: new (filename: string) => SqliteDatabase;
  };
  return new mod.DatabaseSync(':memory:');
}

function applyMigrations(
  db: SqliteDatabase,
  options?: { exclude?: string[] },
): void {
  const excluded = new Set(options?.exclude ?? []);
  const migrationsDir = path.resolve(process.cwd(), 'migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql') && !excluded.has(file))
    .sort();

  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    db.exec(sql);
  }
}

function explainQueryPlan(
  db: SqliteDatabase,
  sql: string,
  params: unknown[],
): string[] {
  const rows = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params);
  return rows.map((row) => String(row.detail ?? ''));
}

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginUser(
  request: APIRequestContext,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendJson = await sendRes.json();
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

const LEGACY_EMPTY_QUERY = `SELECT
  u.id,
  u.nickname,
  u.avatar_seed,
  COALESCE(up.avatar_url, '') AS avatar_url,
  COALESCE(up.bio, '') AS bio,
  CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
  COALESCE(oa.badge_label, '') AS official_badge,
  CASE WHEN uf_out.following_id IS NOT NULL THEN 1 ELSE 0 END AS is_following,
  CASE WHEN uf_in.follower_id IS NOT NULL THEN 1 ELSE 0 END AS is_follower,
  (
    SELECT MAX(dm.created_at)
    FROM direct_messages dm
    WHERE (dm.sender_id = ? AND dm.receiver_id = u.id)
       OR (dm.sender_id = u.id AND dm.receiver_id = ?)
  ) AS last_dm_at
FROM users u
LEFT JOIN user_profiles up ON up.user_id = u.id
LEFT JOIN official_accounts oa ON oa.user_id = u.id
LEFT JOIN user_follows uf_out ON uf_out.follower_id = ? AND uf_out.following_id = u.id
LEFT JOIN user_follows uf_in ON uf_in.follower_id = u.id AND uf_in.following_id = ?
WHERE u.id != ?
ORDER BY
  CASE WHEN last_dm_at IS NOT NULL THEN 1 ELSE 0 END DESC,
  CASE WHEN uf_out.following_id IS NOT NULL AND uf_in.follower_id IS NOT NULL THEN 1 ELSE 0 END DESC,
  is_following DESC,
  is_follower DESC,
  last_dm_at DESC,
  u.created_at DESC
LIMIT ?`;

const LEGACY_SEARCH_QUERY = `SELECT
  u.id,
  u.nickname,
  u.avatar_seed,
  COALESCE(up.avatar_url, '') AS avatar_url,
  COALESCE(up.bio, '') AS bio,
  CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
  COALESCE(oa.badge_label, '') AS official_badge,
  CASE WHEN uf_out.following_id IS NOT NULL THEN 1 ELSE 0 END AS is_following,
  CASE WHEN uf_in.follower_id IS NOT NULL THEN 1 ELSE 0 END AS is_follower,
  (
    SELECT MAX(dm.created_at)
    FROM direct_messages dm
    WHERE (dm.sender_id = ? AND dm.receiver_id = u.id)
       OR (dm.sender_id = u.id AND dm.receiver_id = ?)
  ) AS last_dm_at
FROM users u
LEFT JOIN user_profiles up ON up.user_id = u.id
LEFT JOIN official_accounts oa ON oa.user_id = u.id
LEFT JOIN user_follows uf_out ON uf_out.follower_id = ? AND uf_out.following_id = u.id
LEFT JOIN user_follows uf_in ON uf_in.follower_id = u.id AND uf_in.following_id = ?
WHERE u.id != ? AND u.nickname LIKE ? ESCAPE '\\'
ORDER BY
  CASE WHEN LOWER(u.nickname) LIKE ? ESCAPE '\\' THEN 0 ELSE 1 END ASC,
  CASE WHEN last_dm_at IS NOT NULL THEN 1 ELSE 0 END DESC,
  CASE WHEN uf_out.following_id IS NOT NULL AND uf_in.follower_id IS NOT NULL THEN 1 ELSE 0 END DESC,
  is_following DESC,
  is_follower DESC,
  last_dm_at DESC,
  u.created_at DESC
LIMIT ?`;

test.describe('Share recipients query plan, ordering, and benchmark suite', () => {
  test('EXPLAIN QUERY PLAN eliminates correlated subqueries and full users scan for empty q', async () => {
    const db = await openInMemorySqlite();
    try {
      applyMigrations(db);

      const defaultPlan = explainQueryPlan(
        db,
        SHARE_RECIPIENTS_QUERIES.defaultCandidates,
        ['u-1', 'u-1', 'u-1', 'u-1', 16, 'u-1', 'u-1', 'u-1', 15],
      );
      const defaultJoined = defaultPlan.join('\n');

      expect(defaultJoined).not.toContain('CORRELATED SCALAR SUBQUERY');
      expect(defaultJoined).toContain(
        'SEARCH direct_messages USING COVERING INDEX idx_dm_sender_receiver_created',
      );
      expect(defaultJoined).toContain(
        'SEARCH direct_messages USING COVERING INDEX idx_dm_receiver_sender_created',
      );
      expect(defaultJoined).toContain(
        'SCAN users USING COVERING INDEX idx_users_created_at',
      );
      expect(defaultJoined).toContain(
        'SEARCH u USING INDEX sqlite_autoindex_users_1',
      );
      expect(
        defaultPlan.some((line) => /^SCAN\s+u(\b|$)/i.test(line)),
        `Unexpected full table scan on u:\n${defaultJoined}`,
      ).toBe(false);

      const prefixPlan = explainQueryPlan(
        db,
        SHARE_RECIPIENTS_QUERIES.searchByNicknamePrefix,
        ['u-1', 'u-1', 'u-1', 'u-1', 'alice', 'alice\u{10FFFF}', 'u-1', 15],
      );
      const prefixJoined = prefixPlan.join('\n');

      expect(prefixJoined).not.toContain('CORRELATED SCALAR SUBQUERY');
      expect(prefixJoined).toContain(
        'SEARCH u USING INDEX idx_users_nickname_lower_rank (nickname_lower>? AND nickname_lower<?)',
      );
      expect(
        prefixPlan.some((line) => /^SCAN\s+u(\b|$)/i.test(line)),
        `Unexpected full table scan on u:\n${prefixJoined}`,
      ).toBe(false);
      expect(prefixJoined).toContain(
        'SEARCH direct_messages USING COVERING INDEX idx_dm_sender_receiver_created',
      );
      expect(prefixJoined).toContain(
        'SEARCH direct_messages USING COVERING INDEX idx_dm_receiver_sender_created',
      );

      const infixPlan = explainQueryPlan(
        db,
        SHARE_RECIPIENTS_QUERIES.searchByNicknameInfix,
        [
          'u-1',
          'u-1',
          'u-1',
          'u-1',
          'u-1',
          '%alice%',
          'alice',
          'alice\u{10FFFF}',
          15,
        ],
      );
      const infixJoined = infixPlan.join('\n');
      expect(infixJoined).not.toContain('CORRELATED SCALAR SUBQUERY');
      expect(infixJoined).toContain(
        'SEARCH direct_messages USING COVERING INDEX idx_dm_sender_receiver_created',
      );
      expect(infixJoined).toContain(
        'SEARCH direct_messages USING COVERING INDEX idx_dm_receiver_sender_created',
      );
    } finally {
      db.close();
    }
  });

  test('preserves exact ordering and edge cases (self-DM, self in newest slice, empty social tables)', async () => {
    const db = await openInMemorySqlite();
    try {
      applyMigrations(db);
      db.exec('DELETE FROM users; DELETE FROM official_accounts;');

      const insUser = db.prepare(
        'INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      );
      const insFollow = db.prepare(
        'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
      );
      const insDm = db.prepare(
        'INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      );

      // Seed users with strictly increasing created_at; u-me is the very newest user
      const users: Array<[string, string, string]> = [
        ['u-dm-mutual', 'DmMutual', '2026-01-01T00:01:00.000Z'],
        ['u-dm-following', 'DmFollowing', '2026-01-01T00:02:00.000Z'],
        ['u-dm-follower', 'DmFollower', '2026-01-01T00:03:00.000Z'],
        ['u-dm-old', 'DmOld', '2026-01-01T00:04:00.000Z'],
        ['u-dm-new', 'DmNew', '2026-01-01T00:05:00.000Z'],
        ['u-mutual', 'MutualOnly', '2026-01-01T00:06:00.000Z'],
        ['u-following', 'FollowingOnly', '2026-01-01T00:07:00.000Z'],
        ['u-follower', 'FollowerOnly', '2026-01-01T00:08:00.000Z'],
        ['u-newest-2', 'NewestTwo', '2026-01-01T00:09:00.000Z'],
        ['u-newest-1', 'NewestOne', '2026-01-01T00:10:00.000Z'],
        ['u-me', 'CurrentUser', '2026-01-01T00:11:00.000Z'],
        ['u-brand-new', 'BrandNewUser', '2026-01-01T00:12:00.000Z'],
      ];
      for (const [id, nick, ts] of users) {
        insUser.run(
          id,
          `${id}@example.com`,
          nick,
          nick.toLowerCase(),
          `seed-${id}`,
          ts,
          ts,
        );
      }

      // Follows relative to u-me
      const fTs = '2026-01-02T00:00:00.000Z';
      insFollow.run('u-me', 'u-dm-mutual', fTs);
      insFollow.run('u-dm-mutual', 'u-me', fTs);
      insFollow.run('u-me', 'u-dm-following', fTs);
      insFollow.run('u-dm-follower', 'u-me', fTs);
      insFollow.run('u-me', 'u-mutual', fTs);
      insFollow.run('u-mutual', 'u-me', fTs);
      insFollow.run('u-me', 'u-following', fTs);
      insFollow.run('u-follower', 'u-me', fTs);

      // DMs relative to u-me (including a self-DM that must be excluded)
      insDm.run(
        'dm-self',
        'u-me:u-me',
        'u-me',
        'u-me',
        'self note',
        1,
        '2026-01-03T00:10:00.000Z',
      );
      insDm.run(
        'dm-1',
        'u-dm-mutual:u-me',
        'u-me',
        'u-dm-mutual',
        'hi',
        1,
        '2026-01-03T00:01:00.000Z',
      );
      insDm.run(
        'dm-2',
        'u-dm-following:u-me',
        'u-dm-following',
        'u-me',
        'hi',
        1,
        '2026-01-03T00:02:00.000Z',
      );
      insDm.run(
        'dm-3',
        'u-dm-follower:u-me',
        'u-me',
        'u-dm-follower',
        'hi',
        1,
        '2026-01-03T00:03:00.000Z',
      );
      insDm.run(
        'dm-4',
        'u-dm-old:u-me',
        'u-me',
        'u-dm-old',
        'older',
        1,
        '2026-01-03T00:04:00.000Z',
      );
      insDm.run(
        'dm-5',
        'u-dm-new:u-me',
        'u-dm-new',
        'u-me',
        'newer',
        1,
        '2026-01-03T00:05:00.000Z',
      );

      const expectedOrder = [
        'u-dm-mutual',
        'u-dm-following',
        'u-dm-follower',
        'u-dm-new',
        'u-dm-old',
        'u-mutual',
        'u-following',
        'u-follower',
        'u-brand-new',
        'u-newest-1',
        'u-newest-2',
      ];

      const optRows = db
        .prepare(SHARE_RECIPIENTS_QUERIES.defaultCandidates)
        .all('u-me', 'u-me', 'u-me', 'u-me', 16, 'u-me', 'u-me', 'u-me', 15);
      expect(optRows.map((r) => r.id)).toEqual(expectedOrder);

      const legacyRows = db
        .prepare(LEGACY_EMPTY_QUERY)
        .all('u-me', 'u-me', 'u-me', 'u-me', 'u-me', 15);
      expect(optRows.map((r) => r.id)).toEqual(legacyRows.map((r) => r.id));

      // Edge case: brand-new user with no DMs and no follows, who is the newest user in users,
      // requesting limit=3 must still receive 3 other newest users (not 2) and never themselves.
      const newUserRows = db
        .prepare(SHARE_RECIPIENTS_QUERIES.defaultCandidates)
        .all(
          'u-brand-new',
          'u-brand-new',
          'u-brand-new',
          'u-brand-new',
          4,
          'u-brand-new',
          'u-brand-new',
          'u-brand-new',
          3,
        );
      expect(newUserRows.map((r) => r.id)).toEqual([
        'u-me',
        'u-newest-1',
        'u-newest-2',
      ]);

      // Non-empty q: prefix matches come before substring matches, preserving DM/follow ordering
      const prefixOpt = db
        .prepare(SHARE_RECIPIENTS_QUERIES.searchByNicknamePrefix)
        .all('u-me', 'u-me', 'u-me', 'u-me', 'dm', 'dm\u{10FFFF}', 'u-me', 15);
      const infixOpt =
        prefixOpt.length < 15
          ? db
              .prepare(SHARE_RECIPIENTS_QUERIES.searchByNicknameInfix)
              .all(
                'u-me',
                'u-me',
                'u-me',
                'u-me',
                'u-me',
                '%dm%',
                'dm',
                'dm\u{10FFFF}',
                15 - prefixOpt.length,
              )
          : [];
      const searchOpt = [...prefixOpt, ...infixOpt];
      const searchLegacy = db
        .prepare(LEGACY_SEARCH_QUERY)
        .all('u-me', 'u-me', 'u-me', 'u-me', 'u-me', '%Dm%', 'dm%', 15);
      expect(searchOpt.map((r) => r.id)).toEqual(searchLegacy.map((r) => r.id));
      expect(searchOpt.map((r) => r.id)).toEqual([
        'u-dm-mutual',
        'u-dm-following',
        'u-dm-follower',
        'u-dm-new',
        'u-dm-old',
      ]);
    } finally {
      db.close();
    }
  });

  test('benchmark on 5,000 users and 20,000 DMs confirms identical results and major latency reduction', async () => {
    const seedDataset = async (withNewIndexes: boolean) => {
      const db = await openInMemorySqlite();
      applyMigrations(
        db,
        withNewIndexes
          ? undefined
          : { exclude: ['0010_share_recipients_indexes.sql'] },
      );

      db.exec('BEGIN');
      const insUser = db.prepare(
        'INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      );
      const baseTs = Date.UTC(2026, 0, 1, 0, 0, 0);
      for (let i = 0; i < 5000; i++) {
        const id = `u-${String(i).padStart(5, '0')}`;
        const ts = new Date(baseTs + i * 1000).toISOString();
        const nick =
          i % 50 === 0
            ? `Alice_${i}`
            : i % 75 === 0
              ? `Bob_Alice_${i}`
              : `User_${i}`;
        insUser.run(
          id,
          `${id}@example.com`,
          nick,
          nick.toLowerCase(),
          `seed-${i}`,
          ts,
          ts,
        );
      }

      const insFollow = db.prepare(
        'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
      );
      for (let i = 1; i <= 20; i++) {
        const peer = `u-${String(i * 100).padStart(5, '0')}`;
        const ts = new Date(baseTs + 10_000_000 + i * 1000).toISOString();
        insFollow.run('u-00000', peer, ts);
        if (i <= 10) {
          insFollow.run(peer, 'u-00000', ts);
        }
      }
      for (let i = 21; i <= 35; i++) {
        const peer = `u-${String(i * 100).padStart(5, '0')}`;
        const ts = new Date(baseTs + 10_000_000 + i * 1000).toISOString();
        insFollow.run(peer, 'u-00000', ts);
      }

      const insDm = db.prepare(
        'INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      );
      for (let i = 0; i < 20000; i++) {
        const a = i < 500 ? 0 : (i % 4999) + 1;
        const b = i < 500 ? ((i % 25) + 1) * 50 : ((i * 7 + 13) % 4999) + 1;
        const sender =
          i % 2 === 0
            ? `u-${String(a).padStart(5, '0')}`
            : `u-${String(b).padStart(5, '0')}`;
        const receiver =
          i % 2 === 0
            ? `u-${String(b).padStart(5, '0')}`
            : `u-${String(a).padStart(5, '0')}`;
        const key =
          sender < receiver ? `${sender}:${receiver}` : `${receiver}:${sender}`;
        const ts = new Date(baseTs + 20_000_000 + i * 1000).toISOString();
        insDm.run(`dm-${i}`, key, sender, receiver, `msg ${i}`, 1, ts);
      }
      db.exec('COMMIT');
      return db;
    };

    const measure = (
      db: SqliteDatabase,
      sql: string,
      params: unknown[],
      runs = 10,
    ) => {
      const stmt = db.prepare(sql);
      const first = stmt.all(...params);
      let totalMs = 0;
      for (let i = 0; i < runs; i++) {
        const t0 = performance.now();
        stmt.all(...params);
        totalMs += performance.now() - t0;
      }
      return {
        avgMs: totalMs / runs,
        ids: first.map((r) => String(r.id)),
      };
    };

    const dbBefore = await seedDataset(false);
    const dbAfter = await seedDataset(true);
    try {
      const beforeEmpty = measure(dbBefore, LEGACY_EMPTY_QUERY, [
        'u-00000',
        'u-00000',
        'u-00000',
        'u-00000',
        'u-00000',
        15,
      ]);
      const afterEmpty = measure(
        dbAfter,
        SHARE_RECIPIENTS_QUERIES.defaultCandidates,
        [
          'u-00000',
          'u-00000',
          'u-00000',
          'u-00000',
          16,
          'u-00000',
          'u-00000',
          'u-00000',
          15,
        ],
      );

      expect(afterEmpty.ids).toEqual(beforeEmpty.ids);
      expect(afterEmpty.avgMs).toBeLessThan(beforeEmpty.avgMs);

      const beforeSearch = measure(dbBefore, LEGACY_SEARCH_QUERY, [
        'u-00000',
        'u-00000',
        'u-00000',
        'u-00000',
        'u-00000',
        '%Alice%',
        'alice%',
        15,
      ]);
      const afterSearch = measure(
        dbAfter,
        SHARE_RECIPIENTS_QUERIES.searchByNicknamePrefix,
        [
          'u-00000',
          'u-00000',
          'u-00000',
          'u-00000',
          'alice',
          'alice\u{10FFFF}',
          'u-00000',
          15,
        ],
      );

      expect(afterSearch.ids).toEqual(beforeSearch.ids);
      expect(afterSearch.avgMs).toBeLessThan(beforeSearch.avgMs);
    } finally {
      dbBefore.close();
      dbAfter.close();
    }
  });

  test('GET /api/messages/share-recipients ranks DM peers, mutual, following, follower, and newest users accurately', async ({
    browser,
  }) => {
    const ctxMe = await browser.newContext();
    const ctxDm = await browser.newContext();
    const ctxMutual = await browser.newContext();
    const ctxFollowing = await browser.newContext();
    const ctxFollower = await browser.newContext();
    const ctxNewest = await browser.newContext();

    try {
      const tag = `Rank${Date.now().toString().slice(-5)}`;
      const userMe = await loginUser(
        ctxMe.request,
        makeEmail('rank-me'),
        `${tag}_Me`,
      );
      const userDm = await loginUser(
        ctxDm.request,
        makeEmail('rank-dm'),
        `Mid_${tag}_Dm`,
      );
      const userMutual = await loginUser(
        ctxMutual.request,
        makeEmail('rank-mutual'),
        `${tag}_Mutual`,
      );
      const userFollowing = await loginUser(
        ctxFollowing.request,
        makeEmail('rank-following'),
        `${tag}_Following`,
      );
      const userFollower = await loginUser(
        ctxFollower.request,
        makeEmail('rank-follower'),
        `${tag}_Follower`,
      );
      const userNewest = await loginUser(
        ctxNewest.request,
        makeEmail('rank-newest'),
        `${tag}_Newest`,
      );

      // Establish relationships
      expect(
        (
          await ctxMe.request.post(`/api/messages/with/${userDm.id}`, {
            data: { content: 'hello dm peer' },
          })
        ).status(),
      ).toBe(201);

      expect(
        (
          await ctxMe.request.post(`/api/users/${userMutual.id}/follow`)
        ).status(),
      ).toBe(200);
      expect(
        (
          await ctxMutual.request.post(`/api/users/${userMe.id}/follow`)
        ).status(),
      ).toBe(200);

      expect(
        (
          await ctxMe.request.post(`/api/users/${userFollowing.id}/follow`)
        ).status(),
      ).toBe(200);

      expect(
        (
          await ctxFollower.request.post(`/api/users/${userMe.id}/follow`)
        ).status(),
      ).toBe(200);

      // 1) Empty q: DM peer > mutual > following > follower > newest
      const defaultRes = await ctxMe.request.get(
        '/api/messages/share-recipients?limit=15',
      );
      expect(defaultRes.status()).toBe(200);
      const defaultJson = await defaultRes.json();
      const defaultIds: string[] = defaultJson.recipients.map(
        (r: { id: string }) => r.id,
      );

      expect(defaultIds).not.toContain(userMe.id);
      const idxDm = defaultIds.indexOf(userDm.id);
      const idxMutual = defaultIds.indexOf(userMutual.id);
      const idxFollowing = defaultIds.indexOf(userFollowing.id);
      const idxFollower = defaultIds.indexOf(userFollower.id);
      const idxNewest = defaultIds.indexOf(userNewest.id);

      expect(idxDm).toBeGreaterThanOrEqual(0);
      expect(idxMutual).toBeGreaterThan(idxDm);
      expect(idxFollowing).toBeGreaterThan(idxMutual);
      expect(idxFollower).toBeGreaterThan(idxFollowing);
      expect(idxNewest).toBeGreaterThan(idxFollower);

      // 2) Search q=tag: prefix matches (${tag}_*) come before substring match (Mid_${tag}_Dm)
      const searchRes = await ctxMe.request.get(
        `/api/messages/share-recipients?q=${encodeURIComponent(tag)}&limit=15`,
      );
      expect(searchRes.status()).toBe(200);
      const searchJson = await searchRes.json();
      const searchIds: string[] = searchJson.recipients.map(
        (r: { id: string }) => r.id,
      );

      expect(searchIds).toEqual([
        userMutual.id,
        userFollowing.id,
        userFollower.id,
        userNewest.id,
        userDm.id,
      ]);
    } finally {
      await ctxMe.close();
      await ctxDm.close();
      await ctxMutual.close();
      await ctxFollowing.close();
      await ctxFollower.close();
      await ctxNewest.close();
    }
  });
});
