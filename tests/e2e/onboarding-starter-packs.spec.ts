import { type APIRequestContext, expect, test } from '@playwright/test';

const RUN_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

function makeEmail(prefix: string): string {
  return `${prefix}-${RUN_ID}-${Math.random().toString(36).slice(2, 6)}@example.com`;
}

async function loginViaApi(
  request: APIRequestContext,
  email: string,
  nickname: string,
): Promise<{ id: string; nickname: string; isNewUser: boolean }> {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const { devCode } = await sendRes.json();

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const data = await verifyRes.json();
  return {
    id: data.user.id,
    nickname: data.user.nickname,
    isNewUser: data.isNewUser,
  };
}

test.describe('Post-signup onboarding wizard & starter packs batch follow', () => {
  test('new user signup opens 2-step onboarding wizard, updates profile, batch-follows starter pack, and lands on populated following feed; returning user skips wizard', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const topicTag = `冷启动话题${RUN_ID.slice(-4)}`;
    const creatorPostText = `冷启动测试动态-${RUN_ID} #${topicTag}`;

    // Seed two active creators with posts so starter packs & following feed have content
    const ctxSeed = await browser.newContext();
    try {
      await loginViaApi(
        ctxSeed.request,
        makeEmail('ob-creator-1'),
        `入门创作者A${RUN_ID.slice(-3)}`,
      );
      const post1 = await ctxSeed.request.post('/api/posts', {
        data: { content: creatorPostText },
      });
      expect(post1.status()).toBe(201);
    } finally {
      await ctxSeed.close();
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // 1) Sign up with a brand-new email via UI AuthDialog
    const newEmail = makeEmail('ob-new-user');
    const updatedNick = `新成员${RUN_ID.slice(-4)}`;
    const updatedBio = '热爱全栈与开源工具的新社区成员';

    await page.getByRole('button', { name: '登录 / 注册' }).click();
    await page.locator('#auth-email').fill(newEmail);
    await page.getByRole('button', { name: '获取验证码' }).click();
    await page.getByRole('button', { name: '一键填入' }).click();
    await page.getByRole('button', { name: '验证并登录' }).click();

    // Onboarding wizard Step 1 opens automatically
    const wizard = page.getByTestId('onboarding-wizard-dialog');
    await expect(wizard).toBeVisible({ timeout: 10000 });
    await expect(wizard.getByText('新用户引导 · 第 1/2 步')).toBeVisible();

    await wizard.locator('#onboarding-nickname').fill(updatedNick);
    await wizard.locator('#onboarding-bio').fill(updatedBio);

    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/onboarding-step1-desktop.png' });
    }

    await wizard.getByTestId('onboarding-step1-next-btn').click();

    // Step 2: Topic Starter Packs
    await expect(wizard.getByText('新用户引导 · 第 2/2 步')).toBeVisible({
      timeout: 10000,
    });
    const selector = wizard.getByTestId('starter-packs-wizard');
    await expect(selector).toBeVisible({ timeout: 10000 });

    if (shouldCapture) {
      await page.waitForTimeout(200);
      await page.screenshot({ path: '/tmp/onboarding-step2-desktop.png' });
    }

    // Batch-follow selected creators
    await wizard.getByTestId('starter-packs-submit-wizard').click();
    await expect(wizard).toBeHidden({ timeout: 10000 });

    // Should land on Following tab with updated nickname visible
    await expect(
      page.getByRole('button', { name: `个人资料 ${updatedNick}` }),
    ).toBeVisible({ timeout: 10000 });
    await expect(
      page.getByRole('button', { name: '我的关注' }),
    ).toHaveAttribute('aria-pressed', 'true');

    // 2) Adding another account via account menu and switching back to existing account does NOT trigger onboarding wizard
    const secondEmail = makeEmail('ob-second-acc');
    const secondNick = `多账号B${RUN_ID.slice(-4)}`;
    await page.getByRole('button', { name: `个人资料 ${updatedNick}` }).click();
    await page.getByRole('menuitem', { name: '添加其他账号' }).click();
    await page.locator('#auth-email').fill(secondEmail);
    await page.getByRole('button', { name: '获取验证码' }).click();
    await page.getByRole('button', { name: '一键填入' }).click();
    await page.locator('#auth-nickname').fill(secondNick);
    await page.getByRole('button', { name: '验证并登录' }).click();

    await expect(
      page.getByRole('button', { name: `个人资料 ${secondNick}` }),
    ).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('onboarding-wizard-dialog')).toHaveCount(0);

    // Switch back to first account via account menu -> still no onboarding wizard
    await page.getByRole('button', { name: `个人资料 ${secondNick}` }).click();
    await page.getByRole('menuitem', { name: new RegExp(updatedNick) }).click();
    await expect(
      page.getByRole('button', { name: `个人资料 ${updatedNick}` }),
    ).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('onboarding-wizard-dialog')).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });

  test('0-following user sees inline starter packs on Following empty state (desktop & mobile) and can batch-follow directly, plus DiscoverSidebar Follow All works', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // Seed a creator with a post
    const ctxCreator = await browser.newContext();
    try {
      await loginViaApi(
        ctxCreator.request,
        makeEmail('empty-creator'),
        `活跃作者${RUN_ID.slice(-4)}`,
      );
      const postRes = await ctxCreator.request.post('/api/posts', {
        data: {
          content: `测试关注流空状态批量关注-${RUN_ID} #前端架构`,
        },
      });
      expect(postRes.status()).toBe(201);
    } finally {
      await ctxCreator.close();
    }

    // Login as a fresh user with 0 follows via API
    await loginViaApi(
      page.request,
      makeEmail('zero-follow-user'),
      `零关注用户${RUN_ID.slice(-4)}`,
    );

    // 1) Desktop (1280x800): Following empty state shows inline starter packs
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.getByRole('button', { name: '我的关注' }).click();

    const emptyPanel = page.getByTestId('empty-following-starter-packs');
    await expect(emptyPanel).toBeVisible({ timeout: 10000 });
    await expect(emptyPanel.getByTestId('starter-packs-inline')).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByTestId('empty-following-discover-btn')).toHaveCount(
      0,
    );

    // DiscoverSidebar also shows "一键关注全部"
    const followAllBtn = page
      .locator('aside')
      .getByTestId('discover-follow-all-btn');
    await expect(followAllBtn).toBeVisible({ timeout: 10000 });

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/following-empty-starter-packs-desktop.png',
      });
    }

    // 2) Mobile (390x844): Following empty state ALSO shows inline starter packs
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(emptyPanel).toBeVisible();
    await expect(emptyPanel.getByTestId('starter-packs-inline')).toBeVisible();

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/following-empty-starter-packs-mobile.png',
      });
    }

    // Batch follow directly from inline starter packs panel
    await emptyPanel.getByTestId('starter-packs-submit-inline').click();
    await expect(page.locator('main article').first()).toBeVisible({
      timeout: 10000,
    });

    // 3) Verify DiscoverSidebar "一键关注全部" on desktop with another 0-follow user
    await page.setViewportSize({ width: 1280, height: 800 });
    await loginViaApi(
      page.request,
      makeEmail('sidebar-batch-user'),
      `侧栏批量关注${RUN_ID.slice(-4)}`,
    );
    await page.goto('/');
    const sidebarFollowAll = page
      .locator('aside')
      .getByTestId('discover-follow-all-btn');
    await expect(sidebarFollowAll).toBeVisible({ timeout: 10000 });
    await sidebarFollowAll.click();
    await expect(sidebarFollowAll).toBeHidden({ timeout: 10000 });

    expect(pageErrors).toEqual([]);
  });

  test('new user with custom nickname lands directly on step 2, has single cross-pack submit button, and syncs URL + view when completing from post detail', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const topicA = `跨包话题A${RUN_ID.slice(-4)}`;
    const topicB = `跨包话题B${RUN_ID.slice(-4)}`;
    let seededPostId = '';
    let creatorAId = '';
    let creatorBId = '';

    // Seed two creators in two distinct topics
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    try {
      const creatorA = await loginViaApi(
        ctxA.request,
        makeEmail('pack-a-creator'),
        `话题A作者${RUN_ID.slice(-3)}`,
      );
      creatorAId = creatorA.id;
      const postA = await ctxA.request.post('/api/posts', {
        data: { content: `跨包测试动态A-${RUN_ID} #${topicA}` },
      });
      expect(postA.status()).toBe(201);
      const postAData = (await postA.json()) as { post: { id: string } };
      seededPostId = postAData.post.id;

      const creatorB = await loginViaApi(
        ctxB.request,
        makeEmail('pack-b-creator'),
        `话题B作者${RUN_ID.slice(-3)}`,
      );
      creatorBId = creatorB.id;
      const postB = await ctxB.request.post('/api/posts', {
        data: { content: `跨包测试动态B-${RUN_ID} #${topicB}` },
      });
      expect(postB.status()).toBe(201);
    } finally {
      await ctxA.close();
      await ctxB.close();
    }

    // Intercept starter-packs so Topic A & Topic B are deterministic and always at the top
    await page.route('**/api/discover/starter-packs*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          packs: [
            {
              id: `topic:${topicA}`,
              tag: topicA,
              title: `#${topicA} 活跃创作者`,
              description: '测试话题 A 入门包',
              postsCount: 5,
              heatScore: 100,
              users: [
                {
                  id: creatorAId,
                  nickname: `话题A作者${RUN_ID.slice(-3)}`,
                  avatarSeed: 'seed-a',
                  avatarUrl: '',
                  bio: '专注话题 A',
                  followersCount: 1,
                  postsCount: 1,
                  topicPostsCount: 1,
                },
              ],
            },
            {
              id: `topic:${topicB}`,
              tag: topicB,
              title: `#${topicB} 活跃创作者`,
              description: '测试话题 B 入门包',
              postsCount: 4,
              heatScore: 90,
              users: [
                {
                  id: creatorBId,
                  nickname: `话题B作者${RUN_ID.slice(-3)}`,
                  avatarSeed: 'seed-b',
                  avatarUrl: '',
                  bio: '专注话题 B',
                  followersCount: 1,
                  postsCount: 1,
                  topicPostsCount: 1,
                },
              ],
            },
          ],
        }),
      });
    });

    // Navigate to a non-feed page (post detail) before signing up
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/posts/${seededPostId}`);
    await expect(page.getByText(`跨包测试动态A-${RUN_ID}`).first()).toBeVisible(
      {
        timeout: 10000,
      },
    );

    // Sign up WITH custom nickname in AuthDialog
    const customNick = `直达新成员${RUN_ID.slice(-4)}`;
    await page.getByRole('button', { name: '登录 / 注册' }).click();
    await page.locator('#auth-email').fill(makeEmail('direct-step2'));
    await page.getByRole('button', { name: '获取验证码' }).click();
    await page.getByRole('button', { name: '一键填入' }).click();
    await page.locator('#auth-nickname').fill(customNick);
    await page.getByRole('button', { name: '验证并登录' }).click();

    // Wizard opens directly on Step 2 (starter packs), NOT Step 1
    const wizard = page.getByTestId('onboarding-wizard-dialog');
    await expect(wizard).toBeVisible({ timeout: 10000 });
    await expect(wizard.getByText('新用户引导 · 第 2/2 步')).toBeVisible();
    await expect(wizard.getByTestId('starter-packs-wizard')).toBeVisible({
      timeout: 10000,
    });

    // Conflicting per-pack submit button must NOT exist
    await expect(
      wizard.getByTestId('starter-pack-follow-pack-btn'),
    ).toHaveCount(0);

    // Secondary button still allows switching back to Step 1 profile card
    await wizard.getByTestId('onboarding-step2-back-btn').click();
    await expect(wizard.getByText('新用户引导 · 第 1/2 步')).toBeVisible();
    await expect(wizard.locator('#onboarding-nickname')).toHaveValue(
      customNick,
    );
    await wizard.getByTestId('onboarding-step1-skip-btn').click();
    await expect(wizard.getByText('新用户引导 · 第 2/2 步')).toBeVisible();

    // Select creator in Topic B in addition to default-selected creator in Topic A
    await wizard.getByTestId(`starter-pack-tab-${topicB}`).click();
    await wizard.getByTestId('starter-pack-toggle-all').click();

    const submitBtn = wizard.getByTestId('starter-packs-submit-wizard');
    await expect(submitBtn).toContainText('一键关注已选 (2)');

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/onboarding-direct-step2-desktop.png',
      });
    }

    // Intercept batch follow request to verify both Topic A & Topic B creators are sent together
    const followReqPromise = page.waitForRequest(
      (req) =>
        req.url().includes('/api/users/follow-batch') &&
        req.method() === 'POST',
    );
    await submitBtn.click();
    const followReq = await followReqPromise;
    const payload = followReq.postDataJSON() as { userIds: string[] };
    expect(payload.userIds.sort()).toEqual([creatorAId, creatorBId].sort());

    await expect(wizard).toBeHidden({ timeout: 10000 });

    // Route & view MUST both synchronize to Following feed (no longer stuck on post detail)
    await expect(page).toHaveURL(/\/\?sort=following$/);
    await expect(
      page.getByRole('button', { name: '我的关注' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('main article').first()).toBeVisible({
      timeout: 10000,
    });

    expect(pageErrors).toEqual([]);
  });

  test('handles zero-follow wizard feedback without silent close and aligns DiscoverSidebar partial-success state', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const ctxCreator1 = await browser.newContext();
    const ctxCreator2 = await browser.newContext();
    let creator1Id = '';
    let creator2Id = '';
    try {
      const c1 = await loginViaApi(
        ctxCreator1.request,
        makeEmail('partial-c1'),
        `可关注作者${RUN_ID.slice(-3)}`,
      );
      creator1Id = c1.id;
      const c2 = await loginViaApi(
        ctxCreator2.request,
        makeEmail('partial-c2'),
        `被跳过作者${RUN_ID.slice(-3)}`,
      );
      creator2Id = c2.id;
    } finally {
      await ctxCreator1.close();
      await ctxCreator2.close();
    }

    // Login as a test user
    await loginViaApi(
      page.request,
      makeEmail('partial-viewer'),
      `反馈验证用户${RUN_ID.slice(-3)}`,
    );

    // Mock recommended users with creator1 (followable) and creator2 (skipped/blocked)
    await page.route('**/api/discover/recommended-users*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          users: [
            {
              id: creator1Id,
              nickname: `可关注作者${RUN_ID.slice(-3)}`,
              avatarSeed: 'c1',
              avatarUrl: '',
              bio: '正常作者',
              followersCount: 10,
              postsCount: 2,
              isFollowing: false,
            },
            {
              id: creator2Id,
              nickname: `被跳过作者${RUN_ID.slice(-3)}`,
              avatarSeed: 'c2',
              avatarUrl: '',
              bio: '已拉黑作者',
              followersCount: 5,
              postsCount: 1,
              isFollowing: false,
            },
          ],
        }),
      });
    });

    // Mock starter packs with creator2 (which will return followedCount: 0, skipped)
    await page.route('**/api/discover/starter-packs*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          packs: [
            {
              id: 'topic:test-skip',
              tag: '测试跳过',
              title: '#测试跳过 活跃创作者',
              description: '用于验证零关注提示',
              postsCount: 1,
              heatScore: 50,
              users: [
                {
                  id: creator2Id,
                  nickname: `被跳过作者${RUN_ID.slice(-3)}`,
                  avatarSeed: 'c2',
                  avatarUrl: '',
                  bio: '不可用作者',
                  followersCount: 5,
                  postsCount: 1,
                  topicPostsCount: 1,
                },
              ],
            },
          ],
        }),
      });
    });

    // Mock follow-batch: creator1 succeeds, creator2 is skipped
    await page.route('**/api/users/follow-batch', async (route) => {
      const body = route.request().postDataJSON() as { userIds: string[] };
      const followedUserIds = body.userIds.filter((id) => id === creator1Id);
      const skippedUserIds = body.userIds.filter((id) => id === creator2Id);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          followedCount: followedUserIds.length,
          followedUserIds,
          alreadyFollowingUserIds: [],
          skippedUserIds,
          followingCount: followedUserIds.length,
        }),
      });
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const aside = page.locator('aside');
    const followAllBtn = aside.getByTestId('discover-follow-all-btn');
    await expect(followAllBtn).toBeVisible({ timeout: 10000 });
    await followAllBtn.click();

    // creator1 should be marked 已关注, creator2 MUST stay 关注 (not erroneously marked 已关注)
    const rows = aside.locator('section').nth(1).locator('ul > li');
    await expect(
      rows.nth(0).getByRole('button', { name: '已关注' }),
    ).toBeVisible({ timeout: 10000 });
    await expect(
      rows.nth(1).getByRole('button', { name: '关注' }),
    ).toBeVisible();
    await expect(
      page.getByText(/已关注 1 位推荐作者，1 位因拉黑或账号不可用被跳过/),
    ).toBeVisible({ timeout: 10000 });

    // Open starter packs via DiscoverSidebar persistent entry & test followedCount === 0 does NOT close modal
    const starterPackEntryBtn = aside.getByTestId('discover-starter-packs-btn');
    await expect(starterPackEntryBtn).toBeVisible();
    await starterPackEntryBtn.click();

    const wizard = page.getByTestId('onboarding-wizard-dialog');
    await expect(wizard).toBeVisible({ timeout: 10000 });
    await expect(wizard.getByTestId('starter-packs-wizard')).toBeVisible({
      timeout: 10000,
    });

    await wizard.getByTestId('starter-packs-submit-wizard').click();

    // Dialog MUST remain open and display feedback banner explaining why followedCount === 0
    await expect(wizard).toBeVisible();
    await expect(wizard.getByTestId('starter-packs-feedback')).toContainText(
      '未新增关注',
    );

    // User can still manually close the dialog
    await wizard.getByTestId('onboarding-step2-skip-btn').click();
    await expect(wizard).toBeHidden({ timeout: 10000 });

    expect(pageErrors).toEqual([]);
  });

  test('new user registering via restricted action skips wizard, then re-enters starter packs from desktop sidebar and mobile discover drawer', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const postMarker = `受限操作注册测试-${RUN_ID}`;
    const ctxSeed = await browser.newContext();
    try {
      await loginViaApi(
        ctxSeed.request,
        makeEmail('pending-creator'),
        `热门作者${RUN_ID.slice(-3)}`,
      );
      const postRes = await ctxSeed.request.post('/api/posts', {
        data: { content: `${postMarker} #工程效率` },
      });
      expect(postRes.status()).toBe(201);
    } finally {
      await ctxSeed.close();
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    const targetCard = page.locator('main article', { hasText: postMarker });
    await expect(targetCard).toBeVisible({ timeout: 10000 });

    // Click Like as guest -> opens AuthDialog with pendingAction
    await targetCard.getByRole('button', { name: /点赞/ }).click();
    await page.locator('#auth-email').fill(makeEmail('pending-new-user'));
    await page.getByRole('button', { name: '获取验证码' }).click();
    await page.getByRole('button', { name: '一键填入' }).click();
    await page.locator('#auth-nickname').fill(`受限新用户${RUN_ID.slice(-4)}`);
    await page.getByRole('button', { name: '验证并登录' }).click();

    // Pending like completes without interrupting with onboarding wizard
    await expect(
      targetCard.getByRole('button', { name: /点赞/ }),
    ).toHaveAttribute('aria-pressed', 'true', { timeout: 10000 });
    await expect(page.getByTestId('onboarding-wizard-dialog')).toHaveCount(0);

    // Desktop DiscoverSidebar has persistent "浏览话题入门包" entry
    const desktopEntryBtn = page
      .locator('aside')
      .getByTestId('discover-starter-packs-btn');
    await expect(desktopEntryBtn).toBeVisible({ timeout: 10000 });

    if (shouldCapture) {
      await expect(page.locator('main article').first()).toBeVisible({
        timeout: 10000,
      });
      await expect(
        page.locator('aside').getByTestId('discover-follow-all-btn'),
      ).toBeVisible({ timeout: 10000 });
      await page.screenshot({
        path: '/tmp/discover-starter-packs-entry-desktop.png',
      });
    }

    await desktopEntryBtn.click();
    const wizard = page.getByTestId('onboarding-wizard-dialog');
    await expect(wizard).toBeVisible({ timeout: 10000 });
    await expect(wizard.getByTestId('starter-packs-wizard')).toBeVisible({
      timeout: 10000,
    });
    await wizard.getByTestId('onboarding-step2-skip-btn').click();
    await expect(wizard).toBeHidden({ timeout: 10000 });

    // Mobile DiscoverDrawer also exposes persistent "浏览话题入门包" entry and completes batch follow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('mobile-discover-trigger').click();
    const mobileDrawer = page.getByTestId('mobile-discover-drawer');
    await expect(mobileDrawer).toBeVisible({ timeout: 10000 });

    const mobileEntryBtn = mobileDrawer.getByTestId(
      'discover-starter-packs-btn',
    );
    await expect(mobileEntryBtn).toBeVisible({ timeout: 10000 });

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/discover-starter-packs-entry-mobile.png',
      });
    }

    await mobileEntryBtn.click();
    await expect(mobileDrawer).toBeHidden({ timeout: 10000 });
    await expect(wizard).toBeVisible({ timeout: 10000 });
    await expect(wizard.getByTestId('starter-packs-wizard')).toBeVisible({
      timeout: 10000,
    });
    await wizard.getByTestId('starter-packs-submit-wizard').click();
    await expect(wizard).toBeHidden({ timeout: 10000 });
    await expect(page).toHaveURL(/\/\?sort=following$/);

    expect(pageErrors).toEqual([]);
  });
});
