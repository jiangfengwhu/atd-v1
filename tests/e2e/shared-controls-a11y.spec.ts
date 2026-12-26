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
  const sendJson = (await sendRes.json()) as { devCode: string };

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = (await verifyRes.json()) as {
    user: { id: string; email: string; nickname: string };
  };
  return verifyJson.user;
}

async function dismissOnboardingIfVisible(page: Page) {
  const skipBtn = page.getByRole('button', { name: /跳过|稍后/ });
  if (await skipBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
    await skipBtn.click();
  }
}

test.describe('共享无障碍原语与四个核心交互控件键盘导航', () => {
  test('1. ErrorBoundaryFallback 与零依赖 InlineErrorBoundaryFallback 均具备焦点陷阱、Escape 关闭与全局快捷键屏蔽', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await expect(page.getByTestId('feed-sort-bar')).toBeVisible({
      timeout: 20000,
    });

    // Path A: Lazy ErrorBoundaryFallback (Radix Dialog)
    await page.route('**/assets/AuthDialog-*.js', async (route) => {
      await route.abort('failed');
    });

    await page.getByRole('button', { name: '登录' }).first().click();

    const dialogError = page.getByTestId('error-boundary-dialog');
    await expect(dialogError).toBeVisible({ timeout: 5000 });
    await expect(dialogError).toHaveAttribute('role', 'alertdialog');
    await expect(dialogError).toHaveAttribute('aria-modal', 'true');
    await expect(dialogError).toHaveAttribute('data-state', 'open');

    // Tab and Shift+Tab keep focus strictly inside the error dialog
    for (let i = 0; i < 5; i += 1) {
      await page.keyboard.press('Tab');
      const focusInside = await dialogError.evaluate((el) =>
        el.contains(document.activeElement),
      );
      expect(focusInside).toBe(true);
    }
    await page.keyboard.press('Shift+Tab');
    const shiftFocusInside = await dialogError.evaluate((el) =>
      el.contains(document.activeElement),
    );
    expect(shiftFocusInside).toBe(true);

    // Global keyboard shortcuts (?, n, j, k) must be blocked while error dialog is open
    await page.keyboard.press('?');
    await page.keyboard.press('j');
    await page.keyboard.press('k');
    await expect(
      page.getByRole('heading', { name: '键盘快捷键' }),
    ).toBeHidden();
    await expect(
      page.locator('article[data-keyboard-focused="true"]'),
    ).toHaveCount(0);

    await page.screenshot({
      path: '/tmp/a11y-error-boundary-dialog.png',
    });

    // Escape closes the dialog when canClose is true
    await page.keyboard.press('Escape');
    await expect(dialogError).toBeHidden({ timeout: 5000 });

    // Path B: InlineErrorBoundaryFallback (both AuthDialog & ErrorBoundaryFallback aborted)
    await page.route('**/assets/ErrorBoundaryFallback-*.js', async (route) => {
      await route.abort('failed');
    });
    await page.reload();
    await expect(page.getByTestId('feed-sort-bar')).toBeVisible({
      timeout: 10000,
    });

    await page.getByRole('button', { name: '登录' }).first().click();
    await expect(dialogError).toBeVisible({ timeout: 5000 });
    await expect(dialogError).toHaveAttribute('role', 'alertdialog');
    await expect(dialogError).toHaveAttribute('aria-modal', 'true');
    await expect(dialogError).toHaveAttribute('data-state', 'open');

    // Initial focus & Tab/Shift+Tab focus loop inside zero-dependency fallback
    const initialInside = await dialogError.evaluate((el) =>
      el.contains(document.activeElement),
    );
    expect(initialInside).toBe(true);

    for (let i = 0; i < 4; i += 1) {
      await page.keyboard.press('Tab');
      const inside = await dialogError.evaluate((el) =>
        el.contains(document.activeElement),
      );
      expect(inside).toBe(true);
    }
    await page.keyboard.press('Shift+Tab');
    const inlineShiftInside = await dialogError.evaluate((el) =>
      el.contains(document.activeElement),
    );
    expect(inlineShiftInside).toBe(true);

    // Global shortcuts remain blocked
    await page.keyboard.press('?');
    await page.keyboard.press('j');
    await expect(
      page.getByRole('heading', { name: '键盘快捷键' }),
    ).toBeHidden();
    await expect(
      page.locator('article[data-keyboard-focused="true"]'),
    ).toHaveCount(0);

    // Escape closes inline fallback dialog
    await page.keyboard.press('Escape');
    await expect(dialogError).toBeHidden({ timeout: 5000 });
  });

  test('2. 单选投票卡片使用 fieldset + sr-only legend，无 radiogroup 或 aria-pressed 冲突且即点即投', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const suffix = Date.now().toString().slice(-5);
    await loginApiUser(
      page.request,
      makeEmail('a11y-poll'),
      `投票无障碍_${suffix}`,
    );

    const createRes = await page.request.post('/api/posts', {
      data: {
        content: `单选投票语义测试 ${suffix}`,
        poll: {
          options: ['方案一：键盘优先', '方案二：语义规范'],
          durationSeconds: 86400,
          multiple: false,
        },
      },
    });
    expect(createRes.status()).toBe(201);
    const { post } = (await createRes.json()) as { post: { id: string } };

    await page.goto(`/posts/${post.id}`, { waitUntil: 'networkidle' });
    await dismissOnboardingIfVisible(page);

    const optionsContainer = page.getByTestId(`post-poll-options-${post.id}`);
    await expect(optionsContainer).toBeVisible({ timeout: 10000 });

    const tagName = await optionsContainer.evaluate((el) => el.tagName);
    expect(tagName).toBe('FIELDSET');
    await expect(optionsContainer).not.toHaveAttribute('role', 'radiogroup');
    await expect(optionsContainer.locator('legend.sr-only')).toHaveText(
      '单选投票选项',
    );

    const firstOption = optionsContainer.getByTestId('poll-option-0');
    const secondOption = optionsContainer.getByTestId('poll-option-1');
    await expect(firstOption).not.toHaveAttribute('aria-pressed', /.*/);
    await expect(secondOption).not.toHaveAttribute('aria-pressed', /.*/);
    await expect(firstOption).toHaveAttribute('aria-busy', 'false');

    await page.getByTestId(`post-poll-card-${post.id}`).screenshot({
      path: '/tmp/a11y-poll-card.png',
    });

    // Click option submits vote immediately
    const votePromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/api/posts/${post.id}/poll/vote`) &&
        res.request().method() === 'POST',
    );
    await firstOption.click();
    const voteRes = await votePromise;
    expect(voteRes.status()).toBe(200);

    await expect(
      page.getByTestId(`post-poll-results-${post.id}`),
    ).toBeVisible();
  });

  test('3. UserCandidateSearchPicker 具备 Combobox ARIA 语义并支持 ArrowDown/ArrowUp/Enter/Escape 键盘选择', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const cand1Ctx = await playwright.request.newContext({ baseURL: origin });
    const cand2Ctx = await playwright.request.newContext({ baseURL: origin });
    const token = `kbdpick${Date.now().toString(36).slice(-5)}`;

    try {
      const cand1 = await loginApiUser(
        cand1Ctx,
        makeEmail('cand1'),
        `${token}_一号候选`,
      );
      const cand2 = await loginApiUser(
        cand2Ctx,
        makeEmail('cand2'),
        `${token}_二号候选`,
      );

      await page.setViewportSize({ width: 1280, height: 900 });
      const owner = await loginApiUser(
        page.request,
        makeEmail('owner'),
        `组合框主理人_${Date.now().toString().slice(-4)}`,
      );

      // Test inside StarterPackEditorDialog (inside Radix Dialog)
      await page.goto(`/users/${encodeURIComponent(owner.id)}`, {
        waitUntil: 'networkidle',
      });
      await dismissOnboardingIfVisible(page);
      await page.getByTestId('profile-tab-starter-packs').click();
      await page.getByTestId('create-starter-pack-btn').click();

      const searchInput = page.getByTestId('starter-pack-member-search');
      await expect(searchInput).toBeVisible({ timeout: 10000 });
      await expect(searchInput).toHaveAttribute('role', 'combobox');
      await expect(searchInput).toHaveAttribute('aria-autocomplete', 'list');
      await expect(searchInput).toHaveAttribute('aria-expanded', 'false');

      await searchInput.fill(token);
      const listbox = page.locator('[role="listbox"]').first();
      await expect(listbox).toBeVisible({ timeout: 10000 });
      await expect(searchInput).toHaveAttribute('aria-expanded', 'true');

      const listboxId = await listbox.getAttribute('id');
      expect(listboxId).toBeTruthy();
      await expect(searchInput).toHaveAttribute(
        'aria-controls',
        listboxId ?? '',
      );

      const options = listbox.locator('[role="option"]');
      await expect(options).toHaveCount(2);

      // ArrowDown selects first option
      await searchInput.press('ArrowDown');
      const firstId = await options.nth(0).getAttribute('id');
      expect(firstId).toBeTruthy();
      await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');
      await expect(options.nth(1)).toHaveAttribute('aria-selected', 'false');
      await expect(searchInput).toHaveAttribute(
        'aria-activedescendant',
        firstId ?? '',
      );

      // ArrowDown moves to second option
      await searchInput.press('ArrowDown');
      const secondId = await options.nth(1).getAttribute('id');
      expect(secondId).toBeTruthy();
      await expect(options.nth(0)).toHaveAttribute('aria-selected', 'false');
      await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
      await expect(searchInput).toHaveAttribute(
        'aria-activedescendant',
        secondId ?? '',
      );

      await page.screenshot({
        path: '/tmp/a11y-combobox-picker.png',
      });

      // ArrowUp moves back to first option
      await searchInput.press('ArrowUp');
      await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');

      // Enter adds the highlighted candidate via onSelectCandidate
      await searchInput.press('Enter');
      await expect(
        page
          .getByText(new RegExp(`${cand1.nickname}|${cand2.nickname}`))
          .first(),
      ).toBeVisible();
      await expect(page.getByText('1/50')).toBeVisible();

      // Escape collapses the candidate listbox without closing the parent dialog
      await searchInput.press('Escape');
      await expect(listbox).toBeHidden();
      await expect(searchInput).toHaveAttribute('aria-expanded', 'false');
      await expect(searchInput).toBeVisible();
    } finally {
      await cand1Ctx.dispose();
      await cand2Ctx.dispose();
    }
  });

  test('4. 评论与行内回复根据平台动态显示 Ctrl+Enter 或 Cmd+Enter 且支持快捷键提交', async ({
    browser,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const suffix = Date.now().toString().slice(-5);

    // Seed post + comment using a Windows/Linux context
    const winContext = await browser.newContext({
      baseURL: origin,
      viewport: { width: 1280, height: 900 },
    });
    await winContext.addInitScript(() => {
      Object.defineProperty(navigator, 'platform', {
        get: () => 'Win32',
        configurable: true,
      });
    });

    let postId = '';
    try {
      const winPage = await winContext.newPage();
      await loginApiUser(
        winPage.request,
        makeEmail('shortcut-win'),
        `捷径测试_${suffix}`,
      );

      const postRes = await winPage.request.post('/api/posts', {
        data: { content: `跨平台快捷键测试动态 ${suffix}` },
      });
      expect(postRes.status()).toBe(201);
      postId = ((await postRes.json()) as { post: { id: string } }).post.id;

      const commentRes = await winPage.request.post(
        `/api/posts/${postId}/comments`,
        {
          data: { content: `初始评论用于行内回复 ${suffix}` },
        },
      );
      expect(commentRes.status()).toBe(201);

      await winPage.goto(`/posts/${postId}`, { waitUntil: 'networkidle' });
      await dismissOnboardingIfVisible(winPage);

      // Windows/Linux: CommentComposer displays Ctrl+Enter 发送
      await expect(winPage.getByText('Ctrl+Enter 发送').first()).toBeVisible({
        timeout: 10000,
      });
      await expect(winPage.getByText('Cmd+Enter')).toHaveCount(0);

      // Open InlineReplyComposer
      await winPage.getByRole('button', { name: '回复' }).first().click();
      await expect(
        winPage.getByText('支持 @提及 / #话题 · Ctrl+Enter 发送'),
      ).toBeVisible();

      await winPage.screenshot({
        path: '/tmp/a11y-shortcut-ctrl-enter.png',
      });

      // Submit inline reply with Ctrl+Enter
      const replyTextarea = winPage.getByTestId('reply-mention-textarea');
      const replyContent = `Ctrl+Enter 回复成功 ${suffix}`;
      await replyTextarea.fill(replyContent);
      await replyTextarea.press('Control+Enter');
      await expect(winPage.getByText(replyContent)).toBeVisible({
        timeout: 10000,
      });
    } finally {
      await winContext.close();
    }

    // macOS context: verifies Cmd+Enter hint and Meta+Enter submission
    const macContext = await browser.newContext({
      baseURL: origin,
      viewport: { width: 1280, height: 900 },
    });
    await macContext.addInitScript(() => {
      Object.defineProperty(navigator, 'platform', {
        get: () => 'MacIntel',
        configurable: true,
      });
    });

    try {
      const macPage = await macContext.newPage();
      await loginApiUser(
        macPage.request,
        makeEmail('shortcut-mac'),
        `苹果捷径_${suffix}`,
      );
      await macPage.goto(`/posts/${postId}`, { waitUntil: 'networkidle' });
      await dismissOnboardingIfVisible(macPage);

      await expect(macPage.getByText('Cmd+Enter 发送').first()).toBeVisible({
        timeout: 10000,
      });
      await expect(macPage.getByText('Ctrl+Enter 发送')).toHaveCount(0);

      await macPage.getByRole('button', { name: '回复' }).first().click();
      await expect(
        macPage.getByText('支持 @提及 / #话题 · Cmd+Enter 发送'),
      ).toBeVisible();

      // Submit top-level comment with Meta+Enter
      const commentTextarea = macPage.getByTestId('comment-mention-textarea');
      const commentContent = `Cmd+Enter 评论成功 ${suffix}`;
      await commentTextarea.fill(commentContent);
      await commentTextarea.press('Meta+Enter');
      await expect(macPage.getByText(commentContent)).toBeVisible({
        timeout: 10000,
      });
    } finally {
      await macContext.close();
    }
  });
});
