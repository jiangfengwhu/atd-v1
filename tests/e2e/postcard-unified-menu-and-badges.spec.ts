import { expect, type Page, test } from '@playwright/test';

async function registerAndLogin(
  page: Page,
  email: string,
  nickname: string,
): Promise<{ id: string; nickname: string }> {
  const sendRes = await page.request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendJson = (await sendRes.json()) as { devCode?: string };
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await page.request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = (await verifyRes.json()) as {
    user: { id: string; nickname: string };
  };
  return verifyJson.user;
}

test.describe('PostCard unified top-right overflow menu, metadata badges & BookmarksView/ProfileView parity', () => {
  test('AC-1 & AC-2: unified top-right menu with keyboard nav, badges in meta strip, and no 375px bottom bar crowding', async ({
    browser,
  }) => {
    const token = `unify_${Date.now()}`;
    const authorCtx = await browser.newContext();
    const viewerCtx = await browser.newContext();

    try {
      const authorPage = await authorCtx.newPage();
      const viewerPage = await viewerCtx.newPage();

      const author = await registerAndLogin(
        authorPage,
        `${token}_author@example.com`,
        `作者_${token.slice(-4)}`,
      );
      await registerAndLogin(
        viewerPage,
        `${token}_viewer@example.com`,
        `访客_${token.slice(-4)}`,
      );

      // Viewer follows author so viewer can see followers-only posts
      const followRes = await viewerPage.request.post(
        `/api/users/${author.id}/follow`,
      );
      expect(followRes.status()).toBe(200);

      // Author creates a followers-only + following-reply post
      const otherContent = `他人动态徽章验证 ${token}`;
      const otherPostRes = await authorPage.request.post('/api/posts', {
        data: {
          content: otherContent,
          visibility: 'followers',
          replyPolicy: 'following',
        },
      });
      expect(otherPostRes.status()).toBe(201);
      const otherPost = (
        (await otherPostRes.json()) as { post: { id: string } }
      ).post;

      // Viewer creates a public + mentioned-reply own post
      const ownContent = `自己动态徽章验证 ${token}`;
      const ownPostRes = await viewerPage.request.post('/api/posts', {
        data: {
          content: ownContent,
          visibility: 'public',
          replyPolicy: 'mentioned',
        },
      });
      expect(ownPostRes.status()).toBe(201);
      const ownPost = ((await ownPostRes.json()) as { post: { id: string } })
        .post;

      // Viewer bookmarks both posts and puts otherPost into a collection
      expect(
        (
          await viewerPage.request.post(`/api/posts/${otherPost.id}/bookmark`)
        ).status(),
      ).toBe(200);
      expect(
        (
          await viewerPage.request.post(`/api/posts/${ownPost.id}/bookmark`)
        ).status(),
      ).toBe(200);

      const createColRes = await viewerPage.request.post(
        '/api/bookmark-collections',
        {
          data: { name: '前端精选' },
        },
      );
      expect(createColRes.status()).toBe(201);
      const colId = (
        (await createColRes.json()) as { collection: { id: string } }
      ).collection.id;

      const assignRes = await viewerPage.request.post(
        `/api/bookmark-collections/${colId}/items`,
        {
          data: { postId: otherPost.id },
        },
      );
      expect(assignRes.status()).toBe(200);

      // --- Desktop 1280x800 Feed verification ---
      await viewerPage.setViewportSize({ width: 1280, height: 800 });
      await viewerPage.goto('/');

      const ownCard = viewerPage
        .locator('article')
        .filter({ hasText: ownContent })
        .first();
      await expect(ownCard).toBeVisible();

      const ownActionBar = ownCard.getByTestId('post-card-action-bar');
      const ownMoreBtn = ownCard.getByTestId('post-card-more-menu');
      await expect(ownMoreBtn).toBeVisible();
      await expect(ownActionBar.getByTestId('post-card-more-menu')).toHaveCount(
        0,
      );

      // Switch to Following feed to verify followers-only + reply-policy post from author
      await viewerPage.goto('/?sort=following');
      const otherCard = viewerPage
        .locator('article')
        .filter({ hasText: otherContent })
        .first();
      await expect(otherCard).toBeVisible();

      // Verify other post's menu is in the top-right header (above the bottom action bar)
      // and bottom action bar contains NO safety/more menu button
      const otherActionBar = otherCard.getByTestId('post-card-action-bar');
      const otherMoreBtn = otherCard.getByTestId(
        `post-more-menu-${otherPost.id}`,
      );
      await expect(otherMoreBtn).toBeVisible();
      await expect(
        otherActionBar.getByTestId(`post-more-menu-${otherPost.id}`),
      ).toHaveCount(0);

      const otherMoreBox = await otherMoreBtn.boundingBox();
      const otherActionBox = await otherActionBar.boundingBox();
      const otherCardBox = await otherCard.boundingBox();
      expect(otherMoreBox).not.toBeNull();
      expect(otherActionBox).not.toBeNull();
      expect(otherCardBox).not.toBeNull();
      if (!otherMoreBox || !otherActionBox || !otherCardBox) {
        throw new Error('Expected bounding boxes for card and menu trigger');
      }
      // Trigger is in the top half (header), strictly above bottom action bar
      expect(otherMoreBox.y).toBeLessThan(otherActionBox.y - 20);
      // Trigger is near the right edge of the card
      expect(otherMoreBox.x + otherMoreBox.width).toBeGreaterThan(
        otherCardBox.x + otherCardBox.width - 40,
      );

      // Verify visibility & reply-policy badges are in post-card-meta-bar, NOT action bar
      const otherMetaBar = otherCard.getByTestId('post-card-meta-bar');
      await expect(
        otherMetaBar.getByTestId('post-visibility-badge'),
      ).toBeVisible();
      await expect(
        otherMetaBar.getByTestId('post-reply-policy-badge'),
      ).toContainText('仅关注者可评论');
      await expect(
        otherActionBar.getByTestId('post-visibility-badge'),
      ).toHaveCount(0);
      await expect(
        otherActionBar.getByTestId('post-reply-policy-badge'),
      ).toHaveCount(0);

      // Keyboard navigation on other post's top-right menu
      await otherMoreBtn.click();
      const otherMenu = otherCard.getByRole('menu', { name: '更多动态操作' });
      await expect(otherMenu).toBeVisible();
      const otherItems = otherMenu.getByRole('menuitem');
      await expect(otherItems.first()).toBeFocused();
      await viewerPage.keyboard.press('ArrowDown');
      await expect(otherItems.nth(1)).toBeFocused();

      await viewerPage.screenshot({
        path: '/tmp/pr-screenshot-desktop-feed-unified-menu.png',
        fullPage: false,
      });

      await viewerPage.keyboard.press('Escape');
      await expect(otherMenu).toBeHidden();
      await expect(otherMoreBtn).toBeFocused();

      // --- Mobile 375x812 Bookmarks verification ---
      await viewerPage.setViewportSize({ width: 375, height: 812 });
      await viewerPage.goto('/bookmarks');

      const mobileOtherCard = viewerPage
        .locator('article')
        .filter({ hasText: otherContent })
        .first();
      await expect(mobileOtherCard).toBeVisible();

      // All 3 badges/pills (visibility, reply policy, bookmark collection) are visible in meta bar
      const mobileMetaBar = mobileOtherCard.getByTestId('post-card-meta-bar');
      await expect(
        mobileMetaBar.getByTestId('post-visibility-badge'),
      ).toBeVisible();
      await expect(
        mobileMetaBar.getByTestId('post-reply-policy-badge'),
      ).toBeVisible();
      await expect(
        mobileMetaBar.getByTestId(`post-bookmark-collections-${otherPost.id}`),
      ).toContainText('前端精选');

      // Bottom action bar at 375px: strictly 5 visible interactive buttons, single row, no overflow
      const mobileActionBar = mobileOtherCard.getByTestId(
        'post-card-action-bar',
      );
      const layoutMetrics = await mobileActionBar.evaluate((el) => {
        const barRect = el.getBoundingClientRect();
        const visibleButtons = Array.from(el.querySelectorAll('button')).filter(
          (btn) => {
            const rect = btn.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          },
        );
        const ys = visibleButtons.map((b) =>
          Math.round(b.getBoundingClientRect().y),
        );
        const maxRight = Math.max(
          ...visibleButtons.map((b) => b.getBoundingClientRect().right),
        );
        return {
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
          barRight: barRect.right,
          maxRight,
          buttonCount: visibleButtons.length,
          ySpread: Math.max(...ys) - Math.min(...ys),
        };
      });

      expect(layoutMetrics.buttonCount).toBe(5);
      expect(layoutMetrics.scrollWidth).toBeLessThanOrEqual(
        layoutMetrics.clientWidth + 1,
      );
      expect(layoutMetrics.maxRight).toBeLessThanOrEqual(
        layoutMetrics.barRight + 1,
      );
      expect(layoutMetrics.ySpread).toBeLessThanOrEqual(4);

      await viewerPage.screenshot({
        path: '/tmp/pr-screenshot-mobile-375-bookmarks-card.png',
        fullPage: false,
      });
    } finally {
      await authorCtx.close();
      await viewerCtx.close();
    }
  });

  test('AC-3: BookmarksView & ProfileView menu parity and immediate refresh on delete, mute, and block', async ({
    browser,
  }) => {
    const token = `bkact_${Date.now()}`;
    const viewerCtx = await browser.newContext();
    const other1Ctx = await browser.newContext();
    const other2Ctx = await browser.newContext();

    try {
      const viewerPage = await viewerCtx.newPage();
      const other1Page = await other1Ctx.newPage();
      const other2Page = await other2Ctx.newPage();

      await registerAndLogin(
        viewerPage,
        `${token}_viewer@example.com`,
        `收藏者_${token.slice(-4)}`,
      );
      await registerAndLogin(
        other1Page,
        `${token}_other1@example.com`,
        `作者甲_${token.slice(-4)}`,
      );
      await registerAndLogin(
        other2Page,
        `${token}_other2@example.com`,
        `作者乙_${token.slice(-4)}`,
      );

      const ownContent = `收藏页本人动态 ${token}`;
      const ownPost = (
        (await (
          await viewerPage.request.post('/api/posts', {
            data: { content: ownContent },
          })
        ).json()) as { post: { id: string } }
      ).post;

      const profileKeepContent = `主页保留动态 ${token}`;
      await viewerPage.request.post('/api/posts', {
        data: { content: profileKeepContent },
      });

      const other1Content = `收藏页静音测试动态 ${token}`;
      const other1Post = (
        (await (
          await other1Page.request.post('/api/posts', {
            data: { content: other1Content },
          })
        ).json()) as { post: { id: string } }
      ).post;

      const other2Content = `收藏页拉黑测试动态 ${token}`;
      const other2Post = (
        (await (
          await other2Page.request.post('/api/posts', {
            data: { content: other2Content },
          })
        ).json()) as { post: { id: string } }
      ).post;

      // Bookmark all three posts
      for (const pid of [ownPost.id, other1Post.id, other2Post.id]) {
        expect(
          (
            await viewerPage.request.post(`/api/posts/${pid}/bookmark`)
          ).status(),
        ).toBe(200);
      }

      await viewerPage.setViewportSize({ width: 1280, height: 800 });
      await viewerPage.goto('/bookmarks');

      const ownCard = viewerPage
        .locator('article')
        .filter({ hasText: ownContent })
        .first();
      const other1Card = viewerPage
        .locator('article')
        .filter({ hasText: other1Content })
        .first();
      const other2Card = viewerPage
        .locator('article')
        .filter({ hasText: other2Content })
        .first();

      await expect(ownCard).toBeVisible();
      await expect(other1Card).toBeVisible();
      await expect(other2Card).toBeVisible();

      // 1. Own post in BookmarksView has full author menu (mute thread, pin, edit, delete)
      await ownCard.getByTestId('post-card-more-menu').click();
      await expect(
        ownCard.getByTestId('post-card-mute-thread-action'),
      ).toBeVisible();
      await expect(ownCard.getByTestId('post-card-pin-action')).toBeVisible();
      await expect(ownCard.getByTestId('post-card-edit-action')).toBeVisible();
      await expect(
        ownCard.getByTestId('post-card-delete-action'),
      ).toBeVisible();

      await viewerPage.screenshot({
        path: '/tmp/pr-screenshot-desktop-bookmarks-own-menu.png',
        fullPage: false,
      });

      // Pin from BookmarksView
      await ownCard.getByTestId('post-card-pin-action').click();
      await expect(ownCard.getByTestId('pinned-post-badge')).toBeVisible();

      // Delete own post from BookmarksView -> immediately removed
      await ownCard.getByTestId('post-card-more-menu').click();
      await ownCard.getByTestId('post-card-delete-action').click();
      const deleteDialog = viewerPage.getByTestId('delete-post-confirm-dialog');
      await expect(deleteDialog).toBeVisible();
      await deleteDialog.getByRole('button', { name: '确认删除' }).click();
      await expect(
        viewerPage.locator('article').filter({ hasText: ownContent }),
      ).toHaveCount(0);

      // 2. Other1 post in BookmarksView has full safety menu; muting removes it immediately
      await other1Card.getByTestId(`post-more-menu-${other1Post.id}`).click();
      await expect(
        other1Card.getByTestId('safety-menu-mute-thread'),
      ).toBeVisible();
      await expect(
        other1Card.getByTestId('safety-menu-add-to-list'),
      ).toBeVisible();
      await expect(other1Card.getByTestId('safety-menu-mute')).toBeVisible();
      await expect(other1Card.getByTestId('safety-menu-block')).toBeVisible();
      await expect(other1Card.getByTestId('safety-menu-report')).toBeVisible();

      await other1Card.getByTestId('safety-menu-mute').click();
      const muteDialog = viewerPage.getByTestId('mute-options-dialog');
      await expect(muteDialog).toBeVisible();
      await muteDialog.getByTestId('mute-confirm-btn').click();
      await expect(
        viewerPage.locator('article').filter({ hasText: other1Content }),
      ).toHaveCount(0);

      // 3. Other2 post in BookmarksView: blocking removes it immediately
      await other2Card.getByTestId(`post-more-menu-${other2Post.id}`).click();
      await other2Card.getByTestId('safety-menu-block').click();
      const blockDialog = viewerPage.getByTestId('feed-block-confirm-dialog');
      await expect(blockDialog).toBeVisible();
      await blockDialog.getByRole('button', { name: '确认拉黑' }).click();
      await expect(
        viewerPage.locator('article').filter({ hasText: other2Content }),
      ).toHaveCount(0);

      // 4. ProfileView own post has aligned author actions (mute thread, pin, edit, delete)
      await viewerPage.goto('/profile');
      const profileCard = viewerPage
        .locator('article')
        .filter({ hasText: profileKeepContent })
        .first();
      await expect(profileCard).toBeVisible();
      await profileCard.getByTestId('post-card-more-menu').click();
      await expect(
        profileCard.getByTestId('post-card-mute-thread-action'),
      ).toBeVisible();
      await expect(
        profileCard.getByTestId('post-card-pin-action'),
      ).toBeVisible();
      await expect(
        profileCard.getByTestId('post-card-edit-action'),
      ).toBeVisible();
      await expect(
        profileCard.getByTestId('post-card-delete-action'),
      ).toBeVisible();
    } finally {
      await viewerCtx.close();
      await other1Ctx.close();
      await other2Ctx.close();
    }
  });
});
