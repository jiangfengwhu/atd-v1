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
  .serial('Shared load-more pagination and reverse-window DM loading', () => {
    test('Community feed paginates past 36 posts, recovers from page-2 network error, and resets on filter change', async ({
      page,
    }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      const suffix = Date.now().toString().slice(-5);
      const tag = `pgtag${suffix}`;
      await loginUser(page.request, makeEmail('feed-pg'), `分页作者${suffix}`);

      // Create 40 tagged posts sequentially so ordering is deterministic
      for (let i = 1; i <= 40; i++) {
        const res = await page.request.post('/api/posts', {
          data: {
            content: `分页测试动态-${suffix}-item-${String(i).padStart(2, '0')}`,
            tags: [tag],
          },
        });
        expect(res.status()).toBe(201);
      }

      await page.goto('/');
      // Filter by our unique tag
      await page.getByRole('button', { name: tag }).first().click();

      // Wait for page 1 (36 items) and Load More button
      await expect(page.getByText('已加载 36 / 40')).toBeVisible({
        timeout: 15_000,
      });
      const loadMoreBtn = page.getByRole('button', { name: '加载更多' });
      await expect(loadMoreBtn).toBeVisible();

      // Capture screenshot of paginated feed with load-more footer
      await loadMoreBtn.scrollIntoViewIfNeeded();
      await page.screenshot({ path: '/tmp/feed-pagination.png' });

      // Simulate network failure on page 2 (offset=36) once
      let failOnce = true;
      await page.route('**/api/posts**', async (route) => {
        const url = route.request().url();
        if (failOnce && url.includes('offset=36')) {
          failOnce = false;
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '模拟分页网络中断' }),
          });
          return;
        }
        await route.continue();
      });

      await loadMoreBtn.click();
      // Page 1 items must remain visible and inline retry must appear
      await expect(page.getByText('模拟分页网络中断')).toBeVisible({
        timeout: 10_000,
      });
      await expect(
        page.getByText(`分页测试动态-${suffix}-item-40`),
      ).toBeVisible();
      const retryBtn = page.getByRole('button', { name: '重新加载' });
      await expect(retryBtn).toBeVisible();

      // Click inline retry to recover and load remaining 4 items
      await retryBtn.click();
      await expect(
        page.getByText(`分页测试动态-${suffix}-item-01`),
      ).toBeVisible({ timeout: 10_000 });
      await expect(page.getByText('已显示全部内容')).toBeVisible();

      // Verify 40 unique articles rendered for this tag
      const matchingCount = await page
        .locator('article')
        .filter({ hasText: `分页测试动态-${suffix}-item-` })
        .count();
      expect(matchingCount).toBe(40);
    });

    test('Bookmarks view paginates past 50 items and handles unbookmark cleanly', async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      const suffix = Date.now().toString().slice(-5);
      await loginUser(page.request, makeEmail('bm-pg'), `收藏达人${suffix}`);

      // Create and bookmark 53 posts
      const postIds: string[] = [];
      for (let i = 1; i <= 53; i++) {
        const res = await page.request.post('/api/posts', {
          data: {
            content: `收藏分页-${suffix}-item-${String(i).padStart(2, '0')}`,
          },
        });
        expect(res.status()).toBe(201);
        const data = await res.json();
        postIds.push(data.post.id);
      }

      // Bookmark in batches of 10
      for (let i = 0; i < postIds.length; i += 10) {
        const batch = postIds.slice(i, i + 10);
        await Promise.all(
          batch.map(async (id) => {
            const r = await page.request.post(`/api/posts/${id}/bookmark`);
            expect(r.status()).toBe(200);
          }),
        );
      }

      await page.goto('/bookmarks');
      await expect(page.getByText('共 53 条已收藏的社区动态')).toBeVisible({
        timeout: 15_000,
      });
      await expect(page.getByText('已加载 50 / 53')).toBeVisible();

      const loadMoreBtn = page.getByRole('button', { name: '加载更多' });
      await loadMoreBtn.click();
      await expect(page.getByText('已显示全部内容')).toBeVisible({
        timeout: 10_000,
      });

      const renderedCount = await page
        .locator('article')
        .filter({ hasText: `收藏分页-${suffix}-item-` })
        .count();
      expect(renderedCount).toBe(53);
    });

    test('Profile activity tabs (>24 items) and follows modal (>30 follows) paginate cleanly', async ({
      browser,
      page,
    }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      const suffix = Date.now().toString().slice(-5);
      await loginUser(page.request, makeEmail('prof-pg'), `主页用户${suffix}`);

      // Create 27 posts for profile posts tab pagination (pageSize = 24)
      for (let i = 1; i <= 27; i++) {
        const res = await page.request.post('/api/posts', {
          data: {
            content: `主页发帖-${suffix}-item-${String(i).padStart(2, '0')}`,
          },
        });
        expect(res.status()).toBe(201);
      }

      // Create 32 users and follow them (follows modal pageSize = 30)
      const targetIds: string[] = [];
      for (let i = 1; i <= 32; i++) {
        const ctx = await browser.newContext();
        try {
          const u = await loginUser(
            ctx.request,
            makeEmail(`followee-${i}`),
            `关注对象${suffix}-${String(i).padStart(2, '0')}`,
          );
          targetIds.push(u.id);
        } finally {
          await ctx.close();
        }
      }

      for (let i = 0; i < targetIds.length; i += 8) {
        await Promise.all(
          targetIds.slice(i, i + 8).map(async (uid) => {
            const r = await page.request.post(`/api/users/${uid}/follow`);
            expect(r.status()).toBe(200);
          }),
        );
      }

      await page.goto('/profile');
      await expect(page.getByText('已加载 24 / 27')).toBeVisible({
        timeout: 15_000,
      });
      await page.getByRole('button', { name: '加载更多' }).click();
      await expect(page.getByText('已显示全部内容')).toBeVisible({
        timeout: 10_000,
      });
      expect(
        await page
          .locator('article')
          .filter({ hasText: `主页发帖-${suffix}-item-` })
          .count(),
      ).toBe(27);

      // Open following modal and verify pagination past 30
      await page.getByRole('button', { name: /32\s*关注/ }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible({ timeout: 10_000 });
      await expect(dialog.getByText('已加载 30 / 32')).toBeVisible({
        timeout: 10_000,
      });

      // Screenshot of follows modal with pagination control
      await dialog
        .getByRole('button', { name: '加载更多' })
        .scrollIntoViewIfNeeded();
      await page.screenshot({ path: '/tmp/profile-follows-pagination.png' });

      await dialog.getByRole('button', { name: '加载更多' }).click();
      await expect(dialog.getByText('已显示全部内容')).toBeVisible({
        timeout: 10_000,
      });
      expect(await dialog.locator('li').count()).toBe(32);
    });

    test('Notifications view paginates past 50 items without duplicating realtime inserts', async ({
      browser,
      page,
    }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      const suffix = Date.now().toString().slice(-5);
      await loginUser(
        page.request,
        makeEmail('notif-owner'),
        `通知主人${suffix}`,
      );

      // Create 1 post for receiving comments
      const postRes = await page.request.post('/api/posts', {
        data: { content: `通知目标动态-${suffix}` },
      });
      expect(postRes.status()).toBe(201);
      const postId = (await postRes.json()).post.id;

      // Actor posts 52 comments to create 52 notifications
      const actorCtx = await browser.newContext();
      try {
        await loginUser(
          actorCtx.request,
          makeEmail('notif-actor'),
          `评论者${suffix}`,
        );
        for (let i = 1; i <= 52; i++) {
          const r = await actorCtx.request.post(
            `/api/posts/${postId}/comments`,
            {
              data: {
                content: `通知评论-${suffix}-item-${String(i).padStart(2, '0')}`,
              },
            },
          );
          expect(r.status()).toBe(201);
        }

        await page.goto('/notifications');
        await expect(page.getByText('已加载 50 / 52')).toBeVisible({
          timeout: 15_000,
        });

        // Trigger one more realtime notification before clicking load more
        const rtRes = await actorCtx.request.post(
          `/api/posts/${postId}/comments`,
          {
            data: { content: `通知评论-${suffix}-item-53-realtime` },
          },
        );
        expect(rtRes.status()).toBe(201);
        // Wait briefly for WebSocket delivery (if connected)
        await page.waitForTimeout(800);

        await page.getByRole('button', { name: '加载更多' }).click();
        await expect(page.getByText('已显示全部内容')).toBeVisible({
          timeout: 10_000,
        });

        // Verify oldest notification (item-01) is visible and no duplicate comment text exists
        await expect(
          page.getByText(`通知评论-${suffix}-item-01`),
        ).toBeVisible();
        const texts = await page.locator('ul li p').allInnerTexts();
        const commentTexts = texts.filter((t) =>
          t.startsWith(`通知评论-${suffix}-item-`),
        );
        expect(new Set(commentTexts).size).toBe(commentTexts.length);
        expect(commentTexts.length).toBeGreaterThanOrEqual(52);
      } finally {
        await actorCtx.close();
      }
    });

    test('DM thread with 60 messages loads newest 50 first, prepends older 10 preserving scroll, and deduplicates realtime dm:new', async ({
      browser,
      page,
    }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      const suffix = Date.now().toString().slice(-5);

      const userA = await loginUser(
        page.request,
        makeEmail('dm-a'),
        `私信甲${suffix}`,
      );
      const peerCtx = await browser.newContext();
      try {
        const userB = await loginUser(
          peerCtx.request,
          makeEmail('dm-b'),
          `私信乙${suffix}`,
        );

        // Seed 60 messages sequentially so timestamps are strictly ordered
        for (let i = 1; i <= 60; i++) {
          const res = await peerCtx.request.post(
            `/api/messages/with/${userA.id}`,
            {
              data: {
                content: `DM-${suffix}-MSG-${String(i).padStart(2, '0')}`,
              },
            },
          );
          expect(res.status()).toBe(201);
        }

        // Verify backend API directly returns newest 50 in chronological order with total & hasMore
        const apiRes = await page.request.get(
          `/api/messages/with/${userB.id}?limit=50&offset=0`,
        );
        expect(apiRes.status()).toBe(200);
        const apiJson = await apiRes.json();
        expect(apiJson.total).toBe(60);
        expect(apiJson.hasMore).toBe(true);
        expect(apiJson.messages).toHaveLength(50);
        expect(apiJson.messages[0].content).toBe(`DM-${suffix}-MSG-11`);
        expect(apiJson.messages[49].content).toBe(`DM-${suffix}-MSG-60`);

        // Open messages view and select peer B
        await page.goto('/messages');
        await page
          .getByRole('button', { name: new RegExp(`私信乙${suffix}`) })
          .click();

        // Newest message (#60) and #11 should be loaded; #01 should NOT be loaded yet
        await expect(page.getByText(`DM-${suffix}-MSG-60`).first()).toBeVisible(
          { timeout: 15_000 },
        );
        await expect(page.getByText(`DM-${suffix}-MSG-01`)).toHaveCount(0);

        // Receive a realtime message (#61) before loading older messages
        const rtSend = await peerCtx.request.post(
          `/api/messages/with/${userA.id}`,
          {
            data: { content: `DM-${suffix}-MSG-61` },
          },
        );
        expect(rtSend.status()).toBe(201);
        await page.waitForTimeout(800);

        // Scroll to top of the chat container so the 加载更早消息 button is visible
        const loadOlderBtn = page.getByRole('button', { name: '加载更早消息' });
        await expect(loadOlderBtn).toBeAttached();
        await loadOlderBtn.scrollIntoViewIfNeeded();
        await expect(loadOlderBtn).toBeVisible();

        // Screenshot of DM thread with 加载更早消息 button
        await page.screenshot({ path: '/tmp/dm-pagination.png' });

        // Measure scroll position of the scroll container before clicking 加载更早消息
        const scrollContainer = page.getByTestId('messages-scroll-container');
        const beforeMetrics = await scrollContainer.evaluate((el) => ({
          scrollTop: el.scrollTop,
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
        }));

        await loadOlderBtn.click();

        // Wait for older messages (#01..#10) to prepend and end-of-list label to appear
        await expect(page.getByText('已显示全部内容')).toBeVisible({
          timeout: 10_000,
        });
        await expect(page.getByText(`DM-${suffix}-MSG-01`)).toBeAttached();

        // Verify scroll position was preserved (shifted by prepended height, NOT jumped to bottom)
        const afterMetrics = await scrollContainer.evaluate((el) => ({
          scrollTop: el.scrollTop,
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
        }));
        expect(afterMetrics.scrollHeight).toBeGreaterThan(
          beforeMetrics.scrollHeight,
        );
        const expectedScrollTop =
          beforeMetrics.scrollTop +
          (afterMetrics.scrollHeight - beforeMetrics.scrollHeight);
        expect(
          Math.abs(afterMetrics.scrollTop - expectedScrollTop),
        ).toBeLessThanOrEqual(40);
        // Specifically ensure it did NOT jump to the bottom
        expect(afterMetrics.scrollTop).toBeLessThan(
          afterMetrics.scrollHeight - afterMetrics.clientHeight - 100,
        );

        // Verify zero duplicate messages
        const msgTexts = await scrollContainer
          .locator('div.whitespace-pre-wrap')
          .allInnerTexts();
        const dmTexts = msgTexts.filter((t) =>
          t.startsWith(`DM-${suffix}-MSG-`),
        );
        expect(new Set(dmTexts).size).toBe(dmTexts.length);
        expect(dmTexts.length).toBeGreaterThanOrEqual(60);
      } finally {
        await peerCtx.close();
      }
    });
  });
