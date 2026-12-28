import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  assertPublicDnsHost,
  BlockedExternalHostError,
  DnsResolutionError,
  decodeHtmlEntities,
  fetchSafeExternalBytes,
  fetchSafeExternalHtml,
  isAllowedPublicHttpUrl,
  isBlockedResolvedIp,
  isBlockedSsrfHost,
  isIpv4Literal,
  isStandardHttpPort,
  iterateMetaTags,
  normalizeHostname,
  parseMetaTagAttributes,
  queryDohRecords,
} from '../src/lib/external-fetch';
import {
  extractCoverImageFromHtml,
  parseGoogleTrendsRss,
  isBlockedSsrfHost as trendsIsBlockedSsrfHost,
} from '../src/lib/trends';

describe('src/lib/external-fetch SSRF host validation', () => {
  it('blocks private, reserved, CGNAT, TEST-NET, local, single-label, and numeric IP hosts', () => {
    const blockedHosts = [
      '',
      '   ',
      'localhost',
      'localhost.',
      'sub.localhost',
      'printer.local',
      'printer.local.',
      'metadata.google.internal',
      'box.localdomain',
      'box.localdomain.',
      'router.home.arpa',
      'intranet',
      'intranet.',
      '2130706433',
      '0x7f000001',
      '0.0.0.1',
      '10.0.0.1',
      '100.64.0.1',
      '100.127.255.254',
      '127.0.0.1',
      '127.0.0.1.',
      '169.254.169.254',
      '172.16.0.1',
      '172.31.255.254',
      '192.0.0.1',
      '192.0.2.1',
      '192.168.1.1',
      '198.18.0.1',
      '198.19.255.254',
      '198.51.100.1',
      '203.0.113.1',
      '224.0.0.1',
      '240.0.0.1',
      '[not-an-ipv6.example.com]',
    ];

    for (const host of blockedHosts) {
      assert.equal(
        isBlockedSsrfHost(host),
        true,
        `Expected default mode to block: ${host}`,
      );
      assert.equal(
        isBlockedSsrfHost(host, { blockAllIpv6: true }),
        true,
        `Expected blockAllIpv6 mode to block: ${host}`,
      );
    }
  });

  it('allows public domains and public IPv4 literals in both modes', () => {
    const allowedHosts = [
      'example.com',
      'news.example.com.',
      '8.8.8.8',
      '1.1.1.1',
      '100.63.0.1',
      '100.128.0.1',
      '172.32.0.1',
    ];

    for (const host of allowedHosts) {
      assert.equal(
        isBlockedSsrfHost(host),
        false,
        `Expected default mode to allow: ${host}`,
      );
      assert.equal(
        isBlockedSsrfHost(host, { blockAllIpv6: true }),
        false,
        `Expected blockAllIpv6 mode to allow: ${host}`,
      );
    }
  });

  it('distinguishes public vs non-public IPv6 based on blockAllIpv6 option', () => {
    const nonPublicIpv6 = [
      '::',
      '::1',
      '[::1]',
      '::ffff:127.0.0.1',
      '[::ffff:10.0.0.1]',
      'fc00::1',
      'fd12:3456::1',
      'fe80::1',
      'ff02::1',
      '64:ff9b::1',
      '100::1',
      '2001:db8::1',
      '0000::1',
    ];

    for (const ip of nonPublicIpv6) {
      assert.equal(
        isBlockedSsrfHost(ip),
        true,
        `Expected default mode to block non-public IPv6: ${ip}`,
      );
      assert.equal(
        isBlockedSsrfHost(ip, { blockAllIpv6: true }),
        true,
        `Expected blockAllIpv6 mode to block non-public IPv6: ${ip}`,
      );
    }

    const publicIpv6 = [
      '2606:4700:4700::1111',
      '[2606:4700:4700::1111]',
      '2001:4860:4860::8888',
    ];

    for (const ip of publicIpv6) {
      assert.equal(
        isBlockedSsrfHost(ip),
        false,
        `Expected default mode to allow public IPv6: ${ip}`,
      );
      assert.equal(
        isBlockedSsrfHost(ip, { blockAllIpv6: false }),
        false,
        `Expected explicit blockAllIpv6: false to allow public IPv6: ${ip}`,
      );
      assert.equal(
        isBlockedSsrfHost(ip, { blockAllIpv6: true }),
        true,
        `Expected blockAllIpv6: true to block public IPv6: ${ip}`,
      );
    }
  });

  it('re-exports isBlockedSsrfHost from trends.ts with identical default behavior', () => {
    assert.equal(trendsIsBlockedSsrfHost, isBlockedSsrfHost);
    assert.equal(trendsIsBlockedSsrfHost('2606:4700:4700::1111'), false);
    assert.equal(trendsIsBlockedSsrfHost('100.64.0.1'), true);
    assert.equal(trendsIsBlockedSsrfHost('news.example.com'), false);
  });

  it('validates IPv4 literals and resolved DNS IP records via isIpv4Literal and isBlockedResolvedIp', () => {
    assert.equal(isIpv4Literal('1.1.1.1'), true);
    assert.equal(isIpv4Literal('100.64.0.1.'), true);
    assert.equal(isIpv4Literal('example.com'), false);
    assert.equal(isIpv4Literal('::1'), false);

    const blockedIps = [
      '',
      'not-an-ip',
      'example.com',
      '0.0.0.1',
      '10.0.0.1',
      '100.64.0.1',
      '127.0.0.1',
      '169.254.169.254',
      '172.16.0.1',
      '192.0.0.1',
      '192.0.2.1',
      '192.168.1.1',
      '198.18.0.1',
      '198.51.100.1',
      '203.0.113.1',
      '224.0.0.1',
      '::',
      '::1',
      '::127.0.0.1',
      '::ffff:127.0.0.1',
      'fc00::1',
      'fd12:3456::1',
      'fe80::1',
      'fec0::1',
      'ff02::1',
      '2001:db8::1',
    ];
    for (const ip of blockedIps) {
      assert.equal(
        isBlockedResolvedIp(ip),
        true,
        `Expected isBlockedResolvedIp to block: ${ip}`,
      );
    }

    const publicIps = [
      '1.1.1.1',
      '8.8.8.8',
      '93.184.216.34',
      '2606:4700:4700::1111',
      '2606:2800:220:1:248:1893:25c8:1946',
    ];
    for (const ip of publicIps) {
      assert.equal(
        isBlockedResolvedIp(ip),
        false,
        `Expected isBlockedResolvedIp to allow public IP: ${ip}`,
      );
    }
  });
});

describe('src/lib/external-fetch HTML/XML entity decoding', () => {
  it('safely degrades out-of-range and surrogate numeric entities without throwing RangeError', () => {
    assert.equal(
      decodeHtmlEntities('Safe&#99999999;Text&#x110000;End'),
      'SafeTextEnd',
    );
    assert.equal(
      decodeHtmlEntities('Null&#0;Surrogate&#55296;&#xD800;&#xDFFF;OK'),
      'NullSurrogateOK',
    );
    assert.equal(
      decodeHtmlEntities('Overflow&#99999999999999999999999999;Done'),
      'OverflowDone',
    );
    assert.equal(
      decodeHtmlEntities('Emoji &#x1F600; &amp; Max &#x10ffff;'),
      'Emoji 😀 & Max \u{10ffff}',
    );
  });

  it('decodes mixed-case named entities in a single pass without double unescaping', () => {
    assert.equal(
      decodeHtmlEntities('&AMP; &Lt; &GT; &Quot; &Apos; &#39; &Nbsp;ok'),
      "& < > \" ' '  ok",
    );
    assert.equal(
      decodeHtmlEntities('&amp;lt;script&amp;gt;'),
      '&lt;script&gt;',
    );
    assert.equal(decodeHtmlEntities('&amp;#65; &AMP;quot;'), '&#65; &quot;');
  });

  it('supports optional whitespace collapsing', () => {
    assert.equal(
      decodeHtmlEntities('  Hello&nbsp;&nbsp;World \n\t !  '),
      'Hello  World \n\t !',
    );
    assert.equal(
      decodeHtmlEntities('  Hello&nbsp;&nbsp;World \n\t !  ', {
        collapseWhitespace: true,
      }),
      'Hello World !',
    );
  });

  it('prevents RangeError in trends RSS and cover image extraction with invalid numeric entities', () => {
    const html = `<html><head>
      <meta content="https://cdn.example.com/pic.jpg?a=1&AMP;b=2&#99999999;&#x110000;" property="og:image" />
    </head></html>`;
    assert.equal(
      extractCoverImageFromHtml(html, 'https://news.example.com/post'),
      'https://cdn.example.com/pic.jpg?a=1&b=2',
    );

    const rss = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0" xmlns:ht="https://trends.google.com/trending/rss">
        <channel>
          <item>
            <title><![CDATA[AI &AMP; ML &#99999999; &#x110000; &amp;lt;beta&amp;gt;]]></title>
            <ht:approx_traffic>50,000+</ht:approx_traffic>
          </item>
        </channel>
      </rss>`;
    const items = parseGoogleTrendsRss(rss);
    assert.equal(items.length, 1);
    assert.equal(items[0]?.title, 'AI & ML &lt;beta&gt;');
  });
});

describe('src/lib/external-fetch meta tag attribute parsing', () => {
  it('parses varied attribute orders, quote styles, and case variations', () => {
    const attrsDouble = parseMetaTagAttributes(
      '<META CONTENT="Hello &amp; World" PROPERTY="og:title" />',
    );
    assert.deepEqual(attrsDouble, {
      content: 'Hello &amp; World',
      property: 'og:title',
    });

    const attrsSingle = parseMetaTagAttributes(
      "<meta name='twitter:image' content='https://cdn.example.com/a.png'>",
    );
    assert.deepEqual(attrsSingle, {
      name: 'twitter:image',
      content: 'https://cdn.example.com/a.png',
    });

    const attrsUnquoted = parseMetaTagAttributes(
      '<meta name=description content=SummaryText>',
    );
    assert.deepEqual(attrsUnquoted, {
      name: 'description',
      content: 'SummaryText',
    });

    const html = `<!doctype html><html><head>
      <meta content="First" property="og:title">
      <meta name='description' content='Second' />
      <meta name=author content=Alice>
    </head></html>`;
    const tags = Array.from(iterateMetaTags(html));
    assert.equal(tags.length, 3);
    assert.equal(tags[0]?.property, 'og:title');
    assert.equal(tags[0]?.content, 'First');
    assert.equal(tags[1]?.name, 'description');
    assert.equal(tags[1]?.content, 'Second');
    assert.equal(tags[2]?.name, 'author');
    assert.equal(tags[2]?.content, 'Alice');
  });
});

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
  return new Response(JSON.stringify({ Status: status, Answer: answers }), {
    status: 200,
    headers: { 'content-type': 'application/dns-json' },
  });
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
      rawBody?: string;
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
      if (override?.rawBody !== undefined) {
        return new Response(override.rawBody, {
          status: 200,
          headers: { 'content-type': 'application/dns-json' },
        });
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

describe('src/lib/external-fetch public HTTP URL validation helpers', () => {
  it('normalizes hostnames and validates standard HTTP/HTTPS ports and public URLs', () => {
    assert.equal(normalizeHostname('  Example.COM.. '), 'example.com');
    assert.equal(normalizeHostname('[::1]'), '::1');

    assert.equal(isStandardHttpPort(new URL('http://example.com/a')), true);
    assert.equal(isStandardHttpPort(new URL('http://example.com:80/a')), true);
    assert.equal(
      isStandardHttpPort(new URL('https://example.com:443/a')),
      true,
    );
    assert.equal(
      isStandardHttpPort(new URL('http://example.com:443/a')),
      false,
    );
    assert.equal(
      isStandardHttpPort(new URL('https://example.com:80/a')),
      false,
    );
    assert.equal(
      isStandardHttpPort(new URL('https://example.com:8443/a')),
      false,
    );

    assert.equal(
      isAllowedPublicHttpUrl(new URL('https://example.com/article')),
      true,
    );
    assert.equal(
      isAllowedPublicHttpUrl(new URL('http://93.184.216.34:80/page')),
      true,
    );

    const blockedUrls = [
      'ftp://example.com/file',
      'https://user:pass@example.com/secret',
      'https://example.com:8080/port',
      'http://localhost./local',
      'http://127.0.0.1/loopback',
      'http://100.64.0.1/cgnat',
      'https://[2606:4700:4700::1111]/ipv6',
    ];
    for (const url of blockedUrls) {
      assert.equal(
        isAllowedPublicHttpUrl(new URL(url)),
        false,
        `Expected isAllowedPublicHttpUrl to reject: ${url}`,
      );
    }
  });
});

describe('src/lib/external-fetch DoH validation', () => {
  it('throws DnsResolutionError on malformed DoH JSON, non-zero DNS Status, and HTTP errors', async () => {
    installMockFetch(() => new Response('unused'), {
      'malformed.example.com': { rawBody: '{not valid json' },
      'nxdomain.example.com': { status: 3, A: [] },
      'doh-503.example.com': { httpStatus: 503 },
      'empty.example.com': { A: [], AAAA: [] },
    });

    const signal = AbortSignal.timeout(1000);

    await assert.rejects(
      () => queryDohRecords('malformed.example.com', 'A', signal),
      DnsResolutionError,
    );
    await assert.rejects(
      () => queryDohRecords('nxdomain.example.com', 'A', signal),
      DnsResolutionError,
    );
    await assert.rejects(
      () => queryDohRecords('doh-503.example.com', 'A', signal),
      DnsResolutionError,
    );
    await assert.rejects(
      () => assertPublicDnsHost('empty.example.com', signal, new Set()),
      DnsResolutionError,
    );
  });

  it('throws BlockedExternalHostError on blocked CNAME targets or private resolved IPs and caches verified hosts', async () => {
    let dohCalls = 0;
    globalThis.fetch = (async (input: Parameters<typeof fetch>[0]) => {
      dohCalls += 1;
      const parsed = new URL(getRequestUrl(input));
      const name = (parsed.searchParams.get('name') || '').toLowerCase();
      const type = parsed.searchParams.get('type') === 'AAAA' ? 'AAAA' : 'A';
      if (name === 'cname-blocked.example.com') {
        return type === 'A'
          ? createDohJsonResponse([
              { type: 5, data: 'metadata.google.internal' },
              { type: 1, data: '93.184.216.34' },
            ])
          : createDohJsonResponse([]);
      }
      if (name === 'private-ip.example.com') {
        return type === 'A'
          ? createDohJsonResponse([{ type: 1, data: '192.168.1.10' }])
          : createDohJsonResponse([]);
      }
      return type === 'A'
        ? createDohJsonResponse([{ type: 1, data: '93.184.216.34' }])
        : createDohJsonResponse([]);
    }) as typeof fetch;

    const signal = AbortSignal.timeout(1000);
    const verifiedHosts = new Set<string>();

    await assert.rejects(
      () =>
        assertPublicDnsHost('cname-blocked.example.com', signal, verifiedHosts),
      BlockedExternalHostError,
    );
    await assert.rejects(
      () =>
        assertPublicDnsHost('private-ip.example.com', signal, verifiedHosts),
      BlockedExternalHostError,
    );

    const callsBeforePublic = dohCalls;
    await assertPublicDnsHost('public.example.com', signal, verifiedHosts);
    assert.equal(verifiedHosts.has('public.example.com'), true);
    assert.equal(dohCalls, callsBeforePublic + 2);

    // Second check uses verifiedHosts cache without issuing new DoH queries
    await assertPublicDnsHost('public.example.com', signal, verifiedHosts);
    assert.equal(dohCalls, callsBeforePublic + 2);
  });
});

describe('src/lib/external-fetch fetchSafeExternalHtml pipeline', () => {
  it('follows up to 3 redirects and rejects >3 hops or redirect loops with redirect_error', async () => {
    installMockFetch((url) => {
      if (url === 'https://r0.example.com/') {
        return new Response(null, {
          status: 301,
          headers: { location: 'https://r1.example.com/' },
        });
      }
      if (url === 'https://r1.example.com/') {
        return new Response(null, {
          status: 302,
          headers: { location: 'https://r2.example.com/' },
        });
      }
      if (url === 'https://r2.example.com/') {
        return new Response(null, {
          status: 307,
          headers: { location: 'https://r3.example.com/final' },
        });
      }
      if (url === 'https://r3.example.com/final') {
        return new Response('<html><title>OK after 3</title></html>', {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        });
      }
      if (url === 'https://loop.example.com/a') {
        return new Response(null, {
          status: 302,
          headers: { location: '/b' },
        });
      }
      if (url === 'https://loop.example.com/b') {
        return new Response(null, {
          status: 302,
          headers: { location: '/a' },
        });
      }
      if (url.startsWith('https://deep.example.com/')) {
        const step = Number(url.split('/').pop() || '0');
        return new Response(null, {
          status: 302,
          headers: { location: `/${step + 1}` },
        });
      }
      return new Response('Not Found', { status: 404 });
    });

    const okRes = await fetchSafeExternalHtml('https://r0.example.com/', {
      timeoutMs: 1000,
      maxBytes: 4096,
      userAgent: 'TestBot/1.0',
    });
    assert.equal(okRes.ok, true);
    if (okRes.ok) {
      assert.equal(okRes.finalUrl, 'https://r3.example.com/final');
      assert.equal(okRes.html, '<html><title>OK after 3</title></html>');
      assert.equal(okRes.verifiedHosts.has('r3.example.com'), true);
    }

    const loopRes = await fetchSafeExternalHtml('https://loop.example.com/a', {
      timeoutMs: 1000,
      maxBytes: 4096,
      userAgent: 'TestBot/1.0',
    });
    assert.deepEqual(loopRes, { ok: false, reason: 'redirect_error' });

    const tooManyRes = await fetchSafeExternalHtml(
      'https://deep.example.com/0',
      {
        timeoutMs: 1000,
        maxBytes: 4096,
        userAgent: 'TestBot/1.0',
      },
    );
    assert.deepEqual(tooManyRes, { ok: false, reason: 'redirect_error' });
  });

  it('cancels stalled streams on timeout and returns timeout reason', async () => {
    let streamCancelled = false;
    installMockFetch(() => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('<html>partial'));
        },
        cancel() {
          streamCancelled = true;
        },
      });
      return new Response(body, {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    });

    const res = await fetchSafeExternalHtml('https://stalled.example.com/', {
      timeoutMs: 80,
      maxBytes: 4096,
      userAgent: 'TestBot/1.0',
    });
    assert.deepEqual(res, { ok: false, reason: 'timeout' });
    assert.equal(streamCancelled, true);
  });

  it('enforces exact subarray byte truncation, flushes split multi-byte UTF-8 across chunks, and supports stopWhen', async () => {
    // '你' is 3 bytes in UTF-8: [0xe4, 0xbd, 0xa0]
    const fullBytes = new TextEncoder().encode(
      '<head>你好世界</head><body>tail</body>',
    );
    // Split right in the middle of '你' (after first byte of '你')
    const chunk1 = fullBytes.subarray(0, 7);
    const chunk2 = fullBytes.subarray(7);

    installMockFetch((url) => {
      if (url === 'https://utf8.example.com/') {
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(chunk1);
            controller.enqueue(chunk2);
            controller.close();
          },
        });
        return new Response(body, {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        });
      }
      if (url === 'https://truncate.example.com/') {
        // Send a single 20-byte ASCII chunk while maxBytes is 10
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(
              new TextEncoder().encode('0123456789ABCDEFGHIJ'),
            );
            controller.close();
          },
        });
        return new Response(body, {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        });
      }
      if (url === 'https://trailing-flush.example.com/') {
        // Ends with an incomplete 2-byte prefix of a 3-byte UTF-8 char (0xe4, 0xbd)
        // which should be flushed as U+FFFD by trailing decoder.decode()
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new Uint8Array([0x61, 0xe4, 0xbd]));
            controller.close();
          },
        });
        return new Response(body, {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        });
      }
      return new Response('Not Found', { status: 404 });
    });

    const utf8Res = await fetchSafeExternalHtml('https://utf8.example.com/', {
      timeoutMs: 1000,
      maxBytes: 4096,
      userAgent: 'TestBot/1.0',
      stopWhen: (html) => html.includes('</head>'),
    });
    assert.equal(utf8Res.ok, true);
    if (utf8Res.ok) {
      assert.equal(utf8Res.html.includes('你好世界'), true);
      assert.equal(utf8Res.html.includes('</head>'), true);
    }

    const truncRes = await fetchSafeExternalHtml(
      'https://truncate.example.com/',
      {
        timeoutMs: 1000,
        maxBytes: 10,
        userAgent: 'TestBot/1.0',
      },
    );
    assert.equal(truncRes.ok, true);
    if (truncRes.ok) {
      assert.equal(truncRes.html, '0123456789');
      assert.equal(truncRes.html.length, 10);
    }

    const flushRes = await fetchSafeExternalHtml(
      'https://trailing-flush.example.com/',
      {
        timeoutMs: 1000,
        maxBytes: 10,
        userAgent: 'TestBot/1.0',
      },
    );
    assert.equal(flushRes.ok, true);
    if (flushRes.ok) {
      assert.equal(flushRes.html, 'a\uFFFD');
    }
  });

  it('passes redirected finalUrl to stopWhen and shares verifiedHosts/pendingDnsChecks across concurrent fetches', async () => {
    let dohQueries = 0;
    let observedFinalUrl = '';

    globalThis.fetch = (async (input: Parameters<typeof fetch>[0]) => {
      const urlStr = getRequestUrl(input);
      const parsed = new URL(urlStr);

      if (
        parsed.hostname === 'cloudflare-dns.com' &&
        parsed.pathname === '/dns-query'
      ) {
        dohQueries += 1;
        await new Promise((r) => setTimeout(r, 15));
        const type = parsed.searchParams.get('type') === 'AAAA' ? 'AAAA' : 'A';
        return type === 'A'
          ? createDohJsonResponse([{ type: 1, data: '93.184.216.34' }])
          : createDohJsonResponse([]);
      }

      if (urlStr === 'https://dup.example.com/start') {
        return new Response(null, {
          status: 302,
          headers: { location: 'https://dup.example.com/final' },
        });
      }

      return new Response('<html><head><title>OK</title></head></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    }) as typeof fetch;

    const verifiedHosts = new Set<string>();
    const pendingDnsChecks = new Map<string, Promise<void>>();

    const [res1, res2] = await Promise.all([
      fetchSafeExternalHtml('https://dup.example.com/start', {
        timeoutMs: 1000,
        maxBytes: 4096,
        userAgent: 'TestBot/1.0',
        verifiedHosts,
        pendingDnsChecks,
        stopWhen: (html, finalUrl) => {
          observedFinalUrl = finalUrl;
          return html.includes('</head>');
        },
      }),
      fetchSafeExternalHtml('https://dup.example.com/other', {
        timeoutMs: 1000,
        maxBytes: 4096,
        userAgent: 'TestBot/1.0',
        verifiedHosts,
        pendingDnsChecks,
      }),
    ]);

    assert.equal(res1.ok, true);
    assert.equal(res2.ok, true);
    assert.equal(observedFinalUrl, 'https://dup.example.com/final');
    assert.equal(dohQueries, 2);
    assert.equal(pendingDnsChecks.size, 0);
    assert.equal(verifiedHosts.has('dup.example.com'), true);
  });

  it('supports httpsOnly, allowEmptyContentType, injected fetchImpl (DoH rebinding & CNAME), and external signal', async () => {
    let httpTargetFetched = false;
    let rebindTargetFetched = false;
    let cnameTargetFetched = false;

    const customFetch: typeof fetch = async (input, init) => {
      const urlStr = getRequestUrl(input);
      const parsed = new URL(urlStr);

      if (
        parsed.hostname === 'cloudflare-dns.com' &&
        parsed.pathname === '/dns-query'
      ) {
        const name = (parsed.searchParams.get('name') || '').toLowerCase();
        const type = parsed.searchParams.get('type') === 'AAAA' ? 'AAAA' : 'A';
        if (name === 'rebind.example.com') {
          return type === 'A'
            ? createDohJsonResponse([{ type: 1, data: '127.0.0.1' }])
            : createDohJsonResponse([]);
        }
        if (name === 'cname-internal.example.com') {
          return type === 'A'
            ? createDohJsonResponse([
                { type: 5, data: 'metadata.google.internal' },
                { type: 1, data: '93.184.216.34' },
              ])
            : createDohJsonResponse([]);
        }
        return type === 'A'
          ? createDohJsonResponse([{ type: 1, data: '93.184.216.34' }])
          : createDohJsonResponse([]);
      }

      if (urlStr === 'https://downgrade.example.com/start') {
        return new Response(null, {
          status: 302,
          headers: { location: 'http://downgrade.example.com/plain' },
        });
      }
      if (urlStr === 'http://downgrade.example.com/plain') {
        httpTargetFetched = true;
        return new Response('<html><title>HTTP</title></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        });
      }
      if (urlStr === 'https://rebind.example.com/article') {
        rebindTargetFetched = true;
        return new Response('<html></html>', { status: 200 });
      }
      if (urlStr === 'https://cname-internal.example.com/article') {
        cnameTargetFetched = true;
        return new Response('<html></html>', { status: 200 });
      }
      if (urlStr === 'https://empty-ct.example.com/page') {
        return new Response(
          new TextEncoder().encode(
            '<html><head><title>No CT</title></head></html>',
          ),
          {
            status: 200,
          },
        );
      }
      if (urlStr === 'https://slow-abort.example.com/page') {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          });
        });
      }
      return new Response('Not Found', { status: 404 });
    };

    // 1. httpsOnly rejects initial http:// URL and http:// redirect downgrade
    assert.equal(
      isAllowedPublicHttpUrl(new URL('http://example.com/page'), {
        httpsOnly: true,
      }),
      false,
    );
    assert.equal(
      isAllowedPublicHttpUrl(new URL('https://example.com/page'), {
        httpsOnly: true,
      }),
      true,
    );

    const httpInitBlocked = await fetchSafeExternalHtml(
      'http://downgrade.example.com/plain',
      {
        timeoutMs: 1000,
        maxBytes: 4096,
        userAgent: 'TestBot/1.0',
        fetchImpl: customFetch,
        httpsOnly: true,
      },
    );
    assert.deepEqual(httpInitBlocked, {
      ok: false,
      reason: 'blocked_or_unsupported_url',
    });

    const downgradeBlocked = await fetchSafeExternalHtml(
      'https://downgrade.example.com/start',
      {
        timeoutMs: 1000,
        maxBytes: 4096,
        userAgent: 'TestBot/1.0',
        fetchImpl: customFetch,
        httpsOnly: true,
      },
    );
    assert.deepEqual(downgradeBlocked, {
      ok: false,
      reason: 'blocked_or_unsupported_url',
    });
    assert.equal(httpTargetFetched, false);

    // Default httpsOnly: false still permits http:// redirect
    const downgradeAllowed = await fetchSafeExternalHtml(
      'https://downgrade.example.com/start',
      {
        timeoutMs: 1000,
        maxBytes: 4096,
        userAgent: 'TestBot/1.0',
        fetchImpl: customFetch,
      },
    );
    assert.equal(downgradeAllowed.ok, true);
    assert.equal(httpTargetFetched, true);

    // 2. Injected fetchImpl works with assertPublicDnsHost & blocks DNS rebinding + CNAME to internal
    await assert.rejects(
      () =>
        assertPublicDnsHost(
          'rebind.example.com',
          AbortSignal.timeout(1000),
          undefined,
          undefined,
          customFetch,
        ),
      BlockedExternalHostError,
    );

    const rebindRes = await fetchSafeExternalHtml(
      'https://rebind.example.com/article',
      {
        timeoutMs: 1000,
        maxBytes: 4096,
        userAgent: 'TestBot/1.0',
        fetchImpl: customFetch,
        httpsOnly: true,
      },
    );
    assert.deepEqual(rebindRes, {
      ok: false,
      reason: 'blocked_or_unsupported_url',
    });
    assert.equal(rebindTargetFetched, false);

    const cnameRes = await fetchSafeExternalHtml(
      'https://cname-internal.example.com/article',
      {
        timeoutMs: 1000,
        maxBytes: 4096,
        userAgent: 'TestBot/1.0',
        fetchImpl: customFetch,
        httpsOnly: true,
      },
    );
    assert.deepEqual(cnameRes, {
      ok: false,
      reason: 'blocked_or_unsupported_url',
    });
    assert.equal(cnameTargetFetched, false);

    // 3. allowEmptyContentType: false (default) rejects empty Content-Type; true allows it
    const emptyCtRejected = await fetchSafeExternalHtml(
      'https://empty-ct.example.com/page',
      {
        timeoutMs: 1000,
        maxBytes: 4096,
        userAgent: 'TestBot/1.0',
        fetchImpl: customFetch,
      },
    );
    assert.deepEqual(emptyCtRejected, { ok: false, reason: 'non_html' });

    const emptyCtAllowed = await fetchSafeExternalHtml(
      'https://empty-ct.example.com/page',
      {
        timeoutMs: 1000,
        maxBytes: 4096,
        userAgent: 'TestBot/1.0',
        fetchImpl: customFetch,
        allowEmptyContentType: true,
      },
    );
    assert.equal(emptyCtAllowed.ok, true);

    // 4. External AbortSignal (pre-aborted and mid-flight abort)
    const preAborted = new AbortController();
    preAborted.abort();
    const preAbortRes = await fetchSafeExternalHtml(
      'https://empty-ct.example.com/page',
      {
        timeoutMs: 1000,
        maxBytes: 4096,
        userAgent: 'TestBot/1.0',
        fetchImpl: customFetch,
        signal: preAborted.signal,
      },
    );
    assert.deepEqual(preAbortRes, { ok: false, reason: 'timeout' });

    const midController = new AbortController();
    setTimeout(() => midController.abort(), 30);
    const midAbortRes = await fetchSafeExternalHtml(
      'https://slow-abort.example.com/page',
      {
        timeoutMs: 5000,
        maxBytes: 4096,
        userAgent: 'TestBot/1.0',
        fetchImpl: customFetch,
        signal: midController.signal,
      },
    );
    assert.deepEqual(midAbortRes, { ok: false, reason: 'timeout' });
  });
});

describe('src/lib/external-fetch fetchSafeExternalBytes pipeline', () => {
  it('enforces default httpsOnly: true on initial URL and redirects, and allows http:// when httpsOnly: false', async () => {
    let httpTargetFetched = false;
    installMockFetch((url) => {
      if (url === 'https://img-downgrade.example.com/start') {
        return new Response(null, {
          status: 302,
          headers: { location: 'http://img-downgrade.example.com/pic.png' },
        });
      }
      if (url === 'http://img-downgrade.example.com/pic.png') {
        httpTargetFetched = true;
        return new Response(new Uint8Array([1, 2, 3, 4]), {
          status: 200,
          headers: { 'content-type': 'image/png' },
        });
      }
      return new Response('Not Found', { status: 404 });
    });

    const initialHttpBlocked = await fetchSafeExternalBytes(
      'http://img-downgrade.example.com/pic.png',
      {
        timeoutMs: 1000,
        maxBytes: 64,
        userAgent: 'TestBot/1.0',
      },
    );
    assert.deepEqual(initialHttpBlocked, {
      ok: false,
      reason: 'blocked_or_unsupported_url',
    });

    const redirectDowngradeBlocked = await fetchSafeExternalBytes(
      'https://img-downgrade.example.com/start',
      {
        timeoutMs: 1000,
        maxBytes: 64,
        userAgent: 'TestBot/1.0',
      },
    );
    assert.deepEqual(redirectDowngradeBlocked, {
      ok: false,
      reason: 'blocked_or_unsupported_url',
    });
    assert.equal(httpTargetFetched, false);

    const httpExplicitlyAllowed = await fetchSafeExternalBytes(
      'https://img-downgrade.example.com/start',
      {
        timeoutMs: 1000,
        maxBytes: 64,
        userAgent: 'TestBot/1.0',
        httpsOnly: false,
        requiredContentTypePrefix: 'image/',
      },
    );
    assert.equal(httpExplicitlyAllowed.ok, true);
    assert.equal(httpTargetFetched, true);
    if (httpExplicitlyAllowed.ok) {
      assert.deepEqual(Array.from(httpExplicitlyAllowed.bytes), [1, 2, 3, 4]);
      assert.equal(
        httpExplicitlyAllowed.finalUrl,
        'http://img-downgrade.example.com/pic.png',
      );
    }
  });

  it('detects redirect loops and excessive redirect hops with redirect_error', async () => {
    installMockFetch((url) => {
      if (url === 'https://img-loop.example.com/a') {
        return new Response(null, {
          status: 302,
          headers: { location: '/b' },
        });
      }
      if (url === 'https://img-loop.example.com/b') {
        return new Response(null, {
          status: 302,
          headers: { location: '/a' },
        });
      }
      if (url.startsWith('https://img-deep.example.com/')) {
        const step = Number(url.split('/').pop() || '0');
        return new Response(null, {
          status: 302,
          headers: { location: `/${step + 1}` },
        });
      }
      return new Response('Not Found', { status: 404 });
    });

    const loopRes = await fetchSafeExternalBytes(
      'https://img-loop.example.com/a',
      {
        timeoutMs: 1000,
        maxBytes: 64,
        userAgent: 'TestBot/1.0',
      },
    );
    assert.deepEqual(loopRes, { ok: false, reason: 'redirect_error' });

    const tooManyRes = await fetchSafeExternalBytes(
      'https://img-deep.example.com/0',
      {
        timeoutMs: 1000,
        maxBytes: 64,
        userAgent: 'TestBot/1.0',
        maxRedirects: 2,
      },
    );
    assert.deepEqual(tooManyRes, { ok: false, reason: 'redirect_error' });
  });

  it('cancels the 416 response body and retries once without Range header when fallbackOn416 is enabled', async () => {
    const observedRanges: Array<string | null> = [];
    let firstBodyCancelled = false;
    let firstBodyCancelledBeforeRetry = false;

    installMockFetch((url, init) => {
      if (url !== 'https://range.example.com/cover.webp') {
        return new Response('Not Found', { status: 404 });
      }
      const headers = new Headers(init?.headers);
      const rangeHeader = headers.get('range');
      observedRanges.push(rangeHeader);

      if (rangeHeader) {
        const body416 = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(
              new TextEncoder().encode('Range Not Satisfiable'),
            );
          },
          cancel() {
            firstBodyCancelled = true;
          },
        });
        return new Response(body416, { status: 416 });
      }

      firstBodyCancelledBeforeRetry = firstBodyCancelled;
      return new Response(new Uint8Array([10, 20, 30, 40, 50, 60]), {
        status: 200,
        headers: { 'content-type': 'image/webp' },
      });
    });

    const verifiedHosts = new Set<string>();
    const res = await fetchSafeExternalBytes(
      'https://range.example.com/cover.webp',
      {
        timeoutMs: 1000,
        maxBytes: 4,
        userAgent: 'TestBot/1.0',
        rangeHeader: 'bytes=0-1023',
        requiredContentTypePrefix: 'image/',
        verifiedHosts,
      },
    );

    assert.equal(res.ok, true);
    assert.deepEqual(observedRanges, ['bytes=0-1023', null]);
    assert.equal(firstBodyCancelled, true);
    assert.equal(firstBodyCancelledBeforeRetry, true);
    assert.equal(verifiedHosts.has('range.example.com'), true);
    if (res.ok) {
      assert.equal(res.status, 200);
      assert.equal(res.contentType, 'image/webp');
      assert.deepEqual(Array.from(res.bytes), [10, 20, 30, 40]);
    }

    // When fallbackOn416 is false, 416 returns http_error without retry
    observedRanges.length = 0;
    const noFallbackRes = await fetchSafeExternalBytes(
      'https://range.example.com/cover.webp',
      {
        timeoutMs: 1000,
        maxBytes: 4,
        userAgent: 'TestBot/1.0',
        rangeHeader: 'bytes=0-1023',
        fallbackOn416: false,
      },
    );
    assert.deepEqual(noFallbackRes, {
      ok: false,
      reason: 'http_error',
      httpStatus: 416,
    });
    assert.deepEqual(observedRanges, ['bytes=0-1023']);
  });

  it('cancels stalled binary streams on timeout and honors external AbortSignal and content-type prefix checks', async () => {
    let streamCancelled = false;
    installMockFetch((url, init) => {
      if (url === 'https://stalled-bin.example.com/image.png') {
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
          },
          cancel() {
            streamCancelled = true;
          },
        });
        return new Response(body, {
          status: 200,
          headers: { 'content-type': 'image/png' },
        });
      }
      if (url === 'https://wrong-ct.example.com/image.png') {
        return new Response('not an image', {
          status: 200,
          headers: { 'content-type': 'text/plain; charset=utf-8' },
        });
      }
      if (url === 'https://slow-bin.example.com/image.png') {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          });
        });
      }
      return new Response('Not Found', { status: 404 });
    });

    const timeoutRes = await fetchSafeExternalBytes(
      'https://stalled-bin.example.com/image.png',
      {
        timeoutMs: 80,
        maxBytes: 1024,
        userAgent: 'TestBot/1.0',
      },
    );
    assert.deepEqual(timeoutRes, { ok: false, reason: 'timeout' });
    assert.equal(streamCancelled, true);

    const invalidCtRes = await fetchSafeExternalBytes(
      'https://wrong-ct.example.com/image.png',
      {
        timeoutMs: 1000,
        maxBytes: 1024,
        userAgent: 'TestBot/1.0',
        requiredContentTypePrefix: 'image/',
      },
    );
    assert.deepEqual(invalidCtRes, {
      ok: false,
      reason: 'invalid_content_type',
      httpStatus: 200,
      contentType: 'text/plain; charset=utf-8',
    });

    const midController = new AbortController();
    setTimeout(() => midController.abort(), 30);
    const abortRes = await fetchSafeExternalBytes(
      'https://slow-bin.example.com/image.png',
      {
        timeoutMs: 5000,
        maxBytes: 1024,
        userAgent: 'TestBot/1.0',
        signal: midController.signal,
      },
    );
    assert.deepEqual(abortRes, { ok: false, reason: 'timeout' });
  });
});
