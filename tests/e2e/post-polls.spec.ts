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

test.describe('D1 native post polls E2E', () => {
  test('create single-choice poll, vote in feed without navigating, persist on reload, multi-choice in detail, and guest login prompt', async ({
    page,
    browser,
  }) => {
    const captureScreens = process.env.CAPTURE_POLL_SCREENSHOTS === '1';
    const stamp = Date.now();
    const authorEmail = `poll-e2e-${stamp}@example.com`;

    await loginViaApi(page, authorEmail, `PollTester${stamp % 1000}`);
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/');

    // Dismiss onboarding modal if shown for new user
    const skipOnboarding = page.getByRole('button', { name: /跳过|稍后/ });
    if (await skipOnboarding.isVisible({ timeout: 2500 }).catch(() => false)) {
      await skipOnboarding.click();
    }

    await openInlineComposer(page);
    const composerForm = page.getByTestId('post-composer-form').first();
    await expect(composerForm).toBeVisible();

    // Toggle poll editor on and verify image button is disabled (mutual exclusivity)
    const pollToggleBtn = composerForm.getByTestId(
      'composer-poll-toggle-button',
    );
    const imagePickerBtn = composerForm.getByTestId(
      'composer-image-picker-button',
    );
    await pollToggleBtn.click();
    await expect(composerForm.getByTestId('composer-poll-panel')).toBeVisible();
    await expect(imagePickerBtn).toBeDisabled();

    // Fill post content and 3 poll options
    const singlePostText = `技术选型调研 ${stamp}：前端构建工具你最常用哪款？`;
    await composerForm.locator('textarea').fill(singlePostText);
    await composerForm.getByTestId('composer-poll-option-0').fill('Vite');
    await composerForm.getByTestId('composer-poll-option-1').fill('Rspack');
    await composerForm.getByTestId('composer-poll-add-option-button').click();
    await composerForm.getByTestId('composer-poll-option-2').fill('Turbopack');
    await composerForm
      .getByTestId('composer-poll-duration-select')
      .selectOption('86400');

    if (captureScreens) {
      await composerForm.screenshot({ path: '/tmp/poll-composer.png' });
    }

    // Publish post with poll
    const createPostPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith('/api/posts') && res.request().method() === 'POST',
    );
    await composerForm.locator('button[type="submit"]').click();
    const createPostRes = await createPostPromise;
    expect(createPostRes.status()).toBe(201);
    const createdJson = (await createPostRes.json()) as {
      post: { id: string };
    };
    const singlePostId = createdJson.post.id;

    // Verify poll card renders in feed
    const pollCard = page.getByTestId(`post-poll-card-${singlePostId}`);
    await expect(pollCard).toBeVisible();
    await expect(pollCard).toContainText('Vite');
    await expect(pollCard).toContainText('Rspack');
    await expect(pollCard).toContainText('Turbopack');
    await expect(pollCard).toContainText('单选');
    await expect(pollCard).toContainText('0 人参与');

    if (captureScreens) {
      await pollCard.screenshot({ path: '/tmp/poll-feed-before-vote.png' });
    }

    // Vote directly in feed and verify URL does NOT navigate to post detail
    const votePromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/api/posts/${singlePostId}/poll/vote`) &&
        res.request().method() === 'POST',
    );
    await pollCard.getByTestId('poll-option-0').click();
    const voteRes = await votePromise;
    expect(voteRes.status()).toBe(200);

    // Must stay on feed (not navigate to /posts/:id)
    expect(page.url()).not.toContain(`/posts/${singlePostId}`);

    // Results view renders immediately with progress bar, percentage, count, and own badge
    const resultsContainer = page.getByTestId(
      `post-poll-results-${singlePostId}`,
    );
    await expect(resultsContainer).toBeVisible();
    await expect(
      resultsContainer.getByTestId('poll-result-option-0'),
    ).toContainText('100%');
    await expect(
      resultsContainer.getByTestId('poll-result-option-0'),
    ).toContainText('1 票');
    await expect(
      resultsContainer.getByTestId('poll-result-option-0'),
    ).toContainText('已选');
    await expect(pollCard).toContainText('1 人参与');

    if (captureScreens) {
      await pollCard.screenshot({ path: '/tmp/poll-feed-after-vote.png' });
    }

    // Reload and verify voted state persists
    await page.reload();
    const pollCardAfterReload = page.getByTestId(
      `post-poll-card-${singlePostId}`,
    );
    await expect(pollCardAfterReload).toBeVisible();
    await expect(
      page.getByTestId(`post-poll-results-${singlePostId}`),
    ).toBeVisible();
    await expect(pollCardAfterReload).toContainText('已选');
    await expect(pollCardAfterReload).toContainText('1 人参与');

    // Create a multi-choice poll and vote on the PostDetailView
    const multiCreateRes = await page.request.post('/api/posts', {
      data: {
        content: `多选调研 ${stamp}：本季度最期待哪些新特性？`,
        poll: {
          options: ['动态内嵌投票', '话题订阅流', '快捷键面板'],
          multiple: true,
          durationSeconds: 259200,
        },
      },
    });
    expect(multiCreateRes.status()).toBe(201);
    const multiCreated = (await multiCreateRes.json()) as {
      post: { id: string };
    };
    const multiPostId = multiCreated.post.id;

    await page.goto(`/posts/${multiPostId}`);
    const detailPollCard = page.getByTestId(`post-poll-card-${multiPostId}`);
    await expect(detailPollCard).toBeVisible();
    await expect(detailPollCard).toContainText('多选');

    // Select 2 checkboxes and submit
    await detailPollCard.getByTestId('poll-option-0').click();
    await detailPollCard.getByTestId('poll-option-2').click();
    const submitBtn = detailPollCard.getByTestId(
      `poll-submit-button-${multiPostId}`,
    );
    await expect(submitBtn).toContainText('投票 (2)');
    await submitBtn.click();

    await expect(
      page.getByTestId(`post-poll-results-${multiPostId}`),
    ).toBeVisible();
    await expect(detailPollCard).toContainText('1 人参与');
    await expect(detailPollCard).toContainText('共 2 票');

    if (captureScreens) {
      await page.screenshot({ path: '/tmp/poll-detail-multi-voted.png' });
    }

    // Unauthenticated guest clicking a poll option should be prompted to log in
    const guestContext = await browser.newContext();
    const guestPage = await guestContext.newPage();
    await guestPage.goto(`/posts/${multiPostId}`);
    const guestPollCard = guestPage.getByTestId(
      `post-poll-card-${multiPostId}`,
    );
    await expect(guestPollCard).toBeVisible();
    await guestPollCard.getByTestId('poll-option-0').click();
    await expect(
      guestPage.getByRole('heading', { name: '邮箱验证码登录' }),
    ).toBeVisible();
    await guestContext.close();
  });
});
