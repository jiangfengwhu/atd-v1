#!/usr/bin/env node
/**
 * Repeatable SQLite benchmark and EXPLAIN QUERY PLAN verifier for post_tags + topic_stats.
 *
 * Seeds an isolated SQLite database with 5,000 posts, applies all repo migrations
 * (including 0011_post_tags_and_topic_stats.sql backfill), compares query plans,
 * verifies identical outputs, and records before-and-after p50/p95 latencies.
 *
 * Usage:
 *   node scripts/benchmark-post-tags.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const MIGRATIONS_DIR = path.join(ROOT_DIR, 'migrations');
const POST_COUNT = Number(process.env.BENCH_POSTS || 5000);
const ITERATIONS = Number(process.env.BENCH_ITERATIONS || 40);
const WARMUP = 5;

const TAG_POOL = [
  '日常碎碎念',
  '摄影美学',
  '好物分享',
  '咖啡时光',
  '数码桌搭',
  '城市漫步',
  '胶片日记',
  '周末探店',
  '读书笔记',
  '极简生活',
  '旅行攻略',
  '美食记录',
  'Cloudflare',
  'TypeScript',
  'SQLite',
  '前端开发',
  '开源项目',
  '设计灵感',
  '效率工具',
  '产品思考',
];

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

function main() {
  const db = new DatabaseSync(':memory:');

  const migrationFiles = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const tagMigrationIndex = migrationFiles.findIndex((f) =>
    f.startsWith('0011_'),
  );
  if (tagMigrationIndex === -1) {
    throw new Error('Missing 0011_post_tags_and_topic_stats.sql migration');
  }
  const preTagMigrations = migrationFiles.slice(0, tagMigrationIndex);
  const tagMigration = migrationFiles[tagMigrationIndex];

  for (const file of preTagMigrations) {
    db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
  }

  // Seed users and 5,000 posts with realistic tag distributions and engagement metrics
  const userCount = 50;
  const baseTs = Date.UTC(2026, 0, 1, 0, 0, 0);
  db.exec('BEGIN');
  const insertUser = db.prepare(
    `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  for (let u = 0; u < userCount; u++) {
    const ts = new Date(baseTs + u * 60_000).toISOString();
    insertUser.run(
      `user_${u}`,
      `user_${u}@example.com`,
      `User ${u}`,
      `seed_${u}`,
      ts,
      ts,
    );
  }

  const insertPost = db.prepare(
    `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
     VALUES (?, ?, ?, '', ?, ?, ?, ?, ?)`,
  );
  const insertMetrics = db.prepare(
    `INSERT INTO post_metrics (post_id, views_count, bookmarks_count, shares_count, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
  );

  for (let i = 0; i < POST_COUNT; i++) {
    const postId = `post_${String(i).padStart(5, '0')}`;
    const authorId = `user_${i % userCount}`;
    const createdAt = new Date(baseTs + i * 1000).toISOString();
    const tagCount = 1 + (i % 3);
    const tags = [];
    for (let t = 0; t < tagCount; t++) {
      const candidate = TAG_POOL[(i * 7 + t * 5) % TAG_POOL.length];
      if (!tags.includes(candidate)) tags.push(candidate);
    }
    const likes = (i * 3) % 25;
    const comments = (i * 5) % 12;
    const views = 10 + ((i * 11) % 200);
    const bookmarks = (i * 2) % 8;
    const shares = i % 5;

    insertPost.run(
      postId,
      authorId,
      `Benchmark post #${i} discussing ${tags.join(' ')}`,
      JSON.stringify(tags),
      likes,
      comments,
      createdAt,
      createdAt,
    );
    insertMetrics.run(postId, views, bookmarks, shares, createdAt);
  }
  db.exec('COMMIT');

  // Apply 0010 migration (creates post_tags, topic_stats, indexes, and backfills)
  const migrationStart = performance.now();
  db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, tagMigration), 'utf8'));
  const migrationMs = performance.now() - migrationStart;

  const targetTag = TAG_POOL[0];

  // Queries
  const baselineTopicsSql = `
    SELECT
      je.value AS tag,
      COUNT(DISTINCT p.id) AS posts_count,
      SUM(
        10
        + COALESCE(p.likes_count, 0) * 3
        + COALESCE(p.comments_count, 0) * 4
        + COALESCE(pm.views_count, 0)
        + COALESCE(pm.bookmarks_count, 0) * 3
        + COALESCE(pm.shares_count, 0) * 3
      ) AS heat_score
    FROM posts p
    JOIN json_each(p.tags_json) je
    LEFT JOIN post_metrics pm ON pm.post_id = p.id
    WHERE je.type = 'text' AND trim(je.value) != ''
    GROUP BY je.value
    ORDER BY heat_score DESC, posts_count DESC, je.value ASC
    LIMIT ?`;

  const optimizedTopicsSql = `
    SELECT
      tag,
      posts_count,
      heat_score
    FROM topic_stats
    WHERE posts_count > 0
    ORDER BY heat_score DESC, posts_count DESC, tag ASC
    LIMIT ?`;

  const baselinePostsCountSql = `
    SELECT COUNT(*) AS total
    FROM posts p
    WHERE EXISTS (SELECT 1 FROM json_each(p.tags_json) WHERE json_each.value = ?)`;

  const optimizedPostsCountSql = `
    SELECT COUNT(*) AS total
    FROM post_tags pt
    WHERE pt.tag = ?`;

  const baselinePostsListSql = `
    SELECT p.id, p.author_id, p.content, p.image_url, p.tags_json,
           p.likes_count, p.comments_count, p.created_at,
           COALESCE(pm.views_count, 0) AS views_count,
           COALESCE(pm.bookmarks_count, 0) AS bookmarks_count,
           COALESCE(pm.shares_count, 0) AS shares_count,
           u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,
           COALESCE(up.avatar_url, '') AS author_avatar_url,
           CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
           COALESCE(oa.badge_label, '') AS author_official_badge,
           0 AS liked_by_me,
           0 AS bookmarked_by_me
    FROM posts p
    JOIN users u ON u.id = p.author_id
    LEFT JOIN user_profiles up ON up.user_id = u.id
    LEFT JOIN official_accounts oa ON oa.user_id = u.id
    LEFT JOIN post_metrics pm ON pm.post_id = p.id
    WHERE EXISTS (SELECT 1 FROM json_each(p.tags_json) WHERE json_each.value = ?)
    ORDER BY p.created_at DESC
    LIMIT ? OFFSET ?`;

  const optimizedPostsListSql = `
    SELECT p.id, p.author_id, p.content, p.image_url, p.tags_json,
           p.likes_count, p.comments_count, p.created_at,
           COALESCE(pm.views_count, 0) AS views_count,
           COALESCE(pm.bookmarks_count, 0) AS bookmarks_count,
           COALESCE(pm.shares_count, 0) AS shares_count,
           u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,
           COALESCE(up.avatar_url, '') AS author_avatar_url,
           CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
           COALESCE(oa.badge_label, '') AS author_official_badge,
           0 AS liked_by_me,
           0 AS bookmarked_by_me
    FROM post_tags pt
    JOIN posts p ON p.id = pt.post_id
    JOIN users u ON u.id = p.author_id
    LEFT JOIN user_profiles up ON up.user_id = u.id
    LEFT JOIN official_accounts oa ON oa.user_id = u.id
    LEFT JOIN post_metrics pm ON pm.post_id = p.id
    WHERE pt.tag = ?
    ORDER BY pt.post_created_at DESC
    LIMIT ? OFFSET ?`;

  // Verify exact result equivalence
  const baseTopics = db.prepare(baselineTopicsSql).all(6);
  const optTopics = db.prepare(optimizedTopicsSql).all(6);
  if (JSON.stringify(baseTopics) !== JSON.stringify(optTopics)) {
    throw new Error(
      `Topics mismatch!\nBaseline: ${JSON.stringify(baseTopics)}\nOptimized: ${JSON.stringify(optTopics)}`,
    );
  }

  const baseCount = db.prepare(baselinePostsCountSql).get(targetTag);
  const optCount = db.prepare(optimizedPostsCountSql).get(targetTag);
  if (baseCount.total !== optCount.total) {
    throw new Error(
      `Posts count mismatch: baseline=${baseCount.total}, optimized=${optCount.total}`,
    );
  }

  const baseList = db.prepare(baselinePostsListSql).all(targetTag, 24, 0);
  const optList = db.prepare(optimizedPostsListSql).all(targetTag, 24, 0);
  if (JSON.stringify(baseList) !== JSON.stringify(optList)) {
    throw new Error(
      'Posts list mismatch between baseline and optimized queries',
    );
  }

  // Capture query plans
  const plans = {
    topicsBaseline: getQueryPlan(db, baselineTopicsSql, [6]),
    topicsOptimized: getQueryPlan(db, optimizedTopicsSql, [6]),
    postsCountBaseline: getQueryPlan(db, baselinePostsCountSql, [targetTag]),
    postsCountOptimized: getQueryPlan(db, optimizedPostsCountSql, [targetTag]),
    postsListBaseline: getQueryPlan(db, baselinePostsListSql, [
      targetTag,
      24,
      0,
    ]),
    postsListOptimized: getQueryPlan(db, optimizedPostsListSql, [
      targetTag,
      24,
      0,
    ]),
  };

  // Measure latencies
  const stmtBaseTopics = db.prepare(baselineTopicsSql);
  const stmtOptTopics = db.prepare(optimizedTopicsSql);
  const stmtBaseCount = db.prepare(baselinePostsCountSql);
  const stmtOptCount = db.prepare(optimizedPostsCountSql);
  const stmtBaseList = db.prepare(baselinePostsListSql);
  const stmtOptList = db.prepare(optimizedPostsListSql);

  const topicsBaseTiming = measure(() => stmtBaseTopics.all(6));
  const topicsOptTiming = measure(() => stmtOptTopics.all(6));

  const postsBaseTiming = measure(() => {
    stmtBaseCount.get(targetTag);
    stmtBaseList.all(targetTag, 24, 0);
  });
  const postsOptTiming = measure(() => {
    stmtOptCount.get(targetTag);
    stmtOptList.all(targetTag, 24, 0);
  });

  const topicsReductionPct = (
    (1 - topicsOptTiming.p95 / topicsBaseTiming.p95) *
    100
  ).toFixed(2);
  const postsReductionPct = (
    (1 - postsOptTiming.p95 / postsBaseTiming.p95) *
    100
  ).toFixed(2);

  console.log(
    `=== Benchmark (${POST_COUNT} posts, ${ITERATIONS} iterations) ===`,
  );
  console.log(`Migration 0010 backfill time: ${migrationMs.toFixed(2)} ms\n`);

  console.log('--- EXPLAIN QUERY PLAN: GET /api/discover/topics ---');
  console.log('Baseline:');
  for (const line of plans.topicsBaseline) console.log(`  ${line}`);
  console.log('Optimized:');
  for (const line of plans.topicsOptimized) console.log(`  ${line}`);

  console.log('\n--- EXPLAIN QUERY PLAN: GET /api/posts?tag=... (COUNT) ---');
  console.log('Baseline:');
  for (const line of plans.postsCountBaseline) console.log(`  ${line}`);
  console.log('Optimized:');
  for (const line of plans.postsCountOptimized) console.log(`  ${line}`);

  console.log(
    '\n--- EXPLAIN QUERY PLAN: GET /api/posts?tag=... (LIST latest) ---',
  );
  console.log('Baseline:');
  for (const line of plans.postsListBaseline) console.log(`  ${line}`);
  console.log('Optimized:');
  for (const line of plans.postsListOptimized) console.log(`  ${line}`);

  console.log('\n--- Latency (ms) ---');
  console.log(
    `GET /api/discover/topics: baseline p50=${topicsBaseTiming.p50.toFixed(3)}ms p95=${topicsBaseTiming.p95.toFixed(3)}ms | optimized p50=${topicsOptTiming.p50.toFixed(3)}ms p95=${topicsOptTiming.p95.toFixed(3)}ms | p95 reduction=${topicsReductionPct}%`,
  );
  console.log(
    `GET /api/posts?tag=...  : baseline p50=${postsBaseTiming.p50.toFixed(3)}ms p95=${postsBaseTiming.p95.toFixed(3)}ms | optimized p50=${postsOptTiming.p50.toFixed(3)}ms p95=${postsOptTiming.p95.toFixed(3)}ms | p95 reduction=${postsReductionPct}%`,
  );

  // Enforce acceptance criteria assertions
  const topicsPlanText = plans.topicsOptimized.join('\n');
  if (
    !topicsPlanText.includes(
      'SCAN topic_stats USING COVERING INDEX idx_topic_stats_rank',
    )
  ) {
    throw new Error(`Unexpected topics query plan:\n${topicsPlanText}`);
  }
  if (/TEMP B-TREE|json_each/i.test(topicsPlanText)) {
    throw new Error(
      `Topics query plan contains temp B-tree or json_each:\n${topicsPlanText}`,
    );
  }

  const countPlanText = plans.postsCountOptimized.join('\n');
  if (
    !countPlanText.includes('SEARCH pt USING COVERING INDEX') ||
    /json_each/i.test(countPlanText)
  ) {
    throw new Error(`Unexpected posts count query plan:\n${countPlanText}`);
  }

  const listPlanText = plans.postsListOptimized.join('\n');
  if (
    !listPlanText.includes('SEARCH pt USING COVERING INDEX') ||
    /TEMP B-TREE|json_each|SCAN p\b/i.test(listPlanText)
  ) {
    throw new Error(`Unexpected posts list query plan:\n${listPlanText}`);
  }

  if (Number(topicsReductionPct) < 80 || Number(postsReductionPct) < 80) {
    throw new Error(
      `Expected >= 80% p95 reduction, got topics=${topicsReductionPct}%, posts=${postsReductionPct}%`,
    );
  }

  console.log(
    '\nAll query plan, equivalence, and >=80% p95 latency reduction checks PASSED.',
  );
}

main();
