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

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

test.describe
  .serial('社区内一键转发与引用转发全链路能力', () => {
    test('1. 后端接口：幂等转发/取消转发、引用转发、关注流与个人主页去重排序、通知联动与原帖删除降级', async ({
      browser,
    }) => {
      const suffix = makeSuffix();
      const ctxAuthor = await browser.newContext();
      const ctxReposterA = await browser.newContext();
      const ctxReposterB = await browser.newContext();
      const ctxFollower = await browser.newContext();
      const ctxAnon = await browser.newContext();

      try {
        const author = await loginUser(
          ctxAuthor.request,
          makeEmail('rq-author'),
          `Author_${suffix}`,
        );
        const reposterA = await loginUser(
          ctxReposterA.request,
          makeEmail('rq-reposter-a'),
          `ReposterA_${suffix}`,
        );
        const reposterB = await loginUser(
          ctxReposterB.request,
          makeEmail('rq-reposter-b'),
          `ReposterB_${suffix}`,
        );
        await loginUser(
          ctxFollower.request,
          makeEmail('rq-follower'),
          `Follower_${suffix}`,
        );

        // 1) 未登录调用转发应返回 401
        const createRes = await ctxAuthor.request.post('/api/posts', {
          data: {
            content: `原帖技术分享：Cloudflare D1 批量查询实践 #D1优化_${suffix}`,
          },
        });
        expect(createRes.status()).toBe(201);
        const originalPost = (await createRes.json()).post;
        const origId = originalPost.id as string;

        const anonRepostRes = await ctxAnon.request.post(
          `/api/posts/${origId}/repost`,
        );
        expect(anonRepostRes.status()).toBe(401);

        // 2) ReposterA 两次转发同一原帖：严格幂等，计数与通知不重复累加
        const repost1 = await ctxReposterA.request.post(
          `/api/posts/${origId}/repost`,
        );
        expect(repost1.status()).toBe(200);
        const repost1Json = await repost1.json();
        expect(repost1Json).toMatchObject({
          ok: true,
          reposted: true,
          repostsCount: 1,
          quotesCount: 0,
        });

        const repost2 = await ctxReposterA.request.post(
          `/api/posts/${origId}/repost`,
        );
        expect(repost2.status()).toBe(200);
        const repost2Json = await repost2.json();
        expect(repost2Json.repostsCount).toBe(1);

        // 原作者收到 1 条未读 repost 通知
        await expect
          .poll(async () => {
            const r = await ctxAuthor.request.get(
              '/api/notifications/unread-count',
            );
            return (await r.json()).unreadByType.repost;
          })
          .toBe(1);

        // 3) Follower 同时关注 Author、ReposterA 和 ReposterB
        for (const uid of [author.id, reposterA.id, reposterB.id]) {
          const fRes = await ctxFollower.request.post(
            `/api/users/${uid}/follow`,
          );
          expect(fRes.status()).toBe(200);
        }

        // ReposterB 稍晚也转发同一原帖
        await new Promise((r) => setTimeout(r, 25));
        const repostB = await ctxReposterB.request.post(
          `/api/posts/${origId}/repost`,
        );
        expect(repostB.status()).toBe(200);
        expect((await repostB.json()).repostsCount).toBe(2);

        // 关注流中同一原帖应仅出现 1 次，且归属最新转发者 ReposterB
        const followingRes = await ctxFollower.request.get(
          '/api/posts?sort=following&limit=24&offset=0',
        );
        expect(followingRes.status()).toBe(200);
        const followingJson = await followingRes.json();
        const matchedInFollowing = (
          followingJson.posts as Array<{
            id: string;
            repostedBy?: { userId: string; nickname: string };
          }>
        ).filter((p) => p.id === origId);
        expect(matchedInFollowing).toHaveLength(1);
        expect(matchedInFollowing[0]?.repostedBy?.userId).toBe(reposterB.id);

        // ReposterA 个人主页 posts Tab 应展示该转发动态并带 repostedBy 标识
        const profileActivityRes = await ctxFollower.request.get(
          `/api/users/${reposterA.id}/activity?tab=posts`,
        );
        expect(profileActivityRes.status()).toBe(200);
        const profileActivityJson = await profileActivityRes.json();
        const matchedInProfile = (
          profileActivityJson.items as Array<{
            id: string;
            repostedBy?: { userId: string; nickname: string };
          }>
        ).filter((p) => p.id === origId);
        expect(matchedInProfile).toHaveLength(1);
        expect(matchedInProfile[0]?.repostedBy?.userId).toBe(reposterA.id);

        // 4) ReposterA 取消转发：计数扣减且其未读转发通知被清理（仍剩 ReposterB 的 1 条）
        const unrepostRes = await ctxReposterA.request.delete(
          `/api/posts/${origId}/repost`,
        );
        expect(unrepostRes.status()).toBe(200);
        const unrepostJson = await unrepostRes.json();
        expect(unrepostJson).toMatchObject({
          ok: true,
          reposted: false,
          repostsCount: 1,
        });

        await expect
          .poll(async () => {
            const r = await ctxAuthor.request.get(
              '/api/notifications/unread-count',
            );
            return (await r.json()).unreadByType.repost;
          })
          .toBe(1);

        // 5) ReposterA 发布引用转发
        const quoteRes = await ctxReposterA.request.post('/api/posts', {
          data: {
            content: `补充一下：在 D1 中配合 db.batch 可以进一步降低 RTT #引用实战_${suffix}`,
            quotedPostId: origId,
          },
        });
        expect(quoteRes.status()).toBe(201);
        const quoteJson = await quoteRes.json();
        const quoteId = quoteJson.post.id as string;
        expect(quoteJson.post.quotedPost?.id).toBe(origId);
        expect(quoteJson.post.quotedPost?.unavailable).toBe(false);

        // 原帖 quotesCount 递增为 1，原作者收到 1 条 quote 通知
        const origDetailRes = await ctxAuthor.request.get(
          `/api/posts/${origId}`,
        );
        expect(origDetailRes.status()).toBe(200);
        expect((await origDetailRes.json()).post.quotesCount).toBe(1);

        await expect
          .poll(async () => {
            const r = await ctxAuthor.request.get(
              '/api/notifications/unread-count',
            );
            return (await r.json()).unreadByType.quote;
          })
          .toBe(1);

        // 6) 二次引用（引用一条引用动态）：单层引用约束，仅返回被引用动态本身，无深层嵌套
        const secondQuoteRes = await ctxReposterB.request.post('/api/posts', {
          data: {
            content: `继续延伸讨论：batch 语句数量也建议按 50 分片_${suffix}`,
            quotedPostId: quoteId,
          },
        });
        expect(secondQuoteRes.status()).toBe(201);
        const secondQuoteJson = await secondQuoteRes.json();
        expect(secondQuoteJson.post.quotedPost?.id).toBe(quoteId);
        expect('quotedPost' in (secondQuoteJson.post.quotedPost ?? {})).toBe(
          false,
        );

        // 7) 删除原帖后，引用动态仍可正常读取且 quotedPost 降级为 unavailable: true
        const delOrigRes = await ctxAuthor.request.delete(
          `/api/posts/${origId}`,
        );
        expect(delOrigRes.status()).toBe(200);

        const quoteAfterDelRes = await ctxReposterA.request.get(
          `/api/posts/${quoteId}`,
        );
        expect(quoteAfterDelRes.status()).toBe(200);
        const quoteAfterDelJson = await quoteAfterDelRes.json();
        expect(quoteAfterDelJson.post.id).toBe(quoteId);
        expect(quoteAfterDelJson.post.quotedPost).toMatchObject({
          id: origId,
          unavailable: true,
          author: null,
        });
      } finally {
        await Promise.all([
          ctxAuthor.close(),
          ctxReposterA.close(),
          ctxReposterB.close(),
          ctxFollower.close(),
          ctxAnon.close(),
        ]);
      }
    });

    test('2. 前端全链路交互：一键转发、引用转发弹窗、详情页同步、关注流标识、原帖删除降级与键盘 Escape', async ({
      browser,
    }) => {
      const suffix = makeSuffix();
      const ctxAuthor = await browser.newContext({
        viewport: { width: 1280, height: 800 },
      });
      const ctxUser = await browser.newContext({
        viewport: { width: 1280, height: 800 },
      });
      const ctxAnon = await browser.newContext({
        viewport: { width: 1280, height: 800 },
      });

      try {
        await loginUser(
          ctxAuthor.request,
          makeEmail('ui-author'),
          `UIAuthor_${suffix}`,
        );
        const user = await loginUser(
          ctxUser.request,
          makeEmail('ui-user'),
          `UIUser_${suffix}`,
        );

        // Author 发布一条原帖
        const postRes = await ctxAuthor.request.post('/api/posts', {
          data: {
            content: `前端测试原帖：边缘计算与 D1 架构复盘 #边缘架构_${suffix}`,
          },
        });
        expect(postRes.status()).toBe(201);
        const origPost = (await postRes.json()).post;
        const origId = origPost.id as string;

        // Author 关注 User 以便验证关注流中的转发标识
        await ctxAuthor.request.post(`/api/users/${user.id}/follow`);

        // 1) 未登录用户点击一键转发应弹出登录框
        const anonPage = await ctxAnon.newPage();
        await anonPage.goto('/');
        const anonTrigger = anonPage.getByTestId(`repost-trigger-${origId}`);
        await expect(anonTrigger).toBeVisible();
        await anonTrigger.click();
        await expect(
          anonPage.getByRole('menu', { name: '转发选项' }),
        ).toBeVisible();
        // 验证 Escape 关闭菜单
        await anonPage.keyboard.press('Escape');
        await expect(
          anonPage.getByRole('menu', { name: '转发选项' }),
        ).toBeHidden();
        // 再次打开并点击一键转发触发登录弹窗
        await anonTrigger.click();
        await anonPage.getByRole('menuitem', { name: '一键转发' }).click();
        await expect(anonPage.getByRole('dialog')).toBeVisible();
        await anonPage.close();

        // 2) 已登录用户在时间线执行一键转发并刷新验证持久化
        const userPage = await ctxUser.newPage();
        await userPage.goto('/');
        const userTrigger = userPage.getByTestId(`repost-trigger-${origId}`);
        await expect(userTrigger).toBeVisible();
        await userTrigger.click();
        await userPage.getByRole('menuitem', { name: '一键转发' }).click();
        await expect(userTrigger).toContainText('1');

        await userPage.reload();
        await expect(
          userPage.getByTestId(`repost-trigger-${origId}`),
        ).toContainText('1');
        await expect(
          userPage.getByTestId(`repost-trigger-${origId}`),
        ).toHaveAttribute('aria-label', '已转发，打开转发菜单');

        // 3) 通过转发菜单打开引用转发弹窗，验证只读预览卡片并提交
        await userPage.getByTestId(`repost-trigger-${origId}`).click();
        await userPage.getByRole('menuitem', { name: '引用转发' }).click();
        const composeDialog = userPage.getByRole('dialog');
        await expect(composeDialog).toBeVisible();
        await expect(
          composeDialog.getByRole('heading', { name: '引用转发' }),
        ).toBeVisible();
        await expect(
          composeDialog.getByTestId('quoted-post-preview'),
        ).toContainText(`前端测试原帖：边缘计算与 D1 架构复盘`);

        if (shouldCapture) {
          await userPage.screenshot({
            path: '/tmp/repost-quote-compose.png',
          });
        }

        const quoteText = `非常赞同这篇复盘，补充一个生产压测数据 #引用转发_${suffix}`;
        await composeDialog.locator('textarea').fill(quoteText);
        await composeDialog.getByRole('button', { name: '发布引用' }).click();
        await expect(composeDialog).toBeHidden();

        // 验证时间线顶部出现新引用动态且包含内嵌原帖卡片
        const quoteCard = userPage
          .locator('article')
          .filter({ hasText: quoteText })
          .first();
        await expect(quoteCard).toBeVisible();
        await expect(quoteCard.getByTestId('quoted-post-card')).toContainText(
          '前端测试原帖：边缘计算与 D1 架构复盘',
        );

        // 原帖计数变为 2（1 转发 + 1 引用）
        await expect(
          userPage.getByTestId(`repost-trigger-${origId}`),
        ).toContainText('2');

        if (shouldCapture) {
          await userPage.screenshot({
            path: '/tmp/repost-quote-timeline.png',
          });
        }

        // 点击内嵌引用卡片跳转至原帖详情页
        await quoteCard.getByTestId('quoted-post-card').click();
        await expect(userPage).toHaveURL(new RegExp(`/posts/${origId}$`));
        const detailTrigger = userPage.getByTestId(`repost-trigger-${origId}`);
        await expect(detailTrigger).toContainText('2');

        // 4) 在 Author 的关注流中验证转发顶部标识
        const authorPage = await ctxAuthor.newPage();
        await authorPage.goto('/');
        await authorPage.getByRole('button', { name: '我的关注' }).click();
        const repostBanner = authorPage
          .getByTestId('reposted-by-banner')
          .filter({ hasText: `由 ${user.nickname} 转发` })
          .first();
        await expect(repostBanner).toBeVisible();

        if (shouldCapture) {
          await authorPage.screenshot({
            path: '/tmp/repost-quote-following.png',
          });
        }

        // 5) 在详情页取消转发，验证计数回落
        await detailTrigger.click();
        await userPage.getByRole('menuitem', { name: '取消转发' }).click();
        await expect(detailTrigger).toContainText('1');

        // 6) Author 删除原帖后，User 刷新时间线，引用动态降级显示灰色占位提示
        const delRes = await ctxAuthor.request.delete(`/api/posts/${origId}`);
        expect(delRes.status()).toBe(200);

        await userPage.goto('/');
        const degradedQuoteCard = userPage
          .locator('article')
          .filter({ hasText: quoteText })
          .first();
        await expect(degradedQuoteCard).toBeVisible();
        await expect(
          degradedQuoteCard.getByTestId('quoted-post-unavailable'),
        ).toContainText('原动态已删除或不可见');

        if (shouldCapture) {
          await userPage.screenshot({
            path: '/tmp/repost-quote-deleted-fallback.png',
          });
        }

        await userPage.close();
        await authorPage.close();
      } finally {
        await Promise.all([
          ctxAuthor.close(),
          ctxUser.close(),
          ctxAnon.close(),
        ]);
      }
    });
  });
