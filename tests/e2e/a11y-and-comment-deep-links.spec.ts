import { type APIRequestContext, expect, test } from '@playwright/test';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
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

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  return verifyJson.user;
}

test.describe
  .serial('无障碍键盘原语与评论深度链接导航', () => {
    test('1. PostCard 键盘聚焦、焦点环、点赞 ARIA、菜单键盘闭环与悬浮名片语义', async ({
      page,
      browser,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const suffix = Date.now().toString().slice(-4);
      const userA = await loginUser(
        page.request,
        makeEmail('a11y-user-a'),
        `键盘甲${suffix}`,
      );

      const userBCtx = await browser.newContext();
      let userB: { id: string; email: string; nickname: string };
      try {
        userB = await loginUser(
          userBCtx.request,
          makeEmail('a11y-user-b'),
          `键盘乙${suffix}`,
        );
      } finally {
        await userBCtx.close();
      }

      const marker = `无障碍测试动态-${Date.now()}`;
      const createRes = await page.request.post('/api/posts', {
        data: {
          content: `${marker} #键盘话题 @${userB.nickname} @官方反馈 请查看反馈`,
        },
      });
      expect(createRes.status()).toBe(201);
      const postId = (await createRes.json()).post.id as string;

      await page.goto('/');
      const card = page
        .locator('article[data-post-id]')
        .filter({ hasText: marker })
        .first();
      await expect(card).toBeVisible({ timeout: 15000 });
      await expect(card).not.toHaveAttribute('role', 'button');
      await expect(card).not.toHaveAttribute('tabindex', '0');

      const primaryLink = card.getByTestId('post-card-primary-link');
      await expect(primaryLink).toBeVisible();
      await expect(primaryLink).toHaveClass(/focus-visible:ring-2/);
      await expect(primaryLink).toHaveClass(/after:absolute/);

      // HashtagText 焦点环检查
      const tagLink = card.locator('a', { hasText: '#键盘话题' }).first();
      await expect(tagLink).toHaveClass(/focus-visible:ring-2/);
      await expect(tagLink).toHaveClass(/focus-visible:ring-accent/);

      const mentionLink = card.getByTestId('mention-tag').first();
      await expect(mentionLink).toHaveClass(/focus-visible:ring-2/);
      await expect(mentionLink).toHaveClass(/focus-visible:ring-accent/);

      // UserHoverCard 语义与 Escape 关闭
      await mentionLink.focus();
      const hoverCard = page.getByTestId('user-hover-card');
      await expect(hoverCard).toBeVisible();
      await expect(hoverCard).not.toHaveAttribute('role', 'tooltip');
      const hoverTagName = await hoverCard.evaluate((el) =>
        el.tagName.toLowerCase(),
      );
      expect(hoverTagName).toBe('section');
      await expect(hoverCard).toHaveAttribute(
        'aria-label',
        `${userB.nickname} 的用户资料名片`,
      );
      await page.keyboard.press('Escape');
      await expect(hoverCard).toBeHidden();

      // 点赞按钮 aria-pressed 与动态 aria-label
      const likeBtn = card.getByRole('button', { name: '点赞', exact: true });
      await expect(likeBtn).toHaveAttribute('aria-pressed', 'false');
      await likeBtn.click();
      const unlikeBtn = card.getByRole('button', {
        name: '取消点赞',
        exact: true,
      });
      await expect(unlikeBtn).toHaveAttribute('aria-pressed', 'true');

      // SharePostMenu 键盘导航与焦点归还
      const shareTrigger = card.getByRole('button', { name: '分享' });
      await shareTrigger.click();
      const shareMenu = card.getByRole('menu', { name: '分享方式' });
      await expect(shareMenu).toBeVisible();
      const shareItems = shareMenu.getByRole('menuitem');
      await expect(shareItems.nth(0)).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(shareItems.nth(1)).toBeFocused();
      await page.keyboard.press('End');
      await expect(shareItems.nth(3)).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(shareItems.nth(0)).toBeFocused();
      await page.keyboard.press('ArrowUp');
      await expect(shareItems.nth(3)).toBeFocused();
      await page.keyboard.press('Home');
      await expect(shareItems.nth(0)).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(shareMenu).toBeHidden();
      await expect(shareTrigger).toBeFocused();

      // 桌面端账号菜单键盘导航与焦点归还
      const accountTrigger = page.getByRole('button', {
        name: `个人资料 ${userA.nickname}`,
      });
      await accountTrigger.click();
      const accountMenu = page.getByRole('menu', { name: '个人资料选项' });
      await expect(accountMenu).toBeVisible();
      const accountItems = accountMenu.getByRole('menuitem');
      const accountItemCount = await accountItems.count();
      expect(accountItemCount).toBeGreaterThanOrEqual(4);
      await expect(accountItems.nth(0)).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(accountItems.nth(1)).toBeFocused();
      await page.keyboard.press('End');
      await expect(accountItems.nth(accountItemCount - 1)).toBeFocused();
      await page.keyboard.press('Home');
      await expect(accountItems.nth(0)).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(accountMenu).toBeHidden();
      await expect(accountTrigger).toBeFocused();

      // PostCard 键盘 Enter 打开详情页
      await card.focus();
      await expect(card).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(new RegExp(`/posts/${postId}$`));
      const detailView = page.getByTestId('post-detail-view');
      await expect(detailView).toBeVisible();

      // 详情页点赞按钮 aria-pressed 与动态 aria-label
      const detailUnlikeBtn = detailView.getByRole('button', {
        name: '取消点赞',
        exact: true,
      });
      await expect(detailUnlikeBtn).toHaveAttribute('aria-pressed', 'true');
      await detailUnlikeBtn.click();
      const detailLikeBtn = detailView.getByRole('button', {
        name: '点赞',
        exact: true,
      });
      await expect(detailLikeBtn).toHaveAttribute('aria-pressed', 'false');

      // 管理员工单状态下拉框 focus-visible 焦点环
      const adminLoginRes = await page.request.post('/api/admin/login', {
        data: {
          password:
            process.env.ADMIN_INITIAL_PASSWORD ||
            'e2e-test-admin-password-2026',
        },
      });
      expect(adminLoginRes.status()).toBe(200);
      await page.reload();
      const statusSelect = page.getByTestId('admin-ticket-status-select');
      await expect(statusSelect).toBeVisible({ timeout: 10000 });
      await expect(statusSelect).toHaveClass(/focus-visible:ring-2/);
      await expect(statusSelect).toHaveClass(/focus-visible:ring-accent/);
    });

    test('2. ProfileView 评论、回复与关注弹窗列表项键盘聚焦与激活', async ({
      page,
      browser,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const suffix = Date.now().toString().slice(-4);
      const authorCtx = await browser.newContext();
      try {
        const author = await loginUser(
          authorCtx.request,
          makeEmail('prof-a11y-author'),
          `主页作者${suffix}`,
        );
        const viewer = await loginUser(
          page.request,
          makeEmail('prof-a11y-viewer'),
          `主页访客${suffix}`,
        );

        const postRes = await authorCtx.request.post('/api/posts', {
          data: { content: `主页键盘测试动态-${Date.now()}` },
        });
        expect(postRes.status()).toBe(201);
        const postId = (await postRes.json()).post.id as string;

        // viewer 关注 author、发表评论，author 回复 viewer
        const followRes = await page.request.post(
          `/api/users/${author.id}/follow`,
        );
        expect(followRes.status()).toBe(200);

        const commentContent = `主页评论项键盘测试-${Date.now()}`;
        const commentRes = await page.request.post(
          `/api/posts/${postId}/comments`,
          { data: { content: commentContent } },
        );
        expect(commentRes.status()).toBe(201);
        const commentId = (await commentRes.json()).comment.id as string;

        const replyContent = `主页回复项键盘测试-${Date.now()}`;
        const replyRes = await authorCtx.request.post(
          `/api/posts/${postId}/comments/${commentId}/replies`,
          {
            data: { content: replyContent, replyToUserId: viewer.id },
          },
        );
        expect(replyRes.status()).toBe(201);

        // 1) 关注弹窗用户列表项键盘 Enter 导航
        await page.goto('/profile');
        await page.getByRole('button', { name: /关注/ }).first().click();
        const followItem = page
          .locator('li[role="button"]')
          .filter({ hasText: author.nickname })
          .first();
        await expect(followItem).toBeVisible();
        await expect(followItem).toHaveAttribute('tabindex', '0');
        await followItem.focus();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(new RegExp(`/users/${author.id}$`));

        // 2) 评论列表项键盘 Space 导航
        await page.goto('/profile');
        await page.getByRole('tab', { name: /评论/ }).click();
        const commentItem = page
          .locator('li[role="button"]')
          .filter({ hasText: commentContent })
          .first();
        await expect(commentItem).toBeVisible();
        await expect(commentItem).toHaveAttribute('tabindex', '0');
        await commentItem.focus();
        await page.keyboard.press('Space');
        await expect(page).toHaveURL(new RegExp(`/posts/${postId}$`));

        // 3) 回复列表项键盘 Enter 导航
        await page.goto('/profile');
        await page.getByRole('tab', { name: /回复/ }).click();
        const replyItem = page
          .locator('li[role="button"]')
          .filter({ hasText: replyContent })
          .first();
        await expect(replyItem).toBeVisible();
        await expect(replyItem).toHaveAttribute('tabindex', '0');
        await replyItem.focus();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(new RegExp(`/posts/${postId}$`));
      } finally {
        await authorCtx.close();
      }
    });

    test('3. 通知中心已删帖反馈、头像 aria-label 与评论深度链接滚动高亮及刷新保留', async ({
      page,
      browser,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const suffix = Date.now().toString().slice(-4);
      const author = await loginUser(
        page.request,
        makeEmail('notif-deep-author'),
        `通知作者${suffix}`,
      );

      const actorCtx = await browser.newContext();
      try {
        const actor = await loginUser(
          actorCtx.request,
          makeEmail('notif-deep-actor'),
          `通知互动${suffix}`,
        );

        // 创建目标动态
        const post1Res = await page.request.post('/api/posts', {
          data: {
            content: `深度链接目标动态-${Date.now()}\n\n${'占位行用于拉开评论区距离\n'.repeat(18)}`,
          },
        });
        expect(post1Res.status()).toBe(201);
        const post1Id = (await post1Res.json()).post.id as string;

        // actor 在 post1 发表主评论与嵌套回复
        const c1Content = `目标主评论-${Date.now()}`;
        const c1Res = await actorCtx.request.post(
          `/api/posts/${post1Id}/comments`,
          { data: { content: c1Content } },
        );
        expect(c1Res.status()).toBe(201);
        const c1Id = (await c1Res.json()).comment.id as string;

        const r1Content = `目标嵌套回复 @${author.nickname} -${Date.now()}`;
        const r1Res = await actorCtx.request.post(
          `/api/posts/${post1Id}/comments/${c1Id}/replies`,
          {
            data: { content: r1Content, replyToUserId: author.id },
          },
        );
        expect(r1Res.status()).toBe(201);
        const r1Id = (await r1Res.json()).reply.id as string;

        // 构造一条原动态已删除的通知条目注入通知列表（模拟历史遗留或跨会话已删帖通知）
        const deletedNotifId = `notif-deleted-${Date.now()}`;
        const c2Content = `已删帖上的评论-${Date.now()}`;
        await page.route('**/api/notifications?*', async (route) => {
          const response = await route.fetch();
          const json = await response.json();
          const deletedItem = {
            id: deletedNotifId,
            type: 'comment',
            isRead: false,
            contentPreview: c2Content,
            createdAt: new Date().toISOString(),
            actor: {
              id: actor.id,
              nickname: actor.nickname,
              avatarSeed: 'deleted-actor',
              avatarUrl: '',
            },
            post: null,
            commentId: 'deleted-comment-id',
          };
          json.notifications = [deletedItem, ...(json.notifications ?? [])];
          json.total = (json.total ?? 0) + 1;
          json.unreadCount = (json.unreadCount ?? 0) + 1;
          await route.fulfill({
            response,
            contentType: 'application/json',
            body: JSON.stringify(json),
          });
        });

        await page.goto('/notifications');

        // 验证头像按钮具备发起人昵称 aria-label
        const avatarBtn = page
          .getByRole('button', { name: `查看 ${actor.nickname} 的主页` })
          .first();
        await expect(avatarBtn).toBeVisible({ timeout: 10000 });

        // 验证已删帖通知：无 tabindex、无 role="button"、无 cursor-pointer、降低透明度、点击提示并标为已读
        const deletedArticle = page
          .locator('article[data-deleted-post="true"]')
          .filter({ hasText: c2Content })
          .first();
        await expect(deletedArticle).toBeVisible();
        await expect(deletedArticle).not.toHaveAttribute('tabindex', '0');
        await expect(deletedArticle).not.toHaveAttribute('role', 'button');
        await expect(deletedArticle).not.toHaveClass(/cursor-pointer/);
        await expect(deletedArticle).toHaveClass(/opacity-7[05]/);

        await page.screenshot({
          path: '/tmp/deleted-post-notification.png',
          fullPage: false,
        });

        await deletedArticle.click();
        await expect(page).toHaveURL(/\/notifications$/);
        await expect(
          page.getByText('原动态已被删除，已标为已读'),
        ).toBeVisible();

        // 验证有效评论通知键盘 Enter 跳转并携带 commentId 参数
        const commentNotif = page
          .locator('article[role="button"]')
          .filter({ hasText: c1Content })
          .first();
        await expect(commentNotif).toBeVisible();
        await expect(commentNotif).toHaveAttribute('tabindex', '0');
        await commentNotif.focus();
        await page.keyboard.press('Enter');

        await expect(page).toHaveURL(
          new RegExp(`/posts/${post1Id}\\?commentId=${c1Id}$`),
        );
        const targetCommentEl = page.locator(`#comment-${c1Id}`);
        await expect(targetCommentEl).toBeVisible({ timeout: 10000 });
        await expect(targetCommentEl).toHaveAttribute(
          'data-highlighted',
          'true',
        );
        await expect(targetCommentEl).toBeInViewport({ timeout: 5000 });

        await page.screenshot({
          path: '/tmp/comment-deep-link-highlight.png',
          fullPage: false,
        });

        // 刷新页面后仍可定位并高亮目标评论
        await page.reload();
        await expect(page.locator(`#comment-${c1Id}`)).toHaveAttribute(
          'data-highlighted',
          'true',
          { timeout: 10000 },
        );

        // 嵌套回复深度链接也可定位并高亮
        await page.goto(`/posts/${post1Id}?commentId=${r1Id}`);
        await expect(page.locator(`#comment-${r1Id}`)).toHaveAttribute(
          'data-highlighted',
          'true',
          { timeout: 10000 },
        );

        // 目标评论不存在时弹出轻提示
        await page.goto(`/posts/${post1Id}?commentId=nonexistent-comment-id`);
        await expect(page.getByText('目标评论可能已被删除')).toBeVisible({
          timeout: 10000,
        });
      } finally {
        await actorCtx.close();
      }
    });
  });
