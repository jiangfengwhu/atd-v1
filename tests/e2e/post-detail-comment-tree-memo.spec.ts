import { expect, type Page, test } from '@playwright/test';

const MOCK_AUTHOR = {
  id: 'author-tree-main',
  email: 'tree-author@example.com',
  nickname: '主贴作者',
  bio: 'Comment tree performance tester',
  avatarSeed: 'author-tree-main',
  avatarUrl: null,
  isAdmin: false,
  isOfficial: true,
  officialBadge: '官方',
  createdAt: '2026-01-01T00:00:00.000Z',
};

function buildMockPost(id: string) {
  const now = Date.now();
  return {
    id,
    content: `长讨论测试主帖 ${id}：验证 #React性能优化 下评论树局部重渲染边界`,
    tags: ['React性能优化'],
    images: [],
    poll: null,
    createdAt: new Date(now - 3600_000).toISOString(),
    updatedAt: new Date(now - 3600_000).toISOString(),
    author: {
      id: MOCK_AUTHOR.id,
      nickname: MOCK_AUTHOR.nickname,
      avatarSeed: MOCK_AUTHOR.avatarSeed,
      avatarUrl: null,
      isOfficial: true,
      officialBadge: '官方',
    },
    mentions: [],
    likesCount: 42,
    commentsCount: 150,
    bookmarksCount: 8,
    sharesCount: 3,
    viewsCount: 256,
    likedByMe: false,
    bookmarkedByMe: false,
    canReply: true,
    feedbackTicket: null,
  };
}

function buildBenchmarkComments(commentCount: number) {
  const baseTime = Date.now() - 7200_000;
  return Array.from({ length: commentCount }, (_, idx) => {
    const commentNum = idx + 1;
    const commentId = `cm-tree-${commentNum}`;
    const replies =
      commentNum === 1
        ? [
            {
              id: 'rp-tree-1-1',
              commentId,
              content: '评论 #1 的可见回复 A',
              createdAt: new Date(baseTime + 1000).toISOString(),
              author: {
                id: 'reply-author-1',
                nickname: '回复者1',
                avatarSeed: 'rp-1-1',
                avatarUrl: null,
                isOfficial: false,
                officialBadge: null,
              },
              replyToUser: { id: 'comment-author-1', nickname: '评论者1' },
              mentions: [],
              hiddenByAuthor: false,
              hiddenAt: null,
            },
            {
              id: 'rp-tree-1-2',
              commentId,
              content: '评论 #1 的可见回复 B',
              createdAt: new Date(baseTime + 2000).toISOString(),
              author: {
                id: 'reply-author-2',
                nickname: '回复者2',
                avatarSeed: 'rp-1-2',
                avatarUrl: null,
                isOfficial: false,
                officialBadge: null,
              },
              replyToUser: { id: 'comment-author-1', nickname: '评论者1' },
              mentions: [],
              hiddenByAuthor: false,
              hiddenAt: null,
            },
            {
              id: 'rp-tree-1-hidden-1',
              commentId,
              content: '评论 #1 的已隐藏回复',
              createdAt: new Date(baseTime + 3000).toISOString(),
              author: {
                id: 'reply-author-3',
                nickname: '回复者3',
                avatarSeed: 'rp-1-h1',
                avatarUrl: null,
                isOfficial: false,
                officialBadge: null,
              },
              replyToUser: { id: 'comment-author-1', nickname: '评论者1' },
              mentions: [],
              hiddenByAuthor: true,
              hiddenAt: new Date(baseTime + 4000).toISOString(),
            },
          ]
        : [
            {
              id: `rp-tree-${commentNum}-1`,
              commentId,
              content: `评论 #${commentNum} 的二级回复 1`,
              createdAt: new Date(
                baseTime + commentNum * 10_000 + 1000,
              ).toISOString(),
              author: {
                id: `reply-author-${(commentNum % 4) + 1}`,
                nickname: `回复者${(commentNum % 4) + 1}`,
                avatarSeed: `rp-${commentNum}-1`,
                avatarUrl: null,
                isOfficial: false,
                officialBadge: null,
              },
              replyToUser: {
                id: `comment-author-${(commentNum % 6) + 1}`,
                nickname: `评论者${(commentNum % 6) + 1}`,
              },
              mentions: [],
              hiddenByAuthor: false,
              hiddenAt: null,
            },
            ...(commentNum < commentCount
              ? [
                  {
                    id: `rp-tree-${commentNum}-2`,
                    commentId,
                    content: `评论 #${commentNum} 的二级回复 2`,
                    createdAt: new Date(
                      baseTime + commentNum * 10_000 + 2000,
                    ).toISOString(),
                    author: {
                      id: `reply-author-${((commentNum + 1) % 4) + 1}`,
                      nickname: `回复者${((commentNum + 1) % 4) + 1}`,
                      avatarSeed: `rp-${commentNum}-2`,
                      avatarUrl: null,
                      isOfficial: false,
                      officialBadge: null,
                    },
                    replyToUser: {
                      id: `comment-author-${(commentNum % 6) + 1}`,
                      nickname: `评论者${(commentNum % 6) + 1}`,
                    },
                    mentions: [],
                    hiddenByAuthor: false,
                    hiddenAt: null,
                  },
                ]
              : []),
          ];

    return {
      id: commentId,
      postId: 'post-tree-perf',
      content: `顶层评论 #${commentNum}：长讨论帖评论树 memo 化基准内容`,
      createdAt: new Date(baseTime + commentNum * 10_000).toISOString(),
      author: {
        id: `comment-author-${(commentNum % 6) + 1}`,
        nickname: `评论者${(commentNum % 6) + 1}`,
        avatarSeed: `cm-tree-${commentNum}`,
        avatarUrl: null,
        isOfficial: false,
        officialBadge: null,
      },
      mentions: [],
      replies,
    };
  });
}

interface CommentTreePerfMetrics {
  postDetailRenders: number;
  commentItemRenders: number;
  renderedCommentIds: string[];
  replyItemRenders: number;
  renderedReplyIds: string[];
}

declare global {
  interface Window {
    __ATD_COMMENT_TREE_METRICS__?: CommentTreePerfMetrics;
    __ATD_RESET_COMMENT_TREE_METRICS__?: () => void;
  }
}

async function setupCommentTreeMocks(
  page: Page,
  options: {
    post: ReturnType<typeof buildMockPost>;
    comments: ReturnType<typeof buildBenchmarkComments>;
    holdViewResponse: Promise<void>;
  },
) {
  await page.addInitScript(() => {
    const metrics: CommentTreePerfMetrics = {
      postDetailRenders: 0,
      commentItemRenders: 0,
      renderedCommentIds: [],
      replyItemRenders: 0,
      renderedReplyIds: [],
    };
    window.__ATD_COMMENT_TREE_METRICS__ = metrics;
    window.__ATD_RESET_COMMENT_TREE_METRICS__ = () => {
      metrics.postDetailRenders = 0;
      metrics.commentItemRenders = 0;
      metrics.renderedCommentIds = [];
      metrics.replyItemRenders = 0;
      metrics.renderedReplyIds = [];
    };
    window.__ATD_PERF_HOOK__ = {
      onPostDetailRender: () => {
        metrics.postDetailRenders += 1;
      },
      onCommentItemRender: (commentId: string) => {
        metrics.commentItemRenders += 1;
        metrics.renderedCommentIds.push(commentId);
      },
      onReplyItemRender: (replyId: string) => {
        metrics.replyItemRenders += 1;
        metrics.renderedReplyIds.push(replyId);
      },
    };
  });

  await page.routeWebSocket('**/api/ws', (ws) => {
    ws.send(
      JSON.stringify({
        type: 'connected',
        userId: MOCK_AUTHOR.id,
        timestamp: new Date().toISOString(),
      }),
    );
  });

  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ authenticated: true, user: MOCK_AUTHOR }),
    }),
  );

  await page.route('**/api/auth/accounts', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        activeUserId: MOCK_AUTHOR.id,
        accounts: [
          {
            id: MOCK_AUTHOR.id,
            email: MOCK_AUTHOR.email,
            nickname: MOCK_AUTHOR.nickname,
            avatarSeed: MOCK_AUTHOR.avatarSeed,
            avatarUrl: null,
            isActive: true,
          },
        ],
      }),
    }),
  );

  await page.route('**/api/lists*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ lists: [] }),
    }),
  );

  await page.route('**/api/topics/following*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ topics: [] }),
    }),
  );

  await page.route('**/api/saved-searches*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ savedSearches: [] }),
    }),
  );

  await page.route('**/api/scheduled-posts*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ posts: [] }),
    }),
  );

  await page.route('**/api/starter-packs*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ starterPacks: [] }),
    }),
  );

  await page.route('**/api/admin/me*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ authenticated: false }),
    }),
  );

  await page.route('**/api/users/*/activity*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ posts: [], comments: [], likes: [] }),
    }),
  );

  await page.route('**/api/notifications/unread-count', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ notificationsUnread: 0, messagesUnread: 0 }),
    }),
  );

  await page.route('**/api/discover/topics*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ topics: [] }),
    }),
  );

  await page.route('**/api/discover/recommended-users*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ users: [] }),
    }),
  );

  await page.route('**/api/link-preview*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ preview: null }),
    }),
  );

  await page.route('**/api/posts/*/view', async (route) => {
    await options.holdViewResponse;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ viewsCount: options.post.viewsCount + 1 }),
    });
  });

  await page.route('**/api/posts/*/like', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        liked: true,
        likesCount: options.post.likesCount + 1,
      }),
    }),
  );

  await page.route('**/api/posts/*/comments/*/replies/*/hide', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ hiddenAt: new Date().toISOString() }),
    }),
  );

  await page.route('**/api/posts/*/comments/*/replies/*/unhide', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true }),
    }),
  );

  await page.route(
    /\/api\/posts\/[^/]+\/comments\/[^/]+\/replies$/,
    async (route) => {
      if (route.request().method() !== 'POST') {
        return route.continue();
      }
      const body = route.request().postDataJSON() as { content: string };
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          reply: {
            id: 'rp-tree-new-1',
            commentId: 'cm-tree-1',
            content: body.content,
            createdAt: new Date().toISOString(),
            author: {
              id: MOCK_AUTHOR.id,
              nickname: MOCK_AUTHOR.nickname,
              avatarSeed: MOCK_AUTHOR.avatarSeed,
              avatarUrl: null,
              isOfficial: true,
              officialBadge: '官方',
            },
            replyToUser: { id: 'comment-author-1', nickname: '评论者1' },
            mentions: [],
            hiddenByAuthor: false,
            hiddenAt: null,
          },
        }),
      });
    },
  );

  await page.route(
    new RegExp(`/api/posts/${options.post.id}(\\?.*)?$`),
    (route) => {
      if (route.request().method() !== 'GET') {
        return route.continue();
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          post: options.post,
          comments: options.comments,
          commentPagination: {
            totalTopLevel: options.comments.length,
            hiddenTopLevelCount: 0,
            sort: 'oldest',
            hasMore: false,
            nextCursor: null,
          },
          relatedPosts: [],
          threadPosts: [],
        }),
      });
    },
  );
}

test.describe('PostDetailView comment tree memoization', () => {
  test('skips re-rendering unaffected comments and replies on view writeback, like, reply toggle, and reply hide', async ({
    page,
  }) => {
    const mainPost = buildMockPost('post-tree-perf');
    const comments = buildBenchmarkComments(50);
    let releaseView!: () => void;
    const holdViewResponse = new Promise<void>((resolve) => {
      releaseView = resolve;
    });

    await setupCommentTreeMocks(page, {
      post: mainPost,
      comments,
      holdViewResponse,
    });

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/posts/${mainPost.id}`, { waitUntil: 'domcontentloaded' });

    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible();
    await expect(
      detailView.locator('section[aria-label="评论区"] > ul > li'),
    ).toHaveCount(50);

    // 1. Async viewsCount writeback (api.recordPostView) -> 0 comment/reply re-renders
    await page.evaluate(() => window.__ATD_RESET_COMMENT_TREE_METRICS__?.());
    const viewStart = Date.now();
    releaseView();
    await expect(detailView.getByText('257')).toBeVisible();
    const viewMs = Date.now() - viewStart;
    const afterView = await page.evaluate(() => ({
      ...window.__ATD_COMMENT_TREE_METRICS__,
    }));
    console.log(
      `[PERF-COMMENT-TREE] view writeback: detailRenders=${afterView.postDetailRenders}, commentRenders=${afterView.commentItemRenders}, replyRenders=${afterView.replyItemRenders}, durationMs=${viewMs}`,
    );
    expect(afterView.postDetailRenders).toBeGreaterThanOrEqual(1);
    expect(afterView.commentItemRenders).toBe(0);
    expect(afterView.replyItemRenders).toBe(0);

    // 2. Like main post -> 0 comment/reply re-renders
    await page.evaluate(() => window.__ATD_RESET_COMMENT_TREE_METRICS__?.());
    const likeStart = Date.now();
    await detailView.getByRole('button', { name: '点赞', exact: true }).click();
    await expect(
      detailView.getByRole('button', { name: '取消点赞', exact: true }),
    ).toContainText('43');
    const likeMs = Date.now() - likeStart;
    const afterLike = await page.evaluate(() => ({
      ...window.__ATD_COMMENT_TREE_METRICS__,
    }));
    console.log(
      `[PERF-COMMENT-TREE] like main post: detailRenders=${afterLike.postDetailRenders}, commentRenders=${afterLike.commentItemRenders}, replyRenders=${afterLike.replyItemRenders}, durationMs=${likeMs}`,
    );
    expect(afterLike.postDetailRenders).toBeGreaterThanOrEqual(1);
    expect(afterLike.commentItemRenders).toBe(0);
    expect(afterLike.replyItemRenders).toBe(0);

    // 3. Open inline reply on comment #1 -> only cm-tree-1 re-renders, 0 reply re-renders
    await page.evaluate(() => window.__ATD_RESET_COMMENT_TREE_METRICS__?.());
    const replyOpenStart = Date.now();
    await detailView
      .locator('#comment-cm-tree-1')
      .getByRole('button', { name: '回复' })
      .first()
      .click();
    await expect(
      detailView.getByTestId('reply-mention-textarea'),
    ).toBeVisible();
    const replyOpenMs = Date.now() - replyOpenStart;
    const afterReplyOpen = await page.evaluate(() => ({
      ...window.__ATD_COMMENT_TREE_METRICS__,
    }));
    console.log(
      `[PERF-COMMENT-TREE] open reply #1: detailRenders=${afterReplyOpen.postDetailRenders}, commentRenders=${afterReplyOpen.commentItemRenders}, renderedComments=${JSON.stringify(afterReplyOpen.renderedCommentIds)}, replyRenders=${afterReplyOpen.replyItemRenders}, durationMs=${replyOpenMs}`,
    );
    expect(afterReplyOpen.renderedCommentIds).toEqual(['cm-tree-1']);
    expect(afterReplyOpen.replyItemRenders).toBe(0);

    // 4. Switch inline reply target to comment #2 -> only cm-tree-1 and cm-tree-2 re-render
    await page.evaluate(() => window.__ATD_RESET_COMMENT_TREE_METRICS__?.());
    const replySwitchStart = Date.now();
    await detailView
      .locator('#comment-cm-tree-2')
      .getByRole('button', { name: '回复' })
      .first()
      .click();
    await expect(
      detailView
        .locator('#comment-cm-tree-2')
        .getByTestId('reply-mention-textarea'),
    ).toBeVisible();
    const replySwitchMs = Date.now() - replySwitchStart;
    const afterReplySwitch = await page.evaluate(() => ({
      ...window.__ATD_COMMENT_TREE_METRICS__,
    }));
    console.log(
      `[PERF-COMMENT-TREE] switch reply #1->#2: detailRenders=${afterReplySwitch.postDetailRenders}, commentRenders=${afterReplySwitch.commentItemRenders}, renderedComments=${JSON.stringify(afterReplySwitch.renderedCommentIds)}, replyRenders=${afterReplySwitch.replyItemRenders}, durationMs=${replySwitchMs}`,
    );
    expect(new Set(afterReplySwitch.renderedCommentIds)).toEqual(
      new Set(['cm-tree-1', 'cm-tree-2']),
    );
    expect(afterReplySwitch.replyItemRenders).toBe(0);

    // 5. Expand hidden replies on comment #1 -> only cm-tree-1 re-renders and only hidden reply mounts
    await page.evaluate(() => window.__ATD_RESET_COMMENT_TREE_METRICS__?.());
    const expandStart = Date.now();
    await detailView.getByTestId('toggle-hidden-replies-cm-tree-1').click();
    await expect(
      detailView.getByTestId('hidden-reply-item-rp-tree-1-hidden-1'),
    ).toBeVisible();
    const expandMs = Date.now() - expandStart;
    const afterExpand = await page.evaluate(() => ({
      ...window.__ATD_COMMENT_TREE_METRICS__,
    }));
    console.log(
      `[PERF-COMMENT-TREE] expand hidden replies #1: detailRenders=${afterExpand.postDetailRenders}, commentRenders=${afterExpand.commentItemRenders}, renderedComments=${JSON.stringify(afterExpand.renderedCommentIds)}, replyRenders=${afterExpand.replyItemRenders}, renderedReplies=${JSON.stringify(afterExpand.renderedReplyIds)}, durationMs=${expandMs}`,
    );
    expect(afterExpand.renderedCommentIds).toEqual(['cm-tree-1']);
    expect(afterExpand.renderedReplyIds).toEqual(['rp-tree-1-hidden-1']);

    // 6. Hide a single reply on comment #1 -> unaffected 49 comments and sibling visible reply rp-tree-1-2 skip re-render
    await page.evaluate(() => window.__ATD_RESET_COMMENT_TREE_METRICS__?.());
    const hideReplyStart = Date.now();
    await detailView
      .getByTestId('reply-actions-menu-trigger-rp-tree-1-1')
      .click();
    await detailView.getByTestId('hide-reply-btn-rp-tree-1-1').click();
    await expect(
      detailView.getByTestId('hidden-reply-item-rp-tree-1-1'),
    ).toBeVisible();
    const hideReplyMs = Date.now() - hideReplyStart;
    const afterHideReply = await page.evaluate(() => ({
      ...window.__ATD_COMMENT_TREE_METRICS__,
    }));
    console.log(
      `[PERF-COMMENT-TREE] hide reply rp-tree-1-1: detailRenders=${afterHideReply.postDetailRenders}, commentRenders=${afterHideReply.commentItemRenders}, renderedComments=${JSON.stringify(Array.from(new Set(afterHideReply.renderedCommentIds)))}, replyRenders=${afterHideReply.replyItemRenders}, renderedReplies=${JSON.stringify(afterHideReply.renderedReplyIds)}, durationMs=${hideReplyMs}`,
    );
    expect(new Set(afterHideReply.renderedCommentIds)).toEqual(
      new Set(['cm-tree-1']),
    );
    expect(afterHideReply.renderedReplyIds).not.toContain('rp-tree-1-2');
    expect(afterHideReply.renderedReplyIds).not.toContain('rp-tree-2-1');

    if (process.env.CAPTURE_SCREENSHOT) {
      await page.screenshot({
        path: process.env.CAPTURE_SCREENSHOT,
        fullPage: false,
      });
    }
  });

  test('highlights deep-linked reply and submits inline reply without re-rendering unaffected comments', async ({
    page,
  }) => {
    const mainPost = buildMockPost('post-tree-perf');
    const comments = buildBenchmarkComments(20);

    await setupCommentTreeMocks(page, {
      post: mainPost,
      comments,
      holdViewResponse: Promise.resolve(),
    });

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/posts/${mainPost.id}?commentId=rp-tree-1-2`, {
      waitUntil: 'domcontentloaded',
    });

    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible();
    await expect(detailView.locator('#comment-rp-tree-1-2')).toHaveAttribute(
      'data-highlighted',
      'true',
    );
    await expect(detailView.locator('#comment-cm-tree-2')).not.toHaveAttribute(
      'data-highlighted',
      'true',
    );

    // Open reply on cm-tree-1 and submit -> only cm-tree-1 updates
    await detailView
      .locator('#comment-cm-tree-1')
      .getByRole('button', { name: '回复' })
      .first()
      .click();
    const replyBox = detailView.getByTestId('reply-mention-textarea');
    await expect(replyBox).toBeVisible();
    await replyBox.fill('验证 memo 化后的行内回复提交');

    await page.evaluate(() => window.__ATD_RESET_COMMENT_TREE_METRICS__?.());
    await replyBox.press('Control+Enter');
    await expect(detailView.locator('#comment-rp-tree-new-1')).toBeVisible();
    await expect(detailView.locator('#comment-rp-tree-new-1')).toContainText(
      '验证 memo 化后的行内回复提交',
    );

    const afterSubmit = await page.evaluate(() => ({
      ...window.__ATD_COMMENT_TREE_METRICS__,
    }));
    expect(new Set(afterSubmit.renderedCommentIds)).toEqual(
      new Set(['cm-tree-1']),
    );
    expect(afterSubmit.renderedReplyIds).toEqual(['rp-tree-new-1']);
  });
});
