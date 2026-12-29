import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  MAX_PROFILE_LINK_LABEL_LENGTH,
  MAX_PROFILE_LINK_URL_LENGTH,
  MAX_PROFILE_LINKS,
  normalizeProfileLinkUrl,
  parseProfileLinksJson,
  sanitizeProfileLinks,
} from '../shared/profile-links';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  authRoutes,
  resetProfileLinkVerifyCooldownForTests,
} from '../src/routes/auth';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);

describe('shared/profile-links validation and parsing', () => {
  it('normalizes valid http/https URLs and auto-prepends https:// for bare domains', () => {
    const bare = normalizeProfileLinkUrl('github.com/alice');
    assert.equal(bare.ok, true);
    if (bare.ok) {
      assert.equal(bare.url, 'https://github.com/alice');
      assert.equal(bare.hostname, 'github.com');
    }

    const httpUrl = normalizeProfileLinkUrl('http://example.com/blog?p=1');
    assert.equal(httpUrl.ok, true);
    if (httpUrl.ok) {
      assert.equal(httpUrl.url, 'http://example.com/blog?p=1');
    }
  });

  it('rejects dangerous protocols, protocol-relative URLs, spaces, and invalid hosts', () => {
    for (const bad of [
      '',
      '   ',
      'javascript:alert(1)',
      'JAVASCRIPT:void(0)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      'ftp://files.example.com',
      '//evil.example.com',
      'https://example.com/has space',
      'notadomain',
      'https://localhost/test',
    ]) {
      const res = normalizeProfileLinkUrl(bad);
      assert.equal(res.ok, false, `Expected "${bad}" to be rejected`);
    }
  });

  it('enforces max count, label/url lengths, array type, and deduplicates preserving order', () => {
    assert.equal(sanitizeProfileLinks('https://example.com').ok, false);
    assert.equal(sanitizeProfileLinks(null).ok, false);
    assert.equal(sanitizeProfileLinks({}).ok, false);

    const tooMany = Array.from({ length: MAX_PROFILE_LINKS + 1 }, (_, i) => ({
      label: `Site ${i + 1}`,
      url: `https://site${i + 1}.example.com`,
    }));
    const tooManyRes = sanitizeProfileLinks(tooMany);
    assert.equal(tooManyRes.ok, false);

    const longLabelRes = sanitizeProfileLinks([
      {
        label: 'a'.repeat(MAX_PROFILE_LINK_LABEL_LENGTH + 1),
        url: 'https://example.com',
      },
    ]);
    assert.equal(longLabelRes.ok, false);

    const longUrlRes = sanitizeProfileLinks([
      {
        label: 'Long',
        url: `https://example.com/${'a'.repeat(MAX_PROFILE_LINK_URL_LENGTH)}`,
      },
    ]);
    assert.equal(longUrlRes.ok, false);

    const dedupRes = sanitizeProfileLinks([
      { label: '博客', url: 'https://Example.com' },
      { label: '重复博客', url: 'https://example.com/' },
      { label: '', url: 'www.github.com/alice' },
    ]);
    assert.equal(dedupRes.ok, true);
    if (dedupRes.ok) {
      assert.deepEqual(dedupRes.links, [
        { label: '博客', url: 'https://example.com/' },
        { label: 'github.com', url: 'https://www.github.com/alice' },
      ]);
    }
  });

  it('safely parses stored links_json and strips malformed or unsafe entries', () => {
    assert.deepEqual(parseProfileLinksJson(null), []);
    assert.deepEqual(parseProfileLinksJson(''), []);
    assert.deepEqual(parseProfileLinksJson('not-json'), []);
    assert.deepEqual(
      parseProfileLinksJson(
        JSON.stringify([
          { label: 'Evil', url: 'javascript:alert(1)' },
          {
            label: 'GitHub',
            url: 'https://github.com/alice',
            verifiedAt: '2026-06-01T10:00:00.000Z',
          },
          { label: 'Dup', url: 'https://github.com/alice' },
          {
            label: 'Blog',
            url: 'https://blog.example.com',
            verifiedAt: 'not-a-timestamp',
          },
        ]),
      ),
      [
        {
          label: 'GitHub',
          url: 'https://github.com/alice',
          verifiedAt: '2026-06-01T10:00:00.000Z',
        },
        { label: 'Blog', url: 'https://blog.example.com/' },
      ],
    );
  });

  it('always strips client-supplied verifiedAt in sanitizeProfileLinks to prevent spoofing', () => {
    const res = sanitizeProfileLinks([
      {
        label: 'Forged',
        url: 'https://forged.example.com',
        verifiedAt: '2026-06-01T10:00:00.000Z',
      },
    ]);
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.deepEqual(res.links, [
        { label: 'Forged', url: 'https://forged.example.com/' },
      ]);
      assert.equal('verifiedAt' in res.links[0], false);
    }
  });
});

describe('Profile banner & structured links API (PATCH /api/auth/profile, /api/auth/me, /api/users/:id)', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `bannerlinks_${Date.now()}`;
  const aliceId = `${prefix}_alice`;
  const officialId = `${prefix}_official`;
  const aliceToken = `${prefix}_alice_tok`;
  const officialToken = `${prefix}_official_tok`;
  const nowIso = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  async function req(
    pathname: string,
    options: {
      method?: string;
      token?: string;
      body?: unknown;
      waitUntilPromises?: Promise<unknown>[];
    } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const executionCtx = options.waitUntilPromises
      ? ({
          waitUntil(promise: Promise<unknown>) {
            options.waitUntilPromises?.push(promise);
          },
          passThroughOnException() {},
        } as unknown as ExecutionContext)
      : undefined;
    return app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: options.method ?? 'GET',
        headers,
        body:
          options.body !== undefined ? JSON.stringify(options.body) : undefined,
      }),
      { DB: db },
      executionCtx,
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    for (const u of [
      { id: aliceId, nick: `Alice_${prefix.slice(-5)}`, token: aliceToken },
      {
        id: officialId,
        nick: `Official_${prefix.slice(-5)}`,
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
      .bind(officialId, `official_${prefix.slice(-5)}`, '官方', nowIso)
      .run();
  });

  after(async () => {
    await db.batch([
      db
        .prepare('DELETE FROM official_accounts WHERE user_id = ?')
        .bind(officialId),
      db
        .prepare('DELETE FROM sessions WHERE user_id IN (?, ?)')
        .bind(aliceId, officialId),
      db
        .prepare('DELETE FROM user_profiles WHERE user_id IN (?, ?)')
        .bind(aliceId, officialId),
      db
        .prepare('DELETE FROM users WHERE id IN (?, ?)')
        .bind(aliceId, officialId),
    ]);
    await disposeProxy();
  });

  it('supports updating bannerUrl and links individually and together, and returns them from /me and /users/:id', async () => {
    const res1 = await req('/api/auth/profile', {
      method: 'PATCH',
      token: aliceToken,
      body: {
        bannerUrl: '/api/uploads/banner_123456',
      },
    });
    assert.equal(res1.status, 200);
    const data1 = (await res1.json()) as {
      ok: boolean;
      user: { bannerUrl: string; links: Array<{ label: string; url: string }> };
    };
    assert.equal(data1.user.bannerUrl, '/api/uploads/banner_123456');
    assert.deepEqual(data1.user.links, []);

    const res2 = await req('/api/auth/profile', {
      method: 'PATCH',
      token: aliceToken,
      body: {
        links: [
          { label: 'GitHub', url: 'github.com/alice', type: 'url' },
          { label: '个人博客', url: 'https://blog.example.com/posts' },
          { label: '重复项', url: 'https://github.com/alice' },
        ],
      },
    });
    assert.equal(res2.status, 200);
    const data2 = (await res2.json()) as {
      ok: boolean;
      user: { bannerUrl: string; links: Array<{ label: string; url: string }> };
    };
    assert.equal(data2.user.bannerUrl, '/api/uploads/banner_123456');
    assert.deepEqual(data2.user.links, [
      { label: 'GitHub', url: 'https://github.com/alice' },
      { label: '个人博客', url: 'https://blog.example.com/posts' },
    ]);

    const meRes = await req('/api/auth/me', { token: aliceToken });
    assert.equal(meRes.status, 200);
    const meData = (await meRes.json()) as {
      authenticated: boolean;
      user: { bannerUrl: string; links: Array<{ label: string; url: string }> };
    };
    assert.equal(meData.user.bannerUrl, '/api/uploads/banner_123456');
    assert.deepEqual(meData.user.links, data2.user.links);

    const userRes = await req(`/api/users/${aliceId}`);
    assert.equal(userRes.status, 200);
    const userData = (await userRes.json()) as {
      user: { bannerUrl: string; links: Array<{ label: string; url: string }> };
    };
    assert.equal(userData.user.bannerUrl, '/api/uploads/banner_123456');
    assert.deepEqual(userData.user.links, data2.user.links);

    // Clear banner and links
    const clearRes = await req('/api/auth/profile', {
      method: 'PATCH',
      token: aliceToken,
      body: { bannerUrl: '', links: [] },
    });
    assert.equal(clearRes.status, 200);
    const clearData = (await clearRes.json()) as {
      user: { bannerUrl: string; links: Array<{ label: string; url: string }> };
    };
    assert.equal(clearData.user.bannerUrl, '');
    assert.deepEqual(clearData.user.links, []);
  });

  it('rejects invalid bannerUrl, non-array links, dangerous protocols, >4 links, and >30 char labels with 400', async () => {
    const cases: Array<{ name: string; body: Record<string, unknown> }> = [
      {
        name: 'javascript bannerUrl',
        body: { bannerUrl: 'javascript:alert(1)' },
      },
      {
        name: 'non-array links',
        body: { links: 'https://example.com' },
      },
      {
        name: 'more than 4 links',
        body: {
          links: [
            { label: '1', url: 'https://a.example.com' },
            { label: '2', url: 'https://b.example.com' },
            { label: '3', url: 'https://c.example.com' },
            { label: '4', url: 'https://d.example.com' },
            { label: '5', url: 'https://e.example.com' },
          ],
        },
      },
      {
        name: 'javascript protocol link',
        body: { links: [{ label: 'Bad', url: 'javascript:alert(1)' }] },
      },
      {
        name: 'data protocol link',
        body: {
          links: [{ label: 'Data', url: 'data:text/html,<h1>hi</h1>' }],
        },
      },
      {
        name: 'label > 30 chars',
        body: {
          links: [
            {
              label: '超'.repeat(31),
              url: 'https://example.com',
            },
          ],
        },
      },
    ];

    for (const tc of cases) {
      const res = await req('/api/auth/profile', {
        method: 'PATCH',
        token: aliceToken,
        body: tc.body,
      });
      assert.equal(res.status, 400, `Case "${tc.name}" should return 400`);
      const data = (await res.json()) as { error?: string };
      assert.ok(
        typeof data.error === 'string' && data.error.length > 0,
        `Case "${tc.name}" should return a Chinese error message`,
      );
    }
  });

  it('blocks official system accounts from updating bannerUrl or links with 403', async () => {
    const res = await req('/api/auth/profile', {
      method: 'PATCH',
      token: officialToken,
      body: {
        bannerUrl: '/api/uploads/official_banner',
        links: [{ label: '官网', url: 'https://example.com' }],
      },
    });
    assert.equal(res.status, 403);
  });

  it('verifies rel="me" links asynchronously on PATCH /profile, ignores forged verifiedAt, preserves verifiedAt on label rename, and supports POST /profile/links/verify with cooldown', async () => {
    const originalFetch = globalThis.fetch;
    resetProfileLinkVerifyCooldownForTests();

    const expectedProfileUrl = `http://localhost/users/${aliceId}`;
    let blogHasBacklink = false;
    let githubFetchCalls = 0;

    globalThis.fetch = (async (input: Parameters<typeof fetch>[0]) => {
      const urlStr =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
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

      if (urlStr === 'https://github.example.com/alice') {
        githubFetchCalls += 1;
        return new Response(
          `<html><body><a rel="me" href="${expectedProfileUrl}">Alice</a></body></html>`,
          { status: 200, headers: { 'content-type': 'text/html' } },
        );
      }

      if (urlStr === 'https://blog.example.com/') {
        return new Response(
          blogHasBacklink
            ? `<html><head><link rel="me" href="${expectedProfileUrl}/"></head></html>`
            : '<html><body>No backlink yet</body></html>',
          { status: 200, headers: { 'content-type': 'text/html' } },
        );
      }

      return new Response('Not found', { status: 404 });
    }) as typeof fetch;

    try {
      // 1. Save links with forged verifiedAt on unverified blog; PATCH returns
      // immediately in unverified state (checked: false) and schedules waitUntil
      const waitUntilPromises: Promise<unknown>[] = [];
      const saveRes = await req('/api/auth/profile', {
        method: 'PATCH',
        token: aliceToken,
        waitUntilPromises,
        body: {
          links: [
            { label: 'GitHub', url: 'https://github.example.com/alice' },
            {
              label: 'Blog',
              url: 'https://blog.example.com/',
              verifiedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        },
      });
      assert.equal(saveRes.status, 200);
      const saveData = (await saveRes.json()) as {
        ok: boolean;
        user: {
          links: Array<{ label: string; url: string; verifiedAt?: string }>;
        };
        verificationResults: Array<{
          url: string;
          verified: boolean;
          checked: boolean;
          failureCode?: string;
          httpStatus?: number;
        }>;
        summary: { total: number; verified: number; unverified: number };
      };
      assert.equal(saveData.user.links.length, 2);
      assert.equal(saveData.user.links[0].verifiedAt, undefined);
      assert.equal(saveData.user.links[1].verifiedAt, undefined);
      assert.equal('failureCode' in saveData.user.links[1], false);
      assert.deepEqual(saveData.summary, {
        total: 2,
        verified: 0,
        unverified: 2,
      });
      assert.equal(saveData.verificationResults.length, 2);
      assert.equal(saveData.verificationResults[0].verified, false);
      assert.equal(saveData.verificationResults[0].checked, false);
      assert.equal(saveData.verificationResults[1].verified, false);
      assert.equal(saveData.verificationResults[1].checked, false);
      assert.equal(waitUntilPromises.length, 1);

      // Await background verification and confirm verifiedAt is written back
      await Promise.all(waitUntilPromises);
      assert.equal(githubFetchCalls, 1);

      const afterBgMeRes = await req('/api/auth/me', { token: aliceToken });
      assert.equal(afterBgMeRes.status, 200);
      const afterBgMeData = (await afterBgMeRes.json()) as {
        user: {
          links: Array<{ label: string; url: string; verifiedAt?: string }>;
        };
      };
      assert.ok(afterBgMeData.user.links[0].verifiedAt);
      assert.equal(afterBgMeData.user.links[1].verifiedAt, undefined);
      const initialGithubVerifiedAt = afterBgMeData.user.links[0].verifiedAt;

      // 2. Rename label without changing URL -> preserves existing verifiedAt without re-fetching or scheduling waitUntil
      const renameWaitUntil: Promise<unknown>[] = [];
      const renameRes = await req('/api/auth/profile', {
        method: 'PATCH',
        token: aliceToken,
        waitUntilPromises: renameWaitUntil,
        body: {
          links: [
            { label: 'My GitHub', url: 'https://github.example.com/alice' },
            { label: 'My Blog', url: 'https://blog.example.com/' },
          ],
        },
      });
      assert.equal(renameRes.status, 200);
      const renameData = (await renameRes.json()) as {
        user: {
          links: Array<{ label: string; url: string; verifiedAt?: string }>;
        };
        verificationResults: Array<{
          url: string;
          verified: boolean;
          checked: boolean;
        }>;
      };
      assert.equal(renameData.user.links[0].label, 'My GitHub');
      assert.equal(
        renameData.user.links[0].verifiedAt,
        initialGithubVerifiedAt,
      );
      assert.equal(renameData.verificationResults[0].checked, false);
      assert.equal(renameData.verificationResults[1].checked, false);
      assert.equal(renameWaitUntil.length, 0);
      assert.equal(githubFetchCalls, 1);

      // 3. Unauthenticated & official account checks on POST /profile/links/verify
      const unauthVerify = await req('/api/auth/profile/links/verify', {
        method: 'POST',
      });
      assert.equal(unauthVerify.status, 401);

      const officialVerify = await req('/api/auth/profile/links/verify', {
        method: 'POST',
        token: officialToken,
      });
      assert.equal(officialVerify.status, 403);

      // 4. Add backlink to blog and trigger POST /profile/links/verify
      blogHasBacklink = true;
      const verifyRes = await req('/api/auth/profile/links/verify', {
        method: 'POST',
        token: aliceToken,
      });
      assert.equal(verifyRes.status, 200);
      const verifyData = (await verifyRes.json()) as {
        ok: boolean;
        user: {
          links: Array<{ label: string; url: string; verifiedAt?: string }>;
        };
        verificationResults: Array<{
          url: string;
          verified: boolean;
          checked: boolean;
        }>;
        summary: { total: number; verified: number; unverified: number };
      };
      assert.deepEqual(verifyData.summary, {
        total: 2,
        verified: 2,
        unverified: 0,
      });
      assert.equal(verifyData.verificationResults.length, 2);
      assert.equal(verifyData.verificationResults[0].verified, true);
      assert.equal(verifyData.verificationResults[0].checked, true);
      assert.equal(verifyData.verificationResults[1].verified, true);
      assert.equal(verifyData.verificationResults[1].checked, true);
      assert.ok(verifyData.user.links[0].verifiedAt);
      assert.ok(verifyData.user.links[1].verifiedAt);

      // Public profile endpoint reflects persisted verifiedAt
      const publicRes = await req(`/api/users/${aliceId}`);
      assert.equal(publicRes.status, 200);
      const publicData = (await publicRes.json()) as {
        user: {
          links: Array<{ label: string; url: string; verifiedAt?: string }>;
        };
      };
      assert.ok(publicData.user.links[0].verifiedAt);
      assert.ok(publicData.user.links[1].verifiedAt);

      // 5. Immediate repeat POST /profile/links/verify hits 30s cooldown (429)
      const throttledRes = await req('/api/auth/profile/links/verify', {
        method: 'POST',
        token: aliceToken,
      });
      assert.equal(throttledRes.status, 429);
      assert.ok(Number(throttledRes.headers.get('Retry-After')) >= 1);
    } finally {
      globalThis.fetch = originalFetch;
      resetProfileLinkVerifyCooldownForTests();
    }
  });

  it('returns immediately on PATCH /profile without blocking on slow external links and avoids overwriting concurrent edits', async () => {
    const originalFetch = globalThis.fetch;
    const expectedProfileUrl = `http://localhost/users/${aliceId}`;

    let resolveSlowFetch: ((res: Response) => void) | null = null;
    let slowFetchStarted = false;

    globalThis.fetch = (async (input: Parameters<typeof fetch>[0]) => {
      const urlStr =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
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

      if (urlStr === 'https://slow-a.example.com/') {
        slowFetchStarted = true;
        return new Promise<Response>((resolve) => {
          resolveSlowFetch = resolve;
        });
      }

      if (urlStr === 'https://fast-b.example.com/') {
        return new Response(
          `<html><head><link rel="me" href="${expectedProfileUrl}"></head></html>`,
          { status: 200, headers: { 'content-type': 'text/html' } },
        );
      }

      return new Response('Not found', { status: 404 });
    }) as typeof fetch;

    try {
      // Clear existing links first
      const clearRes = await req('/api/auth/profile', {
        method: 'PATCH',
        token: aliceToken,
        body: { links: [], bio: 'initial bio' },
      });
      assert.equal(clearRes.status, 200);

      // 1. Save slow link A: PATCH must resolve BEFORE slow-a.example.com responds
      const firstWaitUntil: Promise<unknown>[] = [];
      const firstSaveRes = await req('/api/auth/profile', {
        method: 'PATCH',
        token: aliceToken,
        waitUntilPromises: firstWaitUntil,
        body: {
          bio: 'bio during save 1',
          links: [{ label: 'Slow A', url: 'https://slow-a.example.com/' }],
        },
      });
      assert.equal(firstSaveRes.status, 200);
      const firstSaveData = (await firstSaveRes.json()) as {
        user: {
          bio: string;
          links: Array<{ label: string; url: string; verifiedAt?: string }>;
        };
        verificationResults: Array<{
          url: string;
          verified: boolean;
          checked: boolean;
        }>;
      };
      assert.equal(firstSaveData.user.bio, 'bio during save 1');
      assert.deepEqual(firstSaveData.user.links, [
        { label: 'Slow A', url: 'https://slow-a.example.com/' },
      ]);
      assert.deepEqual(firstSaveData.verificationResults, [
        {
          url: 'https://slow-a.example.com/',
          verified: false,
          checked: false,
        },
      ]);
      assert.equal(firstWaitUntil.length, 1);

      // Wait a microtask tick so background fetch starts and blocks on our deferred promise
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(slowFetchStarted, true);
      assert.ok(resolveSlowFetch !== null);

      // 2. While first background verification is still in flight, user performs a second save
      // replacing Slow A with Fast B and updating bio
      const secondWaitUntil: Promise<unknown>[] = [];
      const secondSaveRes = await req('/api/auth/profile', {
        method: 'PATCH',
        token: aliceToken,
        waitUntilPromises: secondWaitUntil,
        body: {
          bio: 'bio during save 2',
          links: [{ label: 'Fast B', url: 'https://fast-b.example.com/' }],
        },
      });
      assert.equal(secondSaveRes.status, 200);
      await Promise.all(secondWaitUntil);

      // 3. Now release the stale first background verification (which succeeds for Slow A)
      (resolveSlowFetch as (res: Response) => void)(
        new Response(
          `<html><head><link rel="me" href="${expectedProfileUrl}"></head></html>`,
          { status: 200, headers: { 'content-type': 'text/html' } },
        ),
      );
      await Promise.all(firstWaitUntil);

      // Verify Slow A did NOT overwrite Fast B or bio
      const meAfterReplace = await req('/api/auth/me', { token: aliceToken });
      assert.equal(meAfterReplace.status, 200);
      const meAfterReplaceData = (await meAfterReplace.json()) as {
        user: {
          bio: string;
          links: Array<{ label: string; url: string; verifiedAt?: string }>;
        };
      };
      assert.equal(meAfterReplaceData.user.bio, 'bio during save 2');
      assert.equal(meAfterReplaceData.user.links.length, 1);
      assert.equal(
        meAfterReplaceData.user.links[0].url,
        'https://fast-b.example.com/',
      );
      assert.ok(meAfterReplaceData.user.links[0].verifiedAt);

      // 4. Also verify concurrent label rename + bio edit is preserved when same URL finishes verifying
      resolveSlowFetch = null;
      slowFetchStarted = false;
      const thirdWaitUntil: Promise<unknown>[] = [];
      const thirdSaveRes = await req('/api/auth/profile', {
        method: 'PATCH',
        token: aliceToken,
        waitUntilPromises: thirdWaitUntil,
        body: {
          links: [{ label: 'Slow A v1', url: 'https://slow-a.example.com/' }],
        },
      });
      assert.equal(thirdSaveRes.status, 200);
      await new Promise((r) => setTimeout(r, 20));
      assert.ok(resolveSlowFetch !== null);

      const renameWhileVerifying = await req('/api/auth/profile', {
        method: 'PATCH',
        token: aliceToken,
        body: {
          bio: 'bio after rename',
          links: [
            { label: 'Slow A Renamed', url: 'https://slow-a.example.com/' },
          ],
        },
      });
      assert.equal(renameWhileVerifying.status, 200);

      (resolveSlowFetch as (res: Response) => void)(
        new Response(
          `<html><head><link rel="me" href="${expectedProfileUrl}"></head></html>`,
          { status: 200, headers: { 'content-type': 'text/html' } },
        ),
      );
      await Promise.all(thirdWaitUntil);

      const meAfterRename = await req('/api/auth/me', { token: aliceToken });
      const meAfterRenameData = (await meAfterRename.json()) as {
        user: {
          bio: string;
          links: Array<{ label: string; url: string; verifiedAt?: string }>;
        };
      };
      assert.equal(meAfterRenameData.user.bio, 'bio after rename');
      assert.equal(meAfterRenameData.user.links.length, 1);
      assert.equal(meAfterRenameData.user.links[0].label, 'Slow A Renamed');
      assert.equal(
        meAfterRenameData.user.links[0].url,
        'https://slow-a.example.com/',
      );
      assert.ok(meAfterRenameData.user.links[0].verifiedAt);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
