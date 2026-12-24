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
});
