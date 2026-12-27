import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  applyOptimisticTopicFollow,
  isTagFollowed,
  normalizeTopicKey,
} from '../client/src/lib/topic-follow-state';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { invalidatePublicApiCache } from '../src/lib/public-api-cache';
import { MAX_FOLLOWED_TOPICS, normalizeTopicTag } from '../src/lib/topics';
import { discoverRoutes } from '../src/routes/discover';
import { postRoutes } from '../src/routes/posts';
import { TOPIC_QUERIES, topicRoutes } from '../src/routes/topics';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/topics', topicRoutes);
app.route('/api/discover', discoverRoutes);
app.route('/api/posts', postRoutes);

describe('topic tag normalization & frontend optimistic state pure unit tests', () => {
  it('normalizes valid topic tags and rejects invalid inputs', () => {
    assert.equal(normalizeTopicTag('TypeScript'), 'TypeScript');
    assert.equal(normalizeTopicTag('  ##TypeScript  '), 'TypeScript');
    assert.equal(normalizeTopicTag('#前端架构'), '前端架构');
    assert.equal(normalizeTopicTag('web_dev-2026'), 'web_dev-2026');
    assert.equal(normalizeTopicTag(''), null);
    assert.equal(normalizeTopicTag('   ###  '), null);
    assert.equal(normalizeTopicTag('a'.repeat(21)), null);
    assert.equal(normalizeTopicTag('bad tag with spaces'), null);
    assert.equal(normalizeTopicTag('bad/tag'), null);
  });

  it('applies optimistic follow, unfollow, and rollback in frontend state', () => {
    const initial = [
      {
        tag: 'TypeScript',
        postsCount: 12,
        heatScore: 100,
        followedAt: '2026-12-23T00:00:00.000Z',
        isFollowing: true as const,
      },
    ];

    assert.equal(normalizeTopicKey(' #TypeScript '), 'typescript');
    assert.equal(isTagFollowed(initial, 'typescript'), true);
    assert.equal(isTagFollowed(initial, 'Rust'), false);

    // Optimistic follow adds new item at head
    const afterFollow = applyOptimisticTopicFollow(initial, 'Rust', true, {
      postsCount: 5,
      heatScore: 50,
      followedAt: '2026-12-23T01:00:00.000Z',
    });
    assert.equal(afterFollow.length, 2);
    assert.equal(afterFollow[0].tag, 'Rust');
    assert.equal(isTagFollowed(afterFollow, 'rust'), true);

    // Idempotent follow with different casing updates in place without duplicating
    const afterDup = applyOptimisticTopicFollow(afterFollow, 'rust', true, {
      postsCount: 6,
    });
    assert.equal(afterDup.length, 2);

    // Optimistic unfollow removes item case-insensitively
    const afterUnfollow = applyOptimisticTopicFollow(
      afterFollow,
      'TYPESCRIPT',
      false,
    );
    assert.equal(afterUnfollow.length, 1);
    assert.equal(afterUnfollow[0].tag, 'Rust');
  });
});

describe('Topic follow API & hybrid following feed integration tests', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<AppEnv['Bindings']>>>;
  let db: D1Database;
  let env: AppEnv['Bindings'];

  const suffix = crypto.randomUUID().slice(0, 8);
  const viewerId = `tf_viewer_${suffix}`;
  const followedAuthorId = `tf_followed_${suffix}`;
  const topicAuthorId = `tf_topic_author_${suffix}`;
  const blockedAuthorId = `tf_blocked_${suffix}`;
  const mutedAuthorId = `tf_muted_${suffix}`;
  const deactivatedAuthorId = `tf_deactivated_${suffix}`;
  const limitUserId = `tf_limit_${suffix}`;

  const viewerToken = `tok_tf_viewer_${suffix}`;
  const limitUserToken = `tok_tf_limit_${suffix}`;

  const primaryTag = `TsTopic_${suffix}`;
  const secondaryTag = `RustTopic_${suffix}`;
  const mutedWord = `secretmuted_${suffix}`;

  const createdPostIds: string[] = [];
  const createdUserIds = [
    viewerId,
    followedAuthorId,
    topicAuthorId,
    blockedAuthorId,
    mutedAuthorId,
    deactivatedAuthorId,
    limitUserId,
  ];
  const createdTags = [primaryTag, secondaryTag];

  async function seedUser(
    id: string,
    nickname: string,
    sessionToken?: string,
    status: 'active' | 'deactivated' = 'active',
  ) {
    const nowIso = new Date().toISOString();
    const stmts = [
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          `${id}@example.com`,
          nickname,
          nickname.toLowerCase(),
          id,
          status,
          nowIso,
          nowIso,
        ),
    ];
    if (sessionToken) {
      const tokenHash = await sha256Hex(sessionToken);
      const expiresAt = new Date(Date.now() + 3600_000).toISOString();
      stmts.push(
        db
          .prepare(
            `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(`sess_${id}`, id, tokenHash, expiresAt, nowIso),
      );
    }
    await db.batch(stmts);
  }

  async function seedPost(opts: {
    id: string;
    authorId: string;
    content: string;
    tags: string[];
    visibility?: 'public' | 'unlisted' | 'followers';
    parentPostId?: string | null;
    createdAt: string;
  }) {
    createdPostIds.push(opts.id);
    const stmts = [
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, parent_post_id, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', ?, ?, ?, 0, 0, ?, ?)`,
        )
        .bind(
          opts.id,
          opts.authorId,
          opts.content,
          JSON.stringify(opts.tags),
          opts.visibility ?? 'public',
          opts.parentPostId ?? null,
          opts.createdAt,
          opts.createdAt,
        ),
    ];
    for (const tag of opts.tags) {
      stmts.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(opts.id, tag, opts.createdAt),
        db
          .prepare(
            `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
             VALUES (?, 1, 100000, ?)
             ON CONFLICT(tag) DO UPDATE SET
               posts_count = topic_stats.posts_count + 1,
               heat_score = topic_stats.heat_score + 10,
               updated_at = excluded.updated_at`,
          )
          .bind(tag, opts.createdAt),
      );
    }
    await db.batch(stmts);
  }

  function authHeaders(token: string): Record<string, string> {
    return { Cookie: `${USER_SESSION_COOKIE}=${token}` };
  }

  before(async () => {
    proxy = await getPlatformProxy<AppEnv['Bindings']>({
      configPath: path.resolve('wrangler.toml'),
      persist: { path: path.resolve('.wrangler/state/v3') },
    });
    db = proxy.env.DB;
    env = proxy.env;

    await seedUser(viewerId, `Viewer_${suffix}`, viewerToken);
    await seedUser(followedAuthorId, `Followed_${suffix}`);
    await seedUser(topicAuthorId, `TopicAuthor_${suffix}`);
    await seedUser(blockedAuthorId, `Blocked_${suffix}`);
    await seedUser(mutedAuthorId, `Muted_${suffix}`);
    await seedUser(
      deactivatedAuthorId,
      `Deactivated_${suffix}`,
      undefined,
      'deactivated',
    );
    await seedUser(limitUserId, `LimitUser_${suffix}`, limitUserToken);

    const nowIso = new Date().toISOString();
    await db.batch([
      db
        .prepare(
          `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(viewerId, blockedAuthorId, nowIso),
      db
        .prepare(
          `INSERT INTO user_mutes (muter_id, muted_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(viewerId, mutedAuthorId, nowIso),
      db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, created_at)
           VALUES (?, ?, ?, 'both', 'all', ?)`,
        )
        .bind(`mw_${suffix}`, viewerId, mutedWord.toLowerCase(), nowIso),
    ]);
  });

  after(async () => {
    try {
      const stmts = [
        ...createdPostIds.flatMap((postId) => [
          db.prepare('DELETE FROM post_reposts WHERE post_id = ?').bind(postId),
          db.prepare('DELETE FROM post_tags WHERE post_id = ?').bind(postId),
          db.prepare('DELETE FROM posts WHERE id = ?').bind(postId),
        ]),
        ...createdTags.map((tag) =>
          db.prepare('DELETE FROM topic_stats WHERE tag = ?').bind(tag),
        ),
        ...createdUserIds.flatMap((uid) => [
          db
            .prepare('DELETE FROM user_followed_tags WHERE user_id = ?')
            .bind(uid),
          db
            .prepare(
              'DELETE FROM user_follows WHERE follower_id = ? OR following_id = ?',
            )
            .bind(uid, uid),
          db
            .prepare(
              'DELETE FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?',
            )
            .bind(uid, uid),
          db
            .prepare(
              'DELETE FROM user_mutes WHERE muter_id = ? OR muted_id = ?',
            )
            .bind(uid, uid),
          db
            .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
            .bind(uid),
          db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid),
          db.prepare('DELETE FROM users WHERE id = ?').bind(uid),
        ]),
      ];
      if (stmts.length > 0) {
        await db.batch(stmts);
      }
    } finally {
      await proxy.dispose();
    }
  });

  it('requires auth and supports idempotent follow/unfollow with case-insensitive deduplication', async () => {
    // Unauthenticated requests return 401
    const guestFollow = await app.request(
      `http://localhost/api/topics/${encodeURIComponent(primaryTag)}/follow`,
      { method: 'POST' },
      env,
    );
    assert.equal(guestFollow.status, 401);

    const guestList = await app.request(
      'http://localhost/api/topics/following',
      {},
      env,
    );
    assert.equal(guestList.status, 401);

    // Seed a post so topic_stats has canonical casing primaryTag
    const baseTime = new Date(Date.now() - 60_000).toISOString();
    await seedPost({
      id: `tf_post_topic_only_${suffix}`,
      authorId: topicAuthorId,
      content: `Public topic post #${primaryTag}`,
      tags: [primaryTag],
      createdAt: baseTime,
    });

    // Follow with lowercase + leading # -> resolves canonical casing from topic_stats
    const follow1 = await app.request(
      `http://localhost/api/topics/${encodeURIComponent(`#${primaryTag.toLowerCase()}`)}/follow`,
      { method: 'POST', headers: authHeaders(viewerToken) },
      env,
    );
    assert.equal(follow1.status, 200);
    const follow1Json = (await follow1.json()) as {
      ok: boolean;
      tag: string;
      following: boolean;
      alreadyFollowing: boolean;
      followedCount: number;
    };
    assert.equal(follow1Json.ok, true);
    assert.equal(follow1Json.tag, primaryTag);
    assert.equal(follow1Json.following, true);
    assert.equal(follow1Json.alreadyFollowing, false);
    assert.equal(follow1Json.followedCount, 1);

    // Repeat follow with different casing -> idempotent 200, no duplicate row
    const follow2 = await app.request(
      `http://localhost/api/topics/${encodeURIComponent(primaryTag.toUpperCase())}/follow`,
      { method: 'POST', headers: authHeaders(viewerToken) },
      env,
    );
    assert.equal(follow2.status, 200);
    const follow2Json = (await follow2.json()) as {
      tag: string;
      alreadyFollowing: boolean;
      followedCount: number;
    };
    assert.equal(follow2Json.tag, primaryTag);
    assert.equal(follow2Json.alreadyFollowing, true);
    assert.equal(follow2Json.followedCount, 1);

    // GET /api/topics/following returns the followed topic with postsCount
    const listRes = await app.request(
      'http://localhost/api/topics/following',
      { headers: authHeaders(viewerToken) },
      env,
    );
    assert.equal(listRes.status, 200);
    assert.equal(listRes.headers.get('cache-control'), 'private, no-store');
    const listJson = (await listRes.json()) as {
      topics: Array<{ tag: string; postsCount: number; isFollowing: boolean }>;
      total: number;
      maxLimit: number;
    };
    assert.equal(listJson.total, 1);
    assert.equal(listJson.maxLimit, MAX_FOLLOWED_TOPICS);
    assert.equal(listJson.topics[0].tag, primaryTag);
    assert.ok(listJson.topics[0].postsCount >= 1);
    assert.equal(listJson.topics[0].isFollowing, true);

    // GET /api/discover/topics keeps public cache for guests and returns isFollowing for auth users
    invalidatePublicApiCache('discover:topics:');
    const guestDiscover = await app.request(
      'http://localhost/api/discover/topics?limit=6',
      {},
      env,
    );
    assert.equal(guestDiscover.status, 200);
    assert.equal(
      guestDiscover.headers.get('cache-control'),
      'public, max-age=30, s-maxage=60, stale-while-revalidate=120',
    );

    const authDiscover = await app.request(
      'http://localhost/api/discover/topics?limit=6',
      { headers: authHeaders(viewerToken) },
      env,
    );
    assert.equal(authDiscover.status, 200);
    assert.equal(
      authDiscover.headers.get('cache-control'),
      'private, no-store',
    );
    const authDiscoverJson = (await authDiscover.json()) as {
      topics: Array<{ tag: string; isFollowing?: boolean }>;
    };
    const foundPrimary = authDiscoverJson.topics.find(
      (t) => t.tag === primaryTag,
    );
    assert.ok(foundPrimary, 'Expected primaryTag in discover topics');
    assert.equal(foundPrimary.isFollowing, true);

    // Idempotent unfollow (calling DELETE twice both return 200)
    const unfollow1 = await app.request(
      `http://localhost/api/topics/${encodeURIComponent(primaryTag.toLowerCase())}/follow`,
      { method: 'DELETE', headers: authHeaders(viewerToken) },
      env,
    );
    assert.equal(unfollow1.status, 200);
    const unfollow2 = await app.request(
      `http://localhost/api/topics/${encodeURIComponent(primaryTag)}/follow`,
      { method: 'DELETE', headers: authHeaders(viewerToken) },
      env,
    );
    assert.equal(unfollow2.status, 200);
    const unfollow2Json = (await unfollow2.json()) as {
      following: boolean;
      followedCount: number;
    };
    assert.equal(unfollow2Json.following, false);
    assert.equal(unfollow2Json.followedCount, 0);
  });

  it('mixes followed topics into GET /api/posts?sort=following with deduplication, visibility isolation, and safety/muted-word filtering', async () => {
    const t0 = Date.now() - 50_000;
    const ts = (offsetMs: number) => new Date(t0 + offsetMs).toISOString();

    // Viewer follows primaryTag and secondaryTag, with ZERO followed authors initially
    await app.request(
      `http://localhost/api/topics/${encodeURIComponent(primaryTag)}/follow`,
      { method: 'POST', headers: authHeaders(viewerToken) },
      env,
    );
    await app.request(
      `http://localhost/api/topics/${encodeURIComponent(secondaryTag)}/follow`,
      { method: 'POST', headers: authHeaders(viewerToken) },
      env,
    );

    // Seed various posts with primaryTag / secondaryTag
    const multiTagPostId = `tf_post_multitag_${suffix}`;
    const followersOnlyPostId = `tf_post_followers_${suffix}`;
    const unlistedPostId = `tf_post_unlisted_${suffix}`;
    const replyPostId = `tf_post_reply_${suffix}`;
    const blockedPostId = `tf_post_blocked_${suffix}`;
    const mutedPostId = `tf_post_muted_${suffix}`;
    const deactivatedPostId = `tf_post_deactivated_${suffix}`;
    const mutedWordPostId = `tf_post_mutedword_${suffix}`;
    const bothFollowedPostId = `tf_post_both_${suffix}`;
    const authorOnlyPostId = `tf_post_author_only_${suffix}`;

    await seedPost({
      id: multiTagPostId,
      authorId: topicAuthorId,
      content: `Multi tag post #${primaryTag} #${secondaryTag}`,
      tags: [primaryTag, secondaryTag],
      createdAt: ts(1000),
    });
    await seedPost({
      id: followersOnlyPostId,
      authorId: topicAuthorId,
      content: `Followers only post #${primaryTag}`,
      tags: [primaryTag],
      visibility: 'followers',
      createdAt: ts(2000),
    });
    await seedPost({
      id: unlistedPostId,
      authorId: topicAuthorId,
      content: `Unlisted post #${primaryTag}`,
      tags: [primaryTag],
      visibility: 'unlisted',
      createdAt: ts(3000),
    });
    await seedPost({
      id: replyPostId,
      authorId: topicAuthorId,
      content: `Thread reply post #${primaryTag}`,
      tags: [primaryTag],
      parentPostId: multiTagPostId,
      createdAt: ts(4000),
    });
    await seedPost({
      id: blockedPostId,
      authorId: blockedAuthorId,
      content: `Blocked author post #${primaryTag}`,
      tags: [primaryTag],
      createdAt: ts(5000),
    });
    await seedPost({
      id: mutedPostId,
      authorId: mutedAuthorId,
      content: `Muted author post #${primaryTag}`,
      tags: [primaryTag],
      createdAt: ts(6000),
    });
    await seedPost({
      id: deactivatedPostId,
      authorId: deactivatedAuthorId,
      content: `Deactivated author post #${primaryTag}`,
      tags: [primaryTag],
      createdAt: ts(7000),
    });
    await seedPost({
      id: mutedWordPostId,
      authorId: topicAuthorId,
      content: `Contains ${mutedWord} inside #${primaryTag}`,
      tags: [primaryTag],
      createdAt: ts(8000),
    });

    // 1. Only following topics (0 followed authors) -> should see public top-level posts with matchedTopicTag
    const topicOnlyRes = await app.request(
      'http://localhost/api/posts?sort=following&limit=20&offset=0',
      { headers: authHeaders(viewerToken) },
      env,
    );
    assert.equal(topicOnlyRes.status, 200);
    const topicOnlyData = (await topicOnlyRes.json()) as {
      posts: Array<{ id: string; matchedTopicTag?: string }>;
    };
    const topicOnlyIds = topicOnlyData.posts.map((p) => p.id);

    // Allowed public posts appear once each
    assert.equal(
      topicOnlyIds.filter((id) => id === `tf_post_topic_only_${suffix}`).length,
      1,
    );
    assert.equal(
      topicOnlyIds.filter((id) => id === multiTagPostId).length,
      1,
      'Post matching two followed topics must be deduped to 1 row',
    );
    const multiTagPost = topicOnlyData.posts.find(
      (p) => p.id === multiTagPostId,
    );
    assert.ok(
      multiTagPost?.matchedTopicTag === primaryTag ||
        multiTagPost?.matchedTopicTag === secondaryTag,
      'Expected matchedTopicTag on topic-sourced post',
    );

    // Visibility, reply, safety, and muted-word exclusions
    assert.ok(
      !topicOnlyIds.includes(followersOnlyPostId),
      'Must not leak followers-only post via followed topic',
    );
    assert.ok(
      !topicOnlyIds.includes(unlistedPostId),
      'Must not leak unlisted post via followed topic',
    );
    assert.ok(
      !topicOnlyIds.includes(replyPostId),
      'Must not leak thread reply via followed topic',
    );
    assert.ok(
      !topicOnlyIds.includes(blockedPostId),
      'Must exclude blocked author post',
    );
    assert.ok(
      !topicOnlyIds.includes(mutedPostId),
      'Must exclude muted author post',
    );
    assert.ok(
      !topicOnlyIds.includes(deactivatedPostId),
      'Must exclude deactivated author post',
    );
    assert.ok(
      !topicOnlyIds.includes(mutedWordPostId),
      'Must exclude post matching muted word',
    );

    // 2. Now viewer also follows followedAuthorId -> verify 3-way dedupe
    await db
      .prepare(
        'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(viewerId, followedAuthorId, ts(9000))
      .run();

    await seedPost({
      id: bothFollowedPostId,
      authorId: followedAuthorId,
      content: `Followed author + followed topic #${primaryTag}`,
      tags: [primaryTag],
      createdAt: ts(10000),
    });
    await seedPost({
      id: authorOnlyPostId,
      authorId: followedAuthorId,
      content: 'Followed author without followed tag',
      tags: [],
      createdAt: ts(11000),
    });

    const mixedRes = await app.request(
      'http://localhost/api/posts?sort=following&limit=20&offset=0',
      { headers: authHeaders(viewerToken) },
      env,
    );
    assert.equal(mixedRes.status, 200);
    const mixedData = (await mixedRes.json()) as {
      posts: Array<{ id: string; matchedTopicTag?: string }>;
    };
    const mixedIds = mixedData.posts.map((p) => p.id);

    assert.equal(
      mixedIds.filter((id) => id === bothFollowedPostId).length,
      1,
      'Post from followed author with followed topic must appear only once',
    );
    const bothPost = mixedData.posts.find((p) => p.id === bothFollowedPostId);
    assert.equal(
      bothPost?.matchedTopicTag,
      undefined,
      'Followed author branch takes priority over topic branch on tie',
    );
    assert.ok(mixedIds.includes(authorOnlyPostId));
    assert.ok(mixedIds.includes(multiTagPostId));
  });

  it('enforces the 100 followed topics limit per user', async () => {
    const nowIso = new Date().toISOString();
    const stmts = [];
    for (let i = 0; i < MAX_FOLLOWED_TOPICS; i += 1) {
      stmts.push(
        db
          .prepare(
            `INSERT INTO user_followed_tags (user_id, tag, created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(limitUserId, `lim_${suffix}_${i}`, nowIso),
      );
    }
    await db.batch(stmts);

    // 101st distinct topic is rejected with 400
    const overLimitRes = await app.request(
      `http://localhost/api/topics/l_${suffix}_over/follow`,
      { method: 'POST', headers: authHeaders(limitUserToken) },
      env,
    );
    assert.equal(overLimitRes.status, 400);
    const errBody = (await overLimitRes.json()) as { error: string };
    assert.ok(errBody.error.includes('100'));

    // Re-following an already-followed topic at limit 100 still succeeds idempotently
    const idempotentAtLimitRes = await app.request(
      `http://localhost/api/topics/lim_${suffix}_0/follow`,
      { method: 'POST', headers: authHeaders(limitUserToken) },
      env,
    );
    assert.equal(idempotentAtLimitRes.status, 200);
    const okBody = (await idempotentAtLimitRes.json()) as {
      following: boolean;
      alreadyFollowing: boolean;
      followedCount: number;
    };
    assert.equal(okBody.following, true);
    assert.equal(okBody.alreadyFollowing, true);
    assert.equal(okBody.followedCount, MAX_FOLLOWED_TOPICS);
  });

  it('uses idx_topic_stats_tag_lower_posts expression index and batches write + COUNT(*) in POST and DELETE /api/topics/:tag/follow', async () => {
    // 1. Verify idx_topic_stats_tag_lower_posts exists in sqlite_master
    const indexRow = await db
      .prepare(
        `SELECT name, sql
         FROM sqlite_master
         WHERE type = 'index'
           AND tbl_name = 'topic_stats'
           AND name = 'idx_topic_stats_tag_lower_posts'`,
      )
      .first<{ name: string; sql: string }>();
    assert.ok(
      indexRow,
      'Expected idx_topic_stats_tag_lower_posts index on topic_stats',
    );
    assert.match(
      indexRow.sql,
      /ON\s+topic_stats\s*\(\s*LOWER\s*\(\s*tag\s*\)\s*,\s*posts_count\s+DESC\s*,\s*tag\s+ASC\s*\)/i,
    );

    // 2. Verify EXPLAIN QUERY PLAN hits idx_topic_stats_tag_lower_posts without SCAN topic_stats
    const planRes = await db
      .prepare(`EXPLAIN QUERY PLAN ${TOPIC_QUERIES.canonicalLookup}`)
      .bind('typescript', 'typescript')
      .all<{ detail: string }>();
    const planText = (planRes.results ?? [])
      .map((r) => String(r.detail))
      .join('\n');
    assert.match(
      planText,
      /SEARCH topic_stats USING INDEX idx_topic_stats_tag_lower_posts/,
      `Expected SEARCH topic_stats USING INDEX idx_topic_stats_tag_lower_posts, got:\n${planText}`,
    );
    assert.doesNotMatch(
      planText,
      /SCAN topic_stats/i,
      `Unexpected full scan on topic_stats:\n${planText}`,
    );

    // 3. Seed case-variant tags in topic_stats and verify instrumented D1 batching on POST & DELETE
    const batchTagLower = `batchtag_${suffix}`;
    const batchTagCanonical = `BatchTag_${suffix}`;
    createdTags.push(batchTagLower, batchTagCanonical);
    const nowIso = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
         VALUES (?, 2, 20, ?), (?, 15, 150, ?)`,
      )
      .bind(batchTagLower, nowIso, batchTagCanonical, nowIso)
      .run();

    interface TraceRecord {
      batches: string[][];
      singles: string[];
    }

    function createTracingD1(
      rawDb: D1Database,
      trace: TraceRecord,
    ): D1Database {
      function wrapStmt(
        stmt: D1PreparedStatement,
        sql: string,
      ): D1PreparedStatement {
        return new Proxy(stmt, {
          get(target, prop, receiver) {
            if (prop === 'bind') {
              return (...values: unknown[]) =>
                wrapStmt(target.bind(...values), sql);
            }
            if (
              prop === 'first' ||
              prop === 'all' ||
              prop === 'run' ||
              prop === 'raw'
            ) {
              return (...args: unknown[]) => {
                trace.singles.push(sql);
                return (target[prop] as (...a: unknown[]) => unknown)(...args);
              };
            }
            if (prop === '__rawStmt') return target;
            if (prop === '__sql') return sql;
            const val = Reflect.get(target, prop, receiver);
            return typeof val === 'function' ? val.bind(target) : val;
          },
        });
      }

      return new Proxy(rawDb, {
        get(target, prop, receiver) {
          if (prop === 'prepare') {
            return (sql: string) => wrapStmt(target.prepare(sql), sql);
          }
          if (prop === 'batch') {
            return <T = unknown>(
              statements: D1PreparedStatement[],
            ): Promise<D1Result<T>[]> => {
              const sqls: string[] = [];
              const rawStmts = statements.map((s) => {
                const wrapped = s as unknown as {
                  __rawStmt?: D1PreparedStatement;
                  __sql?: string;
                };
                sqls.push(wrapped.__sql ?? '');
                return wrapped.__rawStmt ?? s;
              });
              trace.batches.push(sqls);
              return target.batch<T>(rawStmts);
            };
          }
          const val = Reflect.get(target, prop, receiver);
          return typeof val === 'function' ? val.bind(target) : val;
        },
      });
    }

    // POST /api/topics/:tag/follow with uppercase variant resolves highest-posts canonical tag
    // and batches INSERT OR IGNORE + SELECT COUNT(*) in a single DB.batch call
    const postTrace: TraceRecord = { batches: [], singles: [] };
    const postEnv = {
      ...env,
      DB: createTracingD1(db, postTrace),
    } as AppEnv['Bindings'];
    const followRes = await app.request(
      `http://localhost/api/topics/${encodeURIComponent(batchTagCanonical.toUpperCase())}/follow`,
      { method: 'POST', headers: authHeaders(viewerToken) },
      postEnv,
    );
    assert.equal(followRes.status, 200);
    const followJson = (await followRes.json()) as {
      ok: boolean;
      tag: string;
      following: boolean;
      alreadyFollowing: boolean;
      postsCount: number;
      followedCount: number;
    };
    assert.equal(followJson.ok, true);
    assert.equal(followJson.tag, batchTagCanonical);
    assert.equal(followJson.following, true);
    assert.equal(followJson.alreadyFollowing, false);
    assert.equal(followJson.postsCount, 15);
    assert.ok(followJson.followedCount >= 1);

    const writeCountBatch = postTrace.batches.find(
      (sqls) =>
        sqls.some((s) =>
          s.includes('INSERT OR IGNORE INTO user_followed_tags'),
        ) &&
        sqls.some((s) =>
          s.includes('SELECT COUNT(*) AS total FROM user_followed_tags'),
        ),
    );
    assert.ok(
      writeCountBatch,
      `Expected INSERT OR IGNORE and SELECT COUNT(*) in a single DB.batch, got batches=${JSON.stringify(postTrace.batches)}`,
    );
    assert.equal(
      postTrace.singles.some(
        (s) =>
          s.includes('INSERT OR IGNORE INTO user_followed_tags') ||
          s.includes('SELECT COUNT(*) AS total FROM user_followed_tags'),
      ),
      false,
      'POST follow must not issue standalone serial INSERT or COUNT(*) calls',
    );

    // DELETE /api/topics/:tag/follow batches DELETE + SELECT COUNT(*) in a single DB.batch call
    const deleteTrace: TraceRecord = { batches: [], singles: [] };
    const deleteEnv = {
      ...env,
      DB: createTracingD1(db, deleteTrace),
    } as AppEnv['Bindings'];
    const unfollowRes = await app.request(
      `http://localhost/api/topics/${encodeURIComponent(batchTagCanonical.toLowerCase())}/follow`,
      { method: 'DELETE', headers: authHeaders(viewerToken) },
      deleteEnv,
    );
    assert.equal(unfollowRes.status, 200);
    const unfollowJson = (await unfollowRes.json()) as {
      ok: boolean;
      following: boolean;
      followedCount: number;
    };
    assert.equal(unfollowJson.ok, true);
    assert.equal(unfollowJson.following, false);
    assert.equal(unfollowJson.followedCount, followJson.followedCount - 1);

    const deleteCountBatch = deleteTrace.batches.find(
      (sqls) =>
        sqls.some((s) => s.includes('DELETE FROM user_followed_tags')) &&
        sqls.some((s) =>
          s.includes('SELECT COUNT(*) AS total FROM user_followed_tags'),
        ),
    );
    assert.ok(
      deleteCountBatch,
      `Expected DELETE and SELECT COUNT(*) in a single DB.batch, got batches=${JSON.stringify(deleteTrace.batches)}`,
    );
    assert.equal(
      deleteTrace.singles.some(
        (s) =>
          s.includes('DELETE FROM user_followed_tags') ||
          s.includes('SELECT COUNT(*) AS total FROM user_followed_tags'),
      ),
      false,
      'DELETE follow must not issue standalone serial DELETE or COUNT(*) calls',
    );
  });

  it('GET /api/topics/:tag/related returns ranked indexable co-occurring topics, excludes private/deactivated posts and orphan tags, and sets public cache headers', async () => {
    invalidatePublicApiCache('topics:related');

    const rootTag = `RelRoot_${suffix}`;
    const strongCoTag = `RelStrong_${suffix}`;
    const weakCoTag = `RelWeak_${suffix}`;
    const thinNonPillarCoTag = `RelThinNonPillar_${suffix}`;
    const orphanCoTag = `RelOrphan_${suffix}`;
    const privateCoTag = `RelPrivate_${suffix}`;
    const deactCoTag = `RelDeact_${suffix}`;
    createdTags.push(
      rootTag,
      strongCoTag,
      weakCoTag,
      thinNonPillarCoTag,
      orphanCoTag,
      privateCoTag,
      deactCoTag,
    );

    const t1 = '2026-12-24T01:00:00.000Z';
    const t2 = '2026-12-24T02:00:00.000Z';
    const t3 = '2026-12-24T03:00:00.000Z';
    const t4 = '2026-12-24T04:00:00.000Z';
    const t5 = '2026-12-24T05:00:00.000Z';

    // 2 public posts with rootTag + strongCoTag (co-occurrence = 2)
    await seedPost({
      id: `rel_p1_${suffix}`,
      authorId: topicAuthorId,
      content: 'Co-occurrence post 1',
      tags: [rootTag, strongCoTag, weakCoTag, thinNonPillarCoTag, orphanCoTag],
      createdAt: t1,
    });
    await seedPost({
      id: `rel_p2_${suffix}`,
      authorId: topicAuthorId,
      content: 'Co-occurrence post 2',
      tags: [rootTag, strongCoTag, thinNonPillarCoTag],
      createdAt: t2,
    });
    // Extra public posts so strongCoTag & weakCoTag reach posts_count >= 5 (indexable non-pillar),
    // while thinNonPillarCoTag stays at 3 (< 5, excluded) and orphanCoTag stays at 1 (excluded)
    for (let i = 1; i <= 4; i += 1) {
      await seedPost({
        id: `rel_extra_${i}_${suffix}`,
        authorId: topicAuthorId,
        content: `Extra post ${i} for non-pillar threshold`,
        tags: i <= 3 ? [strongCoTag, weakCoTag] : [weakCoTag],
        createdAt: t3,
      });
    }
    await seedPost({
      id: `rel_thin_extra_${suffix}`,
      authorId: topicAuthorId,
      content: 'Extra post for thin non-pillar tag (reaches 3 < 5)',
      tags: [thinNonPillarCoTag],
      createdAt: t3,
    });
    // Unlisted post with rootTag + privateCoTag (must NOT leak into related topics)
    await seedPost({
      id: `rel_p4_${suffix}`,
      authorId: topicAuthorId,
      content: 'Unlisted post',
      tags: [rootTag, privateCoTag],
      visibility: 'unlisted',
      createdAt: t4,
    });
    await seedPost({
      id: `rel_p4b_${suffix}`,
      authorId: topicAuthorId,
      content: 'Public post for privateCoTag',
      tags: [privateCoTag],
      createdAt: t4,
    });
    // Deactivated author post with rootTag + deactCoTag (must NOT leak)
    await seedPost({
      id: `rel_p5_${suffix}`,
      authorId: deactivatedAuthorId,
      content: 'Deactivated author post',
      tags: [rootTag, deactCoTag],
      createdAt: t5,
    });
    await seedPost({
      id: `rel_p5b_${suffix}`,
      authorId: topicAuthorId,
      content: 'Active post for deactCoTag',
      tags: [deactCoTag],
      createdAt: t5,
    });

    // Public unauthenticated request succeeds with edge cache headers
    const res = await app.request(
      `http://localhost/api/topics/${encodeURIComponent(rootTag)}/related?limit=6`,
      { method: 'GET' },
      env,
    );
    assert.equal(res.status, 200);
    const cacheControl = res.headers.get('Cache-Control') ?? '';
    assert.ok(cacheControl.includes('public'));
    assert.ok(cacheControl.includes('s-maxage='));

    const body = (await res.json()) as {
      tag: string;
      topics: Array<{
        tag: string;
        coOccurrenceCount: number;
        postsCount: number;
        heatScore: number;
      }>;
    };
    assert.equal(body.tag, rootTag);
    assert.deepEqual(
      body.topics.map((t) => t.tag),
      [strongCoTag, weakCoTag],
    );
    assert.equal(body.topics[0].coOccurrenceCount, 2);
    assert.equal(body.topics[1].coOccurrenceCount, 1);

    // Invalid tag & invalid limit return 400
    const badTagRes = await app.request(
      'http://localhost/api/topics/bad%20tag/related',
      { method: 'GET' },
      env,
    );
    assert.equal(badTagRes.status, 400);

    const badLimitRes = await app.request(
      `http://localhost/api/topics/${encodeURIComponent(rootTag)}/related?limit=99`,
      { method: 'GET' },
      env,
    );
    assert.equal(badLimitRes.status, 400);

    // Alias input resolves to canonical tag
    const aliasRes = await app.request(
      `http://localhost/api/topics/${encodeURIComponent('AI智能体')}/related`,
      { method: 'GET' },
      env,
    );
    assert.equal(aliasRes.status, 200);
    const aliasBody = (await aliasRes.json()) as {
      tag: string;
      topics: unknown[];
    };
    assert.equal(aliasBody.tag, 'AIAgent');
    assert.ok(Array.isArray(aliasBody.topics));
  });
});
