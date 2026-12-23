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
});
