import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { constantTimeEqual, sha256Hex } from '../src/lib/crypto';
import { signalsRoutes } from '../src/routes/signals';
import type { AppEnv, Bindings } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api', signalsRoutes);

describe('shared crypto helpers', () => {
  it('constantTimeEqual compares ASCII and multi-byte UTF-8 strings accurately', () => {
    assert.equal(constantTimeEqual('', ''), true);
    assert.equal(constantTimeEqual('', 'a'), false);
    assert.equal(constantTimeEqual('a', ''), false);
    assert.equal(
      constantTimeEqual('secret-token-123', 'secret-token-123'),
      true,
    );
    assert.equal(
      constantTimeEqual('secret-token-123', 'secret-token-124'),
      false,
    );
    assert.equal(
      constantTimeEqual('secret-token-123', 'secret-token-12'),
      false,
    );
    assert.equal(constantTimeEqual('令牌-🔐-abc', '令牌-🔐-abc'), true);
    assert.equal(constantTimeEqual('令牌-🔐-abc', '令牌-🔑-abc'), false);
    assert.equal(constantTimeEqual('令牌', 'ab'), false);
  });

  it('sha256Hex produces expected lowercase hex digest', async () => {
    const hash = await sha256Hex('ip:127.0.0.1');
    assert.equal(hash.length, 64);
    assert.match(hash, /^[0-9a-f]{64}$/);
    // Known SHA-256 of "abc"
    assert.equal(
      await sha256Hex('abc'),
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});

describe('signals route token auth and caller hashing', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy>>;
  let db: D1Database;

  before(async () => {
    proxy = await getPlatformProxy({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: {
        path: path.resolve(process.cwd(), '.wrangler/state/v3'),
      },
    });
    db = (proxy.env as { DB: D1Database }).DB;
  });

  after(async () => {
    await proxy.dispose();
  });

  function makeEnv(token?: string): Bindings {
    return {
      DB: db,
      ASSETS: {
        fetch: async () => new Response('Not Found', { status: 404 }),
      } as unknown as Bindings['ASSETS'],
      USER_REALTIME: {} as unknown as Bindings['USER_REALTIME'],
      AUTODEV_INGEST_TOKEN: token,
    };
  }

  const protectedEndpoints: Array<{
    name: string;
    makeRequest: (headers?: Record<string, string>) => Request;
  }> = [
    {
      name: 'GET /api/signals/pull',
      makeRequest: (headers) =>
        new Request('http://localhost/api/signals/pull', {
          method: 'GET',
          headers,
        }),
    },
    {
      name: 'POST /api/signals/ack',
      makeRequest: (headers) =>
        new Request('http://localhost/api/signals/ack', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ feedbackIds: [], errorIds: [] }),
        }),
    },
    {
      name: 'POST /api/signals/feedback-reply',
      makeRequest: (headers) =>
        new Request('http://localhost/api/signals/feedback-reply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({}),
        }),
    },
  ];

  for (const endpoint of protectedEndpoints) {
    it(`${endpoint.name} returns 503 when expected token is missing or blank`, async () => {
      for (const expected of [undefined, '', '   ']) {
        const res = await app.fetch(
          endpoint.makeRequest({ 'X-AutoDev-Ingest-Token': 'any-token' }),
          makeEnv(expected),
        );
        assert.equal(res.status, 503);
      }
    });

    it(`${endpoint.name} returns 401 for missing, empty, whitespace, or mismatched token`, async () => {
      const env = makeEnv('expected-secret-token');

      const missingRes = await app.fetch(endpoint.makeRequest(), env);
      assert.equal(missingRes.status, 401);

      const emptyRes = await app.fetch(
        endpoint.makeRequest({ 'X-AutoDev-Ingest-Token': '' }),
        env,
      );
      assert.equal(emptyRes.status, 401);

      const blankRes = await app.fetch(
        endpoint.makeRequest({ 'X-AutoDev-Ingest-Token': '   ' }),
        env,
      );
      assert.equal(blankRes.status, 401);

      const wrongSameLenRes = await app.fetch(
        endpoint.makeRequest({
          'X-AutoDev-Ingest-Token': 'expected-secret-tokeX',
        }),
        env,
      );
      assert.equal(wrongSameLenRes.status, 401);

      const wrongDiffLenRes = await app.fetch(
        endpoint.makeRequest({ 'X-AutoDev-Ingest-Token': 'short' }),
        env,
      );
      assert.equal(wrongDiffLenRes.status, 401);
    });

    it(`${endpoint.name} allows matching token`, async () => {
      const env = makeEnv('expected-secret-token');
      const res = await app.fetch(
        endpoint.makeRequest({
          'X-AutoDev-Ingest-Token': 'expected-secret-token',
        }),
        env,
      );
      assert.notEqual(res.status, 401);
      assert.notEqual(res.status, 503);
      if (endpoint.name === 'POST /api/signals/feedback-reply') {
        // Passes auth and reaches payload validation
        assert.equal(res.status, 400);
      } else {
        assert.equal(res.status, 200);
      }
    });
  }

  it('POST /api/client-errors hashes caller IP with shared sha256Hex', async () => {
    const testIp = '203.0.113.42';
    const expectedHash = (await sha256Hex(`ip:${testIp}`)).slice(0, 24);
    const uniqueMsg = `crypto-reuse-test-${crypto.randomUUID()}`;

    const res = await app.fetch(
      new Request('http://localhost/api/client-errors', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'cf-connecting-ip': testIp,
        },
        body: JSON.stringify({
          errorName: 'TestError',
          message: uniqueMsg,
          route: '/test-crypto',
        }),
      }),
      makeEnv(),
    );

    assert.equal(res.status, 202);
    const data = (await res.json()) as { ok: boolean; id: string };
    assert.equal(data.ok, true);

    try {
      const row = await db
        .prepare('SELECT user_hash FROM autodev_error_queue WHERE id = ?')
        .bind(data.id)
        .first<{ user_hash: string }>();
      assert.equal(row?.user_hash, expectedHash);
    } finally {
      await db
        .prepare('DELETE FROM autodev_error_queue WHERE id = ?')
        .bind(data.id)
        .run();
    }
  });
});
