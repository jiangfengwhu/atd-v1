import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { Hono } from 'hono';
import {
  isAllowedPreviewUrl,
  type LinkPreviewResponse,
  linkPreviewRoutes,
} from '../src/routes/link-preview';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/link-preview', linkPreviewRoutes);

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function createPreviewRequest(targetUrl: string): Request {
  return new Request(
    `https://community.example.com/api/link-preview?url=${encodeURIComponent(targetUrl)}`,
  );
}

function getRequestUrl(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function createDohJsonResponse(
  answers: Array<{ type: number; data: string }>,
  status = 0,
): Response {
  return new Response(
    JSON.stringify({
      Status: status,
      Answer: answers,
    }),
    {
      status: 200,
      headers: { 'content-type': 'application/dns-json' },
    },
  );
}

/**
 * Wraps an upstream fetch mock so DoH queries to `cloudflare-dns.com/dns-query`
 * return a public IPv4 `A` record (`93.184.216.34`) and empty `AAAA` by default,
 * while delegating all non-DoH requests to `handler`.
 */
function installMockFetch(
  handler: (url: string, init?: RequestInit) => Promise<Response> | Response,
  dohOverrides?: Record<
    string,
    {
      A?: Array<{ type: number; data: string }>;
      AAAA?: Array<{ type: number; data: string }>;
      status?: number;
      httpStatus?: number;
      delayMs?: number;
    }
  >,
): void {
  globalThis.fetch = (async (
    input: Parameters<typeof fetch>[0],
    init?: RequestInit,
  ) => {
    const urlStr = getRequestUrl(input);
    const parsed = new URL(urlStr);

    if (
      parsed.hostname === 'cloudflare-dns.com' &&
      parsed.pathname === '/dns-query'
    ) {
      const name = (parsed.searchParams.get('name') || '').toLowerCase();
      const type = parsed.searchParams.get('type') === 'AAAA' ? 'AAAA' : 'A';
      const override = dohOverrides?.[name];

      if (override?.delayMs) {
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(resolve, override.delayMs);
          init?.signal?.addEventListener(
            'abort',
            () => {
              clearTimeout(timer);
              reject(new DOMException('Aborted', 'AbortError'));
            },
            { once: true },
          );
        });
      }

      if (override?.httpStatus && override.httpStatus !== 200) {
        return new Response('DoH error', { status: override.httpStatus });
      }

      if (override) {
        const records =
          type === 'A' ? (override.A ?? []) : (override.AAAA ?? []);
        return createDohJsonResponse(records, override.status ?? 0);
      }

      return type === 'A'
        ? createDohJsonResponse([{ type: 1, data: '93.184.216.34' }])
        : createDohJsonResponse([]);
    }

    return handler(urlStr, init);
  }) as typeof fetch;
}

describe('GET /api/link-preview timeout, deduplication, and caching', () => {
  it('aborts a stalled response body stream after 200 OK headers within ~1800ms and cancels the reader', async () => {
    const targetUrl = `https://stalled-${Date.now()}.example.com/article`;
    let streamCancelled = false;

    installMockFetch(async () => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode('<html><head><title>Partial'),
          );
          // Intentionally never close or enqueue more chunks to simulate a stalled upstream
        },
        cancel() {
          streamCancelled = true;
        },
      });

      return new Response(body, {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
        },
      });
    });

    const startedAt = Date.now();
    const timeoutGuard = new Promise<'TIMED_OUT'>((resolve) => {
      setTimeout(() => resolve('TIMED_OUT'), 3200);
    });

    const outcome = await Promise.race([
      app.fetch(createPreviewRequest(targetUrl)),
      timeoutGuard,
    ]);
    const elapsedMs = Date.now() - startedAt;

    assert.notEqual(
      outcome,
      'TIMED_OUT',
      `Expected stalled body request to abort near 1800ms, but it hung past ${elapsedMs}ms`,
    );

    const res = outcome as Response;
    assert.equal(res.status, 200);
    assert.ok(
      elapsedMs >= 1600 && elapsedMs < 3000,
      `Expected stalled body completion near 1800ms, got ${elapsedMs}ms`,
    );
    assert.equal(
      streamCancelled,
      true,
      'Expected stalled stream to be cancelled',
    );
    assert.equal(
      res.headers.get('cache-control'),
      'public, max-age=60, s-maxage=60',
    );

    const payload = (await res.json()) as LinkPreviewResponse;
    assert.equal(payload.ok, true);
    assert.equal(payload.resolved, false);
    assert.equal(payload.url, targetUrl);
  });

  it('deduplicates 10 concurrent cache misses into a single upstream fetch and returns 600s Cache-Control', async () => {
    const targetUrl = `https://concurrent-${Date.now()}.example.com/post`;
    let fetchCount = 0;

    installMockFetch(async () => {
      fetchCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 120));
      return new Response(
        '<!doctype html><html><head><meta property="og:title" content="Concurrent Title" /><meta property="og:description" content="Deduped description" /><meta property="og:site_name" content="ExampleSite" /></head><body>Hello</body></html>',
        {
          status: 200,
          headers: {
            'content-type': 'text/html; charset=utf-8',
          },
        },
      );
    });

    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        app.fetch(createPreviewRequest(targetUrl)),
      ),
    );

    assert.equal(
      fetchCount,
      1,
      `Expected 10 concurrent cache misses to trigger 1 upstream fetch, got ${fetchCount}`,
    );

    for (const res of responses) {
      assert.equal(res.status, 200);
      assert.equal(
        res.headers.get('cache-control'),
        'public, max-age=600, s-maxage=600',
      );
      const data = (await res.json()) as LinkPreviewResponse;
      assert.equal(data.ok, true);
      assert.equal(data.resolved, true);
      assert.equal(data.title, 'Concurrent Title');
      assert.equal(data.description, 'Deduped description');
      assert.equal(data.siteName, 'ExampleSite');
    }

    // Subsequent cache hit should reuse cached value with 600s Cache-Control and 0 new fetches
    const cachedRes = await app.fetch(createPreviewRequest(targetUrl));
    assert.equal(fetchCount, 1);
    assert.equal(cachedRes.status, 200);
    assert.equal(
      cachedRes.headers.get('cache-control'),
      'public, max-age=600, s-maxage=600',
    );
    const cachedData = (await cachedRes.json()) as LinkPreviewResponse;
    assert.equal(cachedData.title, 'Concurrent Title');
  });

  it('cancels body and sets 60s Cache-Control on non-HTML or non-200 fallback responses', async () => {
    const targetUrl = `https://non-html-${Date.now()}.example.com/file.json`;
    let bodyCancelled = false;

    installMockFetch(async () => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"hello":"world"}'));
        },
        cancel() {
          bodyCancelled = true;
        },
      });
      return new Response(body, {
        status: 200,
        headers: {
          'content-type': 'application/json',
        },
      });
    });

    const res = await app.fetch(createPreviewRequest(targetUrl));
    assert.equal(res.status, 200);
    assert.equal(bodyCancelled, true, 'Expected non-HTML body to be cancelled');
    assert.equal(
      res.headers.get('cache-control'),
      'public, max-age=60, s-maxage=60',
    );
    const data = (await res.json()) as LinkPreviewResponse;
    assert.equal(data.ok, true);
    assert.equal(data.resolved, false);

    // Cached fallback hit should also carry 60s Cache-Control
    const cachedFallbackRes = await app.fetch(createPreviewRequest(targetUrl));
    assert.equal(
      cachedFallbackRes.headers.get('cache-control'),
      'public, max-age=60, s-maxage=60',
    );
  });

  it('omits public Cache-Control on 400 validation errors and blocked private host responses', async () => {
    const invalidRes = await app.fetch(createPreviewRequest('not-a-valid-url'));
    assert.equal(invalidRes.status, 400);
    assert.equal(invalidRes.headers.get('cache-control'), null);

    const privateRes = await app.fetch(
      createPreviewRequest('http://127.0.0.1/secret'),
    );
    assert.equal(privateRes.status, 200);
    assert.equal(privateRes.headers.get('cache-control'), null);
    const privateData = (await privateRes.json()) as LinkPreviewResponse;
    assert.equal(privateData.resolved, false);

    // Redirect to a private host should cancel body and omit Cache-Control
    const redirectUrl = `https://redirect-private-${Date.now()}.example.com/go`;
    let redirectBodyCancelled = false;
    installMockFetch(async () => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('<html>internal</html>'));
        },
        cancel() {
          redirectBodyCancelled = true;
        },
      });
      const res = new Response(body, {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
      Object.defineProperty(res, 'url', {
        value: 'http://127.0.0.1/internal',
      });
      return res;
    });

    const blockedRedirectRes = await app.fetch(
      createPreviewRequest(redirectUrl),
    );
    assert.equal(blockedRedirectRes.status, 200);
    assert.equal(
      redirectBodyCancelled,
      true,
      'Expected redirected blocked-host body to be cancelled',
    );
    assert.equal(blockedRedirectRes.headers.get('cache-control'), null);
    const blockedRedirectData =
      (await blockedRedirectRes.json()) as LinkPreviewResponse;
    assert.equal(blockedRedirectData.resolved, false);
  });

  it('blocks trailing-dot localhost, credentials, non-standard ports, CGNAT, TEST-NET, single-label, numeric IP, and all IPv6 hosts without invoking fetch', async () => {
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return new Response('<html><title>Should Not Fetch</title></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    }) as typeof fetch;

    const blockedUrls = [
      'http://localhost./canary-trailing-dot',
      'http://localhost.:8787/canary-trailing-dot',
      'http://127.0.0.1./canary',
      'http://user:pass@example.com/secret',
      'https://admin@example.com/secret',
      'http://example.com:8080/non-standard-port',
      'https://example.com:8443/non-standard-port',
      'http://example.com:443/mismatched-port',
      'https://example.com:80/mismatched-port',
      'http://100.64.0.1/cgnat',
      'https://192.0.0.1/iana-reserved',
      'https://192.0.2.1/test-net-1',
      'https://198.18.0.1/benchmark',
      'https://198.51.100.1/test-net-2',
      'https://203.0.113.1/test-net-3',
      'http://intranet/internal-doc',
      'http://box.localdomain/status',
      'http://2130706433/numeric',
      'https://[2606:4700:4700::1111]/public-ipv6',
      'https://[::1]/loopback-ipv6',
    ];

    for (const url of blockedUrls) {
      assert.equal(
        isAllowedPreviewUrl(new URL(url)),
        false,
        `Expected isAllowedPreviewUrl to reject: ${url}`,
      );
      const res = await app.fetch(createPreviewRequest(url));
      assert.equal(res.status, 200, `Expected 200 fallback for ${url}`);
      assert.equal(
        res.headers.get('cache-control'),
        null,
        `Expected no Cache-Control for blocked URL ${url}`,
      );
      const data = (await res.json()) as LinkPreviewResponse;
      assert.equal(
        data.resolved,
        false,
        `Expected blocked URL to stay unresolved: ${url}`,
      );
    }

    assert.equal(
      fetchCalled,
      false,
      'Blocked SSRF URLs must not invoke upstream fetch or DoH',
    );
  });

  it('allows explicit standard ports 80 (http) and 443 (https) for public URLs', () => {
    assert.equal(isAllowedPreviewUrl(new URL('http://example.com:80/a')), true);
    assert.equal(
      isAllowedPreviewUrl(new URL('https://example.com:443/b')),
      true,
    );
  });

  it('safely decodes out-of-range entities, mixed-case named entities, and varied meta tags', async () => {
    const targetUrl = `https://entities-${Date.now()}.example.com/article`;

    installMockFetch(async () => {
      return new Response(
        `<!doctype html><html><head>
          <meta content='Title &AMP; &#99999999;&#x110000; &amp;lt;v2&amp;gt;   Space' property='og:title' />
          <meta name=description content="Desc&Nbsp;&Quot;quoted&Quot;&#39;s">
          <meta content="https://cdn.example.com/cover.png?a=1&amp;b=2" property="og:image">
        </head><body></body></html>`,
        {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        },
      );
    });

    const res = await app.fetch(createPreviewRequest(targetUrl));
    assert.equal(res.status, 200);
    const data = (await res.json()) as LinkPreviewResponse;
    assert.equal(data.resolved, true);
    assert.equal(data.title, 'Title & &lt;v2&gt; Space');
    assert.equal(data.description, 'Desc "quoted"\'s');
    assert.equal(data.imageUrl, 'https://cdn.example.com/cover.png?a=1&b=2');
  });
});

describe('GET /api/link-preview manual redirect and DoH SSRF hardening', () => {
  it('uses redirect: manual and blocks 302 redirect to 127.0.0.1 before fetching the target', async () => {
    const startUrl = `https://redir-ssrf-${Date.now()}.example.com/start`;
    const fetchedUrls: string[] = [];
    const seenRedirectModes: Array<string | undefined> = [];

    installMockFetch(async (url, init) => {
      fetchedUrls.push(url);
      seenRedirectModes.push(init?.redirect);
      return new Response(null, {
        status: 302,
        headers: { location: 'http://127.0.0.1/canary-via-redirect' },
      });
    });

    const res = await app.fetch(createPreviewRequest(startUrl));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), null);
    const data = (await res.json()) as LinkPreviewResponse;
    assert.equal(data.resolved, false);
    assert.deepEqual(fetchedUrls, [startUrl]);
    assert.deepEqual(seenRedirectModes, ['manual']);
  });

  it('blocks 302 redirect to non-standard port, credentials URL, or domain resolving to private IP', async () => {
    const ts = Date.now();
    const cases = [
      {
        start: `https://redir-port-${ts}.example.com/a`,
        location: 'http://target.example.com:8080/internal',
      },
      {
        start: `https://redir-cred-${ts}.example.com/b`,
        location: 'https://user:pass@target.example.com/internal',
      },
      {
        start: `https://redir-dns-${ts}.example.com/c`,
        location: `https://evil-private-${ts}.example.com/secret`,
      },
    ];

    for (const tc of cases) {
      const fetchedUrls: string[] = [];
      installMockFetch(
        async (url) => {
          fetchedUrls.push(url);
          return new Response(null, {
            status: 302,
            headers: { location: tc.location },
          });
        },
        {
          [`evil-private-${ts}.example.com`]: {
            A: [{ type: 1, data: '100.64.0.1' }],
          },
        },
      );

      const res = await app.fetch(createPreviewRequest(tc.start));
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('cache-control'), null);
      const data = (await res.json()) as LinkPreviewResponse;
      assert.equal(data.resolved, false);
      assert.deepEqual(
        fetchedUrls,
        [tc.start],
        `Must not fetch blocked redirect target ${tc.location}`,
      );
    }
  });

  it('follows up to 3 public redirects including relative Location headers', async () => {
    const ts = Date.now();
    const host = `redir-ok-${ts}.example.com`;
    const startUrl = `https://${host}/step-0`;
    const fetchedUrls: string[] = [];

    installMockFetch(async (url) => {
      fetchedUrls.push(url);
      if (url.endsWith('/step-0')) {
        return new Response(null, {
          status: 301,
          headers: { location: '/step-1' },
        });
      }
      if (url.endsWith('/step-1')) {
        return new Response(null, {
          status: 302,
          headers: { location: `https://hop2-${ts}.example.com/step-2` },
        });
      }
      if (url.endsWith('/step-2')) {
        return new Response(null, {
          status: 307,
          headers: { location: '/final' },
        });
      }
      return new Response(
        '<html><head><title>Final Page</title><meta property="og:description" content="After 3 hops" /></head></html>',
        {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        },
      );
    });

    const res = await app.fetch(createPreviewRequest(startUrl));
    assert.equal(res.status, 200);
    const data = (await res.json()) as LinkPreviewResponse;
    assert.equal(data.resolved, true);
    assert.equal(data.title, 'Final Page');
    assert.equal(data.description, 'After 3 hops');
    assert.equal(fetchedUrls.length, 4);
  });

  it('fails closed on >3 redirects, redirect loops, and 3xx missing Location header', async () => {
    const ts = Date.now();

    // > 3 redirects
    const tooManyUrl = `https://redir-many-${ts}.example.com/0`;
    let hopCount = 0;
    installMockFetch(async () => {
      hopCount += 1;
      return new Response(null, {
        status: 302,
        headers: { location: `/${hopCount}` },
      });
    });
    const tooManyRes = await app.fetch(createPreviewRequest(tooManyUrl));
    assert.equal(tooManyRes.status, 200);
    assert.equal(
      ((await tooManyRes.json()) as LinkPreviewResponse).resolved,
      false,
    );
    assert.equal(hopCount, 4);

    // Redirect loop
    const loopHost = `redir-loop-${ts}.example.com`;
    const loopUrl = `https://${loopHost}/a`;
    const loopFetched: string[] = [];
    installMockFetch(async (url) => {
      loopFetched.push(url);
      return new Response(null, {
        status: 302,
        headers: { location: url.endsWith('/a') ? '/b' : '/a' },
      });
    });
    const loopRes = await app.fetch(createPreviewRequest(loopUrl));
    assert.equal(loopRes.status, 200);
    assert.equal(
      ((await loopRes.json()) as LinkPreviewResponse).resolved,
      false,
    );
    assert.equal(loopFetched.length, 2);

    // Missing Location header
    const noLocUrl = `https://redir-noloc-${ts}.example.com/start`;
    installMockFetch(async () => new Response(null, { status: 302 }));
    const noLocRes = await app.fetch(createPreviewRequest(noLocUrl));
    assert.equal(noLocRes.status, 200);
    assert.equal(
      ((await noLocRes.json()) as LinkPreviewResponse).resolved,
      false,
    );
  });

  it('blocks domains whose DoH A or AAAA records resolve to private/loopback/ULA/CGNAT IPs before fetching', async () => {
    const ts = Date.now();
    const cases: Array<{
      host: string;
      A?: Array<{ type: number; data: string }>;
      AAAA?: Array<{ type: number; data: string }>;
    }> = [
      {
        host: `dns-loopback-${ts}.example.com`,
        A: [{ type: 1, data: '127.0.0.1' }],
      },
      {
        host: `dns-cgnat-${ts}.example.com`,
        A: [{ type: 1, data: '100.64.0.1' }],
      },
      {
        host: `dns-mixed-aaaa-${ts}.example.com`,
        A: [{ type: 1, data: '93.184.216.34' }],
        AAAA: [{ type: 28, data: '::1' }],
      },
      {
        host: `dns-ula-${ts}.example.com`,
        AAAA: [{ type: 28, data: 'fd12:3456::1' }],
      },
    ];

    for (const tc of cases) {
      let targetFetched = false;
      installMockFetch(
        async () => {
          targetFetched = true;
          return new Response('<html><title>Leaked</title></html>', {
            status: 200,
            headers: { 'content-type': 'text/html' },
          });
        },
        {
          [tc.host]: {
            A: tc.A ?? [],
            AAAA: tc.AAAA ?? [],
          },
        },
      );

      const res = await app.fetch(createPreviewRequest(`https://${tc.host}/`));
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('cache-control'), null);
      const data = (await res.json()) as LinkPreviewResponse;
      assert.equal(data.resolved, false);
      assert.equal(
        targetFetched,
        false,
        `Must not fetch ${tc.host} when DNS resolves to private/reserved IP`,
      );
    }
  });

  it('allows domains with public A and public AAAA records and fails closed on DoH errors/timeouts', async () => {
    const ts = Date.now();
    const dualStackHost = `dns-dualstack-${ts}.example.com`;
    installMockFetch(
      async () =>
        new Response('<html><head><title>Dual Stack OK</title></head></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        }),
      {
        [dualStackHost]: {
          A: [{ type: 1, data: '93.184.216.34' }],
          AAAA: [{ type: 28, data: '2606:2800:220:1:248:1893:25c8:1946' }],
        },
      },
    );

    const okRes = await app.fetch(
      createPreviewRequest(`https://${dualStackHost}/`),
    );
    assert.equal(okRes.status, 200);
    const okData = (await okRes.json()) as LinkPreviewResponse;
    assert.equal(okData.resolved, true);
    assert.equal(okData.title, 'Dual Stack OK');

    // DoH HTTP error fails closed without fetching target
    const dohFailHost = `dns-fail-${ts}.example.com`;
    let fetchedOnDohError = false;
    installMockFetch(
      async () => {
        fetchedOnDohError = true;
        return new Response('<html><title>Should Not Fetch</title></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        });
      },
      {
        [dohFailHost]: {
          httpStatus: 503,
        },
      },
    );

    const failRes = await app.fetch(
      createPreviewRequest(`https://${dohFailHost}/`),
    );
    assert.equal(failRes.status, 200);
    assert.equal(
      ((await failRes.json()) as LinkPreviewResponse).resolved,
      false,
    );
    assert.equal(fetchedOnDohError, false);
  });

  it('strips og:image URLs pointing to blocked hosts, non-standard ports, credentials, or private DNS targets', async () => {
    const ts = Date.now();
    const badImages = [
      'http://localhost./secret.png',
      'http://100.64.0.1/cgnat.png',
      'https://user:pass@cdn.example.com/cred.png',
      'https://cdn.example.com:8443/port.png',
      `https://img-private-${ts}.example.com/rebind.png`,
    ];

    for (let i = 0; i < badImages.length; i++) {
      const targetUrl = `https://img-check-${ts}-${i}.example.com/post`;
      installMockFetch(
        async () =>
          new Response(
            `<html><head><title>Safe Title</title><meta property="og:image" content="${badImages[i]}" /></head></html>`,
            {
              status: 200,
              headers: { 'content-type': 'text/html' },
            },
          ),
        {
          [`img-private-${ts}.example.com`]: {
            A: [{ type: 1, data: '127.0.0.1' }],
          },
        },
      );

      const res = await app.fetch(createPreviewRequest(targetUrl));
      assert.equal(res.status, 200);
      const data = (await res.json()) as LinkPreviewResponse;
      assert.equal(data.resolved, true);
      assert.equal(data.title, 'Safe Title');
      assert.equal(
        data.imageUrl,
        '',
        `Expected unsafe og:image to be stripped: ${badImages[i]}`,
      );
    }
  });
});
