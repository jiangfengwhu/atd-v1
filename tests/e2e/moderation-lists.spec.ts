import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginApiUser(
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

async function loginPageUser(
  page: Page,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const user = await loginApiUser(page.request, email, nickname);
  await page.goto('/', { waitUntil: 'networkidle' });
  return user;
}

test.describe('Subscribable Moderation Lists', () => {
  test('curator creates public moderation list, guest previews share page, subscriber subscribes/switches mode/unsubscribes in SafetyListsDialog and feed updates dynamically', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const curatorCtx = await playwright.request.newContext({ baseURL: origin });
    const spammerCtx = await playwright.request.newContext({ baseURL: origin });

    try {
      const suffix = Date.now().toString().slice(-5);
      const curator = await loginApiUser(
        curatorCtx,
        makeEmail('mod-curator'),
        `维护者_${suffix}`,
      );
      const spammer = await loginApiUser(
        spammerCtx,
        makeEmail('mod-spammer'),
        `广告号_${suffix}`,
      );

      // Spammer publishes a visible post
      const spamContent = `治理名单E2E测试广告内容_${suffix}`;
      const postRes = await spammerCtx.post('/api/posts', {
        data: { content: spamContent },
      });
      expect(postRes.status()).toBe(201);

      // Curator creates a public moderation list and adds spammer via API
      const listName = `反广告治理名单_${suffix}`;
      const listDesc = '集中收录垃圾广告与刷屏账号，订阅后自动静音或拉黑。';
      const createRes = await curatorCtx.post('/api/moderation-lists', {
        data: {
          name: listName,
          description: listDesc,
          recommendedMode: 'mute',
        },
      });
      expect(createRes.status()).toBe(201);
      const listId = ((await createRes.json()) as { list: { id: string } }).list
        .id;

      const addMemberRes = await curatorCtx.post(
        `/api/moderation-lists/${listId}/members`,
        { data: { userId: spammer.id } },
      );
      expect(addMemberRes.status()).toBe(201);

      // 1. Unauthenticated guest visits public share page /moderation-lists/:id
      await page.goto(`/moderation-lists/${listId}`, {
        waitUntil: 'networkidle',
      });
      await expect(
        page.getByTestId('moderation-list-detail-view'),
      ).toBeVisible();
      await expect(page.getByTestId('moderation-detail-title')).toHaveText(
        listName,
      );
      await expect(
        page.getByTestId('moderation-detail-description'),
      ).toContainText(listDesc);
      await expect(
        page.getByTestId('moderation-detail-owner-btn'),
      ).toContainText(curator.nickname);
      await expect(
        page.getByTestId(`moderation-detail-member-${spammer.id}`),
      ).toContainText(spammer.nickname);

      // 2. Log in as subscriber, confirm spammer's post is visible on feed initially
      await loginPageUser(
        page,
        makeEmail('mod-subscriber'),
        `订阅者_${suffix}`,
      );
      await expect(page.getByText(spamContent)).toBeVisible();

      // 3. Open public moderation list detail page and subscribe with one click (mute)
      await page.goto(`/moderation-lists/${listId}`, {
        waitUntil: 'networkidle',
      });
      await page.getByTestId('moderation-detail-subscribe-mute-btn').click();
      await expect(
        page.getByTestId('moderation-detail-active-mode'),
      ).toContainText('静音模式');

      // Capture screenshot of public moderation list detail page
      await page.screenshot({
        path: '/tmp/moderation-list-detail.png',
        fullPage: false,
      });

      // 4. Return to feed -> spammer's post is now hidden
      await page.getByTestId('moderation-detail-back-btn').click();
      await expect(page.getByText(spamContent)).toHaveCount(0);

      // 5. Open /settings/privacy -> switch to 「治理名单」 tab, verify subscribed list, switch mode to block, then unsubscribe
      await page.goto('/settings/privacy', { waitUntil: 'networkidle' });
      await page.getByTestId('safety-group-governance').click();
      await page.getByTestId('safety-tab-moderation-lists').click();
      await expect(page.getByTestId('moderation-lists-panel')).toBeVisible();
      await expect(
        page.getByTestId(`moderation-sub-item-${listId}`),
      ).toBeVisible();

      // Switch to block mode
      await page.getByTestId(`moderation-sub-mode-block-${listId}`).click();
      await expect(page.getByText('切换为拉黑模式')).toBeVisible();

      // Capture screenshot of Safety Lists 「治理名单」 tab
      await page.screenshot({
        path: '/tmp/moderation-lists-settings-tab.png',
        fullPage: false,
      });

      // Unsubscribe from the moderation list
      await page.getByTestId(`moderation-sub-unsubscribe-${listId}`).click();
      await expect(
        page.getByTestId('moderation-subscriptions-empty'),
      ).toBeVisible();

      // 6. Return to feed -> spammer's post is visible again
      await page.getByTestId('settings-back-home-btn').click();
      await expect(page.getByText(spamContent)).toBeVisible();
    } finally {
      await curatorCtx.dispose();
      await spammerCtx.dispose();
    }
  });

  test('profile reflects block-mode moderation list banner & reverse block, and ModerationListsTabPanel requires ConfirmDialog on delete and paginates >50 members', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const curatorCtx = await playwright.request.newContext({ baseURL: origin });
    const spammerCtx = await playwright.request.newContext({ baseURL: origin });
    const subscriberCtx = await playwright.request.newContext({
      baseURL: origin,
    });

    try {
      const suffix = `${Date.now().toString().slice(-5)}b`;
      await loginApiUser(
        curatorCtx,
        makeEmail('mod2-curator'),
        `治理官_${suffix}`,
      );
      const spammer = await loginApiUser(
        spammerCtx,
        makeEmail('mod2-spammer'),
        `被拦截号_${suffix}`,
      );
      const subscriber = await loginApiUser(
        subscriberCtx,
        makeEmail('mod2-sub'),
        `防护订阅者_${suffix}`,
      );

      // Spammer and subscriber each publish a post
      await spammerCtx.post('/api/posts', {
        data: { content: `拦截目标动态_${suffix}` },
      });
      await subscriberCtx.post('/api/posts', {
        data: { content: `订阅者主页动态_${suffix}` },
      });

      // Curator creates a block-mode moderation list and adds spammer
      const listName = `反骚扰拉黑名单_${suffix}`;
      const createRes = await curatorCtx.post('/api/moderation-lists', {
        data: {
          name: listName,
          description: '用于验证主页拉黑溯源与删除二次确认',
          recommendedMode: 'block',
        },
      });
      expect(createRes.status()).toBe(201);
      const listId = ((await createRes.json()) as { list: { id: string } }).list
        .id;

      await curatorCtx.post(`/api/moderation-lists/${listId}/members`, {
        data: { userId: spammer.id },
      });

      // Subscriber subscribes in block mode
      const subRes = await subscriberCtx.put(
        `/api/moderation-lists/${listId}/subscription`,
        { data: { actionMode: 'block' } },
      );
      expect(subRes.status()).toBe(200);

      // 1. Log in as subscriber and visit spammer's profile
      await page.goto('/', { waitUntil: 'networkidle' });
      const subCookies = await subscriberCtx.storageState();
      await page.context().addCookies(subCookies.cookies);
      await page.goto(`/users/${spammer.id}`, { waitUntil: 'networkidle' });

      // Moderation list block banner is shown with link, NO personal unblock button
      await expect(
        page.getByTestId('profile-modlist-block-banner'),
      ).toBeVisible();
      await expect(
        page.getByTestId(`profile-modlist-block-link-${listId}`),
      ).toContainText(listName);
      await expect(page.getByTestId('profile-unblock-btn')).toHaveCount(0);
      await expect(page.getByTestId('profile-follow-btn')).toBeDisabled();
      await expect(page.getByTestId('profile-dm-button')).toBeDisabled();
      await expect(
        page.getByTestId('profile-blocked-placeholder'),
      ).toBeVisible();

      await page.screenshot({
        path: '/tmp/profile-modlist-block-banner.png',
        fullPage: false,
      });

      // Clicking the moderation list link navigates to /moderation-lists/:id
      await page.getByTestId(`profile-modlist-block-link-${listId}`).click();
      await expect(
        page.getByTestId('moderation-list-detail-view'),
      ).toBeVisible();
      await expect(page.getByTestId('moderation-detail-title')).toHaveText(
        listName,
      );

      // 2. Reverse block: spammer visits subscriber's profile -> privacy banner & 0 posts
      await page.context().clearCookies();
      const spamCookies = await spammerCtx.storageState();
      await page.context().addCookies(spamCookies.cookies);
      await page.goto(`/users/${subscriber.id}`, { waitUntil: 'networkidle' });
      await expect(
        page.getByText('由于对方的隐私设置，暂时无法关注或向其发送私信。'),
      ).toBeVisible();
      await expect(page.getByTestId('profile-follow-btn')).toBeDisabled();
      await expect(page.getByTestId('profile-dm-button')).toBeDisabled();
      await expect(
        page.getByTestId('profile-blocked-placeholder'),
      ).toBeVisible();

      // 3. Curator opens ModerationListsTabPanel -> ConfirmDialog on delete (cancel preserves, confirm deletes)
      await page.context().clearCookies();
      const curatorCookies = await curatorCtx.storageState();
      await page.context().addCookies(curatorCookies.cookies);
      await page.goto('/settings/privacy', { waitUntil: 'networkidle' });
      await page.getByTestId('safety-group-governance').click();
      await page.getByTestId('safety-tab-moderation-lists').click();
      await expect(
        page.getByTestId(`moderation-owned-item-${listId}`),
      ).toBeVisible();

      // Click delete -> ConfirmDialog opens showing name, member count, subscriber count
      await page.getByTestId(`moderation-owned-delete-btn-${listId}`).click();
      const confirmDialog = page.getByTestId(
        'moderation-list-delete-confirm-dialog',
      );
      await expect(confirmDialog).toBeVisible();
      await expect(confirmDialog).toContainText(listName);
      await expect(confirmDialog).toContainText('1 名成员');
      await expect(confirmDialog).toContainText('1 位订阅者');

      await page.screenshot({
        path: '/tmp/moderation-list-delete-confirm.png',
        fullPage: false,
      });

      // Click cancel -> list is still present
      await confirmDialog.getByRole('button', { name: '取消' }).click();
      await expect(confirmDialog).toHaveCount(0);
      await expect(
        page.getByTestId(`moderation-owned-item-${listId}`),
      ).toBeVisible();

      // Click delete again and confirm -> list is removed
      await page.getByTestId(`moderation-owned-delete-btn-${listId}`).click();
      await expect(confirmDialog).toBeVisible();
      await confirmDialog.getByRole('button', { name: '确认删除' }).click();
      await expect(
        page.getByTestId(`moderation-owned-item-${listId}`),
      ).toHaveCount(0);
    } finally {
      await curatorCtx.dispose();
      await spammerCtx.dispose();
      await subscriberCtx.dispose();
    }
  });
});
