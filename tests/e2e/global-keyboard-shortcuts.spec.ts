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

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  return verifyJson.user;
}

test.describe('全局键盘快捷键与快捷键帮助弹窗', () => {
  test('桌面端支持 j/k 导航、l 点赞、Enter/r 详情与回复、n 发帖、/ 搜索、? 帮助及输入态/IME/弹层守卫', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    const suffix = Date.now().toString().slice(-4);

    // Create another user's reply-restricted post (canReply === false for main user)
    const restrictedCtx = await browser.newContext();
    let restrictedPostId: string;
    const restrictedMarker = `仅提及可回复快捷键测试-${Date.now()}`;
    try {
      await loginUser(
        restrictedCtx.request,
        makeEmail('kbd-restricted-author'),
        `限评作者${suffix}`,
      );
      const res = await restrictedCtx.request.post('/api/posts', {
        data: {
          content: restrictedMarker,
          replyPolicy: 'mentioned',
        },
      });
      expect(res.status()).toBe(201);
      restrictedPostId = (await res.json()).post.id as string;
    } finally {
      await restrictedCtx.close();
    }

    // Login main user and create two newest posts so order is deterministic
    await loginUser(
      page.request,
      makeEmail('kbd-main-user'),
      `快捷键用户${suffix}`,
    );

    const secondMarker = `快捷键第二条动态-${Date.now()}`;
    const secondRes = await page.request.post('/api/posts', {
      data: { content: secondMarker },
    });
    expect(secondRes.status()).toBe(201);
    const secondPostId = (await secondRes.json()).post.id as string;

    const firstMarker = `快捷键第一条动态-${Date.now()}`;
    const firstRes = await page.request.post('/api/posts', {
      data: { content: firstMarker },
    });
    expect(firstRes.status()).toBe(201);
    const firstPostId = (await firstRes.json()).post.id as string;

    await page.goto('/');

    const firstCard = page.locator(`article[data-post-id="${firstPostId}"]`);
    const secondCard = page.locator(`article[data-post-id="${secondPostId}"]`);
    const restrictedCard = page.locator(
      `article[data-post-id="${restrictedPostId}"]`,
    );
    await expect(firstCard).toBeVisible({ timeout: 15000 });
    await expect(secondCard).toBeVisible({ timeout: 15000 });
    await expect(restrictedCard).toBeVisible({ timeout: 15000 });

    // Wait for auth hydration so authenticated shortcuts work immediately
    await expect(
      page.locator('aside').getByText(`快捷键用户${suffix}`).first(),
    ).toBeVisible({
      timeout: 15000,
    });

    // 1. j / k navigation and boundary behavior
    await page.keyboard.press('j');
    await expect(firstCard).toHaveAttribute('data-keyboard-focused', 'true');

    // k at top boundary stays on first post
    await page.keyboard.press('k');
    await expect(firstCard).toHaveAttribute('data-keyboard-focused', 'true');

    // j moves to second post
    await page.keyboard.press('j');
    await expect(firstCard).not.toHaveAttribute(
      'data-keyboard-focused',
      'true',
    );
    await expect(secondCard).toHaveAttribute('data-keyboard-focused', 'true');

    // k moves back to first post
    await page.keyboard.press('k');
    await expect(firstCard).toHaveAttribute('data-keyboard-focused', 'true');
    await expect(secondCard).not.toHaveAttribute(
      'data-keyboard-focused',
      'true',
    );

    // 2. l toggles like on focused post
    const firstLikeBtn = firstCard.locator(
      'button[aria-label="点赞"], button[aria-label="取消点赞"]',
    );
    await expect(firstLikeBtn).toHaveAttribute('aria-pressed', 'false');
    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes(`/api/posts/${firstPostId}/like`) &&
          res.status() === 200,
      ),
      page.keyboard.press('l'),
    ]);
    await expect(firstLikeBtn).toHaveAttribute('aria-pressed', 'true');
    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes(`/api/posts/${firstPostId}/like`) &&
          res.status() === 200,
      ),
      page.keyboard.press('l'),
    ]);
    await expect(firstLikeBtn).toHaveAttribute('aria-pressed', 'false');

    // 3. Enter opens focused post detail, and returning preserves keyboard focus highlight
    await page.keyboard.press('Enter');
    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible({ timeout: 10000 });
    await expect(detailView).toContainText(firstMarker);

    await detailView.getByRole('button', { name: '返回' }).click();
    await expect(firstCard).toBeVisible();
    await expect(firstCard).toHaveAttribute('data-keyboard-focused', 'true');

    // 4. r opens QuickReplyDialog in feed and focuses comment composer; pressing r inside detail refocuses detail composer
    await page.keyboard.press('r');
    const quickReplyDialog = page.getByTestId('quick-reply-dialog');
    await expect(quickReplyDialog).toBeVisible({ timeout: 10000 });
    await expect(detailView).not.toBeVisible();
    const quickReplyTextarea = quickReplyDialog.getByTestId(
      'comment-mention-textarea',
    );
    await expect(quickReplyTextarea).toBeVisible({ timeout: 10000 });
    await expect(quickReplyTextarea).toBeFocused({ timeout: 5000 });

    // Input guard in quick reply textarea: typing shortcut characters inserts text without opening dialogs
    await page.keyboard.type('jn/?');
    await expect(quickReplyTextarea).toHaveValue('jn/?');
    await expect(
      page.getByTestId('keyboard-shortcuts-dialog'),
    ).not.toBeVisible();

    await page.keyboard.press('Escape');
    await expect(quickReplyDialog).toBeHidden();
    await expect(firstCard).toBeVisible();

    // Enter opens detail view, then pressing r inside detail refocuses detail comment composer
    await page.keyboard.press('Enter');
    await expect(detailView).toBeVisible({ timeout: 10000 });
    const commentTextarea = detailView.getByTestId('comment-mention-textarea');
    await expect(commentTextarea).toBeVisible({ timeout: 10000 });
    await page.evaluate(() => {
      (document.activeElement as HTMLElement | null)?.blur();
    });
    await expect(commentTextarea).not.toBeFocused();
    await page.keyboard.press('r');
    await expect(commentTextarea).toBeFocused({ timeout: 5000 });

    await detailView.getByRole('button', { name: '返回' }).click();
    await expect(firstCard).toBeVisible();

    // 5. r on reply-disabled post degrades silently (opens detail without throwing)
    await page.keyboard.press('j');
    await expect(secondCard).toHaveAttribute('data-keyboard-focused', 'true');
    await page.keyboard.press('j');
    await expect(restrictedCard).toHaveAttribute(
      'data-keyboard-focused',
      'true',
    );
    await page.keyboard.press('r');
    await expect(detailView).toBeVisible({ timeout: 10000 });
    await expect(detailView.getByTestId('reply-disabled-notice')).toBeVisible({
      timeout: 10000,
    });
    await detailView.getByRole('button', { name: '返回' }).click();
    await expect(restrictedCard).toBeVisible();

    // 6. / focuses visible desktop search input without inserting '/'
    const desktopSearch = page
      .locator(
        'aside[aria-label="发现导航"] input[aria-label="全局搜索动态、用户、话题与列表"]',
      )
      .first();
    await expect(desktopSearch).toBeVisible();
    await page.keyboard.press('/');
    await expect(desktopSearch).toBeFocused();
    await expect(desktopSearch).toHaveValue('');

    // Input guard in search box: typing shortcut keys does not trigger global shortcuts
    await page.keyboard.type('jn?');
    await expect(desktopSearch).toHaveValue('jn?');
    await expect(
      page.getByTestId('keyboard-shortcuts-dialog'),
    ).not.toBeVisible();

    await desktopSearch.fill('');
    await page.evaluate(() => {
      (document.activeElement as HTMLElement | null)?.blur();
    });

    // 7. ? opens KeyboardShortcutsDialog, blocks other shortcuts while open, Esc closes it
    await page.keyboard.press('?');
    const shortcutsDialog = page.getByTestId('keyboard-shortcuts-dialog');
    await expect(shortcutsDialog).toBeVisible({ timeout: 10000 });
    await expect(shortcutsDialog).toContainText('浏览导航');
    await expect(shortcutsDialog).toContainText('动态互动');
    await expect(shortcutsDialog).toContainText('全局操作');
    await expect(shortcutsDialog).toContainText('原地快速回复当前聚焦动态');

    // While dialog is open, pressing n must not open compose dialog
    await page.keyboard.press('n');
    await expect(
      page.locator('[role="dialog"][data-state="open"]'),
    ).toHaveCount(1);

    await page.keyboard.press('Escape');
    await expect(shortcutsDialog).toBeHidden();

    // Sidebar discoverability button also opens KeyboardShortcutsDialog
    await page.getByTestId('shortcuts-help-trigger').click();
    await expect(shortcutsDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(shortcutsDialog).toBeHidden();

    // 8. n opens compose dialog; overlay guard blocks ? while compose dialog is open
    await page.keyboard.press('n');
    const openDialog = page.locator('[role="dialog"][data-state="open"]');
    await expect(openDialog).toBeVisible({ timeout: 10000 });
    await page.keyboard.press('?');
    await expect(shortcutsDialog).not.toBeVisible();
    await page.keyboard.press('Escape');
    await expect(openDialog).toBeHidden();

    // 9. IME composition (isComposing / keyCode 229) and modifier keys guard
    await page.evaluate(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: '?',
          shiftKey: true,
          isComposing: true,
          bubbles: true,
          cancelable: true,
        }),
      );
      const ime229 = new KeyboardEvent('keydown', {
        key: 'n',
        bubbles: true,
        cancelable: true,
      });
      Object.defineProperty(ime229, 'keyCode', { value: 229 });
      window.dispatchEvent(ime229);
    });
    await expect(shortcutsDialog).not.toBeVisible();
    await expect(
      page.locator('[role="dialog"][data-state="open"]'),
    ).toHaveCount(0);

    await page.keyboard.press('Control+n');
    await expect(
      page.locator('[role="dialog"][data-state="open"]'),
    ).toHaveCount(0);

    // 10. Open menu ([role="menu"]) guard does not interfere with useMenuKeyboard
    const repostTrigger = firstCard.getByTestId(
      `repost-trigger-${firstPostId}`,
    );
    await repostTrigger.click();
    const repostMenu = firstCard.getByRole('menu', { name: '转发选项' });
    await expect(repostMenu).toBeVisible();
    await page.keyboard.press('?');
    await expect(shortcutsDialog).not.toBeVisible();
    await page.keyboard.press('Escape');
    await expect(repostMenu).toBeHidden();

    expect(pageErrors).toEqual([]);
  });

  test('未登录用户按 n / l / r 复用鉴权拦截弹窗且无未授权报错', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // Seed at least one post via an authenticated helper context
    const seedCtx = await browser.newContext();
    let seededPostId: string;
    try {
      await loginUser(
        seedCtx.request,
        makeEmail('kbd-guest-seed'),
        `访客种子${Date.now().toString().slice(-4)}`,
      );
      const res = await seedCtx.request.post('/api/posts', {
        data: { content: `未登录快捷键测试动态-${Date.now()}` },
      });
      expect(res.status()).toBe(201);
      seededPostId = (await res.json()).post.id as string;
    } finally {
      await seedCtx.close();
    }

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');

    const seededCard = page.locator(`article[data-post-id="${seededPostId}"]`);
    await expect(seededCard).toBeVisible({ timeout: 15000 });

    const authDialog = page.locator('[role="dialog"][data-state="open"]');

    // n triggers auth dialog
    await page.keyboard.press('n');
    await expect(authDialog).toBeVisible({ timeout: 10000 });
    await page.keyboard.press('Escape');
    await expect(authDialog).toBeHidden();

    // j focuses first post, then l triggers auth dialog
    await page.keyboard.press('j');
    await expect(
      page.locator('article[data-keyboard-focused="true"]'),
    ).toHaveCount(1);
    await page.keyboard.press('l');
    await expect(authDialog).toBeVisible({ timeout: 10000 });
    await page.keyboard.press('Escape');
    await expect(authDialog).toBeHidden();

    // r on focused post triggers auth dialog
    await page.keyboard.press('r');
    await expect(authDialog).toBeVisible({ timeout: 10000 });
    await page.keyboard.press('Escape');
    await expect(authDialog).toBeHidden();

    expect(pageErrors).toEqual([]);
  });
});
