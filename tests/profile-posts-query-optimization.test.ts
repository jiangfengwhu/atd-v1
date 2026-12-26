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
import { buildPostSelectQuery } from '../src/lib/posts-query';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/users', userRoutes);

interface CapturedStatement {
  sql: string;
  params: unknown[];
}

interface QueryTrace {
  batches: CapturedStatement[][];
  singles: CapturedStatement[];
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
            trace.singles.push({ sql, params });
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
          const capturedBatch: CapturedStatement[] = [];
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
              __params?: unknown[];
            };
            capturedBatch.push({
              sql: wrapped.__sql ?? '',
              params: wrapped.__params ?? [],
            });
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

async function getQueryPlan(
  db: D1Database,
  sql: string,
  params: unknown[] = [],
): Promise<string[]> {
  const res = await db
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .bind(...params)
    .all<{ detail: string }>();
  return (res.results ?? []).map((r) => String(r.detail));
}

function makeIsoOffset(baseMs: number, offsetSeconds: number): string {
  return new Date(baseMs + offsetSeconds * 1000).toISOString();
}

interface ActivityPostItem {
  id: string;
  isPinned?: boolean;
  pinOrder?: number | null;
  repostedBy?: { userId: string } | null;
  repostedAt?: string | null;
}

interface ActivityResponse {
  tab: string;
  items: ActivityPostItem[];
  total: number;
}

describe('Profile posts bounded-branch CTE & lightweight deduplicated count optimization', () => {
  let disposeProxy: (() => Promise<void>) | null = null;
  let db: D1Database;

  const prefix = `ppopt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const futureExp = '2099-01-01T00:00:00.000Z';
  const baseTs = '2026-05-01T00:00:00.000Z';
  const baseMs = Date.parse(baseTs);

  // Users for visibility / pinning / self-repost tests
  const visAuthor = `${prefix}_vis_author`;
  const visOther = `${prefix}_vis_other`;
  const visFollower = `${prefix}_vis_follower`;
  const visMentioned = `${prefix}_vis_mentioned`;
  const visStranger = `${prefix}_vis_stranger`;

  // Users for muted-words fallback tests
  const muteAuthor = `${prefix}_mute_author`;
  const muteViewer = `${prefix}_mute_viewer`;

  // Users for 1000+500 benchmark
  const benchAuthor = `${prefix}_bench_author`;
  const benchOther = `${prefix}_bench_other`;

  const allUsers = [
    visAuthor,
    visOther,
    visFollower,
    visMentioned,
    visStranger,
    muteAuthor,
    muteViewer,
    benchAuthor,
    benchOther,
  ];

  const tokens = {
    visAuthor: `${prefix}_tok_vis_author`,
    visFollower: `${prefix}_tok_vis_follower`,
    visMentioned: `${prefix}_tok_vis_mentioned`,
    visStranger: `${prefix}_tok_vis_stranger`,
    muteViewer: `${prefix}_tok_mute_viewer`,
    benchAuthor: `${prefix}_tok_bench_author`,
  };

  async function fetchActivity(
    userId: string,
    query: string,
    options: { token?: string; targetDb?: D1Database } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    return app.fetch(
      new Request(`http://localhost/api/users/${userId}/activity?${query}`, {
        headers,
      }),
      { DB: options.targetDb ?? db } as never,
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const userStmts: D1PreparedStatement[] = [];
    for (const uid of allUsers) {
      userStmts.push(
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
            baseTs,
            baseTs,
          ),
        db
          .prepare(
            `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
             VALUES (?, '', '', ?)`,
          )
          .bind(uid, baseTs),
      );
    }

    const tokenEntries: Array<[string, string]> = [
      [visAuthor, tokens.visAuthor],
      [visFollower, tokens.visFollower],
      [visMentioned, tokens.visMentioned],
      [visStranger, tokens.visStranger],
      [muteViewer, tokens.muteViewer],
      [benchAuthor, tokens.benchAuthor],
    ];
    for (const [uid, tok] of tokenEntries) {
      const hash = await sha256Hex(tok);
      userStmts.push(
        db
          .prepare(
            `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at, last_active_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .bind(crypto.randomUUID(), uid, hash, futureExp, baseTs, futureExp),
      );
    }

    userStmts.push(
      db
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(visFollower, visAuthor, baseTs),
    );

    await db.batch(userStmts);
  });

  after(async () => {
    try {
      const placeholders = allUsers.map(() => '?').join(', ');
      await db.batch([
        db
          .prepare(
            `DELETE FROM user_muted_words WHERE user_id IN (${placeholders})`,
          )
          .bind(...allUsers),
        db
          .prepare(
            `DELETE FROM user_pinned_posts WHERE user_id IN (${placeholders})`,
          )
          .bind(...allUsers),
        db
          .prepare(
            `DELETE FROM post_mentions WHERE mentioned_user_id IN (${placeholders}) OR post_id LIKE ?`,
          )
          .bind(...allUsers, `${prefix}_%`),
        db
          .prepare(
            `DELETE FROM post_reposts WHERE user_id IN (${placeholders})`,
          )
          .bind(...allUsers),
        db
          .prepare(`DELETE FROM posts WHERE author_id IN (${placeholders})`)
          .bind(...allUsers),
        db
          .prepare(
            `DELETE FROM user_follows WHERE follower_id IN (${placeholders}) OR following_id IN (${placeholders})`,
          )
          .bind(...allUsers, ...allUsers),
        db
          .prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`)
          .bind(...allUsers),
        db
          .prepare(
            `DELETE FROM user_profiles WHERE user_id IN (${placeholders})`,
          )
          .bind(...allUsers),
        db
          .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
          .bind(...allUsers),
      ]);
    } finally {
      if (disposeProxy) {
        await disposeProxy();
      }
    }
  });

  it('produces zero temp B-tree sorts on countStmt and bounded indexed plans on listStmt across all visibility modes and mutedWords', async () => {
    // Ensure muteViewer has an active hide muted word so mutedWords SQL branch is exercised
    const mwId = `${prefix}_eqp_mw`;
    await db
      .prepare(
        `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
         VALUES (?, ?, 'eqp_hidden_kw', 'both', 'all', 0, NULL, ?)`,
      )
      .bind(mwId, muteViewer, baseTs)
      .run();

    const cases: Array<{
      name: string;
      userId: string;
      token?: string;
    }> = [
      { name: 'public_only (anon)', userId: visAuthor },
      { name: 'all (self)', userId: visAuthor, token: tokens.visAuthor },
      { name: 'all (follower)', userId: visAuthor, token: tokens.visFollower },
      {
        name: 'public_or_mentioned (stranger)',
        userId: visAuthor,
        token: tokens.visStranger,
      },
      {
        name: 'public_or_mentioned + mutedWords',
        userId: visAuthor,
        token: tokens.muteViewer,
      },
    ];

    for (const testCase of cases) {
      const trace: QueryTrace = { batches: [], singles: [] };
      const tracingDb = createTracingD1(db, trace);
      const res = await fetchActivity(
        testCase.userId,
        'tab=posts&limit=20&offset=0',
        { token: testCase.token, targetDb: tracingDb },
      );
      assert.equal(res.status, 200, `status for ${testCase.name}`);
      assert.equal(
        trace.batches.length,
        1,
        `expected 1 DB.batch for ${testCase.name}`,
      );
      assert.equal(
        trace.batches[0].length,
        3,
        `expected 3 statements in batch for ${testCase.name}`,
      );

      const [, countCaptured, listCaptured] = trace.batches[0];

      // 1) countStmt EXPLAIN QUERY PLAN assertions
      assert.ok(
        !countCaptured.sql.includes('ROW_NUMBER()'),
        `countStmt should not use ROW_NUMBER() for ${testCase.name}`,
      );
      assert.ok(
        !countCaptured.sql.includes('ranked_events'),
        `countStmt should not reference ranked_events for ${testCase.name}`,
      );
      const countPlan = await getQueryPlan(
        db,
        countCaptured.sql,
        countCaptured.params,
      );
      const countPlanText = countPlan.join('\n');
      assert.ok(
        !countPlanText.includes('USE TEMP B-TREE FOR ORDER BY'),
        `countStmt must have zero USE TEMP B-TREE FOR ORDER BY for ${testCase.name}:\n${countPlanText}`,
      );
      assert.ok(
        !countPlanText.includes('SCAN ranked_events'),
        `countStmt must not SCAN ranked_events for ${testCase.name}:\n${countPlanText}`,
      );
      assert.ok(
        countPlanText.includes('idx_post_reposts_user_created'),
        `countStmt should use idx_post_reposts_user_created for ${testCase.name}:\n${countPlanText}`,
      );

      // 2) listStmt SQL structure & EXPLAIN QUERY PLAN assertions
      assert.ok(
        listCaptured.sql.includes('posts_branch_count') &&
          listCaptured.sql.includes('reposts_branch_count'),
        `listStmt should expose branch counts for ${testCase.name}`,
      );
      assert.ok(
        listCaptured.sql.includes('ORDER BY p.created_at DESC\n    LIMIT ?'),
        `listStmt posts branch should be bounded with LIMIT ? for ${testCase.name}`,
      );
      assert.ok(
        listCaptured.sql.includes('ORDER BY pr.created_at DESC\n    LIMIT ?'),
        `listStmt reposts branch should be bounded with LIMIT ? for ${testCase.name}`,
      );
      assert.ok(
        listCaptured.sql.includes('FROM target_pin tp'),
        `listStmt should keep dedicated unbounded target_pin branch for ${testCase.name}`,
      );

      const listPlan = await getQueryPlan(
        db,
        listCaptured.sql,
        listCaptured.params,
      );
      const listPlanText = listPlan.join('\n');
      assert.ok(
        listPlanText.includes('idx_user_pinned_posts_user_order') ||
          listPlanText.includes('sqlite_autoindex_user_pinned_posts_1'),
        `listStmt should use indexed lookup on user_pinned_posts for ${testCase.name}:\n${listPlanText}`,
      );
      assert.ok(
        listPlanText.includes('MATERIALIZE target_pin') &&
          listPlanText.includes('SCAN tp'),
        `listStmt pinned branch should drive from materialized target_pin (<=5 rows) for ${testCase.name}:\n${listPlanText}`,
      );
      assert.ok(
        listPlanText.includes('idx_post_reposts_user_created'),
        `listStmt should use idx_post_reposts_user_created for ${testCase.name}:\n${listPlanText}`,
      );
      assert.ok(
        listPlanText.includes('idx_posts_author_created') ||
          listPlanText.includes('idx_posts_author_visibility_created_at'),
        `listStmt should use author posts index for ${testCase.name}:\n${listPlanText}`,
      );
    }

    await db
      .prepare('DELETE FROM user_muted_words WHERE id = ?')
      .bind(mwId)
      .run();
  });

  it('preserves exact counts, ordering, pinning, and self-repost deduplication across anon, stranger, mentioned, follower, and self viewers', async () => {
    const pPinnedOld = `${prefix}_vis_p_pin_old`;
    const pPinnedFollowers = `${prefix}_vis_p_pin_fol`;
    const pPublic = `${prefix}_vis_p_pub`;
    const pUnlisted = `${prefix}_vis_p_unl`;
    const pFollowersPlain = `${prefix}_vis_p_fol_plain`;
    const pFollowersMention = `${prefix}_vis_p_fol_mention`;
    const pOtherPublic = `${prefix}_vis_p_other_pub`;
    const pOtherFollowers = `${prefix}_vis_p_other_fol`;

    await db.batch([
      // Own posts
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, 'Old pinned public post', '', '[]', 'public', ?, ?)`,
        )
        .bind(pPinnedOld, visAuthor, makeIsoOffset(baseMs, 10), baseTs),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, 'Pinned followers-only post', '', '[]', 'followers', ?, ?)`,
        )
        .bind(pPinnedFollowers, visAuthor, makeIsoOffset(baseMs, 20), baseTs),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, 'Regular public post', '', '[]', 'public', ?, ?)`,
        )
        .bind(pPublic, visAuthor, makeIsoOffset(baseMs, 30), baseTs),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, 'Regular unlisted post', '', '[]', 'unlisted', ?, ?)`,
        )
        .bind(pUnlisted, visAuthor, makeIsoOffset(baseMs, 40), baseTs),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, 'Followers-only post without mention', '', '[]', 'followers', ?, ?)`,
        )
        .bind(pFollowersPlain, visAuthor, makeIsoOffset(baseMs, 50), baseTs),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, 'Followers-only post mentioning user', '', '[]', 'followers', ?, ?)`,
        )
        .bind(pFollowersMention, visAuthor, makeIsoOffset(baseMs, 60), baseTs),
      // Other author's posts
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, 'Other public post', '', '[]', 'public', ?, ?)`,
        )
        .bind(pOtherPublic, visOther, makeIsoOffset(baseMs, 35), baseTs),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, 'Other followers post', '', '[]', 'followers', ?, ?)`,
        )
        .bind(pOtherFollowers, visOther, makeIsoOffset(baseMs, 36), baseTs),
      // Mention on pFollowersMention
      db
        .prepare(
          `INSERT INTO post_mentions (post_id, mentioned_user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(pFollowersMention, visMentioned, baseTs),
      // Pinned posts (pin_order 0 and 1)
      db
        .prepare(
          `INSERT INTO user_pinned_posts (user_id, post_id, pin_order, pinned_at)
           VALUES (?, ?, 0, ?)`,
        )
        .bind(visAuthor, pPinnedOld, makeIsoOffset(baseMs, 100)),
      db
        .prepare(
          `INSERT INTO user_pinned_posts (user_id, post_id, pin_order, pinned_at)
           VALUES (?, ?, 1, ?)`,
        )
        .bind(visAuthor, pPinnedFollowers, makeIsoOffset(baseMs, 101)),
      // Reposts by visAuthor:
      // 1) Self-repost of pPinnedOld at t=200 (must stay original is_repost=0 because pinned)
      db
        .prepare(
          `INSERT INTO post_reposts (post_id, user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(pPinnedOld, visAuthor, makeIsoOffset(baseMs, 200)),
      // 2) Self-repost of pPublic at t=150 (non-pinned -> must bubble to top of non-pinned with repostedBy=visAuthor)
      db
        .prepare(
          `INSERT INTO post_reposts (post_id, user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(pPublic, visAuthor, makeIsoOffset(baseMs, 150)),
      // 3) Repost of pOtherPublic at t=120
      db
        .prepare(
          `INSERT INTO post_reposts (post_id, user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(pOtherPublic, visAuthor, makeIsoOffset(baseMs, 120)),
      // 4) Repost of pOtherFollowers at t=130 (excluded because p.visibility='followers')
      db
        .prepare(
          `INSERT INTO post_reposts (post_id, user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(pOtherFollowers, visAuthor, makeIsoOffset(baseMs, 130)),
    ]);

    // 1) Anonymous (public_only): pPinnedOld (pinned), pPublic (repost@150), pOtherPublic (repost@120), pUnlisted (@40)
    const anonRes = await fetchActivity(
      visAuthor,
      'tab=posts&limit=20&offset=0',
    );
    assert.equal(anonRes.status, 200);
    const anonData = (await anonRes.json()) as ActivityResponse;
    assert.equal(anonData.total, 4);
    assert.deepEqual(
      anonData.items.map((i) => i.id),
      [pPinnedOld, pPublic, pOtherPublic, pUnlisted],
    );
    assert.equal(anonData.items[0].isPinned, true);
    assert.equal(anonData.items[0].repostedBy ?? null, null);
    assert.equal(anonData.items[1].repostedBy?.userId, visAuthor);
    assert.equal(anonData.items[2].repostedBy?.userId, visAuthor);

    // 2) Unrelated stranger (public_or_mentioned, no mention): same 4 posts
    const strangerRes = await fetchActivity(
      visAuthor,
      'tab=posts&limit=20&offset=0',
      { token: tokens.visStranger },
    );
    const strangerData = (await strangerRes.json()) as ActivityResponse;
    assert.equal(strangerData.total, 4);
    assert.deepEqual(
      strangerData.items.map((i) => i.id),
      [pPinnedOld, pPublic, pOtherPublic, pUnlisted],
    );

    // 3) Mentioned non-follower (public_or_mentioned): sees pFollowersMention too -> 5 posts
    const mentionedRes = await fetchActivity(
      visAuthor,
      'tab=posts&limit=20&offset=0',
      { token: tokens.visMentioned },
    );
    const mentionedData = (await mentionedRes.json()) as ActivityResponse;
    assert.equal(mentionedData.total, 5);
    assert.deepEqual(
      mentionedData.items.map((i) => i.id),
      [pPinnedOld, pPublic, pOtherPublic, pFollowersMention, pUnlisted],
    );

    // 4) Follower & Self (all): sees all 7 deduplicated posts (2 pinned + 5 non-pinned)
    for (const token of [tokens.visFollower, tokens.visAuthor]) {
      const res = await fetchActivity(
        visAuthor,
        'tab=posts&limit=20&offset=0',
        { token },
      );
      const data = (await res.json()) as ActivityResponse;
      assert.equal(data.total, 7);
      assert.deepEqual(
        data.items.map((i) => i.id),
        [
          pPinnedOld,
          pPinnedFollowers,
          pPublic,
          pOtherPublic,
          pFollowersMention,
          pFollowersPlain,
          pUnlisted,
        ],
      );
      assert.equal(data.items[0].isPinned, true);
      assert.equal(data.items[0].repostedBy ?? null, null);
      assert.equal(data.items[1].isPinned, true);
    }
  });

  it('automatically falls back to unbounded query when mutedWords filters out bounded candidates, and skips fallback past end of pagination', async () => {
    const mwId = `${prefix}_fallback_mw`;
    await db
      .prepare(
        `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
         VALUES (?, ?, 'muted_fallback_kw', 'both', 'all', 0, NULL, ?)`,
      )
      .bind(mwId, muteViewer, baseTs)
      .run();

    // Seed 80 posts for muteAuthor:
    // - 0..9 (oldest 10): clean (non-muted)
    // - 10..79 (newest 70): contain 'muted_fallback_kw'
    // Also make post #75..#79 clean in a second check? No, first test empty bounded window (all top 60 muted),
    // then unmute 5 of the top 60 to test partial (< limit) bounded window fallback!
    const cleanOldIds: string[] = [];
    for (let batchStart = 0; batchStart < 80; batchStart += 10) {
      const stmts: D1PreparedStatement[] = [];
      for (let i = batchStart; i < batchStart + 10; i += 1) {
        const pid = `${prefix}_mp_${String(i).padStart(3, '0')}`;
        const ts = makeIsoOffset(baseMs, i + 1);
        const isClean = i < 10;
        if (isClean) cleanOldIds.push(pid);
        const content = isClean
          ? `Clean visible post ${i}`
          : `Hidden post with muted_fallback_kw ${i}`;
        stmts.push(
          db
            .prepare(
              `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
               VALUES (?, ?, ?, '', '[]', 'public', ?, ?)`,
            )
            .bind(pid, muteAuthor, content, ts, ts),
        );
      }
      await db.batch(stmts);
    }

    // Case A: All top 60 posts are muted -> bounded query returns 0 rows while total=10 -> triggers unbounded fallback!
    const traceA: QueryTrace = { batches: [], singles: [] };
    const resA = await fetchActivity(muteAuthor, 'tab=posts&limit=5&offset=0', {
      token: tokens.muteViewer,
      targetDb: createTracingD1(db, traceA),
    });
    assert.equal(resA.status, 200);
    const dataA = (await resA.json()) as ActivityResponse;
    assert.equal(dataA.total, 10);
    assert.deepEqual(
      dataA.items.map((i) => i.id),
      cleanOldIds.slice().reverse().slice(0, 5),
    );
    const fallbackSinglesA = traceA.singles.filter(
      (s) =>
        s.sql.includes('deduped_events') &&
        !s.sql.includes('posts_branch_count'),
    );
    assert.equal(
      fallbackSinglesA.length,
      1,
      'expected unbounded fallback to execute when bounded window yields 0 rows with total > 0',
    );

    // Case B: Update 5 of the newest posts to be clean -> bounded window yields 5 rows (< limit=10) with posts_branch_count=60 >= 60 -> triggers fallback!
    const newlyCleanIds: string[] = [];
    for (let i = 75; i < 80; i += 1) {
      const pid = `${prefix}_mp_${String(i).padStart(3, '0')}`;
      newlyCleanIds.push(pid);
      await db
        .prepare('UPDATE posts SET content = ? WHERE id = ?')
        .bind(`Clean recent post ${i}`, pid)
        .run();
    }

    const traceB: QueryTrace = { batches: [], singles: [] };
    const resB = await fetchActivity(
      muteAuthor,
      'tab=posts&limit=10&offset=0',
      {
        token: tokens.muteViewer,
        targetDb: createTracingD1(db, traceB),
      },
    );
    assert.equal(resB.status, 200);
    const dataB = (await resB.json()) as ActivityResponse;
    assert.equal(dataB.total, 15);
    assert.deepEqual(
      dataB.items.map((i) => i.id),
      [
        ...newlyCleanIds.slice().reverse(),
        ...cleanOldIds.slice().reverse().slice(0, 5),
      ],
    );
    const fallbackSinglesB = traceB.singles.filter(
      (s) =>
        s.sql.includes('deduped_events') &&
        !s.sql.includes('posts_branch_count'),
    );
    assert.equal(
      fallbackSinglesB.length,
      1,
      'expected unbounded fallback to execute when partial rows < limit and posts_branch_count hit cap',
    );

    // Case C: Past end of pagination (offset=20 >= total=15) -> 0 rows, NO unnecessary fallback
    const traceC: QueryTrace = { batches: [], singles: [] };
    const resC = await fetchActivity(
      muteAuthor,
      'tab=posts&limit=10&offset=20',
      {
        token: tokens.muteViewer,
        targetDb: createTracingD1(db, traceC),
      },
    );
    assert.equal(resC.status, 200);
    const dataC = (await resC.json()) as ActivityResponse;
    assert.equal(dataC.total, 15);
    assert.deepEqual(dataC.items, []);
    const fallbackSinglesC = traceC.singles.filter(
      (s) =>
        s.sql.includes('deduped_events') &&
        !s.sql.includes('posts_branch_count'),
    );
    assert.equal(
      fallbackSinglesC.length,
      0,
      'expected no unnecessary fallback when offset >= total',
    );
  });

  it('caps branch scan rows and matches unbounded baseline exactly on 1,000 own posts + 500 reposts (with ancient pinned posts and self-repost overlaps)', async () => {
    // 1) Seed 1,000 own posts for benchAuthor (in 10-row batches)
    for (let batchStart = 0; batchStart < 1000; batchStart += 10) {
      const stmts: D1PreparedStatement[] = [];
      for (let i = batchStart; i < batchStart + 10; i += 1) {
        const pid = `${prefix}_bp_${String(i).padStart(4, '0')}`;
        const ts = makeIsoOffset(baseMs, i + 1);
        stmts.push(
          db
            .prepare(
              `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
               VALUES (?, ?, ?, '', '[]', 'public', ?, ?)`,
            )
            .bind(pid, benchAuthor, `Bench own post ${i}`, ts, ts),
        );
      }
      await db.batch(stmts);
    }

    // 2) Seed 450 posts by benchOther + 450 reposts by benchAuthor + 50 self-reposts by benchAuthor
    for (let batchStart = 0; batchStart < 450; batchStart += 10) {
      const stmts: D1PreparedStatement[] = [];
      for (let i = batchStart; i < batchStart + 10; i += 1) {
        const pid = `${prefix}_bo_${String(i).padStart(4, '0')}`;
        const postTs = makeIsoOffset(baseMs, i + 1);
        const repostTs = makeIsoOffset(baseMs, 500 + i * 2);
        stmts.push(
          db
            .prepare(
              `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
               VALUES (?, ?, ?, '', '[]', 'public', ?, ?)`,
            )
            .bind(pid, benchOther, `Bench other post ${i}`, postTs, postTs),
          db
            .prepare(
              `INSERT INTO post_reposts (post_id, user_id, created_at)
               VALUES (?, ?, ?)`,
            )
            .bind(pid, benchAuthor, repostTs),
        );
      }
      await db.batch(stmts);
    }

    // 50 self-reposts: include ancient post #0 (pinned!) and posts #10..#58
    for (let batchStart = 0; batchStart < 50; batchStart += 10) {
      const stmts: D1PreparedStatement[] = [];
      for (let i = batchStart; i < batchStart + 10; i += 1) {
        const ownIdx = i === 0 ? 0 : 10 + i;
        const pid = `${prefix}_bp_${String(ownIdx).padStart(4, '0')}`;
        const repostTs = makeIsoOffset(baseMs, 1500 + i);
        stmts.push(
          db
            .prepare(
              `INSERT INTO post_reposts (post_id, user_id, created_at)
               VALUES (?, ?, ?)`,
            )
            .bind(pid, benchAuthor, repostTs),
        );
      }
      await db.batch(stmts);
    }

    // Pin ancient posts #0 and #1 (oldest out of 1,000!)
    const ancientPin0 = `${prefix}_bp_0000`;
    const ancientPin1 = `${prefix}_bp_0001`;
    await db.batch([
      db
        .prepare(
          `INSERT INTO user_pinned_posts (user_id, post_id, pin_order, pinned_at)
           VALUES (?, ?, 0, ?)`,
        )
        .bind(benchAuthor, ancientPin0, makeIsoOffset(baseMs, 3000)),
      db
        .prepare(
          `INSERT INTO user_pinned_posts (user_id, post_id, pin_order, pinned_at)
           VALUES (?, ?, 1, ?)`,
        )
        .bind(benchAuthor, ancientPin1, makeIsoOffset(baseMs, 3001)),
    ]);

    // Execute optimized route with tracing
    const trace: QueryTrace = { batches: [], singles: [] };
    const res = await fetchActivity(
      benchAuthor,
      'tab=posts&limit=20&offset=0',
      {
        token: tokens.benchAuthor,
        targetDb: createTracingD1(db, trace),
      },
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as ActivityResponse;

    // 1,000 own + 450 other reposts (50 self-reposts deduplicated) = 1,450
    assert.equal(body.total, 1450);
    assert.equal(body.items.length, 20);
    assert.equal(body.items[0].id, ancientPin0);
    assert.equal(body.items[0].isPinned, true);
    assert.equal(
      body.items[0].repostedBy ?? null,
      null,
      'ancient pinned post #0 must preserve original row even when self-reposted',
    );
    assert.equal(body.items[1].id, ancientPin1);
    assert.equal(body.items[1].isPinned, true);

    // No fallback should have been triggered on normal page 1
    const fallbackSingles = trace.singles.filter(
      (s) =>
        s.sql.includes('deduped_events') &&
        !s.sql.includes('posts_branch_count'),
    );
    assert.equal(fallbackSingles.length, 0);

    // Verify branch counts are capped at branchLimit = max((0 + 20)*2 + 10, 60) = 60
    const [, countCaptured, listCaptured] = trace.batches[0];
    const boundedRawRows = await db
      .prepare(listCaptured.sql)
      .bind(...listCaptured.params)
      .all<{
        id: string;
        is_pinned: number;
        reposted_by_id: string | null;
        posts_branch_count: number;
        reposts_branch_count: number;
      }>();
    const firstRaw = boundedRawRows.results?.[0];
    assert.ok(firstRaw, 'expected at least 1 row from bounded listStmt');
    assert.equal(firstRaw.posts_branch_count, 60);
    assert.equal(firstRaw.reposts_branch_count, 60);

    // Build legacy unbounded baseline SQL and verify 100% item-for-item equivalence + benchmark
    const legacyUnboundedCte = `WITH target_pin AS (
  SELECT post_id, pin_order
  FROM user_pinned_posts
  WHERE user_id = ?
),
profile_events AS (
  SELECT p.id AS post_id, p.created_at AS event_at, NULL AS repost_user_id, 0 AS is_repost
  FROM posts p
  WHERE p.author_id = ?
  UNION ALL
  SELECT pr.post_id AS post_id, pr.created_at AS event_at, pr.user_id AS repost_user_id, 1 AS is_repost
  FROM post_reposts pr
  JOIN posts p ON p.id = pr.post_id
  WHERE pr.user_id = ? AND p.visibility IN ('public', 'unlisted')
),
ranked_events AS (
  SELECT pe.post_id, pe.event_at, pe.repost_user_id,
         CASE WHEN tp.post_id IS NOT NULL AND pe.is_repost = 0 THEN 1 ELSE 0 END AS is_pinned,
         CASE WHEN tp.post_id IS NOT NULL AND pe.is_repost = 0 THEN tp.pin_order ELSE 999999 END AS pin_order,
         ROW_NUMBER() OVER (
           PARTITION BY pe.post_id
           ORDER BY CASE WHEN tp.post_id IS NOT NULL THEN pe.is_repost ELSE 0 END ASC,
                    pe.event_at DESC,
                    pe.is_repost ASC
         ) AS rn
  FROM profile_events pe
  LEFT JOIN target_pin tp ON tp.post_id = pe.post_id
),
deduped_events AS (
  SELECT post_id, event_at, repost_user_id, is_pinned, pin_order
  FROM ranked_events
  WHERE rn = 1
)`;
    const legacyCountSql = `${legacyUnboundedCte}\nSELECT COUNT(*) AS total FROM deduped_events`;
    const legacyListSql = `${legacyUnboundedCte}\n${buildPostSelectQuery({
      fromClause: 'FROM deduped_events de JOIN posts p ON p.id = de.post_id',
      includeViewerState: true,
      contentMode: 'list',
      extraSelectSql: [
        'de.is_pinned AS is_pinned,',
        'de.pin_order AS pin_order,',
        'de.repost_user_id AS reposted_by_id,',
        'ru.nickname AS reposted_by_nickname,',
        'ru.avatar_seed AS reposted_by_avatar_seed,',
        "COALESCE(rup.avatar_url, '') AS reposted_by_avatar_url,",
        'CASE WHEN de.repost_user_id IS NOT NULL THEN de.event_at ELSE NULL END AS reposted_at',
      ].join('\n       '),
      extraJoinSql: [
        'LEFT JOIN users ru ON ru.id = de.repost_user_id',
        'LEFT JOIN user_profiles rup ON rup.user_id = ru.id',
      ].join('\n'),
      orderByClause:
        'ORDER BY de.is_pinned DESC, de.pin_order ASC, de.event_at DESC, p.id DESC',
      limitClause: 'LIMIT ? OFFSET ?',
    })}`;

    const legacyCountParams = [benchAuthor, benchAuthor, benchAuthor];
    const legacyListParams = [
      benchAuthor,
      benchAuthor,
      benchAuthor,
      benchAuthor,
      benchAuthor,
      benchAuthor,
      benchAuthor,
      20,
      0,
    ];

    const [legacyCountRes, legacyListRes] = await db.batch([
      db.prepare(legacyCountSql).bind(...legacyCountParams),
      db.prepare(legacyListSql).bind(...legacyListParams),
    ]);
    const legacyTotal = Number(
      (legacyCountRes.results?.[0] as { total: number } | undefined)?.total ??
        0,
    );
    const legacyRows = (legacyListRes.results ?? []) as Array<{
      id: string;
      is_pinned: number;
      reposted_by_id: string | null;
    }>;

    assert.equal(body.total, legacyTotal);
    assert.deepEqual(
      (boundedRawRows.results ?? []).map((r) => ({
        id: r.id,
        is_pinned: r.is_pinned,
        reposted_by_id: r.reposted_by_id,
      })),
      legacyRows.map((r) => ({
        id: r.id,
        is_pinned: r.is_pinned,
        reposted_by_id: r.reposted_by_id,
      })),
    );

    // Measure before vs after over 5 iterations
    const iterations = 5;
    const legacyStart = performance.now();
    for (let i = 0; i < iterations; i += 1) {
      await db.batch([
        db.prepare(legacyCountSql).bind(...legacyCountParams),
        db.prepare(legacyListSql).bind(...legacyListParams),
      ]);
    }
    const legacyAvgMs = (performance.now() - legacyStart) / iterations;

    const optStart = performance.now();
    for (let i = 0; i < iterations; i += 1) {
      await db.batch([
        db.prepare(countCaptured.sql).bind(...countCaptured.params),
        db.prepare(listCaptured.sql).bind(...listCaptured.params),
      ]);
    }
    const optAvgMs = (performance.now() - optStart) / iterations;

    // Confirm legacy plan had 3 temp B-trees across count+list while optimized count has 0
    const legacyCountPlan = (
      await getQueryPlan(db, legacyCountSql, legacyCountParams)
    ).join('\n');
    const optCountPlan = (
      await getQueryPlan(db, countCaptured.sql, countCaptured.params)
    ).join('\n');
    assert.ok(legacyCountPlan.includes('USE TEMP B-TREE FOR ORDER BY'));
    assert.ok(!optCountPlan.includes('USE TEMP B-TREE FOR ORDER BY'));

    console.info(
      `[benchmark 1000 posts + 500 reposts] legacyAvgMs=${legacyAvgMs.toFixed(2)}ms optAvgMs=${optAvgMs.toFixed(2)}ms postsBranchCount=${firstRaw.posts_branch_count} repostsBranchCount=${firstRaw.reposts_branch_count}`,
    );
  });
});
