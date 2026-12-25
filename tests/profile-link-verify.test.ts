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
    assert.equal(tooManyRes.verified, false);
  });

  it('blocks SSRF via DoH private IP resolution, CNAME to localhost, and redirect to private IP', async () => {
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

    const privateDnsRes = await verifyProfileLinkRelMe(
      'https://private-dns.example.com/',
      { profileUrl },
    );
    assert.equal(privateDnsRes.verified, false);

    const cnameRes = await verifyProfileLinkRelMe(
      'https://cname-local.example.com/',
      { profileUrl },
    );
    assert.equal(cnameRes.verified, false);

    const redirectSsrfRes = await verifyProfileLinkRelMe(
      'https://redirect-ssrf.example.com/',
      { profileUrl },
    );
    assert.equal(redirectSsrfRes.verified, false);
    assert.equal(upstreamCalled, false);
  });

  it('degrades cleanly on timeout, non-2xx status, non-HTML content-type, and oversized HTML > 256 KiB', async () => {
    installMockFetch((url) => {
      if (url === 'https://stalled.example.com/') {
        const body = new ReadableStream<Uint8Array>({
          start() {
            // Never resolves; relies on AbortSignal.timeout
          },
        });
        return new Response(body, {
          status: 200,
          headers: { 'content-type': 'text/html' },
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
    assert.equal(stalledRes.verified, false);

    const errorRes = await verifyProfileLinkRelMe(
      'https://server-error.example.com/',
      { profileUrl },
    );
    assert.equal(errorRes.verified, false);

    const jsonRes = await verifyProfileLinkRelMe(
      'https://json-only.example.com/',
      { profileUrl },
    );
    assert.equal(jsonRes.verified, false);

    const oversizedRes = await verifyProfileLinkRelMe(
      'https://oversized.example.com/',
      { profileUrl },
    );
    assert.equal(oversizedRes.verified, false);
  });

  it('preserves existing verifiedAt for unchanged URLs unless forceReverify is true', async () => {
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
    assert.deepEqual(saved, [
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

    const reverified = await verifyProfileLinksRelMe(saved, {
      profileUrl,
      forceReverify: true,
      now: fixedNow,
    });
    assert.equal(fetchCount, 3);
    assert.deepEqual(reverified, [
      { label: 'Renamed Blog', url: 'https://old-site.example.com/' },
      {
        label: 'New Site',
        url: 'https://new-site.example.com/',
        verifiedAt: fixedNow.toISOString(),
      },
    ]);
  });
});
