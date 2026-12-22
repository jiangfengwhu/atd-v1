import { type APIRequestContext, expect, test } from '@playwright/test';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

function makeSuffix(): string {
  return Math.random().toString(36).slice(2, 6);
}

async function loginUser(
  request: APIRequestContext,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendJson = await sendRes.json();
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

test.describe
  .serial('新增 @提及 通知类型与动态/评论统一富文本渲染', () => {
    test('1. 动态/评论/回复 @提及 通知分发、去重、官方反馈隔离及删帖清理', async ({
      browser,
    }) => {
      const suffix = makeSuffix();
      const ctxAuthor = await browser.newContext();
      const ctxMentioned = await browser.newContext();
      const ctxCommenter = await browser.newContext();
      const ctxThirdParty = await browser.newContext();

      try {
        const author = await loginUser(
          ctxAuthor.request,
          makeEmail('mention-author'),
          `Author_${suffix}`,
        );
        const mentioned = await loginUser(
          ctxMentioned.request,
          makeEmail('mention-target'),
          `Target_${suffix}`,
        );
        const commenter = await loginUser(
          ctxCommenter.request,
          makeEmail('mention-commenter'),
          `Commenter_${suffix}`,
        );
        const thirdParty = await loginUser(
          ctxThirdParty.request,
          makeEmail('mention-third'),
          `Third_${suffix}`,
        );

        // 1) 发布动态提及普通用户、自己与 @官方反馈
        const postRes = await ctxAuthor.request.post('/api/posts', {
          data: {
            content: `请 @${mentioned.nickname} 和 @${author.nickname} 一起看下，并 @官方反馈 跟进这个需求 #提及测试`,
          },
        });
        expect(postRes.status()).toBe(201);
        const postJson = await postRes.json();
        const postId = postJson.post.id as string;

        // 官方反馈工单仍正常创建
        expect(postJson.post.feedbackTicket).toBeTruthy();
        expect(postJson.post.feedbackTicket.status).toBe('pending');

        // 被提及普通用户收到 mention 通知，未读计数 +1
        const mentionedUnread = await (
          await ctxMentioned.request.get('/api/notifications/unread-count')
        ).json();
        expect(mentionedUnread.unreadByType.mention).toBe(1);
        expect(mentionedUnread.notificationsUnread).toBe(1);

        const mentionedList = await (
          await ctxMentioned.request.get('/api/notifications?type=mention')
        ).json();
        expect(mentionedList.notifications.length).toBe(1);
        expect(mentionedList.notifications[0].type).toBe('mention');
        expect(mentionedList.notifications[0].post?.id).toBe(postId);
        expect(mentionedList.notifications[0].commentId).toBeNull();

        // 自我提及不会发送通知
        const authorInitialUnread = await (
          await ctxAuthor.request.get('/api/notifications/unread-count')
        ).json();
        expect(authorInitialUnread.unreadByType.mention).toBe(0);

        // 2) 评论中提及动态作者 + 第三方用户 + @官方反馈
        const commentRes = await ctxCommenter.request.post(
          `/api/posts/${postId}/comments`,
          {
            data: {
              content: `同步 @${author.nickname} @${thirdParty.nickname} @官方反馈 #评论话题 https://example.com/comment-doc`,
            },
          },
        );
        expect(commentRes.status()).toBe(201);
        const commentJson = await commentRes.json();
        const commentId = commentJson.comment.id as string;
        expect(commentJson.comment.mentions.length).toBe(3);

        // 动态作者仅收到 1 条 comment 通知，不得收到重复 mention 通知
        const authorAfterComment = await (
          await ctxAuthor.request.get('/api/notifications/unread-count')
        ).json();
        expect(authorAfterComment.unreadByType.comment).toBe(1);
        expect(authorAfterComment.unreadByType.mention).toBe(0);

        // 第三方用户收到 1 条带 commentId 的 mention 通知
        const thirdAfterComment = await (
          await ctxThirdParty.request.get('/api/notifications/unread-count')
        ).json();
        expect(thirdAfterComment.unreadByType.mention).toBe(1);
        const thirdNotifs = await (
          await ctxThirdParty.request.get('/api/notifications?type=mention')
        ).json();
        expect(thirdNotifs.notifications[0].commentId).toBe(commentId);
        expect(thirdNotifs.notifications[0].post?.id).toBe(postId);

        // 3) 回复中提及动态作者、父评论作者、replyToUser 和新提及的第三方用户
        const replyRes = await ctxThirdParty.request.post(
          `/api/posts/${postId}/comments/${commentId}/replies`,
          {
            data: {
              content: `回复 @${author.nickname} @${commenter.nickname} 拉入 @${mentioned.nickname} #回复话题 https://example.com/reply-doc`,
              replyToUserId: commenter.id,
            },
          },
        );
        expect(replyRes.status()).toBe(201);
        const replyJson = await replyRes.json();
        expect(replyJson.reply.mentions.length).toBe(3);

        // 父评论作者（也是 replyToUser）仅收到 comment 通知，不重复收到 mention 通知
        const commenterAfterReply = await (
          await ctxCommenter.request.get('/api/notifications/unread-count')
        ).json();
        expect(commenterAfterReply.unreadByType.comment).toBe(1);
        expect(commenterAfterReply.unreadByType.mention).toBe(0);

        // 动态作者仅收到 comment 通知，不重复收到 mention 通知
        const authorAfterReply = await (
          await ctxAuthor.request.get('/api/notifications/unread-count')
        ).json();
        expect(authorAfterReply.unreadByType.comment).toBe(2);
        expect(authorAfterReply.unreadByType.mention).toBe(0);

        // 新被提及的 mentioned 用户收到第 2 条 mention 通知（来自回复）
        const mentionedAfterReply = await (
          await ctxMentioned.request.get('/api/notifications/unread-count')
        ).json();
        expect(mentionedAfterReply.unreadByType.mention).toBe(2);

        // 4) GET /api/posts/:id 返回评论与回复的 mentions 元数据
        const detailJson = await (
          await ctxMentioned.request.get(`/api/posts/${postId}`)
        ).json();
        expect(detailJson.comments.length).toBe(1);
        expect(detailJson.comments[0].mentions.length).toBe(3);
        expect(detailJson.comments[0].replies.length).toBe(1);
        expect(detailJson.comments[0].replies[0].mentions.length).toBe(3);

        // 5) 删除动态后清理 notifications 与 comment_mentions 并同步未读数
        const delRes = await ctxAuthor.request.delete(`/api/posts/${postId}`);
        expect(delRes.status()).toBe(200);

        const mentionedAfterDelete = await (
          await ctxMentioned.request.get('/api/notifications/unread-count')
        ).json();
        expect(mentionedAfterDelete.unreadByType.mention).toBe(0);
        expect(mentionedAfterDelete.notificationsUnread).toBe(0);

        const thirdAfterDelete = await (
          await ctxThirdParty.request.get('/api/notifications/unread-count')
        ).json();
        expect(thirdAfterDelete.unreadByType.mention).toBe(0);
      } finally {
        await ctxAuthor.close();
        await ctxMentioned.close();
        await ctxCommenter.close();
        await ctxThirdParty.close();
      }
    });

    test('2. NotificationsView @提及 筛选与标为已读 + PostDetailDialog 评论与回复富文本渲染', async ({
      page,
      browser,
    }) => {
      const suffix = makeSuffix();
      await page.setViewportSize({ width: 1440, height: 900 });

      const ctxAuthor = await browser.newContext();
      const ctxCommenter = await browser.newContext();
      try {
        const viewer = await loginUser(
          page.request,
          makeEmail('ui-viewer'),
          `UIViewer_${suffix}`,
        );
        await loginUser(
          ctxAuthor.request,
          makeEmail('ui-author'),
          `UIAuthor_${suffix}`,
        );
        const commenter = await loginUser(
          ctxCommenter.request,
          makeEmail('ui-commenter'),
          `UICommenter_${suffix}`,
        );

        // 创建一条提及 viewer 的动态
        const postRes = await ctxAuthor.request.post('/api/posts', {
          data: {
            content: `欢迎 @${viewer.nickname} 参与本次富文本评审 #前端体验`,
          },
        });
        expect(postRes.status()).toBe(201);
        const postId = (await postRes.json()).post.id as string;

        // 评论者发表含 @mention、#hashtag 和 URL 的评论
        const commentRes = await ctxCommenter.request.post(
          `/api/posts/${postId}/comments`,
          {
            data: {
              content: `请 @${viewer.nickname} 查看 #评论富文本 文档 https://example.com/spec`,
            },
          },
        );
        expect(commentRes.status()).toBe(201);
        const commentId = (await commentRes.json()).comment.id as string;

        // 作者发表含 @mention、#hashtag 和 URL 的回复
        const replyRes = await ctxAuthor.request.post(
          `/api/posts/${postId}/comments/${commentId}/replies`,
          {
            data: {
              content: `收到，已同步 @${viewer.nickname} 关注 #回复富文本 https://example.com/reply`,
              replyToUserId: commenter.id,
            },
          },
        );
        expect(replyRes.status()).toBe(201);

        // 打开通知中心
        await page.goto('/notifications');
        const mentionTab = page.getByRole('tab', { name: /@提及/ });
        await expect(mentionTab).toBeVisible({ timeout: 10000 });
        await expect(mentionTab).toContainText('3');

        // 校验全部列表里区分动态提及与评论提及文案
        await expect(page.getByText('在动态中提及了你').first()).toBeVisible();
        await expect(page.getByText('在评论中提及了你').first()).toBeVisible();

        if (process.env.CAPTURE_SCREENSHOTS === '1') {
          await page.screenshot({
            path: '/tmp/notifications-mention-before-read.png',
          });
        }

        // 点击 @提及 标签筛选时不自动标为已读，点击「将本分类标为已读」后再标为已读
        await mentionTab.click();
        await expect(mentionTab).toHaveAttribute('aria-selected', 'true');
        await expect(mentionTab).toContainText('3');

        const markCategoryReadBtn = page.getByRole('button', {
          name: '将本分类标为已读',
        });
        await expect(markCategoryReadBtn).toBeVisible();
        const readMentionPromise = page.waitForResponse(
          (r) =>
            r.url().includes('/api/notifications/read') &&
            r.request().method() === 'POST',
        );
        await markCategoryReadBtn.click();
        expect((await readMentionPromise).status()).toBe(200);

        await expect
          .poll(
            async () =>
              (
                await (
                  await page.request.get('/api/notifications/unread-count')
                ).json()
              ).unreadByType.mention,
          )
          .toBe(0);

        // 点击通知卡片打开目标动态详情页
        await page.getByText('在评论中提及了你').first().click();
        const detailView = page.getByTestId('post-detail-view');
        await expect(detailView).toBeVisible({ timeout: 10000 });

        // 校验正文、评论与回复中的可点击 @mention、#hashtag 和外部链接
        const mentionTags = detailView.locator('[data-testid="mention-tag"]');
        await expect(mentionTags).toHaveCount(3); // 动态正文 1 个 + 评论 1 个 + 回复 1 个

        // 校验评论与回复中的可点击 #hashtag 链接
        const commentTagLink = detailView.getByRole('link', {
          name: '#评论富文本',
        });
        const replyTagLink = detailView.getByRole('link', {
          name: '#回复富文本',
        });
        await expect(commentTagLink).toBeVisible();
        await expect(replyTagLink).toBeVisible();

        // 校验评论与回复中的外部链接在新标签页打开
        const commentLink = detailView.getByRole('link', {
          name: 'https://example.com/spec',
        });
        const replyLink = detailView.getByRole('link', {
          name: 'https://example.com/reply',
        });
        await expect(commentLink).toHaveAttribute('target', '_blank');
        await expect(replyLink).toHaveAttribute('target', '_blank');

        if (process.env.CAPTURE_SCREENSHOTS === '1') {
          await page.screenshot({
            path: '/tmp/post-detail-rich-text-comments.png',
          });
        }

        // 悬停评论中的 @mention 显示资料卡
        await mentionTags.nth(1).hover();
        await expect(page.getByText(viewer.nickname).first()).toBeVisible();

        // 点击评论中的 #评论富文本 跳转话题页并按话题筛选信息流
        await commentTagLink.click();
        await expect(detailView).toBeHidden();
        await expect(page).toHaveURL(/\/topics\//);
        await expect(
          page.getByRole('button', { name: '评论富文本' }),
        ).toBeVisible();
      } finally {
        await ctxAuthor.close();
        await ctxCommenter.close();
      }
    });
  });
