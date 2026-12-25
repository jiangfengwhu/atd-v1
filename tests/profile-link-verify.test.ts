import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  htmlContainsRelMeBacklink,
  isAllowedProfileVerifyUrl,
  normalizeProfileComparisonUrl,
  PROFILE_LINK_VERIFY_MAX_BYTES,
  verifyProfileLinkRelMe,
  verifyProfileLinksRelMe,
} from '../src/lib/profile-link-verify';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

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

function installMockFetch(
  handler: (url: string, init?: RequestInit) => Promise<Response> | Response,
  dohOverrides?: Record<
    string,
    {
      A?: Array<{ type: number; data: string }>;
      AAAA?: Array<{ type: number; data: string }>;
      status?: number;
      httpStatus?: number;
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

describe('profile-link-verify HTML parsing and URL normalization', () => {
  it('matches <a rel="me"> and <link rel="me"> with case-insensitive host, trailing slashes, and multi-token rel', () => {
    const expected = 'https://community.example.com/users/alice_1';

    assert.equal(
      htmlContainsRelMeBacklink(
        '<a href="https://COMMUNITY.example.com/users/alice_1/" rel="nofollow ME noopener">Profile</a>',
        'https://alice.dev/',
        expected,
      ),
      true,
    );

    assert.equal(
      htmlContainsRelMeBacklink(
        '<html><head><link rel="me" href="https://community.example.com/users/alice_1#top"></head></html>',
        'https://alice.dev/',
        expected,
      ),
      true,
    );

    // Relative href resolved against same-origin baseUrl
    assert.equal(
      htmlContainsRelMeBacklink(
        '<a rel=me href="/users/alice_1">Me</a>',
        'https://community.example.com/about',
        expected,
      ),
      true,
    );

    // HTML comments and partial token matches must not match
    assert.equal(
      htmlContainsRelMeBacklink(
        '<!-- <a rel="me" href="https://community.example.com/users/alice_1">commented</a> -->' +
          '<a rel="home theme" href="https://community.example.com/users/alice_1">not me</a>',
        'https://alice.dev/',
        expected,
      ),
      false,
    );
  });

  it('normalizes URLs consistently and rejects non-http protocols', () => {
    assert.equal(
      normalizeProfileComparisonUrl('https://Example.COM:443/users/u1/'),
      'https://example.com/users/u1',
    );
    assert.equal(normalizeProfileComparisonUrl('javascript:alert(1)'), null);
  });

  it('validates allowed public URLs and rejects SSRF targets', () => {
    assert.equal(
      isAllowedProfileVerifyUrl(new URL('https://alice.dev/about')),
      true,
    );
    for (const blocked of [
      'http://localhost/users/1',
      'http://127.0.0.1/profile',
      'http://10.0.0.5/profile',
      'http://169.254.169.254/latest/meta-data/',
      'http://[::1]/profile',
      'https://internal.local/profile',
      'https://service.internal/profile',
      'https://alice.dev:8080/profile',
      'https://user:pass@alice.dev/profile',
    ]) {
      assert.equal(
        isAllowedProfileVerifyUrl(new URL(blocked)),
        false,
        `Expected ${blocked} to be blocked`,
      );
    }
  });
});

describe('verifyProfileLinkRelMe network, redirect, SSRF, timeout, and size cap behavior', () => {
  const profileUrl = 'https://community.example.com/users/alice';
  const fixedNow = new Date('2026-07-01T12:00:00.000Z');

  it('verifies <a rel="me"> and <link rel="me"> on public pages', async () => {
    installMockFetch((url) => {
      if (url === 'https://alice.dev/') {
        return new Response(
          '<!doctype html><html><body><a rel="me" href="https://community.example.com/users/alice">Community</a></body></html>',
          {
            status: 200,
            headers: { 'content-type': 'text/html; charset=utf-8' },
          },
        );
      }
      if (url === 'https://blog.alice.dev/') {
        return new Response(
          '<!doctype html><html><head><link rel="me" href="https://community.example.com/users/alice/"></head></html>',
          {
            status: 200,
            headers: { 'content-type': 'application/xhtml+xml' },
          },
        );
      }
      return new Response('Not found', { status: 404 });
    });

    const aRes = await verifyProfileLinkRelMe('https://alice.dev/', {
      profileUrl,
      now: fixedNow,
    });
    assert.deepEqual(aRes, {
      verified: true,
      verifiedAt: fixedNow.toISOString(),
    });

    const linkRes = await verifyProfileLinkRelMe('https://blog.alice.dev/', {
      profileUrl,
      now: fixedNow,
    });
    assert.deepEqual(linkRes, {
      verified: true,
      verifiedAt: fixedNow.toISOString(),
    });
  });

  it('follows up to 3 redirects and verifies the final page, but fails on >3 hops', async () => {
    installMockFetch((url) => {
      if (url === 'https://hop1.example.com/') {
        return new Response(null, {
          status: 301,
          headers: { location: 'https://hop2.example.com/' },
        });
      }
      if (url === 'https://hop2.example.com/') {
        return new Response(null, {
          status: 302,
          headers: { location: 'https://hop3.example.com/' },
        });
      }
      if (url === 'https://hop3.example.com/') {
        return new Response(
          `<a rel="me" href="${profileUrl}">Verified after redirects</a>`,
          { status: 200, headers: { 'content-type': 'text/html' } },
        );
      }
      if (url === 'https://too-many-0.example.com/') {
        return new Response(null, {
          status: 302,
          headers: { location: 'https://too-many-1.example.com/' },
        });
      }
      if (url === 'https://too-many-1.example.com/') {
        return new Response(null, {
          status: 302,
          headers: { location: 'https://too-many-2.example.com/' },
        });
      }
      if (url === 'https://too-many-2.example.com/') {
        return new Response(null, {
          status: 302,
          headers: { location: 'https://too-many-3.example.com/' },
        });
      }
      if (url === 'https://too-many-3.example.com/') {
        return new Response(null, {
          status: 302,
          headers: { location: 'https://hop3.example.com/' },
        });
      }
      return new Response('Not found', { status: 404 });
    });

    const okRes = await verifyProfileLinkRelMe('https://hop1.example.com/', {
      profileUrl,
      now: fixedNow,
    });
    assert.equal(okRes.verified, true);

    const tooManyRes = await verifyProfileLinkRelMe(
      'https://too-many-0.example.com/',
      { profileUrl, now: fixedNow },
    );
    assert.deepEqual(tooManyRes, {
      verified: false,
      failureCode: 'redirect_error',
    });
  });

  it('returns redirect_error on redirect loop and missing Location header', async () => {
    installMockFetch((url) => {
      if (url === 'https://loop-a.example.com/') {
        return new Response(null, {
          status: 302,
          headers: { location: 'https://loop-b.example.com/' },
        });
      }
      if (url === 'https://loop-b.example.com/') {
        return new Response(null, {
          status: 302,
          headers: { location: 'https://loop-a.example.com/' },
        });
      }
      if (url === 'https://no-location.example.com/') {
        return new Response(null, { status: 302 });
      }
      return new Response('Not found', { status: 404 });
    });

    const loopRes = await verifyProfileLinkRelMe(
      'https://loop-a.example.com/',
      {
        profileUrl,
      },
    );
    assert.deepEqual(loopRes, {
      verified: false,
      failureCode: 'redirect_error',
    });

    const noLocRes = await verifyProfileLinkRelMe(
      'https://no-location.example.com/',
      { profileUrl },
    );
    assert.deepEqual(noLocRes, {
      verified: false,
      failureCode: 'redirect_error',
    });
  });

  it('blocks SSRF via DoH private IP resolution, CNAME to localhost, non-standard port, and redirect to private IP with blocked_or_unsupported_url', async () => {
    let upstreamCalled = false;
    installMockFetch(
      (url) => {
        if (url === 'https://redirect-ssrf.example.com/') {
          return new Response(null, {
            status: 302,
            headers: { location: 'http://169.254.169.254/latest/meta-data/' },
          });
        }
        upstreamCalled = true;
        return new Response(`<a rel="me" href="${profileUrl}">evil</a>`, {
          status: 200,
          headers: { 'content-type': 'text/html' },
        });
      },
      {
        'private-dns.example.com': {
          A: [{ type: 1, data: '10.0.0.12' }],
        },
        'cname-local.example.com': {
          A: [
            { type: 5, data: 'localhost' },
            { type: 1, data: '93.184.216.34' },
          ],
        },
      },
    );

    const nonStandardPortRes = await verifyProfileLinkRelMe(
      'https://alice.dev:8080/',
      { profileUrl },
    );
    assert.deepEqual(nonStandardPortRes, {
      verified: false,
      failureCode: 'blocked_or_unsupported_url',
    });

    const privateDnsRes = await verifyProfileLinkRelMe(
      'https://private-dns.example.com/',
      { profileUrl },
    );
    assert.deepEqual(privateDnsRes, {
      verified: false,
      failureCode: 'blocked_or_unsupported_url',
    });
    assert.equal(JSON.stringify(privateDnsRes).includes('10.0.0.12'), false);

    const cnameRes = await verifyProfileLinkRelMe(
      'https://cname-local.example.com/',
      { profileUrl },
    );
    assert.deepEqual(cnameRes, {
      verified: false,
      failureCode: 'blocked_or_unsupported_url',
    });

    const redirectSsrfRes = await verifyProfileLinkRelMe(
      'https://redirect-ssrf.example.com/',
      { profileUrl },
    );
    assert.deepEqual(redirectSsrfRes, {
      verified: false,
      failureCode: 'blocked_or_unsupported_url',
    });
    assert.equal(
      JSON.stringify(redirectSsrfRes).includes('169.254.169.254'),
      false,
    );
    assert.equal(upstreamCalled, false);
  });

  it('returns dns_error on DoH NXDOMAIN, DoH HTTP failure, or empty DNS records without leaking DoH details', async () => {
    installMockFetch(() => new Response('ok', { status: 200 }), {
      'nxdomain.example.com': { status: 3, A: [] },
      'doh-down.example.com': { httpStatus: 503 },
      'no-records.example.com': { A: [], AAAA: [] },
    });

    for (const host of [
      'nxdomain.example.com',
      'doh-down.example.com',
      'no-records.example.com',
    ]) {
      const res = await verifyProfileLinkRelMe(`https://${host}/`, {
        profileUrl,
      });
      assert.deepEqual(res, {
        verified: false,
        failureCode: 'dns_error',
      });
      assert.equal(JSON.stringify(res).toLowerCase().includes('doh'), false);
    }
  });

  it('degrades cleanly with structured failureCode on timeout, HTTP 403/500, non-HTML, missing rel="me", and oversized HTML > 256 KiB', async () => {
    installMockFetch((url) => {
      if (url === 'https://stalled.example.com/') {
        const body = new ReadableStream<Uint8Array>({
          start() {
            // Never resolves; relies on AbortSignal timeout
          },
        });
        return new Response(body, {
          status: 200,
          headers: { 'content-type': 'text/html' },
        });
      }
      if (url === 'https://forbidden.example.com/') {
        return new Response('Access denied', {
          status: 403,
          headers: { 'content-type': 'text/plain' },
        });
      }
      if (url === 'https://server-error.example.com/') {
        return new Response(`<a rel="me" href="${profileUrl}">err</a>`, {
          status: 500,
          headers: { 'content-type': 'text/html' },
        });
      }
      if (url === 'https://json-only.example.com/') {
        return new Response(
          JSON.stringify({ html: `<a rel="me" href="${profileUrl}">json</a>` }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        );
      }
      if (url === 'https://no-rel-me.example.com/') {
        return new Response('<html><body>Hello world</body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        });
      }
      if (url === 'https://oversized.example.com/') {
        const padding = 'a'.repeat(PROFILE_LINK_VERIFY_MAX_BYTES + 2048);
        return new Response(
          `<html><body>${padding}<a rel="me" href="${profileUrl}">too late</a></body></html>`,
          {
            status: 200,
            headers: { 'content-type': 'text/html' },
          },
        );
      }
      return new Response('Not found', { status: 404 });
    });

    const stalledRes = await verifyProfileLinkRelMe(
      'https://stalled.example.com/',
      { profileUrl, timeoutMs: 120 },
    );
    assert.deepEqual(stalledRes, {
      verified: false,
      failureCode: 'timeout',
    });

    const forbiddenRes = await verifyProfileLinkRelMe(
      'https://forbidden.example.com/',
      { profileUrl },
    );
    assert.deepEqual(forbiddenRes, {
      verified: false,
      failureCode: 'http_error',
      httpStatus: 403,
    });

    const errorRes = await verifyProfileLinkRelMe(
      'https://server-error.example.com/',
      { profileUrl },
    );
    assert.deepEqual(errorRes, {
      verified: false,
      failureCode: 'http_error',
      httpStatus: 500,
    });

    const jsonRes = await verifyProfileLinkRelMe(
      'https://json-only.example.com/',
      { profileUrl },
    );
    assert.deepEqual(jsonRes, {
      verified: false,
      failureCode: 'non_html',
    });

    const missingRelMeRes = await verifyProfileLinkRelMe(
      'https://no-rel-me.example.com/',
      { profileUrl },
    );
    assert.deepEqual(missingRelMeRes, {
      verified: false,
      failureCode: 'missing_rel_me',
    });

    const oversizedRes = await verifyProfileLinkRelMe(
      'https://oversized.example.com/',
      { profileUrl },
    );
    assert.deepEqual(oversizedRes, {
      verified: false,
      failureCode: 'missing_rel_me',
    });
  });

  it('preserves existing verifiedAt for unchanged URLs unless forceReverify is true and returns per-link verificationResults', async () => {
    let fetchCount = 0;
    installMockFetch((url) => {
      fetchCount += 1;
      if (url === 'https://new-site.example.com/') {
        return new Response(`<a rel="me" href="${profileUrl}">new</a>`, {
          status: 200,
          headers: { 'content-type': 'text/html' },
        });
      }
      return new Response('no backlink anymore', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    });

    const existingVerifiedAt = '2026-06-15T08:00:00.000Z';
    const saved = await verifyProfileLinksRelMe(
      [
        { label: 'Renamed Blog', url: 'https://old-site.example.com/' },
        { label: 'New Site', url: 'https://new-site.example.com/' },
      ],
      {
        profileUrl,
        existingLinks: [
          {
            label: 'Old Blog',
            url: 'https://old-site.example.com/',
            verifiedAt: existingVerifiedAt,
          },
        ],
        now: fixedNow,
      },
    );

    assert.equal(fetchCount, 1);
    assert.deepEqual(saved.links, [
      {
        label: 'Renamed Blog',
        url: 'https://old-site.example.com/',
        verifiedAt: existingVerifiedAt,
      },
      {
        label: 'New Site',
        url: 'https://new-site.example.com/',
        verifiedAt: fixedNow.toISOString(),
      },
    ]);
    assert.deepEqual(saved.verificationResults, [
      {
        url: 'https://old-site.example.com/',
        verified: true,
        verifiedAt: existingVerifiedAt,
        checked: false,
      },
      {
        url: 'https://new-site.example.com/',
        verified: true,
        verifiedAt: fixedNow.toISOString(),
        checked: true,
      },
    ]);
    assert.deepEqual(saved.summary, {
      total: 2,
      verified: 2,
      unverified: 0,
    });

    const reverified = await verifyProfileLinksRelMe(saved.links, {
      profileUrl,
      forceReverify: true,
      now: fixedNow,
    });
    assert.equal(fetchCount, 3);
    assert.deepEqual(reverified.links, [
      { label: 'Renamed Blog', url: 'https://old-site.example.com/' },
      {
        label: 'New Site',
        url: 'https://new-site.example.com/',
        verifiedAt: fixedNow.toISOString(),
      },
    ]);
    assert.deepEqual(reverified.verificationResults, [
      {
        url: 'https://old-site.example.com/',
        verified: false,
        checked: true,
        failureCode: 'missing_rel_me',
      },
      {
        url: 'https://new-site.example.com/',
        verified: true,
        verifiedAt: fixedNow.toISOString(),
        checked: true,
      },
    ]);
    assert.deepEqual(reverified.summary, {
      total: 2,
      verified: 1,
      unverified: 1,
    });
  });

  it('stops reading and cancels the stream immediately once a valid rel="me" backlink appears in an early chunk', async () => {
    let chunksPulled = 0;
    let streamCancelled = false;
    const encoder = new TextEncoder();

    installMockFetch((url) => {
      if (url === 'https://early-stop.example.com/') {
        const body = new ReadableStream<Uint8Array>(
          {
            pull(controller) {
              chunksPulled += 1;
              if (chunksPulled === 1) {
                controller.enqueue(
                  encoder.encode(
                    `<!doctype html><html><head><link rel="me" href="${profileUrl}"></head><body>`,
                  ),
                );
                return;
              }
              // Subsequent huge chunks should never be read after early stop
              controller.enqueue(encoder.encode('x'.repeat(32 * 1024)));
            },
            cancel() {
              streamCancelled = true;
            },
          },
          { highWaterMark: 0 },
        );
        return new Response(body, {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        });
      }
      return new Response('Not found', { status: 404 });
    });

    const res = await verifyProfileLinkRelMe(
      'https://early-stop.example.com/',
      {
        profileUrl,
        now: fixedNow,
      },
    );
    assert.deepEqual(res, {
      verified: true,
      verifiedAt: fixedNow.toISOString(),
    });
    assert.equal(chunksPulled, 1);
    assert.equal(streamCancelled, true);
  });

  it('handles rel="me" tags split across UTF-8 chunks, avoids false early-stop inside unclosed comments, and resolves relative href against redirected finalUrl', async () => {
    const encoder = new TextEncoder();

    installMockFetch((url) => {
      if (url === 'https://split-tag.example.com/') {
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(encoder.encode('<html><body><a rel="m'));
            controller.enqueue(
              encoder.encode(`e" href="${profileUrl}">Alice</a></body></html>`),
            );
            controller.close();
          },
        });
        return new Response(body, {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        });
      }
      if (url === 'https://split-comment.example.com/') {
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(
              encoder.encode(
                `<html><body><!-- <a rel="me" href="${profileUrl}">commented</a>`,
              ),
            );
            controller.enqueue(
              encoder.encode(' --> <p>No real backlink</p></body></html>'),
            );
            controller.close();
          },
        });
        return new Response(body, {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        });
      }
      if (url === 'https://redirect-rel.example.com/start') {
        return new Response(null, {
          status: 302,
          headers: { location: 'https://community.example.com/about' },
        });
      }
      if (url === 'https://community.example.com/about') {
        let pulled = 0;
        const body = new ReadableStream<Uint8Array>({
          pull(controller) {
            pulled += 1;
            if (pulled === 1) {
              controller.enqueue(
                encoder.encode(
                  '<html><head><link rel="me" href="/users/alice"></head><body>',
                ),
              );
              return;
            }
            controller.enqueue(encoder.encode('y'.repeat(16 * 1024)));
          },
        });
        return new Response(body, {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        });
      }
      return new Response('Not found', { status: 404 });
    });

    const splitTagRes = await verifyProfileLinkRelMe(
      'https://split-tag.example.com/',
      { profileUrl, now: fixedNow },
    );
    assert.deepEqual(splitTagRes, {
      verified: true,
      verifiedAt: fixedNow.toISOString(),
    });

    const splitCommentRes = await verifyProfileLinkRelMe(
      'https://split-comment.example.com/',
      { profileUrl, now: fixedNow },
    );
    assert.deepEqual(splitCommentRes, {
      verified: false,
      failureCode: 'missing_rel_me',
    });

    const redirectRelRes = await verifyProfileLinkRelMe(
      'https://redirect-rel.example.com/start',
      { profileUrl, now: fixedNow },
    );
    assert.deepEqual(redirectRelRes, {
      verified: true,
      verifiedAt: fixedNow.toISOString(),
    });
  });

  it('shares DNS verification results and deduplicates concurrent DoH queries within a verifyProfileLinksRelMe batch', async () => {
    const dohCountByHost = new Map<string, number>();

    globalThis.fetch = (async (input: Parameters<typeof fetch>[0]) => {
      const urlStr = getRequestUrl(input);
      const parsed = new URL(urlStr);

      if (
        parsed.hostname === 'cloudflare-dns.com' &&
        parsed.pathname === '/dns-query'
      ) {
        const name = (parsed.searchParams.get('name') || '').toLowerCase();
        const type = parsed.searchParams.get('type') === 'AAAA' ? 'AAAA' : 'A';
        dohCountByHost.set(name, (dohCountByHost.get(name) ?? 0) + 1);
        // Add a small async delay so concurrent links hit pendingDnsChecks
        await new Promise((r) => setTimeout(r, 15));
        return type === 'A'
          ? createDohJsonResponse([{ type: 1, data: '93.184.216.34' }])
          : createDohJsonResponse([]);
      }

      return new Response(`<a rel="me" href="${profileUrl}">ok</a>`, {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    }) as typeof fetch;

    const batch = await verifyProfileLinksRelMe(
      [
        { label: 'One', url: 'https://shared.example.com/one' },
        { label: 'Two', url: 'https://shared.example.com/two' },
        { label: 'Three', url: 'https://shared.example.com/three' },
        { label: 'Other', url: 'https://other.example.com/profile' },
      ],
      {
        profileUrl,
        forceReverify: true,
        now: fixedNow,
      },
    );

    assert.deepEqual(batch.summary, { total: 4, verified: 4, unverified: 0 });
    // shared.example.com only performs 1 A + 1 AAAA DoH lookup instead of 6
    assert.equal(dohCountByHost.get('shared.example.com'), 2);
    assert.equal(dohCountByHost.get('other.example.com'), 2);
  });
});
