import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  hasExplicitProfileUrlPrefix,
  inferDefaultProfileFieldType,
  isProfileLinkUrlItem,
  parseProfileLinksJson,
  sanitizeProfileLinks,
} from '../shared/profile-links';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { buildUserSeoDocument } from '../src/lib/edge-seo';
import { verifyProfileLinksRelMe } from '../src/lib/profile-link-verify';
import {
  authRoutes,
  resetProfileLinkVerifyCooldownForTests,
} from '../src/routes/auth';
import { postRoutes } from '../src/routes/posts';
import { searchRoutes } from '../src/routes/search';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);
app.route('/api/posts', postRoutes);
app.route('/api/search', searchRoutes);

describe('shared/profile-links unified custom profile fields', () => {
  it('supports up to 4 mixed plain-text and http/https URL fields while preserving order', () => {
    const res = sanitizeProfileLinks([
      { label: '所在地', url: '上海 · 浦东' },
      { label: '代词', value: '他 / 她' },
      { label: 'GitHub', url: 'github.com/botuser', type: 'url' },
      { label: '个人博客', url: 'https://blog.example.com/about' },
    ]);

    assert.equal(res.ok, true);
    if (res.ok) {
      assert.deepEqual(res.links, [
        { label: '所在地', url: '上海 · 浦东', type: 'text' },
        { label: '代词', url: '他 / 她', type: 'text' },
        { label: 'GitHub', url: 'https://github.com/botuser' },
        { label: '个人博客', url: 'https://blog.example.com/about' },
      ]);
      assert.equal(isProfileLinkUrlItem(res.links[0]), false);
      assert.equal(isProfileLinkUrlItem(res.links[1]), false);
      assert.equal(isProfileLinkUrlItem(res.links[2]), true);
      assert.equal(isProfileLinkUrlItem(res.links[3]), true);
    }
  });

  it('defaults dot-containing plain text without http/https/www prefix to text and honors explicit type overrides', () => {
    assert.equal(hasExplicitProfileUrlPrefix('Node.js'), false);
    assert.equal(hasExplicitProfileUrlPrefix('www.example.com'), true);
    assert.equal(inferDefaultProfileFieldType('Node.js'), 'text');
    assert.equal(inferDefaultProfileFieldType('Vue.js'), 'text');
    assert.equal(inferDefaultProfileFieldType('Next.js'), 'text');
    assert.equal(inferDefaultProfileFieldType('v2.0'), 'text');
    assert.equal(inferDefaultProfileFieldType('www.example.com'), 'url');
    assert.equal(inferDefaultProfileFieldType('https://example.com'), 'url');

    // Without explicit type, dot-containing text stays plain text while www./http/https auto-classify as URL
    const implicitRes = sanitizeProfileLinks([
      { label: '技术栈', url: 'Node.js' },
      { label: '框架', url: 'Vue.js' },
      { label: '版本', url: 'v2.0' },
      { label: '官网', url: 'www.example.com' },
    ]);
    assert.equal(implicitRes.ok, true);
    if (implicitRes.ok) {
      assert.deepEqual(implicitRes.links, [
        { label: '技术栈', url: 'Node.js', type: 'text' },
        { label: '框架', url: 'Vue.js', type: 'text' },
        { label: '版本', url: 'v2.0', type: 'text' },
        { label: '官网', url: 'https://www.example.com/' },
      ]);
    }

    // Explicit type='text' keeps https:// text as plain text; explicit type='url' normalizes bare domains
    const explicitRes = sanitizeProfileLinks([
      { label: '示例地址', url: 'https://example.com/demo', type: 'text' },
      { label: '主页', url: 'example.com', type: 'url' },
    ]);
    assert.equal(explicitRes.ok, true);
    if (explicitRes.ok) {
      assert.deepEqual(explicitRes.links, [
        { label: '示例地址', url: 'https://example.com/demo', type: 'text' },
        { label: '主页', url: 'https://example.com/' },
      ]);
      assert.equal(isProfileLinkUrlItem(explicitRes.links[0]), false);
      assert.equal(isProfileLinkUrlItem(explicitRes.links[1]), true);
    }

    // Security guardrails still apply when type='text'
    assert.equal(
      sanitizeProfileLinks([
        { label: 'XSS', url: 'javascript:alert(1)', type: 'text' },
      ]).ok,
      false,
    );
    assert.equal(
      sanitizeProfileLinks([
        { label: 'Data', url: 'data:text/html,1', type: 'text' },
      ]).ok,
      false,
    );
    assert.equal(
      sanitizeProfileLinks([
        { label: 'Ctrl', url: 'Node.js\u0007', type: 'text' },
      ]).ok,
      false,
    );

    // Invalid explicit type or invalid URL when type='url' is rejected
    assert.equal(
      sanitizeProfileLinks([
        { label: 'BadType', url: 'Node.js', type: 'markdown' },
      ]).ok,
      false,
    );
    assert.equal(
      sanitizeProfileLinks([
        { label: 'BadUrl', url: 'notadomain', type: 'url' },
      ]).ok,
      false,
    );

    // parseProfileLinksJson preserves both legacy https URLs (without type) and explicit text with https://
    const parsed = parseProfileLinksJson(
      JSON.stringify([
        {
          label: '历史外链',
          url: 'https://legacy.example.com/',
          verifiedAt: '2026-06-01T10:00:00.000Z',
        },
        {
          label: '纯文本示例',
          url: 'https://example.com/demo',
          type: 'text',
          verifiedAt: '2026-06-01T10:00:00.000Z',
        },
        { label: '技术栈', url: 'Node.js', type: 'text' },
      ]),
    );
    assert.deepEqual(parsed, [
      {
        label: '历史外链',
        url: 'https://legacy.example.com/',
        verifiedAt: '2026-06-01T10:00:00.000Z',
      },
      { label: '纯文本示例', url: 'https://example.com/demo', type: 'text' },
      { label: '技术栈', url: 'Node.js', type: 'text' },
    ]);
  });

  it('allows plain text with colons/spaces/punctuation while rejecting dangerous schemes, control chars, blank values, and missing plain-text labels', () => {
    const okText = sanitizeProfileLinks([
      { label: '时区', url: 'UTC+8: 北京时间' },
      { label: '技术栈', url: 'TypeScript / Cloudflare Workers & D1' },
    ]);
    assert.equal(okText.ok, true);

    const invalidCases: Array<{ name: string; input: unknown }> = [
      {
        name: 'plain text without label',
        input: [{ label: '   ', url: '北京' }],
      },
      {
        name: 'empty value',
        input: [{ label: '所在地', url: '   ' }],
      },
      {
        name: 'control character in value',
        input: [{ label: '所在地', url: '上海\u0007' }],
      },
      {
        name: 'control character in label',
        input: [{ label: '所在\n地', url: '上海' }],
      },
      {
        name: 'javascript scheme',
        input: [{ label: 'XSS', url: 'javascript:alert(1)' }],
      },
      {
        name: 'data scheme',
        input: [{ label: 'Data', url: 'data:text/html,<script>1</script>' }],
      },
      {
        name: 'protocol-relative URL',
        input: [{ label: 'Proto', url: '//evil.example.com' }],
      },
      {
        name: 'invalid https URL with spaces',
        input: [{ label: 'BadUrl', url: 'https://example.com/has space' }],
      },
      {
        name: 'invalid localhost URL',
        input: [{ label: 'Local', url: 'https://localhost/test' }],
      },
    ];

    for (const tc of invalidCases) {
      const res = sanitizeProfileLinks(tc.input);
      assert.equal(res.ok, false, `Expected "${tc.name}" to be rejected`);
    }
  });

  it('strips forged verifiedAt on plain-text entries in both sanitizeProfileLinks and parseProfileLinksJson, while keeping legacy URL verifiedAt', () => {
    const sanitized = sanitizeProfileLinks([
      {
        label: '所在地',
        url: '北京',
        verifiedAt: '2026-07-01T00:00:00.000Z',
      },
    ]);
    assert.equal(sanitized.ok, true);
    if (sanitized.ok) {
      assert.equal('verifiedAt' in sanitized.links[0], false);
    }

    const parsed = parseProfileLinksJson(
      JSON.stringify([
        {
          label: '所在地',
          url: '北京',
          type: 'text',
          verifiedAt: '2026-07-01T00:00:00.000Z',
        },
        {
          label: 'GitHub',
          url: 'https://github.com/legacy',
          verifiedAt: '2026-06-01T10:00:00.000Z',
        },
      ]),
    );
    assert.deepEqual(parsed, [
      { label: '所在地', url: '北京', type: 'text' },
      {
        label: 'GitHub',
        url: 'https://github.com/legacy',
        verifiedAt: '2026-06-01T10:00:00.000Z',
      },
    ]);
  });
});

describe('Selective rel="me" verification skips plain-text fields', () => {
  it('never fetches plain-text fields and excludes them from verificationResults and summary', async () => {
    const originalFetch = globalThis.fetch;
    const fetchedUrls: string[] = [];

    globalThis.fetch = (async (input: Parameters<typeof fetch>[0]) => {
      const urlStr =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      fetchedUrls.push(urlStr);
      const parsed = new URL(urlStr);
      if (
        parsed.hostname === 'cloudflare-dns.com' &&
        parsed.pathname === '/dns-query'
      ) {
        const type = parsed.searchParams.get('type') === 'AAAA' ? 'AAAA' : 'A';
        return new Response(
          JSON.stringify({
            Status: 0,
            Answer: type === 'A' ? [{ type: 1, data: '93.184.216.34' }] : [],
          }),
          { status: 200, headers: { 'content-type': 'application/dns-json' } },
        );
      }
      if (urlStr === 'https://verified.example.com/') {
        return new Response(
          '<html><body><a rel="me" href="https://community.example.com/users/u1">Me</a></body></html>',
          { status: 200, headers: { 'content-type': 'text/html' } },
        );
      }
      return new Response('Not found', { status: 404 });
    }) as typeof fetch;

    try {
      const batch = await verifyProfileLinksRelMe(
        [
          { label: '所在地', url: '北京', type: 'text' },
          { label: '主页', url: 'https://verified.example.com/' },
          { label: '技术栈', url: 'TypeScript / Workers', type: 'text' },
        ],
        {
          profileUrl: 'https://community.example.com/users/u1',
          forceReverify: true,
          now: new Date('2026-08-01T00:00:00.000Z'),
        },
      );

      assert.equal(batch.links.length, 3);
      assert.deepEqual(batch.links[0], {
        label: '所在地',
        url: '北京',
        type: 'text',
      });
      assert.equal(batch.links[1].verifiedAt, '2026-08-01T00:00:00.000Z');
      assert.deepEqual(batch.links[2], {
        label: '技术栈',
        url: 'TypeScript / Workers',
        type: 'text',
      });
      assert.equal(batch.verificationResults.length, 1);
      assert.equal(
        batch.verificationResults[0].url,
        'https://verified.example.com/',
      );
      assert.equal(batch.verificationResults[0].verified, true);
      assert.deepEqual(batch.summary, { total: 1, verified: 1, unverified: 0 });
      assert.ok(
        fetchedUrls.every(
          (u) =>
            u.startsWith('https://cloudflare-dns.com/') ||
            u === 'https://verified.example.com/',
        ),
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe('Custom profile fields, SEO isolation, and BotBadge API propagation', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `botfields_${Date.now()}`;
  const botUserId = `${prefix}_bot`;
  const officialId = `${prefix}_official`;
  const botToken = `${prefix}_bot_tok`;
  const officialToken = `${prefix}_official_tok`;
  const botNickname = `BotSync_${prefix.slice(-5)}`;
  const postId = `${prefix}_post_1`;
  const nowIso = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  async function req(
    pathname: string,
    options: {
      method?: string;
      token?: string;
      body?: unknown;
    } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    return app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: options.method ?? 'GET',
        headers,
        body:
          options.body !== undefined ? JSON.stringify(options.body) : undefined,
      }),
      { DB: db },
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    for (const u of [
      { id: botUserId, nick: botNickname, token: botToken },
      {
        id: officialId,
        nick: `OfficialBotTest_${prefix.slice(-5)}`,
        token: officialToken,
      },
    ]) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.com`,
          u.nick,
          u.nick.toLowerCase(),
          `seed_${u.id}`,
          nowIso,
          nowIso,
        )
        .run();

      const tokenHash = await sha256Hex(u.token);
      await db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), u.id, tokenHash, futureExp, nowIso)
        .run();
    }

    await db
      .prepare(
        `INSERT INTO official_accounts (user_id, handle, badge_label, created_at)
         VALUES (?, ?, ?, ?)`,
      )
      .bind(officialId, `official_bot_${prefix.slice(-5)}`, '官方', nowIso)
      .run();

    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', 'public', ?, ?)`,
      )
      .bind(
        postId,
        botUserId,
        `Automated release digest ${prefix}`,
        nowIso,
        nowIso,
      )
      .run();
  });

  after(async () => {
    await db.batch([
      db.prepare('DELETE FROM posts WHERE id = ?').bind(postId),
      db
        .prepare('DELETE FROM official_accounts WHERE user_id = ?')
        .bind(officialId),
      db
        .prepare('DELETE FROM sessions WHERE user_id IN (?, ?)')
        .bind(botUserId, officialId),
      db
        .prepare('DELETE FROM user_profiles WHERE user_id IN (?, ?)')
        .bind(botUserId, officialId),
      db
        .prepare('DELETE FROM users WHERE id IN (?, ?)')
        .bind(botUserId, officialId),
    ]);
    await disposeProxy();
  });

  it('persists mixed custom fields + isBot toggle and propagates isBot across auth, users, hover card, posts, and search', async () => {
    resetProfileLinkVerifyCooldownForTests();

    // Reject non-boolean isBot
    const badBotRes = await req('/api/auth/profile', {
      method: 'PATCH',
      token: botToken,
      body: { isBot: 'yes' },
    });
    assert.equal(badBotRes.status, 400);

    // Official account cannot update isBot
    const officialRes = await req('/api/auth/profile', {
      method: 'PATCH',
      token: officialToken,
      body: { isBot: true },
    });
    assert.equal(officialRes.status, 403);

    // Save 2 plain-text fields + 2 URL fields + isBot: true
    const patchRes = await req('/api/auth/profile', {
      method: 'PATCH',
      token: botToken,
      body: {
        isBot: true,
        links: [
          { label: '所在地', url: '北京' },
          { label: '代词', url: '他/她' },
          { label: 'GitHub', url: 'https://github.com/botsync' },
          { label: '博客', url: 'https://blog.botsync.example.com' },
        ],
      },
    });
    assert.equal(patchRes.status, 200);
    const patchData = (await patchRes.json()) as {
      ok: boolean;
      user: {
        isBot: boolean;
        links: Array<{ label: string; url: string; type?: string }>;
      };
      summary?: { total: number; verified: number; unverified: number };
    };
    assert.equal(patchData.user.isBot, true);
    assert.deepEqual(patchData.user.links, [
      { label: '所在地', url: '北京', type: 'text' },
      { label: '代词', url: '他/她', type: 'text' },
      { label: 'GitHub', url: 'https://github.com/botsync' },
      { label: '博客', url: 'https://blog.botsync.example.com/' },
    ]);
    // Only the 2 URL items count in link verification summary
    assert.deepEqual(patchData.summary, {
      total: 2,
      verified: 0,
      unverified: 2,
    });

    // 1) /api/auth/me
    const meRes = await req('/api/auth/me', { token: botToken });
    assert.equal(meRes.status, 200);
    const meData = (await meRes.json()) as {
      user: { isBot: boolean; links: unknown[] };
    };
    assert.equal(meData.user.isBot, true);
    assert.equal(meData.user.links.length, 4);

    // 2) /api/users/:id
    const profileRes = await req(`/api/users/${botUserId}`);
    assert.equal(profileRes.status, 200);
    const profileData = (await profileRes.json()) as {
      user: { isBot: boolean; links: unknown[] };
    };
    assert.equal(profileData.user.isBot, true);
    assert.deepEqual(profileData.user.links, patchData.user.links);

    // 3) /api/users/:id/card (UserHoverCard)
    const cardRes = await req(`/api/users/${botUserId}/card`);
    assert.equal(cardRes.status, 200);
    const cardData = (await cardRes.json()) as {
      user: { isBot: boolean };
    };
    assert.equal(cardData.user.isBot, true);

    // 4) /api/posts/:id (Post detail) & /api/posts (Feed)
    const postDetailRes = await req(`/api/posts/${postId}`);
    assert.equal(postDetailRes.status, 200);
    const postDetailData = (await postDetailRes.json()) as {
      post: { author: { isBot?: boolean } };
    };
    assert.equal(postDetailData.post.author.isBot, true);

    // 5) /api/search?type=users and /api/search?type=posts
    const userSearchRes = await req(
      `/api/search?type=users&q=${encodeURIComponent(botNickname)}`,
    );
    assert.equal(userSearchRes.status, 200);
    const userSearchData = (await userSearchRes.json()) as {
      items: Array<{ id: string; isBot?: boolean }>;
    };
    const foundUser = userSearchData.items.find((u) => u.id === botUserId);
    assert.ok(foundUser, 'Bot user should appear in user search results');
    assert.equal(foundUser.isBot, true);

    const postSearchRes = await req(
      `/api/search?type=posts&q=${encodeURIComponent(prefix)}`,
    );
    assert.equal(postSearchRes.status, 200);
    const postSearchData = (await postSearchRes.json()) as {
      items: Array<{ id: string; author: { isBot?: boolean } }>;
    };
    const foundPost = postSearchData.items.find((p) => p.id === postId);
    assert.ok(foundPost, 'Bot post should appear in post search results');
    assert.equal(foundPost.author.isBot, true);

    // 6) Edge SEO JSON-LD sameAs and relMeUrls exclude plain-text fields
    const seoDoc = await buildUserSeoDocument(
      db,
      'https://community.example.com',
      botUserId,
      { visitorMode: 'crawler' },
    );
    assert.equal(seoDoc.status, 200);
    const mainEntity = seoDoc.jsonLd?.mainEntity as Record<string, unknown>;
    assert.deepEqual(mainEntity.sameAs, [
      'https://github.com/botsync',
      'https://blog.botsync.example.com/',
    ]);
    assert.deepEqual(seoDoc.relMeUrls, [
      'https://github.com/botsync',
      'https://blog.botsync.example.com/',
    ]);
    assert.ok(seoDoc.fallbackHtml.includes('所在地：北京'));
    assert.ok(!seoDoc.fallbackHtml.includes('href="北京"'));

    // 7) Turn off isBot and keep only plain-text fields -> POST /profile/links/verify does zero fetches
    const disableRes = await req('/api/auth/profile', {
      method: 'PATCH',
      token: botToken,
      body: {
        isBot: false,
        links: [{ label: '所在地', url: '深圳' }],
      },
    });
    assert.equal(disableRes.status, 200);
    const disableData = (await disableRes.json()) as {
      user: { isBot: boolean };
    };
    assert.equal(disableData.user.isBot, false);

    const verifyTextOnlyRes = await req('/api/auth/profile/links/verify', {
      method: 'POST',
      token: botToken,
    });
    assert.equal(verifyTextOnlyRes.status, 200);
    const verifyTextOnlyData = (await verifyTextOnlyRes.json()) as {
      verificationResults: unknown[];
      summary: { total: number; verified: number; unverified: number };
      user: { links: Array<{ label: string; url: string; type?: string }> };
    };
    assert.deepEqual(verifyTextOnlyData.verificationResults, []);
    assert.deepEqual(verifyTextOnlyData.summary, {
      total: 0,
      verified: 0,
      unverified: 0,
    });
    assert.deepEqual(verifyTextOnlyData.user.links, [
      { label: '所在地', url: '深圳', type: 'text' },
    ]);

    // SEO JSON-LD sameAs should be omitted when user only has plain-text fields
    const textOnlySeoDoc = await buildUserSeoDocument(
      db,
      'https://community.example.com',
      botUserId,
      { visitorMode: 'crawler' },
    );
    const textOnlyEntity = textOnlySeoDoc.jsonLd?.mainEntity as Record<
      string,
      unknown
    >;
    assert.equal(textOnlyEntity.sameAs, undefined);
    assert.equal(textOnlySeoDoc.relMeUrls, undefined);

    // Verify isBot=false propagates back
    const cardAfterRes = await req(`/api/users/${botUserId}/card`);
    const cardAfterData = (await cardAfterRes.json()) as {
      user: { isBot: boolean };
    };
    assert.equal(cardAfterData.user.isBot, false);
  });
});
