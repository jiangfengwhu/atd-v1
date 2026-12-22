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
import {
  fetchFeedbackTicketsForPostIds,
  fetchTicketEventsForCommentIds,
} from '../src/lib/feedback-tickets';
import { fetchMentionsForPostIds } from '../src/lib/mentions';
import { postRoutes } from '../src/routes/posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);
app.route('/api/users', userRoutes);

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

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(input),
  );
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

describe('D1 read batching, post-scoped ticket events, and chunked IN clauses', () => {
  let disposeProxy: () => Promise<void>;
  let rawDb: D1Database;

  const prefix = `t_${Date.now()}`;
  const userA = `${prefix}_user_a`;
  const userB = `${prefix}_user_b`;
  const sessionToken = `${prefix}_token_abcdef1234567890`;
  const cookie = `session_token=${sessionToken}`;
  const postWith150Comments = `${prefix}_post_150`;
  const ticketFor150 = `${prefix}_ticket_150`;
  const commentIds150: string[] = [];
  const bulkPostIds: string[] = [];

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    rawDb = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const now = '2026-02-01T00:00:00.000Z';
    const tokenHash = await sha256Hex(sessionToken);

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT OR IGNORE INTO admin_config
           (id, password_hash, is_default_password, resend_api_key, resend_from_email, site_name, failed_attempts, locked_until, updated_at)
           VALUES (1, 'hash', 1, '', 'onboarding@resend.dev', 'dev社区', 0, NULL, ?)`,
        )
        .bind(now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'TestUserA', 'seedA', ?, ?)`,
        )
        .bind(userA, `${userA}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'TestUserB', 'seedB', ?, ?)`,
        )
        .bind(userB, `${userB}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
           VALUES (?, '', 'Bio A', ?)`,
        )
        .bind(userA, now),
      rawDb
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
           VALUES (?, '', 'Bio B', ?)`,
        )
        .bind(userB, now),
      rawDb
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?)`,
        )
        .bind(tokenHash, userA, now),
      rawDb
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(userA, userB, now),
      rawDb
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(userB, userA, now),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Post with 150 comments @TestUserB', '', '["scale"]', 1, 150, ?, ?)`,
        )
        .bind(postWith150Comments, userA, now, now),
      rawDb
        .prepare(
          `INSERT INTO post_mentions (post_id, mentioned_user_id, matched_text, created_at)
           VALUES (?, ?, 'TestUserB', ?)`,
        )
        .bind(postWith150Comments, userB, now),
      rawDb
        .prepare(
          `INSERT INTO post_likes (post_id, user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(postWith150Comments, userA, now),
      rawDb
        .prepare(
          `INSERT INTO post_bookmarks (post_id, user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(postWith150Comments, userA, now),
      rawDb
        .prepare(
          `INSERT INTO feedback_tickets
           (id, post_id, author_id, official_user_id, feedback_queue_id, content, status, status_note, last_reply_comment_id, updated_by_admin, created_at, updated_at)
           VALUES (?, ?, ?, 'official_feedback', 'fb_150', 'Scale test ticket', 'in_progress', 'Working', NULL, 1, ?, ?)`,
        )
        .bind(ticketFor150, postWith150Comments, userA, now, now),
    ]);

    // Seed 150 comments and 150 comment_ticket_events on postWith150Comments
    const commentBatch: D1PreparedStatement[] = [];
    for (let i = 1; i <= 150; i += 1) {
      const cid = `${prefix}_cm_${String(i).padStart(3, '0')}`;
      commentIds150.push(cid);
      const mins = Math.floor(i / 60);
      const secs = i % 60;
      const ts = `2026-02-01T01:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.000Z`;
      commentBatch.push(
        rawDb
          .prepare(
            `INSERT INTO comments (id, post_id, author_id, content, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(
            cid,
            postWith150Comments,
            i % 2 === 0 ? userA : userB,
            `Comment #${i}`,
            ts,
          ),
        rawDb
          .prepare(
            `INSERT INTO comment_ticket_events
             (id, comment_id, ticket_id, post_id, from_status, to_status, actor_type, created_at)
             VALUES (?, ?, ?, ?, 'pending', 'confirmed', 'admin', ?)`,
          )
          .bind(
            `${prefix}_evt_${i}`,
            cid,
            ticketFor150,
            postWith150Comments,
            ts,
          ),
      );
    }
    // Add one reply on the first comment
    commentBatch.push(
      rawDb
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
           VALUES (?, ?, ?, ?, ?, 'First reply', '2026-02-01T02:00:00.000Z')`,
        )
        .bind(
          `${prefix}_reply_1`,
          commentIds150[0],
          postWith150Comments,
          userA,
          userB,
        ),
    );
    await rawDb.batch(commentBatch);

    // Seed 120 posts with mentions and feedback tickets for chunking unit tests
    const bulkBatch: D1PreparedStatement[] = [];
    for (let i = 1; i <= 120; i += 1) {
      const pid = `${prefix}_bulk_post_${i}`;
      bulkPostIds.push(pid);
      bulkBatch.push(
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, ?, '', '[]', 0, 0, '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z')`,
          )
          .bind(pid, userB, `Bulk post ${i}`),
        rawDb
          .prepare(
            `INSERT INTO post_mentions (post_id, mentioned_user_id, matched_text, created_at)
             VALUES (?, ?, 'TestUserA', '2025-01-01T00:00:00.000Z')`,
          )
          .bind(pid, userA),
        rawDb
          .prepare(
            `INSERT INTO feedback_tickets
             (id, post_id, author_id, official_user_id, feedback_queue_id, content, status, status_note, last_reply_comment_id, updated_by_admin, created_at, updated_at)
             VALUES (?, ?, ?, 'official_feedback', '', 'Bulk', 'pending', '', NULL, 0, '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z')`,
          )
          .bind(`${prefix}_bulk_tkt_${i}`, pid, userB),
      );
    }
    await rawDb.batch(bulkBatch);
  });

  after(async () => {
    await disposeProxy();
  });

  it('GET /api/posts executes <= 2 round-trips (anon) and <= 3 (auth) and validates params', async () => {
    const anonStats = createStats();
    const anonRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?limit=10&offset=0'),
      {
        DB: createInstrumentedD1(rawDb, anonStats),
      } as never,
    );
    assert.equal(anonRes.status, 200);
    const anonBody = (await anonRes.json()) as {
      posts: unknown[];
      total: number;
      siteName: string;
    };
    assert.ok(Array.isArray(anonBody.posts));
    assert.ok(anonBody.total > 0);
    assert.equal(typeof anonBody.siteName, 'string');
    assert.ok(
      anonStats.roundTrips <= 2,
      `Expected <= 2 anon round-trips, got ${anonStats.roundTrips}`,
    );

    const authStats = createStats();
    const authRes = await app.fetch(
      new Request(
        'http://127.0.0.1/api/posts?limit=10&offset=0&sort=following',
        {
          headers: { cookie },
        },
      ),
      { DB: createInstrumentedD1(rawDb, authStats) } as never,
    );
    assert.equal(authRes.status, 200);
    assert.ok(
      authStats.roundTrips <= 3,
      `Expected <= 3 auth round-trips, got ${authStats.roundTrips}`,
    );

    const unauthFollowing = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=following'),
      { DB: rawDb } as never,
    );
    assert.equal(unauthFollowing.status, 401);

    const invalidLimit = await app.fetch(
      new Request('http://127.0.0.1/api/posts?limit=999'),
      {
        DB: rawDb,
      } as never,
    );
    assert.equal(invalidLimit.status, 400);
  });

  it('GET /api/posts/:id defaults to 30 comments with commentPagination, supports commentLimit=150 within D1 param limits, and GET /api/posts/:id/comments paginates via cursor', async () => {
    // 1) Default GET /api/posts/:id returns first 30 top-level comments + commentPagination
    const defaultStats = createStats();
    const defaultRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${postWith150Comments}`),
      { DB: createInstrumentedD1(rawDb, defaultStats, 100) } as never,
    );
    assert.equal(defaultRes.status, 200);
    assert.ok(
      defaultStats.roundTrips <= 2,
      `Expected <= 2 anon round-trips, got ${defaultStats.roundTrips}`,
    );
    assert.ok(
      defaultStats.maxParamsPerStatement <= 50,
      `Expected <= 50 params per statement, got ${defaultStats.maxParamsPerStatement}`,
    );

    const defaultBody = (await defaultRes.json()) as {
      post: {
        id: string;
        feedbackTicket: { id: string; status: string } | null;
        mentions: unknown[];
      };
      comments: Array<{
        id: string;
        ticketEvent: {
          ticketId: string;
          fromStatus: string;
          toStatus: string;
          fromStatusLabel: string;
          toStatusLabel: string;
        } | null;
        replies: unknown[];
      }>;
      commentPagination: {
        totalTopLevel: number;
        hasMore: boolean;
        nextCursor: string | null;
      };
    };

    assert.equal(defaultBody.post.id, postWith150Comments);
    assert.equal(defaultBody.post.feedbackTicket?.id, ticketFor150);
    assert.equal(defaultBody.post.feedbackTicket?.status, 'in_progress');
    assert.equal(defaultBody.post.mentions.length, 1);
    assert.equal(defaultBody.comments.length, 30);
    assert.equal(defaultBody.comments[0].replies.length, 1);
    assert.equal(defaultBody.commentPagination.totalTopLevel, 150);
    assert.equal(defaultBody.commentPagination.hasMore, true);
    assert.ok(defaultBody.commentPagination.nextCursor);

    // 2) Cursor traversal via GET /api/posts/:id/comments loads all remaining 120 comments without duplicates or gaps
    const collectedIds = defaultBody.comments.map((cm) => cm.id);
    let cursor: string | null = defaultBody.commentPagination.nextCursor;
    let pages = 0;
    while (cursor) {
      pages += 1;
      assert.ok(pages <= 10, 'Cursor pagination should terminate');
      const pageStats = createStats();
      const pageRes = await app.fetch(
        new Request(
          `http://127.0.0.1/api/posts/${postWith150Comments}/comments?limit=40&cursor=${encodeURIComponent(cursor)}`,
        ),
        { DB: createInstrumentedD1(rawDb, pageStats, 100) } as never,
      );
      assert.equal(pageRes.status, 200);
      assert.ok(
        pageStats.roundTrips <= 2,
        `Expected <= 2 round-trips per comment page, got ${pageStats.roundTrips}`,
      );
      assert.ok(
        pageStats.maxParamsPerStatement <= 50,
        `Expected <= 50 params per statement, got ${pageStats.maxParamsPerStatement}`,
      );
      const pageBody = (await pageRes.json()) as {
        comments: Array<{
          id: string;
          ticketEvent: { ticketId: string } | null;
        }>;
        commentPagination: {
          totalTopLevel: number;
          hasMore: boolean;
          nextCursor: string | null;
        };
      };
      assert.equal(pageBody.commentPagination.totalTopLevel, 150);
      for (const cm of pageBody.comments) {
        assert.ok(cm.ticketEvent, `Expected ticketEvent on comment ${cm.id}`);
        assert.equal(cm.ticketEvent.ticketId, ticketFor150);
        collectedIds.push(cm.id);
      }
      cursor = pageBody.commentPagination.hasMore
        ? pageBody.commentPagination.nextCursor
        : null;
    }

    assert.equal(collectedIds.length, 150);
    assert.deepEqual(collectedIds, commentIds150);

    // 3) Regression test: commentLimit=150 strictly stays within D1's 100-parameter limit
    const fullStats = createStats();
    const fullRes = await app.fetch(
      new Request(
        `http://127.0.0.1/api/posts/${postWith150Comments}?commentLimit=150`,
      ),
      { DB: createInstrumentedD1(rawDb, fullStats, 100) } as never,
    );
    assert.equal(fullRes.status, 200);
    assert.ok(
      fullStats.maxParamsPerStatement <= 50,
      `Expected <= 50 params per statement, got ${fullStats.maxParamsPerStatement}`,
    );
    const body = (await fullRes.json()) as typeof defaultBody;
    assert.equal(body.comments.length, 150);
    assert.equal(body.commentPagination.hasMore, false);
    assert.equal(body.commentPagination.nextCursor, null);

    for (const cm of body.comments) {
      assert.ok(cm.ticketEvent, `Expected ticketEvent on comment ${cm.id}`);
      assert.equal(cm.ticketEvent.ticketId, ticketFor150);
      assert.equal(cm.ticketEvent.fromStatus, 'pending');
      assert.equal(cm.ticketEvent.toStatus, 'confirmed');
      assert.equal(cm.ticketEvent.fromStatusLabel, '待处理');
      assert.equal(cm.ticketEvent.toStatusLabel, '已确认');
    }

    // Signed-in check: <= 3 round-trips and likedByMe/bookmarkedByMe accurate
    const authStats = createStats();
    const authRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${postWith150Comments}`, {
        headers: { cookie },
      }),
      { DB: createInstrumentedD1(rawDb, authStats, 100) } as never,
    );
    assert.equal(authRes.status, 200);
    assert.ok(
      authStats.roundTrips <= 3,
      `Expected <= 3 auth round-trips, got ${authStats.roundTrips}`,
    );
    const authBody = (await authRes.json()) as {
      post: { likedByMe: boolean; bookmarkedByMe: boolean };
    };
    assert.equal(authBody.post.likedByMe, true);
    assert.equal(authBody.post.bookmarkedByMe, true);

    // Comment pagination bounds (legacy offset compatibility)
    const pagedRes = await app.fetch(
      new Request(
        `http://127.0.0.1/api/posts/${postWith150Comments}?commentLimit=20&commentOffset=10`,
      ),
      { DB: rawDb } as never,
    );
    assert.equal(pagedRes.status, 200);
    const pagedBody = (await pagedRes.json()) as {
      comments: Array<{ id: string }>;
      commentPagination: { hasMore: boolean; nextCursor: string | null };
    };
    assert.equal(pagedBody.comments.length, 20);
    assert.equal(pagedBody.comments[0].id, commentIds150[10]);
    assert.equal(pagedBody.commentPagination.hasMore, true);
    assert.ok(pagedBody.commentPagination.nextCursor);

    // Invalid comment pagination -> 400
    const badLimit = await app.fetch(
      new Request(
        `http://127.0.0.1/api/posts/${postWith150Comments}?commentLimit=0`,
      ),
      { DB: rawDb } as never,
    );
    assert.equal(badLimit.status, 400);

    const badCursor = await app.fetch(
      new Request(
        `http://127.0.0.1/api/posts/${postWith150Comments}/comments?cursor=not-a-valid-cursor`,
      ),
      { DB: rawDb } as never,
    );
    assert.equal(badCursor.status, 400);

    const badCommentsLimit = await app.fetch(
      new Request(
        `http://127.0.0.1/api/posts/${postWith150Comments}/comments?limit=101`,
      ),
      { DB: rawDb } as never,
    );
    assert.equal(badCommentsLimit.status, 400);

    // Missing post -> 404
    const missingRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts/nonexistent_post_id'),
      { DB: rawDb } as never,
    );
    assert.equal(missingRes.status, 404);

    const missingCommentsRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts/nonexistent_post_id/comments'),
      { DB: rawDb } as never,
    );
    assert.equal(missingCommentsRes.status, 404);
  });

  it('Chunked IN-clause helpers bind at most 50 parameters per statement for 120-150 IDs', async () => {
    const mentionStats = createStats();
    const mentions = await fetchMentionsForPostIds(
      createInstrumentedD1(rawDb, mentionStats, 50),
      bulkPostIds,
    );
    assert.equal(mentions.size, 120);
    assert.ok(mentionStats.maxParamsPerStatement <= 50);
    assert.equal(mentionStats.roundTrips, 1);

    const ticketStats = createStats();
    const tickets = await fetchFeedbackTicketsForPostIds(
      createInstrumentedD1(rawDb, ticketStats, 50),
      bulkPostIds,
    );
    assert.equal(tickets.size, 120);
    assert.ok(ticketStats.maxParamsPerStatement <= 50);
    assert.equal(ticketStats.roundTrips, 1);

    const eventStats = createStats();
    const events = await fetchTicketEventsForCommentIds(
      createInstrumentedD1(rawDb, eventStats, 50),
      commentIds150,
    );
    assert.equal(events.size, 150);
    assert.ok(eventStats.maxParamsPerStatement <= 50);
    assert.equal(eventStats.roundTrips, 1);
  });

  it('GET /api/users/:id, /follows, and all 5 /activity tabs batch count-and-list reads and preserve status codes', async () => {
    // Profile (anon & auth-self)
    const profileAnonStats = createStats();
    const profileAnonRes = await app.fetch(
      new Request(`http://127.0.0.1/api/users/${userA}`),
      {
        DB: createInstrumentedD1(rawDb, profileAnonStats),
      } as never,
    );
    assert.equal(profileAnonRes.status, 200);
    assert.equal(profileAnonStats.roundTrips, 1);

    const profileSelfStats = createStats();
    const profileSelfRes = await app.fetch(
      new Request('http://127.0.0.1/api/users/me', { headers: { cookie } }),
      { DB: createInstrumentedD1(rawDb, profileSelfStats) } as never,
    );
    assert.equal(profileSelfRes.status, 200);
    assert.equal(profileSelfStats.roundTrips, 2);
    const selfJson = (await profileSelfRes.json()) as {
      user: { isSelf: boolean; bookmarksCount: number; postsCount: number };
    };
    assert.equal(selfJson.user.isSelf, true);
    assert.equal(selfJson.user.bookmarksCount, 1);
    assert.equal(selfJson.user.postsCount, 1);

    const missingUser = await app.fetch(
      new Request('http://127.0.0.1/api/users/nonexistent_user_xyz'),
      { DB: rawDb } as never,
    );
    assert.equal(missingUser.status, 404);

    // Follows
    const followsStats = createStats();
    const followsRes = await app.fetch(
      new Request(`http://127.0.0.1/api/users/${userA}/follows?type=following`),
      { DB: createInstrumentedD1(rawDb, followsStats) } as never,
    );
    assert.equal(followsRes.status, 200);
    assert.equal(followsStats.roundTrips, 1);
    const followsJson = (await followsRes.json()) as {
      total: number;
      users: unknown[];
    };
    assert.equal(followsJson.total, 1);
    assert.equal(followsJson.users.length, 1);

    // All 5 activity tabs
    const tabs: Array<{ tab: string; auth: boolean; maxRoundTrips: number }> = [
      { tab: 'posts', auth: false, maxRoundTrips: 2 },
      { tab: 'likes', auth: true, maxRoundTrips: 3 },
      { tab: 'comments', auth: false, maxRoundTrips: 1 },
      { tab: 'replies', auth: false, maxRoundTrips: 1 },
      { tab: 'bookmarks', auth: true, maxRoundTrips: 3 },
    ];

    for (const { tab, auth, maxRoundTrips } of tabs) {
      const stats = createStats();
      const res = await app.fetch(
        new Request(`http://127.0.0.1/api/users/${userA}/activity?tab=${tab}`, {
          headers: auth ? { cookie } : {},
        }),
        { DB: createInstrumentedD1(rawDb, stats) } as never,
      );
      assert.equal(res.status, 200, `Expected 200 for tab=${tab}`);
      assert.ok(
        stats.roundTrips <= maxRoundTrips,
        `Expected <= ${maxRoundTrips} round-trips for tab=${tab}, got ${stats.roundTrips}`,
      );
      const json = (await res.json()) as {
        tab: string;
        items: unknown[];
        total: number;
      };
      assert.equal(json.tab, tab);
      assert.ok(json.total >= 1, `Expected total >= 1 for tab=${tab}`);
      assert.ok(json.items.length >= 1, `Expected items >= 1 for tab=${tab}`);
    }

    // Bookmarks auth guards
    const bookmarksAnon = await app.fetch(
      new Request(`http://127.0.0.1/api/users/${userA}/activity?tab=bookmarks`),
      { DB: rawDb } as never,
    );
    assert.equal(bookmarksAnon.status, 401);

    const bookmarksForbidden = await app.fetch(
      new Request(
        `http://127.0.0.1/api/users/${userB}/activity?tab=bookmarks`,
        {
          headers: { cookie },
        },
      ),
      { DB: rawDb } as never,
    );
    assert.equal(bookmarksForbidden.status, 403);
  });
});
