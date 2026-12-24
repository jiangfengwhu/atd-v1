import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  DurableObjectNamespace,
} from '@cloudflare/workers-types';
import { app, isSameOriginWebSocketRequest } from '../src/index';
import type { AppEnv } from '../src/types';

function createMockAuthDb(validUser = true): D1Database {
  const db = {
    prepare(query: string) {
      const makeStmt = (params: unknown[]) => ({
        query,
        params,
        bind(...values: unknown[]) {
          return makeStmt(values);
        },
        async first<T = unknown>(): Promise<T | null> {
          if (validUser && query.includes('FROM sessions s')) {
            return {
              session_id: 'sess-1',
              last_active_at: new Date().toISOString(),
              id: 'user-1',
              email: 'ws-test@example.com',
              nickname: 'WS测试用户',
              avatar_seed: 'seed-1',
              created_at: new Date().toISOString(),
              is_private: 0,
              avatar_url: '',
              bio: '',
              banner_url: '',
              links_json: '[]',
              dm_policy: 'everyone',
            } as T;
          }
          return null;
        },
        async run() {
          return { success: true };
        },
      });
      return makeStmt([]) as unknown as D1PreparedStatement;
    },
  } as unknown as D1Database;
  return db;
}

function createMockRealtimeNamespace(calls: string[]): {
  namespace: DurableObjectNamespace;
} {
  const namespace = {
    idFromName(name: string) {
      return { toString: () => `do-${name}` };
    },
    get() {
      return {
        async fetch(req: Request) {
          calls.push(req.url);
          return new Response(null, {
            status: 200,
            headers: { 'X-DO-Forwarded': '1' },
          });
        },
      };
    },
  } as unknown as DurableObjectNamespace;

  return { namespace };
}

describe('isSameOriginWebSocketRequest', () => {
  it('accepts exact same-origin URLs including default port normalization', () => {
    assert.equal(
      isSameOriginWebSocketRequest(
        'http://127.0.0.1:8787/api/ws',
        'http://127.0.0.1:8787',
      ),
      true,
    );
    assert.equal(
      isSameOriginWebSocketRequest(
        'https://example.com/api/ws',
        'https://example.com:443',
      ),
      true,
    );
    assert.equal(
      isSameOriginWebSocketRequest(
        'http://Example.COM:80/api/ws',
        'HTTP://example.com',
      ),
      true,
    );
  });

  it('rejects scheme, host, port mismatches and invalid or opaque origins', () => {
    assert.equal(
      isSameOriginWebSocketRequest(
        'http://127.0.0.1:8787/api/ws',
        'https://127.0.0.1:8787',
      ),
      false,
    );
    assert.equal(
      isSameOriginWebSocketRequest(
        'http://127.0.0.1:8787/api/ws',
        'ws://127.0.0.1:8787',
      ),
      false,
    );
    assert.equal(
      isSameOriginWebSocketRequest(
        'https://example.com/api/ws',
        'http://example.com',
      ),
      false,
    );
    assert.equal(
      isSameOriginWebSocketRequest(
        'http://127.0.0.1:8787/api/ws',
        'http://127.0.0.1:9999',
      ),
      false,
    );
    assert.equal(
      isSameOriginWebSocketRequest(
        'http://127.0.0.1:8787/api/ws',
        'https://evil.example',
      ),
      false,
    );
    assert.equal(
      isSameOriginWebSocketRequest('http://127.0.0.1:8787/api/ws', ''),
      false,
    );
    assert.equal(
      isSameOriginWebSocketRequest('http://127.0.0.1:8787/api/ws', 'null'),
      false,
    );
    assert.equal(
      isSameOriginWebSocketRequest(
        'http://127.0.0.1:8787/api/ws',
        'file:///etc/passwd',
      ),
      false,
    );
    assert.equal(
      isSameOriginWebSocketRequest('http://127.0.0.1:8787/api/ws', 'not-a-url'),
      false,
    );
  });
});

describe('GET /api/ws strict same-origin enforcement', () => {
  it('returns 401 for unauthenticated requests', async () => {
    const calls: string[] = [];
    const { namespace } = createMockRealtimeNamespace(calls);
    const res = await app.fetch(new Request('http://127.0.0.1:8787/api/ws'), {
      DB: createMockAuthDb(false),
      USER_REALTIME: namespace,
    } as AppEnv['Bindings']);

    assert.equal(res.status, 401);
    assert.equal(calls.length, 0);
  });

  it('returns 426 for authenticated non-upgrade requests even without Origin', async () => {
    const calls: string[] = [];
    const { namespace } = createMockRealtimeNamespace(calls);
    const res = await app.fetch(
      new Request('http://127.0.0.1:8787/api/ws', {
        headers: { Cookie: 'session_token=valid-token' },
      }),
      {
        DB: createMockAuthDb(true),
        USER_REALTIME: namespace,
      } as AppEnv['Bindings'],
    );

    assert.equal(res.status, 426);
    assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(calls.length, 0);
  });

  it('returns 403 when Upgrade: websocket lacks Origin or has invalid Origin', async () => {
    const calls: string[] = [];
    const { namespace } = createMockRealtimeNamespace(calls);
    const bindings = {
      DB: createMockAuthDb(true),
      USER_REALTIME: namespace,
    } as AppEnv['Bindings'];

    const missingOriginRes = await app.fetch(
      new Request('http://127.0.0.1:8787/api/ws', {
        headers: {
          Cookie: 'session_token=valid-token',
          Upgrade: 'websocket',
        },
      }),
      bindings,
    );
    assert.equal(missingOriginRes.status, 403);

    const nullOriginRes = await app.fetch(
      new Request('http://127.0.0.1:8787/api/ws', {
        headers: {
          Cookie: 'session_token=valid-token',
          Upgrade: 'websocket',
          Origin: 'null',
        },
      }),
      bindings,
    );
    assert.equal(nullOriginRes.status, 403);
    assert.equal(calls.length, 0);
  });

  it('returns 403 for cross-origin, spoofed X-Forwarded-Host, and scheme mismatch', async () => {
    const calls: string[] = [];
    const { namespace } = createMockRealtimeNamespace(calls);
    const bindings = {
      DB: createMockAuthDb(true),
      USER_REALTIME: namespace,
    } as AppEnv['Bindings'];

    const crossOriginRes = await app.fetch(
      new Request('http://127.0.0.1:8787/api/ws', {
        headers: {
          Cookie: 'session_token=valid-token',
          Upgrade: 'websocket',
          Origin: 'https://example.invalid',
        },
      }),
      bindings,
    );
    assert.equal(crossOriginRes.status, 403);

    const spoofedForwardedHostRes = await app.fetch(
      new Request('http://127.0.0.1:8787/api/ws', {
        headers: {
          Cookie: 'session_token=valid-token',
          Upgrade: 'websocket',
          Origin: 'https://example.invalid',
          'X-Forwarded-Host': 'example.invalid',
        },
      }),
      bindings,
    );
    assert.equal(spoofedForwardedHostRes.status, 403);

    const schemeMismatchRes = await app.fetch(
      new Request('http://127.0.0.1:8787/api/ws', {
        headers: {
          Cookie: 'session_token=valid-token',
          Upgrade: 'websocket',
          Origin: 'https://127.0.0.1:8787',
        },
      }),
      bindings,
    );
    assert.equal(schemeMismatchRes.status, 403);
    assert.equal(calls.length, 0);
  });

  it('forwards same-origin WebSocket requests to USER_REALTIME and ignores spoofed X-Forwarded-Host', async () => {
    const calls: string[] = [];
    const { namespace } = createMockRealtimeNamespace(calls);
    const res = await app.fetch(
      new Request('http://127.0.0.1:8787/api/ws', {
        headers: {
          Cookie: 'session_token=valid-token',
          Upgrade: 'websocket',
          Origin: 'http://127.0.0.1:8787',
          'X-Forwarded-Host': 'attacker.example',
        },
      }),
      {
        DB: createMockAuthDb(true),
        USER_REALTIME: namespace,
      } as AppEnv['Bindings'],
    );

    assert.equal(res.status, 200);
    assert.equal(res.headers.get('X-DO-Forwarded'), '1');
    assert.equal(calls.length, 1);
    assert.equal(calls[0], 'http://127.0.0.1:8787/connect?userId=user-1');
  });
});
