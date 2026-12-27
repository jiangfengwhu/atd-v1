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
import { ADMIN_SESSION_COOKIE, USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  buildIsOfficialUserIdStatement,
  OFFICIAL_FEEDBACK_USER_ID,
  OFFICIAL_TRENDS_USER_ID,
  resolveIsOfficialUserIdResult,
} from '../src/lib/official';
import {
  buildPostViewAccessStatements,
  resolvePostViewAccessResultDetails,
  resolvePostViewAccessResults,
} from '../src/lib/post-visibility';
import {
  REPLY_POLICY_FOLLOWING_REASON,
  REPLY_POLICY_MENTIONED_REASON,
  REPLY_POLICY_NONE_REASON,
} from '../src/lib/reply-policy';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv, Bindings } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);

interface RecordedRoundTrip {
  kind: 'batch' | 'single';
  sqls: string[];
}

interface InstrumentedStats {
  roundTrips: RecordedRoundTrip[];
}

function isSessionSql(sql: string): boolean {
  const normalized = sql.toLowerCase();
  return (
    normalized.includes('from sessions') ||
    normalized.includes('from admin_sessions') ||
    normalized.includes('from admin_config')
  );
}

function getPostSessionRoundTrips(
  stats: InstrumentedStats,
): RecordedRoundTrip[] {
  return stats.roundTrips.filter(
    (rt) => !rt.sqls.every((sql) => isSessionSql(sql)),
  );
}

function createInstrumentedDb(
  rawDb: D1Database,
  stats: InstrumentedStats,
): D1Database {
  function wrapStatement(
    stmt: D1PreparedStatement,
    sql: string,
  ): D1PreparedStatement {
    return new Proxy(stmt, {
      get(target, prop, receiver) {
        if (prop === 'bind') {
          return (...values: unknown[]) =>
            wrapStatement(target.bind(...values), sql);
        }
        if (
          prop === 'first' ||
          prop === 'all' ||
          prop === 'run' ||
          prop === 'raw'
        ) {
          return (...args: unknown[]) => {
            stats.roundTrips.push({ kind: 'single', sqls: [sql] });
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
          const sqls: string[] = [];
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
            };
            sqls.push(wrapped.__sql ?? '<unknown>');
            return wrapped.__rawStmt ?? s;
          });
          stats.roundTrips.push({ kind: 'batch', sqls });
          return target.batch<T>(rawStatements);
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
}

describe('post-visibility and official batch statement builder unit tests', () => {
  it('buildPostViewAccessStatements short-circuits non-followers, anonymous, author, and known-mentioned viewers', () => {
    const preparedSql: string[] = [];
    const mockDb = {
      prepare(sql: string) {
        preparedSql.push(sql);
        return {
          bind(...args: unknown[]) {
            return { sql, args };
          },
        };
      },
    } as unknown as D1Database;

    const publicPlan = buildPostViewAccessStatements(mockDb, {
      postId: 'p1',
      postAuthorId: 'u_author',
      visibility: 'public',
      viewerId: null,
    });
    assert.equal(publicPlan.statements.length, 0);
    assert.equal(resolvePostViewAccessResults(publicPlan, []), true);

    const anonFollowersPlan = buildPostViewAccessStatements(mockDb, {
      postId: 'p1',
      postAuthorId: 'u_author',
      visibility: 'followers',
      viewerId: null,
    });
    assert.equal(anonFollowersPlan.statements.length, 0);
    assert.equal(resolvePostViewAccessResults(anonFollowersPlan, []), false);

    const authorPlan = buildPostViewAccessStatements(mockDb, {
      postId: 'p1',
      postAuthorId: 'u_author',
      visibility: 'followers',
      viewerId: 'u_author',
    });
    assert.equal(authorPlan.statements.length, 0);
    assert.equal(resolvePostViewAccessResults(authorPlan, []), true);

    const knownMentionedPlan = buildPostViewAccessStatements(mockDb, {
      postId: 'p1',
      postAuthorId: 'u_author',
      visibility: 'followers',
      viewerId: 'u_viewer',
      knownViewerIsMentioned: true,
    });
    assert.equal(knownMentionedPlan.statements.length, 0);
    assert.deepEqual(
      resolvePostViewAccessResultDetails(knownMentionedPlan, []),
      {
        canView: true,
        viewerIsMentioned: true,
      },
    );
    assert.equal(preparedSql.length, 0);
  });

  it('buildPostViewAccessStatements emits follow + mention statements and exposes resolved viewerIsMentioned', () => {
    const preparedSql: string[] = [];
    const mockDb = {
      prepare(sql: string) {
        preparedSql.push(sql);
        return {
          bind(...args: unknown[]) {
            return { sql, args };
          },
        };
      },
    } as unknown as D1Database;

    const plan = buildPostViewAccessStatements(mockDb, {
      postId: 'p1',
      postAuthorId: 'u_author',
      visibility: 'followers',
      viewerId: 'u_viewer',
    });
    assert.equal(plan.statements.length, 2);
    assert.equal(plan.needMention, true);
    assert.equal(
      preparedSql.some((s) => s.includes('user_follows')),
      true,
    );
    assert.equal(
      preparedSql.some((s) => s.includes('post_mentions')),
      true,
    );

    const mentionedOnly = resolvePostViewAccessResultDetails(plan, [
      { results: [] } as unknown as D1Result,
      { results: [{ ok: 1 }] } as unknown as D1Result,
    ]);
    assert.deepEqual(mentionedOnly, {
      canView: true,
      viewerIsMentioned: true,
    });

    const followerOnly = resolvePostViewAccessResultDetails(plan, [
      { results: [{ ok: 1 }] } as unknown as D1Result,
      { results: [] } as unknown as D1Result,
    ]);
    assert.deepEqual(followerOnly, {
      canView: true,
      viewerIsMentioned: false,
    });

    const neither = resolvePostViewAccessResultDetails(plan, [
      { results: [] } as unknown as D1Result,
      { results: [] } as unknown as D1Result,
    ]);
    assert.deepEqual(neither, {
      canView: false,
      viewerIsMentioned: false,
    });
  });

  it('buildIsOfficialUserIdStatement short-circuits empty and reserved IDs and builds single query otherwise', () => {
    const preparedSql: string[] = [];
    const mockDb = {
      prepare(sql: string) {
        preparedSql.push(sql);
        return {
          bind(...args: unknown[]) {
            return { sql, args };
          },
        };
      },
    } as unknown as D1Database;

    const emptyPlan = buildIsOfficialUserIdStatement(mockDb, '');
    assert.equal(emptyPlan.statement, null);
    assert.equal(resolveIsOfficialUserIdResult(emptyPlan), false);

    const feedbackPlan = buildIsOfficialUserIdStatement(
      mockDb,
      OFFICIAL_FEEDBACK_USER_ID,
    );
    assert.equal(feedbackPlan.statement, null);
    assert.equal(resolveIsOfficialUserIdResult(feedbackPlan), true);

    const trendsPlan = buildIsOfficialUserIdStatement(
      mockDb,
      OFFICIAL_TRENDS_USER_ID,
    );
    assert.equal(trendsPlan.statement, null);
    assert.equal(resolveIsOfficialUserIdResult(trendsPlan), true);
    assert.equal(preparedSql.length, 0);

    const regularPlan = buildIsOfficialUserIdStatement(mockDb, 'u_regular');
    assert.notEqual(regularPlan.statement, null);
    assert.equal(preparedSql.length, 1);
    assert.equal(preparedSql[0].includes('official_accounts'), true);
    assert.equal(
      resolveIsOfficialUserIdResult(regularPlan, {
        results: [{ ok: 1 }],
      } as unknown as D1Result),
      true,
    );
    assert.equal(
      resolveIsOfficialUserIdResult(regularPlan, {
        results: [],
      } as unknown as D1Result),
      false,
    );
  });
});

describe('Comment & reply two-phase D1 batching integration tests', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<Bindings>>>;
  let rawDb: D1Database;

  const runSuffix = crypto.randomUUID().slice(0, 8);
  const authorId = `crb_author_${runSuffix}`;
  const followerId = `crb_follower_${runSuffix}`;
  const mentionedId = `crb_mentioned_${runSuffix}`;
  const strangerId = `crb_stranger_${runSuffix}`;
  const targetUserId = `crb_target_${runSuffix}`;
  const blockedUserId = `crb_blocked_${runSuffix}`;
  const modListBlockedUserId = `crb_modblk_${runSuffix}`;

  const authorNick = `CrbAuthor_${runSuffix}`;
  const followerNick = `CrbFollower_${runSuffix}`;
  const mentionedNick = `CrbMentioned_${runSuffix}`;
  const strangerNick = `CrbStranger_${runSuffix}`;
  const targetNick = `CrbTarget_${runSuffix}`;
  const blockedNick = `CrbBlocked_${runSuffix}`;
  const modListBlockedNick = `CrbModBlk_${runSuffix}`;

  const authorToken = `tok_crb_author_${runSuffix}`;
  const followerToken = `tok_crb_follower_${runSuffix}`;
  const mentionedToken = `tok_crb_mentioned_${runSuffix}`;
  const strangerToken = `tok_crb_stranger_${runSuffix}`;
  const blockedToken = `tok_crb_blocked_${runSuffix}`;
  const modListBlockedToken = `tok_crb_modblk_${runSuffix}`;
  const adminToken = `tok_crb_admin_${runSuffix}`;

  const publicPostId = `crb_post_public_${runSuffix}`;
  const followersMentionedPostId = `crb_post_fm_${runSuffix}`;
  const followingPolicyPostId = `crb_post_following_${runSuffix}`;
  const nonePolicyPostId = `crb_post_none_${runSuffix}`;
  const ticketPostId = `crb_post_ticket_${runSuffix}`;
  const ticketId = `crb_ticket_${runSuffix}`;
  const ticketQueueId = `crb_queue_${runSuffix}`;
  const modListId = `crb_modlist_${runSuffix}`;

  const publicParentCommentId = `crb_comment_pub_${runSuffix}`;
  const authorOwnCommentId = `crb_comment_own_${runSuffix}`;
  const fmParentCommentId = `crb_comment_fm_${runSuffix}`;
  const noneParentCommentId = `crb_comment_none_${runSuffix}`;

  let prevAdminConfig: {
    password_hash: string;
    is_default_password: number;
  } | null = null;

  async function seedUser(id: string, nickname: string, token: string) {
    const nowIso = new Date().toISOString();
    const tokenHash = await sha256Hex(token);
    const expiresAt = new Date(Date.now() + 3600_000).toISOString();
    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          `${id}@example.com`,
          nickname,
          nickname.toLowerCase(),
          id,
          nowIso,
          nowIso,
        ),
      rawDb
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(tokenHash, id, expiresAt, nowIso),
    ]);
  }

  async function requestWithStats(
    reqPath: string,
    options: {
      token?: string;
      adminToken?: string;
      body?: unknown;
      rawBody?: string;
    },
  ) {
    const stats: InstrumentedStats = { roundTrips: [] };
    const instrumentedDb = createInstrumentedDb(rawDb, stats);
    const env: Bindings = {
      DB: instrumentedDb,
      ASSETS: {
        fetch: async () => new Response('Not Found', { status: 404 }),
      } as unknown as Bindings['ASSETS'],
    };

    const headers: Record<string, string> = {};
    const cookies: string[] = [];
    if (options.token) {
      cookies.push(`${USER_SESSION_COOKIE}=${options.token}`);
    }
    if (options.adminToken) {
      cookies.push(`${ADMIN_SESSION_COOKIE}=${options.adminToken}`);
    }
    if (cookies.length > 0) {
      headers.Cookie = cookies.join('; ');
    }
    if (options.body !== undefined || options.rawBody !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const bgTasks: Promise<unknown>[] = [];
    let criticalPathRoundTrips: RecordedRoundTrip[] | null = null;
    const executionCtx = {
      waitUntil(promise: Promise<unknown>) {
        if (criticalPathRoundTrips === null) {
          criticalPathRoundTrips = [...stats.roundTrips];
        }
        bgTasks.push(promise);
      },
      passThroughOnException() {},
    } as unknown as ExecutionContext;

    const res = await app.request(
      `http://localhost${reqPath}`,
      {
        method: 'POST',
        headers,
        body:
          options.rawBody !== undefined
            ? options.rawBody
            : options.body !== undefined
              ? JSON.stringify(options.body)
              : undefined,
      },
      env,
      executionCtx,
    );
    const snapshot: InstrumentedStats = {
      roundTrips: criticalPathRoundTrips ?? [...stats.roundTrips],
    };
    const json = (await res.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (bgTasks.length > 0) {
      await Promise.all(bgTasks);
    }
    return {
      status: res.status,
      json,
      stats: snapshot,
      postSessionRoundTrips: getPostSessionRoundTrips(snapshot),
    };
  }

  before(async () => {
    proxy = await getPlatformProxy<Bindings>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    rawDb = proxy.env.DB;

    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 3600_000).toISOString();
    const adminTokenHash = await sha256Hex(adminToken);

    const existingAdminConfig = await rawDb
      .prepare(
        'SELECT password_hash, is_default_password FROM admin_config WHERE id = 1',
      )
      .first<{ password_hash: string; is_default_password: number }>();
    prevAdminConfig = existingAdminConfig ?? null;

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO admin_config
           (id, password_hash, is_default_password, resend_api_key, resend_from_email, site_name, failed_attempts, locked_until, updated_at)
           VALUES (1, 'configured_hash', 0, '', 'onboarding@resend.dev', 'dev社区', 0, NULL, ?)
           ON CONFLICT(id) DO UPDATE SET password_hash = 'configured_hash', is_default_password = 0`,
        )
        .bind(nowIso),
      rawDb
        .prepare(
          `INSERT INTO admin_sessions (token_hash, expires_at, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(adminTokenHash, expiresAt, nowIso),
    ]);

    await seedUser(authorId, authorNick, authorToken);
    await seedUser(followerId, followerNick, followerToken);
    await seedUser(mentionedId, mentionedNick, mentionedToken);
    await seedUser(strangerId, strangerNick, strangerToken);
    await seedUser(targetUserId, targetNick, `tok_crb_target_${runSuffix}`);
    await seedUser(blockedUserId, blockedNick, blockedToken);
    await seedUser(
      modListBlockedUserId,
      modListBlockedNick,
      modListBlockedToken,
    );

    await rawDb.batch([
      // Public post with large content (to confirm content is never selected)
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, reply_policy, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', 'everyone', 'public', 0, 2, ?, ?)`,
        )
        .bind(publicPostId, authorId, 'A'.repeat(4000), nowIso, nowIso),
      // Followers-only + mentioned-only reply policy post
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, reply_policy, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', 'mentioned', 'followers', 0, 1, ?, ?)`,
        )
        .bind(
          followersMentionedPostId,
          authorId,
          `仅关注者可见且仅被提及可评论 @${mentionedNick}`,
          nowIso,
          nowIso,
        ),
      // Following reply policy post
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, reply_policy, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', 'following', 'public', 0, 0, ?, ?)`,
        )
        .bind(
          followingPolicyPostId,
          authorId,
          '仅作者关注可评',
          nowIso,
          nowIso,
        ),
      // None reply policy post
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, reply_policy, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', 'none', 'public', 0, 1, ?, ?)`,
        )
        .bind(nonePolicyPostId, authorId, '已关闭评论', nowIso, nowIso),
      // Feedback ticket post (with reply_policy='none' to verify official exemption)
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, reply_policy, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', 'none', 'followers', 0, 0, ?, ?)`,
        )
        .bind(ticketPostId, authorId, '@官方反馈 测试工单', nowIso, nowIso),
      rawDb
        .prepare(
          `INSERT INTO feedback_tickets (id, post_id, author_id, feedback_queue_id, content, status, status_note, updated_by_admin, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'pending', '', 0, ?, ?)`,
        )
        .bind(
          ticketId,
          ticketPostId,
          authorId,
          ticketQueueId,
          '测试工单',
          nowIso,
          nowIso,
        ),
      // Relationships:
      // followerId follows authorId (for followers visibility)
      rawDb
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(followerId, authorId, nowIso),
      // authorId follows followerId (for reply_policy='following')
      rawDb
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(authorId, followerId, nowIso),
      // mentionedId is mentioned in followersMentionedPostId
      rawDb
        .prepare(
          `INSERT INTO post_mentions (post_id, mentioned_user_id, matched_text, created_at)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(followersMentionedPostId, mentionedId, mentionedNick, nowIso),
      // Bidirectional user block between authorId and blockedUserId
      rawDb
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(authorId, blockedUserId, nowIso),
      // Moderation list block: author subscribes to modListId in 'block' mode containing modListBlockedUserId
      rawDb
        .prepare(
          `INSERT INTO moderation_lists (id, owner_id, name, description, created_at, updated_at)
           VALUES (?, ?, ?, '', ?, ?)`,
        )
        .bind(modListId, authorId, `ModList_${runSuffix}`, nowIso, nowIso),
      rawDb
        .prepare(
          `INSERT INTO moderation_list_members (list_id, member_user_id, added_at)
           VALUES (?, ?, ?)`,
        )
        .bind(modListId, modListBlockedUserId, nowIso),
      rawDb
        .prepare(
          `INSERT INTO moderation_list_subscriptions (subscriber_id, list_id, action_mode, created_at, updated_at)
           VALUES (?, ?, 'block', ?, ?)`,
        )
        .bind(authorId, modListId, nowIso, nowIso),
      // Parent comments for reply tests
      rawDb
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          publicParentCommentId,
          publicPostId,
          followerId,
          '父评论',
          nowIso,
        ),
      rawDb
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          authorOwnCommentId,
          publicPostId,
          authorId,
          '作者自己的评论',
          nowIso,
        ),
      rawDb
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          fmParentCommentId,
          followersMentionedPostId,
          authorId,
          '受限父评论',
          nowIso,
        ),
      rawDb
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          noneParentCommentId,
          nonePolicyPostId,
          authorId,
          '关闭评论区父评论',
          nowIso,
        ),
    ]);
  });

  after(async () => {
    const postIds = [
      publicPostId,
      followersMentionedPostId,
      followingPolicyPostId,
      nonePolicyPostId,
      ticketPostId,
    ];
    const userIds = [
      authorId,
      followerId,
      mentionedId,
      strangerId,
      targetUserId,
      blockedUserId,
      modListBlockedUserId,
    ];
    const postPh = postIds.map(() => '?').join(', ');
    const userPh = userIds.map(() => '?').join(', ');
    const adminTokenHash = await sha256Hex(adminToken);

    const cleanup: D1PreparedStatement[] = [
      rawDb
        .prepare(`DELETE FROM notifications WHERE post_id IN (${postPh})`)
        .bind(...postIds),
      rawDb
        .prepare(
          `DELETE FROM comment_ticket_events WHERE post_id IN (${postPh})`,
        )
        .bind(...postIds),
      rawDb
        .prepare(`DELETE FROM comment_mentions WHERE post_id IN (${postPh})`)
        .bind(...postIds),
      rawDb
        .prepare(`DELETE FROM comment_replies WHERE post_id IN (${postPh})`)
        .bind(...postIds),
      rawDb
        .prepare(`DELETE FROM comments WHERE post_id IN (${postPh})`)
        .bind(...postIds),
      rawDb
        .prepare(`DELETE FROM feedback_tickets WHERE post_id IN (${postPh})`)
        .bind(...postIds),
      rawDb
        .prepare(`DELETE FROM post_mentions WHERE post_id IN (${postPh})`)
        .bind(...postIds),
      rawDb
        .prepare(`DELETE FROM posts WHERE id IN (${postPh})`)
        .bind(...postIds),
      rawDb
        .prepare('DELETE FROM moderation_list_subscriptions WHERE list_id = ?')
        .bind(modListId),
      rawDb
        .prepare('DELETE FROM moderation_list_members WHERE list_id = ?')
        .bind(modListId),
      rawDb
        .prepare('DELETE FROM moderation_lists WHERE id = ?')
        .bind(modListId),
      rawDb
        .prepare(
          `DELETE FROM user_blocks WHERE blocker_id IN (${userPh}) OR blocked_id IN (${userPh})`,
        )
        .bind(...userIds, ...userIds),
      rawDb
        .prepare(
          `DELETE FROM user_follows WHERE follower_id IN (${userPh}) OR following_id IN (${userPh})`,
        )
        .bind(...userIds, ...userIds),
      rawDb
        .prepare(`DELETE FROM sessions WHERE user_id IN (${userPh})`)
        .bind(...userIds),
      rawDb
        .prepare('DELETE FROM admin_sessions WHERE token_hash = ?')
        .bind(adminTokenHash),
      rawDb
        .prepare(`DELETE FROM users WHERE id IN (${userPh})`)
        .bind(...userIds),
    ];

    if (prevAdminConfig !== null) {
      cleanup.push(
        rawDb
          .prepare(
            'UPDATE admin_config SET password_hash = ?, is_default_password = ? WHERE id = 1',
          )
          .bind(
            prevAdminConfig.password_hash,
            prevAdminConfig.is_default_password,
          ),
      );
    }

    await rawDb.batch(cleanup);
    await proxy.dispose();
  });

  it('POST /api/posts/:id/comments uses <= 2 post-session D1 round-trips for author and never selects posts.content', async () => {
    const res = await requestWithStats(`/api/posts/${publicPostId}/comments`, {
      token: authorToken,
      body: { content: `作者评论 @${targetNick}` },
    });

    assert.equal(res.status, 201);
    assert.ok(
      res.postSessionRoundTrips.length <= 2,
      `Expected <= 2 post-session round-trips for author, got ${res.postSessionRoundTrips.length}: ${JSON.stringify(res.postSessionRoundTrips)}`,
    );

    const allPostSelects = res.postSessionRoundTrips
      .flatMap((rt) => rt.sqls)
      .filter((sql) => /SELECT[\s\S]*FROM\s+posts\b/i.test(sql));
    assert.ok(allPostSelects.length >= 1);
    for (const sql of allPostSelects) {
      assert.equal(
        /\bcontent\b/i.test(sql),
        false,
        `posts query must not select unused content column: ${sql}`,
      );
    }

    const comment = res.json?.comment as {
      mentions: Array<{ userId: string }>;
    };
    assert.equal(comment.mentions.length, 1);
    assert.equal(comment.mentions[0].userId, targetUserId);
  });

  it('POST /api/posts/:id/comments uses <= 2 post-session D1 round-trips for official-exempt feedback ticket transition', async () => {
    const res = await requestWithStats(`/api/posts/${ticketPostId}/comments`, {
      adminToken,
      body: {
        content: `官方已确认 @${targetNick}`,
        ticketStatus: 'confirmed',
        asOfficial: true,
      },
    });

    assert.equal(res.status, 201);
    assert.ok(
      res.postSessionRoundTrips.length <= 2,
      `Expected <= 2 post-session round-trips for official ticket transition, got ${res.postSessionRoundTrips.length}: ${JSON.stringify(res.postSessionRoundTrips)}`,
    );

    const comment = res.json?.comment as {
      author: { id: string; isOfficial: boolean };
      mentions: Array<{ userId: string }>;
    };
    assert.equal(comment.author.id, OFFICIAL_FEEDBACK_USER_ID);
    assert.equal(comment.author.isOfficial, true);
    assert.equal(comment.mentions[0]?.userId, targetUserId);
    const ticket = res.json?.feedbackTicket as { status: string };
    assert.equal(ticket.status, 'confirmed');
  });

  it('POST /api/posts/:id/comments uses <= 3 post-session D1 round-trips for non-author with mentions', async () => {
    const res = await requestWithStats(`/api/posts/${publicPostId}/comments`, {
      token: followerToken,
      body: { content: `普通用户评论 @${targetNick}` },
    });

    assert.equal(res.status, 201);
    assert.ok(
      res.postSessionRoundTrips.length <= 3,
      `Expected <= 3 post-session round-trips for non-author, got ${res.postSessionRoundTrips.length}: ${JSON.stringify(res.postSessionRoundTrips)}`,
    );
    const comment = res.json?.comment as {
      mentions: Array<{ userId: string }>;
    };
    assert.equal(comment.mentions[0]?.userId, targetUserId);
  });

  it('POST /api/posts/:id/comments/:commentId/replies uses <= 3 post-session round-trips with replyToUserId + @mentions, and <= 2 for author self-comment', async () => {
    const fullRes = await requestWithStats(
      `/api/posts/${publicPostId}/comments/${publicParentCommentId}/replies`,
      {
        token: strangerToken,
        body: {
          content: `楼中楼回复 @${mentionedNick}`,
          replyToUserId: targetUserId,
        },
      },
    );

    assert.equal(fullRes.status, 201);
    assert.ok(
      fullRes.postSessionRoundTrips.length <= 3,
      `Expected <= 3 post-session round-trips for reply, got ${fullRes.postSessionRoundTrips.length}: ${JSON.stringify(fullRes.postSessionRoundTrips)}`,
    );
    const reply = fullRes.json?.reply as {
      replyToUser: { id: string; nickname: string } | null;
      mentions: Array<{ userId: string }>;
    };
    assert.deepEqual(reply.replyToUser, {
      id: targetUserId,
      nickname: targetNick,
    });
    assert.equal(reply.mentions[0]?.userId, mentionedId);

    const authorSelfRes = await requestWithStats(
      `/api/posts/${publicPostId}/comments/${authorOwnCommentId}/replies`,
      {
        token: authorToken,
        body: { content: `作者自评补充 @${targetNick}` },
      },
    );
    assert.equal(authorSelfRes.status, 201);
    assert.ok(
      authorSelfRes.postSessionRoundTrips.length <= 2,
      `Expected <= 2 post-session round-trips for author replying to own comment, got ${authorSelfRes.postSessionRoundTrips.length}`,
    );
  });

  it('deduplicates post_mentions in Phase 2 when visibility=followers and reply_policy=mentioned', async () => {
    // 1. Mentioned viewer (not following) succeeds on both comment and reply with only 1 post_mentions query
    const mentionedComment = await requestWithStats(
      `/api/posts/${followersMentionedPostId}/comments`,
      {
        token: mentionedToken,
        body: { content: '被提及用户发表评论' },
      },
    );
    assert.equal(mentionedComment.status, 201);
    assert.ok(mentionedComment.postSessionRoundTrips.length <= 3);
    const commentMentionQueries = mentionedComment.postSessionRoundTrips
      .flatMap((rt) => rt.sqls)
      .filter((sql) => sql.toLowerCase().includes('from post_mentions'));
    assert.equal(
      commentMentionQueries.length,
      1,
      `Expected exactly 1 post_mentions query, got ${commentMentionQueries.length}`,
    );

    const mentionedReply = await requestWithStats(
      `/api/posts/${followersMentionedPostId}/comments/${fmParentCommentId}/replies`,
      {
        token: mentionedToken,
        body: { content: '被提及用户楼中楼回复' },
      },
    );
    assert.equal(mentionedReply.status, 201);
    assert.ok(mentionedReply.postSessionRoundTrips.length <= 3);
    const replyMentionQueries = mentionedReply.postSessionRoundTrips
      .flatMap((rt) => rt.sqls)
      .filter((sql) => sql.toLowerCase().includes('from post_mentions'));
    assert.equal(
      replyMentionQueries.length,
      1,
      `Expected exactly 1 post_mentions query in reply, got ${replyMentionQueries.length}`,
    );

    // 2. Follower (not mentioned) passes visibility check but is rejected with 403 policy_mentioned
    const followerComment = await requestWithStats(
      `/api/posts/${followersMentionedPostId}/comments`,
      {
        token: followerToken,
        body: { content: '仅关注但未被提及' },
      },
    );
    assert.equal(followerComment.status, 403);
    assert.equal(followerComment.json?.error, REPLY_POLICY_MENTIONED_REASON);
    const followerMentionQueries = followerComment.postSessionRoundTrips
      .flatMap((rt) => rt.sqls)
      .filter((sql) => sql.toLowerCase().includes('from post_mentions'));
    assert.equal(followerMentionQueries.length, 1);

    // 3. Stranger (neither follower nor mentioned) is rejected with 404
    const strangerComment = await requestWithStats(
      `/api/posts/${followersMentionedPostId}/comments`,
      {
        token: strangerToken,
        body: { content: '陌生人尝试评论' },
      },
    );
    assert.equal(strangerComment.status, 404);
    assert.equal(strangerComment.json?.error, '帖子不存在');

    const strangerReply = await requestWithStats(
      `/api/posts/${followersMentionedPostId}/comments/${fmParentCommentId}/replies`,
      {
        token: strangerToken,
        body: { content: '陌生人尝试回复' },
      },
    );
    assert.equal(strangerReply.status, 404);
    assert.equal(strangerReply.json?.error, '帖子或评论不存在');
  });

  it('enforces following, none, bidirectional block, and moderation-list block boundaries', async () => {
    // following policy
    const strangerFollowingRes = await requestWithStats(
      `/api/posts/${followingPolicyPostId}/comments`,
      {
        token: strangerToken,
        body: { content: '未被作者关注' },
      },
    );
    assert.equal(strangerFollowingRes.status, 403);
    assert.equal(
      strangerFollowingRes.json?.error,
      REPLY_POLICY_FOLLOWING_REASON,
    );

    const allowedFollowingRes = await requestWithStats(
      `/api/posts/${followingPolicyPostId}/comments`,
      {
        token: followerToken,
        body: { content: '作者已关注我' },
      },
    );
    assert.equal(allowedFollowingRes.status, 201);

    // none policy
    const noneBlockedRes = await requestWithStats(
      `/api/posts/${nonePolicyPostId}/comments`,
      {
        token: followerToken,
        body: { content: '尝试评论已关闭动态' },
      },
    );
    assert.equal(noneBlockedRes.status, 403);
    assert.equal(noneBlockedRes.json?.error, REPLY_POLICY_NONE_REASON);

    // bidirectional user_blocks
    const userBlockComment = await requestWithStats(
      `/api/posts/${publicPostId}/comments`,
      {
        token: blockedToken,
        body: { content: '被拉黑用户评论' },
      },
    );
    assert.equal(userBlockComment.status, 403);
    assert.equal(
      userBlockComment.json?.error,
      '由于隐私或安全限制，暂时无法评论该动态',
    );

    const userBlockReply = await requestWithStats(
      `/api/posts/${publicPostId}/comments/${publicParentCommentId}/replies`,
      {
        token: blockedToken,
        body: { content: '被拉黑用户回复' },
      },
    );
    assert.equal(userBlockReply.status, 403);
    assert.equal(
      userBlockReply.json?.error,
      '由于隐私或安全限制，暂时无法回复该评论',
    );

    // moderation list block subscription
    const modListBlockComment = await requestWithStats(
      `/api/posts/${publicPostId}/comments`,
      {
        token: modListBlockedToken,
        body: { content: '审核列表拉黑用户评论' },
      },
    );
    assert.equal(modListBlockComment.status, 403);
    assert.equal(
      modListBlockComment.json?.error,
      '由于隐私或安全限制，暂时无法评论该动态',
    );

    // target user block on replyToUserId
    const targetBlockReply = await requestWithStats(
      `/api/posts/${publicPostId}/comments/${publicParentCommentId}/replies`,
      {
        token: authorToken,
        body: {
          content: '回复已被拉黑的目标用户',
          replyToUserId: blockedUserId,
        },
      },
    );
    assert.equal(targetBlockReply.status, 403);
    assert.equal(
      targetBlockReply.json?.error,
      '由于隐私或安全限制，暂时无法回复该用户',
    );
  });

  it('preserves exact error status precedence and skips @mention queries on invalid body/content', async () => {
    // Reply: missing post/comment (404) takes precedence over invalid JSON (400)
    const missingWithBadBody = await requestWithStats(
      `/api/posts/${publicPostId}/comments/nonexistent_comment_${runSuffix}/replies`,
      {
        token: followerToken,
        rawBody: '{not valid json',
      },
    );
    assert.equal(missingWithBadBody.status, 404);
    assert.equal(missingWithBadBody.json?.error, '帖子或评论不存在');

    // Reply: followers visibility 404 takes precedence over invalid JSON (400)
    const hiddenWithBadBody = await requestWithStats(
      `/api/posts/${followersMentionedPostId}/comments/${fmParentCommentId}/replies`,
      {
        token: strangerToken,
        rawBody: '{not valid json',
      },
    );
    assert.equal(hiddenWithBadBody.status, 404);
    assert.equal(hiddenWithBadBody.json?.error, '帖子或评论不存在');

    // Reply: reply_policy 403 takes precedence over invalid JSON (400)
    const forbiddenWithBadBody = await requestWithStats(
      `/api/posts/${nonePolicyPostId}/comments/${noneParentCommentId}/replies`,
      {
        token: followerToken,
        rawBody: '{not valid json',
      },
    );
    assert.equal(forbiddenWithBadBody.status, 403);
    assert.equal(forbiddenWithBadBody.json?.error, REPLY_POLICY_NONE_REASON);

    // Reply: valid permissions + oversized content with @mention returns 400 and runs NO mention queries
    const oversizedReply = await requestWithStats(
      `/api/posts/${publicPostId}/comments/${publicParentCommentId}/replies`,
      {
        token: followerToken,
        body: {
          content: `@${targetNick} ${'x'.repeat(1001)}`,
          replyToUserId: targetUserId,
        },
      },
    );
    assert.equal(oversizedReply.status, 400);
    assert.equal(
      oversizedReply.json?.error,
      '回复内容长度需在 1 到 1000 个字符之间',
    );
    const replyMentionLookups = oversizedReply.postSessionRoundTrips
      .flatMap((rt) => rt.sqls)
      .filter((sql) => sql.toLowerCase().includes('nickname_lower'));
    assert.equal(
      replyMentionLookups.length,
      0,
      'Must not run @mention lookups for oversized reply content',
    );

    // Reply: nonexistent replyToUserId returns 404
    const missingTargetReply = await requestWithStats(
      `/api/posts/${publicPostId}/comments/${publicParentCommentId}/replies`,
      {
        token: followerToken,
        body: {
          content: '正常回复内容',
          replyToUserId: `nonexistent_user_${runSuffix}`,
        },
      },
    );
    assert.equal(missingTargetReply.status, 404);
    assert.equal(missingTargetReply.json?.error, '被回复的用户不存在');

    // Comment: followers visibility 404 takes precedence over empty content 400, and runs NO mention queries
    const hiddenEmptyComment = await requestWithStats(
      `/api/posts/${followersMentionedPostId}/comments`,
      {
        token: strangerToken,
        body: { content: '' },
      },
    );
    assert.equal(hiddenEmptyComment.status, 404);
    assert.equal(hiddenEmptyComment.json?.error, '帖子不存在');

    // Comment: oversized content with @mention returns 400 and runs NO mention queries
    const oversizedComment = await requestWithStats(
      `/api/posts/${publicPostId}/comments`,
      {
        token: followerToken,
        body: { content: `@${targetNick} ${'y'.repeat(1001)}` },
      },
    );
    assert.equal(oversizedComment.status, 400);
    assert.equal(
      oversizedComment.json?.error,
      '评论内容长度需在 1 到 1000 个字符之间',
    );
    const commentMentionLookups = oversizedComment.postSessionRoundTrips
      .flatMap((rt) => rt.sqls)
      .filter((sql) => sql.toLowerCase().includes('nickname_lower'));
    assert.equal(
      commentMentionLookups.length,
      0,
      'Must not run @mention lookups for oversized comment content',
    );
  });
});
