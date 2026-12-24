import { expect, type Page, test } from '@playwright/test';
import { openInlineComposer } from './helpers/composer';

async function loginViaApi(page: Page, email: string, nickname: string) {
  const sendRes = await page.request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.ok()).toBeTruthy();
  const sendJson = (await sendRes.json()) as { devCode?: string };
  expect(sendJson.devCode).toBeTruthy();

  const verifyRes = await page.request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.ok()).toBeTruthy();
}

test.describe('Multi-post thread composer and atomic publishing E2E', () => {
  test('compose 3-post thread, restore draft on reload, publish atomically, view thread in feed & detail, and handle partial delete', async ({
    page,
  }) => {
    const captureScreens = process.env.CAPTURE_THREAD_SCREENSHOTS === '1';
    const stamp = Date.now();
    const authorEmail = `thread-e2e-${stamp}@example.com`;

    await loginViaApi(page, authorEmail, `ThreadDev${stamp % 1000}`);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');

    // Dismiss onboarding modal if shown for new user
    const skipOnboarding = page.getByRole('button', { name: /跳过|稍后/ });
    if (await skipOnboarding.isVisible({ timeout: 2500 }).catch(() => false)) {
      await skipOnboarding.click();
    }

    await openInlineComposer(page);
    const composerForm = page.getByTestId('post-composer-form').first();
    await expect(composerForm).toBeVisible();

    const p1Text = `串联教程 1/3 (${stamp})：背景介绍与架构设计 #前端架构`;
    const p2Text = `串联教程 2/3 (${stamp})：D1 原子批处理写入与索引优化`;
    const p3Text = `串联教程 3/3 (${stamp})：总结复盘与后续迭代计划`;

    // 1. Compose 3-post thread in inline composer
    await composerForm.locator('textarea').fill(p1Text);
    await composerForm.getByTestId('composer-add-thread-post-button').click();
    await composerForm.locator('textarea').fill(p2Text);
    await composerForm.getByTestId('composer-add-thread-post-button').click();
    await composerForm.locator('textarea').fill(p3Text);

    await expect(composerForm.locator('button[type="submit"]')).toContainText(
      '发布串联（3 条）',
    );

    if (captureScreens) {
      await composerForm.screenshot({ path: '/tmp/thread-composer.png' });
    }

    // 2. Wait for debounced draft autosave, reload, and verify multi-post draft restoration
    await page.waitForTimeout(450);
    await page.reload();

    const reloadedComposer = page.getByTestId('post-composer-form').first();
    await expect(reloadedComposer).toBeVisible();
    await expect(
      reloadedComposer.getByTestId('composer-draft-banner'),
    ).toContainText('已恢复未发布串联草稿（共 3 条）');
    await expect(reloadedComposer.locator('textarea')).toHaveValue(p3Text);
    await expect(
      reloadedComposer.getByTestId('composer-thread-item-0'),
    ).toContainText(p1Text);
    await expect(
      reloadedComposer.getByTestId('composer-thread-item-1'),
    ).toContainText(p2Text);

    // 3. Submit thread atomically via POST /api/posts/threads
    const createThreadPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith('/api/posts/threads') &&
        res.request().method() === 'POST',
    );
    await reloadedComposer.locator('button[type="submit"]').click();
    const createThreadRes = await createThreadPromise;
    expect(createThreadRes.status()).toBe(201);
    const createdJson = (await createThreadRes.json()) as {
      ok: boolean;
      threadRootId: string;
      post: { id: string; threadCount: number };
      posts: Array<{ id: string }>;
    };
    expect(createdJson.ok).toBe(true);
    expect(createdJson.posts.length).toBe(3);

    // 4. Verify feed shows ONLY the root post with thread badge and view-thread link
    const rootCard = page
      .locator('main article:visible')
      .filter({ hasText: p1Text })
      .first();
    await expect(rootCard).toBeVisible();
    await expect(rootCard.getByTestId('post-card-thread-badge')).toContainText(
      '串联 · 共 3 条',
    );
    await expect(
      rootCard.getByTestId('post-card-view-thread-link'),
    ).toContainText('查看完整串联');

    // Non-root thread posts must NOT appear as standalone feed cards
    await expect(
      page.locator('main article:visible').filter({ hasText: p2Text }),
    ).toHaveCount(0);
    await expect(
      page.locator('main article:visible').filter({ hasText: p3Text }),
    ).toHaveCount(0);

    if (captureScreens) {
      await rootCard.screenshot({ path: '/tmp/thread-feed-card.png' });
    }

    // 5. Open thread detail view and verify ordered rendering + active highlight
    await rootCard.getByTestId('post-card-view-thread-link').click();
    const threadList = page.getByTestId('post-detail-thread-list');
    await expect(threadList).toBeVisible();
    await expect(threadList).toContainText('串联动态 · 共 3 条（当前第 1 条）');
    await expect(
      threadList.getByTestId('thread-post-item-active'),
    ).toContainText(p1Text);
    const siblingItems = threadList.getByTestId('thread-post-item');
    await expect(siblingItems).toHaveCount(2);
    await expect(siblingItems.nth(0)).toContainText(p2Text);
    await expect(siblingItems.nth(1)).toContainText(p3Text);

    if (captureScreens) {
      await threadList.screenshot({ path: '/tmp/thread-detail-view.png' });
    }

    // 6. Navigate to node 2, delete it, and verify remaining nodes (1 & 3) still load cleanly
    const node2Id = createdJson.posts[1].id;
    const node3Id = createdJson.posts[2].id;
    const delRes = await page.request.delete(`/api/posts/${node2Id}`);
    expect(delRes.ok()).toBeTruthy();

    await page.goto(`/posts/${node3Id}`);
    const afterDelThreadList = page.getByTestId('post-detail-thread-list');
    await expect(afterDelThreadList).toBeVisible();
    await expect(afterDelThreadList).toContainText(
      '串联动态 · 共 2 条（当前第 2 条）',
    );
    await expect(
      afterDelThreadList.getByTestId('thread-post-item-active'),
    ).toContainText(p3Text);
    await expect(
      afterDelThreadList.getByTestId('thread-post-item'),
    ).toHaveCount(1);
    await expect(
      afterDelThreadList.getByTestId('thread-post-item').first(),
    ).toContainText(p1Text);
  });
});
