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

  test('renders 50-char options multi-line at 375px and desktop with visible keyboard focus rings', async ({
    page,
  }) => {
    const captureScreens = process.env.CAPTURE_POLL_SCREENSHOTS === '1';
    const stamp = Date.now();
    const authorEmail = `poll-ux-${stamp}@example.com`;
    await loginViaApi(page, authorEmail, `PollUx${stamp % 1000}`);

    const longOpt1 =
      '在移动端三百七十五像素视口下完整展示最多五十个中文字符的长投票选项文案测试一二三四五六七八九十甲乙';
    const longOpt2 =
      '支持自然换行并且保证右侧票数与百分比列宽不被挤压也不会发生折行或横向溢出的第二条超长中文投票选项';
    expect(longOpt1.length).toBeLessThanOrEqual(50);
    expect(longOpt2.length).toBeLessThanOrEqual(50);

    // 1) Multi-choice poll with 50-char Chinese options
    const multiRes = await page.request.post('/api/posts', {
      data: {
        content: `移动端多行排版与键盘焦点测试 ${stamp}`,
        poll: {
          options: [longOpt1, longOpt2],
          multiple: true,
          durationSeconds: 86400,
        },
      },
    });
    expect(multiRes.status()).toBe(201);
    const multiPostId = ((await multiRes.json()) as { post: { id: string } })
      .post.id;

    // 2) Single-choice poll with 50-char Chinese options
    const singleRes = await page.request.post('/api/posts', {
      data: {
        content: `单选多行排版与焦点环测试 ${stamp}`,
        poll: {
          options: [longOpt1, longOpt2],
          multiple: false,
          durationSeconds: 86400,
        },
      },
    });
    expect(singleRes.status()).toBe(201);
    const singlePostId = ((await singleRes.json()) as { post: { id: string } })
      .post.id;

    // Test at 375px mobile viewport
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`/posts/${multiPostId}`);

    const multiCard = page.getByTestId(`post-poll-card-${multiPostId}`);
    await expect(multiCard).toBeVisible();

    const opt0Label = multiCard.getByTestId('poll-option-0');
    const opt0Text = opt0Label.locator('span[title]').first();
    await expect(opt0Text).toHaveAttribute('title', longOpt1);
    await expect(opt0Text).toHaveText(longOpt1);

    // Verify multi-line wrapping without horizontal truncation/overflow
    const multiLayoutMetrics = await opt0Text.evaluate((el) => {
      const style = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return {
        whiteSpace: style.whiteSpace,
        textOverflow: style.textOverflow,
        height: rect.height,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      };
    });
    expect(multiLayoutMetrics.whiteSpace).not.toBe('nowrap');
    expect(multiLayoutMetrics.height).toBeGreaterThan(36);
    expect(multiLayoutMetrics.scrollWidth).toBeLessThanOrEqual(
      multiLayoutMetrics.clientWidth + 1,
    );

    // Keyboard focus-within ring on multi-choice <label> wrapping sr-only checkbox
    const checkbox0 = opt0Label.locator('input[type="checkbox"]');
    await checkbox0.focus();
    const labelFocusBoxShadow = await opt0Label.evaluate(
      (el) => window.getComputedStyle(el).boxShadow,
    );
    expect(labelFocusBoxShadow).not.toBe('none');

    if (captureScreens) {
      await multiCard.screenshot({
        path: '/tmp/poll-mobile-375-multi-focus.png',
      });
    }

    // Space toggles checkbox via keyboard, then submit
    await page.keyboard.press('Space');
    await expect(checkbox0).toBeChecked();
    await expect(
      multiCard.getByTestId(`poll-submit-button-${multiPostId}`),
    ).toContainText('投票 (1)');

    await multiCard.getByTestId(`poll-submit-button-${multiPostId}`).click();
    const resultsContainer = page.getByTestId(
      `post-poll-results-${multiPostId}`,
    );
    await expect(resultsContainer).toBeVisible();

    const resultRow0 = resultsContainer.getByTestId('poll-result-option-0');
    const resultLabel0 = resultRow0.locator('span[title]').first();
    await expect(resultLabel0).toHaveAttribute('title', longOpt1);
    await expect(resultRow0).toContainText('已选');
    await expect(resultRow0).toContainText('1 票');
    await expect(resultRow0).toContainText('100%');

    // Verify result text wraps cleanly and vote count + percentage do not wrap or overflow
    const resultMetrics = await resultRow0.evaluate((row) => {
      const label = row.querySelector('span[title]') as HTMLElement | null;
      const stats = row.querySelector('.tabular-nums') as HTMLElement | null;
      const rowRect = row.getBoundingClientRect();
      const statsRect = stats?.getBoundingClientRect();
      return {
        labelHeight: label ? label.getBoundingClientRect().height : 0,
        statsHeight: statsRect ? statsRect.height : 0,
        statsRightInsideRow: statsRect
          ? statsRect.right <= rowRect.right + 1
          : false,
        rowOverflowX: row.scrollWidth > row.clientWidth + 1,
      };
    });
    expect(resultMetrics.labelHeight).toBeGreaterThan(36);
    expect(resultMetrics.statsHeight).toBeLessThan(28);
    expect(resultMetrics.statsRightInsideRow).toBe(true);
    expect(resultMetrics.rowOverflowX).toBe(false);

    if (captureScreens) {
      await multiCard.screenshot({ path: '/tmp/poll-mobile-375-results.png' });
    }

    // Desktop 1280px check for results view
    await page.setViewportSize({ width: 1280, height: 860 });
    await expect(resultsContainer).toBeVisible();
    if (captureScreens) {
      await multiCard.screenshot({
        path: '/tmp/poll-desktop-1280-results.png',
      });
    }

    // Single-choice poll: verify multi-line wrapping at 375px and keyboard focus-visible ring
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`/posts/${singlePostId}`);
    const singleCard = page.getByTestId(`post-poll-card-${singlePostId}`);
    await expect(singleCard).toBeVisible();
    const singleOpt0 = singleCard.getByTestId('poll-option-0');
    const singleOpt0Text = singleOpt0.locator('span[title]').first();
    await expect(singleOpt0Text).toHaveAttribute('title', longOpt1);
    const singleHeight = await singleOpt0Text.evaluate(
      (el) => el.getBoundingClientRect().height,
    );
    expect(singleHeight).toBeGreaterThan(36);

    // Focus single-choice option via keyboard Tab to activate :focus-visible
    await singleOpt0.evaluate((el) => (el as HTMLElement).focus());
    await page.keyboard.press('Tab');
    const singleOpt1 = singleCard.getByTestId('poll-option-1');
    await expect(singleOpt1).toBeFocused();
    const singleFocusBoxShadow = await singleOpt1.evaluate(
      (el) => window.getComputedStyle(el).boxShadow,
    );
    expect(singleFocusBoxShadow).not.toBe('none');
  });

  test('auto-updates countdown across boundaries, switches to results on expiry without extra requests, and syncs on visibilitychange', async ({
    page,
  }) => {
    const stamp = Date.now();
    const authorEmail = `poll-timer-${stamp}@example.com`;
    await loginViaApi(page, authorEmail, `PollTimer${stamp % 1000}`);

    const createRes = await page.request.post('/api/posts', {
      data: {
        content: `实时倒计时与自动切换结果态测试 ${stamp}`,
        poll: {
          options: ['选项甲', '选项乙'],
          multiple: true,
          durationSeconds: 86400,
        },
      },
    });
    expect(createRes.status()).toBe(201);
    const postId = ((await createRes.json()) as { post: { id: string } }).post
      .id;

    // 1) Smart timer refresh across minute boundaries -> expiry -> auto results view
    const baseNow = Date.parse('2026-06-15T12:00:00.000Z');
    const expiresInTwoMinFiveSec = new Date(baseNow + 125_000).toISOString();

    await page.clock.install({ time: baseNow });

    let postDetailFetchCount = 0;
    await page.route(`**/api/posts/${postId}`, async (route) => {
      if (route.request().method() === 'GET') {
        postDetailFetchCount += 1;
        const response = await route.fetch();
        const json = (await response.json()) as {
          post?: { poll?: { expiresAt: string; expired: boolean } };
        };
        if (json.post?.poll) {
          json.post.poll.expiresAt = expiresInTwoMinFiveSec;
          json.post.poll.expired = false;
        }
        await route.fulfill({ response, json });
        return;
      }
      await route.continue();
    });

    await page.goto(`/posts/${postId}`);
    const pollCard = page.getByTestId(`post-poll-card-${postId}`);
    await expect(pollCard).toBeVisible();
    await expect(pollCard).toContainText('剩余 3 分钟');

    // Select an uncommitted option before expiry
    await pollCard.getByTestId('poll-option-0').click();
    await expect(
      pollCard.getByTestId(`poll-submit-button-${postId}`),
    ).toContainText('投票 (1)');

    const fetchesBeforeExpiry = postDetailFetchCount;

    // Cross 2m boundary (5s) -> "剩余 2 分钟"
    await page.clock.fastForward(5_000);
    await expect(pollCard).toContainText('剩余 2 分钟');

    // Cross 1m boundary (60s) -> "剩余不到 1 分钟"
    await page.clock.fastForward(60_000);
    await expect(pollCard).toContainText('剩余不到 1 分钟');

    // Cross expiration (60s) -> switches to results view with "已结束" and 0 extra API calls
    await page.clock.fastForward(60_000);
    await expect(page.getByTestId(`post-poll-results-${postId}`)).toBeVisible();
    await expect(pollCard).toContainText('已结束');
    await expect(
      pollCard.getByTestId(`poll-submit-button-${postId}`),
    ).toHaveCount(0);
    expect(postDetailFetchCount).toBe(fetchesBeforeExpiry);

    // 2) visibilitychange immediately switches to results when returning to visible after expiry
    const expiresInFiveMin = new Date(baseNow + 5 * 60_000).toISOString();
    await page.unroute(`**/api/posts/${postId}`);
    await page.clock.setFixedTime(baseNow);
    await page.route(`**/api/posts/${postId}`, async (route) => {
      if (route.request().method() === 'GET') {
        const response = await route.fetch();
        const json = (await response.json()) as {
          post?: { poll?: { expiresAt: string; expired: boolean } };
        };
        if (json.post?.poll) {
          json.post.poll.expiresAt = expiresInFiveMin;
          json.post.poll.expired = false;
        }
        await route.fulfill({ response, json });
        return;
      }
      await route.continue();
    });

    await page.goto(`/posts/${postId}`);
    await expect(pollCard).toBeVisible();
    await expect(pollCard).toContainText('剩余 5 分钟');

    // Advance Date.now() past expiry without running timers, then fire visibilitychange -> visible
    await page.clock.setFixedTime(baseNow + 6 * 60_000);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'visible',
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await expect(page.getByTestId(`post-poll-results-${postId}`)).toBeVisible();
    await expect(pollCard).toContainText('已结束');
  });

  test('hideTotals poll hides vote counts and percentages after voting until expiration and persists across reload', async ({
    page,
  }) => {
    const captureScreens = process.env.CAPTURE_POLL_SCREENSHOTS === '1';
    const stamp = Date.now();
    const authorEmail = `poll-hide-totals-${stamp}@example.com`;

    await loginViaApi(page, authorEmail, `HideTotals${stamp % 1000}`);
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/');

    const skipOnboarding = page.getByRole('button', { name: /跳过|稍后/ });
    if (await skipOnboarding.isVisible({ timeout: 2500 }).catch(() => false)) {
      await skipOnboarding.click();
    }

    await openInlineComposer(page);
    const composerForm = page.getByTestId('post-composer-form').first();
    await expect(composerForm).toBeVisible();

    await composerForm.getByTestId('composer-poll-toggle-button').click();
    await expect(composerForm.getByTestId('composer-poll-panel')).toBeVisible();

    const postText = `盲投测试 ${stamp}：截止前隐藏票数体验如何？`;
    await composerForm.locator('textarea').fill(postText);
    await composerForm.getByTestId('composer-poll-option-0').fill('非常赞');
    await composerForm.getByTestId('composer-poll-option-1').fill('还可以');

    const hideTotalsToggle = composerForm.getByTestId(
      'composer-poll-hide-totals-toggle',
    );
    await expect(hideTotalsToggle).toHaveAttribute('aria-checked', 'false');
    await hideTotalsToggle.click();
    await expect(hideTotalsToggle).toHaveAttribute('aria-checked', 'true');

    if (captureScreens) {
      await composerForm.screenshot({
        path: '/tmp/poll-composer-hide-totals.png',
      });
    }

    const createPostPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith('/api/posts') && res.request().method() === 'POST',
    );
    await composerForm.locator('button[type="submit"]').click();
    const createPostRes = await createPostPromise;
    expect(createPostRes.status()).toBe(201);
    const createdJson = (await createPostRes.json()) as {
      post: {
        id: string;
        poll: {
          hideTotals?: boolean;
          options: Array<{ votesCount: number | null }>;
        };
      };
    };
    const postId = createdJson.post.id;
    expect(createdJson.post.poll.hideTotals).toBe(true);
    expect(createdJson.post.poll.options.map((o) => o.votesCount)).toEqual([
      null,
      null,
    ]);

    const pollCard = page.getByTestId(`post-poll-card-${postId}`);
    await expect(pollCard).toBeVisible();
    await expect(
      pollCard.getByTestId(`poll-hide-totals-notice-${postId}`),
    ).toContainText('截止后公开票数');

    // Vote directly in feed
    const votePromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/api/posts/${postId}/poll/vote`) &&
        res.request().method() === 'POST',
    );
    await pollCard.getByTestId('poll-option-0').click();
    const voteRes = await votePromise;
    expect(voteRes.status()).toBe(200);
    const voteJson = (await voteRes.json()) as {
      poll: {
        hideTotals?: boolean;
        options: Array<{ votesCount: number | null }>;
      };
    };
    expect(voteJson.poll.hideTotals).toBe(true);
    expect(voteJson.poll.options.map((o) => o.votesCount)).toEqual([
      null,
      null,
    ]);

    // After voting: own badge and notice shown; progressbar, vote counts, and percentages hidden
    const resultsContainer = page.getByTestId(`post-poll-results-${postId}`);
    await expect(resultsContainer).toBeVisible();
    await expect(
      resultsContainer.getByTestId('poll-result-option-0'),
    ).toContainText('已选');
    await expect(resultsContainer.locator('[role="progressbar"]')).toHaveCount(
      0,
    );
    await expect(resultsContainer).not.toContainText('%');
    await expect(resultsContainer).not.toContainText('票');
    await expect(
      pollCard.getByTestId(`poll-hide-totals-notice-${postId}`),
    ).toContainText('截止后公开票数');
    await expect(pollCard).toContainText('1 人参与');

    if (captureScreens) {
      await pollCard.screenshot({
        path: '/tmp/poll-feed-hide-totals-voted.png',
      });
    }

    // Reload and verify hidden-totals voted state persists
    await page.reload();
    const pollCardAfterReload = page.getByTestId(`post-poll-card-${postId}`);
    await expect(pollCardAfterReload).toBeVisible();
    const resultsAfterReload = page.getByTestId(`post-poll-results-${postId}`);
    await expect(resultsAfterReload).toBeVisible();
    await expect(
      resultsAfterReload.getByTestId('poll-result-option-0'),
    ).toContainText('已选');
    await expect(
      resultsAfterReload.locator('[role="progressbar"]'),
    ).toHaveCount(0);
    await expect(resultsAfterReload).not.toContainText('%');
    await expect(
      pollCardAfterReload.getByTestId(`poll-hide-totals-notice-${postId}`),
    ).toContainText('截止后公开票数');
  });
});
