import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  OFFICIAL_TRENDS_AVATAR_URL,
  OFFICIAL_TRENDS_NICKNAME,
  OFFICIAL_TRENDS_USER_ID,
} from '../src/lib/official';
import { isValidImageUrl } from '../src/lib/validation';
import { postRoutes } from '../src/routes/posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);
app.route('/api/users', userRoutes);

describe('official_trends brand avatar configuration & migration', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;
  });

  after(async () => {
    await disposeProxy();
  });

  it('provides a valid static SVG asset in client/public matching OFFICIAL_TRENDS_AVATAR_URL', () => {
    assert.equal(OFFICIAL_TRENDS_AVATAR_URL, '/avatars/official-trends.svg');
    assert.equal(isValidImageUrl(OFFICIAL_TRENDS_AVATAR_URL), true);
    assert.equal(isValidImageUrl('/avatars/../etc/passwd.svg'), false);

    const svgPath = path.resolve(
      process.cwd(),
      'client/public',
      OFFICIAL_TRENDS_AVATAR_URL.replace(/^\/+/, ''),
    );
    assert.equal(fs.existsSync(svgPath), true, `Missing asset at ${svgPath}`);
    const svg = fs.readFileSync(svgPath, 'utf8');
    assert.ok(svg.includes('<svg'), 'Asset must start with <svg');
    assert.ok(svg.includes('</svg>'), 'Asset must close </svg>');
    assert.ok(
      svg.includes('viewBox="0 0 256 256"'),
      'Asset must define explicit 256x256 viewBox',
    );
  });

  it('persists avatar_url in user_profiles via migration 0025 and exposes it in /api/users and /api/posts', async () => {
    const profileRow = await db
      .prepare('SELECT avatar_url FROM user_profiles WHERE user_id = ?')
      .bind(OFFICIAL_TRENDS_USER_ID)
      .first<{ avatar_url: string }>();

    assert.ok(profileRow, 'user_profiles row for official_trends should exist');
    assert.equal(profileRow.avatar_url, OFFICIAL_TRENDS_AVATAR_URL);

    const userRes = await app.fetch(
      new Request(`http://127.0.0.1/api/users/${OFFICIAL_TRENDS_USER_ID}`),
      { DB: db } as never,
    );
    assert.equal(userRes.status, 200);
    const userBody = (await userRes.json()) as {
      user: {
        id: string;
        nickname: string;
        avatarUrl: string;
        isOfficial: boolean;
      };
    };
    assert.equal(userBody.user.id, OFFICIAL_TRENDS_USER_ID);
    assert.equal(userBody.user.nickname, OFFICIAL_TRENDS_NICKNAME);
    assert.equal(userBody.user.avatarUrl, OFFICIAL_TRENDS_AVATAR_URL);
    assert.equal(userBody.user.isOfficial, true);

    const postsRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?limit=10'),
      { DB: db } as never,
    );
    assert.equal(postsRes.status, 200);
    const postsBody = (await postsRes.json()) as {
      posts: Array<{
        id: string;
        author: { id: string; avatarUrl: string };
      }>;
    };
    const trendsPost = postsBody.posts.find(
      (p) => p.author.id === OFFICIAL_TRENDS_USER_ID,
    );
    assert.ok(
      trendsPost,
      'At least one seeded official_trends post should be returned by /api/posts',
    );
    assert.equal(trendsPost.author.avatarUrl, OFFICIAL_TRENDS_AVATAR_URL);
  });
});
