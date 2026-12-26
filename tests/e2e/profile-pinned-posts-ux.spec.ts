import { type APIRequestContext, expect, test } from '@playwright/test';

const RUN_ID = `pinux-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

function makeEmail(label: string): string {
  return `${label}-${RUN_ID}@example.com`;
}

async function loginUserViaApi(
  request: APIRequestContext,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const { devCode } = await sendRes.json();
  expect(devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

async function createPostViaApi(
  request: APIRequestContext,
  content: string,
): Promise<string> {
  const res = await request.post('/api/posts', {
    data: { content, visibility: 'public' },
  });
  expect(res.status()).toBe(201);
  const body = await res.json();
  return body.post.id as string;
}

async function pinPostViaApi(
  request: APIRequestContext,
  postId: string,
): Promise<void> {
  const res = await request.post('/api/users/me/pinned-posts', {
    data: { postId },
  });
  expect(res.status()).toBe(200);
}

test.describe('Profile multi-pinned posts UX: collapsible section, 44x44 touch targets, optimistic reorder, and quota preflight', () => {
  test('verifies collapsed pinned section, 44x44px anti-misclick reorder, optimistic rollback, a11y focus & live region, and 5/5 quota preflight', async ({
    page,
  }) => {
    const user = await loginUserViaApi(
      page.request,
      makeEmail('pin-ux'),
      `置顶体验${RUN_ID.slice(-4)}`,
    );

    // Create 6 posts: pin first 5, leave 6th as regular latest post
    const markers = [1, 2, 3, 4, 5, 6].map(
      (i) => `置顶体验动态-${i}-${RUN_ID}`,
    );
    const postIds: string[] = [];
    for (const marker of markers) {
      postIds.push(await createPostViaApi(page.request, marker));
    }
    for (let i = 0; i < 5; i++) {
      await pinPostViaApi(page.request, postIds[i]);
    }

    // 1. Verify /api/auth/me exposes pinnedPostIds
    const meRes = await page.request.get('/api/auth/me');
    expect(meRes.status()).toBe(200);
    const meJson = await meRes.json();
    expect(meJson.user.pinnedPostIds).toEqual(postIds.slice(0, 5));

    // 2. Open own profile on desktop viewport
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/users/${user.id}`);

    const pinnedSection = page.getByTestId('profile-pinned-section');
    await expect(pinnedSection).toBeVisible();
    await expect(
      page.getByTestId('profile-pinned-section-heading'),
    ).toContainText('置顶动态（5/5）');

    // Default collapsed: only 1st pinned post visible inside pinned section + toggle for remaining 4
    const pinnedArticles = pinnedSection.locator('article');
    await expect(pinnedArticles).toHaveCount(1);
    await expect(pinnedArticles.nth(0)).toContainText(markers[0]);
    await expect(
      pinnedArticles.nth(0).getByTestId('pinned-post-badge'),
    ).toContainText('已置顶 1/5');

    const toggleBtn = page.getByTestId('profile-pinned-toggle');
    await expect(toggleBtn).toBeVisible();
    await expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    await expect(toggleBtn).toContainText('展开其余 4 条置顶动态');

    // Latest timeline divider and 6th regular post are visible right below
    await expect(page.getByTestId('profile-latest-divider')).toContainText(
      '最新动态',
    );
    const latestSection = page.getByTestId('profile-latest-section');
    await expect(latestSection).toContainText(markers[5]);

    await page.screenshot({
      path: '/tmp/pr-screenshot-desktop-profile-pinned-collapsed.png',
      fullPage: false,
    });

    // 3. Expand all 5 pinned posts and verify badge numbering & 44x44px hit targets
    await toggleBtn.click();
    await expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    await expect(toggleBtn).toContainText('收起其余 4 条置顶动态');
    await expect(pinnedArticles).toHaveCount(5);
    await expect(
      pinnedArticles.nth(2).getByTestId('pinned-post-badge'),
    ).toContainText('已置顶 3/5');

    const moveUpBtn2 = page.getByTestId(`pin-move-up-${postIds[2]}`);
    const moveDownBtn2 = page.getByTestId(`pin-move-down-${postIds[2]}`);
    const upBox = await moveUpBtn2.boundingBox();
    const downBox = await moveDownBtn2.boundingBox();
    expect(upBox).not.toBeNull();
    expect(downBox).not.toBeNull();
    expect(upBox?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(upBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(downBox?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(downBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    // Click the gap inside the reorder toolbar -> must NOT navigate to post detail
    const controlsBox = await page
      .getByTestId(`pin-reorder-controls-${postIds[2]}`)
      .boundingBox();
    expect(controlsBox).not.toBeNull();
    if (upBox && downBox) {
      const gapX =
        upBox.x + upBox.width + (downBox.x - (upBox.x + upBox.width)) / 2;
      const gapY = upBox.y + upBox.height / 2;
      await page.mouse.click(gapX, gapY);
      await expect(page).toHaveURL(new RegExp(`/users/${user.id}`));
      await expect(pinnedSection).toBeVisible();
    }

    // 4. Optimistic reorder + focus preservation + aria-live announcement
    const releaseReorder: { current: (() => void) | null } = { current: null };
    await page.route('**/api/users/me/pinned-posts/order', async (route) => {
      await new Promise<void>((resolve) => {
        releaseReorder.current = resolve;
      });
      await route.continue();
    });

    const reorderResponsePromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/users/me/pinned-posts/order') &&
        res.request().method() === 'PUT',
    );
    await moveUpBtn2.focus();
    await moveUpBtn2.click();

    // Immediately reordered optimistically BEFORE server responds
    await expect(pinnedArticles.nth(1)).toContainText(markers[2]);
    await expect(pinnedArticles.nth(2)).toContainText(markers[1]);
    await expect(page.getByTestId('pinned-reorder-live-region')).toContainText(
      '已移至第 2 位，共 5 条置顶',
    );

    // Focus stays on the same post's up button (since position 1 still allows moving up)
    await expect(moveUpBtn2).toBeFocused();

    // Release server request, wait for completion, then unroute
    releaseReorder.current?.();
    const reorderResponse = await reorderResponsePromise;
    expect(reorderResponse.status()).toBe(200);
    await page.unroute('**/api/users/me/pinned-posts/order');
    await expect(pinnedArticles.nth(1)).toContainText(markers[2]);

    await page.screenshot({
      path: '/tmp/pr-screenshot-desktop-profile-pinned-expanded.png',
      fullPage: false,
    });

    // 5. Simulate server error on reorder -> optimistic swap rolls back atomically with error toast
    await page.route('**/api/users/me/pinned-posts/order', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: '模拟排序服务异常' }),
      });
    });

    await moveUpBtn2.click();
    await expect(page.getByText('模拟排序服务异常')).toBeVisible();
    // Rolled back to [0, 2, 1, 3, 4]
    await expect(pinnedArticles.nth(0)).toContainText(markers[0]);
    await expect(pinnedArticles.nth(1)).toContainText(markers[2]);
    await page.unroute('**/api/users/me/pinned-posts/order');

    // 6. Quota 5/5 preflight guard: clicking 6th post in SafetyActionMenu and PostDetailView does NOT send POST /api/users/me/pinned-posts
    let pinApiCalls = 0;
    await page.route('**/api/users/me/pinned-posts', async (route) => {
      if (route.request().method() === 'POST') {
        pinApiCalls += 1;
      }
      await route.continue();
    });

    // Check SafetyActionMenu on 6th post in Profile latest section
    const sixthCard = latestSection
      .locator('article')
      .filter({ hasText: markers[5] })
      .first();
    await sixthCard.getByTestId('post-card-more-menu').click();
    const menuPinAction = sixthCard.getByTestId('post-card-pin-action');
    await expect(menuPinAction).toBeVisible();
    await expect(menuPinAction).toContainText('置顶已满（5/5）');
    await expect(menuPinAction).toHaveAttribute('aria-disabled', 'true');
    await menuPinAction.click({ force: true });
    await expect(
      page.getByText('最多只能置顶 5 条动态，请先取消一条已有置顶'),
    ).toBeVisible();
    expect(pinApiCalls).toBe(0);

    // Check PostDetailView pin button on 6th post
    await sixthCard.click();
    const detailPinBtn = page.getByTestId('pin-post-button');
    await expect(detailPinBtn).toBeVisible();
    await expect(detailPinBtn).toContainText('置顶已满（5/5）');
    await expect(detailPinBtn).toHaveAttribute('aria-disabled', 'true');
    await detailPinBtn.click({ force: true });
    expect(pinApiCalls).toBe(0);

    // 7. Mobile viewport screenshot of collapsed profile pinned section
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/users/${user.id}`);
    await expect(page.getByTestId('profile-pinned-section')).toBeVisible();
    await expect(page.getByTestId('profile-pinned-toggle')).toBeVisible();
    await page.screenshot({
      path: '/tmp/pr-screenshot-mobile-profile-pinned.png',
      fullPage: false,
    });
  });
});
