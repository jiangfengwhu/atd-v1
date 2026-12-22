#!/usr/bin/env node
/**
 * Repeatable SQLite benchmark and EXPLAIN QUERY PLAN verifier for
 * materialized user counters and indexed discover / mention-candidate queries.
 *
 * Seeds an isolated in-memory SQLite database with 10,000 users, 50,000 follows,
 * and 20,000 posts, compares baseline vs optimized query plans, verifies exact
 * result equivalence across guest/auth/empty/prefix/Chinese-infix/self-demotion
 * scenarios, and records before-and-after p50/p95 latencies.
 *
 * Usage:
 *   node scripts/benchmark-user-counters.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const MIGRATIONS_DIR = path.join(ROOT_DIR, 'migrations');

const USER_COUNT = Number(process.env.BENCH_USERS || 10000);
const FOLLOW_COUNT = Number(process.env.BENCH_FOLLOWS || 50000);
const POST_COUNT = Number(process.env.BENCH_POSTS || 20000);
const ITERATIONS = Number(process.env.BENCH_ITERATIONS || 30);
const WARMUP = 5;
const UNICODE_PREFIX_UPPER_SUFFIX = '\u{10FFFF}';

const LATIN_PREFIXES = [
  'Alice',
  'Bob',
  'Charlie',
  'David',
  'Elena',
  'Frank',
  'Grace',
  'Henry',
  'Iris',
  'Jack',
  'Kira',
  'Liam',
  'Mia',
  'Noah',
  'Olivia',
  'Paul',
  'Quinn',
  'Ruby',
  'Sam',
  'Tina',
];

const CJK_PREFIXES = [
  '星海',
  '拾光',
  '云端',
  '代码',
  '前端',
  '架构',
  '清风',
  '极客',
  '林间',
  '晨曦',
];

function escapeSqlLike(input) {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function percentile(sortedValues, p) {
  if (sortedValues.length === 0) return 0;
  const idx = Math.min(
    sortedValues.length - 1,
    Math.ceil((p / 100) * sortedValues.length) - 1,
  );
  return sortedValues[idx];
}

function measure(fn, iterations = ITERATIONS) {
  for (let i = 0; i < WARMUP; i++) fn();
  const samples = [];
  for (let i = 0; i < iterations; i++) {
    const start = performance.now();
    fn();
    samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  return {
    p50: percentile(samples, 50),
    p95: percentile(samples, 95),
    mean: samples.reduce((a, b) => a + b, 0) / samples.length,
  };
}

function getQueryPlan(db, sql, params = []) {
  return db
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .all(...params)
    .map((r) => String(r.detail));
}

function demoteSelf(rows, viewerId) {
  if (!viewerId) return rows;
  const nonSelf = [];
  const self = [];
  for (const row of rows) {
    if (row.id === viewerId) self.push(row);
    else nonSelf.push(row);
  }
  return self.length > 0 ? [...nonSelf, ...self] : rows;
}

function main() {
  const db = new DatabaseSync(':memory:');

  const migrationFiles = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const preMigrations = migrationFiles.filter((f) => !f.startsWith('0012_'));
  const counterMigration = migrationFiles.find((f) => f.startsWith('0012_'));
  if (!counterMigration) {
    throw new Error('Missing 0012_user_counters_and_indexes.sql migration');
  }

  for (const file of preMigrations) {
    db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
  }

  // Seed 10,000 users, 50,000 follows, 20,000 posts
  const seedStart = performance.now();
  const baseTs = Date.UTC(2025, 6, 1, 0, 0, 0);
  db.exec('BEGIN');

  const insertUser = db.prepare(
    `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const insertProfile = db.prepare(
    `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
     VALUES (?, '', ?, ?)`,
  );

  for (let i = 0; i < USER_COUNT; i++) {
    const id = `u_${String(i).padStart(5, '0')}`;
    const ts = new Date(baseTs + i * 1000).toISOString();
    let nickname;
    if (i % 4 === 0) {
      nickname = `${CJK_PREFIXES[i % CJK_PREFIXES.length]}_${i}`;
    } else if (i % 17 === 0) {
      nickname = `用户_${CJK_PREFIXES[i % CJK_PREFIXES.length]}漫步_${i}`;
    } else {
      nickname = `${LATIN_PREFIXES[i % LATIN_PREFIXES.length]}_Dev_${i}`;
    }
    insertUser.run(id, `${id}@example.com`, nickname, `seed_${i}`, ts, ts);
    if (i % 3 === 0) {
      insertProfile.run(id, `Bio for ${nickname}`, ts);
    }
  }

  // Deterministic skewed follow graph (50,000 edges)
  const insertFollow = db.prepare(
    `INSERT OR IGNORE INTO user_follows (follower_id, following_id, created_at)
     VALUES (?, ?, ?)`,
  );
  let followsInserted = 0;
  for (let i = 0; i < FOLLOW_COUNT; i++) {
    const followerIdx = (i * 7 + Math.floor(i / 50)) % USER_COUNT;
    // Skew popular accounts toward lower indices while distributing across table
    const followingIdx =
      i % 5 === 0
        ? i % 200
        : (followerIdx + 1 + ((i * 13) % (USER_COUNT - 1))) % USER_COUNT;
    if (followerIdx === followingIdx) continue;
    const ts = new Date(baseTs + i * 500).toISOString();
    const res = insertFollow.run(
      `u_${String(followerIdx).padStart(5, '0')}`,
      `u_${String(followingIdx).padStart(5, '0')}`,
      ts,
    );
    followsInserted += Number(res.changes ?? 0);
  }

  // Ensure viewer u_00001 follows several top users for authenticated discover test
  const viewerId = 'u_00001';
  for (let t = 0; t < 15; t++) {
    if (t === 1) continue;
    insertFollow.run(
      viewerId,
      `u_${String(t).padStart(5, '0')}`,
      new Date(baseTs + 90_000_000 + t * 1000).toISOString(),
    );
  }

  // Seed 20,000 posts
  const insertPost = db.prepare(
    `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
     VALUES (?, ?, ?, '', '[]', 0, 0, ?, ?)`,
  );
  for (let i = 0; i < POST_COUNT; i++) {
    const authorIdx = i % 3 === 0 ? i % 500 : (i * 19) % USER_COUNT;
    const ts = new Date(baseTs + i * 1000).toISOString();
    insertPost.run(
      `p_${String(i).padStart(5, '0')}`,
      `u_${String(authorIdx).padStart(5, '0')}`,
      `Post #${i}`,
      ts,
      ts,
    );
  }

  db.exec('COMMIT');
  const seedMs = performance.now() - seedStart;

  // Baseline SQL queries (exact pre-optimization queries)
  const baselineDiscoverSql = `
    SELECT
      u.id,
      u.nickname,
      u.avatar_seed,
      COALESCE(up.avatar_url, '') AS avatar_url,
      COALESCE(up.bio, '') AS bio,
      CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
      COALESCE(oa.badge_label, '') AS official_badge,
      (SELECT COUNT(*) FROM user_follows uf WHERE uf.following_id = u.id) AS followers_count,
      (SELECT COUNT(*) FROM posts p WHERE p.author_id = u.id) AS posts_count
    FROM users u
    LEFT JOIN user_profiles up ON up.user_id = u.id
    LEFT JOIN official_accounts oa ON oa.user_id = u.id
    WHERE (? = '' OR u.id != ?)
      AND (? = '' OR NOT EXISTS (
        SELECT 1 FROM user_follows uf2
        WHERE uf2.follower_id = ? AND uf2.following_id = u.id
      ))
    ORDER BY followers_count DESC, posts_count DESC, u.created_at DESC
    LIMIT ?`;

  const baselineMentionEmptySql = `
    SELECT u.id, u.nickname, u.avatar_seed,
           COALESCE(up.avatar_url, '') AS avatar_url,
           COALESCE(up.bio, '') AS bio,
           CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
           COALESCE(oa.badge_label, '') AS official_badge,
           COALESCE(oa.handle, '') AS official_handle
    FROM users u
    LEFT JOIN user_profiles up ON up.user_id = u.id
    LEFT JOIN official_accounts oa ON oa.user_id = u.id
    ORDER BY is_official DESC,
             COALESCE(oa.is_feedback_account, 0) DESC,
             CASE WHEN ? != '' AND u.id = ? THEN 1 ELSE 0 END ASC,
             (SELECT COUNT(*) FROM user_follows uf WHERE uf.following_id = u.id) DESC,
             u.created_at DESC
    LIMIT ?`;

  const baselineMentionSearchSql = `
    SELECT u.id, u.nickname, u.avatar_seed,
           COALESCE(up.avatar_url, '') AS avatar_url,
           COALESCE(up.bio, '') AS bio,
           CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
           COALESCE(oa.badge_label, '') AS official_badge,
           COALESCE(oa.handle, '') AS official_handle
    FROM users u
    LEFT JOIN user_profiles up ON up.user_id = u.id
    LEFT JOIN official_accounts oa ON oa.user_id = u.id
    WHERE (u.nickname LIKE ? ESCAPE '\\' OR COALESCE(oa.handle, '') LIKE ? ESCAPE '\\' OR COALESCE(oa.badge_label, '') LIKE ? ESCAPE '\\' OR COALESCE(oa.description, '') LIKE ? ESCAPE '\\')
    ORDER BY is_official DESC,
             COALESCE(oa.is_feedback_account, 0) DESC,
             CASE WHEN LOWER(u.nickname) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(oa.handle, '')) LIKE ? ESCAPE '\\' THEN 0 ELSE 1 END ASC,
             CASE WHEN ? != '' AND u.id = ? THEN 1 ELSE 0 END ASC,
             (SELECT COUNT(*) FROM user_follows uf WHERE uf.following_id = u.id) DESC,
             u.created_at DESC
    LIMIT ?`;

  const prefixQ = 'alice';
  const cjkInfixQ = '漫步';
  const prefixLike = `%${escapeSqlLike(prefixQ)}%`;
  const prefixStartsWith = `${escapeSqlLike(prefixQ.toLowerCase())}%`;
  const cjkInfixLike = `%${escapeSqlLike(cjkInfixQ)}%`;
  const cjkInfixStartsWith = `${escapeSqlLike(cjkInfixQ.toLowerCase())}%`;

  // Capture baseline plans & timings BEFORE applying migration 0012
  const baselinePlans = {
    discoverGuest: getQueryPlan(db, baselineDiscoverSql, ['', '', '', '', 5]),
    discoverAuth: getQueryPlan(db, baselineDiscoverSql, [
      viewerId,
      viewerId,
      viewerId,
      viewerId,
      5,
    ]),
    mentionEmpty: getQueryPlan(db, baselineMentionEmptySql, [
      viewerId,
      viewerId,
      8,
    ]),
    mentionPrefix: getQueryPlan(db, baselineMentionSearchSql, [
      prefixLike,
      prefixLike,
      prefixLike,
      prefixLike,
      prefixStartsWith,
      prefixStartsWith,
      viewerId,
      viewerId,
      8,
    ]),
    mentionCjkInfix: getQueryPlan(db, baselineMentionSearchSql, [
      cjkInfixLike,
      cjkInfixLike,
      cjkInfixLike,
      cjkInfixLike,
      cjkInfixStartsWith,
      cjkInfixStartsWith,
      viewerId,
      viewerId,
      8,
    ]),
  };

  const stmtBaseDiscover = db.prepare(baselineDiscoverSql);
  const stmtBaseMentionEmpty = db.prepare(baselineMentionEmptySql);
  const stmtBaseMentionSearch = db.prepare(baselineMentionSearchSql);

  const baseDiscoverGuestRows = stmtBaseDiscover.all('', '', '', '', 5);
  const baseDiscoverAuthRows = stmtBaseDiscover.all(
    viewerId,
    viewerId,
    viewerId,
    viewerId,
    5,
  );
  const baseMentionEmptyRows = stmtBaseMentionEmpty.all(viewerId, viewerId, 8);
  const baseMentionPrefixRows = stmtBaseMentionSearch.all(
    prefixLike,
    prefixLike,
    prefixLike,
    prefixLike,
    prefixStartsWith,
    prefixStartsWith,
    viewerId,
    viewerId,
    8,
  );
  const baseMentionCjkInfixRows = stmtBaseMentionSearch.all(
    cjkInfixLike,
    cjkInfixLike,
    cjkInfixLike,
    cjkInfixLike,
    cjkInfixStartsWith,
    cjkInfixStartsWith,
    viewerId,
    viewerId,
    8,
  );

  const baseTimings = {
    discoverGuest: measure(() => stmtBaseDiscover.all('', '', '', '', 5)),
    discoverAuth: measure(() =>
      stmtBaseDiscover.all(viewerId, viewerId, viewerId, viewerId, 5),
    ),
    mentionEmpty: measure(() =>
      stmtBaseMentionEmpty.all(viewerId, viewerId, 8),
    ),
    mentionPrefix: measure(() =>
      stmtBaseMentionSearch.all(
        prefixLike,
        prefixLike,
        prefixLike,
        prefixLike,
        prefixStartsWith,
        prefixStartsWith,
        viewerId,
        viewerId,
        8,
      ),
    ),
    mentionCjkInfix: measure(() =>
      stmtBaseMentionSearch.all(
        cjkInfixLike,
        cjkInfixLike,
        cjkInfixLike,
        cjkInfixLike,
        cjkInfixStartsWith,
        cjkInfixStartsWith,
        viewerId,
        viewerId,
        8,
      ),
    ),
  };

  // Apply migration 0012 (materialized counters + backfill + composite indexes)
  const migrationStart = performance.now();
  db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, counterMigration), 'utf8'));
  const migrationMs = performance.now() - migrationStart;

  // Optimized SQL queries (matching src/routes/discover.ts and src/routes/users.ts)
  const optDiscoverGuestSql = `
    SELECT
      u.id,
      u.nickname,
      u.avatar_seed,
      COALESCE(up.avatar_url, '') AS avatar_url,
      COALESCE(up.bio, '') AS bio,
      CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
      COALESCE(oa.badge_label, '') AS official_badge,
      u.followers_count,
      u.posts_count
    FROM users u
    LEFT JOIN user_profiles up ON up.user_id = u.id
    LEFT JOIN official_accounts oa ON oa.user_id = u.id
    ORDER BY u.followers_count DESC, u.posts_count DESC, u.created_at DESC
    LIMIT ?`;

  const optDiscoverAuthSql = `
    SELECT
      u.id,
      u.nickname,
      u.avatar_seed,
      COALESCE(up.avatar_url, '') AS avatar_url,
      COALESCE(up.bio, '') AS bio,
      CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
      COALESCE(oa.badge_label, '') AS official_badge,
      u.followers_count,
      u.posts_count
    FROM users u
    LEFT JOIN user_follows uf2
      ON uf2.follower_id = ? AND uf2.following_id = u.id
    LEFT JOIN user_profiles up ON up.user_id = u.id
    LEFT JOIN official_accounts oa ON oa.user_id = u.id
    WHERE u.id != ?
      AND uf2.following_id IS NULL
    ORDER BY u.followers_count DESC, u.posts_count DESC, u.created_at DESC
    LIMIT ?`;

  const optOfficialAllSql = `
    SELECT u.id, u.nickname, u.avatar_seed,
           COALESCE(up.avatar_url, '') AS avatar_url,
           COALESCE(up.bio, '') AS bio,
           1 AS is_official,
           COALESCE(oa.badge_label, '') AS official_badge,
           COALESCE(oa.handle, '') AS official_handle
    FROM official_accounts oa
    CROSS JOIN users u ON u.id = oa.user_id
    LEFT JOIN user_profiles up ON up.user_id = u.id
    ORDER BY oa.is_feedback_account DESC, u.followers_count DESC, u.created_at DESC
    LIMIT ?`;

  const optOfficialMatchSql = `
    SELECT u.id, u.nickname, u.avatar_seed,
           COALESCE(up.avatar_url, '') AS avatar_url,
           COALESCE(up.bio, '') AS bio,
           1 AS is_official,
           COALESCE(oa.badge_label, '') AS official_badge,
           COALESCE(oa.handle, '') AS official_handle
    FROM official_accounts oa
    CROSS JOIN users u ON u.id = oa.user_id
    LEFT JOIN user_profiles up ON up.user_id = u.id
    WHERE u.nickname_lower LIKE ? ESCAPE '\\'
       OR LOWER(oa.handle) LIKE ? ESCAPE '\\'
       OR LOWER(oa.badge_label) LIKE ? ESCAPE '\\'
       OR LOWER(oa.description) LIKE ? ESCAPE '\\'
    ORDER BY oa.is_feedback_account DESC,
             CASE WHEN (u.nickname_lower >= ? AND u.nickname_lower < ?)
                    OR (LOWER(oa.handle) >= ? AND LOWER(oa.handle) < ?)
                  THEN 0 ELSE 1 END ASC,
             u.followers_count DESC,
             u.created_at DESC
    LIMIT ?`;

  const optEmptyTopUsersSql = `
    SELECT u.id, u.nickname, u.avatar_seed,
           COALESCE(up.avatar_url, '') AS avatar_url,
           COALESCE(up.bio, '') AS bio,
           0 AS is_official,
           '' AS official_badge,
           '' AS official_handle
    FROM users u
    LEFT JOIN official_accounts oa ON oa.user_id = u.id
    LEFT JOIN user_profiles up ON up.user_id = u.id
    WHERE oa.user_id IS NULL
    ORDER BY u.followers_count DESC, u.created_at DESC
    LIMIT ?`;

  const optPrefixUsersSql = `
    SELECT u.id, u.nickname, u.avatar_seed,
           COALESCE(up.avatar_url, '') AS avatar_url,
           COALESCE(up.bio, '') AS bio,
           0 AS is_official,
           '' AS official_badge,
           '' AS official_handle
    FROM users u
    LEFT JOIN official_accounts oa ON oa.user_id = u.id
    LEFT JOIN user_profiles up ON up.user_id = u.id
    WHERE u.nickname_lower >= ?
      AND u.nickname_lower < ?
      AND oa.user_id IS NULL
    ORDER BY u.followers_count DESC, u.created_at DESC
    LIMIT ?`;

  const optInfixUsersSql = `
    SELECT u.id, u.nickname, u.avatar_seed,
           COALESCE(up.avatar_url, '') AS avatar_url,
           COALESCE(up.bio, '') AS bio,
           0 AS is_official,
           '' AS official_badge,
           '' AS official_handle
    FROM users u
    LEFT JOIN official_accounts oa ON oa.user_id = u.id
    LEFT JOIN user_profiles up ON up.user_id = u.id
    WHERE oa.user_id IS NULL
      AND u.nickname_lower LIKE ? ESCAPE '\\'
      AND (u.nickname_lower < ? OR u.nickname_lower >= ?)
    ORDER BY u.followers_count DESC, u.created_at DESC
    LIMIT ?`;

  const stmtOptDiscoverGuest = db.prepare(optDiscoverGuestSql);
  const stmtOptDiscoverAuth = db.prepare(optDiscoverAuthSql);
  const stmtOptOfficialAll = db.prepare(optOfficialAllSql);
  const stmtOptOfficialMatch = db.prepare(optOfficialMatchSql);
  const stmtOptEmptyTop = db.prepare(optEmptyTopUsersSql);
  const stmtOptPrefix = db.prepare(optPrefixUsersSql);
  const stmtOptInfix = db.prepare(optInfixUsersSql);

  function runOptMentionEmpty(limit = 8) {
    const officials = stmtOptOfficialAll.all(limit);
    const top = demoteSelf(stmtOptEmptyTop.all(limit + 1), viewerId);
    return [...officials, ...top].slice(0, limit);
  }

  function runOptMentionSearch(q, limit = 8) {
    const qLower = q.toLowerCase();
    const prefixUpper = `${qLower}${UNICODE_PREFIX_UPPER_SUFFIX}`;
    const likePattern = `%${escapeSqlLike(qLower)}%`;
    const officials = stmtOptOfficialMatch.all(
      likePattern,
      likePattern,
      likePattern,
      likePattern,
      qLower,
      prefixUpper,
      qLower,
      prefixUpper,
      limit,
    );
    const prefix = demoteSelf(
      stmtOptPrefix.all(qLower, prefixUpper, limit + 1),
      viewerId,
    );
    let combined = [...officials, ...prefix];
    if (combined.length < limit) {
      const remaining = limit - combined.length;
      const infix = demoteSelf(
        stmtOptInfix.all(likePattern, qLower, prefixUpper, remaining + 1),
        viewerId,
      );
      combined = [...combined, ...infix];
    }
    return combined.slice(0, limit);
  }

  // Verify exact result equivalence
  const optDiscoverGuestRows = stmtOptDiscoverGuest.all(5);
  const optDiscoverAuthRows = stmtOptDiscoverAuth.all(viewerId, viewerId, 5);
  const optMentionEmptyRows = runOptMentionEmpty(8);
  const optMentionPrefixRows = runOptMentionSearch(prefixQ, 8);
  const optMentionCjkInfixRows = runOptMentionSearch(cjkInfixQ, 8);

  const comparisons = [
    ['discoverGuest', baseDiscoverGuestRows, optDiscoverGuestRows],
    ['discoverAuth', baseDiscoverAuthRows, optDiscoverAuthRows],
    ['mentionEmpty', baseMentionEmptyRows, optMentionEmptyRows],
    ['mentionPrefix', baseMentionPrefixRows, optMentionPrefixRows],
    ['mentionCjkInfix', baseMentionCjkInfixRows, optMentionCjkInfixRows],
  ];

  for (const [label, baseRows, optRows] of comparisons) {
    if (JSON.stringify(baseRows) !== JSON.stringify(optRows)) {
      throw new Error(
        `Result mismatch for ${label}!\nBaseline:  ${JSON.stringify(baseRows)}\nOptimized: ${JSON.stringify(optRows)}`,
      );
    }
  }

  // Capture optimized query plans
  const prefixUpper = `${prefixQ}${UNICODE_PREFIX_UPPER_SUFFIX}`;
  const cjkUpper = `${cjkInfixQ}${UNICODE_PREFIX_UPPER_SUFFIX}`;
  const optPlans = {
    discoverGuest: getQueryPlan(db, optDiscoverGuestSql, [5]),
    discoverAuth: getQueryPlan(db, optDiscoverAuthSql, [viewerId, viewerId, 5]),
    mentionEmpty: getQueryPlan(db, optEmptyTopUsersSql, [9]),
    mentionPrefix: getQueryPlan(db, optPrefixUsersSql, [
      prefixQ,
      prefixUpper,
      9,
    ]),
    mentionInfix: getQueryPlan(db, optInfixUsersSql, [
      cjkInfixLike,
      cjkInfixQ,
      cjkUpper,
      9,
    ]),
  };

  // Measure optimized timings
  const optTimings = {
    discoverGuest: measure(() => stmtOptDiscoverGuest.all(5)),
    discoverAuth: measure(() => stmtOptDiscoverAuth.all(viewerId, viewerId, 5)),
    mentionEmpty: measure(() => runOptMentionEmpty(8)),
    mentionPrefix: measure(() => runOptMentionSearch(prefixQ, 8)),
    mentionCjkInfix: measure(() => runOptMentionSearch(cjkInfixQ, 8)),
  };

  console.log(
    `=== Benchmark (${USER_COUNT} users, ${followsInserted} follows, ${POST_COUNT} posts, ${ITERATIONS} iterations) ===`,
  );
  console.log(
    `Seed time: ${seedMs.toFixed(1)} ms | Migration 0012 backfill + index time: ${migrationMs.toFixed(1)} ms\n`,
  );

  for (const [title, basePlan, optPlan] of [
    [
      'GET /api/discover/recommended-users (guest)',
      baselinePlans.discoverGuest,
      optPlans.discoverGuest,
    ],
    [
      'GET /api/discover/recommended-users (auth)',
      baselinePlans.discoverAuth,
      optPlans.discoverAuth,
    ],
    [
      'GET /api/users/mention-candidates (empty)',
      baselinePlans.mentionEmpty,
      optPlans.mentionEmpty,
    ],
    [
      'GET /api/users/mention-candidates (prefix)',
      baselinePlans.mentionPrefix,
      optPlans.mentionPrefix,
    ],
    [
      'GET /api/users/mention-candidates (CJK infix fallback)',
      baselinePlans.mentionCjkInfix,
      optPlans.mentionInfix,
    ],
  ]) {
    console.log(`--- EXPLAIN QUERY PLAN: ${title} ---`);
    console.log('Baseline:');
    for (const line of basePlan) console.log(`  ${line}`);
    console.log('Optimized:');
    for (const line of optPlan) console.log(`  ${line}`);
    console.log('');
  }

  console.log('--- Latency (ms) ---');
  for (const [label, key] of [
    ['discover/recommended-users (guest)', 'discoverGuest'],
    ['discover/recommended-users (auth) ', 'discoverAuth'],
    ['users/mention-candidates (empty)  ', 'mentionEmpty'],
    ['users/mention-candidates (prefix) ', 'mentionPrefix'],
    ['users/mention-candidates (infix)  ', 'mentionCjkInfix'],
  ]) {
    const b = baseTimings[key];
    const o = optTimings[key];
    const p50Red = ((1 - o.p50 / b.p50) * 100).toFixed(2);
    const p95Red = ((1 - o.p95 / b.p95) * 100).toFixed(2);
    console.log(
      `${label}: baseline p50=${b.p50.toFixed(3)}ms p95=${b.p95.toFixed(3)}ms | optimized p50=${o.p50.toFixed(3)}ms p95=${o.p95.toFixed(3)}ms | p50 -${p50Red}% / p95 -${p95Red}%`,
    );
  }

  // Assert acceptance criteria on query plans
  for (const key of ['discoverGuest', 'discoverAuth']) {
    const planText = optPlans[key].join('\n');
    if (!planText.includes('USING INDEX idx_users_discover_rank')) {
      throw new Error(
        `Expected idx_users_discover_rank in ${key}:\n${planText}`,
      );
    }
    if (/CORRELATED SCALAR SUBQUERY|TEMP B-TREE/i.test(planText)) {
      throw new Error(
        `Unexpected correlated subquery or temp B-tree in ${key}:\n${planText}`,
      );
    }
  }

  const emptyPlanText = optPlans.mentionEmpty.join('\n');
  if (
    !emptyPlanText.includes('USING INDEX idx_users_followers_created') ||
    /CORRELATED SCALAR SUBQUERY|TEMP B-TREE/i.test(emptyPlanText)
  ) {
    throw new Error(`Unexpected mentionEmpty plan:\n${emptyPlanText}`);
  }

  const prefixPlanText = optPlans.mentionPrefix.join('\n');
  if (
    !prefixPlanText.includes(
      'SEARCH u USING INDEX idx_users_nickname_lower_rank',
    ) ||
    /CORRELATED SCALAR SUBQUERY/i.test(prefixPlanText)
  ) {
    throw new Error(`Unexpected mentionPrefix plan:\n${prefixPlanText}`);
  }

  const infixPlanText = optPlans.mentionInfix.join('\n');
  if (/CORRELATED SCALAR SUBQUERY|TEMP B-TREE/i.test(infixPlanText)) {
    throw new Error(`Unexpected mentionInfix plan:\n${infixPlanText}`);
  }

  console.log('\nAll query plan and result equivalence checks PASSED.');
}

main();
