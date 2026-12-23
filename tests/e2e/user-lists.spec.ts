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

test.describe('Private personal user lists & list timeline', () => {
  test('E2E: profile quick add-to-list, home list switcher + URL persistence, empty states, and list management', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const creatorCtx = await playwright.request.newContext({ baseURL: origin });
    const outsiderCtx = await playwright.request.newContext({
      baseURL: origin,
    });

    try {
      const uniqueToken = `list-e2e-${Date.now().toString(36)}`;
      const creator = await loginApiUser(
        creatorCtx,
        makeEmail('creator'),
        `前端架构师_${uniqueToken.slice(-4)}`,
      );
      await loginApiUser(
        outsiderCtx,
        makeEmail('outsider'),
        `其他作者_${uniqueToken.slice(-4)}`,
      );

      // Seed one post from creator and one from outsider
      const creatorPostContent = `前端列表专属动态 ${uniqueToken} #前端架构`;
      const outsiderPostContent = `非列表成员动态 ${uniqueToken} #杂谈`;

      const cpRes = await creatorCtx.post('/api/posts', {
        data: { content: creatorPostContent },
      });
      expect(cpRes.status()).toBe(201);

      const opRes = await outsiderCtx.post('/api/posts', {
        data: { content: outsiderPostContent },
      });
      expect(opRes.status()).toBe(201);

      // Viewer logs in on browser page
      await page.setViewportSize({ width: 1280, height: 800 });
      await loginPageUser(page, makeEmail('viewer'), '列表体验者');

      // 1. Navigate to creator's profile and click "加入列表"
      await page.goto(`/users/${encodeURIComponent(creator.id)}`, {
        waitUntil: 'networkidle',
      });
      const addToListBtn = page.getByTestId('profile-add-to-list-btn');
      await expect(addToListBtn).toBeVisible();
      await addToListBtn.click();

      const addDialog = page.getByTestId('add-to-list-dialog');
      await expect(addDialog).toBeVisible();

      // Inline create a private list and auto-add creator
      await page.getByTestId('add-to-list-new-name-input').fill('前端开发精选');
      await page.getByTestId('add-to-list-create-btn').click();

      // Wait for list item to appear as checked (aria-pressed="true")
      const createdListItem = addDialog.locator(
        'button[data-testid^="add-to-list-item-"]',
      );
      await expect(createdListItem).toHaveCount(1);
      await expect(createdListItem.first()).toHaveAttribute(
        'aria-pressed',
        'true',
      );

      // Capture screenshot of Profile "加入列表" dialog
      await page.screenshot({
        path: '/tmp/user-lists-profile-add-dialog.png',
      });

      // Reload profile page and verify membership persists
      await page.reload({ waitUntil: 'networkidle' });
      await page.getByTestId('profile-add-to-list-btn').click();
      await expect(
        page
          .getByTestId('add-to-list-dialog')
          .locator('button[data-testid^="add-to-list-item-"]')
          .first(),
      ).toHaveAttribute('aria-pressed', 'true');

      // 2. Return to home page and switch to the private list via list switcher
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.getByTestId('feed-list-switcher-btn').click();
      const switcherMenu = page.getByTestId('feed-list-switcher-menu');
      await expect(switcherMenu).toBeVisible();

      const listOption = switcherMenu
        .locator('button[data-testid^="feed-list-option-"]')
        .first();
      await expect(listOption).toContainText('前端开发精选');
      await listOption.click();

      // Verify URL contains listId and active list banner is visible
      await expect(page).toHaveURL(/\?listId=/);
      const banner = page.getByTestId('active-list-banner');
      await expect(banner).toBeVisible();
      await expect(banner).toContainText('前端开发精选');
      await expect(banner).toContainText('1 位成员');

      // Verify ONLY creator's post appears and outsider's post does NOT appear
      await expect(page.getByText(creatorPostContent)).toBeVisible();
      await expect(page.getByText(outsiderPostContent)).toHaveCount(0);

      // Capture screenshot of Home Private List Timeline
      await page.screenshot({
        path: '/tmp/user-lists-home-timeline.png',
      });

      // Refresh page and verify list timeline restores directly from URL
      await page.reload({ waitUntil: 'networkidle' });
      await expect(page.getByTestId('active-list-banner')).toContainText(
        '前端开发精选',
      );
      await expect(page.getByText(creatorPostContent)).toBeVisible();
      await expect(page.getByText(outsiderPostContent)).toHaveCount(0);

      // 3. Open List Manager from active list banner, rename list, inspect members
      await page.getByTestId('active-list-edit-btn').click();
      const managerDialog = page.getByTestId('user-lists-manager-dialog');
      await expect(managerDialog).toBeVisible();
      await expect(
        page.getByTestId(`lists-manager-member-${creator.id}`),
      ).toBeVisible();

      // Capture screenshot of List Management Dialog
      await page.screenshot({
        path: '/tmp/user-lists-manager-dialog.png',
      });

      // Rename list and add description
      await page.getByTestId('lists-manager-edit-btn').click();
      await page.getByTestId('lists-manager-edit-name').fill('核心前端圈');
      await page
        .getByTestId('lists-manager-edit-desc')
        .fill('聚焦架构与工程效率');
      await page.getByTestId('lists-manager-edit-save').click();
      await expect(managerDialog).toContainText('核心前端圈');

      // Remove member and verify empty list state on timeline
      await page
        .getByTestId(`lists-manager-remove-member-${creator.id}`)
        .click();
      await expect(
        page.getByTestId(`lists-manager-member-${creator.id}`),
      ).toHaveCount(0);

      // Close manager dialog (Escape) and verify empty list guidance
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('empty-list-no-members')).toBeVisible();
      await expect(page.getByTestId('empty-list-no-members')).toContainText(
        '暂无成员',
      );

      // 4. Delete list with confirmation and verify return to default feed
      await page.getByTestId('active-list-edit-btn').click();
      await page.getByTestId('lists-manager-delete-btn').click();
      const confirmDialog = page.getByTestId(
        'lists-manager-delete-confirm-dialog',
      );
      await expect(confirmDialog).toBeVisible();
      await confirmDialog.getByRole('button', { name: '确认删除' }).click();

      await expect(page.getByTestId('active-list-banner')).toHaveCount(0);
      await expect(page).not.toHaveURL(/listId=/);
    } finally {
      await creatorCtx.dispose();
      await outsiderCtx.dispose();
    }
  });
});
