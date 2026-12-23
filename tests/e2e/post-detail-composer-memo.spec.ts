import { expect, type Page, test } from '@playwright/test';

const MOCK_USER = {
  id: 'user-detail-perf',
  email: 'detail-perf@example.com',
  nickname: 'PerfTester',
  bio: 'PostDetailView performance tester',
  avatarSeed: 'perf-seed',
  avatarUrl: null,
  isAdmin: false,
  isOfficial: false,
  officialBadge: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const MENTION_CANDIDATE = {
  id: 'user-alice',
  nickname: 'AliceDev',
  avatarSeed: 'alice-seed',
  avatarUrl: null,
  isOfficial: false,
  officialBadge: null,
  bio: 'Frontend Engineer',
};

const SVG_DATA_URL =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="%233b82f6"/></svg>';

function buildMockPost(
  id: string,
  options?: { withPoll?: boolean; withImage?: boolean },
) {
  const now = Date.now();
  return {
    id,
    content: `主贴内容 ${id}：讨论 #React性能优化 与 #前端架构，欢迎 @AliceDev 一起交流！`,
    tags: ['React性能优化', '前端架构'],
    imageUrl: options?.withImage ? SVG_DATA_URL : undefined,
    images: options?.withImage
      ? [{ url: SVG_DATA_URL, alt: '性能测试配图' }]
      : [],
    poll: options?.withPoll
      ? {
          id: `poll-${id}`,
          multiple: false,
          expiresAt: new Date(now + 24 * 3600_000).toISOString(),
          expired: false,
          voted: false,
          votesCount: 12,
          votersCount: 12,
          ownOptionIds: [],
          options: [
            {
              id: 'opt-1',
              position: 0,
              label: '拆分独立表单组件',
              votesCount: 8,
            },
            {
              id: 'opt-2',
              position: 1,
              label: '稳定 memo 回调',
              votesCount: 4,
            },
          ],
        }
      : null,
    createdAt: new Date(now - 3600_000).toISOString(),
    updatedAt: new Date(now - 3600_000).toISOString(),
    author: {
      id: 'author-main',
      nickname: '主贴作者',
      avatarSeed: 'author-main',
      avatarUrl: null,
      isOfficial: true,
      officialBadge: '官方',
    },
    mentions: [
      {
        userId: MENTION_CANDIDATE.id,
        nickname: MENTION_CANDIDATE.nickname,
        matchedText: MENTION_CANDIDATE.nickname,
        isOfficial: false,
        officialBadge: null,
      },
    ],
    likesCount: 42,
    commentsCount: 40,
    bookmarksCount: 8,
    sharesCount: 3,
    viewsCount: 256,
    likedByMe: false,
    bookmarkedByMe: false,
    canReply: true,
    feedbackTicket: null,
  };
}

function buildMockComments(count: number, repliesCount: number) {
  const baseTime = Date.now() - 3600_000;
  return Array.from({ length: count }, (_, idx) => {
    const commentId = `cm-perf-${idx + 1}`;
    const replies =
      idx === 0
        ? Array.from({ length: repliesCount }, (_, rIdx) => ({
            id: `rp-perf-${rIdx + 1}`,
            commentId,
            content: `二级回复 #${rIdx + 1}：同意 #React性能优化 的建议 @AliceDev`,
            createdAt: new Date(baseTime + (rIdx + 1) * 1000).toISOString(),
            author: {
              id: `reply-author-${(rIdx % 4) + 1}`,
              nickname: `回复者${(rIdx % 4) + 1}`,
              avatarSeed: `rp-seed-${rIdx + 1}`,
              avatarUrl: null,
              isOfficial: false,
              officialBadge: null,
            },
            replyToUser: {
              id: 'comment-author-1',
              nickname: '评论者1',
            },
            mentions: [
              {
                userId: MENTION_CANDIDATE.id,
                nickname: MENTION_CANDIDATE.nickname,
                matchedText: MENTION_CANDIDATE.nickname,
                isOfficial: false,
                officialBadge: null,
              },
            ],
          }))
        : [];
    return {
      id: commentId,
      postId: 'post-detail-1',
      content: `顶层评论 #${idx + 1}：分享 #前端架构 调优经验 @AliceDev`,
      createdAt: new Date(baseTime + idx * 10_000).toISOString(),
      author: {
        id: `comment-author-${(idx % 6) + 1}`,
        nickname: `评论者${(idx % 6) + 1}`,
        avatarSeed: `cm-seed-${idx + 1}`,
        avatarUrl: null,
        isOfficial: false,
        officialBadge: null,
      },
      mentions: [
        {
          userId: MENTION_CANDIDATE.id,
          nickname: MENTION_CANDIDATE.nickname,
          matchedText: MENTION_CANDIDATE.nickname,
          isOfficial: false,
          officialBadge: null,
        },
      ],
      replies,
    };
  });
}

function buildRelatedPosts(count: number) {
  const baseTime = Date.now() - 7200_000;
  return Array.from({ length: count }, (_, idx) => ({
    ...buildMockPost(`related-post-${idx + 1}`),
    content: `相关推荐帖子 #${idx + 1}：深入理解 React.memo 与组件边界拆分 #React性能优化`,
    createdAt: new Date(baseTime - idx * 60_000).toISOString(),
  }));
}

interface DetailPerfMetrics {
  postDetailRenders: number;
  hashtagTextRenders: number;
  hashtagTextParses: number;
  postPollCardRenders: number;
  postImagesGridRenders: number;
  relatedPostsListRenders: number;
}

declare global {
  interface Window {
    __ATD_DETAIL_METRICS__?: DetailPerfMetrics;
    __ATD_RESET_DETAIL_METRICS__?: () => void;
  }
}

async function setupDetailMocks(
  page: Page,
  options: {
    mainPost: ReturnType<typeof buildMockPost>;
    secondPost?: ReturnType<typeof buildMockPost>;
    comments: ReturnType<typeof buildMockComments>;
    relatedPosts: ReturnType<typeof buildRelatedPosts>;
  },
) {
  await page.addInitScript(() => {
    const metrics: DetailPerfMetrics = {
      postDetailRenders: 0,
      hashtagTextRenders: 0,
      hashtagTextParses: 0,
      postPollCardRenders: 0,
      postImagesGridRenders: 0,
      relatedPostsListRenders: 0,
    };
    window.__ATD_DETAIL_METRICS__ = metrics;
    window.__ATD_RESET_DETAIL_METRICS__ = () => {
      metrics.postDetailRenders = 0;
      metrics.hashtagTextRenders = 0;
      metrics.hashtagTextParses = 0;
      metrics.postPollCardRenders = 0;
      metrics.postImagesGridRenders = 0;
      metrics.relatedPostsListRenders = 0;
    };
    window.__ATD_PERF_HOOK__ = {
      onPostDetailRender: () => {
        metrics.postDetailRenders += 1;
      },
      onHashtagTextRender: () => {
        metrics.hashtagTextRenders += 1;
      },
      onHashtagTextParse: () => {
        metrics.hashtagTextParses += 1;
      },
      onPostPollCardRender: () => {
        metrics.postPollCardRenders += 1;
      },
      onPostImagesGridRender: () => {
        metrics.postImagesGridRenders += 1;
      },
      onRelatedPostsListRender: () => {
        metrics.relatedPostsListRenders += 1;
      },
    };
  });

  await page.routeWebSocket('**/api/ws', (ws) => {
    ws.send(
      JSON.stringify({
        type: 'connected',
        userId: MOCK_USER.id,
        timestamp: new Date().toISOString(),
      }),
    );
  });

  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ authenticated: true, user: MOCK_USER }),
    }),
  );

  await page.route('**/api/auth/accounts', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        activeUserId: MOCK_USER.id,
        accounts: [
          {
            id: MOCK_USER.id,
            email: MOCK_USER.email,
            nickname: MOCK_USER.nickname,
            avatarSeed: MOCK_USER.avatarSeed,
            avatarUrl: null,
            isActive: true,
          },
        ],
      }),
    }),
  );

  await page.route('**/api/admin/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ authenticated: false }),
    }),
  );

  await page.route('**/api/lists', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ lists: [] }),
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
      body: JSON.stringify({
        topics: [
          { tag: 'React性能优化', postsCount: 15 },
          { tag: '前端架构', postsCount: 9 },
        ],
      }),
    }),
  );

  await page.route('**/api/discover/recommended-users*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ users: [] }),
    }),
  );

  await page.route('**/api/users/mention-candidates*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ users: [MENTION_CANDIDATE] }),
    }),
  );

  await page.route('**/api/posts?*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        posts: options.relatedPosts,
        total: options.relatedPosts.length,
        siteName: 'dev社区',
      }),
    }),
  );

  await page.route(`**/api/posts/${options.mainPost.id}/view`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ viewsCount: options.mainPost.viewsCount + 1 }),
    }),
  );

  await page.route(`**/api/posts/${options.mainPost.id}`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        post: options.mainPost,
        comments: options.comments,
        commentPagination: {
          totalTopLevel: options.comments.length,
          hasMore: false,
          nextCursor: null,
        },
      }),
    }),
  );

  if (options.secondPost) {
    const second = options.secondPost;
    await page.route(`**/api/posts/${second.id}/view`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ viewsCount: second.viewsCount + 1 }),
      }),
    );
    await page.route(`**/api/posts/${second.id}`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          post: second,
          comments: [],
          commentPagination: {
            totalTopLevel: 0,
            hasMore: false,
            nextCursor: null,
          },
        }),
      }),
    );
  }
}

test.describe('PostDetailView composer isolation & memoization', () => {
  test('typing 20 chars in comment and reply composers causes 0 PostDetailView/HashtagText/PostPollCard/RelatedPostsList re-renders and preserves all behaviors', async ({
    page,
  }) => {
    const mainPost = buildMockPost('post-detail-1', { withPoll: true });
    const relatedPosts = buildRelatedPosts(5);
    const comments = buildMockComments(30, 10);

    await setupDetailMocks(page, {
      mainPost,
      secondPost: relatedPosts[0],
      comments,
      relatedPosts,
    });

    let failNextComment = true;
    await page.route(`**/api/posts/${mainPost.id}/comments`, async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue();
        return;
      }
      if (failNextComment) {
        failNextComment = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: '模拟评论提交失败' }),
        });
        return;
      }
      const body = route.request().postDataJSON() as { content: string };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          comment: {
            id: 'cm-new-1',
            postId: mainPost.id,
            content: body.content,
            createdAt: new Date().toISOString(),
            author: {
              id: MOCK_USER.id,
              nickname: MOCK_USER.nickname,
              avatarSeed: MOCK_USER.avatarSeed,
              avatarUrl: null,
              isOfficial: false,
              officialBadge: null,
            },
            mentions: [],
            replies: [],
          },
        }),
      });
    });

    let failNextReply = true;
    await page.route('**/api/posts/*/comments/*/replies', async (route) => {
      if (failNextReply) {
        failNextReply = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: '模拟回复提交失败' }),
        });
        return;
      }
      const body = route.request().postDataJSON() as { content: string };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          reply: {
            id: 'rp-new-1',
            commentId: 'cm-perf-1',
            content: body.content,
            createdAt: new Date().toISOString(),
            author: {
              id: MOCK_USER.id,
              nickname: MOCK_USER.nickname,
              avatarSeed: MOCK_USER.avatarSeed,
              avatarUrl: null,
              isOfficial: false,
              officialBadge: null,
            },
            replyToUser: {
              id: 'comment-author-1',
              nickname: '评论者1',
            },
            mentions: [],
          },
        }),
      });
    });

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/posts/${mainPost.id}`);

    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible();
    await expect(
      detailView.locator('section[aria-label="评论区"] > ul > li'),
    ).toHaveCount(30);
    await expect(
      detailView.getByTestId(`post-poll-card-${mainPost.id}`),
    ).toBeVisible();
    await expect(
      detailView.locator('aside[aria-label="相关推荐"] ul > li'),
    ).toHaveCount(4);

    // Wait for recordPostView microtask to settle
    await page.waitForTimeout(150);

    // 1. Typing 20 characters into CommentComposer
    await page.evaluate(() => window.__ATD_RESET_DETAIL_METRICS__?.());
    const commentBox = detailView.getByTestId('comment-mention-textarea');
    await commentBox.click();
    const commentTypeStart = Date.now();
    await commentBox.pressSequentially('1234567890abcdefghij', { delay: 5 });
    const commentTypeMs = Date.now() - commentTypeStart;

    const afterCommentType = await page.evaluate(() => ({
      ...window.__ATD_DETAIL_METRICS__,
    }));
    console.log(
      `[PERF-DETAIL] 20-char comment typing: detailRenders=${afterCommentType.postDetailRenders}, hashtagRenders=${afterCommentType.hashtagTextRenders}, hashtagParses=${afterCommentType.hashtagTextParses}, pollRenders=${afterCommentType.postPollCardRenders}, relatedRenders=${afterCommentType.relatedPostsListRenders}, durationMs=${commentTypeMs}`,
    );

    expect(afterCommentType.postDetailRenders).toBe(0);
    expect(afterCommentType.hashtagTextRenders).toBe(0);
    expect(afterCommentType.hashtagTextParses).toBe(0);
    expect(afterCommentType.postPollCardRenders).toBe(0);
    expect(afterCommentType.relatedPostsListRenders).toBe(0);
    await expect(detailView.getByText('20/1000')).toBeVisible();

    // 2. Clicking "@提及" button inserts "@" and triggers mention popover
    await detailView.getByRole('button', { name: '插入 @提及' }).click();
    await expect(commentBox).toHaveValue('1234567890abcdefghij @');
    const mentionPopover = detailView.getByTestId('mention-popover');
    await expect(mentionPopover).toBeVisible({ timeout: 5000 });
    await mentionPopover
      .getByTestId(`mention-option-${MENTION_CANDIDATE.id}`)
      .click();
    await expect(commentBox).toHaveValue('1234567890abcdefghij @AliceDev ');

    // 3. Submit failure preserves draft; submit success clears draft
    await commentBox.press('Control+Enter');
    await expect(detailView.getByText('模拟评论提交失败')).toBeVisible();
    await expect(commentBox).toHaveValue('1234567890abcdefghij @AliceDev ');

    await commentBox.press('Control+Enter');
    await expect(commentBox).toHaveValue('');
    await expect(
      detailView
        .locator('section[aria-label="评论区"]')
        .getByText('1234567890abcdefghij'),
    ).toBeVisible();

    // 4. Opening inline reply box hits React.memo on HashtagText, PostPollCard, and RelatedPostsList
    await page.evaluate(() => window.__ATD_RESET_DETAIL_METRICS__?.());
    const firstComment = detailView
      .locator('section[aria-label="评论区"] > ul > li')
      .first();
    await firstComment.getByRole('button', { name: '回复' }).first().click();

    const replyBox = detailView.getByTestId('reply-mention-textarea');
    await expect(replyBox).toBeVisible();

    const afterReplyOpen = await page.evaluate(() => ({
      ...window.__ATD_DETAIL_METRICS__,
    }));
    console.log(
      `[PERF-DETAIL] open inline reply: detailRenders=${afterReplyOpen.postDetailRenders}, hashtagRenders=${afterReplyOpen.hashtagTextRenders}, pollRenders=${afterReplyOpen.postPollCardRenders}, relatedRenders=${afterReplyOpen.relatedPostsListRenders}`,
    );
    expect(afterReplyOpen.hashtagTextRenders).toBe(0);
    expect(afterReplyOpen.postPollCardRenders).toBe(0);
    expect(afterReplyOpen.relatedPostsListRenders).toBe(0);

    // 5. Typing 20 characters into InlineReplyComposer causes 0 parent/sibling re-renders
    await page.evaluate(() => window.__ATD_RESET_DETAIL_METRICS__?.());
    const replyTypeStart = Date.now();
    await replyBox.pressSequentially('reply1234567890abcde', { delay: 5 });
    const replyTypeMs = Date.now() - replyTypeStart;

    const afterReplyType = await page.evaluate(() => ({
      ...window.__ATD_DETAIL_METRICS__,
    }));
    console.log(
      `[PERF-DETAIL] 20-char reply typing: detailRenders=${afterReplyType.postDetailRenders}, hashtagRenders=${afterReplyType.hashtagTextRenders}, hashtagParses=${afterReplyType.hashtagTextParses}, pollRenders=${afterReplyType.postPollCardRenders}, relatedRenders=${afterReplyType.relatedPostsListRenders}, durationMs=${replyTypeMs}`,
    );
    expect(afterReplyType.postDetailRenders).toBe(0);
    expect(afterReplyType.hashtagTextRenders).toBe(0);
    expect(afterReplyType.hashtagTextParses).toBe(0);
    expect(afterReplyType.postPollCardRenders).toBe(0);
    expect(afterReplyType.relatedPostsListRenders).toBe(0);

    // 6. Reply submit failure preserves draft; switching reply target resets draft; submit success inserts reply
    await replyBox.press('Control+Enter');
    await expect(detailView.getByText('模拟回复提交失败')).toBeVisible();
    await expect(replyBox).toHaveValue('reply1234567890abcde');

    // Switch reply target to second comment -> draft resets cleanly
    const secondComment = detailView
      .locator('section[aria-label="评论区"] > ul > li')
      .nth(1);
    await secondComment.getByRole('button', { name: '回复' }).first().click();
    await expect(detailView.getByTestId('reply-mention-textarea')).toHaveValue(
      '',
    );

    // Switch back to first comment and submit successfully
    await firstComment.getByRole('button', { name: '回复' }).first().click();
    const freshReplyBox = detailView.getByTestId('reply-mention-textarea');
    await freshReplyBox.fill('成功提交的二级回复内容');
    await freshReplyBox.press('Control+Enter');
    await expect(detailView.getByTestId('reply-mention-textarea')).toHaveCount(
      0,
    );
    await expect(
      firstComment.getByText('成功提交的二级回复内容'),
    ).toBeVisible();

    // 7. Switching post resets top-level comment draft via key={post.id}
    await commentBox.fill('未提交的草稿文本');
    await expect(commentBox).toHaveValue('未提交的草稿文本');
    await detailView
      .locator('aside[aria-label="相关推荐"] ul > li a')
      .first()
      .click();
    await expect(page).toHaveURL(/\/posts\/related-post-1/);
    await expect(
      detailView.getByTestId('comment-mention-textarea'),
    ).toHaveValue('');
  });

  test('PostImagesGrid skips re-renders while typing in CommentComposer and toggling reply box', async ({
    page,
  }) => {
    const mainPost = buildMockPost('post-detail-img-1', { withImage: true });
    const relatedPosts = buildRelatedPosts(3);
    const comments = buildMockComments(5, 2);

    await setupDetailMocks(page, {
      mainPost,
      comments,
      relatedPosts,
    });

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/posts/${mainPost.id}`);

    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible();
    await expect(detailView.getByTestId('post-images-grid')).toBeVisible();
    await page.waitForTimeout(150);

    await page.evaluate(() => window.__ATD_RESET_DETAIL_METRICS__?.());
    const commentBox = detailView.getByTestId('comment-mention-textarea');
    await commentBox.click();
    await commentBox.pressSequentially('image-post-typing-12', { delay: 5 });

    // Open inline reply box (triggers PostDetailView render, PostImagesGrid must hit React.memo)
    await detailView
      .locator('section[aria-label="评论区"] > ul > li')
      .first()
      .getByRole('button', { name: '回复' })
      .first()
      .click();
    await expect(
      detailView.getByTestId('reply-mention-textarea'),
    ).toBeVisible();

    const metrics = await page.evaluate(() => ({
      ...window.__ATD_DETAIL_METRICS__,
    }));
    expect(metrics.postImagesGridRenders).toBe(0);
    expect(metrics.hashtagTextRenders).toBe(0);
    expect(metrics.relatedPostsListRenders).toBe(0);
  });
});
