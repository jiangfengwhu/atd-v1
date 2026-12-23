import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { Hono } from 'hono';
import {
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

describe('GET /api/link-preview timeout, deduplication, and caching', () => {
  it('aborts a stalled response body stream after 200 OK headers within ~1800ms and cancels the reader', async () => {
    const targetUrl = `https://stalled-${Date.now()}.example.com/article`;
    let streamCancelled = false;

    globalThis.fetch = (async () => {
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
    }) as typeof fetch;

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

    globalThis.fetch = (async () => {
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
    }) as typeof fetch;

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

    globalThis.fetch = (async () => {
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
    }) as typeof fetch;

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
    globalThis.fetch = (async () => {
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
    }) as typeof fetch;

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

  it('blocks CGNAT, TEST-NET, single-label, numeric IP, and all IPv6 hosts without invoking fetch', async () => {
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return new Response('<html><title>Should Not Fetch</title></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    }) as typeof fetch;

    const blockedUrls = [
      'http://100.64.0.1/cgnat',
      'https://192.0.2.1/test-net-1',
      'https://198.51.100.1/test-net-2',
      'https://203.0.113.1/test-net-3',
      'http://intranet/internal-doc',
      'http://box.localdomain/status',
      'http://2130706433/numeric',
      'https://[2606:4700:4700::1111]/public-ipv6',
      'https://[::1]/loopback-ipv6',
    ];

    for (const url of blockedUrls) {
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
      'Blocked SSRF URLs must not invoke upstream fetch',
    );
  });

  it('safely decodes out-of-range entities, mixed-case named entities, and varied meta tags', async () => {
    const targetUrl = `https://entities-${Date.now()}.example.com/article`;

    globalThis.fetch = (async () => {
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
    }) as typeof fetch;

    const res = await app.fetch(createPreviewRequest(targetUrl));
    assert.equal(res.status, 200);
    const data = (await res.json()) as LinkPreviewResponse;
    assert.equal(data.resolved, true);
    assert.equal(data.title, 'Title & &lt;v2&gt; Space');
    assert.equal(data.description, 'Desc "quoted"\'s');
    assert.equal(data.imageUrl, 'https://cdn.example.com/cover.png?a=1&b=2');
  });
});
