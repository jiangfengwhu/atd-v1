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
import { authRoutes } from '../src/routes/auth';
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
          { label: 'GitHub', url: 'https://github.com/alice' },
          { label: 'Dup', url: 'https://github.com/alice' },
          { label: 'Blog', url: 'https://blog.example.com' },
        ]),
      ),
      [
        { label: 'GitHub', url: 'https://github.com/alice' },
        { label: 'Blog', url: 'https://blog.example.com/' },
      ],
    );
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
    options: { method?: string; token?: string; body?: unknown } = {},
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
          { label: 'GitHub', url: 'github.com/alice' },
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
});
