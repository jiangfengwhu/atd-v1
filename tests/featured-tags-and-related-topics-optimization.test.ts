import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { buildDeleteUserAccountStatements } from '../src/lib/account-security';
import {
  buildDeletePostsTagsStatements,
  buildInsertPostTagsStatements,
  buildSyncPostTagsStatements,
} from '../src/lib/post-tags';
import { invalidatePublicApiCache } from '../src/lib/public-api-cache';
import {
  buildRelatedTopicsStatement,
  RELATED_TOPICS_RECENT_POST_WINDOW,
  RELATED_TOPICS_SQL,
  type RelatedTopicRow,
} from '../src/lib/topics';
import { topicRoutes } from '../src/routes/topics';
import {
  buildUserFeaturedTagsQuery,
  buildUserFeaturedTagsStatement,
  USER_CANONICAL_TAG_SQL,
  USER_FEATURED_TAG_SUGGESTIONS_SQL,
  userRoutes,
} from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/users', userRoutes);
app.route('/api/topics', topicRoutes);

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(input),
  );
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function getQueryPlan(
  db: D1Database,
  sql: string,
  params: unknown[] = [],
): Promise<string[]> {
  const res = await db
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .bind(...params)
    .all<{ detail: string }>();
  return (res.results ?? []).map((r) => String(r.detail));
}

interface FeaturedTagRow {
  tag: string;
  position: number;
  created_at: string;
  posts_count: number;
}

interface ProfileResponse {
  user: {
    id: string;
    featuredTags: Array<{
      tag: string;
      postsCount: number;
      position: number;
      createdAt: string;
    }>;
  };
}

describe('Featured tags single-pass aggregation & related topics recent window CTE optimization', () => {
  let disposeProxy: (() => Promise<void>) | null = null;
  let db: D1Database;

  const prefix = `ft_rt_opt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  // Users for 5-perspective featured tags test
  const creatorId = `${prefix}_creator`;
  const followerId = `${prefix}_follower`;
  const mentionedId = `${prefix}_mentioned`;
  const nonFollowerId = `${prefix}_nonfollower`;
  const deactivatedId = `${prefix}_deactivated`;
  const allUsers = [
    creatorId,
    followerId,
    mentionedId,
    nonFollowerId,
    deactivatedId,
  ];

  const tokCreator = `${prefix}_tok_creator_1234567890`;
  const tokFollower = `${prefix}_tok_follower_1234567890`;
  const tokMentioned = `${prefix}_tok_mentioned_1234567890`;
  const tokNonFollower = `${prefix}_tok_nonfollower_1234567890`;

  // Posts for featured tags test
  const pPublic1 = `${prefix}_p_pub1`;
  const pUnlisted1 = `${prefix}_p_unlisted1`;
  const pFollowersPlain = `${prefix}_p_fol_plain`;
  const pFollowersMention = `${prefix}_p_fol_mention`;

  // Tags for featured tags test (keep within MAX_HASHTAG_LENGTH)
  const tagSuffix = Math.random().toString(36).slice(2, 7);
  const ftTagAlpha = `FtA_${tagSuffix}`;
  const ftTagBeta = `FtB_${tagSuffix}`;
  const ftTagZero = `FtZ_${tagSuffix}`;
  const ftTagExtra = `FtX_${tagSuffix}`;

  // Tags & posts for related topics test
  const rtHotRoot = `RtH_${tagSuffix}`;
  const rtOldTag = `RtO_${tagSuffix}`;
  const rtNewTag = `RtN_${tagSuffix}`;
  const rtTieLowHeat = `RtL_${tagSuffix}`;
  const rtTieHighHeat = `RtT_${tagSuffix}`;
  const rtLowCount = `RtC_${tagSuffix}`;
  const rtDeactOnly = `RtD_${tagSuffix}`;
  const rtUnlistedOnly = `RtU_${tagSuffix}`;
  const rtColdRoot = `RtCR_${tagSuffix}`;
  const rtColdCo = `RtCC_${tagSuffix}`;

  const createdPostIds: string[] = [];
  const createdTopicStatsTags: string[] = [];

  async function seedPost(opts: {
    id: string;
    authorId: string;
    content: string;
    tags: string[];
    visibility?: 'public' | 'unlisted' | 'followers';
    createdAt: string;
  }) {
    createdPostIds.push(opts.id);
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', ?, ?, ?, ?)`,
      )
      .bind(
        opts.id,
        opts.authorId,
        opts.content,
        JSON.stringify(opts.tags),
        opts.visibility ?? 'public',
        opts.createdAt,
        opts.createdAt,
      )
      .run();

    const visibility = opts.visibility ?? 'public';
    const publicUnlistedDelta =
      visibility === 'public' || visibility === 'unlisted' ? 1 : 0;
    for (const tag of opts.tags) {
      await db
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(opts.id, tag, opts.createdAt)
        .run();
      await db
        .prepare(
          `INSERT INTO user_tag_stats (author_id, tag, public_unlisted_posts_count, total_posts_count, last_used_at)
           VALUES (?, ?, ?, 1, ?)
           ON CONFLICT(author_id, tag) DO UPDATE SET
             public_unlisted_posts_count = user_tag_stats.public_unlisted_posts_count + excluded.public_unlisted_posts_count,
             total_posts_count = user_tag_stats.total_posts_count + 1,
             last_used_at = MAX(user_tag_stats.last_used_at, excluded.last_used_at)`,
        )
        .bind(opts.authorId, tag, publicUnlistedDelta, opts.createdAt)
        .run();
    }
  }

  async function seedTopicStat(
    tag: string,
    postsCount: number,
    heatScore: number,
    updatedAt: string,
  ) {
    createdTopicStatsTags.push(tag);
    await db
      .prepare(
        `INSERT OR REPLACE INTO topic_stats (tag, posts_count, heat_score, updated_at)
         VALUES (?, ?, ?, ?)`,
      )
      .bind(tag, postsCount, heatScore, updatedAt)
      .run();
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve('wrangler.toml'),
      persist: { path: path.resolve('.wrangler/state/v3') },
    });
    disposeProxy = proxy.dispose;
    db = proxy.env.DB;

    const nowIso = new Date().toISOString();
    const futureIso = new Date(Date.now() + 3600_000).toISOString();

    for (const [id, nick, status] of [
      [creatorId, '精选创作者', 'active'],
      [followerId, '已关注访客', 'active'],
      [mentionedId, '被提及访客', 'active'],
      [nonFollowerId, '普通登录访客', 'active'],
      [deactivatedId, '停用作者', 'deactivated'],
    ] as const) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, is_private, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        )
        .bind(
          id,
          `${id}@example.com`,
          nick,
          nick.toLowerCase(),
          id,
          status,
          nowIso,
          nowIso,
        )
        .run();
      await db
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
           VALUES (?, '', '', ?)`,
        )
        .bind(id, nowIso)
        .run();
    }

    for (const [token, uid] of [
      [tokCreator, creatorId],
      [tokFollower, followerId],
      [tokMentioned, mentionedId],
      [tokNonFollower, nonFollowerId],
    ] as const) {
      const hash = await sha256Hex(token);
      await db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, last_active_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(hash, uid, futureIso, nowIso, nowIso)
        .run();
    }

    // followerId follows creatorId
    await db
      .prepare(
        `INSERT INTO user_follows (follower_id, following_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(followerId, creatorId, nowIso)
      .run();

    // Creator's 3 featured tags (with deliberate position order and a 0-post tag)
    for (const [tag, pos, createdAt] of [
      [ftTagZero, 0, '2026-12-20T00:00:00.000Z'],
      [ftTagAlpha, 1, '2026-12-20T01:00:00.000Z'],
      [ftTagBeta, 2, '2026-12-20T02:00:00.000Z'],
    ] as const) {
      await db
        .prepare(
          `INSERT INTO user_featured_tags (user_id, tag, position, created_at)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(creatorId, tag, pos, createdAt)
        .run();
    }

    // Creator's posts across visibility levels
    await seedPost({
      id: pPublic1,
      authorId: creatorId,
      content: 'Public post with Alpha and Beta',
      tags: [ftTagAlpha, ftTagBeta, ftTagExtra],
      visibility: 'public',
      createdAt: '2026-12-21T01:00:00.000Z',
    });
    await seedPost({
      id: pUnlisted1,
      authorId: creatorId,
      content: 'Unlisted post with Alpha',
      tags: [ftTagAlpha],
      visibility: 'unlisted',
      createdAt: '2026-12-21T02:00:00.000Z',
    });
    await seedPost({
      id: pFollowersPlain,
      authorId: creatorId,
      content: 'Followers-only post with Alpha and Beta',
      tags: [ftTagAlpha, ftTagBeta],
      visibility: 'followers',
      createdAt: '2026-12-21T03:00:00.000Z',
    });
    await seedPost({
      id: pFollowersMention,
      authorId: creatorId,
      content: 'Followers-only post mentioning mentionedId with Beta',
      tags: [ftTagBeta],
      visibility: 'followers',
      createdAt: '2026-12-21T04:00:00.000Z',
    });

    // Mention mentionedId on pFollowersMention
    await db
      .prepare(
        `INSERT INTO post_mentions (post_id, mentioned_user_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(pFollowersMention, mentionedId, '2026-12-21T04:00:00.000Z')
      .run();

    // Seed related topics data:
    // Older posts (outside a 3-post window) co-occur with rtOldTag 3 times
    for (let i = 1; i <= 3; i++) {
      await seedPost({
        id: `${prefix}_rt_old_${i}`,
        authorId: creatorId,
        content: `Old hot root post ${i}`,
        tags: [rtHotRoot, rtOldTag],
        visibility: 'public',
        createdAt: `2026-12-10T0${i}:00:00.000Z`,
      });
    }

    // Recent 3 public active posts (inside a 3-post window)
    await seedPost({
      id: `${prefix}_rt_new_1`,
      authorId: creatorId,
      content: 'Recent hot root post 1',
      tags: [rtHotRoot, rtHotRoot.toLowerCase(), rtNewTag, rtLowCount],
      visibility: 'public',
      createdAt: '2026-12-25T01:00:00.000Z',
    });
    await seedPost({
      id: `${prefix}_rt_new_2`,
      authorId: creatorId,
      content: 'Recent hot root post 2',
      tags: [rtHotRoot, rtNewTag, rtTieLowHeat],
      visibility: 'public',
      createdAt: '2026-12-25T02:00:00.000Z',
    });
    await seedPost({
      id: `${prefix}_rt_new_3`,
      authorId: creatorId,
      content: 'Recent hot root post 3',
      tags: [rtHotRoot, rtTieHighHeat],
      visibility: 'public',
      createdAt: '2026-12-25T03:00:00.000Z',
    });

    // Even newer posts that must be ignored: deactivated author & unlisted post
    await seedPost({
      id: `${prefix}_rt_deact`,
      authorId: deactivatedId,
      content: 'Deactivated author post',
      tags: [rtHotRoot, rtDeactOnly],
      visibility: 'public',
      createdAt: '2026-12-25T04:00:00.000Z',
    });
    await seedPost({
      id: `${prefix}_rt_unlisted`,
      authorId: creatorId,
      content: 'Unlisted post',
      tags: [rtHotRoot, rtUnlistedOnly],
      visibility: 'unlisted',
      createdAt: '2026-12-25T05:00:00.000Z',
    });

    // Cold topic with 1 post
    await seedPost({
      id: `${prefix}_rt_cold_1`,
      authorId: creatorId,
      content: 'Cold topic post',
      tags: [rtColdRoot, rtColdCo],
      visibility: 'public',
      createdAt: '2026-12-25T06:00:00.000Z',
    });

    // Seed topic_stats
    await seedTopicStat(rtHotRoot, 10, 100, nowIso);
    await seedTopicStat(rtHotRoot.toLowerCase(), 10, 100, nowIso);
    await seedTopicStat(rtOldTag, 5, 50, nowIso);
    await seedTopicStat(rtNewTag, 5, 60, nowIso);
    await seedTopicStat(rtTieLowHeat, 5, 40, nowIso);
    await seedTopicStat(rtTieHighHeat, 5, 90, nowIso);
    await seedTopicStat(rtLowCount, 1, 999, nowIso);
    await seedTopicStat(rtDeactOnly, 5, 80, nowIso);
    await seedTopicStat(rtUnlistedOnly, 5, 80, nowIso);
    await seedTopicStat(rtColdRoot, 2, 20, nowIso);
    await seedTopicStat(rtColdCo, 3, 30, nowIso);
  });

  after(async () => {
    try {
      for (const pid of createdPostIds) {
        await db
          .prepare('DELETE FROM post_mentions WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM post_tags WHERE post_id = ?')
          .bind(pid)
          .run();
        await db.prepare('DELETE FROM posts WHERE id = ?').bind(pid).run();
      }
      for (const tag of createdTopicStatsTags) {
        await db
          .prepare('DELETE FROM topic_stats WHERE tag = ?')
          .bind(tag)
          .run();
      }
      for (const uid of allUsers) {
        await db
          .prepare('DELETE FROM user_featured_tags WHERE user_id = ?')
          .bind(uid)
          .run();
        await db
          .prepare('DELETE FROM user_tag_stats WHERE author_id = ?')
          .bind(uid)
          .run();
        await db
          .prepare(
            'DELETE FROM user_follows WHERE follower_id = ? OR following_id = ?',
          )
          .bind(uid, uid)
          .run();
        await db
          .prepare('DELETE FROM sessions WHERE user_id = ?')
          .bind(uid)
          .run();
        await db
          .prepare('DELETE FROM user_profiles WHERE user_id = ?')
          .bind(uid)
          .run();
        await db.prepare('DELETE FROM users WHERE id = ?').bind(uid).run();
      }
    } finally {
      if (disposeProxy) {
        await disposeProxy();
      }
    }
  });

  it('matches legacy featured tags counts and ordering across all 5 viewer perspectives (anon, non-follower, follower, mentioned, self)', async () => {
    async function runLegacyQuery(viewerId: string | null) {
      const visClause = viewerId
        ? `(p.visibility IN ('public', 'unlisted') OR p.author_id = ? OR EXISTS (SELECT 1 FROM user_follows uf_vis WHERE uf_vis.follower_id = ? AND uf_vis.following_id = p.author_id) OR EXISTS (SELECT 1 FROM post_mentions pm_vis WHERE pm_vis.post_id = p.id AND pm_vis.mentioned_user_id = ?))`
        : `p.visibility IN ('public', 'unlisted')`;
      const params = viewerId
        ? [viewerId, viewerId, viewerId, creatorId]
        : [creatorId];
      const res = await db
        .prepare(
          `SELECT uft.tag,
                  uft.position,
                  uft.created_at,
                  (
                    SELECT COUNT(DISTINCT p.id)
                    FROM post_tags pt
                    JOIN posts p ON p.id = pt.post_id
                    WHERE p.author_id = uft.user_id
                      AND pt.tag = uft.tag
                      AND ${visClause}
                  ) AS posts_count
           FROM user_featured_tags uft
           WHERE uft.user_id = ?
           ORDER BY uft.position ASC, uft.created_at ASC, uft.tag ASC`,
        )
        .bind(...params)
        .all<FeaturedTagRow>();
      return res.results ?? [];
    }

    const scenarios: Array<{
      name: string;
      viewerId: string | null;
      cookie?: string;
      options?: { isSelf?: boolean; isFollowing?: boolean };
      expected: Array<[string, number]>;
    }> = [
      {
        name: 'anonymous visitor',
        viewerId: null,
        expected: [
          [ftTagZero, 0],
          [ftTagAlpha, 2], // public + unlisted
          [ftTagBeta, 1], // public only
        ],
      },
      {
        name: 'logged-in non-follower',
        viewerId: nonFollowerId,
        cookie: `session_token=${tokNonFollower}`,
        expected: [
          [ftTagZero, 0],
          [ftTagAlpha, 2],
          [ftTagBeta, 1],
        ],
      },
      {
        name: 'logged-in non-follower with explicit isFollowing=false',
        viewerId: nonFollowerId,
        options: { isFollowing: false },
        expected: [
          [ftTagZero, 0],
          [ftTagAlpha, 2],
          [ftTagBeta, 1],
        ],
      },
      {
        name: 'approved follower',
        viewerId: followerId,
        cookie: `session_token=${tokFollower}`,
        expected: [
          [ftTagZero, 0],
          [ftTagAlpha, 3], // public + unlisted + followers_plain
          [ftTagBeta, 3], // public + followers_plain + followers_mention
        ],
      },
      {
        name: 'approved follower with explicit isFollowing=true',
        viewerId: followerId,
        options: { isFollowing: true },
        expected: [
          [ftTagZero, 0],
          [ftTagAlpha, 3],
          [ftTagBeta, 3],
        ],
      },
      {
        name: 'mentioned non-follower',
        viewerId: mentionedId,
        cookie: `session_token=${tokMentioned}`,
        expected: [
          [ftTagZero, 0],
          [ftTagAlpha, 2], // not mentioned on pFollowersPlain
          [ftTagBeta, 2], // public + pFollowersMention
        ],
      },
      {
        name: 'author self',
        viewerId: creatorId,
        cookie: `session_token=${tokCreator}`,
        options: { isSelf: true },
        expected: [
          [ftTagZero, 0],
          [ftTagAlpha, 3],
          [ftTagBeta, 3],
        ],
      },
    ];

    for (const s of scenarios) {
      const legacyRows = await runLegacyQuery(s.viewerId);
      const newRes = await buildUserFeaturedTagsStatement(
        db,
        creatorId,
        s.viewerId,
        s.options,
      ).all<FeaturedTagRow>();
      const newRows = newRes.results ?? [];

      assert.deepEqual(
        newRows,
        legacyRows,
        `Statement rows should match legacy query for ${s.name}`,
      );
      assert.deepEqual(
        newRows.map((r) => [r.tag, Number(r.posts_count)]),
        s.expected,
        `Counts and ordering mismatch for ${s.name}`,
      );

      // Also verify HTTP GET /api/users/:id response contract
      if (s.cookie !== undefined || s.viewerId === null) {
        const res = await app.request(
          `/api/users/${creatorId}`,
          s.cookie ? { headers: { Cookie: s.cookie } } : {},
          { DB: db },
        );
        assert.equal(res.status, 200);
        const data = (await res.json()) as ProfileResponse;
        assert.deepEqual(
          data.user.featuredTags.map((t) => [t.tag, t.postsCount]),
          s.expected,
          `GET /api/users/:id featuredTags mismatch for ${s.name}`,
        );
      }
    }

    // Verify GET /api/users/me/featured-tags for author self
    const meRes = await app.request(
      '/api/users/me/featured-tags',
      { headers: { Cookie: `session_token=${tokCreator}` } },
      { DB: db },
    );
    assert.equal(meRes.status, 200);
    const meData = (await meRes.json()) as {
      featuredTags: Array<{ tag: string; postsCount: number }>;
    };
    assert.deepEqual(
      meData.featuredTags.map((t) => [t.tag, t.postsCount]),
      [
        [ftTagZero, 0],
        [ftTagAlpha, 3],
        [ftTagBeta, 3],
      ],
    );
  });

  it('caps RELATED_TOPICS_SQL by recent public active post window and preserves filtering, case-insensitive exclusion, threshold, and tie-break ordering', async () => {
    assert.equal(RELATED_TOPICS_RECENT_POST_WINDOW, 500);

    // Window = 3 -> only the 3 newest public active posts (rt_new_1..3) are included;
    // older posts (rt_old_1..3), deactivated author post, unlisted post, case-variant self tag,
    // and below-threshold rtLowCount (posts_count=1 < 2) are all excluded.
    const windowedRes = await buildRelatedTopicsStatement(
      db,
      rtHotRoot,
      2,
      8,
      3,
    ).all<RelatedTopicRow>();
    const windowedRows = windowedRes.results ?? [];
    assert.deepEqual(
      windowedRows.map((r) => [r.tag, Number(r.co_occurrence_count)]),
      [
        [rtNewTag, 2],
        [rtTieHighHeat, 1], // same co_occurrence=1, posts_count=5, higher heat_score=90 beats 40
        [rtTieLowHeat, 1],
      ],
    );

    // With default window (500), all 6 public active posts are inside window so rtOldTag (count=3) ranks first
    const fullRes = await buildRelatedTopicsStatement(
      db,
      rtHotRoot,
      2,
      8,
    ).all<RelatedTopicRow>();
    const fullRows = fullRes.results ?? [];
    assert.deepEqual(
      fullRows.map((r) => [r.tag, Number(r.co_occurrence_count)]),
      [
        [rtOldTag, 3],
        [rtNewTag, 2],
        [rtTieHighHeat, 1],
        [rtTieLowHeat, 1],
      ],
    );

    // Cold topic returns co-occurring tag accurately
    const coldRes = await buildRelatedTopicsStatement(
      db,
      rtColdRoot,
      2,
      8,
    ).all<RelatedTopicRow>();
    assert.deepEqual(
      (coldRes.results ?? []).map((r) => [
        r.tag,
        Number(r.co_occurrence_count),
      ]),
      [[rtColdCo, 1]],
    );

    // Verify HTTP endpoint GET /api/topics/:tag/related contract & cache headers
    invalidatePublicApiCache('topics:related');
    const apiRes = await app.request(
      `http://localhost/api/topics/${encodeURIComponent(rtHotRoot)}/related?limit=4`,
      { method: 'GET' },
      { DB: db },
    );
    assert.equal(apiRes.status, 200);
    assert.ok((apiRes.headers.get('Cache-Control') ?? '').includes('public'));
    const apiBody = (await apiRes.json()) as {
      tag: string;
      topics: Array<{ tag: string; coOccurrenceCount: number }>;
    };
    assert.equal(apiBody.tag, rtHotRoot);
    assert.deepEqual(
      apiBody.topics.map((t) => [t.tag, t.coOccurrenceCount]),
      [
        [rtOldTag, 3],
        [rtNewTag, 2],
        [rtTieHighHeat, 1],
        [rtTieLowHeat, 1],
      ],
    );
  });

  it('EXPLAIN QUERY PLAN reads user_tag_stats directly without MATERIALIZE, TEMP B-TREE FOR GROUP BY, CORRELATED SCALAR SUBQUERY, or author posts scan', async () => {
    // 1. Featured tags query plans across all 5 viewer modes
    const modes: Array<{
      label: string;
      viewerId: string | null;
      options?: { isSelf?: boolean; isFollowing?: boolean };
      expectMentionsIndex?: boolean;
    }> = [
      {
        label: 'self',
        viewerId: creatorId,
        options: { isSelf: true },
      },
      {
        label: 'anonymous',
        viewerId: null,
      },
      {
        label: 'logged-in viewer (unknown follow)',
        viewerId: nonFollowerId,
        expectMentionsIndex: true,
      },
      {
        label: 'logged-in viewer (isFollowing=false)',
        viewerId: nonFollowerId,
        options: { isFollowing: false },
        expectMentionsIndex: true,
      },
      {
        label: 'logged-in viewer (isFollowing=true)',
        viewerId: followerId,
        options: { isFollowing: true },
      },
    ];

    for (const mode of modes) {
      const { sql, params } = buildUserFeaturedTagsQuery(
        creatorId,
        mode.viewerId,
        mode.options,
      );
      const plan = await getQueryPlan(db, sql, params);
      const joined = plan.join('\n');

      assert.equal(
        joined.includes('MATERIALIZE'),
        false,
        `Featured tags (${mode.label}) must not contain MATERIALIZE:\n${joined}`,
      );
      assert.equal(
        joined.includes('USE TEMP B-TREE FOR GROUP BY'),
        false,
        `Featured tags (${mode.label}) must not contain USE TEMP B-TREE FOR GROUP BY:\n${joined}`,
      );
      assert.equal(
        joined.includes('CORRELATED SCALAR SUBQUERY'),
        false,
        `Featured tags (${mode.label}) must not contain CORRELATED SCALAR SUBQUERY:\n${joined}`,
      );
      assert.equal(
        joined.includes('USE TEMP B-TREE FOR count(DISTINCT)'),
        false,
        `Featured tags (${mode.label}) must not contain USE TEMP B-TREE FOR count(DISTINCT):\n${joined}`,
      );
      assert.equal(
        joined.includes('idx_posts_author_visibility_created_at'),
        false,
        `Featured tags (${mode.label}) must not scan author posts:\n${joined}`,
      );
      assert.ok(
        joined.includes('idx_user_featured_tags_user_order'),
        `Featured tags (${mode.label}) should preserve outer ordering via idx_user_featured_tags_user_order:\n${joined}`,
      );
      assert.ok(
        joined.includes('user_tag_stats'),
        `Featured tags (${mode.label}) should read from user_tag_stats:\n${joined}`,
      );
      if (mode.expectMentionsIndex) {
        assert.ok(
          joined.includes('idx_post_mentions_user_created'),
          `Featured tags (${mode.label}) should use idx_post_mentions_user_created for targeted mention delta:\n${joined}`,
        );
      }
    }

    // 2. Featured tag suggestions query plan hits idx_user_tag_stats_author_rank without scanning posts
    const suggPlan = await getQueryPlan(db, USER_FEATURED_TAG_SUGGESTIONS_SQL, [
      creatorId,
      12,
    ]);
    const suggJoined = suggPlan.join('\n');
    assert.ok(
      suggJoined.includes('idx_user_tag_stats_author_rank'),
      `Suggestions query must hit idx_user_tag_stats_author_rank:\n${suggJoined}`,
    );
    assert.ok(
      suggJoined.includes('idx_user_featured_tags_user_tag_lower'),
      `Suggestions query must exclude featured tags via idx_user_featured_tags_user_tag_lower:\n${suggJoined}`,
    );
    assert.equal(
      /\b(?:SEARCH|SCAN)\s+posts\b/i.test(suggJoined) ||
        /\b(?:SEARCH|SCAN)\s+p\b/.test(suggJoined),
      false,
      `Suggestions query must not scan posts table:\n${suggJoined}`,
    );

    // 3. Canonical tag lookup hits idx_user_tag_stats_author_lower_tag without scanning posts
    const canonicalPlan = await getQueryPlan(db, USER_CANONICAL_TAG_SQL, [
      creatorId,
      ftTagAlpha.toLowerCase(),
    ]);
    const canonicalJoined = canonicalPlan.join('\n');
    assert.ok(
      canonicalJoined.includes('idx_user_tag_stats_author_lower_tag'),
      `Canonical tag query must hit idx_user_tag_stats_author_lower_tag:\n${canonicalJoined}`,
    );
    assert.equal(
      /\b(?:SEARCH|SCAN)\s+posts\b/i.test(canonicalJoined) ||
        /\b(?:SEARCH|SCAN)\s+p\b/.test(canonicalJoined),
      false,
      `Canonical tag query must not scan posts table:\n${canonicalJoined}`,
    );

    // 4. Related topics query plan
    const rtPlan = await getQueryPlan(db, RELATED_TOPICS_SQL, [
      rtHotRoot,
      RELATED_TOPICS_RECENT_POST_WINDOW,
      rtHotRoot,
      rtHotRoot,
      2,
      8,
    ]);
    const rtJoined = rtPlan.join('\n');

    assert.ok(
      rtJoined.includes('CO-ROUTINE recent_topic_posts') ||
        rtJoined.includes('MATERIALIZE recent_topic_posts'),
      `RELATED_TOPICS_SQL must evaluate recent_topic_posts CTE:\n${rtJoined}`,
    );
    assert.ok(
      rtJoined.includes('idx_post_tags_tag_created'),
      `RELATED_TOPICS_SQL must scan pt1 via idx_post_tags_tag_created:\n${rtJoined}`,
    );
    assert.equal(
      rtJoined.includes('USE TEMP B-TREE FOR count(DISTINCT)'),
      false,
      `RELATED_TOPICS_SQL must not contain USE TEMP B-TREE FOR count(DISTINCT):\n${rtJoined}`,
    );
  });

  it('maintains user_tag_stats accurately across create, edit tags, visibility transitions, delete, mentions, and account deletion', async () => {
    const lcAuthor = `${prefix}_lc_author`;
    const lcViewer = `${prefix}_lc_viewer`;
    const tag1 = `Lc1_${tagSuffix}`;
    const tag2 = `Lc2_${tagSuffix}`;
    const tag3 = `Lc3_${tagSuffix}`;
    const p1 = `${prefix}_lc_p1`;
    const p2 = `${prefix}_lc_p2`;
    const t1 = '2026-12-22T01:00:00.000Z';
    const t2 = '2026-12-22T02:00:00.000Z';
    const t3 = '2026-12-22T03:00:00.000Z';

    const runLegacyCounts = async (viewerId: string | null) => {
      const visClause = viewerId
        ? `(p.visibility IN ('public', 'unlisted') OR p.author_id = ? OR EXISTS (SELECT 1 FROM user_follows uf WHERE uf.follower_id = ? AND uf.following_id = p.author_id) OR EXISTS (SELECT 1 FROM post_mentions pm WHERE pm.post_id = p.id AND pm.mentioned_user_id = ?))`
        : `p.visibility IN ('public', 'unlisted')`;
      const params = viewerId
        ? [viewerId, viewerId, viewerId, lcAuthor]
        : [lcAuthor];
      const res = await db
        .prepare(
          `SELECT uft.tag,
                  (
                    SELECT COUNT(DISTINCT p.id)
                    FROM post_tags pt
                    JOIN posts p ON p.id = pt.post_id
                    WHERE p.author_id = uft.user_id
                      AND pt.tag = uft.tag
                      AND ${visClause}
                  ) AS posts_count
           FROM user_featured_tags uft
           WHERE uft.user_id = ?
           ORDER BY uft.position ASC, uft.created_at ASC, uft.tag ASC`,
        )
        .bind(...params)
        .all<{ tag: string; posts_count: number }>();
      return (res.results ?? []).map((r) => [r.tag, Number(r.posts_count)]);
    };

    const assertMatchesLegacy = async (step: string) => {
      for (const [label, viewerId, opts] of [
        ['self', lcAuthor, { isSelf: true }],
        ['anon', null, undefined],
        ['non-follower', lcViewer, { isFollowing: false }],
        ['unknown', lcViewer, undefined],
      ] as const) {
        const expected = await runLegacyCounts(viewerId);
        const actualRes = await buildUserFeaturedTagsStatement(
          db,
          lcAuthor,
          viewerId,
          opts,
        ).all<FeaturedTagRow>();
        const actual = (actualRes.results ?? []).map((r) => [
          r.tag,
          Number(r.posts_count),
        ]);
        assert.deepEqual(
          actual,
          expected,
          `Mismatch at step "${step}" for viewer "${label}"`,
        );
      }
    };

    try {
      for (const uid of [lcAuthor, lcViewer]) {
        await db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, is_private, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 'active', 0, ?, ?)`,
          )
          .bind(uid, `${uid}@example.com`, uid, uid, uid, t1, t1)
          .run();
        await db
          .prepare(
            `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
             VALUES (?, '', '', ?)`,
          )
          .bind(uid, t1)
          .run();
      }
      for (const [tag, pos] of [
        [tag1, 0],
        [tag2, 1],
        [tag3, 2],
      ] as const) {
        await db
          .prepare(
            `INSERT INTO user_featured_tags (user_id, tag, position, created_at)
             VALUES (?, ?, ?, ?)`,
          )
          .bind(lcAuthor, tag, pos, t1)
          .run();
      }

      // Step 1: Create public post p1 with [tag1, tag2] and followers post p2 with [tag2] mentioning lcViewer
      await db.batch([
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, created_at, updated_at)
             VALUES (?, ?, 'p1', '', '[]', ?, 'public', ?, ?)`,
          )
          .bind(p1, lcAuthor, JSON.stringify([tag1, tag2]), t1, t1),
        ...buildInsertPostTagsStatements(db, p1, [tag1, tag2], t1, {
          visibility: 'public',
          authorId: lcAuthor,
        }),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, created_at, updated_at)
             VALUES (?, ?, 'p2', '', '[]', ?, 'followers', ?, ?)`,
          )
          .bind(p2, lcAuthor, JSON.stringify([tag2]), t2, t2),
        ...buildInsertPostTagsStatements(db, p2, [tag2], t2, {
          visibility: 'followers',
          authorId: lcAuthor,
        }),
        db
          .prepare(
            `INSERT INTO post_mentions (post_id, mentioned_user_id, created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(p2, lcViewer, t2),
      ]);
      await assertMatchesLegacy('after create');

      // Step 2: Edit p1 tags [tag1, tag2] -> [tag2, tag3] and visibility public -> unlisted
      await db.batch([
        db
          .prepare(
            `UPDATE posts SET tags_json = ?, visibility = 'unlisted', updated_at = ? WHERE id = ?`,
          )
          .bind(JSON.stringify([tag2, tag3]), t3, p1),
        ...buildSyncPostTagsStatements(
          db,
          p1,
          [tag1, tag2],
          [tag2, tag3],
          t1,
          t3,
          {
            previousVisibility: 'public',
            nextVisibility: 'unlisted',
            authorId: lcAuthor,
          },
        ),
      ]);
      await assertMatchesLegacy('after tag edit + public->unlisted');

      // tag1 should be pruned from user_tag_stats
      const prunedTag1 = await db
        .prepare(
          'SELECT total_posts_count FROM user_tag_stats WHERE author_id = ? AND tag = ?',
        )
        .bind(lcAuthor, tag1)
        .first<{ total_posts_count: number }>();
      assert.equal(prunedTag1, null);

      // Step 3: Transition p1 visibility unlisted -> followers (same tags [tag2, tag3])
      await db.batch([
        db
          .prepare(
            `UPDATE posts SET visibility = 'followers', updated_at = ? WHERE id = ?`,
          )
          .bind(t3, p1),
        ...buildSyncPostTagsStatements(
          db,
          p1,
          [tag2, tag3],
          [tag2, tag3],
          t1,
          t3,
          {
            previousVisibility: 'unlisted',
            nextVisibility: 'followers',
            authorId: lcAuthor,
          },
        ),
      ]);
      await assertMatchesLegacy('after unlisted->followers');

      // Step 4: Transition p2 visibility followers -> public (same tags [tag2])
      await db.batch([
        db
          .prepare(
            `UPDATE posts SET visibility = 'public', updated_at = ? WHERE id = ?`,
          )
          .bind(t3, p2),
        ...buildSyncPostTagsStatements(db, p2, [tag2], [tag2], t2, t3, {
          previousVisibility: 'followers',
          nextVisibility: 'public',
          authorId: lcAuthor,
        }),
      ]);
      await assertMatchesLegacy('after followers->public');

      // Step 5: Delete p1 via buildDeletePostsTagsStatements
      await db.batch([
        ...buildDeletePostsTagsStatements(db, [p1], t3),
        db.prepare('DELETE FROM posts WHERE id = ?').bind(p1),
      ]);
      await assertMatchesLegacy('after delete p1');

      const prunedTag3 = await db
        .prepare(
          'SELECT total_posts_count FROM user_tag_stats WHERE author_id = ? AND tag = ?',
        )
        .bind(lcAuthor, tag3)
        .first<{ total_posts_count: number }>();
      assert.equal(prunedTag3, null);

      // Step 6: Account deletion cleans up user_tag_stats
      await db.batch(
        buildDeleteUserAccountStatements(
          db,
          lcAuthor,
          `${lcAuthor}@example.com`,
          t3,
        ),
      );
      const remainingStats = await db
        .prepare(
          'SELECT COUNT(*) AS cnt FROM user_tag_stats WHERE author_id = ?',
        )
        .bind(lcAuthor)
        .first<{ cnt: number }>();
      assert.equal(Number(remainingStats?.cnt ?? 0), 0);
    } finally {
      await db.batch([
        db
          .prepare('DELETE FROM post_mentions WHERE post_id IN (?, ?)')
          .bind(p1, p2),
        db
          .prepare('DELETE FROM post_tags WHERE post_id IN (?, ?)')
          .bind(p1, p2),
        db.prepare('DELETE FROM posts WHERE id IN (?, ?)').bind(p1, p2),
        db
          .prepare('DELETE FROM user_tag_stats WHERE author_id IN (?, ?)')
          .bind(lcAuthor, lcViewer),
        db
          .prepare('DELETE FROM user_featured_tags WHERE user_id IN (?, ?)')
          .bind(lcAuthor, lcViewer),
        db
          .prepare('DELETE FROM topic_stats WHERE tag IN (?, ?, ?)')
          .bind(tag1, tag2, tag3),
        db
          .prepare('DELETE FROM user_profiles WHERE user_id IN (?, ?)')
          .bind(lcAuthor, lcViewer),
        db
          .prepare('DELETE FROM users WHERE id IN (?, ?)')
          .bind(lcAuthor, lcViewer),
      ]);
    }
  });

  it('migration 0117_user_tag_stats.sql is idempotent and outperforms legacy scan on 2000+ posts dataset', async () => {
    const migrationSql = fs.readFileSync(
      path.resolve(process.cwd(), 'migrations/0117_user_tag_stats.sql'),
      'utf8',
    );
    const sqliteModName = 'node:sqlite';
    const sqliteMod = (await import(sqliteModName)) as {
      DatabaseSync: new (
        filename: string,
      ) => {
        exec(sql: string): void;
        prepare(sql: string): {
          all(...args: unknown[]): Array<Record<string, unknown>>;
          run(...args: unknown[]): void;
        };
        close(): void;
      };
    };

    const memDb = new sqliteMod.DatabaseSync(':memory:');
    try {
      memDb.exec(`
        CREATE TABLE posts (
          id TEXT PRIMARY KEY,
          author_id TEXT NOT NULL,
          visibility TEXT NOT NULL DEFAULT 'public',
          created_at TEXT NOT NULL
        );
        CREATE INDEX idx_posts_author_visibility_created_at
          ON posts (author_id, visibility, created_at DESC);

        CREATE TABLE post_tags (
          post_id TEXT NOT NULL,
          tag TEXT NOT NULL,
          post_created_at TEXT NOT NULL,
          PRIMARY KEY (post_id, tag)
        );
        CREATE INDEX idx_post_tags_tag_created
          ON post_tags (tag, post_created_at DESC, post_id);

        CREATE TABLE user_featured_tags (
          user_id TEXT NOT NULL,
          tag TEXT NOT NULL,
          position INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          PRIMARY KEY (user_id, tag)
        );
        CREATE UNIQUE INDEX idx_user_featured_tags_user_tag_lower
          ON user_featured_tags (user_id, LOWER(tag));
        CREATE INDEX idx_user_featured_tags_user_order
          ON user_featured_tags (user_id, position ASC, created_at ASC, tag ASC);

        CREATE TABLE user_follows (
          follower_id TEXT NOT NULL,
          following_id TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (follower_id, following_id)
        );

        CREATE TABLE post_mentions (
          post_id TEXT NOT NULL,
          mentioned_user_id TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (post_id, mentioned_user_id)
        );
        CREATE INDEX idx_post_mentions_user_created
          ON post_mentions (mentioned_user_id, created_at DESC);
      `);

      const authorId = 'bench_creator';
      const viewerId = 'bench_viewer';
      const insPost = memDb.prepare(
        'INSERT INTO posts (id, author_id, visibility, created_at) VALUES (?, ?, ?, ?)',
      );
      const insTag = memDb.prepare(
        'INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
      );

      memDb.exec('BEGIN');
      const totalPosts = 2500;
      const tagsPool = Array.from({ length: 40 }, (_, i) => `Topic_${i}`);
      for (let i = 0; i < totalPosts; i++) {
        const pid = `p_${i}`;
        const vis =
          i % 5 === 0 ? 'followers' : i % 7 === 0 ? 'unlisted' : 'public';
        const ts = new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString();
        insPost.run(pid, authorId, vis, ts);
        insTag.run(pid, tagsPool[i % tagsPool.length], ts);
        insTag.run(pid, tagsPool[(i * 3 + 1) % tagsPool.length], ts);
      }
      // Mention viewerId on 2 followers-only posts
      memDb
        .prepare(
          'INSERT INTO post_mentions (post_id, mentioned_user_id, created_at) VALUES (?, ?, ?)',
        )
        .run('p_0', viewerId, '2026-01-01T00:00:00.000Z');
      memDb
        .prepare(
          'INSERT INTO post_mentions (post_id, mentioned_user_id, created_at) VALUES (?, ?, ?)',
        )
        .run('p_5', viewerId, '2026-01-01T00:00:05.000Z');

      for (let i = 0; i < 10; i++) {
        memDb
          .prepare(
            'INSERT INTO user_featured_tags (user_id, tag, position, created_at) VALUES (?, ?, ?, ?)',
          )
          .run(authorId, tagsPool[i], i, '2026-01-01T00:00:00.000Z');
      }
      memDb.exec('COMMIT');

      // Apply migration 0117 twice to verify strict idempotency
      memDb.exec(migrationSql);
      const firstBackfill = memDb
        .prepare(
          'SELECT author_id, tag, public_unlisted_posts_count, total_posts_count, last_used_at FROM user_tag_stats ORDER BY author_id, tag',
        )
        .all()
        .map((r) => ({ ...r }));

      memDb.exec(migrationSql);
      const secondBackfill = memDb
        .prepare(
          'SELECT author_id, tag, public_unlisted_posts_count, total_posts_count, last_used_at FROM user_tag_stats ORDER BY author_id, tag',
        )
        .all()
        .map((r) => ({ ...r }));

      assert.equal(firstBackfill.length, tagsPool.length);
      assert.deepEqual(secondBackfill, firstBackfill);

      // Compare legacy vs new query results & latency over 30 iterations
      const legacyFeaturedSql = `
        SELECT uft.tag,
               uft.position,
               uft.created_at,
               COALESCE(tc.posts_count, 0) AS posts_count
        FROM user_featured_tags uft
        LEFT JOIN (
          SELECT pt.tag AS tag, COUNT(p.id) AS posts_count
          FROM posts p
          JOIN post_tags pt ON pt.post_id = p.id
          JOIN user_featured_tags uft_filter
            ON uft_filter.user_id = ?
           AND uft_filter.tag = pt.tag
          LEFT JOIN post_mentions pm_vis
            ON p.visibility NOT IN ('public', 'unlisted')
           AND pm_vis.post_id = p.id
           AND pm_vis.mentioned_user_id = ?
          WHERE p.author_id = ?
            AND (p.visibility IN ('public', 'unlisted') OR pm_vis.post_id IS NOT NULL)
          GROUP BY pt.tag
        ) tc ON tc.tag = uft.tag
        WHERE uft.user_id = ?
        ORDER BY uft.position ASC, uft.created_at ASC, uft.tag ASC
      `;
      const newFeatured = buildUserFeaturedTagsQuery(authorId, viewerId, {
        isFollowing: false,
      });

      const legacyFeaturedStmt = memDb.prepare(legacyFeaturedSql);
      const newFeaturedStmt = memDb.prepare(newFeatured.sql);

      const legacyFeaturedRows = legacyFeaturedStmt
        .all(authorId, viewerId, authorId, authorId)
        .map((r) => ({ ...r }));
      const newFeaturedRows = newFeaturedStmt
        .all(...newFeatured.params)
        .map((r) => ({ ...r }));
      assert.deepEqual(newFeaturedRows, legacyFeaturedRows);

      const iterations = 30;
      const tLegacyStart = performance.now();
      for (let i = 0; i < iterations; i++) {
        legacyFeaturedStmt.all(authorId, viewerId, authorId, authorId);
      }
      const legacyFeaturedMs = performance.now() - tLegacyStart;

      const tNewStart = performance.now();
      for (let i = 0; i < iterations; i++) {
        newFeaturedStmt.all(...newFeatured.params);
      }
      const newFeaturedMs = performance.now() - tNewStart;

      assert.ok(
        newFeaturedMs < legacyFeaturedMs,
        `Expected new featured tags query (${newFeaturedMs.toFixed(2)}ms) to be faster than legacy (${legacyFeaturedMs.toFixed(2)}ms)`,
      );

      // Suggestions benchmark: legacy vs user_tag_stats
      const legacySuggStmt = memDb.prepare(`
        SELECT pt.tag,
               COUNT(DISTINCT p.id) AS posts_count,
               MAX(pt.post_created_at) AS last_used_at
        FROM post_tags pt
        JOIN posts p ON p.id = pt.post_id
        WHERE p.author_id = ?
          AND NOT EXISTS (
            SELECT 1 FROM user_featured_tags uft
            WHERE uft.user_id = p.author_id
              AND LOWER(uft.tag) = LOWER(pt.tag)
          )
        GROUP BY pt.tag
        ORDER BY posts_count DESC, last_used_at DESC, pt.tag ASC
        LIMIT ?
      `);
      const newSuggStmt = memDb.prepare(USER_FEATURED_TAG_SUGGESTIONS_SQL);

      const legacySuggRows = legacySuggStmt
        .all(authorId, 12)
        .map((r) => ({ ...r }));
      const newSuggRows = newSuggStmt.all(authorId, 12).map((r) => ({ ...r }));
      assert.deepEqual(newSuggRows, legacySuggRows);

      const tLegacySuggStart = performance.now();
      for (let i = 0; i < iterations; i++) {
        legacySuggStmt.all(authorId, 12);
      }
      const legacySuggMs = performance.now() - tLegacySuggStart;

      const tNewSuggStart = performance.now();
      for (let i = 0; i < iterations; i++) {
        newSuggStmt.all(authorId, 12);
      }
      const newSuggMs = performance.now() - tNewSuggStart;

      assert.ok(
        newSuggMs < legacySuggMs,
        `Expected new suggestions query (${newSuggMs.toFixed(2)}ms) to be faster than legacy (${legacySuggMs.toFixed(2)}ms)`,
      );
    } finally {
      memDb.close();
    }
  });
});
