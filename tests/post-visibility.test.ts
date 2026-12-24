import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  canViewPostVisibility,
  isValidPostVisibility,
  normalizePostVisibility,
  POST_QUOTE_VISIBILITY_ERROR,
  POST_REPOST_FORBIDDEN_FOLLOWERS_ERROR,
} from '../src/lib/post-visibility';
import { postRoutes } from '../src/routes/posts';
import { seoRoutes } from '../src/routes/seo';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);
app.route('/api/users', userRoutes);
app.route('/', seoRoutes);

describe('post-visibility pure unit tests', () => {
  it('validates and normalizes post visibilities', () => {
    assert.equal(isValidPostVisibility('public'), true);
    assert.equal(isValidPostVisibility('unlisted'), true);
    assert.equal(isValidPostVisibility('followers'), true);
    assert.equal(isValidPostVisibility('direct'), false);
    assert.equal(isValidPostVisibility(''), false);
    assert.equal(isValidPostVisibility(null), false);
    assert.equal(normalizePostVisibility('unlisted'), 'unlisted');
    assert.equal(normalizePostVisibility('followers'), 'followers');
    assert.equal(normalizePostVisibility('invalid'), 'public');
    assert.equal(normalizePostVisibility(undefined), 'public');
  });

  it('evaluates view permission for public, unlisted, and followers posts', () => {
    assert.equal(
      canViewPostVisibility({
        visibility: 'public',
        postAuthorId: 'u_author',
        viewerId: null,
        viewerFollowsAuthor: false,
        viewerIsMentioned: false,
      }),
      true,
    );
    assert.equal(
      canViewPostVisibility({
        visibility: 'unlisted',
        postAuthorId: 'u_author',
        viewerId: null,
        viewerFollowsAuthor: false,
        viewerIsMentioned: false,
      }),
      true,
    );
    assert.equal(
      canViewPostVisibility({
        visibility: 'followers',
        postAuthorId: 'u_author',
        viewerId: null,
        viewerFollowsAuthor: false,
        viewerIsMentioned: false,
      }),
      false,
    );
    assert.equal(
      canViewPostVisibility({
        visibility: 'followers',
        postAuthorId: 'u_author',
        viewerId: 'u_author',
        viewerFollowsAuthor: false,
        viewerIsMentioned: false,
      }),
      true,
    );
    assert.equal(
      canViewPostVisibility({
        visibility: 'followers',
        postAuthorId: 'u_author',
        viewerId: 'u_follower',
        viewerFollowsAuthor: true,
        viewerIsMentioned: false,
      }),
      true,
    );
    assert.equal(
      canViewPostVisibility({
        visibility: 'followers',
        postAuthorId: 'u_author',
        viewerId: 'u_mentioned',
        viewerFollowsAuthor: false,
        viewerIsMentioned: true,
      }),
      true,
    );
    assert.equal(
      canViewPostVisibility({
        visibility: 'followers',
        postAuthorId: 'u_author',
        viewerId: 'u_stranger',
        viewerFollowsAuthor: false,
        viewerIsMentioned: false,
      }),
      false,
    );
  });
});

describe('Post visibility end-to-end API integration', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<AppEnv['Bindings']>>>;
  let db: D1Database;
  let env: AppEnv['Bindings'];

  const runSuffix = crypto.randomUUID().slice(0, 8);
  const uniqueTag = `vistag${runSuffix}`;
  const uniqueKeyword = `viskey_${runSuffix}`;

  const authorId = `vis_author_${runSuffix}`;
  const followerId = `vis_follower_${runSuffix}`;
  const mentionedId = `vis_mentioned_${runSuffix}`;
  const strangerId = `vis_stranger_${runSuffix}`;

  const authorCookie = `tok_author_${runSuffix}`;
  const followerCookie = `tok_follower_${runSuffix}`;
  const mentionedCookie = `tok_mentioned_${runSuffix}`;
  const strangerCookie = `tok_stranger_${runSuffix}`;

  const mentionedNickname = `VisMention_${runSuffix}`;
  const createdPostIds: string[] = [];
  const createdListIds: string[] = [];

  async function seedUser(id: string, nickname: string, sessionToken: string) {
    const nowIso = new Date().toISOString();
    const tokenHash = await sha256Hex(sessionToken);
    const expiresAt = new Date(Date.now() + 3600_000).toISOString();
    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          `${id}@example.com`,
          nickname,
          nickname.toLowerCase(),
          id,
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(`sess_${id}`, id, tokenHash, expiresAt, nowIso),
    ]);
  }

  async function requestJson(
    reqPath: string,
    options?: {
      method?: string;
      cookie?: string;
      body?: Record<string, unknown>;
    },
  ) {
    const headers: Record<string, string> = {};
    if (options?.cookie) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.cookie}`;
    }
    if (options?.body) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await app.request(
      `http://localhost${reqPath}`,
      {
        method: options?.method ?? 'GET',
        headers,
        body: options?.body ? JSON.stringify(options.body) : undefined,
      },
      env,
    );
    const text = await res.text();
    let json: Record<string, unknown> | null = null;
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = null;
    }
    return { status: res.status, headers: res.headers, json, text };
  }

  before(async () => {
    proxy = await getPlatformProxy<AppEnv['Bindings']>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: {
        path: path.resolve(process.cwd(), '.wrangler/state/v3'),
      },
    });
    env = proxy.env;
    db = env.DB;

    await seedUser(authorId, `VisAuthor_${runSuffix}`, authorCookie);
    await seedUser(followerId, `VisFollower_${runSuffix}`, followerCookie);
    await seedUser(mentionedId, mentionedNickname, mentionedCookie);
    await seedUser(strangerId, `VisStranger_${runSuffix}`, strangerCookie);

    const nowIso = new Date().toISOString();
    // followerId follows authorId
    await db
      .prepare(
        'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(followerId, authorId, nowIso)
      .run();
  });

  after(async () => {
    try {
      const userIds = [authorId, followerId, mentionedId, strangerId];
      const cleanupStmts = [];
      for (const postId of createdPostIds) {
        cleanupStmts.push(
          db
            .prepare('DELETE FROM post_bookmarks WHERE post_id = ?')
            .bind(postId),
          db
            .prepare('DELETE FROM post_mentions WHERE post_id = ?')
            .bind(postId),
          db.prepare('DELETE FROM post_tags WHERE post_id = ?').bind(postId),
          db.prepare('DELETE FROM post_reposts WHERE post_id = ?').bind(postId),
          db.prepare('DELETE FROM post_likes WHERE post_id = ?').bind(postId),
          db.prepare('DELETE FROM post_metrics WHERE post_id = ?').bind(postId),
          db.prepare('DELETE FROM comments WHERE post_id = ?').bind(postId),
          db.prepare('DELETE FROM posts WHERE id = ?').bind(postId),
        );
      }
      for (const listId of createdListIds) {
        cleanupStmts.push(
          db
            .prepare('DELETE FROM user_list_members WHERE list_id = ?')
            .bind(listId),
          db.prepare('DELETE FROM user_lists WHERE id = ?').bind(listId),
        );
      }
      for (const uid of userIds) {
        cleanupStmts.push(
          db
            .prepare(
              'DELETE FROM user_follows WHERE follower_id = ? OR following_id = ?',
            )
            .bind(uid, uid),
          db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid),
          db.prepare('DELETE FROM users WHERE id = ?').bind(uid),
        );
      }
      cleanupStmts.push(
        db.prepare('DELETE FROM topic_stats WHERE tag = ?').bind(uniqueTag),
      );
      if (cleanupStmts.length > 0) {
        await db.batch(cleanupStmts);
      }
    } finally {
      await proxy?.dispose();
    }
  });

  it('validates visibility on POST /api/posts and defaults omitted visibility to public', async () => {
    const invalidRes = await requestJson('/api/posts', {
      method: 'POST',
      cookie: authorCookie,
      body: { content: 'Invalid visibility test', visibility: 'direct' },
    });
    assert.equal(invalidRes.status, 400);

    const defaultRes = await requestJson('/api/posts', {
      method: 'POST',
      cookie: authorCookie,
      body: { content: `Default public ${uniqueKeyword} #${uniqueTag}` },
    });
    assert.equal(defaultRes.status, 201);
    const defaultPost = defaultRes.json?.post as {
      id: string;
      visibility: string;
    };
    assert.equal(defaultPost.visibility, 'public');
    createdPostIds.push(defaultPost.id);
  });

  it('enforces full isolation across public feed, search, following feed, custom lists, detail, comments, profile, repost, quote, and SEO/RSS', async () => {
    // Create 3 posts: public, unlisted, followers (mentioning mentionedNickname)
    const pubRes = await requestJson('/api/posts', {
      method: 'POST',
      cookie: authorCookie,
      body: {
        content: `Public post ${uniqueKeyword} #${uniqueTag}`,
        visibility: 'public',
      },
    });
    assert.equal(pubRes.status, 201);
    const pubId = (pubRes.json?.post as { id: string } | undefined)?.id ?? '';
    assert.ok(pubId);
    createdPostIds.push(pubId);

    const unlistedRes = await requestJson('/api/posts', {
      method: 'POST',
      cookie: authorCookie,
      body: {
        content: `Unlisted post ${uniqueKeyword} #${uniqueTag}`,
        visibility: 'unlisted',
      },
    });
    assert.equal(unlistedRes.status, 201);
    assert.equal(
      (unlistedRes.json?.post as { visibility: string } | undefined)
        ?.visibility,
      'unlisted',
    );
    const unlistedId =
      (unlistedRes.json?.post as { id: string } | undefined)?.id ?? '';
    assert.ok(unlistedId);
    createdPostIds.push(unlistedId);

    const followersRes = await requestJson('/api/posts', {
      method: 'POST',
      cookie: authorCookie,
      body: {
        content: `Followers post @${mentionedNickname} ${uniqueKeyword} #${uniqueTag}`,
        visibility: 'followers',
      },
    });
    assert.equal(followersRes.status, 201);
    assert.equal(
      (followersRes.json?.post as { visibility: string } | undefined)
        ?.visibility,
      'followers',
    );
    const followersId =
      (followersRes.json?.post as { id: string } | undefined)?.id ?? '';
    assert.ok(followersId);
    createdPostIds.push(followersId);

    // 1. Public feeds (latest, hot, tag, keyword search) exclude unlisted & followers
    for (const feedUrl of [
      `/api/posts?sort=latest&q=${encodeURIComponent(uniqueKeyword)}`,
      `/api/posts?sort=hot&q=${encodeURIComponent(uniqueKeyword)}`,
      `/api/posts?sort=latest&tag=${encodeURIComponent(uniqueTag)}`,
    ]) {
      const res = await requestJson(feedUrl);
      assert.equal(res.status, 200);
      const ids = ((res.json?.posts as Array<{ id: string }>) ?? []).map(
        (p) => p.id,
      );
      assert.ok(ids.includes(pubId), `expected public post in ${feedUrl}`);
      assert.ok(
        !ids.includes(unlistedId),
        `unlisted post must not appear in ${feedUrl}`,
      );
      assert.ok(
        !ids.includes(followersId),
        `followers post must not appear in ${feedUrl}`,
      );
    }

    // 2. Following feed shows all 3 visibilities for followed author
    const followingRes = await requestJson('/api/posts?sort=following', {
      cookie: followerCookie,
    });
    assert.equal(followingRes.status, 200);
    const followingIds = (
      (followingRes.json?.posts as Array<{ id: string }>) ?? []
    ).map((p) => p.id);
    assert.ok(followingIds.includes(pubId));
    assert.ok(followingIds.includes(unlistedId));
    assert.ok(followingIds.includes(followersId));

    // 3. Custom list: follower sees all 3, stranger sees only public & unlisted
    const nowIso = new Date().toISOString();
    const followerListId = `list_f_${runSuffix}`;
    const strangerListId = `list_s_${runSuffix}`;
    createdListIds.push(followerListId, strangerListId);
    await db.batch([
      db
        .prepare(
          'INSERT INTO user_lists (id, owner_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        )
        .bind(followerListId, followerId, 'Follower List', nowIso, nowIso),
      db
        .prepare(
          'INSERT INTO user_list_members (list_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(followerListId, authorId, nowIso),
      db
        .prepare(
          'INSERT INTO user_lists (id, owner_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        )
        .bind(strangerListId, strangerId, 'Stranger List', nowIso, nowIso),
      db
        .prepare(
          'INSERT INTO user_list_members (list_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(strangerListId, authorId, nowIso),
    ]);

    const followerListRes = await requestJson(
      `/api/posts?listId=${encodeURIComponent(followerListId)}`,
      { cookie: followerCookie },
    );
    assert.equal(followerListRes.status, 200);
    const followerListIds = (
      (followerListRes.json?.posts as Array<{ id: string }>) ?? []
    ).map((p) => p.id);
    assert.ok(followerListIds.includes(pubId));
    assert.ok(followerListIds.includes(unlistedId));
    assert.ok(followerListIds.includes(followersId));

    const strangerListRes = await requestJson(
      `/api/posts?listId=${encodeURIComponent(strangerListId)}`,
      { cookie: strangerCookie },
    );
    assert.equal(strangerListRes.status, 200);
    const strangerListIds = (
      (strangerListRes.json?.posts as Array<{ id: string }>) ?? []
    ).map((p) => p.id);
    assert.ok(strangerListIds.includes(pubId));
    assert.ok(strangerListIds.includes(unlistedId));
    assert.ok(!strangerListIds.includes(followersId));

    // 4. Post detail & comments access control + private cache headers
    const anonUnlistedDetail = await requestJson(`/api/posts/${unlistedId}`);
    assert.equal(anonUnlistedDetail.status, 200);
    assert.equal(
      anonUnlistedDetail.headers.get('cache-control'),
      'private, no-store',
    );

    const anonFollowersDetail = await requestJson(`/api/posts/${followersId}`);
    assert.equal(anonFollowersDetail.status, 404);
    assert.equal(
      anonFollowersDetail.headers.get('cache-control'),
      'private, no-store',
    );

    const strangerFollowersDetail = await requestJson(
      `/api/posts/${followersId}`,
      { cookie: strangerCookie },
    );
    assert.equal(strangerFollowersDetail.status, 404);

    const strangerFollowersComments = await requestJson(
      `/api/posts/${followersId}/comments`,
      { cookie: strangerCookie },
    );
    assert.equal(strangerFollowersComments.status, 404);

    for (const allowedCookie of [
      authorCookie,
      followerCookie,
      mentionedCookie,
    ]) {
      const okDetail = await requestJson(`/api/posts/${followersId}`, {
        cookie: allowedCookie,
      });
      assert.equal(okDetail.status, 200);
      assert.equal(okDetail.headers.get('cache-control'), 'private, no-store');
      assert.equal(
        (okDetail.json?.post as { visibility: string } | undefined)?.visibility,
        'followers',
      );
    }

    // 5. User profile activity filtering
    const anonProfilePosts = await requestJson(
      `/api/users/${authorId}/activity?tab=posts`,
    );
    assert.equal(anonProfilePosts.status, 200);
    const anonProfileIds = (
      (anonProfilePosts.json?.items as Array<{ id: string }>) ?? []
    ).map((p) => p.id);
    assert.ok(anonProfileIds.includes(pubId));
    assert.ok(anonProfileIds.includes(unlistedId));
    assert.ok(!anonProfileIds.includes(followersId));

    const strangerProfilePosts = await requestJson(
      `/api/users/${authorId}/activity?tab=posts`,
      { cookie: strangerCookie },
    );
    const strangerProfileIds = (
      (strangerProfilePosts.json?.items as Array<{ id: string }>) ?? []
    ).map((p) => p.id);
    assert.ok(strangerProfileIds.includes(pubId));
    assert.ok(strangerProfileIds.includes(unlistedId));
    assert.ok(!strangerProfileIds.includes(followersId));

    const followerProfilePosts = await requestJson(
      `/api/users/${authorId}/activity?tab=posts`,
      { cookie: followerCookie },
    );
    const followerProfileIds = (
      (followerProfilePosts.json?.items as Array<{ id: string }>) ?? []
    ).map((p) => p.id);
    assert.ok(followerProfileIds.includes(pubId));
    assert.ok(followerProfileIds.includes(unlistedId));
    assert.ok(followerProfileIds.includes(followersId));

    // 6. Repost protection: 403 for followers post
    const repostFollowersRes = await requestJson(
      `/api/posts/${followersId}/repost`,
      {
        method: 'POST',
        cookie: followerCookie,
      },
    );
    assert.equal(repostFollowersRes.status, 403);
    assert.equal(
      repostFollowersRes.json?.error,
      POST_REPOST_FORBIDDEN_FOLLOWERS_ERROR,
    );

    // 7. Quote protection & quote hydration degradation
    const publicQuoteOfFollowers = await requestJson('/api/posts', {
      method: 'POST',
      cookie: followerCookie,
      body: {
        content: 'Trying to publicly quote followers post',
        quotedPostId: followersId,
        visibility: 'public',
      },
    });
    assert.equal(publicQuoteOfFollowers.status, 403);
    assert.equal(
      publicQuoteOfFollowers.json?.error,
      POST_QUOTE_VISIBILITY_ERROR,
    );

    const unlistedQuoteOfFollowers = await requestJson('/api/posts', {
      method: 'POST',
      cookie: followerCookie,
      body: {
        content: 'Trying to unlisted quote followers post',
        quotedPostId: followersId,
        visibility: 'unlisted',
      },
    });
    assert.equal(unlistedQuoteOfFollowers.status, 403);

    const strangerQuoteOfFollowers = await requestJson('/api/posts', {
      method: 'POST',
      cookie: strangerCookie,
      body: {
        content: 'Stranger trying to quote followers post',
        quotedPostId: followersId,
        visibility: 'followers',
      },
    });
    assert.equal(strangerQuoteOfFollowers.status, 404);

    // Follower CAN quote a followers post when new post is also followers
    const validQuoteRes = await requestJson('/api/posts', {
      method: 'POST',
      cookie: followerCookie,
      body: {
        content: `Valid followers quote ${uniqueKeyword}`,
        quotedPostId: followersId,
        visibility: 'followers',
      },
    });
    assert.equal(validQuoteRes.status, 201);
    const validQuoteId =
      (validQuoteRes.json?.post as { id: string } | undefined)?.id ?? '';
    assert.ok(validQuoteId);
    createdPostIds.push(validQuoteId);

    // Have stranger follow followerId (NOT authorId): stranger can view validQuoteId,
    // but quotedPost (authorId's followers post) must be degraded to unavailable!
    await db
      .prepare(
        'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(strangerId, followerId, nowIso)
      .run();

    const strangerQuoteDetail = await requestJson(
      `/api/posts/${validQuoteId}`,
      {
        cookie: strangerCookie,
      },
    );
    assert.equal(strangerQuoteDetail.status, 200);
    const degradedQuote = (
      strangerQuoteDetail.json?.post as
        | {
            quotedPost: { id: string; unavailable: boolean; content: string };
          }
        | undefined
    )?.quotedPost;
    assert.ok(degradedQuote);
    assert.equal(degradedQuote.id, followersId);
    assert.equal(degradedQuote.unavailable, true);
    assert.equal(degradedQuote.content, '');

    // 8. Sitemap & RSS exclude unlisted and followers posts
    const sitemapPostsRes = await requestJson('/sitemap-posts-1.xml');
    assert.equal(sitemapPostsRes.status, 200);
    assert.ok(sitemapPostsRes.text.includes(pubId));
    assert.ok(!sitemapPostsRes.text.includes(unlistedId));
    assert.ok(!sitemapPostsRes.text.includes(followersId));

    const rssRes = await requestJson('/rss.xml');
    assert.equal(rssRes.status, 200);
    assert.ok(rssRes.text.includes(pubId));
    assert.ok(!rssRes.text.includes(unlistedId));
    assert.ok(!rssRes.text.includes(followersId));

    const topicRssRes = await requestJson(
      `/topics/${encodeURIComponent(uniqueTag)}/rss.xml`,
    );
    assert.equal(topicRssRes.status, 200);
    assert.ok(topicRssRes.text.includes(pubId));
    assert.ok(!topicRssRes.text.includes(unlistedId));
    assert.ok(!topicRssRes.text.includes(followersId));
  });

  it('enforces personal search scope visibility for from:me and in:bookmarks across default latest and hot feeds', async () => {
    const scopeKeyword = `vispersonal_${runSuffix}`;

    const pubRes = await requestJson('/api/posts', {
      method: 'POST',
      cookie: authorCookie,
      body: {
        content: `Personal public ${scopeKeyword}`,
        visibility: 'public',
      },
    });
    assert.equal(pubRes.status, 201);
    const pubId = (pubRes.json?.post as { id: string } | undefined)?.id ?? '';
    assert.ok(pubId);
    createdPostIds.push(pubId);

    const unlistedRes = await requestJson('/api/posts', {
      method: 'POST',
      cookie: authorCookie,
      body: {
        content: `Personal unlisted ${scopeKeyword}`,
        visibility: 'unlisted',
      },
    });
    assert.equal(unlistedRes.status, 201);
    const unlistedId =
      (unlistedRes.json?.post as { id: string } | undefined)?.id ?? '';
    assert.ok(unlistedId);
    createdPostIds.push(unlistedId);

    const followersMentionRes = await requestJson('/api/posts', {
      method: 'POST',
      cookie: authorCookie,
      body: {
        content: `Personal followers mention @${mentionedNickname} ${scopeKeyword}`,
        visibility: 'followers',
      },
    });
    assert.equal(followersMentionRes.status, 201);
    const followersMentionId =
      (followersMentionRes.json?.post as { id: string } | undefined)?.id ?? '';
    assert.ok(followersMentionId);
    createdPostIds.push(followersMentionId);

    const followersOnlyRes = await requestJson('/api/posts', {
      method: 'POST',
      cookie: authorCookie,
      body: {
        content: `Personal followers only ${scopeKeyword}`,
        visibility: 'followers',
      },
    });
    assert.equal(followersOnlyRes.status, 201);
    const followersOnlyId =
      (followersOnlyRes.json?.post as { id: string } | undefined)?.id ?? '';
    assert.ok(followersOnlyId);
    createdPostIds.push(followersOnlyId);

    const nowIso = new Date().toISOString();
    await db.batch([
      // Follower bookmarks all 4 posts
      db
        .prepare(
          'INSERT INTO post_bookmarks (user_id, post_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(followerId, pubId, nowIso),
      db
        .prepare(
          'INSERT INTO post_bookmarks (user_id, post_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(followerId, unlistedId, nowIso),
      db
        .prepare(
          'INSERT INTO post_bookmarks (user_id, post_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(followerId, followersMentionId, nowIso),
      db
        .prepare(
          'INSERT INTO post_bookmarks (user_id, post_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(followerId, followersOnlyId, nowIso),
      // Mentioned user bookmarks both followers posts
      db
        .prepare(
          'INSERT INTO post_bookmarks (user_id, post_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(mentionedId, followersMentionId, nowIso),
      db
        .prepare(
          'INSERT INTO post_bookmarks (user_id, post_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(mentionedId, followersOnlyId, nowIso),
      // Stranger bookmarks unlisted and followers-only posts
      db
        .prepare(
          'INSERT INTO post_bookmarks (user_id, post_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(strangerId, unlistedId, nowIso),
      db
        .prepare(
          'INSERT INTO post_bookmarks (user_id, post_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(strangerId, followersOnlyId, nowIso),
    ]);

    for (const sort of ['latest', 'hot'] as const) {
      // Unauthenticated user: personal operators rejected with 401, public search only recalls public post
      const unauthFromMe = await requestJson(
        `/api/posts?sort=${sort}&q=${encodeURIComponent(`from:me ${scopeKeyword}`)}`,
      );
      assert.equal(unauthFromMe.status, 401);

      const unauthBookmarks = await requestJson(
        `/api/posts?sort=${sort}&q=${encodeURIComponent(`in:bookmarks ${scopeKeyword}`)}`,
      );
      assert.equal(unauthBookmarks.status, 401);

      const unauthSearch = await requestJson(
        `/api/posts?sort=${sort}&q=${encodeURIComponent(scopeKeyword)}`,
      );
      assert.equal(unauthSearch.status, 200);
      assert.equal(unauthSearch.json?.total, 1);
      assert.deepEqual(
        ((unauthSearch.json?.posts as Array<{ id: string }>) ?? []).map(
          (p) => p.id,
        ),
        [pubId],
      );

      // Author using from:me recalls public, unlisted, and followers posts
      const authorFromMe = await requestJson(
        `/api/posts?sort=${sort}&q=${encodeURIComponent(`from:me ${scopeKeyword}`)}`,
        { cookie: authorCookie },
      );
      assert.equal(authorFromMe.status, 200);
      assert.equal(authorFromMe.json?.total, 4);
      const authorFromMeIds = (
        (authorFromMe.json?.posts as Array<{ id: string }>) ?? []
      ).map((p) => p.id);
      assert.ok(authorFromMeIds.includes(pubId));
      assert.ok(authorFromMeIds.includes(unlistedId));
      assert.ok(authorFromMeIds.includes(followersMentionId));
      assert.ok(authorFromMeIds.includes(followersOnlyId));

      // Follower using in:bookmarks recalls all 4 bookmarked posts while following author
      const followerBookmarks = await requestJson(
        `/api/posts?sort=${sort}&q=${encodeURIComponent(`in:bookmarks ${scopeKeyword}`)}`,
        { cookie: followerCookie },
      );
      assert.equal(followerBookmarks.status, 200);
      assert.equal(followerBookmarks.json?.total, 4);
      const followerBookmarkIds = (
        (followerBookmarks.json?.posts as Array<{ id: string }>) ?? []
      ).map((p) => p.id);
      assert.ok(followerBookmarkIds.includes(pubId));
      assert.ok(followerBookmarkIds.includes(unlistedId));
      assert.ok(followerBookmarkIds.includes(followersMentionId));
      assert.ok(followerBookmarkIds.includes(followersOnlyId));

      // Mentioned user recalls mentioned followers post, not unmentioned followers post
      const mentionedBookmarks = await requestJson(
        `/api/posts?sort=${sort}&q=${encodeURIComponent(`in:bookmarks ${scopeKeyword}`)}`,
        { cookie: mentionedCookie },
      );
      assert.equal(mentionedBookmarks.status, 200);
      assert.equal(mentionedBookmarks.json?.total, 1);
      assert.deepEqual(
        ((mentionedBookmarks.json?.posts as Array<{ id: string }>) ?? []).map(
          (p) => p.id,
        ),
        [followersMentionId],
      );

      // Stranger recalls unlisted bookmark, never followers bookmark
      const strangerBookmarks = await requestJson(
        `/api/posts?sort=${sort}&q=${encodeURIComponent(`in:bookmarks ${scopeKeyword}`)}`,
        { cookie: strangerCookie },
      );
      assert.equal(strangerBookmarks.status, 200);
      assert.equal(strangerBookmarks.json?.total, 1);
      assert.deepEqual(
        ((strangerBookmarks.json?.posts as Array<{ id: string }>) ?? []).map(
          (p) => p.id,
        ),
        [unlistedId],
      );
    }

    // Follower unfollows author: followers-only bookmarks must no longer be recalled
    await db
      .prepare(
        'DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?',
      )
      .bind(followerId, authorId)
      .run();

    for (const sort of ['latest', 'hot'] as const) {
      const afterUnfollow = await requestJson(
        `/api/posts?sort=${sort}&q=${encodeURIComponent(`in:bookmarks ${scopeKeyword}`)}`,
        { cookie: followerCookie },
      );
      assert.equal(afterUnfollow.status, 200);
      assert.equal(afterUnfollow.json?.total, 2);
      const afterUnfollowIds = (
        (afterUnfollow.json?.posts as Array<{ id: string }>) ?? []
      ).map((p) => p.id);
      assert.ok(afterUnfollowIds.includes(pubId));
      assert.ok(afterUnfollowIds.includes(unlistedId));
      assert.ok(!afterUnfollowIds.includes(followersMentionId));
      assert.ok(!afterUnfollowIds.includes(followersOnlyId));
    }
  });
});
