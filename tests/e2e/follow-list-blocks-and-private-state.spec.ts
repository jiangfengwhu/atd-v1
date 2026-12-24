import { type APIRequestContext, expect, test } from '@playwright/test';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginUser(
  request: APIRequestContext,
  email: string,
  nickname: string,
) {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const { devCode } = (await sendRes.json()) as { devCode: string };
  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  return (await verifyRes.json()) as {
    user: { id: string; nickname: string; email: string };
  };
}

test.describe
  .serial('Follow list blocks, private request 3-state button, and hover card cache invalidation', () => {
    test('1. 关注弹窗私密账号三态机：申请关注 -> 已申请 -> 重开持久化 -> 撤回申请且不误增关注数，同时过滤拉黑账号', async ({
      browser,
    }) => {
      const rand = Math.random().toString(36).slice(2, 6);

      // 1. Seed a private user who follows hub
      const privateCtx = await browser.newContext();
      const privateUser = await loginUser(
        privateCtx.request,
        makeEmail('priv-modal'),
        `私密作者${rand}`,
      );
      const privToggleRes = await privateCtx.request.put(
        '/api/users/me/privacy',
        {
          data: { isPrivate: true },
        },
      );
      expect(privToggleRes.status()).toBe(200);

      // 2. Seed a blocked user who also follows hub
      const blockedCtx = await browser.newContext();
      const blockedUser = await loginUser(
        blockedCtx.request,
        makeEmail('blk-modal'),
        `被拉黑用户${rand}`,
      );

      // 3. Seed a hub user (public)
      const hubCtx = await browser.newContext();
      const hubUser = await loginUser(
        hubCtx.request,
        makeEmail('hub-modal'),
        `公共主页${rand}`,
      );

      // Both privateUser and blockedUser follow hubUser
      expect(
        (
          await privateCtx.request.post(
            `/api/users/${encodeURIComponent(hubUser.user.id)}/follow`,
          )
        ).status(),
      ).toBe(200);
      expect(
        (
          await blockedCtx.request.post(
            `/api/users/${encodeURIComponent(hubUser.user.id)}/follow`,
          )
        ).status(),
      ).toBe(200);

      // 4. Viewer logs in, follows privateUser? No - viewer blocks blockedUser,
      // and privateUser also follows viewer so viewer can test on self followers modal too!
      const viewerCtx = await browser.newContext({
        viewport: { width: 1280, height: 900 },
      });
      const page = await viewerCtx.newPage();
      const viewer = await loginUser(
        page.request,
        makeEmail('viewer-modal'),
        `观察者${rand}`,
      );

      // privateUser follows viewer so we can check self profile followingCount doesn't increment
      expect(
        (
          await privateCtx.request.post(
            `/api/users/${encodeURIComponent(viewer.user.id)}/follow`,
          )
        ).status(),
      ).toBe(200);

      // Viewer blocks blockedUser
      expect(
        (
          await page.request.post(
            `/api/users/${encodeURIComponent(blockedUser.user.id)}/block`,
          )
        ).status(),
      ).toBe(200);

      // Visit hubUser profile and open followers modal: blockedUser must be filtered out
      await page.goto(`/users/${encodeURIComponent(hubUser.user.id)}`);
      const hubFollowersBtn = page
        .locator('main button')
        .filter({ hasText: /^\d+\s*粉丝$/ })
        .first();
      await expect(hubFollowersBtn).toBeVisible({ timeout: 10000 });
      await hubFollowersBtn.click();

      const modal = page.getByRole('dialog');
      await expect(modal).toBeVisible({ timeout: 5000 });
      await expect(modal.getByText(privateUser.user.nickname)).toBeVisible({
        timeout: 5000,
      });
      await expect(modal.getByText(blockedUser.user.nickname)).toHaveCount(0);
      await expect(
        modal.getByTestId('follows-modal-private-badge'),
      ).toBeVisible();

      // Click request-follow on private user in modal
      const requestBtn = modal.getByTestId('follows-modal-request-follow-btn');
      await expect(requestBtn).toBeVisible();
      await requestBtn.click();

      const pendingBtn = modal.getByTestId('follows-modal-follow-pending-btn');
      await expect(pendingBtn).toBeVisible({ timeout: 5000 });
      await expect(pendingBtn).toHaveText(/已申请/);
      await expect(page.getByText('已发送关注申请，等待对方审批')).toBeVisible({
        timeout: 5000,
      });

      await page.screenshot({
        path: '/tmp/follow-modal-private-pending.png',
      });

      // Close and reopen modal -> backend hasRequestedFollow keeps it in 已申请 state
      await page.keyboard.press('Escape');
      await expect(modal).toBeHidden({ timeout: 5000 });

      await hubFollowersBtn.click();
      await expect(modal).toBeVisible({ timeout: 5000 });
      const pendingBtnReopened = modal.getByTestId(
        'follows-modal-follow-pending-btn',
      );
      await expect(pendingBtnReopened).toBeVisible({ timeout: 5000 });
      await expect(pendingBtnReopened).toHaveText(/已申请/);

      // Second click withdraws follow request and restores request button
      await pendingBtnReopened.click();
      await expect(
        modal.getByTestId('follows-modal-request-follow-btn'),
      ).toBeVisible({ timeout: 5000 });
      await expect(page.getByText('已撤回关注申请')).toBeVisible({
        timeout: 5000,
      });

      // Now visit viewer's own profile -> open followers modal -> request private user ->
      // verify followingCount stays 0 (never falsely incremented)
      await page.goto(`/users/${encodeURIComponent(viewer.user.id)}`);
      const selfFollowingBtn = page
        .locator('main button')
        .filter({ hasText: /^0\s*关注$/ })
        .first();
      await expect(selfFollowingBtn).toBeVisible({ timeout: 10000 });

      const selfFollowersBtn = page
        .locator('main button')
        .filter({ hasText: /^\d+\s*粉丝$/ })
        .first();
      await selfFollowersBtn.click();
      await expect(modal).toBeVisible({ timeout: 5000 });
      await modal.getByTestId('follows-modal-request-follow-btn').click();
      await expect(
        modal.getByTestId('follows-modal-follow-pending-btn'),
      ).toBeVisible({ timeout: 5000 });
      await page.keyboard.press('Escape');
      await expect(modal).toBeHidden({ timeout: 5000 });
      await expect(selfFollowingBtn).toBeVisible();

      await viewerCtx.close();
      await hubCtx.close();
      await blockedCtx.close();
      await privateCtx.close();
    });

    test('2. 悬浮名片 UserHoverCard 在关注申请后及时失效缓存并展示私密账号与已申请标识', async ({
      browser,
    }) => {
      const rand = Math.random().toString(36).slice(2, 6);

      const privateCtx = await browser.newContext();
      const privateUser = await loginUser(
        privateCtx.request,
        makeEmail('hover-priv'),
        `名片私密${rand}`,
      );
      expect(
        (
          await privateCtx.request.put('/api/users/me/privacy', {
            data: { isPrivate: true },
          })
        ).status(),
      ).toBe(200);

      const viewerCtx = await browser.newContext({
        viewport: { width: 1280, height: 900 },
      });
      const page = await viewerCtx.newPage();
      await loginUser(
        page.request,
        makeEmail('hover-viewer'),
        `名片查看者${rand}`,
      );

      // Post mentioning the private user so HashtagText renders a UserHoverCard
      const postRes = await page.request.post('/api/posts', {
        data: {
          content: `测试悬浮名片缓存 @${privateUser.user.nickname} #测试名片${rand}`,
        },
      });
      expect(postRes.status()).toBe(201);

      await page.goto('/');
      const mentionTrigger = page
        .locator('main')
        .getByText(`@${privateUser.user.nickname}`)
        .first();
      await expect(mentionTrigger).toBeVisible({ timeout: 10000 });

      // First hover: caches profile in UserHoverCard profileCache
      await mentionTrigger.hover();
      const hoverCard = page.getByTestId('user-hover-card');
      await expect(hoverCard).toBeVisible({ timeout: 5000 });
      await expect(
        hoverCard.getByTestId('hover-card-private-badge'),
      ).toBeVisible();
      await expect(
        hoverCard.getByTestId('hover-card-pending-badge'),
      ).toHaveCount(0);

      // Click into private user's profile from the hover card and send follow request
      await hoverCard.getByRole('button', { name: /主页/ }).click();
      const reqBtn = page.getByTestId('profile-request-follow-btn');
      await expect(reqBtn).toBeVisible({ timeout: 10000 });
      await reqBtn.click();
      await expect(page.getByTestId('profile-follow-pending-btn')).toBeVisible({
        timeout: 5000,
      });

      // Navigate back to feed (SPA back button) so module-level profileCache is still in memory
      await page.goBack();
      await expect(mentionTrigger).toBeVisible({ timeout: 10000 });

      // Hover again -> cache was invalidated, so fresh profile shows 已申请 badge + 私密账号 badge
      await mentionTrigger.hover();
      await expect(hoverCard).toBeVisible({ timeout: 5000 });
      await expect(
        hoverCard.getByTestId('hover-card-private-badge'),
      ).toBeVisible();
      await expect(
        hoverCard.getByTestId('hover-card-pending-badge'),
      ).toBeVisible({ timeout: 5000 });

      await page.screenshot({
        path: '/tmp/hover-card-private-fresh.png',
      });

      await viewerCtx.close();
      await privateCtx.close();
    });
  });
