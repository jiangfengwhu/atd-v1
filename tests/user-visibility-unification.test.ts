import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  buildPostSeoDocument,
  buildTopicSeoDocument,
  buildTopicsIndexSeoDocument,
  buildUserSeoDocument,
} from '../src/lib/edge-seo';
import {
  GUEST_VISIBLE_USER_CLAUSE,
  SEO_INDEXABLE_USER_CLAUSE,
  type UserVisibilityTableAlias,
} from '../src/lib/user-visibility';
import { listRoutes } from '../src/routes/lists';
import { postRoutes } from '../src/routes/posts';
import { searchRoutes } from '../src/routes/search';
import { topicRoutes } from '../src/routes/topics';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);
app.route('/api/search', searchRoutes);
app.route('/api/lists', listRoutes);
app.route('/api/topics', topicRoutes);

describe('Shared user visibility SQL predicates (src/lib/user-visibility.ts)', () => {
  it('builds deterministic clauses for all whitelisted table aliases and defaults to u', () => {
    assert.equal(
      SEO_INDEXABLE_USER_CLAUSE(),
      "u.status = 'active' AND u.noindex = 0 AND u.hide_from_logged_out = 0",
    );
    assert.equal(
      GUEST_VISIBLE_USER_CLAUSE(),
      "u.status = 'active' AND COALESCE(u.hide_from_logged_out, 0) = 0",
    );

    const aliases: UserVisibilityTableAlias[] = ['u', 'mu', 'ru', 'cu', 'qu'];
    for (const alias of aliases) {
      assert.equal(
        SEO_INDEXABLE_USER_CLAUSE(alias),
        `${alias}.status = 'active' AND ${alias}.noindex = 0 AND ${alias}.hide_from_logged_out = 0`,
      );
      assert.equal(
        GUEST_VISIBLE_USER_CLAUSE(alias),
        `${alias}.status = 'active' AND COALESCE(${alias}.hide_from_logged_out, 0) = 0`,
      );
    }
  });

  it('rejects non-whitelisted or untrusted table aliases at runtime', () => {
    const invalidAliases = [
      '',
      'users',
      'u; DROP TABLE users;--',
      'u OR 1=1',
      '__proto__',
      'toString',
    ];
    for (const badAlias of invalidAliases) {
      assert.throws(
        () => SEO_INDEXABLE_USER_CLAUSE(badAlias as UserVisibilityTableAlias),
        RangeError,
      );
      assert.throws(
        () => GUEST_VISIBLE_USER_CLAUSE(badAlias as UserVisibilityTableAlias),
        RangeError,
      );
    }
  });
});

describe('Unified user visibility across Edge SSR, topics, posts, search, and lists', () => {
  let disposeProxy: (() => Promise<void>) | undefined;
  let db: D1Database;

  const prefix = `uvu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const tagSuffix = Math.random().toString(36).slice(2, 7);
  const nowIso = '2026-06-20T12:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';
  const origin = 'https://community.example.com';

  // Users
  const publicUserId = `${prefix}_pub`;
  const hiddenUserId = `${prefix}_hid`;
  const noindexUserId = `${prefix}_noi`;
  const suspendedUserId = `${prefix}_sus`;
  const viewerUserId = `${prefix}_vwr`;
  const viewerToken = `${prefix}_vwr_tok`;
  const allUserIds = [
    publicUserId,
    hiddenUserId,
    noindexUserId,
    suspendedUserId,
    viewerUserId,
  ];

  // Topics
  const rootTag = `UvRoot${tagSuffix}`;
  const visibleRelTag = `UvVis${tagSuffix}`;
  const noindexOnlyTag = `UvNoi${tagSuffix}`;
  const hiddenOnlyTag = `UvHid${tagSuffix}`;
  const allTags = [rootTag, visibleRelTag, noindexOnlyTag, hiddenOnlyTag];

  // Posts
  const publicPostId = `${prefix}_p_pub`;
  const noindexPostId = `${prefix}_p_noi`;
  const hiddenPostId = `${prefix}_p_hid`;
  const allPostIds = [publicPostId, noindexPostId, hiddenPostId];

  // Comments & Replies on publicPostId
  const visibleCommentId = `${prefix}_c_vis`;
  const hiddenCommentId = `${prefix}_c_hid`;
  const suspendedCommentId = `${prefix}_c_sus`;
  const visibleReplyId = `${prefix}_r_vis`;
  const hiddenReplyUnderVisibleId = `${prefix}_r_hid_vis`;
  const visibleReplyUnderHiddenId = `${prefix}_r_vis_hid`;

  // Collections owned by publicUserId
  const searchToken = `UvSearch${tagSuffix}`;
  const mixedPackId = `${prefix}_pk_mix`;
  const hiddenOnlyPackId = `${prefix}_pk_hid`;
  const mixedListId = `${prefix}_ls_mix`;
  const hiddenOnlyListId = `${prefix}_ls_hid`;

  async function req(
    pathname: string,
    options: { token?: string } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    return app.fetch(
      new Request(`${origin}${pathname}`, { method: 'GET', headers }),
      {
        DB: db,
        MIN_INDEXABLE_TOPIC_POSTS: '1',
        MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS: '1',
      } as AppEnv['Bindings'],
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const users = [
      {
        id: publicUserId,
        nick: `UvPub_${tagSuffix}`,
        status: 'active',
        noindex: 0,
        hide: 0,
      },
      {
        id: hiddenUserId,
        nick: `UvHid_${tagSuffix}`,
        status: 'active',
        noindex: 0,
        hide: 1,
      },
      {
        id: noindexUserId,
        nick: `UvNoi_${tagSuffix}`,
        status: 'active',
        noindex: 1,
        hide: 0,
      },
      {
        id: suspendedUserId,
        nick: `UvSus_${tagSuffix}`,
        status: 'suspended',
        noindex: 0,
        hide: 0,
      },
      {
        id: viewerUserId,
        nick: `UvVwr_${tagSuffix}`,
        status: 'active',
        noindex: 0,
        hide: 0,
      },
    ];

    for (const u of users) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, is_private, noindex, hide_from_logged_out, posts_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 1, ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.com`,
          u.nick,
          u.nick.toLowerCase(),
          `seed_${u.id}`,
          u.status,
          u.noindex,
          u.hide,
          nowIso,
          nowIso,
        )
        .run();
    }

    const tokenHash = await sha256Hex(viewerToken);
    await db
      .prepare(
        `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at, last_active_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        `sess_${viewerUserId}`,
        viewerUserId,
        tokenHash,
        futureExp,
        nowIso,
        nowIso,
      )
      .run();

    // Seed posts & topic tags
    const posts = [
      {
        id: publicPostId,
        authorId: publicUserId,
        content: `公开帖子 #${rootTag} #${visibleRelTag}`,
        tags: [rootTag, visibleRelTag],
        commentsCount: 3,
      },
      {
        id: noindexPostId,
        authorId: noindexUserId,
        content: `不收录帖子 #${rootTag} #${noindexOnlyTag}`,
        tags: [rootTag, noindexOnlyTag],
        commentsCount: 0,
      },
      {
        id: hiddenPostId,
        authorId: hiddenUserId,
        content: `隐藏用户帖子 #${rootTag} #${hiddenOnlyTag}`,
        tags: [rootTag, hiddenOnlyTag],
        commentsCount: 0,
      },
    ];

    for (const p of posts) {
      await db
        .prepare(
          `INSERT INTO posts (id, author_id, content, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'public', 0, ?, ?, ?)`,
        )
        .bind(
          p.id,
          p.authorId,
          p.content,
          JSON.stringify(p.tags),
          p.commentsCount,
          nowIso,
          nowIso,
        )
        .run();

      for (const tag of p.tags) {
        await db
          .prepare(
            `INSERT INTO post_tags (post_id, tag, post_created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(p.id, tag, nowIso)
          .run();
      }
    }

    for (const tag of allTags) {
      await db
        .prepare(
          `INSERT OR REPLACE INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 5, 999999, ?)`,
        )
        .bind(tag, nowIso)
        .run();
    }

    // Seed comments & replies on publicPostId
    await db
      .prepare(
        `INSERT INTO comments (id, post_id, author_id, content, hidden_by_author, created_at)
         VALUES
           (?, ?, ?, '公开作者的正常评论正文', 0, '2026-06-20T12:01:00.000Z'),
           (?, ?, ?, '隐藏用户的秘密评论正文', 0, '2026-06-20T12:02:00.000Z'),
           (?, ?, ?, '停用用户的异常评论正文', 0, '2026-06-20T12:03:00.000Z')`,
      )
      .bind(
        visibleCommentId,
        publicPostId,
        publicUserId,
        hiddenCommentId,
        publicPostId,
        hiddenUserId,
        suspendedCommentId,
        publicPostId,
        suspendedUserId,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO comment_replies (id, comment_id, post_id, author_id, content, hidden_by_author, created_at)
         VALUES
           (?, ?, ?, ?, '公开作者的正常回复正文', 0, '2026-06-20T12:04:00.000Z'),
           (?, ?, ?, ?, '隐藏用户的秘密回复正文', 0, '2026-06-20T12:05:00.000Z'),
           (?, ?, ?, ?, '挂载在隐藏评论下的公开回复', 0, '2026-06-20T12:06:00.000Z')`,
      )
      .bind(
        visibleReplyId,
        visibleCommentId,
        publicPostId,
        publicUserId,
        hiddenReplyUnderVisibleId,
        visibleCommentId,
        publicPostId,
        hiddenUserId,
        visibleReplyUnderHiddenId,
        hiddenCommentId,
        publicPostId,
        publicUserId,
      )
      .run();

    // Seed starter packs & public lists owned by publicUserId
    await db
      .prepare(
        `INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at)
         VALUES
           (?, ?, ?, '混合成员入门包', ?, ?),
           (?, ?, ?, '仅隐藏成员入门包', ?, ?)`,
      )
      .bind(
        mixedPackId,
        publicUserId,
        `${searchToken} MixedPack`,
        nowIso,
        nowIso,
        hiddenOnlyPackId,
        publicUserId,
        `${searchToken} HiddenOnlyPack`,
        nowIso,
        nowIso,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO starter_pack_members (pack_id, member_user_id, added_at)
         VALUES
           (?, ?, ?),
           (?, ?, ?),
           (?, ?, ?)`,
      )
      .bind(
        mixedPackId,
        publicUserId,
        nowIso,
        mixedPackId,
        hiddenUserId,
        nowIso,
        hiddenOnlyPackId,
        hiddenUserId,
        nowIso,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
         VALUES
           (?, ?, ?, '混合成员公开列表', 'public', ?, ?),
           (?, ?, ?, '仅隐藏成员公开列表', 'public', ?, ?)`,
      )
      .bind(
        mixedListId,
        publicUserId,
        `${searchToken} MixedList`,
        nowIso,
        nowIso,
        hiddenOnlyListId,
        publicUserId,
        `${searchToken} HiddenOnlyList`,
        nowIso,
        nowIso,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO user_list_members (list_id, member_user_id, added_at)
         VALUES
           (?, ?, ?),
           (?, ?, ?),
           (?, ?, ?)`,
      )
      .bind(
        mixedListId,
        publicUserId,
        nowIso,
        mixedListId,
        hiddenUserId,
        nowIso,
        hiddenOnlyListId,
        hiddenUserId,
        nowIso,
      )
      .run();
  });

  after(async () => {
    try {
      await db
        .prepare(
          `DELETE FROM comment_replies WHERE post_id IN (${allPostIds.map(() => '?').join(', ')})`,
        )
        .bind(...allPostIds)
        .run();
      await db
        .prepare(
          `DELETE FROM comments WHERE post_id IN (${allPostIds.map(() => '?').join(', ')})`,
        )
        .bind(...allPostIds)
        .run();
      await db
        .prepare(
          `DELETE FROM post_tags WHERE post_id IN (${allPostIds.map(() => '?').join(', ')})`,
        )
        .bind(...allPostIds)
        .run();
      await db
        .prepare(
          `DELETE FROM topic_stats WHERE tag IN (${allTags.map(() => '?').join(', ')})`,
        )
        .bind(...allTags)
        .run();
      await db
        .prepare(
          `DELETE FROM posts WHERE id IN (${allPostIds.map(() => '?').join(', ')})`,
        )
        .bind(...allPostIds)
        .run();
      await db
        .prepare(`DELETE FROM starter_pack_members WHERE pack_id IN (?, ?)`)
        .bind(mixedPackId, hiddenOnlyPackId)
        .run();
      await db
        .prepare(`DELETE FROM starter_packs WHERE id IN (?, ?)`)
        .bind(mixedPackId, hiddenOnlyPackId)
        .run();
      await db
        .prepare(`DELETE FROM user_list_members WHERE list_id IN (?, ?)`)
        .bind(mixedListId, hiddenOnlyListId)
        .run();
      await db
        .prepare(`DELETE FROM user_lists WHERE id IN (?, ?)`)
        .bind(mixedListId, hiddenOnlyListId)
        .run();
      await db
        .prepare(
          `DELETE FROM sessions WHERE user_id IN (${allUserIds.map(() => '?').join(', ')})`,
        )
        .bind(...allUserIds)
        .run();
      await db
        .prepare(
          `DELETE FROM users WHERE id IN (${allUserIds.map(() => '?').join(', ')})`,
        )
        .bind(...allUserIds)
        .run();
    } finally {
      if (disposeProxy) {
        await disposeProxy();
      }
    }
  });

  it('1) buildTopicsIndexSeoDocument excludes topics whose only public posts belong to noindex or hide_from_logged_out authors', async () => {
    const doc = await buildTopicsIndexSeoDocument(db, origin, undefined, {
      visitorMode: 'crawler',
      minIndexableTopicPosts: 1,
      minIndexableNonPillarTopicPosts: 1,
    });

    assert.equal(doc.status, 200);
    assert.ok(doc.fallbackHtml.includes(visibleRelTag));
    assert.equal(doc.fallbackHtml.includes(noindexOnlyTag), false);
    assert.equal(doc.fallbackHtml.includes(hiddenOnlyTag), false);
  });

  it('2) buildUserSeoDocument filters hidden members from starter_packs and user_lists counts and omits zero-visible-member collections', async () => {
    const doc = await buildUserSeoDocument(db, origin, publicUserId, {
      visitorMode: 'crawler',
    });

    assert.equal(doc.status, 200);
    assert.ok(doc.fallbackHtml.includes(`${searchToken} MixedPack`));
    assert.ok(doc.fallbackHtml.includes(`${searchToken} MixedList`));
    assert.equal(
      doc.fallbackHtml.includes(`${searchToken} HiddenOnlyPack`),
      false,
    );
    assert.equal(
      doc.fallbackHtml.includes(`${searchToken} HiddenOnlyList`),
      false,
    );
    // Mixed pack & mixed list should each report 1 member (excluding hiddenUserId), never 2
    assert.ok(doc.fallbackHtml.includes('1 位成员'));
    assert.equal(doc.fallbackHtml.includes('2 位成员'), false);
  });

  it('3) buildPostSeoDocument excludes hidden and inactive authors from visible_comments_count, JSON-LD CommentAction, and SSR HTML', async () => {
    const doc = await buildPostSeoDocument(db, origin, publicPostId, {
      visitorMode: 'crawler',
    });

    assert.equal(doc.status, 200);
    const interactionStats = doc.jsonLd?.interactionStatistic as Array<{
      interactionType: string;
      userInteractionCount: number;
    }>;
    const commentAction = interactionStats.find((s) =>
      s.interactionType.includes('CommentAction'),
    );
    assert.equal(commentAction?.userInteractionCount, 1);

    const jsonLdComments = doc.jsonLd?.comment as Array<{ text?: string }>;
    assert.equal(jsonLdComments.length, 1);
    assert.equal(jsonLdComments[0]?.text, '公开作者的正常评论正文');

    assert.ok(doc.fallbackHtml.includes('公开作者的正常评论正文'));
    assert.equal(doc.fallbackHtml.includes('隐藏用户的秘密评论正文'), false);
    assert.equal(doc.fallbackHtml.includes('停用用户的异常评论正文'), false);
    assert.ok(doc.fallbackHtml.includes('<h2>评论（1）</h2>'));
    assert.ok(doc.fallbackHtml.includes('0 赞 · 1 评论'));
  });

  it('4) RELATED_TOPICS_SQL excludes noindex and hide_from_logged_out co-occurrences in both topic SSR and GET /api/topics/:tag/related', async () => {
    const apiRes = await req(
      `/api/topics/${encodeURIComponent(rootTag)}/related`,
    );
    assert.equal(apiRes.status, 200);
    const apiData = (await apiRes.json()) as {
      topics: Array<{ tag: string }>;
    };
    const apiTags = apiData.topics.map((t) => t.tag);
    assert.ok(apiTags.includes(visibleRelTag));
    assert.equal(apiTags.includes(noindexOnlyTag), false);
    assert.equal(apiTags.includes(hiddenOnlyTag), false);

    const topicDoc = await buildTopicSeoDocument(
      db,
      origin,
      rootTag,
      undefined,
      {
        visitorMode: 'crawler',
        minIndexableTopicPosts: 1,
        minIndexableNonPillarTopicPosts: 1,
      },
    );
    assert.equal(topicDoc.status, 200);
    assert.ok(topicDoc.fallbackHtml.includes(visibleRelTag));
    assert.equal(topicDoc.fallbackHtml.includes(noindexOnlyTag), false);
    assert.equal(topicDoc.fallbackHtml.includes(hiddenOnlyTag), false);

    // Confirm excluded topics indeed 404 on single-topic SSR while included topic returns 200
    const visibleTopicDoc = await buildTopicSeoDocument(
      db,
      origin,
      visibleRelTag,
      undefined,
      { visitorMode: 'crawler' },
    );
    const noindexTopicDoc = await buildTopicSeoDocument(
      db,
      origin,
      noindexOnlyTag,
      undefined,
      { visitorMode: 'crawler' },
    );
    const hiddenTopicDoc = await buildTopicSeoDocument(
      db,
      origin,
      hiddenOnlyTag,
      undefined,
      { visitorMode: 'crawler' },
    );
    assert.equal(visibleTopicDoc.status, 200);
    assert.equal(noindexTopicDoc.status, 404);
    assert.equal(hiddenTopicDoc.status, 404);
  });

  it('5) Guest comments, replies, and comment context exclude hidden/inactive authors while logged-in viewers preserve access', async () => {
    // Guest GET /api/posts/:id
    const guestPostRes = await req(`/api/posts/${publicPostId}`);
    assert.equal(guestPostRes.status, 200);
    const guestPostData = (await guestPostRes.json()) as {
      comments: Array<{
        id: string;
        replies: Array<{ id: string }>;
      }>;
      commentPagination: { totalTopLevel: number };
    };
    assert.equal(guestPostData.commentPagination.totalTopLevel, 1);
    assert.deepEqual(
      guestPostData.comments.map((cm) => cm.id),
      [visibleCommentId],
    );
    assert.deepEqual(
      guestPostData.comments[0]?.replies.map((r) => r.id),
      [visibleReplyId],
    );

    // Guest GET /api/posts/:id/comments
    const guestCommentsRes = await req(`/api/posts/${publicPostId}/comments`);
    assert.equal(guestCommentsRes.status, 200);
    const guestCommentsData = (await guestCommentsRes.json()) as {
      comments: Array<{
        id: string;
        replies: Array<{ id: string }>;
      }>;
      commentPagination: { totalTopLevel: number };
    };
    assert.equal(guestCommentsData.commentPagination.totalTopLevel, 1);
    assert.deepEqual(
      guestCommentsData.comments.map((cm) => cm.id),
      [visibleCommentId],
    );
    assert.deepEqual(
      guestCommentsData.comments[0]?.replies.map((r) => r.id),
      [visibleReplyId],
    );

    // Guest GET /api/posts/:id/comments/:commentId/context
    const guestHiddenCommentCtx = await req(
      `/api/posts/${publicPostId}/comments/${hiddenCommentId}/context`,
    );
    assert.equal(guestHiddenCommentCtx.status, 200);
    assert.equal(
      ((await guestHiddenCommentCtx.json()) as { status: string }).status,
      'not_found',
    );

    const guestHiddenReplyCtx = await req(
      `/api/posts/${publicPostId}/comments/${hiddenReplyUnderVisibleId}/context`,
    );
    assert.equal(guestHiddenReplyCtx.status, 200);
    assert.equal(
      ((await guestHiddenReplyCtx.json()) as { status: string }).status,
      'not_found',
    );

    const guestReplyUnderHiddenCtx = await req(
      `/api/posts/${publicPostId}/comments/${visibleReplyUnderHiddenId}/context`,
    );
    assert.equal(guestReplyUnderHiddenCtx.status, 200);
    assert.equal(
      ((await guestReplyUnderHiddenCtx.json()) as { status: string }).status,
      'not_found',
    );

    const guestVisibleReplyCtx = await req(
      `/api/posts/${publicPostId}/comments/${visibleReplyId}/context`,
    );
    assert.equal(guestVisibleReplyCtx.status, 200);
    const guestVisibleReplyData = (await guestVisibleReplyCtx.json()) as {
      status: string;
      comment: { id: string; replies: Array<{ id: string }> } | null;
    };
    assert.equal(guestVisibleReplyData.status, 'visible');
    assert.equal(guestVisibleReplyData.comment?.id, visibleCommentId);
    assert.deepEqual(
      guestVisibleReplyData.comment?.replies.map((r) => r.id),
      [visibleReplyId],
    );

    // Logged-in viewer STILL sees hiddenUserId's comment & reply
    const authCommentsRes = await req(`/api/posts/${publicPostId}/comments`, {
      token: viewerToken,
    });
    assert.equal(authCommentsRes.status, 200);
    const authCommentsData = (await authCommentsRes.json()) as {
      comments: Array<{
        id: string;
        replies: Array<{ id: string }>;
      }>;
    };
    const authCommentIds = authCommentsData.comments.map((cm) => cm.id);
    assert.ok(authCommentIds.includes(visibleCommentId));
    assert.ok(authCommentIds.includes(hiddenCommentId));
    const authVisibleComment = authCommentsData.comments.find(
      (cm) => cm.id === visibleCommentId,
    );
    assert.ok(
      authVisibleComment?.replies.some(
        (r) => r.id === hiddenReplyUnderVisibleId,
      ),
    );

    const authHiddenReplyCtx = await req(
      `/api/posts/${publicPostId}/comments/${hiddenReplyUnderVisibleId}/context`,
      { token: viewerToken },
    );
    assert.equal(authHiddenReplyCtx.status, 200);
    assert.equal(
      ((await authHiddenReplyCtx.json()) as { status: string }).status,
      'visible',
    );
  });

  it('6) Guest search filters hidden members from list and starter-pack member counts and omits zero-visible-member starter packs', async () => {
    // Guest list search
    const guestListSearchRes = await req(
      `/api/search?type=lists&q=${encodeURIComponent(searchToken)}`,
    );
    assert.equal(guestListSearchRes.status, 200);
    const guestListSearchData = (await guestListSearchRes.json()) as {
      items: Array<{ id: string; membersCount: number }>;
    };
    const guestMixedList = guestListSearchData.items.find(
      (item) => item.id === mixedListId,
    );
    const guestHiddenOnlyList = guestListSearchData.items.find(
      (item) => item.id === hiddenOnlyListId,
    );
    assert.equal(guestMixedList?.membersCount, 1);
    assert.equal(guestHiddenOnlyList?.membersCount, 0);

    // Logged-in list search preserves active member counts
    const authListSearchRes = await req(
      `/api/search?type=lists&q=${encodeURIComponent(searchToken)}`,
      { token: viewerToken },
    );
    assert.equal(authListSearchRes.status, 200);
    const authListSearchData = (await authListSearchRes.json()) as {
      items: Array<{ id: string; membersCount: number }>;
    };
    assert.equal(
      authListSearchData.items.find((item) => item.id === mixedListId)
        ?.membersCount,
      2,
    );
    assert.equal(
      authListSearchData.items.find((item) => item.id === hiddenOnlyListId)
        ?.membersCount,
      1,
    );

    // Guest starter-pack search
    const guestPackSearchRes = await req(
      `/api/search?type=starter_packs&q=${encodeURIComponent(searchToken)}`,
    );
    assert.equal(guestPackSearchRes.status, 200);
    const guestPackSearchData = (await guestPackSearchRes.json()) as {
      total: number;
      items: Array<{ id: string; membersCount: number }>;
    };
    assert.equal(guestPackSearchData.total, 1);
    assert.deepEqual(
      guestPackSearchData.items.map((item) => ({
        id: item.id,
        membersCount: item.membersCount,
      })),
      [{ id: mixedPackId, membersCount: 1 }],
    );

    // Logged-in starter-pack search preserves both packs and full active member counts
    const authPackSearchRes = await req(
      `/api/search?type=starter_packs&q=${encodeURIComponent(searchToken)}`,
      { token: viewerToken },
    );
    assert.equal(authPackSearchRes.status, 200);
    const authPackSearchData = (await authPackSearchRes.json()) as {
      total: number;
      items: Array<{ id: string; membersCount: number }>;
    };
    assert.equal(authPackSearchData.total, 2);
    assert.equal(
      authPackSearchData.items.find((item) => item.id === mixedPackId)
        ?.membersCount,
      2,
    );
    assert.equal(
      authPackSearchData.items.find((item) => item.id === hiddenOnlyPackId)
        ?.membersCount,
      1,
    );
  });

  it('7) Guest list detail, user public lists, and list members align membersCount and total to guest-visible active members', async () => {
    // Guest GET /api/lists/:id
    const guestDetailRes = await req(`/api/lists/${mixedListId}`);
    assert.equal(guestDetailRes.status, 200);
    const guestDetailData = (await guestDetailRes.json()) as {
      list: { membersCount: number };
    };
    assert.equal(guestDetailData.list.membersCount, 1);

    // Guest GET /api/lists?userId=...
    const guestUserListsRes = await req(
      `/api/lists?userId=${encodeURIComponent(publicUserId)}`,
    );
    assert.equal(guestUserListsRes.status, 200);
    const guestUserListsData = (await guestUserListsRes.json()) as {
      lists: Array<{ id: string; membersCount: number }>;
    };
    assert.equal(
      guestUserListsData.lists.find((l) => l.id === mixedListId)?.membersCount,
      1,
    );
    assert.equal(
      guestUserListsData.lists.find((l) => l.id === hiddenOnlyListId)
        ?.membersCount,
      0,
    );

    // Guest GET /api/lists/:id/members
    const guestMembersRes = await req(`/api/lists/${mixedListId}/members`);
    assert.equal(guestMembersRes.status, 200);
    const guestMembersData = (await guestMembersRes.json()) as {
      list: { membersCount: number };
      members: Array<{ id: string }>;
      total: number;
    };
    assert.equal(guestMembersData.list.membersCount, 1);
    assert.equal(guestMembersData.total, 1);
    assert.deepEqual(
      guestMembersData.members.map((m) => m.id),
      [publicUserId],
    );

    // Logged-in GET /api/lists/:id and /members preserve original counts
    const authDetailRes = await req(`/api/lists/${mixedListId}`, {
      token: viewerToken,
    });
    assert.equal(authDetailRes.status, 200);
    assert.equal(
      ((await authDetailRes.json()) as { list: { membersCount: number } }).list
        .membersCount,
      2,
    );

    const authMembersRes = await req(`/api/lists/${mixedListId}/members`, {
      token: viewerToken,
    });
    assert.equal(authMembersRes.status, 200);
    const authMembersData = (await authMembersRes.json()) as {
      list: { membersCount: number };
      members: Array<{ id: string }>;
      total: number;
    };
    assert.equal(authMembersData.list.membersCount, 2);
    assert.equal(authMembersData.total, 2);
    assert.equal(authMembersData.members.length, 2);
  });
});
