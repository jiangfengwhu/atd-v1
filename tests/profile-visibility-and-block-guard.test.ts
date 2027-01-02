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
import { seoRoutes } from '../src/routes/seo';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/users', userRoutes);
app.route('/', seoRoutes);

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(input),
  );
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function createBatchTrackingDb(rawDb: D1Database): {
  db: D1Database;
  batchStatementCounts: number[];
} {
  const batchStatementCounts: number[] = [];
  const db = new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === 'batch') {
        return <T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
          batchStatementCounts.push(statements.length);
          return target.batch<T>(statements);
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
  return { db, batchStatementCounts };
}

interface ProfileResponse {
  user: {
    id: string;
    postsCount: number;
    mediaCount: number;
    likesCount: number;
    commentsCount: number;
    repliesCount: number;
    pinnedPostId: string | null;
    isBlockedByMe: boolean;
    hasBlockedMe: boolean;
  };
}

interface ActivityResponse {
  tab: string;
  items: Array<{ id: string }>;
  total: number;
}

describe('Profile activity visibility alignment, bidirectional block guard, mentions, and SEO privacy', () => {
  let disposeProxy: (() => Promise<void>) | null = null;
  let rawDb: D1Database;

  const prefix = `pvb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const userTarget = `${prefix}_target`;
  const userOther = `${prefix}_other`;
  const userFollower = `${prefix}_follower`;
  const userStranger = `${prefix}_stranger`;
  const userMentioned = `${prefix}_mentioned`;
  const userPrivate = `${prefix}_private`;
  const allUsers = [
    userTarget,
    userOther,
    userFollower,
    userStranger,
    userMentioned,
    userPrivate,
  ];

  const tokTarget = `${prefix}_tok_target_1234567890`;
  const tokFollower = `${prefix}_tok_follower_1234567890`;
  const tokStranger = `${prefix}_tok_stranger_1234567890`;
  const tokMentioned = `${prefix}_tok_mentioned_1234567890`;

  const cookieTarget = `session_token=${tokTarget}`;
  const cookieFollower = `session_token=${tokFollower}`;
  const cookieStranger = `session_token=${tokStranger}`;
  const cookieMentioned = `session_token=${tokMentioned}`;

  const postTargetPublic = `${prefix}_tp_pub`;
  const postTargetFollowers = `${prefix}_tp_fol`;
  const postOtherPublic = `${prefix}_op_pub`;
  const postOtherFollowers = `${prefix}_op_fol`;
  const postPrivatePublic = `${prefix}_pp_pub`;
  const allPosts = [
    postTargetPublic,
    postTargetFollowers,
    postOtherPublic,
    postOtherFollowers,
    postPrivatePublic,
  ];

  const commentPublic = `${prefix}_cm_pub`;
  const commentFollowers = `${prefix}_cm_fol`;
  const replyPublic = `${prefix}_cr_pub`;
  const replyFollowers = `${prefix}_cr_fol`;

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    rawDb = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const now = '2026-04-01T00:00:00.000Z';
    const [hashTarget, hashFollower, hashStranger, hashMentioned] =
      await Promise.all([
        sha256Hex(tokTarget),
        sha256Hex(tokFollower),
        sha256Hex(tokStranger),
        sha256Hex(tokMentioned),
      ]);

    const userSpecs = [
      { id: userTarget, nick: `Target_${prefix}`, postsCount: 2, isPrivate: 0 },
      { id: userOther, nick: `Other_${prefix}`, postsCount: 2, isPrivate: 0 },
      {
        id: userFollower,
        nick: `Follower_${prefix}`,
        postsCount: 0,
        isPrivate: 0,
      },
      {
        id: userStranger,
        nick: `Stranger_${prefix}`,
        postsCount: 0,
        isPrivate: 0,
      },
      {
        id: userMentioned,
        nick: `Mentioned_${prefix}`,
        postsCount: 0,
        isPrivate: 0,
      },
      {
        id: userPrivate,
        nick: `Private_${prefix}`,
        postsCount: 1,
        isPrivate: 1,
      },
    ];

    await rawDb.batch([
      ...userSpecs.map((u) =>
        rawDb
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, posts_count, is_private, created_at, updated_at)
             VALUES (?, ?, ?, ?, 'seed', ?, ?, ?, ?)`,
          )
          .bind(
            u.id,
            `${u.id}@example.com`,
            u.nick,
            u.nick.toLowerCase(),
            u.postsCount,
            u.isPrivate,
            now,
            now,
          ),
      ),
      ...userSpecs.map((u) =>
        rawDb
          .prepare(
            `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
             VALUES (?, '', 'bio', ?)`,
          )
          .bind(u.id, now),
      ),
      rawDb
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at, last_active_at)
           VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?, ?)`,
        )
        .bind(hashTarget, userTarget, now, now),
      rawDb
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at, last_active_at)
           VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?, ?)`,
        )
        .bind(hashFollower, userFollower, now, now),
      rawDb
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at, last_active_at)
           VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?, ?)`,
        )
        .bind(hashStranger, userStranger, now, now),
      rawDb
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at, last_active_at)
           VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?, ?)`,
        )
        .bind(hashMentioned, userMentioned, now, now),
    ]);

    await rawDb.batch([
      // Follower follows both target and other
      rawDb
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(userFollower, userTarget, now),
      rawDb
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(userFollower, userOther, now),
      // Target's public + followers-only media posts
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, 'Target public post', '/api/uploads/tpub.png', '[]', 'public', '2026-04-01T01:00:00.000Z', '2026-04-01T01:00:00.000Z')`,
        )
        .bind(postTargetPublic, userTarget),
      rawDb
        .prepare(
          'UPDATE user_profiles SET pinned_post_id = ? WHERE user_id = ?',
        )
        .bind(postTargetPublic, userTarget),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, 'Target followers post mentioning stranger', '/api/uploads/tfol.png', '[]', 'followers', '2026-04-01T02:00:00.000Z', '2026-04-01T02:00:00.000Z')`,
        )
        .bind(postTargetFollowers, userTarget),
      // Mention non-follower userMentioned in Target's followers-only post
      rawDb
        .prepare(
          `INSERT INTO post_mentions (post_id, mentioned_user_id, created_at)
           VALUES (?, ?, '2026-04-01T02:00:00.000Z')`,
        )
        .bind(postTargetFollowers, userMentioned),
      // Other's public + followers-only posts
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, 'Other public post', '', '[]', 'public', '2026-04-01T03:00:00.000Z', '2026-04-01T03:00:00.000Z')`,
        )
        .bind(postOtherPublic, userOther),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, 'Other followers post', '', '[]', 'followers', '2026-04-01T04:00:00.000Z', '2026-04-01T04:00:00.000Z')`,
        )
        .bind(postOtherFollowers, userOther),
      // Private user's public post (so posts_count > 0)
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, 'Private account post', '', '[]', 'public', '2026-04-01T05:00:00.000Z', '2026-04-01T05:00:00.000Z')`,
        )
        .bind(postPrivatePublic, userPrivate),
      // Target likes both of Other's posts
      rawDb
        .prepare(
          'INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(postOtherPublic, userTarget, '2026-04-01T05:01:00.000Z'),
      rawDb
        .prepare(
          'INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(postOtherFollowers, userTarget, '2026-04-01T05:02:00.000Z'),
      // Target comments on both of Other's posts
      rawDb
        .prepare(
          'INSERT INTO comments (id, post_id, author_id, content, created_at) VALUES (?, ?, ?, ?, ?)',
        )
        .bind(
          commentPublic,
          postOtherPublic,
          userTarget,
          'Comment on public',
          '2026-04-01T05:03:00.000Z',
        ),
      rawDb
        .prepare(
          'INSERT INTO comments (id, post_id, author_id, content, created_at) VALUES (?, ?, ?, ?, ?)',
        )
        .bind(
          commentFollowers,
          postOtherFollowers,
          userTarget,
          'Comment on followers',
          '2026-04-01T05:04:00.000Z',
        ),
      // Target replies on both of Other's posts
      rawDb
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          replyPublic,
          commentPublic,
          postOtherPublic,
          userTarget,
          userOther,
          'Reply on public',
          '2026-04-01T05:05:00.000Z',
        ),
      rawDb
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          replyFollowers,
          commentFollowers,
          postOtherFollowers,
          userTarget,
          userOther,
          'Reply on followers',
          '2026-04-01T05:06:00.000Z',
        ),
    ]);
  });

  after(async () => {
    try {
      await rawDb.batch([
        rawDb
          .prepare(
            'DELETE FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?',
          )
          .bind(userTarget, userTarget),
        rawDb
          .prepare('DELETE FROM comment_replies WHERE id IN (?, ?)')
          .bind(replyPublic, replyFollowers),
        rawDb
          .prepare('DELETE FROM comments WHERE id IN (?, ?)')
          .bind(commentPublic, commentFollowers),
        rawDb
          .prepare('DELETE FROM post_likes WHERE user_id = ?')
          .bind(userTarget),
        rawDb
          .prepare('DELETE FROM post_mentions WHERE post_id = ?')
          .bind(postTargetFollowers),
        ...allPosts.map((id) =>
          rawDb.prepare('DELETE FROM posts WHERE id = ?').bind(id),
        ),
        rawDb
          .prepare('DELETE FROM user_follows WHERE follower_id = ?')
          .bind(userFollower),
        ...allUsers.map((uid) =>
          rawDb.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid),
        ),
        ...allUsers.map((uid) =>
          rawDb
            .prepare('DELETE FROM user_profiles WHERE user_id = ?')
            .bind(uid),
        ),
        ...allUsers.map((uid) =>
          rawDb.prepare('DELETE FROM users WHERE id = ?').bind(uid),
        ),
      ]);
    } finally {
      if (disposeProxy) {
        await disposeProxy();
      }
    }
  });

  it('aligns GET /api/users/:id counts with GET /api/users/:id/activity totals across anonymous, stranger, mentioned non-follower, follower, and self viewers', async () => {
    const scenarios: Array<{
      name: string;
      cookie?: string;
      expected: {
        posts: number;
        media: number;
        likes: number;
        comments: number;
        replies: number;
      };
    }> = [
      {
        name: 'anonymous',
        expected: { posts: 1, media: 1, likes: 1, comments: 1, replies: 1 },
      },
      {
        name: 'stranger',
        cookie: cookieStranger,
        expected: { posts: 1, media: 1, likes: 1, comments: 1, replies: 1 },
      },
      {
        name: 'mentioned non-follower',
        cookie: cookieMentioned,
        expected: { posts: 2, media: 2, likes: 1, comments: 1, replies: 1 },
      },
      {
        name: 'follower',
        cookie: cookieFollower,
        expected: { posts: 2, media: 2, likes: 2, comments: 2, replies: 2 },
      },
      {
        name: 'self',
        cookie: cookieTarget,
        // Target does not follow Other, so Target only sees Other's public post in likes/comments/replies
        expected: { posts: 2, media: 2, likes: 1, comments: 1, replies: 1 },
      },
    ];

    for (const scenario of scenarios) {
      const headers: Record<string, string> = scenario.cookie
        ? { cookie: scenario.cookie }
        : {};
      const profileRes = await app.fetch(
        new Request(`http://127.0.0.1/api/users/${userTarget}`, { headers }),
        { DB: rawDb } as never,
      );
      assert.equal(profileRes.status, 200, `${scenario.name} profile status`);
      const profileBody = (await profileRes.json()) as ProfileResponse;

      assert.equal(
        profileBody.user.postsCount,
        scenario.expected.posts,
        `${scenario.name} postsCount`,
      );
      assert.equal(
        profileBody.user.mediaCount,
        scenario.expected.media,
        `${scenario.name} mediaCount`,
      );
      assert.equal(
        profileBody.user.likesCount,
        scenario.expected.likes,
        `${scenario.name} likesCount`,
      );
      assert.equal(
        profileBody.user.commentsCount,
        scenario.expected.comments,
        `${scenario.name} commentsCount`,
      );
      assert.equal(
        profileBody.user.repliesCount,
        scenario.expected.replies,
        `${scenario.name} repliesCount`,
      );

      for (const tab of [
        'posts',
        'media',
        'likes',
        'comments',
        'replies',
      ] as const) {
        const actRes = await app.fetch(
          new Request(
            `http://127.0.0.1/api/users/${userTarget}/activity?tab=${tab}`,
            { headers },
          ),
          { DB: rawDb } as never,
        );
        assert.equal(actRes.status, 200, `${scenario.name} activity ${tab}`);
        const actBody = (await actRes.json()) as ActivityResponse;
        assert.equal(
          actBody.total,
          scenario.expected[tab],
          `${scenario.name} activity ${tab} total matches profile count`,
        );
        if (scenario.name === 'mentioned non-follower' && tab === 'posts') {
          assert.ok(
            actBody.items.some((item) => item.id === postTargetFollowers),
            'mentioned non-follower should see followers-only post in posts tab',
          );
        }
      }
    }
  });

  it('zeros profile activity counts and short-circuits all 5 activity tabs on bidirectional user_blocks', async () => {
    await rawDb
      .prepare(
        'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(userStranger, userTarget, '2026-04-01T06:00:00.000Z')
      .run();

    try {
      // Direction 1: Blocker (stranger) views blocked (target)
      const blockerProfileRes = await app.fetch(
        new Request(`http://127.0.0.1/api/users/${userTarget}`, {
          headers: { cookie: cookieStranger },
        }),
        { DB: rawDb } as never,
      );
      assert.equal(blockerProfileRes.status, 200);
      const blockerProfile =
        (await blockerProfileRes.json()) as ProfileResponse;
      assert.equal(blockerProfile.user.isBlockedByMe, true);
      assert.equal(blockerProfile.user.hasBlockedMe, false);
      assert.equal(blockerProfile.user.postsCount, 0);
      assert.equal(blockerProfile.user.mediaCount, 0);
      assert.equal(blockerProfile.user.likesCount, 0);
      assert.equal(blockerProfile.user.commentsCount, 0);
      assert.equal(blockerProfile.user.repliesCount, 0);
      assert.equal(blockerProfile.user.pinnedPostId, null);

      // Direction 2: Blocked (target) views blocker (stranger)
      const blockedProfileRes = await app.fetch(
        new Request(`http://127.0.0.1/api/users/${userStranger}`, {
          headers: { cookie: cookieTarget },
        }),
        { DB: rawDb } as never,
      );
      assert.equal(blockedProfileRes.status, 200);
      const blockedProfile =
        (await blockedProfileRes.json()) as ProfileResponse;
      assert.equal(blockedProfile.user.isBlockedByMe, false);
      assert.equal(blockedProfile.user.hasBlockedMe, true);
      assert.equal(blockedProfile.user.postsCount, 0);
      assert.equal(blockedProfile.user.mediaCount, 0);
      assert.equal(blockedProfile.user.likesCount, 0);
      assert.equal(blockedProfile.user.commentsCount, 0);
      assert.equal(blockedProfile.user.repliesCount, 0);

      // Both directions across all 5 public activity tabs return empty with 0 DB.batch calls
      for (const { targetId, cookie, label } of [
        {
          targetId: userTarget,
          cookie: cookieStranger,
          label: 'blocker->target',
        },
        {
          targetId: userStranger,
          cookie: cookieTarget,
          label: 'target->blocker',
        },
      ]) {
        for (const tab of [
          'posts',
          'media',
          'likes',
          'comments',
          'replies',
        ] as const) {
          const tracker = createBatchTrackingDb(rawDb);
          const res = await app.fetch(
            new Request(
              `http://127.0.0.1/api/users/${targetId}/activity?tab=${tab}`,
              { headers: { cookie } },
            ),
            { DB: tracker.db } as never,
          );
          assert.equal(res.status, 200, `${label} ${tab} status`);
          const body = (await res.json()) as ActivityResponse;
          assert.equal(body.tab, tab);
          assert.deepEqual(body.items, [], `${label} ${tab} items empty`);
          assert.equal(body.total, 0, `${label} ${tab} total zero`);
          if (tab === 'posts') {
            assert.deepEqual(
              tracker.batchStatementCounts,
              [2],
              `${label} ${tab} should execute only the 2-statement [block, follow] preflight batch and skip downstream queries`,
            );
          } else {
            assert.equal(
              tracker.batchStatementCounts.length,
              0,
              `${label} ${tab} should skip downstream DB.batch queries`,
            );
          }
        }
      }
    } finally {
      await rawDb
        .prepare(
          'DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?',
        )
        .bind(userStranger, userTarget)
        .run();
    }
  });

  it('uses indexed access plans without full table scans for visibility-filtered profile activity counts', async () => {
    const authVisClause = `(p.visibility IN ('public', 'unlisted') OR p.author_id = ? OR EXISTS (SELECT 1 FROM user_follows uf_vis WHERE uf_vis.follower_id = ? AND uf_vis.following_id = p.author_id) OR EXISTS (SELECT 1 FROM post_mentions pm_vis WHERE pm_vis.post_id = p.id AND pm_vis.mentioned_user_id = ?))`;

    const likesPlan = await rawDb
      .prepare(
        `EXPLAIN QUERY PLAN
         SELECT COUNT(*) AS cnt
         FROM post_likes pl
         JOIN posts p ON p.id = pl.post_id
         WHERE pl.user_id = ? AND ${authVisClause}`,
      )
      .bind(userTarget, userStranger, userStranger, userStranger)
      .all<{ detail: string }>();
    const likesText = (likesPlan.results ?? []).map((r) => r.detail).join('\n');
    assert.match(likesText, /idx_post_likes_user_created/);
    assert.doesNotMatch(likesText, /^SCAN (pl|p)\b/m);

    const commentsPlan = await rawDb
      .prepare(
        `EXPLAIN QUERY PLAN
         SELECT COUNT(*) AS cnt
         FROM comments cm
         JOIN posts p ON p.id = cm.post_id
         WHERE cm.author_id = ? AND ${authVisClause}`,
      )
      .bind(userTarget, userStranger, userStranger, userStranger)
      .all<{ detail: string }>();
    const commentsText = (commentsPlan.results ?? [])
      .map((r) => r.detail)
      .join('\n');
    assert.match(commentsText, /idx_comments_author_created/);
    assert.doesNotMatch(commentsText, /^SCAN (cm|p)\b/m);

    const repliesPlan = await rawDb
      .prepare(
        `EXPLAIN QUERY PLAN
         WITH matched_replies AS (
           SELECT cr.id FROM comment_replies cr WHERE cr.author_id = ?
           UNION
           SELECT cr.id FROM comment_replies cr WHERE cr.reply_to_user_id = ?
           UNION
           SELECT cr.id FROM comments cm JOIN comment_replies cr ON cr.comment_id = cm.id WHERE cm.author_id = ?
         )
         SELECT COUNT(*) AS cnt
         FROM matched_replies mr
         JOIN comment_replies cr ON cr.id = mr.id
         JOIN comments cm ON cm.id = cr.comment_id
         JOIN posts p ON p.id = cr.post_id
         WHERE ${authVisClause}`,
      )
      .bind(
        userTarget,
        userTarget,
        userTarget,
        userStranger,
        userStranger,
        userStranger,
      )
      .all<{ detail: string }>();
    const repliesText = (repliesPlan.results ?? [])
      .map((r) => r.detail)
      .join('\n');
    assert.match(repliesText, /idx_comment_replies_author/);
    assert.match(repliesText, /idx_comment_replies_reply_to_created/);
    assert.doesNotMatch(repliesText, /^SCAN (cr|cm|p)\b/m);
  });

  it('excludes is_private = 1 accounts from SEO user sitemap shards', async () => {
    const res = await app.fetch(
      new Request('https://community.example.com/sitemap-users-1.xml'),
      { DB: rawDb } as never,
    );
    assert.equal(res.status, 200);
    const xml = await res.text();
    assert.ok(
      xml.includes(`/users/${encodeURIComponent(userTarget)}`),
      'public user with posts should appear in sitemap-users-1.xml',
    );
    assert.ok(
      !xml.includes(`/users/${encodeURIComponent(userPrivate)}`),
      'private user (is_private = 1) must be excluded from sitemap-users-1.xml',
    );
  });
});
