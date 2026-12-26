import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
  DurableObjectNamespace,
} from '@cloudflare/workers-types';
import { DEFAULT_PUSH_ALERTS } from '../shared/web-push';
import { createOrUpdateNotificationsBatch } from '../src/lib/notifications';
import {
  base64UrlEncode,
  createVapidAuthCache,
  createVapidAuthHeader,
  DEFAULT_WEB_PUSH_BATCH_QUERY_CHUNK_SIZE,
  DEFAULT_WEB_PUSH_FANOUT_BUDGET,
  DEFAULT_WEB_PUSH_MAX_DEVICES_PER_USER,
  deliverOfflineWebPushBatch,
  deliverOfflineWebPushForUser,
  type PushSubscriptionRow,
  VAPID_JWT_MIN_REMAINING_SECONDS,
  type VapidConfig,
  WebPushFanoutBudget,
  type WebPushPayload,
} from '../src/lib/web-push';

async function generateVapidKeyPair(
  subject = 'mailto:batch-test@example.com',
): Promise<VapidConfig> {
  const keyPair = (await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  const pubRaw = new Uint8Array(
    (await crypto.subtle.exportKey('raw', keyPair.publicKey)) as ArrayBuffer,
  );
  const jwk = (await crypto.subtle.exportKey(
    'jwk',
    keyPair.privateKey,
  )) as JsonWebKey;
  assert.ok(jwk.d, 'Expected EC private scalar d');
  return {
    publicKey: base64UrlEncode(pubRaw),
    privateKey: jwk.d,
    subject,
  };
}

async function generateSubscriberKeys(): Promise<{
  p256dh: string;
  auth: string;
}> {
  const keyPair = (await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits'],
  )) as CryptoKeyPair;
  const pubRaw = new Uint8Array(
    (await crypto.subtle.exportKey('raw', keyPair.publicKey)) as ArrayBuffer,
  );
  const authBytes = crypto.getRandomValues(new Uint8Array(16));
  return {
    p256dh: base64UrlEncode(pubRaw),
    auth: base64UrlEncode(authBytes),
  };
}

interface RecordedQuery {
  sql: string;
  params: unknown[];
  via: 'single' | 'batch';
}

interface MockD1Metrics {
  prepareCalls: number;
  batchCalls: number;
  singleExecutions: number;
  queries: RecordedQuery[];
  batchSizes: number[];
  pushSubscriptionSelects: RecordedQuery[];
  pushSubscriptionIndividualWrites: RecordedQuery[];
  pushSubscriptionBatchCalls: number;
  pushSubscriptionBatchedStatements: RecordedQuery[];
}

function createMockPushD1(options: {
  subscriptionsByUserId: Map<string, PushSubscriptionRow[]>;
  maxBindParams?: number;
  failPushSelectOnCall?: number;
  actorId?: string;
}): { db: D1Database; metrics: MockD1Metrics } {
  const maxBindParams = options.maxBindParams ?? 100;
  const metrics: MockD1Metrics = {
    prepareCalls: 0,
    batchCalls: 0,
    singleExecutions: 0,
    queries: [],
    batchSizes: [],
    pushSubscriptionSelects: [],
    pushSubscriptionIndividualWrites: [],
    pushSubscriptionBatchCalls: 0,
    pushSubscriptionBatchedStatements: [],
  };

  let pushSelectCallCounter = 0;

  function makeResult<T>(results: T[]): D1Result<T> {
    return {
      results,
      success: true,
      meta: {
        duration: 0,
        size_after: 0,
        rows_read: results.length,
        rows_written: 0,
        last_row_id: 0,
        changed_db: false,
        changes: 0,
      },
    } as unknown as D1Result<T>;
  }

  function executeStatement(
    sql: string,
    params: unknown[],
    via: 'single' | 'batch',
  ): D1Result<unknown> {
    if (params.length > maxBindParams) {
      throw new Error(
        `D1_ERROR: too many SQL variables (${params.length} > ${maxBindParams})`,
      );
    }

    const record: RecordedQuery = { sql, params, via };
    metrics.queries.push(record);

    const normalized = sql.replace(/\s+/g, ' ').trim();
    const isPushSubSelect =
      /^SELECT\b/i.test(normalized) && /\bFROM push_subscriptions\b/i.test(sql);
    const isPushSubWrite =
      /^(UPDATE|DELETE)\b/i.test(normalized) &&
      /\bpush_subscriptions\b/i.test(sql);

    if (isPushSubSelect) {
      pushSelectCallCounter += 1;
      metrics.pushSubscriptionSelects.push(record);
      if (
        options.failPushSelectOnCall !== undefined &&
        pushSelectCallCounter === options.failPushSelectOnCall
      ) {
        throw new Error('Simulated transient D1 chunk query failure');
      }

      const rows: PushSubscriptionRow[] = [];
      if (/\bWHERE user_id = \?/i.test(normalized)) {
        const userId = String(params[0] ?? '');
        const limit = Number(
          params[1] ?? DEFAULT_WEB_PUSH_MAX_DEVICES_PER_USER,
        );
        rows.push(
          ...(options.subscriptionsByUserId.get(userId) ?? []).slice(0, limit),
        );
      } else {
        for (const rawId of params) {
          const userId = String(rawId ?? '');
          const userRows = options.subscriptionsByUserId.get(userId);
          if (userRows) {
            rows.push(...userRows);
          }
        }
      }
      rows.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
      return makeResult(rows);
    }

    if (isPushSubWrite) {
      if (via === 'single') {
        metrics.pushSubscriptionIndividualWrites.push(record);
      } else {
        metrics.pushSubscriptionBatchedStatements.push(record);
      }
      return makeResult([]);
    }

    // Support createOrUpdateNotificationsBatch actor / precheck / write / unread queries
    if (
      /^SELECT u\.id, u\.nickname/i.test(normalized) &&
      /\bFROM users u\b/i.test(normalized)
    ) {
      const actorId = options.actorId ?? String(params[params.length - 1]);
      return makeResult([
        {
          id: actorId,
          nickname: 'BatchActor',
          avatar_seed: 'seed',
          created_at: '2025-01-01T00:00:00.000Z',
          avatar_url: 'https://example.com/avatar.png',
          bio: '',
          joined_post_id: null,
          post_content: null,
          post_image_url: null,
          post_content_warning: '',
          post_is_sensitive: 0,
          post_thread_root_id: null,
          post_thread_count: 1,
          has_block_list_subs: 0,
          has_mute_list_subs: 0,
          has_block_list_members: 0,
          has_mute_list_members: 0,
        },
      ]);
    }

    if (/^SELECT u\.id AS recipient_id/i.test(normalized)) {
      // Params: actorId, actorId, nowIso, ...chunkIds, ...safetyParams
      const inMatch = normalized.match(/WHERE u\.id IN \(([^)]+)\)/i);
      const chunkCount = inMatch ? inMatch[1].split(',').length : 0;
      const chunkIds = params.slice(3, 3 + chunkCount).map(String);
      return makeResult(
        chunkIds.map((recipientId) => ({
          recipient_id: recipientId,
          has_prefs: 0,
          allow_like: 1,
          allow_comment: 1,
          allow_mention: 1,
          allow_repost: 1,
          allow_quote: 1,
          allow_follow: 1,
          notify_new_post: 1,
          notify_poll: 1,
          notify_post_edit: 1,
          only_from_following: 0,
          for_not_following: 'accept',
          for_not_followers: 'accept',
          for_new_accounts: 'accept',
          for_no_avatar: 'accept',
          recipient_follows_actor: 1,
          actor_follows_recipient: 1,
          has_muted_words: 0,
          has_muted_threads: 0,
          follow_request_pending: 0,
          has_block_list_subs: 0,
          has_mute_list_subs: 0,
          has_block_list_members: 0,
          has_mute_list_members: 0,
        })),
      );
    }

    return makeResult([]);
  }

  interface MockStatement extends D1PreparedStatement {
    __sql: string;
    __params: unknown[];
  }

  function createStatement(sql: string, params: unknown[] = []): MockStatement {
    const stmt = {
      __sql: sql,
      __params: params,
      bind(...values: unknown[]) {
        return createStatement(sql, values);
      },
      async all<T = unknown>() {
        metrics.singleExecutions += 1;
        return executeStatement(sql, params, 'single') as D1Result<T>;
      },
      async first<T = unknown>() {
        metrics.singleExecutions += 1;
        const res = executeStatement(sql, params, 'single') as D1Result<T>;
        return res.results[0] ?? null;
      },
      async run() {
        metrics.singleExecutions += 1;
        return executeStatement(sql, params, 'single');
      },
      async raw<T = unknown[]>() {
        metrics.singleExecutions += 1;
        return [] as T[];
      },
    };
    return stmt as unknown as MockStatement;
  }

  const db = {
    prepare(sql: string) {
      metrics.prepareCalls += 1;
      return createStatement(sql, []);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]) {
      metrics.batchCalls += 1;
      metrics.batchSizes.push(statements.length);
      const hasPushWrite = statements.some((s) =>
        /\bpush_subscriptions\b/i.test((s as unknown as MockStatement).__sql),
      );
      if (hasPushWrite) {
        metrics.pushSubscriptionBatchCalls += 1;
      }
      return statements.map((s) => {
        const mockStmt = s as unknown as MockStatement;
        return executeStatement(
          mockStmt.__sql,
          mockStmt.__params,
          'batch',
        ) as D1Result<T>;
      });
    },
    async exec() {
      return { count: 0, duration: 0 };
    },
    async dump() {
      return new ArrayBuffer(0);
    },
  } as unknown as D1Database;

  return { db, metrics };
}

function createOfflineRealtimeNamespace(): DurableObjectNamespace {
  return {
    idFromName(name: string) {
      return { name } as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get() {
      return {
        async fetch() {
          return Response.json({ ok: true, delivered: 0 });
        },
      } as unknown as ReturnType<DurableObjectNamespace['get']>;
    },
  } as unknown as DurableObjectNamespace;
}

function spySubtleCrypto() {
  const originalImportKey = crypto.subtle.importKey.bind(crypto.subtle);
  const originalSign = crypto.subtle.sign.bind(crypto.subtle);
  let ecdsaImportKeyCount = 0;
  let ecdsaSignCount = 0;

  (
    crypto.subtle as unknown as {
      importKey: (...args: unknown[]) => Promise<CryptoKey>;
    }
  ).importKey = (
    format: unknown,
    keyData: unknown,
    algorithm: unknown,
    extractable: unknown,
    keyUsages: unknown,
  ) => {
    const algoName =
      typeof algorithm === 'string'
        ? algorithm
        : (algorithm as { name?: string } | null)?.name;
    if (format === 'jwk' && algoName === 'ECDSA') {
      ecdsaImportKeyCount += 1;
    }
    return (
      originalImportKey as unknown as (...args: unknown[]) => Promise<CryptoKey>
    )(format, keyData, algorithm, extractable, keyUsages);
  };

  (
    crypto.subtle as unknown as {
      sign: (...args: unknown[]) => Promise<ArrayBuffer>;
    }
  ).sign = (algorithm: unknown, key: unknown, data: unknown) => {
    const algoName =
      typeof algorithm === 'string'
        ? algorithm
        : (algorithm as { name?: string } | null)?.name;
    if (algoName === 'ECDSA') {
      ecdsaSignCount += 1;
    }
    return (
      originalSign as unknown as (...args: unknown[]) => Promise<ArrayBuffer>
    )(algorithm, key, data);
  };

  return {
    getEcdsaImportKeyCount: () => ecdsaImportKeyCount,
    getEcdsaSignCount: () => ecdsaSignCount,
    restore() {
      (
        crypto.subtle as unknown as {
          importKey: typeof crypto.subtle.importKey;
        }
      ).importKey = originalImportKey;
      (crypto.subtle as unknown as { sign: typeof crypto.subtle.sign }).sign =
        originalSign;
    },
  };
}

function makeSubscriptionRow(
  userId: string,
  subId: string,
  endpoint: string,
  keys: { p256dh: string; auth: string },
  updatedAt = '2026-06-01T00:00:00.000Z',
): PushSubscriptionRow {
  return {
    id: subId,
    user_id: userId,
    endpoint,
    p256dh: keys.p256dh,
    auth: keys.auth,
    alerts_json: JSON.stringify(DEFAULT_PUSH_ALERTS),
    user_agent: 'TestAgent/1.0',
    last_success_at: null,
    last_error_at: null,
    last_error_status: null,
    created_at: updatedAt,
    updated_at: updatedAt,
  };
}

describe('Offline Web Push batch fan-out budget, chunking, VAPID caching, and DB.batch writeback', () => {
  it('does NOT reset webPushBudget across 4x50 recipient chunks in createOrUpdateNotificationsBatch (200 offline users)', async () => {
    const vapid = await generateVapidKeyPair();
    const subKeys = await generateSubscriberKeys();
    const recipientIds = Array.from({ length: 200 }, (_, i) => `u_${i}`);
    const subscriptionsByUserId = new Map<string, PushSubscriptionRow[]>();
    for (const uid of recipientIds) {
      subscriptionsByUserId.set(uid, [
        makeSubscriptionRow(
          uid,
          `sub_${uid}`,
          `https://fcm.googleapis.com/fcm/send/${uid}`,
          subKeys,
        ),
      ]);
    }

    const { db, metrics } = createMockPushD1({
      subscriptionsByUserId,
      actorId: 'actor_1',
    });
    const fetchUrls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      fetchUrls.push(typeof input === 'string' ? input : input.toString());
      return new Response(null, { status: 201 });
    };

    const spy = spySubtleCrypto();
    try {
      const batchRes = await createOrUpdateNotificationsBatch(
        {
          DB: db,
          USER_REALTIME: createOfflineRealtimeNamespace(),
          VAPID_PUBLIC_KEY: vapid.publicKey,
          VAPID_PRIVATE_KEY: vapid.privateKey,
          VAPID_SUBJECT: vapid.subject,
        },
        {
          recipientIds,
          actorId: 'actor_1',
          type: 'post_edit',
          postId: 'post_1',
          contentPreview: '已更新内容',
          // Intentionally omit webPushBudget to verify global hoisting across 50-user chunks
          webPushFetchImpl: mockFetch,
        },
      );

      assert.equal(batchRes.chunksProcessed, 4);
      assert.equal(batchRes.insertedCount, 200);
      assert.equal(
        fetchUrls.length,
        DEFAULT_WEB_PUSH_FANOUT_BUDGET,
        `Expected <= ${DEFAULT_WEB_PUSH_FANOUT_BUDGET} Web Push fetches across 4 chunks, got ${fetchUrls.length}`,
      );
      assert.ok(
        metrics.pushSubscriptionSelects.length <= 2,
        `Expected <= 2 SELECT push_subscriptions queries, got ${metrics.pushSubscriptionSelects.length}`,
      );
      assert.equal(spy.getEcdsaImportKeyCount(), 1);
      assert.equal(spy.getEcdsaSignCount(), 1);
      assert.equal(metrics.pushSubscriptionBatchCalls, 1);
      assert.equal(metrics.pushSubscriptionIndividualWrites.length, 0);
      assert.equal(
        metrics.pushSubscriptionBatchedStatements.length,
        DEFAULT_WEB_PUSH_FANOUT_BUDGET,
      );
    } finally {
      spy.restore();
    }
  });

  it('meets 500-offline-user benchmark targets: <=25 fetches, <=2 SELECTs, 1 importKey, 1 sign, 1 DB.batch, 0 single writes', async () => {
    const vapid = await generateVapidKeyPair();
    const subKeys = await generateSubscriberKeys();
    const userIds = Array.from({ length: 500 }, (_, i) => `bench_u_${i}`);
    const subscriptionsByUserId = new Map<string, PushSubscriptionRow[]>();
    for (const uid of userIds) {
      subscriptionsByUserId.set(uid, [
        makeSubscriptionRow(
          uid,
          `bench_sub_${uid}`,
          `https://fcm.googleapis.com/fcm/send/${uid}`,
          subKeys,
        ),
      ]);
    }

    const { db, metrics } = createMockPushD1({ subscriptionsByUserId });
    let fetchCount = 0;
    const mockFetch: typeof fetch = async () => {
      fetchCount += 1;
      return new Response(null, { status: 201 });
    };

    const payload: WebPushPayload = {
      title: '基准测试',
      body: '500 名离线用户批量推送',
      url: '/posts/bench',
      type: 'new_post',
    };

    const spy = spySubtleCrypto();
    try {
      const budget = new WebPushFanoutBudget(DEFAULT_WEB_PUSH_FANOUT_BUDGET);
      const res = await deliverOfflineWebPushBatch(
        {
          DB: db,
          VAPID_PUBLIC_KEY: vapid.publicKey,
          VAPID_PRIVATE_KEY: vapid.privateKey,
          VAPID_SUBJECT: vapid.subject,
        },
        {
          userIds,
          alertKey: 'new_post',
          payload,
          budget,
          fetchImpl: mockFetch,
          nowMs: Date.parse('2026-06-01T12:00:00.000Z'),
        },
      );

      assert.equal(res.sent, 25);
      assert.equal(res.skippedBudget, 475);
      assert.equal(fetchCount, 25);
      assert.equal(metrics.pushSubscriptionSelects.length, 1);
      assert.ok(
        metrics.pushSubscriptionSelects[0].params.length <=
          DEFAULT_WEB_PUSH_BATCH_QUERY_CHUNK_SIZE,
      );
      assert.equal(spy.getEcdsaImportKeyCount(), 1);
      assert.equal(spy.getEcdsaSignCount(), 1);
      assert.equal(metrics.pushSubscriptionBatchCalls, 1);
      assert.equal(metrics.pushSubscriptionIndividualWrites.length, 0);
      assert.equal(metrics.pushSubscriptionBatchedStatements.length, 25);
    } finally {
      spy.restore();
    }
  });

  it('short-circuits with 0 D1 queries when budget.remaining() === 0 in both single and batch delivery', async () => {
    const vapid = await generateVapidKeyPair();
    const { db, metrics } = createMockPushD1({
      subscriptionsByUserId: new Map(),
    });
    const env = {
      DB: db,
      VAPID_PUBLIC_KEY: vapid.publicKey,
      VAPID_PRIVATE_KEY: vapid.privateKey,
      VAPID_SUBJECT: vapid.subject,
    };
    const payload: WebPushPayload = {
      title: '零预算测试',
      body: '不应查询数据库',
      url: '/notifications',
      type: 'follow',
    };

    const zeroBudgetSingle = new WebPushFanoutBudget(0);
    const singleRes = await deliverOfflineWebPushForUser(env, {
      userId: 'user_zero_1',
      alertKey: 'follow',
      payload,
      budget: zeroBudgetSingle,
    });
    assert.equal(singleRes.attempted, 0);
    assert.equal(singleRes.skippedBudget, 1);
    assert.equal(metrics.prepareCalls, 0);
    assert.equal(metrics.batchCalls, 0);

    const zeroBudgetBatch = new WebPushFanoutBudget(0);
    const batchRes = await deliverOfflineWebPushBatch(env, {
      userIds: ['u1', 'u2', 'u3', 'u2'],
      alertKey: 'follow',
      payload,
      budget: zeroBudgetBatch,
    });
    assert.equal(batchRes.attempted, 0);
    assert.equal(batchRes.skippedBudget, 3);
    assert.equal(metrics.prepareCalls, 0);
    assert.equal(metrics.batchCalls, 0);
  });

  it('chunks >120 users safely below D1 100-param limit, caps per-user devices, and recovers from a chunk query error', async () => {
    const vapid = await generateVapidKeyPair();
    const subKeys = await generateSubscriberKeys();
    const userIds = Array.from({ length: 130 }, (_, i) => `chunk_u_${i}`);
    const subscriptionsByUserId = new Map<string, PushSubscriptionRow[]>();

    // User 60 (in chunk 2) has 12 devices; should be capped to DEFAULT_WEB_PUSH_MAX_DEVICES_PER_USER (10)
    const manyDevices: PushSubscriptionRow[] = Array.from(
      { length: 12 },
      (_, d) =>
        makeSubscriptionRow(
          'chunk_u_60',
          `sub_60_${d}`,
          `https://fcm.googleapis.com/fcm/send/u60_${d}`,
          subKeys,
          `2026-06-01T00:00:${String(d).padStart(2, '0')}.000Z`,
        ),
    );
    subscriptionsByUserId.set('chunk_u_60', manyDevices);

    // User 120 (in chunk 3) has 2 devices
    subscriptionsByUserId.set('chunk_u_120', [
      makeSubscriptionRow(
        'chunk_u_120',
        'sub_120_0',
        'https://updates.push.services.mozilla.com/wpush/v2/u120_0',
        subKeys,
      ),
      makeSubscriptionRow(
        'chunk_u_120',
        'sub_120_1',
        'https://updates.push.services.mozilla.com/wpush/v2/u120_1',
        subKeys,
      ),
    ]);

    // Simulate transient error on chunk 1; chunks 2 and 3 must still succeed
    const { db, metrics } = createMockPushD1({
      subscriptionsByUserId,
      maxBindParams: 100,
      failPushSelectOnCall: 1,
    });

    const sentEndpoints: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      sentEndpoints.push(typeof input === 'string' ? input : input.toString());
      return new Response(null, { status: 201 });
    };

    const res = await deliverOfflineWebPushBatch(
      {
        DB: db,
        VAPID_PUBLIC_KEY: vapid.publicKey,
        VAPID_PRIVATE_KEY: vapid.privateKey,
        VAPID_SUBJECT: vapid.subject,
      },
      {
        userIds,
        alertKey: 'new_post',
        payload: {
          title: '分片测试',
          body: '超过 120 人安全分片',
          url: '/posts/chunk',
          type: 'new_post',
        },
        budget: new WebPushFanoutBudget(25),
        fetchImpl: mockFetch,
      },
    );

    // 130 users -> 3 chunks (50, 50, 30), every chunk <= 50 params
    assert.equal(metrics.pushSubscriptionSelects.length, 3);
    for (const q of metrics.pushSubscriptionSelects) {
      assert.ok(
        q.params.length <= DEFAULT_WEB_PUSH_BATCH_QUERY_CHUNK_SIZE,
        `Chunk param count ${q.params.length} exceeded ${DEFAULT_WEB_PUSH_BATCH_QUERY_CHUNK_SIZE}`,
      );
    }
    // 10 devices from chunk_u_60 + 2 devices from chunk_u_120 = 12 sent
    assert.equal(res.sent, DEFAULT_WEB_PUSH_MAX_DEVICES_PER_USER + 2);
    assert.equal(sentEndpoints.length, 12);
    assert.equal(metrics.pushSubscriptionBatchCalls, 1);
    assert.equal(metrics.pushSubscriptionIndividualWrites.length, 0);
  });

  it('isolates VAPID CryptoKey & JWT caches across configs/origins and re-signs near expiry boundary', async () => {
    const vapidA = await generateVapidKeyPair('mailto:a@example.com');
    const vapidB = await generateVapidKeyPair('mailto:b@example.com');
    const authCache = createVapidAuthCache();

    const fcm1 = new URL('https://fcm.googleapis.com/fcm/send/dev1');
    const fcm2 = new URL('https://fcm.googleapis.com/fcm/send/dev2');
    const mozilla = new URL(
      'https://updates.push.services.mozilla.com/wpush/v2/dev3',
    );

    const t0 = Date.parse('2026-06-01T00:00:00.000Z');
    const spy = spySubtleCrypto();
    try {
      // Same origin + same VapidConfig -> reuses JWT & CryptoKey
      const [h1, h2] = await Promise.all([
        createVapidAuthHeader(fcm1, vapidA, t0, authCache),
        createVapidAuthHeader(fcm2, vapidA, t0, authCache),
      ]);
      assert.equal(h1.authorization, h2.authorization);
      assert.equal(spy.getEcdsaImportKeyCount(), 1);
      assert.equal(spy.getEcdsaSignCount(), 1);

      // Different origin + same VapidConfig -> reuses CryptoKey, signs new JWT
      const hMoz = await createVapidAuthHeader(mozilla, vapidA, t0, authCache);
      assert.notEqual(hMoz.authorization, h1.authorization);
      assert.equal(spy.getEcdsaImportKeyCount(), 1);
      assert.equal(spy.getEcdsaSignCount(), 2);

      // Different VapidConfig + same origin -> must NOT reuse VapidConfig A's key or JWT
      const hB = await createVapidAuthHeader(fcm1, vapidB, t0, authCache);
      assert.notEqual(hB.authorization, h1.authorization);
      assert.ok(hB.authorization.endsWith(`k=${vapidB.publicKey}`));
      assert.equal(spy.getEcdsaImportKeyCount(), 2);
      assert.equal(spy.getEcdsaSignCount(), 3);

      // Near-expiry boundary (remaining < VAPID_JWT_MIN_REMAINING_SECONDS) -> must re-sign
      const nearExpiryMs =
        t0 + (12 * 3600 - VAPID_JWT_MIN_REMAINING_SECONDS + 10) * 1000;
      const hRefreshed = await createVapidAuthHeader(
        fcm1,
        vapidA,
        nearExpiryMs,
        authCache,
      );
      assert.notEqual(hRefreshed.authorization, h1.authorization);
      assert.equal(spy.getEcdsaImportKeyCount(), 2);
      assert.equal(spy.getEcdsaSignCount(), 4);
    } finally {
      spy.restore();
    }
  });

  it('commits mixed 201 success, 404/410 expired delete, and 500 error updates in a single DB.batch call', async () => {
    const vapid = await generateVapidKeyPair();
    const subKeys = await generateSubscriberKeys();
    const subscriptionsByUserId = new Map<string, PushSubscriptionRow[]>([
      [
        'u_ok',
        [
          makeSubscriptionRow(
            'u_ok',
            'sub_ok',
            'https://fcm.googleapis.com/fcm/send/ok',
            subKeys,
          ),
        ],
      ],
      [
        'u_404',
        [
          makeSubscriptionRow(
            'u_404',
            'sub_404',
            'https://fcm.googleapis.com/fcm/send/404',
            subKeys,
          ),
        ],
      ],
      [
        'u_410',
        [
          makeSubscriptionRow(
            'u_410',
            'sub_410',
            'https://fcm.googleapis.com/fcm/send/410',
            subKeys,
          ),
        ],
      ],
      [
        'u_500',
        [
          makeSubscriptionRow(
            'u_500',
            'sub_500',
            'https://fcm.googleapis.com/fcm/send/500',
            subKeys,
          ),
        ],
      ],
    ]);

    const { db, metrics } = createMockPushD1({ subscriptionsByUserId });
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/ok')) return new Response(null, { status: 201 });
      if (url.endsWith('/404'))
        return new Response('Not Found', { status: 404 });
      if (url.endsWith('/410')) return new Response('Gone', { status: 410 });
      return new Response('Server Error', { status: 500 });
    };

    const res = await deliverOfflineWebPushBatch(
      {
        DB: db,
        VAPID_PUBLIC_KEY: vapid.publicKey,
        VAPID_PRIVATE_KEY: vapid.privateKey,
        VAPID_SUBJECT: vapid.subject,
      },
      {
        userIds: ['u_ok', 'u_404', 'u_410', 'u_500'],
        alertKey: 'mention',
        payload: {
          title: '混合状态测试',
          body: '验证批量回写',
          url: '/notifications',
          type: 'mention',
        },
        budget: new WebPushFanoutBudget(10),
        fetchImpl: mockFetch,
      },
    );

    assert.equal(res.sent, 1);
    assert.equal(res.expired, 2);
    assert.equal(res.failed, 1);
    assert.equal(metrics.pushSubscriptionBatchCalls, 1);
    assert.equal(metrics.pushSubscriptionIndividualWrites.length, 0);
    assert.equal(metrics.pushSubscriptionBatchedStatements.length, 4);

    const deleteIds = metrics.pushSubscriptionBatchedStatements
      .filter((q) => /^DELETE FROM push_subscriptions/i.test(q.sql.trim()))
      .map((q) => q.params[0])
      .sort();
    assert.deepEqual(deleteIds, ['sub_404', 'sub_410']);

    const successStmt = metrics.pushSubscriptionBatchedStatements.find((q) =>
      /SET last_success_at = \?/i.test(q.sql),
    );
    assert.equal(successStmt?.params[1], 'sub_ok');

    const errorStmt = metrics.pushSubscriptionBatchedStatements.find((q) =>
      /SET last_error_at = \?, last_error_status = \?/i.test(q.sql),
    );
    assert.equal(errorStmt?.params[1], 500);
    assert.equal(errorStmt?.params[2], 'sub_500');
  });
});
