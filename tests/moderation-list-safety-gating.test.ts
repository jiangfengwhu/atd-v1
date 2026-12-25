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
  buildNotificationsUnreadByTypeQuery,
  getNotificationsUnreadByType,
} from '../src/lib/notifications';
import { OFFICIAL_FEEDBACK_USER_ID } from '../src/lib/official';
import { fanOutNewPostNotifications } from '../src/lib/post-subscriptions';
import {
  buildAuthorVisibilityFilter,
  buildBidirectionalBlockFilter,
  buildModerationListGateStatement,
  buildNotificationRecipientSafetyFilter,
  buildNotificationVisibilityFilter,
  DISABLED_MODERATION_LIST_GATE,
  getModerationListSafetyGate,
  type ModerationListSafetyGate,
} from '../src/lib/safety';
import { moderationListRoutes } from '../src/routes/moderation-lists';
import { notificationRoutes } from '../src/routes/notifications';
import { postRoutes } from '../src/routes/posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

interface CapturedQuery {
  sql: string;
  params: unknown[];
}

interface QueryTrace {
  roundTrips: number;
  queries: CapturedQuery[];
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
            trace.roundTrips += 1;
            trace.queries.push({ sql, params });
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
          trace.roundTrips += 1;
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
              __params?: unknown[];
            };
            trace.queries.push({
              sql: wrapped.__sql ?? '',
              params: wrapped.__params ?? [],
            });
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
  app.route('/api/moderation-lists', moderationListRoutes);
  app.route('/api/posts', postRoutes);
  app.route('/api/notifications', notificationRoutes);
  app.route('/api/users', userRoutes);
  return app;
}

async function seedUserWithSession(
  db: D1Database,
  id: string,
  nickname: string,
): Promise<string> {
  const now = new Date().toISOString();
  const email = `${id}@test.local`;
  const token = `tok_${id}_${crypto.randomUUID()}`;
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + 86400 * 1000).toISOString();

  await db.batch([
    db
      .prepare(
        `INSERT OR REPLACE INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, email, nickname, id, now, now),
    db
      .prepare(
        `INSERT OR REPLACE INTO sessions (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(`sess_${id}_${crypto.randomUUID()}`, id, tokenHash, expiresAt, now),
  ]);

  return `${USER_SESSION_COOKIE}=${token}`;
}

async function explainDetails(
  db: D1Database,
  sql: string,
  params: unknown[],
): Promise<string[]> {
  const res = await db
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .bind(...params)
    .all<{ detail: string }>();
  return (res.results ?? []).map((r) => r.detail);
}

describe('Moderation list safety gating — unit tests for 4 filter builders', () => {
  const nowIso = '2026-12-25T12:00:00.000Z';

  it('defaults conservatively to both moderation list directions when gate is omitted', () => {
    const author = buildAuthorVisibilityFilter('p.author_id', 'u1', nowIso);
    assert.equal(author.clauses.length, 5);
    assert.equal(author.params.length, 8);
    assert.ok(author.clauses[3].includes('mls.subscriber_id = ?'));
    assert.ok(author.clauses[4].includes('mlm.member_user_id = ?'));

    const block = buildBidirectionalBlockFilter('u.id', 'u1');
    assert.equal(block.clauses.length, 4);
    assert.equal(block.params.length, 6);
    assert.ok(block.clauses[2].includes('mls.subscriber_id = ?'));
    assert.ok(block.clauses[3].includes('mlm.member_user_id = ?'));

    const recipient = buildNotificationRecipientSafetyFilter(
      'uf.follower_id',
      'u1',
      nowIso,
    );
    assert.equal(recipient.clauses.length, 5);
    assert.equal(recipient.params.length, 8);
    assert.ok(recipient.clauses[3].includes('mlm.member_user_id = ?'));
    assert.ok(recipient.clauses[4].includes('mls.subscriber_id = ?'));

    const notif = buildNotificationVisibilityFilter('n.actor_id', 'u1', nowIso);
    assert.equal(notif.clauses.length, 5);
    assert.equal(notif.params.length, 8);
    assert.ok(notif.clauses[3].includes('mls.subscriber_id = ?'));
    assert.ok(notif.clauses[4].includes('mlm.member_user_id = ?'));
  });

  it('omits all moderation list subqueries when gate is fully disabled', () => {
    const gate = DISABLED_MODERATION_LIST_GATE;

    const author = buildAuthorVisibilityFilter(
      'p.author_id',
      'u1',
      nowIso,
      gate,
    );
    assert.equal(author.clauses.length, 3);
    assert.equal(author.params.length, 4);
    assert.ok(!author.clauses.join(' ').includes('moderation_list_'));
    assert.ok(!author.clauses.join(' ').includes('official_accounts'));

    const block = buildBidirectionalBlockFilter('u.id', 'u1', gate);
    assert.equal(block.clauses.length, 2);
    assert.equal(block.params.length, 2);
    assert.ok(!block.clauses.join(' ').includes('moderation_list_'));

    const recipient = buildNotificationRecipientSafetyFilter(
      'uf.follower_id',
      'u1',
      nowIso,
      gate,
    );
    assert.equal(recipient.clauses.length, 3);
    assert.equal(recipient.params.length, 4);
    assert.ok(!recipient.clauses.join(' ').includes('moderation_list_'));

    const notif = buildNotificationVisibilityFilter(
      'n.actor_id',
      'u1',
      nowIso,
      gate,
    );
    assert.equal(notif.clauses.length, 3);
    assert.equal(notif.params.length, 4);
    assert.ok(!notif.clauses.join(' ').includes('moderation_list_'));
  });

  it('prunes by direction for mute-only subscriber, block subscriber, inbound member, and official account', () => {
    const muteOnlySubGate: ModerationListSafetyGate = {
      hasModerationListSubscriptions: true,
      hasBlockModerationListSubscriptions: false,
      isModerationListMember: false,
      isOfficialAccount: false,
    };
    // Mute-only subscriber: author & notification filters need outbound only; block-only filters need neither
    const authorMuteOnly = buildAuthorVisibilityFilter(
      'p.author_id',
      'u1',
      nowIso,
      muteOnlySubGate,
    );
    assert.equal(authorMuteOnly.clauses.length, 4);
    assert.ok(authorMuteOnly.clauses[3].includes('mls.subscriber_id = ?'));

    const blockMuteOnly = buildBidirectionalBlockFilter(
      'u.id',
      'u1',
      muteOnlySubGate,
    );
    assert.equal(blockMuteOnly.clauses.length, 2);

    const recipientMuteOnly = buildNotificationRecipientSafetyFilter(
      'uf.follower_id',
      'u1',
      nowIso,
      muteOnlySubGate,
    );
    assert.equal(recipientMuteOnly.clauses.length, 3);

    const notifMuteOnly = buildNotificationVisibilityFilter(
      'n.actor_id',
      'u1',
      nowIso,
      muteOnlySubGate,
    );
    assert.equal(notifMuteOnly.clauses.length, 4);
    assert.ok(notifMuteOnly.clauses[3].includes('mls.subscriber_id = ?'));

    // Inbound-only member (not official)
    const inboundMemberGate: ModerationListSafetyGate = {
      hasModerationListSubscriptions: false,
      hasBlockModerationListSubscriptions: false,
      isModerationListMember: true,
      isOfficialAccount: false,
    };
    const authorInbound = buildAuthorVisibilityFilter(
      'p.author_id',
      'u1',
      nowIso,
      inboundMemberGate,
    );
    assert.equal(authorInbound.clauses.length, 4);
    assert.ok(authorInbound.clauses[3].includes('mlm.member_user_id = ?'));

    const blockInbound = buildBidirectionalBlockFilter(
      'u.id',
      'u1',
      inboundMemberGate,
    );
    assert.equal(blockInbound.clauses.length, 3);
    assert.ok(blockInbound.clauses[2].includes('mlm.member_user_id = ?'));

    const recipientInbound = buildNotificationRecipientSafetyFilter(
      'uf.follower_id',
      'u1',
      nowIso,
      inboundMemberGate,
    );
    assert.equal(recipientInbound.clauses.length, 4);
    assert.ok(recipientInbound.clauses[3].includes('mlm.member_user_id = ?'));

    // Official account who is in a moderation list: exempt from inbound block-only,
    // NOT exempt from recipient mute-mode check in buildNotificationRecipientSafetyFilter
    const officialMemberGate: ModerationListSafetyGate = {
      hasModerationListSubscriptions: false,
      hasBlockModerationListSubscriptions: false,
      isModerationListMember: true,
      isOfficialAccount: true,
    };
    assert.equal(
      buildAuthorVisibilityFilter(
        'p.author_id',
        'u1',
        nowIso,
        officialMemberGate,
      ).clauses.length,
      3,
    );
    assert.equal(
      buildBidirectionalBlockFilter('u.id', 'u1', officialMemberGate).clauses
        .length,
      2,
    );
    assert.equal(
      buildNotificationVisibilityFilter(
        'n.actor_id',
        'u1',
        nowIso,
        officialMemberGate,
      ).clauses.length,
      3,
    );
    const officialRecipient = buildNotificationRecipientSafetyFilter(
      'uf.follower_id',
      'u1',
      nowIso,
      officialMemberGate,
    );
    assert.equal(officialRecipient.clauses.length, 4);
    assert.ok(
      officialRecipient.clauses[3].includes("mls.action_mode = 'mute'"),
    );
  });
});

describe('Moderation list safety gating — EXPLAIN QUERY PLAN & integration', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy>>;
  let db: D1Database;
  let env: AppEnv['Bindings'];
  const app = createTestApp();
  const prefix = `mlg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  let cleanUserId: string;
  let cleanUserCookie: string;
  let curatorId: string;
  let curatorCookie: string;
  let subscriberId: string;
  let subscriberCookie: string;
  let spammerId: string;
  let spammerCookie: string;
  let officialCookie: string;

  before(async () => {
    proxy = await getPlatformProxy({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    const proxyEnv = proxy.env as unknown as AppEnv['Bindings'];
    db = proxyEnv.DB;
    env = proxyEnv;

    cleanUserId = `${prefix}_clean`;
    curatorId = `${prefix}_curator`;
    subscriberId = `${prefix}_sub`;
    spammerId = `${prefix}_spam`;

    cleanUserCookie = await seedUserWithSession(db, cleanUserId, '零订阅用户');
    curatorCookie = await seedUserWithSession(db, curatorId, '名单维护者');
    subscriberCookie = await seedUserWithSession(
      db,
      subscriberId,
      '名单订阅者',
    );
    spammerCookie = await seedUserWithSession(db, spammerId, '名单成员');

    // Give OFFICIAL_FEEDBACK_USER_ID a session cookie for testing official-account gating
    const now = new Date().toISOString();
    const officialToken = `tok_official_${prefix}_${crypto.randomUUID()}`;
    const officialTokenHash = await sha256Hex(officialToken);
    const expiresAt = new Date(Date.now() + 86400 * 1000).toISOString();
    await db
      .prepare(
        `INSERT OR REPLACE INTO sessions (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(
        `sess_off_${prefix}`,
        OFFICIAL_FEEDBACK_USER_ID,
        officialTokenHash,
        expiresAt,
        now,
      )
      .run();
    officialCookie = `${USER_SESSION_COOKIE}=${officialToken}`;
  });

  after(async () => {
    if (proxy) {
      await proxy.dispose();
    }
  });

  async function req(
    urlPath: string,
    options?: {
      method?: string;
      cookie?: string;
      body?: unknown;
      overrideEnv?: AppEnv['Bindings'];
    },
  ) {
    const headers: Record<string, string> = {};
    if (options?.cookie) headers.Cookie = options.cookie;
    if (options?.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const request = new Request(`http://127.0.0.1${urlPath}`, {
      method: options?.method ?? 'GET',
      headers,
      body:
        options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    return await app.fetch(request, options?.overrideEnv ?? env);
  }

  it('EXPLAIN QUERY PLAN confirms gate-closed queries eliminate all moderation_list and official_accounts subqueries and precheck hits covering indexes', async () => {
    const nowIso = new Date().toISOString();

    // 1. Standalone precheck statement hits covering indexes
    const gateRow = await buildModerationListGateStatement(
      db,
      cleanUserId,
    ).first<{
      has_moderation_list_subscriptions?: number;
      has_block_moderation_list_subscriptions?: number;
      is_moderation_list_member?: number;
      is_official_account?: number;
    }>();
    assert.equal(Boolean(gateRow?.has_moderation_list_subscriptions), false);
    assert.equal(
      Boolean(gateRow?.has_block_moderation_list_subscriptions),
      false,
    );
    assert.equal(Boolean(gateRow?.is_moderation_list_member), false);
    assert.equal(Boolean(gateRow?.is_official_account), false);

    const precheckPlan = await explainDetails(
      db,
      `SELECT
         EXISTS (
           SELECT 1 FROM moderation_list_subscriptions mls WHERE mls.subscriber_id = ?
         ) AS has_moderation_list_subscriptions,
         EXISTS (
           SELECT 1 FROM moderation_list_subscriptions mls WHERE mls.subscriber_id = ? AND mls.action_mode = 'block'
         ) AS has_block_moderation_list_subscriptions,
         EXISTS (
           SELECT 1 FROM moderation_list_members mlm WHERE mlm.member_user_id = ?
         ) AS is_moderation_list_member,
         EXISTS (
           SELECT 1 FROM official_accounts oa WHERE oa.user_id = ?
         ) AS is_official_account`,
      [cleanUserId, cleanUserId, cleanUserId, cleanUserId],
    );
    const precheckText = precheckPlan.join('\n');
    assert.ok(
      precheckText.includes('idx_moderation_list_subscriptions_sub_mode_list'),
      `Expected covering index on moderation_list_subscriptions, got:\n${precheckText}`,
    );
    assert.ok(
      precheckText.includes('idx_moderation_list_members_member_list'),
      `Expected covering index on moderation_list_members, got:\n${precheckText}`,
    );

    // 2. Posts feed query: closed vs outbound-only vs inbound-only vs fully open
    const buildFeedPlan = async (gate?: ModerationListSafetyGate) => {
      const safety = buildAuthorVisibilityFilter(
        'p.author_id',
        cleanUserId,
        nowIso,
        gate,
      );
      const sql = `SELECT p.id FROM posts p WHERE p.visibility = 'public' AND p.parent_post_id IS NULL AND ${safety.clauses.join(' AND ')} ORDER BY p.created_at DESC LIMIT 20`;
      return explainDetails(db, sql, safety.params);
    };

    const closedFeedPlan = await buildFeedPlan(DISABLED_MODERATION_LIST_GATE);
    const closedFeedText = closedFeedPlan.join('\n');
    assert.ok(
      !closedFeedText.includes('moderation_list_subscriptions'),
      `Gate-closed feed plan should not scan moderation_list_subscriptions:\n${closedFeedText}`,
    );
    assert.ok(
      !closedFeedText.includes('moderation_list_members'),
      `Gate-closed feed plan should not scan moderation_list_members:\n${closedFeedText}`,
    );
    assert.ok(
      !closedFeedText.includes('official_accounts'),
      `Gate-closed feed plan should not scan official_accounts:\n${closedFeedText}`,
    );

    const outboundOnlyFeedPlan = await buildFeedPlan({
      hasModerationListSubscriptions: true,
      hasBlockModerationListSubscriptions: false,
      isModerationListMember: false,
      isOfficialAccount: false,
    });
    const outboundOnlyModCount = outboundOnlyFeedPlan.filter((d) =>
      d.includes('moderation_list_subscriptions'),
    ).length;
    assert.equal(outboundOnlyModCount, 1);

    const openFeedPlan = await buildFeedPlan(undefined);
    const openFeedModCount = openFeedPlan.filter((d) =>
      d.includes('moderation_list_subscriptions'),
    ).length;
    assert.equal(openFeedModCount, 2);

    // 3. Notifications unread-by-type query: closed vs open
    const closedUnread = buildNotificationsUnreadByTypeQuery(cleanUserId, {
      nowIso,
      hasMutedWordRules: false,
      hasMutedThreads: false,
      moderationListGate: DISABLED_MODERATION_LIST_GATE,
    });
    const closedUnreadPlan = await explainDetails(
      db,
      closedUnread.sql,
      closedUnread.params,
    );
    const closedUnreadText = closedUnreadPlan.join('\n');
    assert.ok(
      !closedUnreadText.includes('moderation_list_subscriptions'),
      `Gate-closed unread plan should not scan moderation_list_subscriptions:\n${closedUnreadText}`,
    );
    assert.ok(
      !closedUnreadText.includes('moderation_list_members'),
      `Gate-closed unread plan should not scan moderation_list_members:\n${closedUnreadText}`,
    );
    assert.ok(
      !closedUnreadText.includes('official_accounts'),
      `Gate-closed unread plan should not scan official_accounts:\n${closedUnreadText}`,
    );

    const openUnread = buildNotificationsUnreadByTypeQuery(cleanUserId, {
      nowIso,
      hasMutedWordRules: false,
      hasMutedThreads: false,
    });
    const openUnreadPlan = await explainDetails(
      db,
      openUnread.sql,
      openUnread.params,
    );
    const openUnreadModCount = openUnreadPlan.filter((d) =>
      d.includes('moderation_list_subscriptions'),
    ).length;
    assert.equal(openUnreadModCount, 2);

    // Confirm standalone helper returns expected booleans for clean user & official account
    const cleanGate = await getModerationListSafetyGate(db, cleanUserId);
    assert.deepEqual(cleanGate, {
      hasModerationListSubscriptions: false,
      hasBlockModerationListSubscriptions: false,
      isModerationListMember: false,
      isOfficialAccount: false,
    });

    const officialGate = await getModerationListSafetyGate(
      db,
      OFFICIAL_FEEDBACK_USER_ID,
    );
    assert.equal(officialGate.isOfficialAccount, true);
  });

  it('prunes moderation list subqueries on real HTTP read paths for zero-subscription non-member users without extra D1 round-trips', async () => {
    const now = new Date().toISOString();
    const postId = `${prefix}_post_clean`;
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', ?, ?)`,
      )
      .bind(postId, curatorId, `Clean feed test ${prefix}`, now, now)
      .run();

    await db
      .prepare(
        `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, created_at)
         VALUES (?, ?, ?, 'like', ?, '赞了你的帖子', 0, ?)`,
      )
      .bind(`${prefix}_notif_clean`, cleanUserId, curatorId, postId, now)
      .run();

    // 1. GET /api/posts
    const feedTrace: QueryTrace = { roundTrips: 0, queries: [] };
    const feedRes = await req('/api/posts?limit=10', {
      cookie: cleanUserCookie,
      overrideEnv: { ...env, DB: createTracingD1(db, feedTrace) },
    });
    assert.equal(feedRes.status, 200);
    const feedMainQueries = feedTrace.queries.filter(
      (q) =>
        /\bFROM\s+posts\b/i.test(q.sql) && !/\bFROM\s+sessions\b/i.test(q.sql),
    );
    assert.ok(feedMainQueries.length > 0);
    for (const q of feedMainQueries) {
      assert.ok(
        !q.sql.includes('moderation_list_subscriptions'),
        `Zero-sub feed query should omit moderation_list_subscriptions:\n${q.sql}`,
      );
    }

    // 2. GET /api/notifications/unread-count (<= 2 round trips, 0 moderation_list clauses in unread query)
    const unreadTrace: QueryTrace = { roundTrips: 0, queries: [] };
    const unreadRes = await req('/api/notifications/unread-count', {
      cookie: cleanUserCookie,
      overrideEnv: { ...env, DB: createTracingD1(db, unreadTrace) },
    });
    assert.equal(unreadRes.status, 200);
    assert.ok(
      unreadTrace.roundTrips <= 2,
      `Expected <= 2 round trips for /unread-count, got ${unreadTrace.roundTrips}`,
    );
    const unreadQueries = unreadTrace.queries.filter(
      (q) =>
        /\bFROM\s+notifications\b/i.test(q.sql) &&
        !/\bFROM\s+sessions\b/i.test(q.sql),
    );
    assert.ok(unreadQueries.length > 0);
    for (const q of unreadQueries) {
      assert.ok(
        !q.sql.includes('moderation_list_subscriptions'),
        `Zero-sub unread query should omit moderation_list_subscriptions:\n${q.sql}`,
      );
    }

    // 3. GET /api/users/me/post-subscriptions (<= 2 round trips, 0 moderation_list clauses)
    const subTrace: QueryTrace = { roundTrips: 0, queries: [] };
    const subRes = await req('/api/users/me/post-subscriptions', {
      cookie: cleanUserCookie,
      overrideEnv: { ...env, DB: createTracingD1(db, subTrace) },
    });
    assert.equal(subRes.status, 200);
    assert.equal(subTrace.roundTrips, 2);
    const followQueries = subTrace.queries.filter((q) =>
      /\bFROM\s+user_follows\b/i.test(q.sql),
    );
    assert.ok(followQueries.length > 0);
    for (const q of followQueries) {
      assert.ok(
        !q.sql.includes('moderation_list_subscriptions'),
        `Zero-sub post-subscriptions query should omit moderation_list_subscriptions:\n${q.sql}`,
      );
    }
  });

  it('preserves exact visibility and real-time reactivity across mute/block lists, members, official accounts, and fan-out', async () => {
    const now = new Date().toISOString();

    // Curator creates a moderation list and adds spammerId and OFFICIAL_FEEDBACK_USER_ID
    const createRes = await req('/api/moderation-lists', {
      method: 'POST',
      cookie: curatorCookie,
      body: {
        name: `门控测试名单_${prefix}`,
        description: '测试双向门控与官方豁免',
        recommendedMode: 'mute',
      },
    });
    assert.equal(createRes.status, 201);
    const { list } = (await createRes.json()) as { list: { id: string } };
    const listId = list.id;

    const addSpamRes = await req(`/api/moderation-lists/${listId}/members`, {
      method: 'POST',
      cookie: curatorCookie,
      body: { userId: spammerId },
    });
    assert.equal(addSpamRes.status, 201);

    const addOfficialRes = await req(
      `/api/moderation-lists/${listId}/members`,
      {
        method: 'POST',
        cookie: curatorCookie,
        body: { userId: OFFICIAL_FEEDBACK_USER_ID },
      },
    );
    assert.equal(addOfficialRes.status, 201);

    // Seed posts by spammer, subscriber, and official account
    const spamPostId = `${prefix}_spam_post`;
    const subPostId = `${prefix}_sub_post`;
    const offPostId = `${prefix}_off_post`;
    await db.batch([
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', ?, ?)`,
        )
        .bind(spamPostId, spammerId, `Spammer post ${prefix}`, now, now),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', ?, ?)`,
        )
        .bind(subPostId, subscriberId, `Subscriber post ${prefix}`, now, now),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', ?, ?)`,
        )
        .bind(
          offPostId,
          OFFICIAL_FEEDBACK_USER_ID,
          `Official post ${prefix}`,
          now,
          now,
        ),
    ]);

    // Seed notifications to subscriber from spammer and official account
    await db.batch([
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'like', ?, 'spam like', 0, ?)`,
        )
        .bind(`${prefix}_n_spam`, subscriberId, spammerId, subPostId, now),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'like', ?, 'official like', 0, ?)`,
        )
        .bind(
          `${prefix}_n_off`,
          subscriberId,
          OFFICIAL_FEEDBACK_USER_ID,
          subPostId,
          now,
        ),
    ]);

    // Before subscribing: subscriber sees both spammer & official notifications
    const beforeUnread = await getNotificationsUnreadByType(db, subscriberId, {
      nowIso: now,
    });
    assert.equal(beforeUnread.like, 2);

    // 1. Subscribe in MUTE mode -> hides both spammer AND official posts/notifications (mute applies to official)
    const subMuteRes = await req(
      `/api/moderation-lists/${listId}/subscription`,
      {
        method: 'PUT',
        cookie: subscriberCookie,
        body: { actionMode: 'mute' },
      },
    );
    assert.equal(subMuteRes.status, 200);

    const muteFeedRes = await req(
      `/api/posts?q=${encodeURIComponent(prefix)}`,
      {
        cookie: subscriberCookie,
      },
    );
    assert.equal(muteFeedRes.status, 200);
    const muteFeed = (await muteFeedRes.json()) as {
      posts: Array<{ id: string }>;
    };
    const mutePostIds = new Set(muteFeed.posts.map((p) => p.id));
    assert.equal(mutePostIds.has(spamPostId), false);
    assert.equal(mutePostIds.has(offPostId), false);
    assert.equal(mutePostIds.has(subPostId), true);

    const muteUnread = await getNotificationsUnreadByType(db, subscriberId, {
      nowIso: now,
    });
    assert.equal(muteUnread.like, 0);

    // Spammer (not blocked in mute mode) CAN still see subscriber's post
    const spammerViewInMuteRes = await req(
      `/api/posts?q=${encodeURIComponent(prefix)}`,
      { cookie: spammerCookie },
    );
    const spammerViewInMute = (await spammerViewInMuteRes.json()) as {
      posts: Array<{ id: string }>;
    };
    assert.ok(spammerViewInMute.posts.some((p) => p.id === subPostId));

    // 2. Switch to BLOCK mode -> spammer is bidirectionally blocked, OFFICIAL is EXEMPT from block mode!
    const subBlockRes = await req(
      `/api/moderation-lists/${listId}/subscription`,
      {
        method: 'PUT',
        cookie: subscriberCookie,
        body: { actionMode: 'block' },
      },
    );
    assert.equal(subBlockRes.status, 200);

    const blockFeedRes = await req(
      `/api/posts?q=${encodeURIComponent(prefix)}`,
      { cookie: subscriberCookie },
    );
    const blockFeed = (await blockFeedRes.json()) as {
      posts: Array<{ id: string }>;
    };
    const blockPostIds = new Set(blockFeed.posts.map((p) => p.id));
    assert.equal(blockPostIds.has(spamPostId), false);
    assert.equal(blockPostIds.has(offPostId), true);
    assert.equal(blockPostIds.has(subPostId), true);

    const blockUnread = await getNotificationsUnreadByType(db, subscriberId, {
      nowIso: now,
    });
    assert.equal(blockUnread.like, 1); // only official like remains

    // Inbound check: spammer can NO LONGER see subscriber's post
    const spammerViewInBlockRes = await req(
      `/api/posts?q=${encodeURIComponent(prefix)}`,
      { cookie: spammerCookie },
    );
    const spammerViewInBlock = (await spammerViewInBlockRes.json()) as {
      posts: Array<{ id: string }>;
    };
    assert.equal(
      spammerViewInBlock.posts.some((p) => p.id === subPostId),
      false,
    );

    // Inbound official exemption: official account CAN still see subscriber's post even though subscriber subscribes to block list containing official
    const officialViewInBlockRes = await req(
      `/api/posts?q=${encodeURIComponent(prefix)}`,
      { cookie: officialCookie },
    );
    const officialViewInBlock = (await officialViewInBlockRes.json()) as {
      posts: Array<{ id: string }>;
    };
    assert.ok(officialViewInBlock.posts.some((p) => p.id === subPostId));

    // 3. Fan-out test: subscriber follows spammer with notify_on_post = 1, and cleanUser follows spammer with notify_on_post = 1
    await db.batch([
      db
        .prepare(
          `INSERT OR REPLACE INTO user_follows (follower_id, following_id, notify_on_post, created_at)
           VALUES (?, ?, 1, ?)`,
        )
        .bind(subscriberId, spammerId, now),
      db
        .prepare(
          `INSERT OR REPLACE INTO user_follows (follower_id, following_id, notify_on_post, created_at)
           VALUES (?, ?, 1, ?)`,
        )
        .bind(cleanUserId, spammerId, now),
    ]);

    const fanOutPostId = `${prefix}_fanout_spam`;
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', ?, ?)`,
      )
      .bind(fanOutPostId, spammerId, `Fanout spam ${prefix}`, now, now)
      .run();

    const fanOutRes = await fanOutNewPostNotifications(env, {
      authorId: spammerId,
      postId: fanOutPostId,
      content: `Fanout spam ${prefix}`,
      nowIso: now,
    });
    // cleanUser gets notified, subscriber is suppressed via moderation list
    assert.equal(fanOutRes.notifiedCount, 1);

    // Also test clean author fan-out omits moderation_list subqueries in SQL
    await db
      .prepare(
        `INSERT OR REPLACE INTO user_follows (follower_id, following_id, notify_on_post, created_at)
         VALUES (?, ?, 1, ?)`,
      )
      .bind(curatorId, cleanUserId, now)
      .run();
    const cleanFanOutPostId = `${prefix}_fanout_clean`;
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', ?, ?)`,
      )
      .bind(cleanFanOutPostId, cleanUserId, `Fanout clean ${prefix}`, now, now)
      .run();

    const fanOutTrace: QueryTrace = { roundTrips: 0, queries: [] };
    const cleanFanOutRes = await fanOutNewPostNotifications(
      { ...env, DB: createTracingD1(db, fanOutTrace) },
      {
        authorId: cleanUserId,
        postId: cleanFanOutPostId,
        content: `Fanout clean ${prefix}`,
        nowIso: now,
      },
    );
    assert.equal(cleanFanOutRes.notifiedCount, 1);
    const fanOutSelectQueries = fanOutTrace.queries.filter((q) =>
      /\bFROM\s+user_follows\b/i.test(q.sql),
    );
    assert.ok(fanOutSelectQueries.length > 0);
    for (const q of fanOutSelectQueries) {
      assert.ok(
        !q.sql.includes('moderation_list_subscriptions'),
        `Clean author fan-out query should omit moderation_list_subscriptions:\n${q.sql}`,
      );
    }

    // 4. Unsubscribe -> immediately restores visibility without stale cache
    const unsubRes = await req(`/api/moderation-lists/${listId}/subscription`, {
      method: 'DELETE',
      cookie: subscriberCookie,
    });
    assert.equal(unsubRes.status, 200);

    const restoredUnread = await getNotificationsUnreadByType(
      db,
      subscriberId,
      {
        nowIso: now,
      },
    );
    assert.equal(restoredUnread.like, 2);
  });

  it('benchmarks gated vs ungated feed and unread queries on a fixed dataset with identical results', async () => {
    const nowIso = new Date().toISOString();
    const benchUserId = `${prefix}_bench_viewer`;
    await seedUserWithSession(db, benchUserId, '基准测试用户');

    // Seed 60 notifications for benchUserId
    const notifStmts: D1PreparedStatement[] = [];
    for (let i = 0; i < 60; i += 1) {
      notifStmts.push(
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, content_preview, is_read, created_at)
             VALUES (?, ?, ?, ?, ?, 0, ?)`,
          )
          .bind(
            `${prefix}_bn_${i}`,
            benchUserId,
            curatorId,
            i % 2 === 0 ? 'like' : 'comment',
            `bench ${i}`,
            nowIso,
          ),
      );
    }
    await db.batch(notifStmts);

    const ungatedQ = buildNotificationsUnreadByTypeQuery(benchUserId, {
      nowIso,
      hasMutedWordRules: false,
      hasMutedThreads: false,
    });
    const gatedQ = buildNotificationsUnreadByTypeQuery(benchUserId, {
      nowIso,
      hasMutedWordRules: false,
      hasMutedThreads: false,
      moderationListGate: DISABLED_MODERATION_LIST_GATE,
    });

    const iterations = 20;
    const t0 = performance.now();
    let ungatedRows: unknown[] = [];
    for (let i = 0; i < iterations; i += 1) {
      const r = await db
        .prepare(ungatedQ.sql)
        .bind(...ungatedQ.params)
        .all();
      ungatedRows = r.results ?? [];
    }
    const ungatedMs = performance.now() - t0;

    const t1 = performance.now();
    let gatedRows: unknown[] = [];
    for (let i = 0; i < iterations; i += 1) {
      const r = await db
        .prepare(gatedQ.sql)
        .bind(...gatedQ.params)
        .all();
      gatedRows = r.results ?? [];
    }
    const gatedMs = performance.now() - t1;

    assert.deepEqual(gatedRows, ungatedRows);
    console.log(
      `[ModerationListGating Benchmark] unread-by-type (60 rows x ${iterations} iters): ungated=${ungatedMs.toFixed(2)}ms, gated=${gatedMs.toFixed(2)}ms`,
    );
  });
});
