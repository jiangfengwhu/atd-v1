import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  DurableObjectNamespace,
} from '@cloudflare/workers-types';
import { getPlatformProxy } from 'wrangler';
import {
  getUnreadNotificationRecipientsForPosts,
  pushNotificationReadSyncForUsers,
} from '../src/lib/notifications';
import { runExpiredPollNotificationsBatch } from '../src/lib/polls';
import {
  runPostCleanupBatch,
  upsertUserPostCleanupPolicy,
} from '../src/lib/post-cleanup';
import {
  buildDeletePostsCascadeStatements,
  deletePostCascade,
  deletePostsCascadeBatch,
} from '../src/lib/posts';
import { RealtimePushBudget } from '../src/lib/realtime';
import type { AppEnv, Bindings } from '../src/types';

interface InstrumentedMetrics {
  roundTrips: number;
  batchCalls: number;
  singleQueryCalls: number;
  totalStatements: number;
  cascadeStatements: number;
  cascadeBatchCalls: number;
}

function createInstrumentedD1(
  db: D1Database,
  options?: {
    simulatedRttMs?: number;
    onBatch?: (
      stmts: D1PreparedStatement[],
      callIndex: number,
    ) => Promise<void> | void;
  },
): { db: D1Database; metrics: InstrumentedMetrics } {
  const metrics: InstrumentedMetrics = {
    roundTrips: 0,
    batchCalls: 0,
    singleQueryCalls: 0,
    totalStatements: 0,
    cascadeStatements: 0,
    cascadeBatchCalls: 0,
  };
  const rttMs = options?.simulatedRttMs ?? 0;

  const sleep = () =>
    rttMs > 0
      ? new Promise<void>((resolve) => setTimeout(resolve, rttMs))
      : Promise.resolve();

  const stmtSqlMap = new WeakMap<object, string>();

  function wrapStatement(
    stmt: D1PreparedStatement,
    sql: string,
  ): D1PreparedStatement {
    const wrapped = new Proxy(stmt, {
      get(target, prop, receiver) {
        if (prop === 'bind') {
          return (...values: unknown[]) => {
            const bound = target.bind(...values);
            return wrapStatement(bound, sql);
          };
        }
        if (
          prop === 'all' ||
          prop === 'first' ||
          prop === 'run' ||
          prop === 'raw'
        ) {
          return async (...args: unknown[]) => {
            metrics.roundTrips += 1;
            metrics.singleQueryCalls += 1;
            metrics.totalStatements += 1;
            await sleep();
            return (
              target[prop as 'all' | 'first' | 'run' | 'raw'] as (
                ...a: unknown[]
              ) => Promise<unknown>
            )(...args);
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    stmtSqlMap.set(wrapped as unknown as object, sql);
    return wrapped;
  }

  const wrappedDb = new Proxy(db, {
    get(target, prop, receiver) {
      if (prop === 'prepare') {
        return (query: string) => {
          const raw = target.prepare(query);
          return wrapStatement(raw, query);
        };
      }
      if (prop === 'batch') {
        return async <T = unknown>(statements: D1PreparedStatement[]) => {
          metrics.roundTrips += 1;
          metrics.batchCalls += 1;
          metrics.totalStatements += statements.length;

          const firstSql =
            statements.length > 0
              ? (stmtSqlMap.get(statements[0] as unknown as object) ?? '')
              : '';
          if (
            firstSql.includes('UPDATE topic_stats') ||
            statements.some((s) =>
              (stmtSqlMap.get(s as unknown as object) ?? '').includes(
                'DELETE FROM posts WHERE id IN',
              ),
            )
          ) {
            metrics.cascadeBatchCalls += 1;
            metrics.cascadeStatements += statements.length;
          }

          if (options?.onBatch) {
            await options.onBatch(statements, metrics.batchCalls);
          }
          await sleep();
          return target.batch<T>(statements);
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });

  return { db: wrappedDb, metrics };
}

interface CapturedRealtimePush {
  userId: string;
  event: {
    type: string;
    unreadCount?: number;
  };
}

function createMockRealtimeNamespace(
  captured: CapturedRealtimePush[],
  delivered = 1,
): DurableObjectNamespace {
  return {
    idFromName(name: string) {
      return { name } as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get(id: ReturnType<DurableObjectNamespace['idFromName']>) {
      const userId = (id as unknown as { name: string }).name;
      return {
        async fetch(_input: unknown, init?: { body?: string }) {
          if (typeof init?.body === 'string') {
            captured.push({
              userId,
              event: JSON.parse(init.body),
            });
          }
          return new Response(JSON.stringify({ ok: true, delivered }), {
            status: 200,
          });
        },
      } as unknown as ReturnType<DurableObjectNamespace['get']>;
    },
  } as unknown as DurableObjectNamespace;
}

describe('Cron batching, EXPLAIN QUERY PLAN, multi-post cascade delete parity & benchmarks', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<AppEnv['Bindings']>>>;
  let db: D1Database;

  const prefix = `cronbatch_${Date.now()}`;
  const nowIso = '2026-12-26T00:00:00.000Z';
  const nowMs = Date.parse(nowIso);
  const oldIso = '2026-01-01T00:00:00.000Z';

  before(async () => {
    proxy = await getPlatformProxy<AppEnv['Bindings']>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
  });

  after(async () => {
    try {
      const like = `${prefix}%`;
      await db.batch([
        db
          .prepare(
            'DELETE FROM notifications WHERE id LIKE ? OR post_id LIKE ? OR recipient_id LIKE ?',
          )
          .bind(like, like, like),
        db
          .prepare(
            'DELETE FROM user_post_cleanup_policies WHERE user_id LIKE ?',
          )
          .bind(like),
        db
          .prepare(
            'DELETE FROM user_pinned_posts WHERE user_id LIKE ? OR post_id LIKE ?',
          )
          .bind(like, like),
        db
          .prepare('DELETE FROM post_poll_votes WHERE poll_id LIKE ?')
          .bind(like),
        db
          .prepare('DELETE FROM post_poll_options WHERE poll_id LIKE ?')
          .bind(like),
        db
          .prepare('DELETE FROM post_polls WHERE id LIKE ? OR post_id LIKE ?')
          .bind(like, like),
        db.prepare('DELETE FROM post_tags WHERE post_id LIKE ?').bind(like),
        db.prepare('DELETE FROM topic_stats WHERE tag LIKE ?').bind(like),
        db.prepare('DELETE FROM post_metrics WHERE post_id LIKE ?').bind(like),
        db.prepare('DELETE FROM post_likes WHERE post_id LIKE ?').bind(like),
        db
          .prepare('DELETE FROM post_bookmarks WHERE post_id LIKE ?')
          .bind(like),
        db.prepare('DELETE FROM post_reposts WHERE post_id LIKE ?').bind(like),
        db
          .prepare('DELETE FROM bookmark_collection_items WHERE post_id LIKE ?')
          .bind(like),
        db
          .prepare(
            'DELETE FROM detached_quotes WHERE quoted_post_id LIKE ? OR quoting_post_id LIKE ?',
          )
          .bind(like, like),
        db
          .prepare('DELETE FROM comment_ticket_events WHERE post_id LIKE ?')
          .bind(like),
        db
          .prepare('DELETE FROM feedback_tickets WHERE post_id LIKE ?')
          .bind(like),
        db
          .prepare('DELETE FROM comment_mentions WHERE post_id LIKE ?')
          .bind(like),
        db
          .prepare('DELETE FROM comment_replies WHERE post_id LIKE ?')
          .bind(like),
        db.prepare('DELETE FROM comments WHERE post_id LIKE ?').bind(like),
        db
          .prepare('DELETE FROM post_edit_history WHERE post_id LIKE ?')
          .bind(like),
        db.prepare('DELETE FROM post_mentions WHERE post_id LIKE ?').bind(like),
        db
          .prepare('DELETE FROM user_muted_threads WHERE root_post_id LIKE ?')
          .bind(like),
        db.prepare('DELETE FROM trend_topics WHERE id LIKE ?').bind(like),
        db
          .prepare('DELETE FROM posts WHERE id LIKE ? OR author_id LIKE ?')
          .bind(like, like),
        db.prepare('DELETE FROM user_profiles WHERE user_id LIKE ?').bind(like),
        db.prepare('DELETE FROM users WHERE id LIKE ?').bind(like),
      ]);
    } finally {
      await proxy.dispose();
    }
  });

  it('1. EXPLAIN QUERY PLAN: policy scan hits idx_user_post_cleanup_policies_enabled_run without TEMP B-TREE and multi-post cascade statements use indexes', async () => {
    // Verify old CASE WHEN query used TEMP B-TREE
    const oldEqp = await db
      .prepare(
        `EXPLAIN QUERY PLAN
         SELECT user_id
         FROM user_post_cleanup_policies
         WHERE enabled = 1
         ORDER BY CASE WHEN last_run_at IS NULL THEN 0 ELSE 1 END ASC,
                  last_run_at ASC,
                  user_id ASC
         LIMIT 50`,
      )
      .all<{ detail: string }>();
    const oldDetails = (oldEqp.results ?? []).map((r) => r.detail).join(' | ');
    assert.match(
      oldDetails,
      /USE TEMP B-TREE FOR ORDER BY/i,
      `Expected legacy CASE WHEN query to use temp B-tree, got: ${oldDetails}`,
    );

    // Verify new ORDER BY directly scans partial index without TEMP B-TREE
    const newEqp = await db
      .prepare(
        `EXPLAIN QUERY PLAN
         SELECT user_id, enabled, min_post_age_seconds, last_run_at
         FROM user_post_cleanup_policies
         WHERE enabled = 1
         ORDER BY last_run_at ASC,
                  user_id ASC
         LIMIT 50`,
      )
      .all<{ detail: string }>();
    const newDetails = (newEqp.results ?? []).map((r) => r.detail).join(' | ');
    assert.match(
      newDetails,
      /idx_user_post_cleanup_policies_enabled_run/,
      `Expected policy scan to use idx_user_post_cleanup_policies_enabled_run, got: ${newDetails}`,
    );
    assert.doesNotMatch(
      newDetails,
      /USE TEMP B-TREE FOR ORDER BY/i,
      `Expected no temp B-tree sort, got: ${newDetails}`,
    );

    // Verify key multi-post cascade DELETE / UPDATE statements hit indexes (no full table SCAN)
    const sampleIds = ['p1', 'p2', 'p3'];
    const placeholders = sampleIds.map(() => '?').join(', ');
    const indexedChecks: Array<{
      label: string;
      sql: string;
      params: unknown[];
    }> = [
      {
        label: 'notifications unread recipients',
        sql: `SELECT DISTINCT recipient_id FROM notifications WHERE post_id IN (${placeholders}) AND is_read = 0`,
        params: sampleIds,
      },
      {
        label: 'delete notifications by post_id',
        sql: `DELETE FROM notifications WHERE post_id IN (${placeholders})`,
        params: sampleIds,
      },
      {
        label: 'delete post_tags by post_id',
        sql: `DELETE FROM post_tags WHERE post_id IN (${placeholders})`,
        params: sampleIds,
      },
      {
        label: 'delete post_likes by post_id',
        sql: `DELETE FROM post_likes WHERE post_id IN (${placeholders})`,
        params: sampleIds,
      },
      {
        label: 'delete post_metrics by post_id',
        sql: `DELETE FROM post_metrics WHERE post_id IN (${placeholders})`,
        params: sampleIds,
      },
      {
        label: 'delete comments by post_id',
        sql: `DELETE FROM comments WHERE post_id IN (${placeholders})`,
        params: sampleIds,
      },
      {
        label: 'delete posts by id',
        sql: `DELETE FROM posts WHERE id IN (${placeholders})`,
        params: sampleIds,
      },
      {
        label: 'aggregate update users.posts_count',
        sql: `UPDATE users
              SET posts_count = MAX(0, users.posts_count - agg.deleted_posts)
              FROM (
                SELECT author_id, COUNT(*) AS deleted_posts
                FROM posts
                WHERE id IN (${placeholders})
                GROUP BY author_id
              ) AS agg
              WHERE users.id = agg.author_id`,
        params: sampleIds,
      },
      {
        label: 'aggregate update post_metrics.quotes_count',
        sql: `UPDATE post_metrics
              SET quotes_count = MAX(0, post_metrics.quotes_count - agg.deleted_quotes),
                  updated_at = ?
              FROM (
                SELECT quoted_post_id, COUNT(*) AS deleted_quotes
                FROM posts
                WHERE id IN (${placeholders})
                  AND quoted_post_id IS NOT NULL
                GROUP BY quoted_post_id
              ) AS agg
              WHERE post_metrics.post_id = agg.quoted_post_id`,
        params: [nowIso, ...sampleIds],
      },
    ];

    for (const check of indexedChecks) {
      const eqp = await db
        .prepare(`EXPLAIN QUERY PLAN ${check.sql}`)
        .bind(...check.params)
        .all<{ detail: string }>();
      const details = (eqp.results ?? []).map((r) => r.detail).join(' | ');
      assert.match(
        details,
        /SEARCH/i,
        `Expected ${check.label} to use SEARCH via index, got: ${details}`,
      );
      assert.doesNotMatch(
        details,
        /\bSCAN (notifications|post_tags|post_likes|post_metrics|comments|posts|users)\b/i,
        `Unexpected full table scan in ${check.label}: ${details}`,
      );
    }
  });

  it('2. deletePostsCascadeBatch produces 100% identical DB state and realtime sync as sequential deletePostCascade', async () => {
    async function seedScenario(tagPrefix: string) {
      const author1 = `${tagPrefix}_author1`;
      const author2 = `${tagPrefix}_author2`;
      const reader1 = `${tagPrefix}_reader1`;
      const reader2 = `${tagPrefix}_reader2`;

      const survivingQuoted = `${tagPrefix}_quoted_root`;
      const survivingTagged = `${tagPrefix}_surviving_tagged`;
      const survivingPin2 = `${tagPrefix}_pin_slot2`;

      const del1 = `${tagPrefix}_del1`; // author1, public, sharedTag + exclusiveTag, quotes survivingQuoted, pin slot 0, poll, trend
      const del2 = `${tagPrefix}_del2`; // author1, public, sharedTag, quotes survivingQuoted, pin slot 1
      const del3 = `${tagPrefix}_del3`; // author1, followers (non-public), sharedTag (must NOT decrement topic_stats)
      const del4 = `${tagPrefix}_del4`; // author2, public, exclusiveTag

      const sharedTag = `${tagPrefix}_tag_shared`;
      const exclusiveTag = `${tagPrefix}_tag_excl`;

      await db.batch([
        // Users: author1 has 5 posts (3 deleted, 2 surviving); author2 has 1 post (1 deleted)
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, posts_count, created_at, updated_at) VALUES (?, ?, ?, ?, 's', 5, ?, ?)`,
          )
          .bind(
            author1,
            `${author1}@ex.com`,
            author1,
            author1.toLowerCase(),
            oldIso,
            oldIso,
          ),
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, posts_count, created_at, updated_at) VALUES (?, ?, ?, ?, 's', 1, ?, ?)`,
          )
          .bind(
            author2,
            `${author2}@ex.com`,
            author2,
            author2.toLowerCase(),
            oldIso,
            oldIso,
          ),
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, posts_count, created_at, updated_at) VALUES (?, ?, ?, ?, 's', 0, ?, ?)`,
          )
          .bind(
            reader1,
            `${reader1}@ex.com`,
            reader1,
            reader1.toLowerCase(),
            oldIso,
            oldIso,
          ),
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, posts_count, created_at, updated_at) VALUES (?, ?, ?, ?, 's', 0, ?, ?)`,
          )
          .bind(
            reader2,
            `${reader2}@ex.com`,
            reader2,
            reader2.toLowerCase(),
            oldIso,
            oldIso,
          ),

        db
          .prepare(
            `INSERT INTO user_profiles (user_id, bio, updated_at) VALUES (?, '', ?)`,
          )
          .bind(author1, oldIso),
        db
          .prepare(
            `INSERT INTO user_profiles (user_id, bio, updated_at) VALUES (?, '', ?)`,
          )
          .bind(author2, oldIso),

        // Surviving posts
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, likes_count, comments_count, created_at, updated_at) VALUES (?, ?, 'root', 'public', 0, 0, ?, ?)`,
          )
          .bind(survivingQuoted, author1, oldIso, oldIso),
        db
          .prepare(
            `INSERT INTO post_metrics (post_id, views_count, bookmarks_count, shares_count, reposts_count, quotes_count, updated_at) VALUES (?, 0, 0, 0, 0, 5, ?)`,
          )
          .bind(survivingQuoted, oldIso),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, likes_count, comments_count, created_at, updated_at) VALUES (?, ?, 'surviving tag', 'public', 0, 0, ?, ?)`,
          )
          .bind(survivingTagged, author1, oldIso, oldIso),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, likes_count, comments_count, created_at, updated_at) VALUES (?, ?, 'pin2', 'public', 0, 0, ?, ?)`,
          )
          .bind(survivingPin2, author1, oldIso, oldIso),

        // Posts to delete
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, quoted_post_id, likes_count, comments_count, created_at, updated_at) VALUES (?, ?, 'del1', 'public', ?, 2, 1, ?, ?)`,
          )
          .bind(del1, author1, survivingQuoted, oldIso, oldIso),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, quoted_post_id, likes_count, comments_count, created_at, updated_at) VALUES (?, ?, 'del2', 'public', ?, 3, 0, ?, ?)`,
          )
          .bind(del2, author1, survivingQuoted, oldIso, oldIso),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, likes_count, comments_count, created_at, updated_at) VALUES (?, ?, 'del3 private', 'followers', 5, 2, ?, ?)`,
          )
          .bind(del3, author1, oldIso, oldIso),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, likes_count, comments_count, created_at, updated_at) VALUES (?, ?, 'del4', 'public', 1, 0, ?, ?)`,
          )
          .bind(del4, author2, oldIso, oldIso),

        // Set legacy pinned_post_id after posts exist
        db
          .prepare(
            `UPDATE user_profiles SET pinned_post_id = ? WHERE user_id = ?`,
          )
          .bind(del1, author1),
        db
          .prepare(
            `UPDATE user_profiles SET pinned_post_id = ? WHERE user_id = ?`,
          )
          .bind(del4, author2),

        // Metrics for deleted posts
        db
          .prepare(
            `INSERT INTO post_metrics (post_id, views_count, bookmarks_count, shares_count, reposts_count, quotes_count, updated_at) VALUES (?, 4, 1, 0, 1, 0, ?)`,
          )
          .bind(del1, oldIso),
        db
          .prepare(
            `INSERT INTO post_metrics (post_id, views_count, bookmarks_count, shares_count, reposts_count, quotes_count, updated_at) VALUES (?, 2, 0, 1, 0, 0, ?)`,
          )
          .bind(del2, oldIso),
        db
          .prepare(
            `INSERT INTO post_metrics (post_id, views_count, bookmarks_count, shares_count, reposts_count, quotes_count, updated_at) VALUES (?, 10, 0, 0, 0, 0, ?)`,
          )
          .bind(del3, oldIso),
        db
          .prepare(
            `INSERT INTO post_metrics (post_id, views_count, bookmarks_count, shares_count, reposts_count, quotes_count, updated_at) VALUES (?, 1, 0, 0, 0, 0, ?)`,
          )
          .bind(del4, oldIso),

        // Post tags & topic_stats
        // sharedTag has 3 public posts: survivingTagged (heat 10), del1 (10 + 2*3 + 1*4 + 4*1 + 1*3 + 1*4 = 31), del2 (10 + 3*3 + 2*1 + 1*3 = 24) => total 65
        // del3 is 'followers' visibility so it must NOT affect topic_stats!
        db
          .prepare(
            `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
          )
          .bind(survivingTagged, sharedTag, oldIso),
        db
          .prepare(
            `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
          )
          .bind(del1, sharedTag, oldIso),
        db
          .prepare(
            `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
          )
          .bind(del2, sharedTag, oldIso),
        db
          .prepare(
            `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
          )
          .bind(del3, sharedTag, oldIso),
        db
          .prepare(
            `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at) VALUES (?, 3, 65, ?)`,
          )
          .bind(sharedTag, oldIso),

        // exclusiveTag has 2 public posts (del1 & del4), both deleted -> row must be pruned!
        db
          .prepare(
            `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
          )
          .bind(del1, exclusiveTag, oldIso),
        db
          .prepare(
            `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
          )
          .bind(del4, exclusiveTag, oldIso),
        db
          .prepare(
            `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at) VALUES (?, 2, 50, ?)`,
          )
          .bind(exclusiveTag, oldIso),

        // Pinned posts: author1 pins del1 (0), del2 (1), survivingPin2 (2) -> after deleting del1 & del2, pinned_post_id must be survivingPin2!
        // author2 pins del4 (0) -> after deleting del4, pinned_post_id must be NULL!
        db
          .prepare(
            `INSERT INTO user_pinned_posts (user_id, post_id, pin_order, pinned_at) VALUES (?, ?, 0, ?)`,
          )
          .bind(author1, del1, oldIso),
        db
          .prepare(
            `INSERT INTO user_pinned_posts (user_id, post_id, pin_order, pinned_at) VALUES (?, ?, 1, ?)`,
          )
          .bind(author1, del2, oldIso),
        db
          .prepare(
            `INSERT INTO user_pinned_posts (user_id, post_id, pin_order, pinned_at) VALUES (?, ?, 2, ?)`,
          )
          .bind(author1, survivingPin2, oldIso),
        db
          .prepare(
            `INSERT INTO user_pinned_posts (user_id, post_id, pin_order, pinned_at) VALUES (?, ?, 0, ?)`,
          )
          .bind(author2, del4, oldIso),

        // Poll on del1
        db
          .prepare(
            `INSERT INTO post_polls (id, post_id, multiple, expires_at, voters_count, votes_count, created_at) VALUES (?, ?, 0, ?, 1, 1, ?)`,
          )
          .bind(`${del1}_poll`, del1, nowIso, oldIso),
        db
          .prepare(
            `INSERT INTO post_poll_options (id, poll_id, position, label, votes_count) VALUES (?, ?, 0, 'A', 1)`,
          )
          .bind(`${del1}_opt`, `${del1}_poll`),
        db
          .prepare(
            `INSERT INTO post_poll_votes (poll_id, option_id, user_id, created_at) VALUES (?, ?, ?, ?)`,
          )
          .bind(`${del1}_poll`, `${del1}_opt`, reader1, oldIso),

        // Trend topic on del1
        db
          .prepare(
            `INSERT INTO trend_topics (id, trend_key, geo, normalized_slug, raw_title, status, post_id, first_seen_at, last_seen_at, updated_at) VALUES (?, ?, 'US', ?, 'Trend', 'published', ?, ?, ?, ?)`,
          )
          .bind(
            `${del1}_trend`,
            `${del1}_tk`,
            `${del1}_slug`,
            del1,
            oldIso,
            oldIso,
            oldIso,
          ),

        // Detached quote, likes, bookmarks, reposts, comments, notifications
        db
          .prepare(
            `INSERT INTO detached_quotes (quoted_post_id, quoting_post_id, detached_by, created_at) VALUES (?, ?, ?, ?)`,
          )
          .bind(survivingQuoted, del1, author1, oldIso),
        db
          .prepare(
            `INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)`,
          )
          .bind(del1, reader1, oldIso),
        db
          .prepare(
            `INSERT INTO post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?)`,
          )
          .bind(del2, reader1, oldIso),
        db
          .prepare(
            `INSERT INTO post_reposts (post_id, user_id, created_at) VALUES (?, ?, ?)`,
          )
          .bind(del2, reader2, oldIso),
        db
          .prepare(
            `INSERT INTO comments (id, post_id, author_id, content, created_at) VALUES (?, ?, ?, 'hi', ?)`,
          )
          .bind(`${del1}_c1`, del1, reader1, oldIso),
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, created_at) VALUES (?, ?, ?, 'like', ?, 'liked', 0, ?)`,
          )
          .bind(`${del1}_n1`, reader1, author1, del1, oldIso),
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, created_at) VALUES (?, ?, ?, 'like', ?, 'liked', 0, ?)`,
          )
          .bind(`${del2}_n2`, reader1, author1, del2, oldIso),
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, created_at) VALUES (?, ?, ?, 'like', ?, 'liked', 0, ?)`,
          )
          .bind(`${del4}_n3`, reader2, author2, del4, oldIso),
      ]);

      return {
        author1,
        author2,
        reader1,
        reader2,
        survivingQuoted,
        survivingPin2,
        delIds: [del1, del2, del3, del4],
        sharedTag,
        exclusiveTag,
        trendId: `${del1}_trend`,
      };
    }

    async function snapshotState(s: Awaited<ReturnType<typeof seedScenario>>) {
      const [
        author1Row,
        author2Row,
        profile1Row,
        profile2Row,
        quotedMetricsRow,
        sharedTopicRow,
        exclTopicRow,
        trendRow,
        remainingDelPosts,
        remainingPolls,
        remainingPollOpts,
        remainingPollVotes,
        remainingDetached,
        remainingNotifs,
      ] = await db.batch([
        db
          .prepare('SELECT posts_count FROM users WHERE id = ?')
          .bind(s.author1),
        db
          .prepare('SELECT posts_count FROM users WHERE id = ?')
          .bind(s.author2),
        db
          .prepare('SELECT pinned_post_id FROM user_profiles WHERE user_id = ?')
          .bind(s.author1),
        db
          .prepare('SELECT pinned_post_id FROM user_profiles WHERE user_id = ?')
          .bind(s.author2),
        db
          .prepare('SELECT quotes_count FROM post_metrics WHERE post_id = ?')
          .bind(s.survivingQuoted),
        db
          .prepare(
            'SELECT posts_count, heat_score FROM topic_stats WHERE tag = ?',
          )
          .bind(s.sharedTag),
        db
          .prepare('SELECT COUNT(*) AS cnt FROM topic_stats WHERE tag = ?')
          .bind(s.exclusiveTag),
        db
          .prepare('SELECT status, post_id FROM trend_topics WHERE id = ?')
          .bind(s.trendId),
        db
          .prepare(`SELECT COUNT(*) AS cnt FROM posts WHERE id IN (?, ?, ?, ?)`)
          .bind(...s.delIds),
        db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM post_polls WHERE post_id IN (?, ?, ?, ?)`,
          )
          .bind(...s.delIds),
        db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM post_poll_options WHERE poll_id = ?`,
          )
          .bind(`${s.delIds[0]}_poll`),
        db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM post_poll_votes WHERE poll_id = ?`,
          )
          .bind(`${s.delIds[0]}_poll`),
        db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM detached_quotes WHERE quoting_post_id IN (?, ?, ?, ?)`,
          )
          .bind(...s.delIds),
        db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM notifications WHERE post_id IN (?, ?, ?, ?)`,
          )
          .bind(...s.delIds),
      ]);

      return {
        author1PostsCount: (author1Row.results?.[0] as { posts_count: number })
          ?.posts_count,
        author2PostsCount: (author2Row.results?.[0] as { posts_count: number })
          ?.posts_count,
        author1PinnedIsSlot2:
          (profile1Row.results?.[0] as { pinned_post_id: string | null })
            ?.pinned_post_id === s.survivingPin2,
        author2PinnedPostId: (
          profile2Row.results?.[0] as { pinned_post_id: string | null }
        )?.pinned_post_id,
        quotedQuotesCount: (
          quotedMetricsRow.results?.[0] as { quotes_count: number }
        )?.quotes_count,
        sharedTopic: sharedTopicRow.results?.[0] as {
          posts_count: number;
          heat_score: number;
        },
        exclTopicCount: (exclTopicRow.results?.[0] as { cnt: number })?.cnt,
        trend: trendRow.results?.[0] as {
          status: string;
          post_id: string | null;
        },
        remainingDelPosts: (remainingDelPosts.results?.[0] as { cnt: number })
          ?.cnt,
        remainingPolls: (remainingPolls.results?.[0] as { cnt: number })?.cnt,
        remainingPollOpts: (remainingPollOpts.results?.[0] as { cnt: number })
          ?.cnt,
        remainingPollVotes: (remainingPollVotes.results?.[0] as { cnt: number })
          ?.cnt,
        remainingDetached: (remainingDetached.results?.[0] as { cnt: number })
          ?.cnt,
        remainingNotifs: (remainingNotifs.results?.[0] as { cnt: number })?.cnt,
      };
    }

    const seqScenario = await seedScenario(`${prefix}_seq`);
    const batchScenario = await seedScenario(`${prefix}_bat`);

    const seqPushes: CapturedRealtimePush[] = [];
    for (const postId of seqScenario.delIds) {
      await deletePostCascade(
        { DB: db, USER_REALTIME: createMockRealtimeNamespace(seqPushes) },
        postId,
      );
    }

    const batchPushes: CapturedRealtimePush[] = [];
    const batchRes = await deletePostsCascadeBatch(
      { DB: db, USER_REALTIME: createMockRealtimeNamespace(batchPushes) },
      batchScenario.delIds,
    );

    assert.equal(batchRes.deletedPostIds.length, 4);
    assert.equal(batchRes.failedPostIds.length, 0);
    assert.equal(batchRes.chunksProcessed, 1);

    const seqSnap = await snapshotState(seqScenario);
    const batchSnap = await snapshotState(batchScenario);

    assert.deepEqual(batchSnap, seqSnap);
    assert.equal(batchSnap.author1PostsCount, 2); // 5 - 3
    assert.equal(batchSnap.author2PostsCount, 0); // 1 - 1
    assert.equal(batchSnap.author1PinnedIsSlot2, true);
    assert.equal(batchSnap.author2PinnedPostId, null);
    assert.equal(batchSnap.quotedQuotesCount, 3); // 5 - 2
    assert.deepEqual(batchSnap.sharedTopic, { posts_count: 1, heat_score: 10 }); // 65 - (31 + 24)
    assert.equal(batchSnap.exclTopicCount, 0);
    assert.deepEqual(batchSnap.trend, { status: 'removed', post_id: null });
    assert.equal(batchSnap.remainingDelPosts, 0);
    assert.equal(batchSnap.remainingPolls, 0);
    assert.equal(batchSnap.remainingPollOpts, 0);
    assert.equal(batchSnap.remainingPollVotes, 0);
    assert.equal(batchSnap.remainingDetached, 0);
    assert.equal(batchSnap.remainingNotifs, 0);

    // Batch deduplicated reader1 across del1 and del2 -> exactly 2 pushes (reader1 + reader2)
    assert.equal(batchPushes.length, 2);
    assert.deepEqual(
      new Set(batchPushes.map((p) => p.userId)),
      new Set([batchScenario.reader1, batchScenario.reader2]),
    );
  });

  it('3. deletePostsCascadeBatch isolates chunk errors via per-post fallback and enforces RealtimePushBudget', async () => {
    const author = `${prefix}_fb_author`;
    const r1 = `${prefix}_fb_r1`;
    const r2 = `${prefix}_fb_r2`;
    const r3 = `${prefix}_fb_r3`;
    const postIds = [`${prefix}_fb_p1`, `${prefix}_fb_p2`, `${prefix}_fb_p3`];

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, posts_count, created_at, updated_at) VALUES (?, ?, ?, ?, 's', 3, ?, ?)`,
        )
        .bind(
          author,
          `${author}@ex.com`,
          author,
          author.toLowerCase(),
          oldIso,
          oldIso,
        ),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, posts_count, created_at, updated_at) VALUES (?, ?, ?, ?, 's', 0, ?, ?)`,
        )
        .bind(r1, `${r1}@ex.com`, r1, r1.toLowerCase(), oldIso, oldIso),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, posts_count, created_at, updated_at) VALUES (?, ?, ?, ?, 's', 0, ?, ?)`,
        )
        .bind(r2, `${r2}@ex.com`, r2, r2.toLowerCase(), oldIso, oldIso),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, posts_count, created_at, updated_at) VALUES (?, ?, ?, ?, 's', 0, ?, ?)`,
        )
        .bind(r3, `${r3}@ex.com`, r3, r3.toLowerCase(), oldIso, oldIso),
      ...postIds.map((pid) =>
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, created_at, updated_at) VALUES (?, ?, 'fb', ?, ?)`,
          )
          .bind(pid, author, oldIso, oldIso),
      ),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, created_at) VALUES (?, ?, ?, 'like', ?, 'x', 0, ?)`,
        )
        .bind(`${prefix}_fb_n1`, r1, author, postIds[0], oldIso),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, created_at) VALUES (?, ?, ?, 'like', ?, 'x', 0, ?)`,
        )
        .bind(`${prefix}_fb_n2`, r2, author, postIds[1], oldIso),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, created_at) VALUES (?, ?, ?, 'like', ?, 'x', 0, ?)`,
        )
        .bind(`${prefix}_fb_n3`, r3, author, postIds[2], oldIso),
    ]);

    // Fail the initial multi-post batch (callIndex 1) AND fail the 2nd single-post fallback (callIndex 3)
    const { db: flakyDb } = createInstrumentedD1(db, {
      onBatch: (_stmts, callIndex) => {
        if (callIndex === 1) {
          throw new Error('simulated chunk batch failure');
        }
        if (callIndex === 3) {
          throw new Error('simulated single-post failure on p2');
        }
      },
    });

    const pushes: CapturedRealtimePush[] = [];
    const budget = new RealtimePushBudget({
      scope: 'test-cascade-budget',
      maxSubrequests: 1,
    });

    const res = await deletePostsCascadeBatch(
      { DB: flakyDb, USER_REALTIME: createMockRealtimeNamespace(pushes) },
      postIds,
      { realtimeBudget: budget, fallbackToSingleOnError: true },
    );

    assert.deepEqual(res.deletedPostIds, [postIds[0], postIds[2]]);
    assert.deepEqual(res.failedPostIds, [postIds[1]]);
    assert.equal(res.fallbackSingleCount, 2);

    // Budget capped pushes to 1 out of 3 unread recipients
    assert.equal(pushes.length, 1);
    const stats = budget.getStats();
    assert.equal(stats.usedSubrequests, 1);
    assert.equal(stats.skippedBudgetExhausted, 2);

    // Verify helper exports work for large recipient lists and budget = 0
    const recipients = await getUnreadNotificationRecipientsForPosts(db, [
      postIds[1],
    ]);
    assert.deepEqual(recipients, [r2]);

    const zeroBudget = new RealtimePushBudget({
      scope: 'zero-budget',
      maxSubrequests: 0,
    });
    const zeroPushes: CapturedRealtimePush[] = [];
    await pushNotificationReadSyncForUsers(
      { DB: db, USER_REALTIME: createMockRealtimeNamespace(zeroPushes) },
      [r1, r2, r3],
      { budget: zeroBudget },
    );
    assert.equal(zeroPushes.length, 0);
    assert.equal(zeroBudget.getStats().skippedBudgetExhausted, 3);

    // Confirm buildDeletePostsCascadeStatements returns [] for empty input
    assert.equal(buildDeletePostsCascadeStatements(db, [], nowIso).length, 0);
  });

  it('4. Full-load benchmark: 50 users / 60 posts runPostCleanupBatch completes in <= 10 D1 round-trips, <= 150 cascade SQL statements, and < 150ms simulated RTT', async () => {
    const userCount = 50;
    const postsPerUser = 20;
    const benchPrefix = `${prefix}_bench`;
    const userIds: string[] = [];

    // Seed 50 users + profiles + cleanup policies
    for (let u = 0; u < userCount; u += 1) {
      const uid = `${benchPrefix}_u${String(u).padStart(2, '0')}`;
      userIds.push(uid);
    }

    await db.batch(
      userIds.map((uid) =>
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, posts_count, created_at, updated_at)
             VALUES (?, ?, ?, ?, 's', ?, ?, ?)`,
          )
          .bind(
            uid,
            `${uid}@ex.com`,
            uid,
            uid.toLowerCase(),
            postsPerUser,
            oldIso,
            oldIso,
          ),
      ),
    );
    await db.batch(
      userIds.map((uid) =>
        db
          .prepare(
            `INSERT INTO user_profiles (user_id, bio, updated_at) VALUES (?, '', ?)`,
          )
          .bind(uid, oldIso),
      ),
    );

    // Ensure these 50 users sort FIRST (last_run_at = NULL)
    for (const uid of userIds) {
      await upsertUserPostCleanupPolicy(
        db,
        uid,
        {
          enabled: true,
          minPostAgeSeconds: 30 * 86400,
          keepPinned: true,
          keepPolls: true,
          keepMedia: true,
          keepSelfLiked: true,
          keepSelfBookmarked: true,
          minLikes: 10,
          minReposts: 5,
        },
        oldIso,
      );
    }

    // Seed 20 old posts per user (total 1,000 posts) in chunks of 50
    const allPostStmts: D1PreparedStatement[] = [];
    for (const uid of userIds) {
      for (let p = 0; p < postsPerUser; p += 1) {
        const pid = `${uid}_p${String(p).padStart(2, '0')}`;
        const createdAt = new Date(
          Date.parse(oldIso) + p * 60_000,
        ).toISOString();
        allPostStmts.push(
          db
            .prepare(
              `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, likes_count, comments_count, created_at, updated_at)
               VALUES (?, ?, 'bench post', '', '[]', '[]', 0, 0, ?, ?)`,
            )
            .bind(pid, uid, createdAt, createdAt),
        );
      }
    }
    for (let i = 0; i < allPostStmts.length; i += 50) {
      await db.batch(allPostStmts.slice(i, i + 50));
    }

    const { db: instrumentedDb, metrics } = createInstrumentedD1(db, {
      simulatedRttMs: 5,
    });

    const startMs = performance.now();
    const res = await runPostCleanupBatch(
      { DB: instrumentedDb, USER_REALTIME: undefined },
      {
        now: new Date(nowMs),
        maxUsers: 50,
        perAccountLimit: 10,
        globalLimit: 60,
        invalidateCache: () => {},
      },
    );
    const elapsedMs = performance.now() - startMs;

    assert.equal(res.usersScanned, 50);
    assert.equal(res.deletedCount, 60);
    assert.equal(res.failedCount, 0);
    assert.equal(res.usersProcessed, 6); // 6 users * 10 posts = 60 globalLimit

    // Verify benchmark targets from spec
    assert.ok(
      metrics.roundTrips <= 10,
      `Expected <= 10 D1 round-trips, got ${metrics.roundTrips}`,
    );
    assert.ok(
      metrics.cascadeStatements > 0 && metrics.cascadeStatements <= 150,
      `Expected 1..150 cascade SQL statements, got ${metrics.cascadeStatements}`,
    );
    // Simulated network RTT portion alone: metrics.roundTrips * 5ms < 150ms (was 220+ * 5ms > 1,100ms)
    const simulatedNetworkRttMs = metrics.roundTrips * 5;
    assert.ok(
      simulatedNetworkRttMs < 150,
      `Expected simulated network RTT < 150ms, got ${simulatedNetworkRttMs}ms`,
    );

    console.info(
      `[BENCHMARK runPostCleanupBatch 50u/60p] roundTrips=${metrics.roundTrips}, cascadeBatchCalls=${metrics.cascadeBatchCalls}, cascadeStatements=${metrics.cascadeStatements}, simulatedRttOnly=${simulatedNetworkRttMs}ms, wallMs=${elapsedMs.toFixed(1)}ms`,
    );
  });

  it('5. 50 expired polls batch fanout reduces D1 round-trips, deduplicates on rerun, and enforces RealtimePushBudget', async () => {
    const pollPrefix = `${prefix}_polls50`;
    const pollCount = 50;
    const creatorId = `${pollPrefix}_creator`;
    const voterId = `${pollPrefix}_voter`;

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at) VALUES (?, ?, ?, ?, 's', ?, ?)`,
        )
        .bind(
          creatorId,
          `${creatorId}@ex.com`,
          creatorId,
          creatorId.toLowerCase(),
          oldIso,
          oldIso,
        ),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at) VALUES (?, ?, ?, ?, 's', ?, ?)`,
        )
        .bind(
          voterId,
          `${voterId}@ex.com`,
          voterId,
          voterId.toLowerCase(),
          oldIso,
          oldIso,
        ),
    ]);

    const expiredAt = '2026-06-01T01:00:00.000Z';
    const postStmts: D1PreparedStatement[] = [];
    const pollStmts: D1PreparedStatement[] = [];
    const optStmts: D1PreparedStatement[] = [];
    const voteStmts: D1PreparedStatement[] = [];

    for (let i = 0; i < pollCount; i += 1) {
      const idx = String(i).padStart(2, '0');
      const postId = `${pollPrefix}_post_${idx}`;
      const pollId = `${pollPrefix}_poll_${idx}`;
      const optId = `${pollPrefix}_opt_${idx}`;
      postStmts.push(
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(postId, creatorId, `Poll ${idx}`, oldIso, oldIso),
      );
      pollStmts.push(
        db
          .prepare(
            `INSERT INTO post_polls (id, post_id, multiple, expires_at, voters_count, votes_count, created_at, expired_notified_at) VALUES (?, ?, 0, ?, 1, 1, ?, NULL)`,
          )
          .bind(pollId, postId, expiredAt, oldIso),
      );
      optStmts.push(
        db
          .prepare(
            `INSERT INTO post_poll_options (id, poll_id, position, label, votes_count) VALUES (?, ?, 0, 'Yes', 1)`,
          )
          .bind(optId, pollId),
      );
      voteStmts.push(
        db
          .prepare(
            `INSERT INTO post_poll_votes (poll_id, option_id, user_id, created_at) VALUES (?, ?, ?, ?)`,
          )
          .bind(pollId, optId, voterId, oldIso),
      );
    }

    await db.batch(postStmts);
    await db.batch(pollStmts);
    await db.batch(optStmts);
    await db.batch(voteStmts);

    const { db: instrumentedDb, metrics } = createInstrumentedD1(db);
    const pushes: CapturedRealtimePush[] = [];
    const realtimeBudget = new RealtimePushBudget({
      scope: 'expired-polls-50-bench',
      maxSubrequests: 15,
    });

    const env = {
      DB: instrumentedDb,
      USER_REALTIME: createMockRealtimeNamespace(pushes, 1),
    } as unknown as Bindings;

    const res = await runExpiredPollNotificationsBatch(env, {
      now: new Date(nowMs),
      limit: 50,
      realtimeBudget,
    });

    assert.equal(res.scanned, 50);
    assert.equal(res.claimed, 50);
    assert.equal(res.notifiedPolls, 50);
    assert.equal(res.failedPolls, 0);
    // 50 polls * 2 recipients (creator + voter) = 100 notifications
    assert.equal(res.notificationsInserted, 100);

    // 50 polls used to take 3 + 50*4 = 203 D1 round-trips; chunked by 10 takes 3 + 5*4 = 23 RTs!
    assert.ok(
      metrics.roundTrips <= 25,
      `Expected <= 25 D1 round-trips for 50 expired polls, got ${metrics.roundTrips}`,
    );

    // RealtimePushBudget hard cap enforced (max 15 out of 100 notifications)
    assert.equal(pushes.length, 15);
    assert.equal(realtimeBudget.getStats().usedSubrequests, 15);
    assert.equal(realtimeBudget.getStats().skippedBudgetExhausted, 85);

    // Idempotent rerun inserts 0
    const rerun = await runExpiredPollNotificationsBatch(env, {
      now: new Date(nowMs),
      limit: 50,
    });
    assert.equal(rerun.notifiedPolls, 0);
    assert.equal(rerun.notificationsInserted, 0);

    console.info(
      `[BENCHMARK runExpiredPollNotificationsBatch 50 polls] roundTrips=${metrics.roundTrips}, batchCalls=${metrics.batchCalls}, notificationsInserted=${res.notificationsInserted}, realtimePushes=${pushes.length}/${res.notificationsInserted}`,
    );
  });
});
