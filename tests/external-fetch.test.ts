import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  decodeHtmlEntities,
  isBlockedResolvedIp,
  isBlockedSsrfHost,
  isIpv4Literal,
  iterateMetaTags,
  parseMetaTagAttributes,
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
