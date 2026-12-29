import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  DurableObjectNamespace,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  buildCategoryCsv,
  buildFullUserArchive,
  resolveExportConfig,
} from '../src/lib/data-export';
import { executeCategoryCsvImport } from '../src/lib/data-import';
import {
  createOrUpdateNotification,
  createOrUpdateNotificationsBatch,
} from '../src/lib/notifications';
import {
  clearMutedWordCache,
  getMutedWordCacheStats,
  MAX_MUTED_WORD_LENGTH,
  MAX_MUTED_WORDS_PER_USER,
  MUTED_WORD_CACHE_MAX_ENTRIES,
  type MutedWordRule,
  matchMutedWordLower,
  matchPostMutedWordRules,
  needsUnicodeWordBoundaryCheck,
  shouldSuppressNotificationByMutedWords,
} from '../src/lib/safety';
import { authRoutes } from '../src/routes/auth';
import { notificationRoutes } from '../src/routes/notifications';
import { postRoutes } from '../src/routes/posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);
app.route('/api/posts', postRoutes);
app.route('/api/notifications', notificationRoutes);

describe('Muted words & topics CRUD, feed/search/notification filtering, and limits', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `mw_${Date.now()}`;
  const viewerId = `${prefix}_viewer`;
  const followedId = `${prefix}_followed`;
  const strangerId = `${prefix}_stranger`;
  const limitUserId = `${prefix}_limit`;

  const viewerToken = `${prefix}_viewer_tok`;
  const limitToken = `${prefix}_limit_tok`;

  const now = '2026-06-01T12:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  // Unique token so search/tag assertions are isolated from seeded posts
  const scopeMarker = `mwmark${Date.now().toString(36)}`;
  const spoilerWord = `spoil${Date.now().toString(36)}`;
  const topicTag = `tpc${Date.now().toString(36)}`;

  const postIds: string[] = [];
  const notifIds: string[] = [];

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

  async function seedPost(params: {
    id: string;
    authorId: string;
    content: string;
    tags?: string[];
    likesCount?: number;
    createdAt?: string;
  }) {
    const createdAt = params.createdAt ?? now;
    const tags = params.tags ?? [];
    postIds.push(params.id);
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
         VALUES (?, ?, ?, '', ?, ?, 0, ?, ?)`,
      )
      .bind(
        params.id,
        params.authorId,
        params.content,
        JSON.stringify(tags),
        params.likesCount ?? 0,
        createdAt,
        createdAt,
      )
      .run();
    for (const tag of tags) {
      await db
        .prepare(
          'INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
        )
        .bind(params.id, tag, createdAt)
        .run();
    }
  }

  async function seedNotification(params: {
    id: string;
    recipientId: string;
    actorId: string;
    type: 'comment' | 'like' | 'mention';
    postId: string | null;
    contentPreview: string;
  }) {
    notifIds.push(params.id);
    await db
      .prepare(
        `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, NULL, ?, 0, ?)`,
      )
      .bind(
        params.id,
        params.recipientId,
        params.actorId,
        params.type,
        params.postId,
        params.contentPreview,
        now,
      )
      .run();
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const users = [
      { id: viewerId, nick: `Viewer_${prefix.slice(-5)}`, token: viewerToken },
      { id: followedId, nick: `Followed_${prefix.slice(-5)}`, token: null },
      { id: strangerId, nick: `Stranger_${prefix.slice(-5)}`, token: null },
      { id: limitUserId, nick: `Limit_${prefix.slice(-5)}`, token: limitToken },
    ];

    for (const u of users) {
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
          now,
          now,
        )
        .run();

      if (u.token) {
        const tokenHash = await sha256Hex(u.token);
        await db
          .prepare(
            `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(crypto.randomUUID(), u.id, tokenHash, futureExp, now)
          .run();
      }
    }

    // Viewer follows followedId (NOT strangerId)
    await db
      .prepare(
        'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(viewerId, followedId, now)
      .run();

    // Seed posts covering content, tags, followed vs stranger, self-authored, and SQL wildcards
    await seedPost({
      id: `${prefix}_p_stranger_content`,
      authorId: strangerId,
      content: `${scopeMarker} 大结局 ${spoilerWord.toUpperCase()} 正文讨论`,
      tags: ['normal'],
      likesCount: 20,
      createdAt: '2026-06-01T12:05:00.000Z',
    });
    await seedPost({
      id: `${prefix}_p_stranger_tag_only`,
      authorId: strangerId,
      content: `${scopeMarker} 只带话题标签的动态`,
      tags: [topicTag.toUpperCase()],
      likesCount: 15,
      createdAt: '2026-06-01T12:04:00.000Z',
    });
    await seedPost({
      id: `${prefix}_p_followed_spoiler`,
      authorId: followedId,
      content: `${scopeMarker} 已关注博主发的 ${spoilerWord} 讨论`,
      tags: [topicTag],
      likesCount: 10,
      createdAt: '2026-06-01T12:03:00.000Z',
    });
    await seedPost({
      id: `${prefix}_p_self_spoiler`,
      authorId: viewerId,
      content: `${scopeMarker} 我自己发的 ${spoilerWord} 动态`,
      tags: [topicTag],
      likesCount: 5,
      createdAt: '2026-06-01T12:02:00.000Z',
    });
    await seedPost({
      id: `${prefix}_p_wildcard_literal`,
      authorId: strangerId,
      content: `${scopeMarker} 限时 100%_优惠 活动`,
      tags: [],
      likesCount: 2,
      createdAt: '2026-06-01T12:01:00.000Z',
    });
    await seedPost({
      id: `${prefix}_p_wildcard_nonmatch`,
      authorId: strangerId,
      content: `${scopeMarker} 限时 10099优惠 活动`,
      tags: [],
      likesCount: 1,
      createdAt: '2026-06-01T12:00:00.000Z',
    });

    // Seed notifications for viewer
    await seedNotification({
      id: `${prefix}_n_stranger_spoiler`,
      recipientId: viewerId,
      actorId: strangerId,
      type: 'comment',
      postId: `${prefix}_p_self_spoiler`,
      contentPreview: `陌生人评论了 ${spoilerWord} 内容`,
    });
    await seedNotification({
      id: `${prefix}_n_stranger_tag_post`,
      recipientId: viewerId,
      actorId: strangerId,
      type: 'like',
      postId: `${prefix}_p_stranger_tag_only`,
      contentPreview: '赞了你的动态',
    });
    await seedNotification({
      id: `${prefix}_n_followed_spoiler`,
      recipientId: viewerId,
      actorId: followedId,
      type: 'mention',
      postId: `${prefix}_p_followed_spoiler`,
      contentPreview: `关注对象提到了 ${spoilerWord}`,
    });
    await seedNotification({
      id: `${prefix}_n_clean`,
      recipientId: viewerId,
      actorId: strangerId,
      type: 'comment',
      postId: `${prefix}_p_wildcard_nonmatch`,
      contentPreview: '一条普通友好评论',
    });
  });

  after(async () => {
    await db
      .prepare('DELETE FROM user_muted_words WHERE user_id IN (?, ?, ?, ?)')
      .bind(viewerId, followedId, strangerId, limitUserId)
      .run();
    for (const nid of notifIds) {
      await db
        .prepare('DELETE FROM notifications WHERE id = ?')
        .bind(nid)
        .run();
    }
    for (const pid of postIds) {
      await db
        .prepare('DELETE FROM post_tags WHERE post_id = ?')
        .bind(pid)
        .run();
      await db.prepare('DELETE FROM posts WHERE id = ?').bind(pid).run();
    }
    await db
      .prepare('DELETE FROM user_follows WHERE follower_id = ?')
      .bind(viewerId)
      .run();
    await db
      .prepare('DELETE FROM sessions WHERE user_id IN (?, ?)')
      .bind(viewerId, limitUserId)
      .run();
    await db
      .prepare('DELETE FROM users WHERE id IN (?, ?, ?, ?)')
      .bind(viewerId, followedId, strangerId, limitUserId)
      .run();
    await disposeProxy();
  });

  it('rejects unauthenticated requests to muted-words endpoints with 401', async () => {
    assert.equal((await req('/api/users/me/muted-words')).status, 401);
    assert.equal(
      (
        await req('/api/users/me/muted-words', {
          method: 'POST',
          body: { keyword: 'test' },
        })
      ).status,
      401,
    );
    assert.equal(
      (await req('/api/users/me/muted-words/nonexistent', { method: 'DELETE' }))
        .status,
      401,
    );
  });

  it('validates input fields and returns clear Chinese errors', async () => {
    const emptyRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: { keyword: '   ###  ' },
    });
    assert.equal(emptyRes.status, 400);

    const tooLongRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: { keyword: 'a'.repeat(65) },
    });
    assert.equal(tooLongRes.status, 400);

    const badTargetRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: { keyword: 'ok', target: 'invalid' },
    });
    assert.equal(badTargetRes.status, 400);

    const badScopeRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: { keyword: 'ok', actorScope: 'invalid' },
    });
    assert.equal(badScopeRes.status, 400);

    const badDurationRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: { keyword: 'ok', durationHours: 9999 },
    });
    assert.equal(badDurationRes.status, 400);
  });

  it('normalizes #prefix and case, supports idempotent upsert, and filters feeds & search consistently', async () => {
    // 1. Add content-only rule with actorScope = 'exclude_following'
    const createRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: {
        keyword: `  #${spoilerWord.toUpperCase()}  `,
        target: 'content',
        actorScope: 'exclude_following',
        muteNotifications: false,
        durationHours: 24 * 7,
      },
    });
    assert.equal(createRes.status, 200);
    const createJson = (await createRes.json()) as {
      ok: boolean;
      updated: boolean;
      rule: {
        id: string;
        keyword: string;
        target: string;
        actorScope: string;
        muteNotifications: boolean;
        expiresAt: string | null;
      };
    };
    assert.equal(createJson.ok, true);
    assert.equal(createJson.updated, false);
    assert.equal(createJson.rule.keyword, spoilerWord);
    assert.equal(createJson.rule.target, 'content');
    assert.equal(createJson.rule.actorScope, 'exclude_following');
    assert.ok(createJson.rule.expiresAt);

    // Search with scopeMarker across latest & hot
    for (const sort of ['latest', 'hot'] as const) {
      const res = await req(
        `/api/posts?q=${encodeURIComponent(scopeMarker)}&sort=${sort}`,
        { token: viewerToken },
      );
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        posts: Array<{ id: string }>;
        total: number;
      };
      const ids = data.posts.map((p) => p.id);
      assert.equal(data.total, ids.length);
      // Stranger's content-matching post is hidden
      assert.ok(!ids.includes(`${prefix}_p_stranger_content`));
      // Followed author's post is kept because actorScope = exclude_following
      assert.ok(ids.includes(`${prefix}_p_followed_spoiler`));
      // Self-authored post is always kept
      assert.ok(ids.includes(`${prefix}_p_self_spoiler`));
      // Tag-only post (without spoilerWord in content) is kept
      assert.ok(ids.includes(`${prefix}_p_stranger_tag_only`));
    }

    // Guest sees all 6 posts (progressive compatibility)
    const guestRes = await req(
      `/api/posts?q=${encodeURIComponent(scopeMarker)}&sort=latest`,
    );
    const guestData = (await guestRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.equal(guestData.total, 6);

    // 2. Idempotent upsert same keyword to actorScope = 'all' -> hides followed author's post in following feed too
    const upsertRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: {
        keyword: spoilerWord,
        target: 'both',
        actorScope: 'all',
        muteNotifications: false,
      },
    });
    assert.equal(upsertRes.status, 200);
    const upsertJson = (await upsertRes.json()) as {
      updated: boolean;
      rule: { id: string; actorScope: string; expiresAt: string | null };
    };
    assert.equal(upsertJson.updated, true);
    assert.equal(upsertJson.rule.id, createJson.rule.id);
    assert.equal(upsertJson.rule.actorScope, 'all');
    assert.equal(upsertJson.rule.expiresAt, null);

    // Following feed now hides followed author's spoiler post
    const followingRes = await req(
      `/api/posts?q=${encodeURIComponent(scopeMarker)}&sort=following`,
      { token: viewerToken },
    );
    const followingData = (await followingRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.equal(followingData.total, 0);
    assert.equal(followingData.posts.length, 0);

    // 3. Add tag-only rule for #topicTag
    const tagRuleRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: {
        keyword: `#${topicTag}`,
        target: 'tag',
        actorScope: 'all',
        muteNotifications: true,
      },
    });
    assert.equal(tagRuleRes.status, 200);
    const tagRuleJson = (await tagRuleRes.json()) as { rule: { id: string } };

    // Tag search returns ONLY self-authored post (stranger & followed posts with topicTag are hidden)
    const tagSearchRes = await req(
      `/api/posts?tag=${encodeURIComponent(topicTag)}`,
      { token: viewerToken },
    );
    const tagSearchData = (await tagSearchRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.equal(tagSearchData.total, 1);
    assert.deepEqual(
      tagSearchData.posts.map((p) => p.id),
      [`${prefix}_p_self_spoiler`],
    );

    // 4. SQL wildcard characters (% and _) match literally, not as wildcards
    const wildcardRuleRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: { keyword: '100%_', target: 'content' },
    });
    const wildcardRuleJson = (await wildcardRuleRes.json()) as {
      rule: { id: string };
    };

    const wildcardPostsRes = await req(
      `/api/posts?q=${encodeURIComponent(scopeMarker)}`,
      { token: viewerToken },
    );
    const wildcardPostsData = (await wildcardPostsRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    const wIds = wildcardPostsData.posts.map((p) => p.id);
    assert.ok(!wIds.includes(`${prefix}_p_wildcard_literal`));
    assert.ok(wIds.includes(`${prefix}_p_wildcard_nonmatch`));
    assert.equal(wildcardPostsData.total, wIds.length);

    // Cleanup wildcard rule
    await req(`/api/users/me/muted-words/${wildcardRuleJson.rule.id}`, {
      method: 'DELETE',
      token: viewerToken,
    });
    // Keep spoilerWord and topicTag rules for notification & expiry tests
    await req(`/api/users/me/muted-words/${tagRuleJson.rule.id}`, {
      method: 'DELETE',
      token: viewerToken,
    });
    await req(`/api/users/me/muted-words/${createJson.rule.id}`, {
      method: 'DELETE',
      token: viewerToken,
    });
  });

  it('filters notifications and unread counts only when muteNotifications is enabled, and respects expiry', async () => {
    // Baseline: all 4 notifications visible
    const baseNotifRes = await req('/api/notifications', {
      token: viewerToken,
    });
    const baseNotif = (await baseNotifRes.json()) as {
      notifications: Array<{ id: string }>;
      total: number;
      unreadCount: number;
    };
    assert.equal(baseNotif.total, 4);
    assert.equal(baseNotif.unreadCount, 4);

    // Rule with muteNotifications = false should NOT filter notifications
    const noNotifRuleRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: {
        keyword: spoilerWord,
        target: 'both',
        actorScope: 'all',
        muteNotifications: false,
      },
    });
    const noNotifRule = (await noNotifRuleRes.json()) as {
      rule: { id: string };
    };

    const afterFalseRes = await req('/api/notifications/unread-count', {
      token: viewerToken,
    });
    const afterFalse = (await afterFalseRes.json()) as {
      notificationsUnread: number;
    };
    assert.equal(afterFalse.notificationsUnread, 4);

    // Update rule to muteNotifications = true and actorScope = 'exclude_following'
    await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: {
        keyword: spoilerWord,
        target: 'both',
        actorScope: 'exclude_following',
        muteNotifications: true,
      },
    });

    // Also add tag rule with muteNotifications = true
    const tagNotifRuleRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: {
        keyword: topicTag,
        target: 'tag',
        actorScope: 'all',
        muteNotifications: true,
      },
    });
    const tagNotifRule = (await tagNotifRuleRes.json()) as {
      rule: { id: string };
    };

    // Now:
    // - n_stranger_spoiler hidden (spoilerWord, stranger)
    // - n_stranger_tag_post hidden (topicTag on associated post)
    // - n_followed_spoiler hidden by topicTag (since followed post has topicTag and tag rule has actorScope='all')
    // - n_clean visible
    const filteredNotifRes = await req('/api/notifications', {
      token: viewerToken,
    });
    const filteredNotif = (await filteredNotifRes.json()) as {
      notifications: Array<{ id: string }>;
      total: number;
      unreadCount: number;
    };
    assert.equal(filteredNotif.total, 1);
    assert.equal(filteredNotif.unreadCount, 1);
    assert.deepEqual(
      filteredNotif.notifications.map((n) => n.id),
      [`${prefix}_n_clean`],
    );

    const unreadCountRes = await req('/api/notifications/unread-count', {
      token: viewerToken,
    });
    const unreadCountData = (await unreadCountRes.json()) as {
      notificationsUnread: number;
    };
    assert.equal(unreadCountData.notificationsUnread, 1);

    // Expire both rules in DB -> rules vanish from GET /me/muted-words and notifications/posts recover
    const pastIso = '2020-01-01T00:00:00.000Z';
    await db
      .prepare('UPDATE user_muted_words SET expires_at = ? WHERE user_id = ?')
      .bind(pastIso, viewerId)
      .run();

    const listAfterExpiryRes = await req('/api/users/me/muted-words', {
      token: viewerToken,
    });
    const listAfterExpiry = (await listAfterExpiryRes.json()) as {
      rules: Array<{ id: string }>;
    };
    assert.equal(listAfterExpiry.rules.length, 0);

    const notifAfterExpiryRes = await req('/api/notifications/unread-count', {
      token: viewerToken,
    });
    const notifAfterExpiry = (await notifAfterExpiryRes.json()) as {
      notificationsUnread: number;
    };
    assert.equal(notifAfterExpiry.notificationsUnread, 4);

    // Cleanup
    await req(`/api/users/me/muted-words/${noNotifRule.rule.id}`, {
      method: 'DELETE',
      token: viewerToken,
    });
    await req(`/api/users/me/muted-words/${tagNotifRule.rule.id}`, {
      method: 'DELETE',
      token: viewerToken,
    });
  });

  it('enforces the 50 active rules limit while still allowing feed queries without hitting SQL parameter limits', async () => {
    for (let i = 0; i < MAX_MUTED_WORDS_PER_USER; i++) {
      const res = await req('/api/users/me/muted-words', {
        method: 'POST',
        token: limitToken,
        body: { keyword: `limitword_${i}` },
      });
      assert.equal(res.status, 200);
    }

    // 51st distinct keyword rejected
    const overLimitRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: limitToken,
      body: { keyword: 'limitword_overflow' },
    });
    assert.equal(overLimitRes.status, 400);

    // Updating an existing active keyword still succeeds
    const updateExistingRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: limitToken,
      body: { keyword: 'limitword_0', target: 'tag' },
    });
    assert.equal(updateExistingRes.status, 200);

    // Querying GET /api/posts with 50 active rules succeeds (no SQLITE_MAX_VARIABLE_NUMBER error)
    const postsRes = await req(
      `/api/posts?q=${encodeURIComponent(scopeMarker)}`,
      { token: limitToken },
    );
    assert.equal(postsRes.status, 200);
    const postsJson = (await postsRes.json()) as { total: number };
    assert.equal(postsJson.total, 6);
  });

  it('suppresses realtime notification:new push when muted word rule with muteNotifications matches', async () => {
    const pushedEvents: Array<{ userId: string; payload: unknown }> = [];
    const mockRealtime = {
      idFromName(name: string) {
        return name as unknown as ReturnType<
          DurableObjectNamespace['idFromName']
        >;
      },
      get(id: unknown) {
        return {
          async fetch(_url: string, init?: RequestInit) {
            const payload = init?.body ? JSON.parse(String(init.body)) : null;
            pushedEvents.push({ userId: String(id), payload });
            return new Response('ok', { status: 200 });
          },
        };
      },
    } as unknown as DurableObjectNamespace;

    const env = { DB: db, USER_REALTIME: mockRealtime };

    // Add spoilerWord rule with muteNotifications = true and exclude_following
    const ruleRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: {
        keyword: spoilerWord,
        target: 'content',
        actorScope: 'exclude_following',
        muteNotifications: true,
      },
    });
    assert.equal(ruleRes.status, 200);
    const ruleJson = (await ruleRes.json()) as { rule: { id: string } };

    // Add tag-only rule with muteNotifications = true and actorScope = all
    const tagRuleRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: {
        keyword: `#${topicTag}`,
        target: 'tag',
        actorScope: 'all',
        muteNotifications: true,
      },
    });
    assert.equal(tagRuleRes.status, 200);
    const tagRuleJson = (await tagRuleRes.json()) as { rule: { id: string } };

    try {
      // 1. Stranger comment with spoilerWord in contentPreview -> suppressed
      await createOrUpdateNotification(env, {
        recipientId: viewerId,
        actorId: strangerId,
        type: 'comment',
        postId: `${prefix}_p_wildcard_nonmatch`,
        contentPreview: `包含 ${spoilerWord} 的实时评论`,
      });
      assert.equal(pushedEvents.length, 0);

      // 2. Stranger like on post with topicTag -> suppressed by tag rule
      await createOrUpdateNotification(env, {
        recipientId: viewerId,
        actorId: strangerId,
        type: 'like',
        postId: `${prefix}_p_stranger_tag_only`,
        contentPreview: '赞了你的动态',
      });
      assert.equal(pushedEvents.length, 0);

      // 3. Stranger mention on post whose content contains spoilerWord -> suppressed
      await createOrUpdateNotification(env, {
        recipientId: viewerId,
        actorId: strangerId,
        type: 'mention',
        postId: `${prefix}_p_stranger_content`,
        contentPreview: '提到了你',
      });
      assert.equal(pushedEvents.length, 0);

      // 4. Followed author comment with spoilerWord (on post without topicTag) -> NOT suppressed (exclude_following)
      await createOrUpdateNotification(env, {
        recipientId: viewerId,
        actorId: followedId,
        type: 'comment',
        postId: `${prefix}_p_wildcard_nonmatch`,
        contentPreview: `已关注用户的 ${spoilerWord} 评论`,
      });
      assert.equal(pushedEvents.length, 1);
      assert.equal(
        (pushedEvents[0]?.payload as { type?: string })?.type,
        'notification:new',
      );

      // 5. Stranger comment with non-matching text on non-matching post -> pushed
      await createOrUpdateNotification(env, {
        recipientId: viewerId,
        actorId: strangerId,
        type: 'comment',
        postId: `${prefix}_p_wildcard_nonmatch`,
        contentPreview: '一条完全正常的评论',
      });
      assert.equal(pushedEvents.length, 2);

      // 6. Updating spoilerWord rule to muteNotifications = false -> stranger spoiler pushes normally
      await req('/api/users/me/muted-words', {
        method: 'POST',
        token: viewerToken,
        body: {
          keyword: spoilerWord,
          target: 'content',
          actorScope: 'all',
          muteNotifications: false,
        },
      });
      await createOrUpdateNotification(env, {
        recipientId: viewerId,
        actorId: strangerId,
        type: 'comment',
        postId: `${prefix}_p_wildcard_nonmatch`,
        contentPreview: `未静音通知的 ${spoilerWord} 评论`,
      });
      assert.equal(pushedEvents.length, 3);
    } finally {
      await req(`/api/users/me/muted-words/${ruleJson.rule.id}`, {
        method: 'DELETE',
        token: viewerToken,
      });
      await req(`/api/users/me/muted-words/${tagRuleJson.rule.id}`, {
        method: 'DELETE',
        token: viewerToken,
      });
    }
  });

  it('filters comments and replies in post detail and comment pagination endpoints while preserving self-authored items', async () => {
    const targetPostId = `${prefix}_p_wildcard_nonmatch`;
    const cStrangerSpoiler = `${prefix}_c_stranger_spoiler`;
    const cStrangerTagHash = `${prefix}_c_stranger_tag_hash`;
    const cStrangerTagPlain = `${prefix}_c_stranger_tag_plain`;
    const cFollowedSpoiler = `${prefix}_c_followed_spoiler`;
    const cSelfSpoiler = `${prefix}_c_self_spoiler`;
    const rStrangerSpoiler = `${prefix}_r_stranger_spoiler`;
    const rSelfSpoiler = `${prefix}_r_self_spoiler`;
    const rNormal = `${prefix}_r_normal`;

    const commentsToSeed = [
      {
        id: cStrangerSpoiler,
        authorId: strangerId,
        content: `陌生人评论包含 ${spoilerWord}`,
        createdAt: '2026-06-01T13:01:00.000Z',
      },
      {
        id: cStrangerTagHash,
        authorId: strangerId,
        content: `陌生人带话题 #${topicTag} 的评论`,
        createdAt: '2026-06-01T13:02:00.000Z',
      },
      {
        id: cStrangerTagPlain,
        authorId: strangerId,
        content: `陌生人纯文本 ${topicTag} 不带井号`,
        createdAt: '2026-06-01T13:03:00.000Z',
      },
      {
        id: cFollowedSpoiler,
        authorId: followedId,
        content: `已关注用户的 ${spoilerWord} 评论`,
        createdAt: '2026-06-01T13:04:00.000Z',
      },
      {
        id: cSelfSpoiler,
        authorId: viewerId,
        content: `我自己的 ${spoilerWord} 评论`,
        createdAt: '2026-06-01T13:05:00.000Z',
      },
    ];

    for (const cm of commentsToSeed) {
      await db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(cm.id, targetPostId, cm.authorId, cm.content, cm.createdAt)
        .run();
    }

    const repliesToSeed = [
      {
        id: rStrangerSpoiler,
        commentId: cSelfSpoiler,
        authorId: strangerId,
        content: `陌生人回复包含 ${spoilerWord}`,
        createdAt: '2026-06-01T13:06:00.000Z',
      },
      {
        id: rSelfSpoiler,
        commentId: cSelfSpoiler,
        authorId: viewerId,
        content: `我自己回复包含 ${spoilerWord}`,
        createdAt: '2026-06-01T13:07:00.000Z',
      },
      {
        id: rNormal,
        commentId: cSelfSpoiler,
        authorId: strangerId,
        content: '陌生人正常回复',
        createdAt: '2026-06-01T13:08:00.000Z',
      },
    ];

    for (const rp of repliesToSeed) {
      await db
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
           VALUES (?, ?, ?, ?, NULL, ?, ?)`,
        )
        .bind(
          rp.id,
          rp.commentId,
          targetPostId,
          rp.authorId,
          rp.content,
          rp.createdAt,
        )
        .run();
    }

    const spoilerRuleRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: {
        keyword: spoilerWord,
        target: 'content',
        actorScope: 'exclude_following',
      },
    });
    const spoilerRule = (await spoilerRuleRes.json()) as {
      rule: { id: string };
    };

    const tagRuleRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: {
        keyword: `#${topicTag}`,
        target: 'tag',
        actorScope: 'all',
      },
    });
    const tagRule = (await tagRuleRes.json()) as { rule: { id: string } };

    try {
      // Check GET /api/posts/:id/comments
      const commentsRes = await req(`/api/posts/${targetPostId}/comments`, {
        token: viewerToken,
      });
      assert.equal(commentsRes.status, 200);
      const commentsJson = (await commentsRes.json()) as {
        comments: Array<{
          id: string;
          replies: Array<{ id: string }>;
        }>;
        commentPagination: { totalTopLevel: number };
      };
      const commentIds = commentsJson.comments.map((c) => c.id);
      assert.equal(commentsJson.commentPagination.totalTopLevel, 3);
      assert.deepEqual(commentIds, [
        cStrangerTagPlain,
        cFollowedSpoiler,
        cSelfSpoiler,
      ]);

      const selfComment = commentsJson.comments.find(
        (c) => c.id === cSelfSpoiler,
      );
      assert.ok(selfComment);
      assert.deepEqual(
        selfComment.replies.map((r) => r.id),
        [rSelfSpoiler, rNormal],
      );

      // Check GET /api/posts/:id matches identical filtering
      const detailRes = await req(`/api/posts/${targetPostId}`, {
        token: viewerToken,
      });
      assert.equal(detailRes.status, 200);
      const detailJson = (await detailRes.json()) as {
        comments: Array<{ id: string; replies: Array<{ id: string }> }>;
        commentPagination: { totalTopLevel: number };
      };
      assert.equal(detailJson.commentPagination.totalTopLevel, 3);
      assert.deepEqual(
        detailJson.comments.map((c) => c.id),
        [cStrangerTagPlain, cFollowedSpoiler, cSelfSpoiler],
      );
      const detailSelfComment = detailJson.comments.find(
        (c) => c.id === cSelfSpoiler,
      );
      assert.deepEqual(
        detailSelfComment?.replies.map((r) => r.id),
        [rSelfSpoiler, rNormal],
      );
    } finally {
      await req(`/api/users/me/muted-words/${spoilerRule.rule.id}`, {
        method: 'DELETE',
        token: viewerToken,
      });
      await req(`/api/users/me/muted-words/${tagRule.rule.id}`, {
        method: 'DELETE',
        token: viewerToken,
      });
      await db
        .prepare('DELETE FROM comment_replies WHERE post_id = ?')
        .bind(targetPostId)
        .run();
      await db
        .prepare('DELETE FROM comments WHERE post_id = ?')
        .bind(targetPostId)
        .run();
    }
  });

  it('filters user profile posts, likes, bookmarks, comments, and replies tabs consistently', async () => {
    const bookmarkStrangerPost = `${prefix}_p_stranger_content`;
    const bookmarkSelfPost = `${prefix}_p_self_spoiler`;
    const bookmarkNormalPost = `${prefix}_p_wildcard_nonmatch`;

    // Viewer bookmarks stranger's spoiler post, viewer's own spoiler post, and a normal post
    for (const pid of [
      bookmarkStrangerPost,
      bookmarkSelfPost,
      bookmarkNormalPost,
    ]) {
      await db
        .prepare(
          'INSERT OR IGNORE INTO post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(pid, viewerId, now)
        .run();
    }

    // Stranger likes stranger's spoiler post, self's spoiler post, and normal post
    for (const pid of [
      bookmarkStrangerPost,
      bookmarkSelfPost,
      bookmarkNormalPost,
    ]) {
      await db
        .prepare(
          'INSERT OR IGNORE INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(pid, strangerId, now)
        .run();
    }

    // Stranger comments and replies (one matching spoilerWord, one normal)
    const cProfileSpoiler = `${prefix}_c_prof_spoiler`;
    const cProfileNormal = `${prefix}_c_prof_normal`;
    const rProfileSpoiler = `${prefix}_r_prof_spoiler`;
    const rProfileNormal = `${prefix}_r_prof_normal`;
    await db
      .prepare(
        'INSERT INTO comments (id, post_id, author_id, content, created_at) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        cProfileSpoiler,
        bookmarkNormalPost,
        strangerId,
        `个人主页里的 ${spoilerWord} 评论`,
        now,
      )
      .run();
    await db
      .prepare(
        'INSERT INTO comments (id, post_id, author_id, content, created_at) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        cProfileNormal,
        bookmarkNormalPost,
        strangerId,
        '个人主页里的正常评论',
        now,
      )
      .run();
    await db
      .prepare(
        'INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at) VALUES (?, ?, ?, ?, NULL, ?, ?)',
      )
      .bind(
        rProfileSpoiler,
        cProfileNormal,
        bookmarkNormalPost,
        strangerId,
        `个人主页里的 ${spoilerWord} 回复`,
        now,
      )
      .run();
    await db
      .prepare(
        'INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at) VALUES (?, ?, ?, ?, NULL, ?, ?)',
      )
      .bind(
        rProfileNormal,
        cProfileNormal,
        bookmarkNormalPost,
        strangerId,
        '个人主页里的正常回复',
        now,
      )
      .run();

    const ruleRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: {
        keyword: spoilerWord,
        target: 'both',
        actorScope: 'all',
      },
    });
    const rule = (await ruleRes.json()) as { rule: { id: string } };

    try {
      // 1. Viewer's bookmarks: hides stranger's spoiler post, keeps viewer's own spoiler post & normal post
      const bmRes = await req('/api/users/me/activity?tab=bookmarks', {
        token: viewerToken,
      });
      assert.equal(bmRes.status, 200);
      const bmJson = (await bmRes.json()) as {
        items: Array<{ id: string }>;
        total: number;
      };
      assert.equal(bmJson.total, 2);
      const bmIds = bmJson.items.map((p) => p.id);
      assert.ok(!bmIds.includes(bookmarkStrangerPost));
      assert.ok(bmIds.includes(bookmarkSelfPost));
      assert.ok(bmIds.includes(bookmarkNormalPost));

      // 2. Stranger's posts tab: hides stranger's spoiler post, keeps remaining 3 posts
      const strangerPostsRes = await req(
        `/api/users/${strangerId}/activity?tab=posts`,
        { token: viewerToken },
      );
      assert.equal(strangerPostsRes.status, 200);
      const strangerPostsJson = (await strangerPostsRes.json()) as {
        items: Array<{ id: string }>;
        total: number;
      };
      assert.equal(strangerPostsJson.total, strangerPostsJson.items.length);
      assert.ok(
        !strangerPostsJson.items.some((p) => p.id === bookmarkStrangerPost),
      );
      assert.ok(
        strangerPostsJson.items.some((p) => p.id === bookmarkNormalPost),
      );

      // 3. Viewer's own posts tab: keeps viewer's own spoiler post
      const selfPostsRes = await req('/api/users/me/activity?tab=posts', {
        token: viewerToken,
      });
      const selfPostsJson = (await selfPostsRes.json()) as {
        items: Array<{ id: string }>;
        total: number;
      };
      assert.equal(selfPostsJson.total, 1);
      assert.equal(selfPostsJson.items[0]?.id, bookmarkSelfPost);

      // 4. Stranger's likes tab: hides stranger's spoiler post, keeps viewer's self spoiler post & normal post
      const likesRes = await req(
        `/api/users/${strangerId}/activity?tab=likes`,
        { token: viewerToken },
      );
      const likesJson = (await likesRes.json()) as {
        items: Array<{ id: string }>;
        total: number;
      };
      assert.equal(likesJson.total, 2);
      assert.ok(!likesJson.items.some((p) => p.id === bookmarkStrangerPost));
      assert.ok(likesJson.items.some((p) => p.id === bookmarkSelfPost));

      // 5. Stranger's comments tab: hides spoiler comment, keeps normal comment
      const commentsRes = await req(
        `/api/users/${strangerId}/activity?tab=comments`,
        { token: viewerToken },
      );
      const commentsJson = (await commentsRes.json()) as {
        items: Array<{ id: string }>;
        total: number;
      };
      assert.equal(commentsJson.total, 1);
      assert.deepEqual(
        commentsJson.items.map((c) => c.id),
        [cProfileNormal],
      );

      // 6. Stranger's replies tab: hides spoiler reply, keeps normal reply
      const repliesRes = await req(
        `/api/users/${strangerId}/activity?tab=replies`,
        { token: viewerToken },
      );
      const repliesJson = (await repliesRes.json()) as {
        items: Array<{ id: string }>;
        total: number;
      };
      assert.equal(repliesJson.total, 1);
      assert.deepEqual(
        repliesJson.items.map((r) => r.id),
        [rProfileNormal],
      );
    } finally {
      await req(`/api/users/me/muted-words/${rule.rule.id}`, {
        method: 'DELETE',
        token: viewerToken,
      });
      await db
        .prepare('DELETE FROM post_bookmarks WHERE user_id = ?')
        .bind(viewerId)
        .run();
      await db
        .prepare('DELETE FROM post_likes WHERE user_id = ?')
        .bind(strangerId)
        .run();
      await db
        .prepare('DELETE FROM comment_replies WHERE id IN (?, ?)')
        .bind(rProfileSpoiler, rProfileNormal)
        .run();
      await db
        .prepare('DELETE FROM comments WHERE id IN (?, ?)')
        .bind(cProfileSpoiler, cProfileNormal)
        .run();
    }
  });

  it('applies bounded following_events branches with muted words (content/tag/both, exclude_following, self-post repost exemption, pagination)', async () => {
    // Seed additional posts and reposts for followedId so unfiltered sort=following exercises bounded branches
    const cleanPostIds: string[] = [];
    const mutedPostIds: string[] = [];
    const baseMs = Date.parse('2026-06-02T00:00:00.000Z');

    for (let i = 0; i < 6; i += 1) {
      const pid = `${prefix}_bf_clean_${i}`;
      cleanPostIds.push(pid);
      await seedPost({
        id: pid,
        authorId: followedId,
        content: `Following clean post ${i}`,
        tags: ['clean'],
        createdAt: new Date(baseMs + i * 1000).toISOString(),
      });
    }

    // Seed 12 newer posts from followedId containing muted keyword or mixed-case muted tag
    for (let i = 0; i < 12; i += 1) {
      const pid = `${prefix}_bf_muted_${i}`;
      mutedPostIds.push(pid);
      await seedPost({
        id: pid,
        authorId: followedId,
        content:
          i % 2 === 0
            ? `Following muted content ${spoilerWord} #${i}`
            : `Following muted tag only #${i}`,
        tags: i % 2 === 0 ? ['normal'] : [topicTag.toUpperCase()],
        createdAt: new Date(baseMs + (10 + i) * 1000).toISOString(),
      });
    }

    // Followed user reposts stranger's spoiler post AND viewer's own spoiler post
    await db.batch([
      db
        .prepare(
          'INSERT OR REPLACE INTO post_reposts (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(
          `${prefix}_p_stranger_content`,
          followedId,
          new Date(baseMs + 30_000).toISOString(),
        ),
      db
        .prepare(
          'INSERT OR REPLACE INTO post_reposts (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(
          `${prefix}_p_self_spoiler`,
          followedId,
          new Date(baseMs + 31_000).toISOString(),
        ),
    ]);

    try {
      // Rule 1: content rule with exclude_following -> hides stranger's reposted post, keeps followedId's own content posts & viewer's self post
      const r1Res = await req('/api/users/me/muted-words', {
        method: 'POST',
        token: viewerToken,
        body: {
          keyword: spoilerWord,
          target: 'content',
          actorScope: 'exclude_following',
        },
      });
      assert.equal(r1Res.status, 200);
      const r1 = (await r1Res.json()) as { rule: { id: string } };

      const exclRes = await req('/api/posts?sort=following&limit=30&offset=0', {
        token: viewerToken,
      });
      assert.equal(exclRes.status, 200);
      const exclData = (await exclRes.json()) as {
        posts: Array<{ id: string }>;
      };
      const exclIds = exclData.posts.map((p) => p.id);
      assert.ok(
        !exclIds.includes(`${prefix}_p_stranger_content`),
        'Repost of stranger spoiler post must be hidden even with exclude_following',
      );
      assert.ok(
        exclIds.includes(`${prefix}_p_self_spoiler`),
        'Self-authored post reposted by followed user must always remain visible',
      );
      assert.ok(
        exclIds.includes(mutedPostIds[0]),
        'Followed author own post must remain visible under exclude_following',
      );

      // Rule 1 -> actorScope = 'all' + Rule 2 -> tag rule with actorScope = 'all'
      await req('/api/users/me/muted-words', {
        method: 'POST',
        token: viewerToken,
        body: {
          keyword: spoilerWord,
          target: 'both',
          actorScope: 'all',
        },
      });
      const r2Res = await req('/api/users/me/muted-words', {
        method: 'POST',
        token: viewerToken,
        body: {
          keyword: topicTag,
          target: 'tag',
          actorScope: 'all',
        },
      });
      assert.equal(r2Res.status, 200);
      const r2 = (await r2Res.json()) as { rule: { id: string } };

      // Paginate through following feed with limit=4 -> should return self_spoiler + 6 clean posts (7 total) across 2 pages
      const page1Res = await req('/api/posts?sort=following&limit=4&offset=0', {
        token: viewerToken,
      });
      assert.equal(page1Res.status, 200);
      const page1 = (await page1Res.json()) as {
        posts: Array<{ id: string }>;
        hasMore: boolean;
      };
      assert.equal(page1.posts.length, 4);
      assert.equal(page1.hasMore, true);
      assert.equal(page1.posts[0]?.id, `${prefix}_p_self_spoiler`);

      const page2Res = await req('/api/posts?sort=following&limit=4&offset=4', {
        token: viewerToken,
      });
      assert.equal(page2Res.status, 200);
      const page2 = (await page2Res.json()) as {
        posts: Array<{ id: string }>;
        hasMore: boolean;
      };
      assert.equal(page2.posts.length, 3);
      assert.equal(page2.hasMore, false);

      const allReturnedIds = [
        ...page1.posts.map((p) => p.id),
        ...page2.posts.map((p) => p.id),
      ];
      for (const mpid of mutedPostIds) {
        assert.ok(
          !allReturnedIds.includes(mpid),
          `Muted post ${mpid} should be filtered out`,
        );
      }
      for (const cpid of cleanPostIds) {
        assert.ok(
          allReturnedIds.includes(cpid),
          `Clean post ${cpid} should be preserved across pages`,
        );
      }

      // Cleanup rules
      await req(`/api/users/me/muted-words/${r1.rule.id}`, {
        method: 'DELETE',
        token: viewerToken,
      });
      await req(`/api/users/me/muted-words/${r2.rule.id}`, {
        method: 'DELETE',
        token: viewerToken,
      });
    } finally {
      await db
        .prepare('DELETE FROM post_reposts WHERE user_id = ?')
        .bind(followedId)
        .run();
    }
  });

  it('validates and persists action and contexts, syncing muteNotifications with notifications context', async () => {
    const badActionRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: { keyword: 'act_bad', action: 'invalid' },
    });
    assert.equal(badActionRes.status, 400);

    const emptyContextsRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: { keyword: 'ctx_empty', contexts: [] },
    });
    assert.equal(emptyContextsRes.status, 400);

    const badContextRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: { keyword: 'ctx_bad', contexts: ['home', 'unknown_ctx'] },
    });
    assert.equal(badContextRes.status, 400);

    // Create warn rule scoped to home + notifications -> muteNotifications synced true
    const createRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: {
        keyword: `${prefix}_ctx_sync`,
        action: 'warn',
        contexts: ['notifications', 'home'],
        muteNotifications: false,
      },
    });
    assert.equal(createRes.status, 200);
    const created = (await createRes.json()) as {
      rule: {
        id: string;
        action: string;
        contexts: string[];
        muteNotifications: boolean;
      };
    };
    assert.equal(created.rule.action, 'warn');
    assert.deepEqual(created.rule.contexts, ['home', 'notifications']);
    assert.equal(created.rule.muteNotifications, true);

    // Update contexts to remove notifications -> muteNotifications synced false
    const updateRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: {
        keyword: `${prefix}_ctx_sync`,
        action: 'hide',
        contexts: ['discover'],
      },
    });
    assert.equal(updateRes.status, 200);
    const updated = (await updateRes.json()) as {
      rule: {
        id: string;
        action: string;
        contexts: string[];
        muteNotifications: boolean;
      };
    };
    assert.equal(updated.rule.action, 'hide');
    assert.deepEqual(updated.rule.contexts, ['discover']);
    assert.equal(updated.rule.muteNotifications, false);

    // Cleanup
    await req(`/api/users/me/muted-words/${created.rule.id}`, {
      method: 'DELETE',
      token: viewerToken,
    });
  });

  it('splits SQL hide vs in-memory warn by context, matches long posts before truncation, handles quoted posts, and respects exemptions', async () => {
    const longWarnKeyword = `tailwarn${Date.now().toString(36)}`;
    const hideDiscoverKeyword = `hidedisc${Date.now().toString(36)}`;
    const longPrefix =
      '这是一段很长的正文内容，用来测试超过三百和六百字符截断后的屏蔽词匹配。'.repeat(
        25,
      );
    assert.ok(longPrefix.length > 650);

    const longFollowedPostId = `${prefix}_p_long_followed_warn`;
    const longStrangerPostId = `${prefix}_p_long_stranger_warn`;
    const quotedWarnTargetId = `${prefix}_p_quoted_warn_target`;
    const quotingCleanPostId = `${prefix}_p_quoting_clean`;
    const hideDiscoverPostId = `${prefix}_p_hide_discover_only`;

    await seedPost({
      id: longFollowedPostId,
      authorId: followedId,
      content: `${scopeMarker} ${longPrefix} ${longWarnKeyword}`,
      createdAt: '2026-06-01T12:20:00.000Z',
    });
    await seedPost({
      id: longStrangerPostId,
      authorId: strangerId,
      content: `${scopeMarker} ${longPrefix} ${longWarnKeyword}`,
      createdAt: '2026-06-01T12:19:00.000Z',
    });
    await seedPost({
      id: quotedWarnTargetId,
      authorId: strangerId,
      content: `被引用的原帖包含 ${longWarnKeyword}`,
      createdAt: '2026-06-01T12:18:00.000Z',
    });
    await seedPost({
      id: quotingCleanPostId,
      authorId: followedId,
      content: `${scopeMarker} 转发引用一条普通动态`,
      createdAt: '2026-06-01T12:17:00.000Z',
    });
    await db
      .prepare('UPDATE posts SET quoted_post_id = ? WHERE id = ?')
      .bind(quotedWarnTargetId, quotingCleanPostId)
      .run();
    await seedPost({
      id: hideDiscoverPostId,
      authorId: followedId,
      content: `${scopeMarker} 仅在发现流隐藏 ${hideDiscoverKeyword}`,
      createdAt: '2026-06-01T12:16:00.000Z',
    });

    // 1. Create warn rule scoped to ['home'] only (actorScope = 'all')
    const warnRuleRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: {
        keyword: longWarnKeyword,
        target: 'content',
        actorScope: 'all',
        action: 'warn',
        contexts: ['home'],
      },
    });
    assert.equal(warnRuleRes.status, 200);
    const warnRule = (await warnRuleRes.json()) as { rule: { id: string } };

    // 2. Create hide rule scoped to ['discover'] only
    const hideRuleRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: {
        keyword: hideDiscoverKeyword,
        target: 'content',
        actorScope: 'all',
        action: 'hide',
        contexts: ['discover'],
      },
    });
    assert.equal(hideRuleRes.status, 200);

    try {
      // Home feed (sort=following):
      // - longFollowedPostId is NOT hidden, truncated <= 300 chars, AND annotated with filteredBy!
      // - quotingCleanPostId has quotedPost.filteredBy annotated!
      // - hideDiscoverPostId IS visible because hide rule is scoped to ['discover'] only!
      const homeRes = await req(
        `/api/posts?q=${encodeURIComponent(scopeMarker)}&sort=following`,
        { token: viewerToken },
      );
      assert.equal(homeRes.status, 200);
      const homeData = (await homeRes.json()) as {
        posts: Array<{
          id: string;
          content: string;
          contentTruncated?: boolean;
          filteredBy?: Array<{
            ruleId: string;
            keyword: string;
            action: string;
          }>;
          quotedPost?: {
            id: string;
            unavailable: boolean;
            filteredBy?: Array<{
              ruleId: string;
              keyword: string;
              action: string;
            }>;
          } | null;
        }>;
      };
      const longFollowedInHome = homeData.posts.find(
        (p) => p.id === longFollowedPostId,
      );
      assert.ok(longFollowedInHome, 'warn post should remain in home feed');
      assert.equal(longFollowedInHome.contentTruncated, true);
      assert.ok(longFollowedInHome.content.length <= 300);
      assert.deepEqual(longFollowedInHome.filteredBy, [
        { ruleId: warnRule.rule.id, keyword: longWarnKeyword, action: 'warn' },
      ]);

      const quotingInHome = homeData.posts.find(
        (p) => p.id === quotingCleanPostId,
      );
      assert.ok(quotingInHome);
      assert.equal(quotingInHome.filteredBy, undefined);
      assert.equal(quotingInHome.quotedPost?.unavailable, false);
      assert.deepEqual(quotingInHome.quotedPost?.filteredBy, [
        { ruleId: warnRule.rule.id, keyword: longWarnKeyword, action: 'warn' },
      ]);

      assert.ok(
        homeData.posts.some((p) => p.id === hideDiscoverPostId),
        'discover-only hide rule must not hide post in home feed',
      );

      // Discover feed (sort=latest):
      // - hideDiscoverPostId is completely excluded by SQL!
      // - longFollowedPostId & longStrangerPostId are visible WITHOUT filteredBy (warn rule is home-only)!
      const discoverRes = await req(
        `/api/posts?q=${encodeURIComponent(scopeMarker)}&sort=latest&limit=30`,
        { token: viewerToken },
      );
      assert.equal(discoverRes.status, 200);
      const discoverData = (await discoverRes.json()) as {
        posts: Array<{
          id: string;
          filteredBy?: Array<{
            ruleId: string;
            keyword: string;
            action: string;
          }>;
        }>;
      };
      assert.ok(
        !discoverData.posts.some((p) => p.id === hideDiscoverPostId),
        'discover-only hide rule must exclude post from discover feed',
      );
      const longFollowedInDiscover = discoverData.posts.find(
        (p) => p.id === longFollowedPostId,
      );
      assert.ok(longFollowedInDiscover);
      assert.equal(longFollowedInDiscover.filteredBy, undefined);

      // Profile feed (GET /api/users/:id/activity?tab=posts):
      // - hideDiscoverPostId is visible (hide rule is discover-only)
      // - longFollowedPostId has NO filteredBy (warn rule is home-only)
      const profileRes = await req(
        `/api/users/${followedId}/activity?tab=posts&limit=30`,
        { token: viewerToken },
      );
      assert.equal(profileRes.status, 200);
      const profileData = (await profileRes.json()) as {
        items: Array<{
          id: string;
          filteredBy?: Array<{
            ruleId: string;
            keyword: string;
            action: string;
          }>;
        }>;
      };
      assert.ok(
        profileData.items.some((p) => p.id === hideDiscoverPostId),
        'discover-only hide rule must not hide post on profile',
      );
      const longFollowedInProfile = profileData.items.find(
        (p) => p.id === longFollowedPostId,
      );
      assert.ok(longFollowedInProfile);
      assert.equal(longFollowedInProfile.filteredBy, undefined);

      // 3. Switch warn rule to discover + exclude_following:
      // - longStrangerPostId gets filteredBy in discover
      // - longFollowedPostId is exempted (followed author)
      // - self-authored post is exempted
      await req('/api/users/me/muted-words', {
        method: 'POST',
        token: viewerToken,
        body: {
          keyword: longWarnKeyword,
          target: 'content',
          actorScope: 'exclude_following',
          action: 'warn',
          contexts: ['discover'],
        },
      });
      const selfWarnPostId = `${prefix}_p_self_warn_exempt`;
      await seedPost({
        id: selfWarnPostId,
        authorId: viewerId,
        content: `${scopeMarker} 我自己发的 ${longWarnKeyword}`,
        createdAt: '2026-06-01T12:21:00.000Z',
      });

      const discoverExRes = await req(
        `/api/posts?q=${encodeURIComponent(scopeMarker)}&sort=latest&limit=30`,
        { token: viewerToken },
      );
      const discoverExData = (await discoverExRes.json()) as {
        posts: Array<{
          id: string;
          filteredBy?: Array<{
            ruleId: string;
            keyword: string;
            action: string;
          }>;
        }>;
      };
      const strangerInDiscover = discoverExData.posts.find(
        (p) => p.id === longStrangerPostId,
      );
      const followedInDiscover = discoverExData.posts.find(
        (p) => p.id === longFollowedPostId,
      );
      const selfInDiscover = discoverExData.posts.find(
        (p) => p.id === selfWarnPostId,
      );
      assert.deepEqual(strangerInDiscover?.filteredBy, [
        { ruleId: warnRule.rule.id, keyword: longWarnKeyword, action: 'warn' },
      ]);
      assert.equal(followedInDiscover?.filteredBy, undefined);
      assert.equal(selfInDiscover?.filteredBy, undefined);

      // 4. Warn rule with notifications context mutes unread count, notification list, and realtime push,
      //    and restores notifications immediately once deleted or expired.
      const notifBaselineRes = await req('/api/notifications/unread-count', {
        token: viewerToken,
      });
      const notifBaselineData = (await notifBaselineRes.json()) as {
        notificationsUnread: number;
      };
      assert.ok(notifBaselineData.notificationsUnread >= 4);

      const warnNotifRuleRes = await req('/api/users/me/muted-words', {
        method: 'POST',
        token: viewerToken,
        body: {
          keyword: spoilerWord,
          target: 'content',
          actorScope: 'all',
          action: 'warn',
          contexts: ['notifications'],
        },
      });
      assert.equal(warnNotifRuleRes.status, 200);
      const warnNotifRule = (await warnNotifRuleRes.json()) as {
        rule: { id: string };
      };

      const notifWarnRes = await req('/api/notifications/unread-count', {
        token: viewerToken,
      });
      const notifWarnData = (await notifWarnRes.json()) as {
        notificationsUnread: number;
      };
      assert.ok(
        notifWarnData.notificationsUnread <
          notifBaselineData.notificationsUnread,
        'warn action rule with notifications context must reduce unread count',
      );

      const notifListWarnRes = await req('/api/notifications', {
        token: viewerToken,
      });
      assert.equal(notifListWarnRes.status, 200);
      const notifListWarn = (await notifListWarnRes.json()) as {
        notifications: Array<{ id: string }>;
      };
      assert.ok(
        !notifListWarn.notifications.some(
          (n) => n.id === `${prefix}_n_stranger_spoiler`,
        ),
        'warn action rule with notifications context must filter matching notifications from list',
      );

      // Realtime notification:new push is also suppressed by warn rule
      const warnPushedEvents: Array<{ userId: string; payload: unknown }> = [];
      const mockWarnRealtime = {
        idFromName(name: string) {
          return name as unknown as ReturnType<
            DurableObjectNamespace['idFromName']
          >;
        },
        get(id: unknown) {
          return {
            async fetch(_url: string, init?: RequestInit) {
              const payload = init?.body ? JSON.parse(String(init.body)) : null;
              warnPushedEvents.push({ userId: String(id), payload });
              return new Response('ok', { status: 200 });
            },
          };
        },
      } as unknown as DurableObjectNamespace;

      await createOrUpdateNotification(
        { DB: db, USER_REALTIME: mockWarnRealtime },
        {
          recipientId: viewerId,
          actorId: strangerId,
          type: 'comment',
          postId: `${prefix}_p_wildcard_nonmatch`,
          contentPreview: `warn 规则静音实时推送 ${spoilerWord}`,
        },
      );
      assert.equal(
        warnPushedEvents.length,
        0,
        'warn action rule with notifications context must suppress realtime push',
      );

      // Delete warn rule -> filtered notifications immediately recover
      const delWarnNotifRes = await req(
        `/api/users/me/muted-words/${warnNotifRule.rule.id}`,
        { method: 'DELETE', token: viewerToken },
      );
      assert.equal(delWarnNotifRes.status, 200);

      const notifAfterDelRes = await req('/api/notifications', {
        token: viewerToken,
      });
      assert.equal(notifAfterDelRes.status, 200);
      const notifAfterDel = (await notifAfterDelRes.json()) as {
        notifications: Array<{ id: string }>;
      };
      assert.ok(
        notifAfterDel.notifications.some(
          (n) => n.id === `${prefix}_n_stranger_spoiler`,
        ),
        'deleting warn rule must immediately restore filtered notifications',
      );

      // Clean up the extra realtime test notification so subsequent tests stay isolated
      await db
        .prepare(
          'DELETE FROM notifications WHERE recipient_id = ? AND content_preview LIKE ?',
        )
        .bind(viewerId, `%warn 规则静音实时推送%`)
        .run();
    } finally {
      await db
        .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
        .bind(viewerId)
        .run();
    }
  });

  it('computes filteredBy for main and quoted posts in GET /api/posts/:id with private cache headers and exemptions', async () => {
    const detailKeyword = `detwarn${Date.now().toString(36)}`;
    const strangerMainId = `${prefix}_p_detail_stranger_main`;
    const followedMainId = `${prefix}_p_detail_followed_main`;
    const selfMainId = `${prefix}_p_detail_self_main`;
    const quotingDetailId = `${prefix}_p_detail_quoting_clean`;

    await seedPost({
      id: strangerMainId,
      authorId: strangerId,
      content: `${scopeMarker} 详情页主贴命中 ${detailKeyword} 关键词`,
      tags: ['normal'],
      createdAt: '2026-06-01T12:30:00.000Z',
    });
    await seedPost({
      id: followedMainId,
      authorId: followedId,
      content: `${scopeMarker} 已关注作者详情页 ${detailKeyword}`,
      tags: [],
      createdAt: '2026-06-01T12:31:00.000Z',
    });
    await seedPost({
      id: selfMainId,
      authorId: viewerId,
      content: `${scopeMarker} 本人发的详情页 ${detailKeyword}`,
      tags: [],
      createdAt: '2026-06-01T12:32:00.000Z',
    });

    postIds.push(quotingDetailId);
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, quoted_post_id, likes_count, comments_count, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', ?, 0, 0, ?, ?)`,
      )
      .bind(
        quotingDetailId,
        followedId,
        `${scopeMarker} 干净主贴引用命中屏蔽词的动态`,
        strangerMainId,
        '2026-06-01T12:33:00.000Z',
        '2026-06-01T12:33:00.000Z',
      )
      .run();

    const ruleRes = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: {
        keyword: detailKeyword,
        target: 'content',
        actorScope: 'exclude_following',
        action: 'warn',
        contexts: ['home', 'discover'],
      },
    });
    assert.equal(ruleRes.status, 200);
    const { rule } = (await ruleRes.json()) as { rule: { id: string } };

    try {
      // 1. Stranger main post matches warn rule -> filteredBy returned + private cache headers
      const mainRes = await req(`/api/posts/${strangerMainId}`, {
        token: viewerToken,
      });
      assert.equal(mainRes.status, 200);
      assert.equal(mainRes.headers.get('Vary'), 'Cookie');
      assert.equal(mainRes.headers.get('Cache-Control'), 'private, no-store');
      const mainData = (await mainRes.json()) as {
        post: {
          id: string;
          filteredBy?: Array<{
            ruleId: string;
            keyword: string;
            action: string;
          }>;
        };
      };
      assert.deepEqual(mainData.post.filteredBy, [
        { ruleId: rule.id, keyword: detailKeyword, action: 'warn' },
      ]);

      // 2. Clean quoting post referencing strangerMainId -> post.filteredBy undefined, quotedPost.filteredBy populated + private cache headers
      const quoteRes = await req(`/api/posts/${quotingDetailId}`, {
        token: viewerToken,
      });
      assert.equal(quoteRes.status, 200);
      assert.equal(quoteRes.headers.get('Vary'), 'Cookie');
      assert.equal(quoteRes.headers.get('Cache-Control'), 'private, no-store');
      const quoteData = (await quoteRes.json()) as {
        post: {
          filteredBy?: Array<{
            ruleId: string;
            keyword: string;
            action: string;
          }>;
          quotedPost?: {
            id: string;
            filteredBy?: Array<{
              ruleId: string;
              keyword: string;
              action: string;
            }>;
          } | null;
        };
      };
      assert.equal(quoteData.post.filteredBy, undefined);
      assert.deepEqual(quoteData.post.quotedPost?.filteredBy, [
        { ruleId: rule.id, keyword: detailKeyword, action: 'warn' },
      ]);

      // 3. Followed author is exempted by exclude_following
      const followedRes = await req(`/api/posts/${followedMainId}`, {
        token: viewerToken,
      });
      assert.equal(followedRes.status, 200);
      const followedData = (await followedRes.json()) as {
        post: { filteredBy?: unknown };
      };
      assert.equal(followedData.post.filteredBy, undefined);

      // 4. Author's own post is always exempt
      const selfRes = await req(`/api/posts/${selfMainId}`, {
        token: viewerToken,
      });
      assert.equal(selfRes.status, 200);
      const selfData = (await selfRes.json()) as {
        post: { filteredBy?: unknown };
      };
      assert.equal(selfData.post.filteredBy, undefined);

      // 5. Guest and user without muted words get no filteredBy
      const guestRes = await req(`/api/posts/${strangerMainId}`);
      assert.equal(guestRes.status, 200);
      const guestData = (await guestRes.json()) as {
        post: { filteredBy?: unknown };
      };
      assert.equal(guestData.post.filteredBy, undefined);

      const cleanUserRes = await req(`/api/posts/${strangerMainId}`, {
        token: limitToken,
      });
      assert.equal(cleanUserRes.status, 200);
      const cleanUserData = (await cleanUserRes.json()) as {
        post: { filteredBy?: unknown };
      };
      assert.equal(cleanUserData.post.filteredBy, undefined);
    } finally {
      await db
        .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
        .bind(viewerId)
        .run();
    }
  });

  it('preserves action and contexts in JSON archive and CSV export/import round-trip, with legacy CSV fallback', async () => {
    const r1Res = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: {
        keyword: `${prefix}_exp_warn`,
        target: 'content',
        actorScope: 'exclude_following',
        action: 'warn',
        contexts: ['home', 'discover'],
      },
    });
    assert.equal(r1Res.status, 200);

    const r2Res = await req('/api/users/me/muted-words', {
      method: 'POST',
      token: viewerToken,
      body: {
        keyword: `${prefix}_exp_hide`,
        target: 'both',
        actorScope: 'all',
        action: 'hide',
        contexts: ['discover', 'profile', 'notifications'],
      },
    });
    assert.equal(r2Res.status, 200);

    try {
      // 1. JSON archive includes action and contexts
      const exportConfig = resolveExportConfig({});
      const exportNow = new Date('2026-06-01T12:00:00.000Z');
      const archive = await buildFullUserArchive(
        db,
        viewerId,
        exportConfig,
        exportNow,
      );
      const warnExported = archive.safety.mutedWords.find(
        (m) => m.keyword === `${prefix}_exp_warn`,
      );
      const hideExported = archive.safety.mutedWords.find(
        (m) => m.keyword === `${prefix}_exp_hide`,
      );
      assert.equal(warnExported?.action, 'warn');
      assert.deepEqual(warnExported?.contexts, ['home', 'discover']);
      assert.equal(warnExported?.muteNotifications, false);
      assert.equal(hideExported?.action, 'hide');
      assert.deepEqual(hideExported?.contexts, [
        'discover',
        'profile',
        'notifications',
      ]);
      assert.equal(hideExported?.muteNotifications, true);

      // 2. CSV export & overwrite re-import round-trip
      const csvExport = await buildCategoryCsv(
        db,
        viewerId,
        'muted_words',
        exportConfig,
        exportNow,
      );
      assert.ok(csvExport.csv.includes('action,contexts'));
      assert.ok(csvExport.csv.includes('warn,home|discover'));

      // Wipe and re-import from exported CSV
      await db
        .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
        .bind(viewerId)
        .run();

      const importRes = await executeCategoryCsvImport(
        db,
        viewerId,
        'muted_words',
        csvExport.csv,
        'overwrite',
        exportNow,
      );
      assert.equal(importRes.summary.imported, 2);
      assert.equal(importRes.summary.failed, 0);

      const listRes = await req('/api/users/me/muted-words', {
        token: viewerToken,
      });
      const listData = (await listRes.json()) as {
        rules: Array<{
          keyword: string;
          action: string;
          contexts: string[];
          muteNotifications: boolean;
        }>;
      };
      const restoredWarn = listData.rules.find(
        (r) => r.keyword === `${prefix}_exp_warn`,
      );
      const restoredHide = listData.rules.find(
        (r) => r.keyword === `${prefix}_exp_hide`,
      );
      assert.equal(restoredWarn?.action, 'warn');
      assert.deepEqual(restoredWarn?.contexts, ['home', 'discover']);
      assert.equal(restoredWarn?.muteNotifications, false);
      assert.equal(restoredHide?.action, 'hide');
      assert.deepEqual(restoredHide?.contexts, [
        'discover',
        'profile',
        'notifications',
      ]);
      assert.equal(restoredHide?.muteNotifications, true);

      // 3. Legacy CSV without action & contexts columns defaults to hide + all contexts
      const legacyCsv = [
        'keyword,target,actor_scope,mute_notifications,expires_at',
        `${prefix}_legacy_word,both,all,false,`,
      ].join('\n');
      const legacyImport = await executeCategoryCsvImport(
        db,
        viewerId,
        'muted_words',
        legacyCsv,
        'merge',
        exportNow,
      );
      assert.equal(legacyImport.summary.imported, 1);
      assert.equal(legacyImport.summary.failed, 0);

      const afterLegacyRes = await req('/api/users/me/muted-words', {
        token: viewerToken,
      });
      const afterLegacy = (await afterLegacyRes.json()) as {
        rules: Array<{
          keyword: string;
          action: string;
          contexts: string[];
          muteNotifications: boolean;
        }>;
      };
      const legacyRule = afterLegacy.rules.find(
        (r) => r.keyword === `${prefix}_legacy_word`,
      );
      assert.equal(legacyRule?.action, 'hide');
      assert.deepEqual(legacyRule?.contexts, [
        'home',
        'discover',
        'profile',
        'notifications',
      ]);
      assert.equal(legacyRule?.muteNotifications, false);
    } finally {
      await db
        .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
        .bind(viewerId)
        .run();
    }
  });

  it('atomically updates muted word by ID via PATCH, enforces ownership and 409 conflicts, and allows editing at quota limit', async () => {
    try {
      // 1. Unauthenticated PATCH -> 401
      const unauthRes = await req('/api/users/me/muted-words/nonexistent', {
        method: 'PATCH',
        body: { keyword: 'test' },
      });
      assert.equal(unauthRes.status, 401);

      // 2. Seed two active rules for viewer
      const createA = await req('/api/users/me/muted-words', {
        method: 'POST',
        token: viewerToken,
        body: {
          keyword: `${prefix}_typo`,
          target: 'content',
          actorScope: 'all',
          action: 'hide',
          contexts: ['home'],
          durationHours: null,
        },
      });
      assert.equal(createA.status, 200);
      const ruleA = (
        (await createA.json()) as {
          rule: { id: string; keyword: string };
        }
      ).rule;

      const createB = await req('/api/users/me/muted-words', {
        method: 'POST',
        token: viewerToken,
        body: {
          keyword: `${prefix}_other`,
          target: 'both',
          actorScope: 'all',
          action: 'hide',
        },
      });
      assert.equal(createB.status, 200);
      const ruleB = (
        (await createB.json()) as {
          rule: { id: string; keyword: string };
        }
      ).rule;

      // 3. Invalid payload -> 400 (reuses POST validation)
      const invalidRes = await req(`/api/users/me/muted-words/${ruleA.id}`, {
        method: 'PATCH',
        token: viewerToken,
        body: { keyword: '   ###   ' },
      });
      assert.equal(invalidRes.status, 400);

      const invalidContextsRes = await req(
        `/api/users/me/muted-words/${ruleA.id}`,
        {
          method: 'PATCH',
          token: viewerToken,
          body: { keyword: `${prefix}_fixed`, contexts: [] },
        },
      );
      assert.equal(invalidContextsRes.status, 400);

      // 4. Ownership check: another user cannot PATCH viewer's rule -> 404
      const otherUserPatch = await req(
        `/api/users/me/muted-words/${ruleA.id}`,
        {
          method: 'PATCH',
          token: limitToken,
          body: { keyword: `${prefix}_hijack` },
        },
      );
      assert.equal(otherUserPatch.status, 404);

      // Non-existent rule ID -> 404
      const missingRes = await req(
        `/api/users/me/muted-words/${prefix}_missing_id`,
        {
          method: 'PATCH',
          token: viewerToken,
          body: { keyword: `${prefix}_fixed` },
        },
      );
      assert.equal(missingRes.status, 404);

      // 5. Conflict with another active rule -> 409
      const conflictRes = await req(`/api/users/me/muted-words/${ruleA.id}`, {
        method: 'PATCH',
        token: viewerToken,
        body: {
          keyword: `#${prefix.toUpperCase()}_OTHER`,
          target: 'tag',
        },
      });
      assert.equal(conflictRes.status, 409);
      const conflictBody = (await conflictRes.json()) as { error: string };
      assert.ok(conflictBody.error.includes('已存在'));

      // 6. Conflict with an EXPIRED rule -> succeeds atomically by cleaning up the expired row
      const expiredKeyword = `${prefix}_expired_target`;
      await db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, action, contexts, mute_notifications, expires_at, created_at)
           VALUES (?, ?, ?, 'both', 'all', 'hide', '["home","discover","profile"]', 0, '2020-01-01T00:00:00.000Z', '2020-01-01T00:00:00.000Z')`,
        )
        .bind(`${prefix}_expired_id`, viewerId, expiredKeyword)
        .run();

      const renameOverExpired = await req(
        `/api/users/me/muted-words/${ruleA.id}`,
        {
          method: 'PATCH',
          token: viewerToken,
          body: {
            keyword: `  #${expiredKeyword.toUpperCase()}  `,
            target: 'tag',
            actorScope: 'exclude_following',
            action: 'warn',
            contexts: ['discover', 'notifications'],
            durationHours: 24,
          },
        },
      );
      assert.equal(renameOverExpired.status, 200);
      const renamedData = (await renameOverExpired.json()) as {
        ok: boolean;
        updated: boolean;
        rule: {
          id: string;
          keyword: string;
          target: string;
          actorScope: string;
          action: string;
          contexts: string[];
          muteNotifications: boolean;
          expiresAt: string | null;
        };
      };
      assert.equal(renamedData.ok, true);
      assert.equal(renamedData.updated, true);
      assert.equal(renamedData.rule.id, ruleA.id);
      assert.equal(renamedData.rule.keyword, expiredKeyword);
      assert.equal(renamedData.rule.target, 'tag');
      assert.equal(renamedData.rule.actorScope, 'exclude_following');
      assert.equal(renamedData.rule.action, 'warn');
      assert.deepEqual(renamedData.rule.contexts, [
        'discover',
        'notifications',
      ]);
      assert.equal(renamedData.rule.muteNotifications, true);
      assert.ok(renamedData.rule.expiresAt);

      // Verify old keyword is completely gone and only ruleA (renamed) + ruleB remain
      const listAfterRename = await req('/api/users/me/muted-words', {
        token: viewerToken,
      });
      const listData = (await listAfterRename.json()) as {
        rules: Array<{ id: string; keyword: string }>;
      };
      assert.equal(listData.rules.length, 2);
      assert.equal(
        listData.rules.some((r) => r.keyword === `${prefix}_typo`),
        false,
        'old keyword must not remain after atomic PATCH rename',
      );
      assert.equal(
        listData.rules.find((r) => r.id === ruleA.id)?.keyword,
        expiredKeyword,
      );
      assert.equal(
        listData.rules.find((r) => r.id === ruleB.id)?.keyword,
        `${prefix}_other`,
      );

      // 7. Quota limit test: fill limitUserId to MAX_MUTED_WORDS_PER_USER active rules
      await db
        .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
        .bind(limitUserId)
        .run();
      let firstLimitRuleId = '';
      for (let i = 0; i < MAX_MUTED_WORDS_PER_USER; i++) {
        const id = `${prefix}_lim_${i}`;
        if (i === 0) firstLimitRuleId = id;
        await db
          .prepare(
            `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, action, contexts, mute_notifications, expires_at, created_at)
             VALUES (?, ?, ?, 'both', 'all', 'hide', '["home","discover","profile"]', 0, NULL, ?)`,
          )
          .bind(id, limitUserId, `${prefix}_lim_kw_${i}`, now)
          .run();
      }

      // POST with a brand-new keyword is rejected at quota limit
      const postAtLimit = await req('/api/users/me/muted-words', {
        method: 'POST',
        token: limitToken,
        body: { keyword: `${prefix}_over_limit_new` },
      });
      assert.equal(postAtLimit.status, 400);

      // PATCH on an existing active rule with a NEW keyword spelling succeeds at quota limit!
      const patchAtLimit = await req(
        `/api/users/me/muted-words/${firstLimitRuleId}`,
        {
          method: 'PATCH',
          token: limitToken,
          body: {
            keyword: `${prefix}_lim_kw_0_renamed`,
            target: 'both',
            actorScope: 'all',
            action: 'warn',
            contexts: ['home', 'discover'],
            durationHours: null,
          },
        },
      );
      assert.equal(patchAtLimit.status, 200);
      const patchAtLimitBody = (await patchAtLimit.json()) as {
        ok: boolean;
        updated: boolean;
        rule: { id: string; keyword: string; action: string };
      };
      assert.equal(patchAtLimitBody.ok, true);
      assert.equal(patchAtLimitBody.updated, true);
      assert.equal(patchAtLimitBody.rule.id, firstLimitRuleId);
      assert.equal(patchAtLimitBody.rule.keyword, `${prefix}_lim_kw_0_renamed`);
      assert.equal(patchAtLimitBody.rule.action, 'warn');
    } finally {
      await db
        .prepare('DELETE FROM user_muted_words WHERE user_id IN (?, ?)')
        .bind(viewerId, limitUserId)
        .run();
    }
  });

  it('matches wholeWord consistently across matchMutedWordLower, API validation, SQL hide/warn/comments/notifications, and export/import', async () => {
    // 1. Unit checks for matchMutedWordLower edge cases
    assert.equal(
      matchMutedWordLower('concatenate'.toLowerCase(), 'cat', false),
      true,
    );
    assert.equal(
      matchMutedWordLower('concatenate'.toLowerCase(), 'cat', true),
      false,
    );
    assert.equal(
      matchMutedWordLower('cats and bobcat cat_1'.toLowerCase(), 'cat', true),
      false,
    );
    assert.equal(
      matchMutedWordLower('concatenate the cat'.toLowerCase(), 'cat', true),
      true,
    );
    assert.equal(
      matchMutedWordLower('hello (CAT)!'.toLowerCase(), 'cat', true),
      true,
    );
    assert.equal(
      matchMutedWordLower('cat,dog'.toLowerCase(), 'cat', true),
      true,
    );

    // Chinese-English mixed text
    assert.equal(
      matchMutedWordLower('今天聊聊ai模型'.toLowerCase(), 'ai', true),
      true,
    );
    assert.equal(matchMutedWordLower('聊聊AI'.toLowerCase(), 'ai', true), true);
    assert.equal(
      matchMutedWordLower('聊聊air模型'.toLowerCase(), 'ai', true),
      false,
    );
    assert.equal(
      matchMutedWordLower('send email now'.toLowerCase(), 'ai', true),
      false,
    );

    // Special regex / GLOB characters
    assert.equal(
      matchMutedWordLower('learn c++ today'.toLowerCase(), 'c++', true),
      true,
    );
    assert.equal(
      matchMutedWordLower('使用c++开发'.toLowerCase(), 'c++', true),
      true,
    );
    assert.equal(
      matchMutedWordLower('abcc++'.toLowerCase(), 'c++', true),
      false,
    );
    assert.equal(
      matchMutedWordLower('value a*b[1] ok'.toLowerCase(), 'a*b[1]', true),
      true,
    );
    assert.equal(
      matchMutedWordLower('value axb1 ok'.toLowerCase(), 'a*b[1]', true),
      false,
    );
    assert.equal(
      matchMutedWordLower('za*b[1] ok'.toLowerCase(), 'a*b[1]', true),
      false,
    );

    // Mixed CJK-English & pure Chinese with ASCII-only edge boundaries
    assert.equal(
      matchMutedWordLower('聊一下ai绘画怎么样'.toLowerCase(), 'ai绘画', true),
      true,
    );
    assert.equal(
      matchMutedWordLower(
        '聊一下「ai绘画」怎么样'.toLowerCase(),
        'ai绘画',
        true,
      ),
      true,
    );
    assert.equal(
      matchMutedWordLower(
        '聊一下email绘画怎么样'.toLowerCase(),
        'ai绘画',
        true,
      ),
      false,
    );
    assert.equal(
      matchMutedWordLower('看看gpt4评测报告'.toLowerCase(), 'gpt4评测', true),
      true,
    );
    assert.equal(
      matchMutedWordLower('看看mygpt4评测报告'.toLowerCase(), 'gpt4评测', true),
      false,
    );
    assert.equal(
      matchMutedWordLower('今天聊聊ai趋势'.toLowerCase(), '聊聊ai', true),
      true,
    );
    assert.equal(
      matchMutedWordLower('今天聊聊air趋势'.toLowerCase(), '聊聊ai', true),
      false,
    );
    assert.equal(
      matchMutedWordLower('这里有剧透注意'.toLowerCase(), '剧透', true),
      true,
    );

    // Non-ASCII edge imposes no boundary constraint (mirrors SQLite ASCII GLOB)
    assert.equal(
      matchMutedWordLower('visit café!'.toLowerCase(), 'café', true),
      true,
    );
    assert.equal(
      matchMutedWordLower('visit cafés!'.toLowerCase(), 'café', true),
      true,
    );
    assert.equal(
      matchMutedWordLower('visit xcafé!'.toLowerCase(), 'café', true),
      false,
    );

    // 2. API validation & CRUD persistence for wholeWord
    await db
      .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
      .bind(viewerId)
      .run();

    const wwMarker = `wwm${Date.now().toString(36)}`;
    try {
      const invalidWholeWord = await req('/api/users/me/muted-words', {
        method: 'POST',
        token: viewerToken,
        body: { keyword: 'cat', wholeWord: 'true' },
      });
      assert.equal(invalidWholeWord.status, 400);

      const defaultWholeWordRes = await req('/api/users/me/muted-words', {
        method: 'POST',
        token: viewerToken,
        body: { keyword: 'cat', target: 'content', action: 'hide' },
      });
      assert.equal(defaultWholeWordRes.status, 200);
      const defaultRule = (
        (await defaultWholeWordRes.json()) as {
          rule: { id: string; wholeWord: boolean };
        }
      ).rule;
      assert.equal(defaultRule.wholeWord, false);

      // PATCH toggle to wholeWord: true
      const patchRes = await req(
        `/api/users/me/muted-words/${defaultRule.id}`,
        {
          method: 'PATCH',
          token: viewerToken,
          body: {
            keyword: 'cat',
            target: 'content',
            actorScope: 'all',
            action: 'hide',
            contexts: ['home', 'discover', 'profile', 'notifications'],
            wholeWord: true,
          },
        },
      );
      assert.equal(patchRes.status, 200);
      const patchedRule = (
        (await patchRes.json()) as { rule: { wholeWord: boolean } }
      ).rule;
      assert.equal(patchedRule.wholeWord, true);

      // Create additional wholeWord rules: ai, c++, a*b[1], café (notifications + hide/warn)
      for (const ruleBody of [
        {
          keyword: 'ai',
          target: 'content',
          action: 'hide',
          contexts: ['home', 'discover', 'profile', 'notifications'],
          wholeWord: true,
        },
        {
          keyword: 'c++',
          target: 'content',
          action: 'hide',
          contexts: ['home', 'discover', 'profile'],
          wholeWord: true,
        },
        {
          keyword: 'a*b[1]',
          target: 'content',
          action: 'warn',
          contexts: ['home', 'discover', 'profile'],
          wholeWord: true,
        },
        {
          keyword: 'café',
          target: 'content',
          action: 'warn',
          contexts: ['home', 'discover', 'profile', 'notifications'],
          wholeWord: true,
        },
      ]) {
        const res = await req('/api/users/me/muted-words', {
          method: 'POST',
          token: viewerToken,
          body: ruleBody,
        });
        assert.equal(res.status, 200);
      }

      // 3. Seed posts to verify SQL hide + warn pushdown parity
      const pConcatenate = `${prefix}_ww_concat`;
      const pWholeCat = `${prefix}_ww_cat`;
      const pPunctCat = `${prefix}_ww_punct_cat`;
      const pMixedAi = `${prefix}_ww_mixed_ai`;
      const pMixedAir = `${prefix}_ww_mixed_air`;
      const pCpp = `${prefix}_ww_cpp`;
      const pAbcCpp = `${prefix}_ww_abccpp`;
      const pGlobMatch = `${prefix}_ww_glob_match`;
      const pGlobWildcard = `${prefix}_ww_glob_wild`;
      const pCafeMatch = `${prefix}_ww_cafe_match`;
      const pCafesNoMatch = `${prefix}_ww_cafes_nomatch`;

      await seedPost({
        id: pConcatenate,
        authorId: strangerId,
        content: `${wwMarker} concatenate strings`,
      });
      await seedPost({
        id: pWholeCat,
        authorId: strangerId,
        content: `${wwMarker} concatenate the cat`,
      });
      await seedPost({
        id: pPunctCat,
        authorId: strangerId,
        content: `${wwMarker} cute (cat)!`,
      });
      await seedPost({
        id: pMixedAi,
        authorId: strangerId,
        content: `${wwMarker} 今天聊聊ai`,
      });
      await seedPost({
        id: pMixedAir,
        authorId: strangerId,
        content: `${wwMarker} 今天聊聊air质量`,
      });
      await seedPost({
        id: pCpp,
        authorId: strangerId,
        content: `${wwMarker} learn c++ today`,
      });
      await seedPost({
        id: pAbcCpp,
        authorId: strangerId,
        content: `${wwMarker} abcc++ token`,
      });
      await seedPost({
        id: pGlobMatch,
        authorId: strangerId,
        content: `${wwMarker} value a*b[1] ok`,
      });
      await seedPost({
        id: pGlobWildcard,
        authorId: strangerId,
        content: `${wwMarker} value axb1 ok`,
      });
      await seedPost({
        id: pCafeMatch,
        authorId: strangerId,
        content: `${wwMarker} visit café!`,
      });
      await seedPost({
        id: pCafesNoMatch,
        authorId: strangerId,
        content: `${wwMarker} visit cafés!`,
      });

      const searchRes = await req(
        `/api/posts?q=${encodeURIComponent(wwMarker)}&limit=30`,
        { token: viewerToken },
      );
      assert.equal(searchRes.status, 200);
      const searchData = (await searchRes.json()) as {
        posts: Array<{
          id: string;
          filteredBy?: Array<{ keyword: string; action: string }>;
        }>;
      };
      const returnedMap = new Map(searchData.posts.map((p) => [p.id, p]));

      // Hidden by wholeWord=true rules
      assert.equal(returnedMap.has(pWholeCat), false);
      assert.equal(returnedMap.has(pPunctCat), false);
      assert.equal(returnedMap.has(pMixedAi), false);
      assert.equal(returnedMap.has(pCpp), false);

      // NOT falsely hidden
      assert.equal(returnedMap.has(pConcatenate), true);
      assert.equal(returnedMap.has(pMixedAir), true);
      assert.equal(returnedMap.has(pAbcCpp), true);

      // Warn rules with GLOB special chars and non-ASCII Unicode boundary
      assert.deepEqual(
        returnedMap.get(pGlobMatch)?.filteredBy?.map((m) => m.keyword),
        ['a*b[1]'],
      );
      assert.equal(returnedMap.get(pGlobWildcard)?.filteredBy?.length ?? 0, 0);
      assert.deepEqual(
        returnedMap.get(pCafeMatch)?.filteredBy?.map((m) => m.keyword),
        ['café'],
      );
      // Right edge 'é' is non-ASCII, so ASCII-only boundary matches both JS and SQL consistently
      assert.deepEqual(
        returnedMap.get(pCafesNoMatch)?.filteredBy?.map((m) => m.keyword),
        ['café'],
      );

      // 4. Notification list filtering & real-time push suppression with wholeWord
      const nConcatId = `${prefix}_ww_notif_concat`;
      const nCatId = `${prefix}_ww_notif_cat`;
      await seedNotification({
        id: nConcatId,
        recipientId: viewerId,
        actorId: strangerId,
        type: 'comment',
        postId: pConcatenate,
        contentPreview: 'concatenate preview',
      });
      await seedNotification({
        id: nCatId,
        recipientId: viewerId,
        actorId: strangerId,
        type: 'comment',
        postId: pWholeCat,
        contentPreview: 'hello cat!',
      });

      const notifRes = await req('/api/notifications?limit=50', {
        token: viewerToken,
      });
      assert.equal(notifRes.status, 200);
      const notifData = (await notifRes.json()) as {
        notifications: Array<{ id: string }>;
      };
      const notifIdSet = new Set(notifData.notifications.map((n) => n.id));
      assert.equal(notifIdSet.has(nConcatId), true);
      assert.equal(notifIdSet.has(nCatId), false);

      // Direct suppression checks (including non-ASCII café vs cafés)
      assert.equal(
        await shouldSuppressNotificationByMutedWords(db, {
          recipientId: viewerId,
          actorId: strangerId,
          contentPreview: 'concatenate strings',
          nowIso: now,
        }),
        false,
      );
      assert.equal(
        await shouldSuppressNotificationByMutedWords(db, {
          recipientId: viewerId,
          actorId: strangerId,
          contentPreview: '聊聊ai',
          nowIso: now,
        }),
        true,
      );
      assert.equal(
        await shouldSuppressNotificationByMutedWords(db, {
          recipientId: viewerId,
          actorId: strangerId,
          contentPreview: 'visit xcafé!',
          nowIso: now,
        }),
        false,
      );
      assert.equal(
        await shouldSuppressNotificationByMutedWords(db, {
          recipientId: viewerId,
          actorId: strangerId,
          contentPreview: 'visit cafés!',
          nowIso: now,
        }),
        true,
      );
      assert.equal(
        await shouldSuppressNotificationByMutedWords(db, {
          recipientId: viewerId,
          actorId: strangerId,
          contentPreview: 'visit café!',
          nowIso: now,
        }),
        true,
      );

      // Batch notification suppression with wholeWord
      const pushedUserIds: string[] = [];
      const mockDo = {
        idFromName: (name: string) =>
          name as unknown as ReturnType<DurableObjectNamespace['idFromName']>,
        get: (id: unknown) => ({
          fetch: async () => {
            pushedUserIds.push(String(id));
            return new Response('ok');
          },
        }),
      } as unknown as DurableObjectNamespace;

      await createOrUpdateNotificationsBatch(
        { DB: db, USER_REALTIME: mockDo },
        {
          recipientIds: [viewerId],
          actorId: strangerId,
          type: 'mention',
          postId: pConcatenate,
          contentPreview: 'concatenate strings',
        },
      );
      assert.equal(
        pushedUserIds.length,
        1,
        'batch push must NOT suppress wholeWord=true rule on substring "concatenate"',
      );

      pushedUserIds.length = 0;
      await createOrUpdateNotificationsBatch(
        { DB: db, USER_REALTIME: mockDo },
        {
          recipientIds: [viewerId],
          actorId: strangerId,
          type: 'mention',
          postId: pWholeCat,
          contentPreview: 'concatenate the cat',
        },
      );
      assert.equal(
        pushedUserIds.length,
        0,
        'batch push must suppress wholeWord=true rule on whole word "cat"',
      );

      // 5. Archive & CSV export / import round-trip preserving wholeWord
      const exportConfig = resolveExportConfig({});
      const archive = await buildFullUserArchive(db, viewerId, exportConfig);
      const exportedCat = archive.safety.mutedWords.find(
        (r) => r.keyword === 'cat',
      );
      assert.equal(exportedCat?.wholeWord, true);

      const csvRes = await buildCategoryCsv(
        db,
        viewerId,
        'muted_words',
        exportConfig,
      );
      assert.ok(csvRes.csv.includes('whole_word'));

      // Wipe and re-import via CSV
      await db
        .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
        .bind(viewerId)
        .run();

      const importRes = await executeCategoryCsvImport(
        db,
        viewerId,
        'muted_words',
        csvRes.csv,
        'merge',
      );
      assert.equal(importRes.summary.failed, 0);
      assert.ok(importRes.summary.imported >= 5);

      const listAfterImport = await req('/api/users/me/muted-words', {
        token: viewerToken,
      });
      const importedRules = (
        (await listAfterImport.json()) as {
          rules: Array<{ keyword: string; wholeWord: boolean }>;
        }
      ).rules;
      assert.equal(
        importedRules.find((r) => r.keyword === 'cat')?.wholeWord,
        true,
      );

      // Legacy CSV without whole_word column defaults to false; invalid value fails
      const legacyCsv = [
        'keyword,target,actor_scope,action,contexts',
        `${prefix}_legacy_kw,content,all,hide,home|discover`,
      ].join('\n');
      const legacyImport = await executeCategoryCsvImport(
        db,
        viewerId,
        'muted_words',
        legacyCsv,
        'merge',
      );
      assert.equal(legacyImport.summary.imported, 1);

      const badWholeWordCsv = [
        'keyword,whole_word',
        `${prefix}_bad_ww,maybe`,
      ].join('\n');
      const badImport = await executeCategoryCsvImport(
        db,
        viewerId,
        'muted_words',
        badWholeWordCsv,
        'merge',
      );
      assert.equal(badImport.summary.failed, 1);
    } finally {
      await db
        .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
        .bind(viewerId)
        .run();
    }
  });

  it('caches boundary metadata and compiled whole-word regexes with bounded LRU eviction and preserves Unicode/multi-rule semantics', () => {
    clearMutedWordCache();
    assert.deepEqual(getMutedWordCacheStats(), {
      size: 0,
      maxEntries: MUTED_WORD_CACHE_MAX_ENTRIES,
      compiledRegexCount: 0,
    });

    // 1. Empty keyword returns false and never pollutes cache
    assert.equal(needsUnicodeWordBoundaryCheck(''), false);
    assert.equal(
      matchMutedWordLower('anything'.toLowerCase(), '', true),
      false,
    );
    assert.equal(
      matchMutedWordLower('anything'.toLowerCase(), '', false),
      false,
    );
    assert.equal(getMutedWordCacheStats().size, 0);

    // 2. needsUnicodeWordBoundaryCheck always returns false under unified ASCII-only boundaries
    assert.equal(needsUnicodeWordBoundaryCheck('cat'), false);
    assert.equal(needsUnicodeWordBoundaryCheck('CAT'), false);
    assert.equal(needsUnicodeWordBoundaryCheck('café'), false);
    assert.equal(needsUnicodeWordBoundaryCheck('CAFÉ'), false);
    assert.equal(needsUnicodeWordBoundaryCheck('ai绘画'), false);
    assert.equal(needsUnicodeWordBoundaryCheck('剧透'), false);
    assert.equal(needsUnicodeWordBoundaryCheck('c++'), false);
    assert.deepEqual(getMutedWordCacheStats(), {
      size: 0,
      maxEntries: MUTED_WORD_CACHE_MAX_ENTRIES,
      compiledRegexCount: 0,
    });

    // 3. Substring match (wholeWord=false) and non-matching precheck do not compile regex
    assert.equal(
      matchMutedWordLower('concatenate'.toLowerCase(), 'cat', false),
      true,
    );
    assert.equal(
      matchMutedWordLower('no match here'.toLowerCase(), 'cat', true),
      false,
    );
    assert.equal(getMutedWordCacheStats().compiledRegexCount, 0);

    // 4. Whole-word match lazily compiles stateless regex and reuses across repeated calls & case variants
    assert.equal(
      matchMutedWordLower('the cat sat'.toLowerCase(), 'cat', true),
      true,
    );
    assert.equal(
      matchMutedWordLower('the CAT sat'.toLowerCase(), 'CAT', true),
      true,
    );
    assert.equal(
      matchMutedWordLower('concatenate'.toLowerCase(), 'cat', true),
      false,
    );
    assert.equal(
      matchMutedWordLower('visit café!'.toLowerCase(), 'CAFÉ', true),
      true,
    );
    assert.equal(
      matchMutedWordLower('visit xcafé!'.toLowerCase(), 'café', true),
      false,
    );
    assert.equal(
      matchMutedWordLower('聊一下ai绘画怎么样'.toLowerCase(), 'AI绘画', true),
      true,
    );
    assert.equal(
      matchMutedWordLower(
        '聊一下email绘画怎么样'.toLowerCase(),
        'ai绘画',
        true,
      ),
      false,
    );
    assert.deepEqual(getMutedWordCacheStats(), {
      size: 3,
      maxEntries: MUTED_WORD_CACHE_MAX_ENTRIES,
      compiledRegexCount: 3,
    });

    // Repeated calls on identical/different texts remain stateless (no g/y lastIndex drift)
    for (let i = 0; i < 5; i += 1) {
      assert.equal(
        matchMutedWordLower('hello cat world'.toLowerCase(), 'cat', true),
        true,
      );
      assert.equal(
        matchMutedWordLower('hello cats world'.toLowerCase(), 'cat', true),
        false,
      );
      assert.equal(matchMutedWordLower('聊聊ai模型', 'AI', true), true);
      assert.equal(matchMutedWordLower('聊聊air模型', 'AI', true), false);
    }

    // 5. Regex metacharacters, CJK+Latin mixed text, and surrogate pairs (emoji & CJK Extension B)
    assert.equal(
      matchMutedWordLower('learn c++ now'.toLowerCase(), 'c++', true),
      true,
    );
    assert.equal(
      matchMutedWordLower('abcc++'.toLowerCase(), 'c++', true),
      false,
    );
    assert.equal(
      matchMutedWordLower('value (a*b[1]) ok'.toLowerCase(), 'a*b[1]', true),
      true,
    );
    assert.equal(
      matchMutedWordLower('value za*b[1] ok'.toLowerCase(), 'a*b[1]', true),
      false,
    );

    // Surrogate-pair emoji (non-word symbol -> no boundary constraint on emoji side)
    assert.equal(needsUnicodeWordBoundaryCheck('🔥'), false);
    assert.equal(
      matchMutedWordLower('hot🔥sale'.toLowerCase(), '🔥', true),
      true,
    );
    assert.equal(needsUnicodeWordBoundaryCheck('🔥ai'), false);
    assert.equal(
      matchMutedWordLower('wow🔥ai!'.toLowerCase(), '🔥ai', true),
      true,
    );
    assert.equal(
      matchMutedWordLower('wow🔥air!'.toLowerCase(), '🔥ai', true),
      false,
    );

    // Surrogate-pair CJK Extension B character (U+20000 '𠀀' -> non-ASCII, no boundary constraint)
    assert.equal(needsUnicodeWordBoundaryCheck('𠀀'), false);
    assert.equal(matchMutedWordLower('a 𠀀 b'.toLowerCase(), '𠀀', true), true);
    assert.equal(
      matchMutedWordLower('a 𠀀字 b'.toLowerCase(), '𠀀', true),
      true,
    );
    assert.equal(
      matchMutedWordLower('a 字𠀀 b'.toLowerCase(), '𠀀', true),
      true,
    );

    // 6. Oversized keywords (> MAX_MUTED_WORD_LENGTH * 2) skip cache while matching accurately
    const sizeBeforeOversized = getMutedWordCacheStats().size;
    const oversizedAscii = 'a'.repeat(MAX_MUTED_WORD_LENGTH * 2 + 1);
    assert.equal(needsUnicodeWordBoundaryCheck(oversizedAscii), false);
    assert.equal(
      matchMutedWordLower(
        `prefix ${oversizedAscii} suffix`.toLowerCase(),
        oversizedAscii,
        true,
      ),
      true,
    );
    assert.equal(
      matchMutedWordLower(
        `prefix${oversizedAscii}suffix`.toLowerCase(),
        oversizedAscii,
        true,
      ),
      false,
    );
    assert.equal(getMutedWordCacheStats().size, sizeBeforeOversized);

    const oversizedUnicode = `é${'a'.repeat(MAX_MUTED_WORD_LENGTH * 2)}`;
    assert.equal(needsUnicodeWordBoundaryCheck(oversizedUnicode), false);
    assert.equal(
      matchMutedWordLower(
        `!${oversizedUnicode}!`.toLowerCase(),
        oversizedUnicode,
        true,
      ),
      true,
    );
    assert.equal(
      matchMutedWordLower(
        `a${oversizedUnicode}!`.toLowerCase(),
        oversizedUnicode,
        true,
      ),
      true,
    );
    assert.equal(
      matchMutedWordLower(
        `!${oversizedUnicode}a`.toLowerCase(),
        oversizedUnicode,
        true,
      ),
      false,
    );
    assert.equal(getMutedWordCacheStats().size, sizeBeforeOversized);

    // 7. Bounded LRU capacity eviction at MUTED_WORD_CACHE_MAX_ENTRIES
    clearMutedWordCache();
    for (let i = 0; i < MUTED_WORD_CACHE_MAX_ENTRIES; i += 1) {
      const kw = `kw_${i}`;
      assert.equal(
        matchMutedWordLower(`text ${kw} end`.toLowerCase(), kw, true),
        true,
      );
    }
    assert.equal(getMutedWordCacheStats().size, MUTED_WORD_CACHE_MAX_ENTRIES);
    assert.equal(
      getMutedWordCacheStats().compiledRegexCount,
      MUTED_WORD_CACHE_MAX_ENTRIES,
    );

    // Touch kw_0 so it becomes most-recently-used before adding one more keyword
    assert.equal(
      matchMutedWordLower('text kw_0 end'.toLowerCase(), 'kw_0', true),
      true,
    );
    assert.equal(
      matchMutedWordLower(
        'text kw_overflow end'.toLowerCase(),
        'kw_overflow',
        true,
      ),
      true,
    );
    assert.equal(getMutedWordCacheStats().size, MUTED_WORD_CACHE_MAX_ENTRIES);

    // Inserting many more keywords keeps cache strictly bounded and results accurate
    for (let i = 0; i < 64; i += 1) {
      const kw = `extra_${i}`;
      assert.equal(
        matchMutedWordLower(`hello ${kw}!`.toLowerCase(), kw, true),
        true,
      );
      assert.equal(
        matchMutedWordLower(`hello ${kw}x!`.toLowerCase(), kw, true),
        false,
      );
    }
    assert.equal(getMutedWordCacheStats().size, MUTED_WORD_CACHE_MAX_ENTRIES);

    // 8. matchPostMutedWordRules multi-rule consistency with hoisted lowercasing
    const makeRule = (
      overrides: Partial<MutedWordRule> & { id: string; keyword: string },
    ): MutedWordRule => ({
      target: 'content',
      actorScope: 'all',
      action: 'warn',
      contexts: ['home', 'discover', 'profile', 'notifications'],
      muteNotifications: true,
      wholeWord: true,
      expiresAt: null,
      createdAt: '2026-01-01T00:00:00Z',
      ...overrides,
    });

    const multiRules: MutedWordRule[] = [
      makeRule({ id: 'r_cat', keyword: 'cat', wholeWord: true }),
      makeRule({ id: 'r_ai', keyword: 'ai', wholeWord: true }),
      makeRule({ id: 'r_cafe', keyword: 'café', wholeWord: true }),
      makeRule({ id: 'r_cpp', keyword: 'c++', wholeWord: true }),
      makeRule({ id: 'r_sub', keyword: 'spoiler', wholeWord: false }),
      makeRule({
        id: 'r_tag',
        keyword: 'news',
        target: 'tag',
        wholeWord: true,
      }),
      makeRule({
        id: 'r_excl_follow',
        keyword: 'café',
        actorScope: 'exclude_following',
      }),
      makeRule({
        id: 'r_wrong_ctx',
        keyword: 'ai',
        contexts: ['profile'],
      }),
      makeRule({
        id: 'r_hide',
        keyword: 'ai',
        action: 'hide',
      }),
    ];

    const matched = matchPostMutedWordRules({
      rules: multiRules,
      viewerId: 'viewer_1',
      authorId: 'author_1',
      content: 'Concatenate 聊聊AI模型 at CAFÉ using C++ (SPOILERALERT)',
      tags: ['NEWS', 'Tech'],
      followedAuthorIds: new Set(['author_1']),
      context: 'home',
      action: 'warn',
    });

    assert.deepEqual(
      matched.map((m) => m.ruleId),
      ['r_ai', 'r_cafe', 'r_cpp', 'r_sub', 'r_tag'],
    );

    // Self-authored post is always exempt
    assert.deepEqual(
      matchPostMutedWordRules({
        rules: multiRules,
        viewerId: 'author_1',
        authorId: 'author_1',
        content: 'AI CAFÉ C++',
        tags: ['news'],
        followedAuthorIds: new Set(),
        context: 'home',
        action: 'warn',
      }),
      [],
    );
  });

  it('guarantees exact JS/SQL parity across hide, warn, and notification suppression for pure Chinese, pure English, mixed CJK-English, and punctuation-adjacent text', async () => {
    const parityMarker = `pm${Date.now().toString(36)}`;
    const cases: Array<{
      id: string;
      keyword: string;
      content: string;
      expected: boolean;
    }> = [
      // Pure Chinese with wholeWord=true
      {
        id: 'zh_sentence',
        keyword: '剧透',
        content: `${parityMarker} 这里有剧透注意避雷`,
        expected: true,
      },
      {
        id: 'zh_punct',
        keyword: '剧透',
        content: `${parityMarker} 【剧透】大结局`,
        expected: true,
      },
      // Mixed CJK-English starting with ASCII
      {
        id: 'mixed_ai_match',
        keyword: 'ai绘画',
        content: `${parityMarker} 聊一下ai绘画怎么样`,
        expected: true,
      },
      {
        id: 'mixed_ai_punct',
        keyword: 'ai绘画',
        content: `${parityMarker} 分享「AI绘画」作品！`,
        expected: true,
      },
      {
        id: 'mixed_ai_nomatch',
        keyword: 'ai绘画',
        content: `${parityMarker} 聊一下email绘画怎么样`,
        expected: false,
      },
      {
        id: 'mixed_gpt4_match',
        keyword: 'gpt4评测',
        content: `${parityMarker} 最新gpt4评测出炉`,
        expected: true,
      },
      {
        id: 'mixed_gpt4_nomatch',
        keyword: 'gpt4评测',
        content: `${parityMarker} 最新mygpt4评测出炉`,
        expected: false,
      },
      // Mixed CJK-English ending with ASCII
      {
        id: 'mixed_suffix_match',
        keyword: '聊聊ai',
        content: `${parityMarker} 今天聊聊ai趋势`,
        expected: true,
      },
      {
        id: 'mixed_suffix_nomatch',
        keyword: '聊聊ai',
        content: `${parityMarker} 今天聊聊air趋势`,
        expected: false,
      },
      // Pure English short word in Chinese & English sentences
      {
        id: 'en_in_zh',
        keyword: 'ai',
        content: `${parityMarker} 今天聊聊ai趋势`,
        expected: true,
      },
      {
        id: 'en_punct',
        keyword: 'cat',
        content: `${parityMarker} cute (CAT)!`,
        expected: true,
      },
      {
        id: 'en_nomatch',
        keyword: 'cat',
        content: `${parityMarker} concatenate strings`,
        expected: false,
      },
    ];

    for (const tc of cases) {
      await seedPost({
        id: `${prefix}_${tc.id}`,
        authorId: strangerId,
        content: tc.content,
      });
    }

    const keywords = [...new Set(cases.map((c) => c.keyword))];
    const pushedUserIds: string[] = [];
    const mockDo = {
      idFromName: (name: string) =>
        name as unknown as ReturnType<DurableObjectNamespace['idFromName']>,
      get: (id: unknown) => ({
        fetch: async () => {
          pushedUserIds.push(String(id));
          return new Response('ok');
        },
      }),
    } as unknown as DurableObjectNamespace;

    try {
      for (const keyword of keywords) {
        const keywordCases = cases.filter((c) => c.keyword === keyword);

        // 1. JS matchMutedWordLower check
        for (const tc of keywordCases) {
          assert.equal(
            matchMutedWordLower(tc.content.toLowerCase(), keyword, true),
            tc.expected,
            `JS matchMutedWordLower mismatch for keyword="${keyword}" content="${tc.content}"`,
          );
        }

        // 2. SQL hide mode check
        await db
          .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
          .bind(viewerId)
          .run();
        const hideCreateRes = await req('/api/users/me/muted-words', {
          method: 'POST',
          token: viewerToken,
          body: {
            keyword,
            target: 'content',
            action: 'hide',
            contexts: ['home', 'discover', 'profile', 'notifications'],
            muteNotifications: true,
            wholeWord: true,
          },
        });
        assert.equal(hideCreateRes.status, 200);
        const ruleId = (
          (await hideCreateRes.json()) as { rule: { id: string } }
        ).rule.id;

        const hideSearchRes = await req(
          `/api/posts?q=${encodeURIComponent(parityMarker)}&limit=50`,
          { token: viewerToken },
        );
        assert.equal(hideSearchRes.status, 200);
        const hidePosts = (
          (await hideSearchRes.json()) as { posts: Array<{ id: string }> }
        ).posts;
        const hideVisibleIds = new Set(hidePosts.map((p) => p.id));

        for (const tc of keywordCases) {
          const postId = `${prefix}_${tc.id}`;
          assert.equal(
            !hideVisibleIds.has(postId),
            tc.expected,
            `SQL hide mismatch for keyword="${keyword}" content="${tc.content}"`,
          );
        }

        // 3. Switch same rule to warn mode + verify warn & notification suppression parity
        const warnPatchRes = await req(`/api/users/me/muted-words/${ruleId}`, {
          method: 'PATCH',
          token: viewerToken,
          body: {
            keyword,
            target: 'content',
            actorScope: 'all',
            action: 'warn',
            contexts: ['home', 'discover', 'profile', 'notifications'],
            muteNotifications: true,
            wholeWord: true,
          },
        });
        assert.equal(warnPatchRes.status, 200);

        const warnSearchRes = await req(
          `/api/posts?q=${encodeURIComponent(parityMarker)}&limit=50`,
          { token: viewerToken },
        );
        assert.equal(warnSearchRes.status, 200);
        const warnPosts = (
          (await warnSearchRes.json()) as {
            posts: Array<{
              id: string;
              filteredBy?: Array<{ keyword: string; action: string }>;
            }>;
          }
        ).posts;
        const warnMap = new Map(warnPosts.map((p) => [p.id, p]));

        for (const tc of keywordCases) {
          const postId = `${prefix}_${tc.id}`;
          const warnMatched = Boolean(
            warnMap
              .get(postId)
              ?.filteredBy?.some(
                (m) => m.keyword === keyword && m.action === 'warn',
              ),
          );
          assert.equal(
            warnMatched,
            tc.expected,
            `SQL+JS warn mismatch for keyword="${keyword}" content="${tc.content}"`,
          );

          // Direct notification suppression check
          const suppressed = await shouldSuppressNotificationByMutedWords(db, {
            recipientId: viewerId,
            actorId: strangerId,
            postId,
            contentPreview: tc.content,
            nowIso: now,
          });
          assert.equal(
            suppressed,
            tc.expected,
            `Notification suppression mismatch for keyword="${keyword}" content="${tc.content}"`,
          );

          // Batch notification fanout suppression check
          pushedUserIds.length = 0;
          await createOrUpdateNotificationsBatch(
            { DB: db, USER_REALTIME: mockDo },
            {
              recipientIds: [viewerId],
              actorId: strangerId,
              type: 'mention',
              postId,
              contentPreview: tc.content,
            },
          );
          assert.equal(
            pushedUserIds.length === 0,
            tc.expected,
            `Batch notification suppression mismatch for keyword="${keyword}" content="${tc.content}"`,
          );
        }
      }
    } finally {
      await db
        .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
        .bind(viewerId)
        .run();
    }
  });
});
