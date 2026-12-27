import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  DurableObjectNamespace,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { DEFAULT_PUSH_ALERTS } from '../shared/web-push';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { createOrUpdateNotification } from '../src/lib/notifications';
import { fanOutNewPostNotifications } from '../src/lib/post-subscriptions';
import { RealtimePushBudget } from '../src/lib/realtime';
import {
  base64UrlDecode,
  base64UrlEncode,
  buildDmWebPushPayload,
  buildNotificationWebPushPayload,
  createVapidAuthHeader,
  encryptWebPushPayload,
  isWebPushConfigured,
  sendWebPushToSubscription,
  type VapidConfig,
  validatePushEndpoint,
  validatePushKeys,
  WebPushFanoutBudget,
} from '../src/lib/web-push';
import { notificationRoutes } from '../src/routes/notifications';
import type { AppEnv, Bindings } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/notifications', notificationRoutes);

async function generateVapidKeyPair(): Promise<VapidConfig> {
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
    subject: 'mailto:push-test@example.com',
  };
}

async function generateSubscriberKeys(): Promise<{
  p256dh: string;
  auth: string;
  keyPair: CryptoKeyPair;
  authBytes: Uint8Array;
  publicBytes: Uint8Array;
}> {
  const keyPair = (await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits'],
  )) as CryptoKeyPair;
  const publicBytes = new Uint8Array(
    (await crypto.subtle.exportKey('raw', keyPair.publicKey)) as ArrayBuffer,
  );
  const authBytes = crypto.getRandomValues(new Uint8Array(16));
  return {
    p256dh: base64UrlEncode(publicBytes),
    auth: base64UrlEncode(authBytes),
    keyPair,
    authBytes,
    publicBytes,
  };
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function hmacSha256(
  keyBytes: Uint8Array,
  data: Uint8Array,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(keyBytes),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return new Uint8Array(
    await crypto.subtle.sign('HMAC', key, toArrayBuffer(data)),
  );
}

async function decryptAes128GcmPayload(
  encrypted: Uint8Array,
  subscriber: {
    keyPair: CryptoKeyPair;
    authBytes: Uint8Array;
    publicBytes: Uint8Array;
  },
): Promise<string> {
  const salt = encrypted.subarray(0, 16);
  const headerView = new DataView(
    encrypted.buffer,
    encrypted.byteOffset,
    encrypted.byteLength,
  );
  const rs = headerView.getUint32(16, false);
  assert.equal(rs, 4096);
  const idLen = encrypted[20];
  assert.equal(idLen, 65);
  const asPublicBytes = encrypted.subarray(21, 21 + idLen);
  const ciphertext = encrypted.subarray(21 + idLen);

  const asPublicKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(asPublicBytes),
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );
  const ecdhParams = {
    name: 'ECDH',
    public: asPublicKey,
  } as unknown as Parameters<typeof crypto.subtle.deriveBits>[0];
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      ecdhParams,
      subscriber.keyPair.privateKey,
      256,
    ),
  );

  const enc = new TextEncoder();
  const prkKey = await hmacSha256(subscriber.authBytes, ecdhSecret);
  const webPushPrefix = enc.encode('WebPush: info\0');
  const keyInfo = new Uint8Array(
    webPushPrefix.length +
      subscriber.publicBytes.length +
      asPublicBytes.length +
      1,
  );
  keyInfo.set(webPushPrefix, 0);
  keyInfo.set(subscriber.publicBytes, webPushPrefix.length);
  keyInfo.set(
    asPublicBytes,
    webPushPrefix.length + subscriber.publicBytes.length,
  );
  keyInfo[keyInfo.length - 1] = 0x01;
  const ikm = (await hmacSha256(prkKey, keyInfo)).subarray(0, 32);

  const prk = await hmacSha256(salt, ikm);
  const cekInfo = new Uint8Array([
    ...enc.encode('Content-Encoding: aes128gcm\0'),
    0x01,
  ]);
  const nonceInfo = new Uint8Array([
    ...enc.encode('Content-Encoding: nonce\0'),
    0x01,
  ]);
  const cek = (await hmacSha256(prk, cekInfo)).subarray(0, 16);
  const nonce = (await hmacSha256(prk, nonceInfo)).subarray(0, 12);

  const aesKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(cek),
    { name: 'AES-GCM' },
    false,
    ['decrypt'],
  );
  const padded = new Uint8Array(
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(nonce), tagLength: 128 },
      aesKey,
      toArrayBuffer(ciphertext),
    ),
  );

  let end = padded.length - 1;
  while (end >= 0 && padded[end] === 0) {
    end -= 1;
  }
  assert.equal(
    padded[end],
    0x02,
    'Expected RFC 8188 final record delimiter 0x02',
  );
  return new TextDecoder().decode(padded.subarray(0, end));
}

function createMockRealtimeNamespace(options: {
  deliveredByUserId: Record<string, number>;
  onlineUserIds?: string[];
}) {
  const pushedEvents: Array<{ userId: string; payload: unknown }> = [];
  const namespace = {
    idFromName(name: string) {
      return { name } as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get(id: ReturnType<DurableObjectNamespace['idFromName']>) {
      const targetId = (id as unknown as { name: string }).name;
      return {
        async fetch(input: RequestInfo | URL, init?: RequestInit) {
          const url = new URL(
            typeof input === 'string' ? input : input.toString(),
          );
          if (url.pathname === '/presence/filter') {
            return Response.json({
              ok: true,
              onlineUserIds: options.onlineUserIds ?? [],
            });
          }
          const bodyText =
            typeof init?.body === 'string' ? init.body : undefined;
          pushedEvents.push({
            userId: targetId,
            payload: bodyText ? JSON.parse(bodyText) : null,
          });
          const delivered = options.deliveredByUserId[targetId] ?? 0;
          return Response.json({ ok: true, delivered });
        },
      } as unknown as ReturnType<DurableObjectNamespace['get']>;
    },
  } as unknown as DurableObjectNamespace;

  return { namespace, pushedEvents };
}

describe('Web Push crypto, validation, CRUD API, offline fallback, and cleanup', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;
  let vapid: VapidConfig;

  const prefix = `webpush_${Date.now()}`;
  const aliceId = `${prefix}_alice`;
  const bobId = `${prefix}_bob`;
  const carolId = `${prefix}_carol`;
  const aliceToken = `${prefix}_alice_tok`;
  const bobToken = `${prefix}_bob_tok`;
  const postId = `${prefix}_post`;
  const now = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  async function req(
    pathname: string,
    options: {
      method?: string;
      token?: string;
      body?: unknown;
      envOverrides?: Partial<Bindings>;
    } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const env: Bindings = {
      DB: db,
      VAPID_PUBLIC_KEY: vapid.publicKey,
      VAPID_PRIVATE_KEY: vapid.privateKey,
      VAPID_SUBJECT: vapid.subject,
      ...options.envOverrides,
    };
    return app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: options.method ?? 'GET',
        headers,
        body:
          options.body !== undefined ? JSON.stringify(options.body) : undefined,
      }),
      env,
    );
  }

  before(async () => {
    vapid = await generateVapidKeyPair();
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const users = [
      { id: aliceId, nick: `Alice_${prefix.slice(-5)}`, token: aliceToken },
      { id: bobId, nick: `Bob_${prefix.slice(-5)}`, token: bobToken },
      { id: carolId, nick: `Carol_${prefix.slice(-5)}`, token: null },
    ];
    for (const u of users) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'seed', 'active', ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.com`,
          u.nick,
          u.nick.toLowerCase(),
          now,
          now,
        )
        .run();
      await db
        .prepare(
          `INSERT INTO user_profiles (user_id, bio, avatar_url, updated_at)
           VALUES (?, '', '', ?)`,
        )
        .bind(u.id, now)
        .run();
      if (u.token) {
        const tokenHash = await sha256Hex(u.token);
        await db
          .prepare(
            `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(`${u.id}_sess`, u.id, tokenHash, futureExp, now)
          .run();
      }
    }

    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, created_at, updated_at)
         VALUES (?, ?, 'Web Push test post content', ?, ?)`,
      )
      .bind(postId, bobId, now, now)
      .run();
  });

  after(async () => {
    await db
      .prepare('DELETE FROM push_subscriptions WHERE user_id IN (?, ?, ?)')
      .bind(aliceId, bobId, carolId)
      .run();
    await db
      .prepare('DELETE FROM notifications WHERE recipient_id IN (?, ?, ?)')
      .bind(aliceId, bobId, carolId)
      .run();
    await db
      .prepare('DELETE FROM user_follows WHERE follower_id IN (?, ?, ?)')
      .bind(aliceId, bobId, carolId)
      .run();
    await db
      .prepare(
        'DELETE FROM user_notification_preferences WHERE user_id IN (?, ?, ?)',
      )
      .bind(aliceId, bobId, carolId)
      .run();
    await db
      .prepare('DELETE FROM user_muted_words WHERE user_id IN (?, ?, ?)')
      .bind(aliceId, bobId, carolId)
      .run();
    await db.prepare('DELETE FROM posts WHERE id = ?').bind(postId).run();
    await db
      .prepare('DELETE FROM sessions WHERE user_id IN (?, ?, ?)')
      .bind(aliceId, bobId, carolId)
      .run();
    await db
      .prepare('DELETE FROM user_profiles WHERE user_id IN (?, ?, ?)')
      .bind(aliceId, bobId, carolId)
      .run();
    await db
      .prepare('DELETE FROM users WHERE id IN (?, ?, ?)')
      .bind(aliceId, bobId, carolId)
      .run();
    await disposeProxy();
  });

  it('signs RFC 8292 VAPID ES256 JWTs that verify with the VAPID public key', async () => {
    const endpoint = new URL(
      'https://fcm.googleapis.com/fcm/send/test-subscription-token',
    );
    const nowMs = Date.parse('2026-06-01T12:00:00.000Z');
    const { authorization, jwt } = await createVapidAuthHeader(
      endpoint,
      vapid,
      nowMs,
    );

    assert.equal(authorization, `vapid t=${jwt}, k=${vapid.publicKey}`);
    const parts = jwt.split('.');
    assert.equal(parts.length, 3);

    const headerBytes = base64UrlDecode(parts[0]);
    const claimsBytes = base64UrlDecode(parts[1]);
    assert.ok(headerBytes && claimsBytes);
    const header = JSON.parse(new TextDecoder().decode(headerBytes));
    const claims = JSON.parse(new TextDecoder().decode(claimsBytes));
    assert.deepEqual(header, { typ: 'JWT', alg: 'ES256' });
    assert.equal(claims.aud, 'https://fcm.googleapis.com');
    assert.equal(claims.sub, vapid.subject);
    assert.equal(claims.exp, Math.floor(nowMs / 1000) + 12 * 3600);

    const pubBytes = base64UrlDecode(vapid.publicKey);
    const sigBytes = base64UrlDecode(parts[2]);
    assert.ok(pubBytes && sigBytes);
    const verifyKey = await crypto.subtle.importKey(
      'raw',
      toArrayBuffer(pubBytes),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    const valid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      verifyKey,
      toArrayBuffer(sigBytes),
      toArrayBuffer(new TextEncoder().encode(`${parts[0]}.${parts[1]}`)),
    );
    assert.equal(valid, true);
  });

  it('encrypts RFC 8291 aes128gcm payloads that decrypt back to original JSON', async () => {
    const subscriber = await generateSubscriberKeys();
    const payload = buildDmWebPushPayload({
      sender: { id: bobId, nickname: 'Bob' },
      message: {
        id: 'dm_1',
        conversationKey: `${aliceId}:${bobId}`,
        content: '你好，这是一条加密离线私信！',
      },
    });
    const plaintext = JSON.stringify(payload);
    const encrypted = await encryptWebPushPayload({
      p256dh: subscriber.p256dh,
      auth: subscriber.auth,
      plaintext,
    });

    assert.ok(encrypted.byteLength > 86 + 16);
    const decrypted = await decryptAes128GcmPayload(encrypted, subscriber);
    assert.deepEqual(JSON.parse(decrypted), payload);
  });

  it('validates push endpoints against SSRF and validates p256dh/auth key formats', async () => {
    assert.equal(
      validatePushEndpoint('https://fcm.googleapis.com/fcm/send/abc').ok,
      true,
    );
    assert.equal(
      validatePushEndpoint('http://fcm.googleapis.com/send').ok,
      false,
    );
    assert.equal(validatePushEndpoint('https://127.0.0.1/push').ok, false);
    assert.equal(validatePushEndpoint('https://localhost/push').ok, false);
    assert.equal(
      validatePushEndpoint('https://169.254.169.254/latest').ok,
      false,
    );
    assert.equal(validatePushEndpoint('https://10.0.0.1/push').ok, false);
    assert.equal(validatePushEndpoint('https://[::1]/push').ok, false);

    const subscriber = await generateSubscriberKeys();
    assert.equal(validatePushKeys(subscriber.p256dh, subscriber.auth).ok, true);
    assert.equal(validatePushKeys('invalid', subscriber.auth).ok, false);
    assert.equal(validatePushKeys(subscriber.p256dh, 'short').ok, false);
  });

  it('degrades gracefully when VAPID bindings are unconfigured', async () => {
    assert.equal(isWebPushConfigured({}), false);

    const res = await req('/api/notifications/push-subscription', {
      token: aliceToken,
      envOverrides: {
        VAPID_PUBLIC_KEY: undefined,
        VAPID_PRIVATE_KEY: undefined,
        VAPID_SUBJECT: undefined,
      },
    });
    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      supported: boolean;
      vapidPublicKey: string | null;
    };
    assert.equal(data.supported, false);
    assert.equal(data.vapidPublicKey, null);

    const subscriber = await generateSubscriberKeys();
    const postRes = await req('/api/notifications/push-subscription', {
      method: 'POST',
      token: aliceToken,
      body: {
        endpoint: 'https://fcm.googleapis.com/fcm/send/unconfigured',
        keys: { p256dh: subscriber.p256dh, auth: subscriber.auth },
      },
      envOverrides: {
        VAPID_PUBLIC_KEY: undefined,
        VAPID_PRIVATE_KEY: undefined,
        VAPID_SUBJECT: undefined,
      },
    });
    assert.equal(postRes.status, 503);
  });

  it('supports push subscription CRUD, auth guards, and cross-account endpoint isolation', async () => {
    const unauth = await req('/api/notifications/push-subscription');
    assert.equal(unauth.status, 401);

    const subscriber = await generateSubscriberKeys();
    const endpoint = `https://fcm.googleapis.com/fcm/send/${prefix}_crud`;

    // Reject SSRF endpoint
    const ssrfRes = await req('/api/notifications/push-subscription', {
      method: 'POST',
      token: aliceToken,
      body: {
        endpoint: 'https://127.0.0.1/evil',
        keys: { p256dh: subscriber.p256dh, auth: subscriber.auth },
      },
    });
    assert.equal(ssrfRes.status, 400);

    // Create subscription for Alice
    const createRes = await req('/api/notifications/push-subscription', {
      method: 'POST',
      token: aliceToken,
      body: {
        endpoint,
        keys: { p256dh: subscriber.p256dh, auth: subscriber.auth },
        alerts: { dm: true, mention: true, like: false },
      },
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      ok: boolean;
      subscription: { endpoint: string; alerts: typeof DEFAULT_PUSH_ALERTS };
    };
    assert.equal(created.ok, true);
    assert.equal(created.subscription.alerts.dm, true);
    assert.equal(created.subscription.alerts.like, false);

    // GET returns current subscription + VAPID public key
    const getRes = await req(
      `/api/notifications/push-subscription?endpoint=${encodeURIComponent(endpoint)}`,
      { token: aliceToken },
    );
    assert.equal(getRes.status, 200);
    const statusData = (await getRes.json()) as {
      supported: boolean;
      vapidPublicKey: string;
      subscription: {
        endpoint: string;
        alerts: typeof DEFAULT_PUSH_ALERTS;
      } | null;
      subscriptionCount: number;
    };
    assert.equal(statusData.supported, true);
    assert.equal(statusData.vapidPublicKey, vapid.publicKey);
    assert.equal(statusData.subscription?.endpoint, endpoint);
    assert.equal(statusData.subscriptionCount, 1);

    // PUT updates per-type alert switch
    const putRes = await req('/api/notifications/push-subscription', {
      method: 'PUT',
      token: aliceToken,
      body: { endpoint, alerts: { like: true, comment: false } },
    });
    assert.equal(putRes.status, 200);
    const updated = (await putRes.json()) as {
      subscription: { alerts: typeof DEFAULT_PUSH_ALERTS };
    };
    assert.equal(updated.subscription.alerts.like, true);
    assert.equal(updated.subscription.alerts.comment, false);
    assert.equal(updated.subscription.alerts.mention, true);

    // Cross-account takeover: Bob registers the same browser endpoint -> Alice's row is removed
    const bobTakeoverRes = await req('/api/notifications/push-subscription', {
      method: 'POST',
      token: bobToken,
      body: {
        endpoint,
        keys: { p256dh: subscriber.p256dh, auth: subscriber.auth },
      },
    });
    assert.equal(bobTakeoverRes.status, 201);

    const aliceAfterTakeover = await req(
      `/api/notifications/push-subscription?endpoint=${encodeURIComponent(endpoint)}`,
      { token: aliceToken },
    );
    const aliceData = (await aliceAfterTakeover.json()) as {
      subscription: unknown;
      subscriptionCount: number;
    };
    assert.equal(aliceData.subscription, null);
    assert.equal(aliceData.subscriptionCount, 0);

    // DELETE removes Bob's subscription
    const delRes = await req('/api/notifications/push-subscription', {
      method: 'DELETE',
      token: bobToken,
      body: { endpoint },
    });
    assert.equal(delRes.status, 200);
    const delData = (await delRes.json()) as { ok: boolean; deleted: boolean };
    assert.equal(delData.deleted, true);
  });

  it('reuses existing alerts or falls back to DEFAULT_PUSH_ALERTS when POST /push-subscription omits alerts', async () => {
    const subscriber = await generateSubscriberKeys();
    const endpoint = `https://fcm.googleapis.com/fcm/send/corrupt-alerts-${prefix}`;

    const firstRes = await req('/api/notifications/push-subscription', {
      method: 'POST',
      token: aliceToken,
      body: {
        endpoint,
        keys: { p256dh: subscriber.p256dh, auth: subscriber.auth },
        alerts: { like: true, comment: false },
      },
    });
    assert.equal(firstRes.status, 201);

    // Re-register without alerts -> preserves existing customized alerts
    const refreshRes = await req('/api/notifications/push-subscription', {
      method: 'POST',
      token: aliceToken,
      body: {
        endpoint,
        keys: { p256dh: subscriber.p256dh, auth: subscriber.auth },
      },
    });
    assert.equal(refreshRes.status, 200);
    const refreshed = (await refreshRes.json()) as {
      subscription: { alerts: typeof DEFAULT_PUSH_ALERTS };
    };
    assert.equal(refreshed.subscription.alerts.like, true);
    assert.equal(refreshed.subscription.alerts.comment, false);

    // Corrupt stored alerts_json directly in DB -> POST without alerts falls back to DEFAULT_PUSH_ALERTS
    await db
      .prepare(
        'UPDATE push_subscriptions SET alerts_json = ? WHERE user_id = ? AND endpoint = ?',
      )
      .bind('{corrupted-json', aliceId, endpoint)
      .run();

    const fallbackRes = await req('/api/notifications/push-subscription', {
      method: 'POST',
      token: aliceToken,
      body: {
        endpoint,
        keys: { p256dh: subscriber.p256dh, auth: subscriber.auth },
      },
    });
    assert.equal(fallbackRes.status, 200);
    const fallbackData = (await fallbackRes.json()) as {
      subscription: { alerts: typeof DEFAULT_PUSH_ALERTS };
    };
    assert.deepEqual(fallbackData.subscription.alerts, DEFAULT_PUSH_ALERTS);

    await req('/api/notifications/push-subscription', {
      method: 'DELETE',
      token: aliceToken,
      body: { endpoint },
    });
  });

  it('triggers offline Web Push when delivered === 0 and respects alert toggles, filters, and online status', async () => {
    const subscriber = await generateSubscriberKeys();
    const endpoint = `https://updates.push.services.mozilla.com/wpush/v2/${prefix}_offline`;

    await db
      .prepare(
        `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, alerts_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        `${prefix}_sub_alice`,
        aliceId,
        endpoint,
        subscriber.p256dh,
        subscriber.auth,
        JSON.stringify({ ...DEFAULT_PUSH_ALERTS, mention: true, like: false }),
        now,
        now,
      )
      .run();

    const capturedRequests: Array<{
      url: string;
      headers: Headers;
      body: Uint8Array;
    }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      const headers = new Headers(init?.headers);
      const bodyBytes =
        init?.body instanceof ArrayBuffer
          ? new Uint8Array(init.body)
          : new Uint8Array();
      capturedRequests.push({ url, headers, body: bodyBytes });
      return new Response(null, { status: 201 });
    };

    // 1. Online user (delivered === 1) -> should NOT trigger Web Push
    const onlineHub = createMockRealtimeNamespace({
      deliveredByUserId: { [aliceId]: 1 },
    });
    await createOrUpdateNotification(
      {
        DB: db,
        USER_REALTIME: onlineHub.namespace,
        VAPID_PUBLIC_KEY: vapid.publicKey,
        VAPID_PRIVATE_KEY: vapid.privateKey,
        VAPID_SUBJECT: vapid.subject,
      },
      {
        recipientId: aliceId,
        actorId: bobId,
        type: 'mention',
        postId,
        contentPreview: '在线时 @你',
        webPushFetchImpl: mockFetch,
      },
    );
    assert.equal(capturedRequests.length, 0);

    // 2. Offline user (delivered === 0) with mention enabled -> SHOULD send encrypted Web Push
    const offlineHub = createMockRealtimeNamespace({
      deliveredByUserId: { [aliceId]: 0 },
    });
    await createOrUpdateNotification(
      {
        DB: db,
        USER_REALTIME: offlineHub.namespace,
        VAPID_PUBLIC_KEY: vapid.publicKey,
        VAPID_PRIVATE_KEY: vapid.privateKey,
        VAPID_SUBJECT: vapid.subject,
      },
      {
        recipientId: aliceId,
        actorId: bobId,
        type: 'mention',
        postId,
        contentPreview: '离线时 @提及内容',
        webPushFetchImpl: mockFetch,
      },
    );
    assert.equal(capturedRequests.length, 1);
    assert.equal(capturedRequests[0].url, endpoint);
    assert.equal(
      capturedRequests[0].headers.get('content-encoding'),
      'aes128gcm',
    );
    assert.ok(
      capturedRequests[0].headers.get('authorization')?.startsWith('vapid t='),
    );
    const decryptedJson = JSON.parse(
      await decryptAes128GcmPayload(capturedRequests[0].body, subscriber),
    ) as { title: string; body: string; url: string; type: string };
    assert.equal(decryptedJson.type, 'mention');
    assert.equal(decryptedJson.url, `/posts/${encodeURIComponent(postId)}`);
    assert.ok(decryptedJson.body.includes('离线时 @提及内容'));

    // 3. Offline user with like disabled -> should NOT send Web Push
    capturedRequests.length = 0;
    await createOrUpdateNotification(
      {
        DB: db,
        USER_REALTIME: offlineHub.namespace,
        VAPID_PUBLIC_KEY: vapid.publicKey,
        VAPID_PRIVATE_KEY: vapid.privateKey,
        VAPID_SUBJECT: vapid.subject,
      },
      {
        recipientId: aliceId,
        actorId: bobId,
        type: 'like',
        postId,
        contentPreview: '点赞',
        webPushFetchImpl: mockFetch,
      },
    );
    assert.equal(capturedRequests.length, 0);

    // 4. Filtered-box notification (forNotFollowing = 'filter') -> should NOT send Web Push
    await db
      .prepare(
        `INSERT INTO user_notification_preferences (user_id, for_not_following, updated_at)
         VALUES (?, 'filter', ?)
         ON CONFLICT(user_id) DO UPDATE SET for_not_following = 'filter'`,
      )
      .bind(aliceId, now)
      .run();
    await createOrUpdateNotification(
      {
        DB: db,
        USER_REALTIME: offlineHub.namespace,
        VAPID_PUBLIC_KEY: vapid.publicKey,
        VAPID_PRIVATE_KEY: vapid.privateKey,
        VAPID_SUBJECT: vapid.subject,
      },
      {
        recipientId: aliceId,
        actorId: carolId,
        type: 'mention',
        postId,
        contentPreview: '陌生人 @你',
        webPushFetchImpl: mockFetch,
      },
    );
    assert.equal(capturedRequests.length, 0);
  });

  it('fans out offline new_post Web Push within subrequest budget', async () => {
    const aliceSub = await generateSubscriberKeys();
    const carolSub = await generateSubscriberKeys();
    const aliceEndpoint = `https://fcm.googleapis.com/fcm/send/${prefix}_fanout_alice`;
    const carolEndpoint = `https://fcm.googleapis.com/fcm/send/${prefix}_fanout_carol`;

    // Both Alice and Carol subscribe to Bob's new posts
    await db
      .prepare(
        `INSERT OR REPLACE INTO user_follows (follower_id, following_id, notify_on_post, created_at)
         VALUES (?, ?, 1, ?), (?, ?, 1, ?)`,
      )
      .bind(aliceId, bobId, now, carolId, bobId, now)
      .run();

    await db
      .prepare(`DELETE FROM push_subscriptions WHERE user_id IN (?, ?)`)
      .bind(aliceId, carolId)
      .run();

    await db
      .prepare(
        `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, alerts_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        `${prefix}_fan_a`,
        aliceId,
        aliceEndpoint,
        aliceSub.p256dh,
        aliceSub.auth,
        JSON.stringify({ ...DEFAULT_PUSH_ALERTS, new_post: true }),
        now,
        now,
        `${prefix}_fan_c`,
        carolId,
        carolEndpoint,
        carolSub.p256dh,
        carolSub.auth,
        JSON.stringify({ ...DEFAULT_PUSH_ALERTS, new_post: true }),
        now,
        now,
      )
      .run();

    const sentEndpoints: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      sentEndpoints.push(typeof input === 'string' ? input : input.toString());
      return new Response(null, { status: 201 });
    };

    // Both Alice and Carol are offline; budget allows only 1 Web Push subrequest
    const hub = createMockRealtimeNamespace({
      deliveredByUserId: {},
      onlineUserIds: [],
    });

    const fanoutRes = await fanOutNewPostNotifications(
      {
        DB: db,
        USER_REALTIME: hub.namespace,
        VAPID_PUBLIC_KEY: vapid.publicKey,
        VAPID_PRIVATE_KEY: vapid.privateKey,
        VAPID_SUBJECT: vapid.subject,
      },
      {
        authorId: bobId,
        postId,
        content: '订阅账号新动态推送测试',
        realtimeBudget: new RealtimePushBudget({
          scope: 'web-push-test',
          maxSubrequests: 10,
        }),
        webPushBudget: new WebPushFanoutBudget(1),
        webPushFetchImpl: mockFetch,
      },
    );

    assert.equal(fanoutRes.notifiedCount, 2);
    assert.equal(fanoutRes.webPushSentCount, 1);
    assert.equal(fanoutRes.webPushSkippedBudgetCount, 1);
    assert.equal(sentEndpoints.length, 1);
  });

  it('auto-cleans push subscriptions when push service returns 404 or 410', async () => {
    const sub410 = await generateSubscriberKeys();
    const sub404 = await generateSubscriberKeys();
    const id410 = `${prefix}_exp_410`;
    const id404 = `${prefix}_exp_404`;
    const ep410 = `https://fcm.googleapis.com/fcm/send/${id410}`;
    const ep404 = `https://fcm.googleapis.com/fcm/send/${id404}`;

    await db
      .prepare(
        `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, alerts_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id410,
        aliceId,
        ep410,
        sub410.p256dh,
        sub410.auth,
        JSON.stringify(DEFAULT_PUSH_ALERTS),
        now,
        now,
        id404,
        aliceId,
        ep404,
        sub404.p256dh,
        sub404.auth,
        JSON.stringify(DEFAULT_PUSH_ALERTS),
        now,
        now,
      )
      .run();

    const payload = buildNotificationWebPushPayload({
      id: 'n_exp',
      type: 'comment',
      postId,
      commentId: 'c_1',
      contentPreview: '测试失效清理',
      actor: { id: bobId, nickname: 'Bob' },
    });

    const res410 = await sendWebPushToSubscription(
      {
        DB: db,
        VAPID_PUBLIC_KEY: vapid.publicKey,
        VAPID_PRIVATE_KEY: vapid.privateKey,
        VAPID_SUBJECT: vapid.subject,
      },
      { id: id410, endpoint: ep410, p256dh: sub410.p256dh, auth: sub410.auth },
      payload,
      { fetchImpl: async () => new Response('Gone', { status: 410 }) },
    );
    assert.equal(res410.ok, false);
    assert.equal(res410.expired, true);
    assert.equal(res410.status, 410);

    const res404 = await sendWebPushToSubscription(
      {
        DB: db,
        VAPID_PUBLIC_KEY: vapid.publicKey,
        VAPID_PRIVATE_KEY: vapid.privateKey,
        VAPID_SUBJECT: vapid.subject,
      },
      { id: id404, endpoint: ep404, p256dh: sub404.p256dh, auth: sub404.auth },
      payload,
      { fetchImpl: async () => new Response('Not Found', { status: 404 }) },
    );
    assert.equal(res404.ok, false);
    assert.equal(res404.expired, true);
    assert.equal(res404.status, 404);

    const remaining = await db
      .prepare('SELECT id FROM push_subscriptions WHERE id IN (?, ?)')
      .bind(id410, id404)
      .all<{ id: string }>();
    assert.equal(remaining.results?.length ?? 0, 0);
  });

  it('builds post_edit web-push payload with /posts/:id?history=1 deep-link URL', () => {
    const editPayload = buildNotificationWebPushPayload({
      id: 'n_post_edit',
      type: 'post_edit',
      postId: 'post/123',
      contentPreview: '作者更新了配图',
      actor: { id: aliceId, nickname: 'Alice' },
    });
    assert.equal(editPayload.url, '/posts/post%2F123?history=1');
    assert.equal(editPayload.title, 'Alice 编辑了动态');

    const editWithCommentPayload = buildNotificationWebPushPayload({
      id: 'n_post_edit_cmt',
      type: 'post_edit',
      postId: 'post_456',
      commentId: 'cmt_7',
      contentPreview: '作者更新了正文',
      actor: { id: aliceId, nickname: 'Alice' },
    });
    assert.equal(
      editWithCommentPayload.url,
      '/posts/post_456?commentId=cmt_7&history=1',
    );
  });
});
