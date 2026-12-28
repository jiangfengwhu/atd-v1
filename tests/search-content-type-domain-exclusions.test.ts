import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { formatSearchCriteriaSummary } from '../shared/saved-searches';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { extractPostLinkEntries } from '../src/lib/post-links';
import {
  MAX_EXCLUDE_KEYWORDS,
  MAX_SEARCH_DOMAINS,
  MAX_SEARCH_MENTIONS,
  normalizeSearchDomain,
  parsePostSearchQuery,
} from '../src/lib/search-query';
import { postRoutes } from '../src/routes/posts';
import { savedSearchRoutes } from '../src/routes/saved-searches';
import { extractEntitySearchTerm, searchRoutes } from '../src/routes/search';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

describe('search-query new operators, exclusions, and structured params', () => {
  it('parses has:, -has:, mentions:, -mentions:, domain:, -domain:, and exclusions', () => {
    const parsed = parsePostSearchQuery({
      q: 'cloudflare has:image has:link -has:poll mentions:@Alice -mentions:Bob domain:https://Docs.GitHub.com/workers -domain:spam.example -广告 -"exact spam" -#剧透 -from:@Charlie',
    });
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    assert.deepEqual(parsed.keywords, ['cloudflare']);
    assert.deepEqual(parsed.hasTypes, ['image', 'link']);
    assert.deepEqual(parsed.excludeHasTypes, ['poll']);
    assert.deepEqual(parsed.mentions, ['Alice']);
    assert.deepEqual(parsed.excludeMentions, ['Bob']);
    assert.deepEqual(parsed.domains, ['docs.github.com']);
    assert.deepEqual(parsed.excludeDomains, ['spam.example']);
    assert.deepEqual(parsed.excludeKeywords, ['广告', 'exact spam']);
    assert.deepEqual(parsed.excludeTags, ['剧透']);
    assert.deepEqual(parsed.excludeAuthors, ['Charlie']);
    assert.equal(parsed.hasFilters, true);
  });

  it('parses me shortcuts for -from:me, mentions:me, and -mentions:me', () => {
    const parsed = parsePostSearchQuery({
      q: '-from:me mentions:me -mentions:ME',
    });
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.excludeCurrentUser, true);
    assert.equal(parsed.requireMentionCurrentUser, true);
    assert.equal(parsed.excludeMentionCurrentUser, true);
    assert.equal(parsed.hasFilters, true);
  });

  it('merges and deduplicates structured params (has, exclude, mentions, domain) with q', () => {
    const parsed = parsePostSearchQuery({
      q: 'has:image domain:github.com -广告',
      has: 'image,link,-poll',
      exclude: '广告, -剧透, -#草稿, -from:Bob, "exact phrase"',
      mentions: '@Alice, -@Carol, me',
      domain: 'github.com, cloudflare.com, -evil.example',
    });
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    assert.deepEqual(parsed.hasTypes, ['image', 'link']);
    assert.deepEqual(parsed.excludeHasTypes, ['poll']);
    assert.deepEqual(parsed.domains, ['github.com', 'cloudflare.com']);
    assert.deepEqual(parsed.excludeDomains, ['evil.example']);
    assert.deepEqual(parsed.mentions, ['Alice']);
    assert.deepEqual(parsed.excludeMentions, ['Carol']);
    assert.equal(parsed.requireMentionCurrentUser, true);
    assert.deepEqual(parsed.excludeKeywords, ['广告', '剧透', 'exact phrase']);
    assert.deepEqual(parsed.excludeTags, ['草稿']);
    assert.deepEqual(parsed.excludeAuthors, ['Bob']);
    assert.equal(parsed.hasFilters, true);
  });

  it('returns clear Chinese 400 errors for invalid has:, invalid domain:, and exceeded limits', () => {
    const badHas = parsePostSearchQuery({ q: 'has:video' });
    assert.equal(badHas.ok, false);
    if (!badHas.ok) {
      assert.match(badHas.error, /不支持的内容类型/);
    }

    const badDomain = parsePostSearchQuery({ q: 'domain:not_a_domain' });
    assert.equal(badDomain.ok, false);
    if (!badDomain.ok) {
      assert.match(badDomain.error, /格式不正确/);
    }

    const tooManyExcludes = parsePostSearchQuery({
      q: Array.from(
        { length: MAX_EXCLUDE_KEYWORDS + 1 },
        (_, i) => `-spam${i}`,
      ).join(' '),
    });
    assert.equal(tooManyExcludes.ok, false);
    if (!tooManyExcludes.ok) {
      assert.match(tooManyExcludes.error, /排除关键词/);
    }

    const tooManyDomains = parsePostSearchQuery({
      q: Array.from(
        { length: MAX_SEARCH_DOMAINS + 1 },
        (_, i) => `domain:d${i}.example.com`,
      ).join(' '),
    });
    assert.equal(tooManyDomains.ok, false);
    if (!tooManyDomains.ok) {
      assert.match(tooManyDomains.error, /域名/);
    }

    const tooManyMentions = parsePostSearchQuery({
      q: Array.from(
        { length: MAX_SEARCH_MENTIONS + 1 },
        (_, i) => `mentions:user${i}`,
      ).join(' '),
    });
    assert.equal(tooManyMentions.ok, false);
    if (!tooManyMentions.ok) {
      assert.match(tooManyMentions.error, /提及/);
    }
  });

  it('normalizes domains and extracts post link entries accurately', () => {
    assert.equal(
      normalizeSearchDomain('https://Sub.GitHub.COM:443/org/repo?a=1'),
      'sub.github.com',
    );
    assert.equal(
      normalizeSearchDomain('cloudflare.com/workers'),
      'cloudflare.com',
    );
    assert.equal(normalizeSearchDomain('invalid domain!'), null);

    const entries = extractPostLinkEntries(
      'Check https://GitHub.com/org/repo, https://docs.github.com/en/get-started. Also https://GitHub.com/org/repo again!',
    );
    assert.deepEqual(entries, [
      { domainLower: 'github.com', url: 'https://GitHub.com/org/repo' },
      {
        domainLower: 'docs.github.com',
        url: 'https://docs.github.com/en/get-started',
      },
    ]);
  });

  it('extractEntitySearchTerm strips new operators and exclusions cleanly', () => {
    assert.equal(
      extractEntitySearchTerm(
        'Cloudflare has:link -has:poll mentions:Alice -mentions:Bob domain:github.com -domain:spam.com -广告 -"exact spam" -#剧透 -from:Charlie',
      ),
      'Cloudflare',
    );
  });
});

describe('D1 integration: content-type, mentions, domain indexing, exclusions & saved searches', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<AppEnv['Bindings']>>>;
  let db: D1Database;
  let app: Hono<AppEnv>;

  const prefix = `s${Date.now().toString(36)}`;
  const aliceId = `${prefix}_alice`;
  const bobId = `${prefix}_bob`;
  const carolId = `${prefix}_carol`;
  const aliceToken = `${prefix}_tok_alice`;
  const bobToken = `${prefix}_tok_bob`;
  const createdPostIds: string[] = [];
  const createdSavedSearchIds: string[] = [];

  async function seedUser(id: string, nickname: string, token: string) {
    const now = new Date().toISOString();
    const tokenHash = await sha256Hex(token);
    const expiresAt = new Date(Date.now() + 86400_000).toISOString();
    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
          id,
          `${id}@example.com`,
          nickname,
          nickname.toLowerCase(),
          id,
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(`${id}_sess`, id, tokenHash, expiresAt, now),
    ]);
  }

  async function req(
    method: string,
    urlPath: string,
    options: { token?: string; body?: unknown } = {},
  ) {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const request = new Request(`http://localhost${urlPath}`, {
      method,
      headers,
      body:
        options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    return app.fetch(request, { DB: db } as AppEnv['Bindings']);
  }

  before(async () => {
    proxy = await getPlatformProxy<AppEnv['Bindings']>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: {
        path: path.resolve(process.cwd(), '.wrangler/state/v3'),
      },
    });
    db = proxy.env.DB;

    app = new Hono<AppEnv>();
    app.route('/api/posts', postRoutes);
    app.route('/api/users', userRoutes);
    app.route('/api/search', searchRoutes);
    app.route('/api/saved-searches', savedSearchRoutes);

    await seedUser(aliceId, `${prefix}_Alice`, aliceToken);
    await seedUser(bobId, `${prefix}_Bob`, bobToken);
    await seedUser(carolId, `${prefix}_Carol`, `${prefix}_tok_carol`);
  });

  after(async () => {
    try {
      for (const sid of createdSavedSearchIds) {
        await db
          .prepare('DELETE FROM user_saved_searches WHERE id = ?')
          .bind(sid)
          .run();
      }
      for (const pid of createdPostIds) {
        await db
          .prepare('DELETE FROM post_links WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM post_mentions WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM post_tags WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM post_polls WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM post_bookmarks WHERE post_id = ?')
          .bind(pid)
          .run();
        await db.prepare('DELETE FROM posts WHERE id = ?').bind(pid).run();
      }
      for (const uid of [aliceId, bobId, carolId]) {
        await db
          .prepare('DELETE FROM user_saved_searches WHERE user_id = ?')
          .bind(uid)
          .run();
        await db
          .prepare('DELETE FROM sessions WHERE user_id = ?')
          .bind(uid)
          .run();
        await db.prepare('DELETE FROM users WHERE id = ?').bind(uid).run();
      }
    } finally {
      await proxy.dispose();
    }
  });

  it('syncs post_links on post create, post edit, thread create, and cascade delete', async () => {
    // 1. Single post create with link
    const createRes = await req('POST', '/api/posts', {
      token: aliceToken,
      body: {
        content: `${prefix} link lifecycle https://docs.github.com/en/workers`,
        tags: [prefix],
      },
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as { post: { id: string } };
    const postId = created.post.id;
    createdPostIds.push(postId);

    const linksAfterCreate = await db
      .prepare(
        'SELECT domain_lower, domain_reversed, url FROM post_links WHERE post_id = ?',
      )
      .bind(postId)
      .all<{ domain_lower: string; domain_reversed: string; url: string }>();
    assert.equal(linksAfterCreate.results.length, 1);
    assert.equal(linksAfterCreate.results[0].domain_lower, 'docs.github.com');
    assert.equal(
      linksAfterCreate.results[0].domain_reversed,
      'com.github.docs',
    );

    // 2. Edit post to change link
    const editRes = await req('PATCH', `/api/posts/${postId}`, {
      token: aliceToken,
      body: {
        content: `${prefix} updated link https://developers.cloudflare.com/d1`,
        tags: [prefix],
      },
    });
    assert.equal(editRes.status, 200);

    const linksAfterEdit = await db
      .prepare(
        'SELECT domain_lower, domain_reversed, url FROM post_links WHERE post_id = ?',
      )
      .bind(postId)
      .all<{ domain_lower: string; domain_reversed: string; url: string }>();
    assert.equal(linksAfterEdit.results.length, 1);
    assert.equal(
      linksAfterEdit.results[0].domain_lower,
      'developers.cloudflare.com',
    );
    assert.equal(
      linksAfterEdit.results[0].domain_reversed,
      'com.cloudflare.developers',
    );

    // 3. Edit post to remove all links
    const editNoLinkRes = await req('PATCH', `/api/posts/${postId}`, {
      token: aliceToken,
      body: {
        content: `${prefix} no links anymore`,
        tags: [prefix],
      },
    });
    assert.equal(editNoLinkRes.status, 200);
    const linksAfterRemove = await db
      .prepare('SELECT domain_lower FROM post_links WHERE post_id = ?')
      .bind(postId)
      .all<{ domain_lower: string }>();
    assert.equal(linksAfterRemove.results.length, 0);

    // 4. Thread create with links + cascade delete
    const threadRes = await req('POST', '/api/posts/threads', {
      token: aliceToken,
      body: {
        posts: [
          {
            content: `${prefix} thread part 1 https://github.com/org/repo`,
            tags: [prefix],
          },
          {
            content: `${prefix} thread part 2 https://blog.cloudflare.com/post`,
            tags: [prefix],
          },
        ],
      },
    });
    assert.equal(threadRes.status, 201);
    const threadData = (await threadRes.json()) as {
      posts: Array<{ id: string }>;
    };
    assert.equal(threadData.posts.length, 2);
    for (const p of threadData.posts) {
      createdPostIds.push(p.id);
    }

    const threadLink1 = await db
      .prepare('SELECT domain_lower FROM post_links WHERE post_id = ?')
      .bind(threadData.posts[0].id)
      .all<{ domain_lower: string }>();
    const threadLink2 = await db
      .prepare('SELECT domain_lower FROM post_links WHERE post_id = ?')
      .bind(threadData.posts[1].id)
      .all<{ domain_lower: string }>();
    assert.deepEqual(
      threadLink1.results.map((r) => r.domain_lower),
      ['github.com'],
    );
    assert.deepEqual(
      threadLink2.results.map((r) => r.domain_lower),
      ['blog.cloudflare.com'],
    );

    // Delete thread part 2 and verify post_links cascade deletion
    const delRes = await req('DELETE', `/api/posts/${threadData.posts[1].id}`, {
      token: aliceToken,
    });
    assert.equal(delRes.status, 200);
    const linksAfterDelete = await db
      .prepare('SELECT domain_lower FROM post_links WHERE post_id = ?')
      .bind(threadData.posts[1].id)
      .all<{ domain_lower: string }>();
    assert.equal(linksAfterDelete.results.length, 0);
  });

  it('filters /api/posts, /api/users/:id/activity, /api/search, and /api/saved-searches accurately', async () => {
    const scopeTag = `${prefix}_scope`;

    // Post 1 (Alice): image + github subdomain link + mentions Bob
    const p1Res = await req('POST', '/api/posts', {
      token: aliceToken,
      body: {
        content: `${scopeTag} release notes @${prefix}_Bob https://docs.github.com/en/actions`,
        tags: [scopeTag, `${prefix}_release`],
        imageUrl: 'https://cdn.example.com/img1.png',
      },
    });
    assert.equal(p1Res.status, 201);
    const p1Id = ((await p1Res.json()) as { post: { id: string } }).post.id;
    createdPostIds.push(p1Id);

    // Post 2 (Bob): poll + spam keyword + spam domain + spoiler tag
    const p2Res = await req('POST', '/api/posts', {
      token: bobToken,
      body: {
        content: `${scopeTag} 广告 spamword "exact promo" https://spam.example/deal`,
        tags: [scopeTag, `${prefix}_spoiler`],
        poll: {
          options: ['Option A', 'Option B'],
          durationSeconds: 86400,
        },
      },
    });
    assert.equal(p2Res.status, 201);
    const p2Id = ((await p2Res.json()) as { post: { id: string } }).post.id;
    createdPostIds.push(p2Id);

    // Post 3 (Alice): plain text mentioning Carol, no media/link/poll
    const p3Res = await req('POST', '/api/posts', {
      token: aliceToken,
      body: {
        content: `${scopeTag} plain update @${prefix}_Carol`,
        tags: [scopeTag],
      },
    });
    assert.equal(p3Res.status, 201);
    const p3Id = ((await p3Res.json()) as { post: { id: string } }).post.id;
    createdPostIds.push(p3Id);

    // Bookmark p1 and p2 for Alice
    const bmNow = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?), (?, ?, ?)`,
      )
      .bind(p1Id, aliceId, bmNow, p2Id, aliceId, bmNow)
      .run();

    // Helper to get post IDs from /api/posts
    async function queryPostIds(
      params: Record<string, string>,
      token?: string,
    ): Promise<{ status: number; ids: string[]; cacheControl: string | null }> {
      const sp = new URLSearchParams({ tag: scopeTag, ...params });
      const res = await req('GET', `/api/posts?${sp.toString()}`, { token });
      const cacheControl = res.headers.get('Cache-Control');
      if (res.status !== 200) {
        return { status: res.status, ids: [], cacheControl };
      }
      const data = (await res.json()) as { posts: Array<{ id: string }> };
      return {
        status: res.status,
        ids: data.posts.map((p) => p.id),
        cacheControl,
      };
    }

    // 1. Content type filters: has:image, has:media, has:link, has:poll, -has:*
    assert.deepEqual((await queryPostIds({ q: 'has:image' })).ids, [p1Id]);
    assert.deepEqual((await queryPostIds({ has: 'media' })).ids, [p1Id]);
    assert.deepEqual((await queryPostIds({ has: 'poll' })).ids, [p2Id]);
    assert.deepEqual(
      (await queryPostIds({ has: 'link' })).ids.sort(),
      [p1Id, p2Id].sort(),
    );
    assert.deepEqual((await queryPostIds({ q: '-has:link -has:poll' })).ids, [
      p3Id,
    ]);

    // 2. Domain filters (exact + subdomain + exclude)
    assert.deepEqual((await queryPostIds({ domain: 'github.com' })).ids, [
      p1Id,
    ]);
    assert.deepEqual(
      (await queryPostIds({ q: 'domain:docs.github.com' })).ids,
      [p1Id],
    );
    assert.deepEqual(
      (await queryPostIds({ q: 'has:link -domain:spam.example' })).ids,
      [p1Id],
    );

    // 3. Mention filters + 401 checks for mentions:me / -mentions:me / -from:me
    assert.deepEqual((await queryPostIds({ mentions: `${prefix}_Bob` })).ids, [
      p1Id,
    ]);
    assert.deepEqual(
      (await queryPostIds({ q: `-mentions:${prefix}_Bob` })).ids.sort(),
      [p2Id, p3Id].sort(),
    );
    assert.equal((await queryPostIds({ q: 'mentions:me' })).status, 401);
    assert.equal((await queryPostIds({ q: '-mentions:me' })).status, 401);
    assert.equal((await queryPostIds({ q: '-from:me' })).status, 401);
    assert.deepEqual((await queryPostIds({ q: 'mentions:me' }, bobToken)).ids, [
      p1Id,
    ]);
    assert.deepEqual((await queryPostIds({ q: '-from:me' }, aliceToken)).ids, [
      p2Id,
    ]);

    // 4. Exclusion filters: FTS5 >=3 code points, LIKE <3 code points, exact phrase, -#tag, -from:
    assert.deepEqual(
      (await queryPostIds({ q: '-spamword' })).ids.sort(),
      [p1Id, p3Id].sort(),
    );
    assert.deepEqual(
      (await queryPostIds({ exclude: '广告' })).ids.sort(),
      [p1Id, p3Id].sort(),
    );
    assert.deepEqual(
      (await queryPostIds({ q: '-"exact promo"' })).ids.sort(),
      [p1Id, p3Id].sort(),
    );
    assert.deepEqual(
      (await queryPostIds({ q: `-#${prefix}_spoiler` })).ids.sort(),
      [p1Id, p3Id].sort(),
    );
    assert.deepEqual(
      (await queryPostIds({ q: `-from:${prefix}_Bob` })).ids.sort(),
      [p1Id, p3Id].sort(),
    );

    // 5. Public feed cache bypass check when new filter is active
    const filteredUnauth = await queryPostIds({ domain: 'github.com' });
    assert.equal(filteredUnauth.status, 200);
    assert.ok(!filteredUnauth.cacheControl?.includes('s-maxage'));

    // 6. Profile posts search (/api/users/:id/activity?tab=posts)
    // Verify has:link works AND cross-author from:/-from: is ignored for security boundary
    const profileRes = await req(
      'GET',
      `/api/users/${aliceId}/activity?tab=posts&q=${encodeURIComponent(`${scopeTag} has:link -from:${prefix}_Alice`)}`,
    );
    assert.equal(profileRes.status, 200);
    const profileData = (await profileRes.json()) as {
      items: Array<{ id: string }>;
    };
    assert.deepEqual(
      profileData.items.map((p) => p.id),
      [p1Id],
    );

    // 7. Bookmarks search (/api/users/:id/activity?tab=bookmarks)
    const bmRes = await req(
      'GET',
      `/api/users/${aliceId}/activity?tab=bookmarks&q=${encodeURIComponent(`${scopeTag} -广告`)}&has=image`,
      { token: aliceToken },
    );
    assert.equal(bmRes.status, 200);
    const bmData = (await bmRes.json()) as { items: Array<{ id: string }> };
    assert.deepEqual(
      bmData.items.map((p) => p.id),
      [p1Id],
    );

    // 8. Unified search (/api/search) type=posts and type=all
    const searchPostsRes = await req(
      'GET',
      `/api/search?type=posts&q=${encodeURIComponent(scopeTag)}&domain=github.com&exclude=${encodeURIComponent('广告')}`,
    );
    assert.equal(searchPostsRes.status, 200);
    const searchPostsData = (await searchPostsRes.json()) as {
      items: Array<{ id: string }>;
    };
    assert.deepEqual(
      searchPostsData.items.map((p) => p.id),
      [p1Id],
    );

    const searchAllRes = await req(
      'GET',
      `/api/search?type=all&q=${encodeURIComponent(scopeTag)}&has=poll`,
    );
    assert.equal(searchAllRes.status, 200);
    const searchAllData = (await searchAllRes.json()) as {
      sections: { posts: { items: Array<{ id: string }> } };
    };
    assert.deepEqual(
      searchAllData.sections.posts.items.map((p) => p.id),
      [p2Id],
    );

    // 9. Saved searches with new fields: create, deduplicate, and list
    const saveRes1 = await req('POST', '/api/saved-searches', {
      token: aliceToken,
      body: {
        query: scopeTag,
        has: 'image,link',
        exclude: '广告',
        mentions: `${prefix}_Bob`,
        domain: 'github.com',
      },
    });
    assert.equal(saveRes1.status, 201);
    const saved1 = (await saveRes1.json()) as {
      savedSearch: {
        id: string;
        query: string;
        author: string;
        since: string;
        until: string;
        lang: string;
        has: string;
        exclude: string;
        mentions: string;
        domain: string;
        label: string;
      };
      alreadySaved: boolean;
    };
    createdSavedSearchIds.push(saved1.savedSearch.id);
    assert.equal(saved1.alreadySaved, false);
    assert.equal(saved1.savedSearch.has, 'image,link');
    assert.equal(saved1.savedSearch.exclude, '广告');
    assert.equal(saved1.savedSearch.mentions, `${prefix}_Bob`);
    assert.equal(saved1.savedSearch.domain, 'github.com');
    const summary1 = formatSearchCriteriaSummary(saved1.savedSearch);
    assert.ok(summary1.includes(scopeTag));
    assert.ok(summary1.includes('含图'));
    assert.ok(summary1.includes('github.com'));

    // Filter-only saved search should generate Chinese summary label
    const saveFilterOnlyRes = await req('POST', '/api/saved-searches', {
      token: aliceToken,
      body: {
        has: 'image,link',
        domain: 'github.com',
      },
    });
    assert.equal(saveFilterOnlyRes.status, 201);
    const savedFilterOnly = (await saveFilterOnlyRes.json()) as {
      savedSearch: {
        id: string;
        query: string;
        author: string;
        since: string;
        until: string;
        lang: string;
        has: string;
        exclude: string;
        mentions: string;
        domain: string;
      };
    };
    createdSavedSearchIds.push(savedFilterOnly.savedSearch.id);
    const summaryFilterOnly = formatSearchCriteriaSummary(
      savedFilterOnly.savedSearch,
    );
    assert.ok(summaryFilterOnly.includes('含图'));
    assert.ok(summaryFilterOnly.includes('github.com'));

    // Duplicate save should deduplicate
    const saveRes2 = await req('POST', '/api/saved-searches', {
      token: aliceToken,
      body: {
        query: scopeTag,
        has: 'link, image',
        exclude: '广告',
        mentions: `@${prefix}_Bob`,
        domain: 'GitHub.com',
      },
    });
    assert.equal(saveRes2.status, 200);
    const saved2 = (await saveRes2.json()) as {
      savedSearch: { id: string };
      alreadySaved: boolean;
    };
    assert.equal(saved2.alreadySaved, true);
    assert.equal(saved2.savedSearch.id, saved1.savedSearch.id);

    // Verify GET /api/saved-searches returns the saved item with all new fields
    const listSavedRes = await req('GET', '/api/saved-searches', {
      token: aliceToken,
    });
    assert.equal(listSavedRes.status, 200);
    const listSavedData = (await listSavedRes.json()) as {
      savedSearches: Array<{
        id: string;
        has: string;
        exclude: string;
        mentions: string;
        domain: string;
      }>;
    };
    const found = listSavedData.savedSearches.find(
      (s) => s.id === saved1.savedSearch.id,
    );
    assert.ok(found);
    assert.equal(found.has, 'link,image');
    assert.equal(found.domain, 'github.com');
  });
});
