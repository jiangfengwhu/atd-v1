import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test';
import { openInlineComposer } from './helpers/composer';

async function openPublishSettings(scope: Page | Locator): Promise<void> {
  const popover = scope.getByTestId('composer-publish-settings-popover');
  if (!(await popover.isVisible())) {
    await scope.getByTestId('composer-publish-settings-button').click();
    await expect(popover).toBeVisible();
  }
}

async function closePublishSettings(scope: Page | Locator): Promise<void> {
  const popover = scope.getByTestId('composer-publish-settings-popover');
  if (await popover.isVisible()) {
    await scope.getByTestId('composer-publish-settings-close').click();
    await expect(popover).toBeHidden();
  }
}

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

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
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

test.describe('Draft autosave, unsaved media guard, and topic prefill', () => {
  test('AC-1 & AC-4: inline composer restores draft across sort/nav/reload and clears on clear/publish', async ({
    page,
  }) => {
    const user = await loginUser(
      page.request,
      makeEmail('draft-inline'),
      '草稿作者A',
    );
    const seedRes = await page.request.post('/api/posts', {
      data: { content: `种子帖子用于详情跳转 ${Date.now()}` },
    });
    expect(seedRes.status()).toBe(201);
    const seedPost = (await seedRes.json()).post;

    await page.goto('/');
    const inlineTextarea = await openInlineComposer(page);

    const draftText = `首页内联长文草稿验证 ${Date.now()} #工程效率`;
    await inlineTextarea.fill(draftText);

    // Wait for debounced save to localStorage
    const storageKey = `dev-community:post-draft:v1:${user.id}:default`;
    await expect
      .poll(async () => {
        return page.evaluate((k) => window.localStorage.getItem(k), storageKey);
      })
      .toContain(draftText);

    // 1. Switch to "我的关注" (unmounts inline composer) and back to "最新"
    await page.getByRole('button', { name: '我的关注' }).click();
    await expect(inlineTextarea).toBeHidden();
    await page.getByRole('link', { name: '最新' }).click();
    await expect(inlineTextarea).toHaveValue(draftText);
    await expect(page.getByTestId('composer-draft-banner')).toBeVisible();
    await expect(page.getByTestId('composer-clear-draft-btn')).toBeVisible();

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/draft-restored-inline.png',
        fullPage: false,
      });
    }

    // 2. Navigate to post detail and return to feed
    await page.goto(`/posts/${seedPost.id}`);
    await expect(page.locator('#inline-post-content')).toBeHidden();
    await page.goto('/');
    await expect(inlineTextarea).toHaveValue(draftText);
    await expect(page.getByTestId('composer-draft-banner')).toBeVisible();

    // 3. Reload page and verify restoration
    await page.reload();
    await expect(inlineTextarea).toHaveValue(draftText);
    await expect(page.getByTestId('composer-draft-banner')).toBeVisible();

    // 4. Click "清空草稿" and verify localStorage + editor cleared
    await page.getByTestId('composer-clear-draft-btn').click();
    await expect(inlineTextarea).toHaveValue('');
    await expect(page.getByTestId('composer-draft-banner')).toBeHidden();
    const afterClear = await page.evaluate(
      (k) => window.localStorage.getItem(k),
      storageKey,
    );
    expect(afterClear).toBeNull();

    // 5. Type new draft and publish -> draft removed from localStorage
    const publishText = `草稿发布后自动清理 ${Date.now()}`;
    await inlineTextarea.fill(publishText);
    await expect
      .poll(async () =>
        page.evaluate((k) => window.localStorage.getItem(k), storageKey),
      )
      .toContain(publishText);

    const inlineForm = page.locator('form[data-testid="post-composer-form"]');
    await inlineForm.getByRole('button', { name: '发布', exact: true }).click();
    await expect(inlineTextarea).toHaveValue('');
    const afterPublish = await page.evaluate(
      (k) => window.localStorage.getItem(k),
      storageKey,
    );
    expect(afterPublish).toBeNull();
  });

  test('AC-2 & AC-3: ComposeDialog preserves text on close and guards unsaved local image with ConfirmDialog', async ({
    page,
  }) => {
    await loginUser(page.request, makeEmail('draft-dialog'), '弹窗创作者');
    await page.goto('/');
    await expect(
      page.getByTestId('inline-post-composer-trigger'),
    ).toBeVisible();

    // Open compose dialog via sidebar button
    await page.getByRole('button', { name: '发布动态' }).first().click();
    const dialogTextarea = page.locator('#dialog-post-content');
    await expect(dialogTextarea).toBeVisible();

    const dialogDraft = `弹窗正文草稿防误关 ${Date.now()}`;
    await dialogTextarea.fill(dialogDraft);

    // Press Escape to close dialog (no local image yet -> closes cleanly)
    await page.keyboard.press('Escape');
    await expect(dialogTextarea).toBeHidden();

    // Reopen dialog -> text draft is intact
    await page.getByRole('button', { name: '发布动态' }).first().click();
    await expect(dialogTextarea).toHaveValue(dialogDraft);
    await expect(page.getByTestId('composer-draft-banner')).toBeVisible();

    // Attach a local PNG image inside ComposeDialog
    const dialog = page.getByRole('dialog');
    const fileInput = dialog.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'sample.png',
      mimeType: 'image/png',
      buffer: Buffer.from(TINY_PNG_BASE64, 'base64'),
    });
    const previewImg = dialog.getByRole('img', { name: '配图预览' });
    await expect(previewImg).toBeVisible();

    // 1. Escape should open ConfirmDialog instead of closing ComposeDialog
    await page.keyboard.press('Escape');
    const confirmDialog = page.getByTestId('compose-discard-media-dialog');
    await expect(confirmDialog).toBeVisible();

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/unsaved-media-confirm-dialog.png',
        fullPage: false,
      });
    }

    // Click "继续编辑" -> both text and image preview remain intact
    await confirmDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(dialogTextarea).toHaveValue(dialogDraft);
    await expect(previewImg).toBeVisible();

    // 2. Click "取消" button -> also opens ConfirmDialog
    await dialog.getByRole('button', { name: '取消' }).click();
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(previewImg).toBeVisible();

    // 3. Click backdrop overlay -> opens ConfirmDialog, then confirm discard
    // Yield a macrotask so Radix DismissableLayer finishes re-attaching its
    // outside pointerdown listener after ConfirmDialog unmounts.
    await page.evaluate(
      () => new Promise((resolve) => setTimeout(resolve, 50)),
    );
    await page.mouse.click(8, 8);
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: '放弃配图并关闭' }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(dialogTextarea).toBeHidden();
  });

  test('AC-5: topic page empty state and inline composer auto-prefill #topic without duplicating or overwriting drafts', async ({
    page,
  }) => {
    await loginUser(page.request, makeEmail('draft-topic'), '专题创作者');
    const uniqueTag = `话题预填${Date.now().toString(36).slice(-5)}`;

    // Navigate directly to empty topic page
    await page.goto(`/topics/${encodeURIComponent(uniqueTag)}`);

    // Inline composer auto-prefills `#<uniqueTag> `
    const inlineTextarea = page.locator('#inline-post-content');
    await expect(inlineTextarea).toHaveValue(`#${uniqueTag} `);

    // Clicking empty-state "发布相关动态" opens ComposeDialog prefilled with `#<uniqueTag> `
    await page.getByRole('button', { name: '发布相关动态' }).click();
    const dialogTextarea = page.locator('#dialog-post-content');
    await expect(dialogTextarea).toHaveValue(`#${uniqueTag} `);

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/topic-prefill-dialog.png',
        fullPage: false,
      });
    }

    // Close dialog and navigate home -> unmodified auto-prefill should NOT pollute personal draft
    await page.keyboard.press('Escape');
    await page.goto('/');
    await openInlineComposer(page);
    await expect(inlineTextarea).toHaveValue('');

    // Write a real personal draft (without the topic tag)
    const personalDraft = '我之前写了一半的架构复盘草稿';
    await inlineTextarea.fill(personalDraft);
    await inlineTextarea.blur();

    // Navigate to topic page -> personal draft must NOT be overwritten, and non-destructive insert button is offered
    await page.goto(`/topics/${encodeURIComponent(uniqueTag)}`);
    await expect(inlineTextarea).toHaveValue(personalDraft);
    const insertTopicBtn = page.getByTestId('composer-insert-topic-btn');
    await expect(insertTopicBtn).toBeVisible();
    await insertTopicBtn.click();
    await expect(inlineTextarea).toHaveValue(`#${uniqueTag} ${personalDraft}`);

    // Once tag is present, insert button disappears (no duplicate tag)
    await expect(insertTopicBtn).toBeHidden();
  });

  test('AC-6: composer works and publishes cleanly when localStorage throws SecurityError', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await loginUser(page.request, makeEmail('draft-nostorage'), '隐私模式用户');

    // Simulate disabled localStorage before loading the app
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('Storage disabled', 'SecurityError');
        },
      });
    });

    await page.goto('/');
    const inlineTextarea = await openInlineComposer(page);

    const postText = `无痕禁用存储环境发帖验证 ${Date.now()}`;
    await inlineTextarea.fill(postText);
    const inlineForm = page.locator('form[data-testid="post-composer-form"]');
    await inlineForm.getByRole('button', { name: '发布', exact: true }).click();

    await expect(inlineTextarea).toHaveValue('');
    await expect(page.getByText(postText).first()).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('User isolation: switching accounts never exposes another user draft', async ({
    page,
  }) => {
    const userA = await loginUser(
      page.request,
      makeEmail('draft-user-a'),
      '隔离用户A',
    );
    await page.goto('/');
    const inlineTextarea = await openInlineComposer(page);
    const secretDraftA = `仅属于用户A的草稿 ${Date.now()}`;
    await inlineTextarea.fill(secretDraftA);
    await inlineTextarea.blur();

    const keyA = `dev-community:post-draft:v1:${userA.id}:default`;
    await expect
      .poll(async () =>
        page.evaluate((k) => window.localStorage.getItem(k), keyA),
      )
      .toContain(secretDraftA);

    // Log in as User B in the same browser context
    await loginUser(page.request, makeEmail('draft-user-b'), '隔离用户B');
    await page.reload();
    await openInlineComposer(page);
    await expect(inlineTextarea).toHaveValue('');
    await expect(page.getByTestId('composer-draft-banner')).toBeHidden();
  });

  test('Full-state draft persistence: restores poll, CW, replyPolicy, and sensitive external image across reload', async ({
    page,
  }) => {
    await loginUser(
      page.request,
      makeEmail('draft-fullstate'),
      '全状态草稿作者',
    );
    await page.goto('/');

    const inlineTextarea = await openInlineComposer(page);

    // 1. Configure CW, Poll (3 options, multiple, 3 days), and replyPolicy without text first
    await page.getByTestId('composer-cw-toggle-button').click();
    await page.getByTestId('composer-cw-input').fill('剧透与长日志警告');
    await page.getByTestId('composer-poll-toggle-button').click();
    await page.getByTestId('composer-poll-option-0').fill('方案 A：边缘缓存');
    await page.getByTestId('composer-poll-option-1').fill('方案 B：读写分离');
    await page.getByTestId('composer-poll-add-option-button').click();
    await page.getByTestId('composer-poll-option-2').fill('方案 C：消息队列');
    await page.getByTestId('composer-poll-multiple-toggle').click();
    await page
      .getByTestId('composer-poll-duration-select')
      .selectOption('259200');
    await openPublishSettings(page);
    await page
      .getByTestId('composer-reply-policy-select')
      .selectOption('following');
    await closePublishSettings(page);

    // Wait for debounced autosave (even with empty content, non-default config must persist)
    await expect(page.getByTestId('composer-drafts-toggle-btn')).toBeVisible();

    // Reload and verify all non-text configurations are restored intact
    await page.reload();
    await expect(page.getByTestId('composer-draft-banner')).toBeVisible();
    await expect(page.getByTestId('composer-cw-input')).toHaveValue(
      '剧透与长日志警告',
    );
    await expect(page.getByTestId('composer-poll-panel')).toBeVisible();
    await expect(page.getByTestId('composer-poll-option-0')).toHaveValue(
      '方案 A：边缘缓存',
    );
    await expect(page.getByTestId('composer-poll-option-1')).toHaveValue(
      '方案 B：读写分离',
    );
    await expect(page.getByTestId('composer-poll-option-2')).toHaveValue(
      '方案 C：消息队列',
    );
    await expect(
      page.getByTestId('composer-poll-multiple-toggle'),
    ).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('composer-poll-duration-select')).toHaveValue(
      '259200',
    );
    await openPublishSettings(page);
    await expect(page.getByTestId('composer-reply-policy-select')).toHaveValue(
      'following',
    );
    await closePublishSettings(page);

    // 2. Clear draft -> resets all settings
    await page.getByTestId('composer-clear-draft-btn').click();
    await expect(page.getByTestId('composer-poll-panel')).toBeHidden();
    await expect(page.getByTestId('composer-cw-panel')).toBeHidden();
    await openPublishSettings(page);
    await expect(page.getByTestId('composer-reply-policy-select')).toHaveValue(
      'everyone',
    );
    await closePublishSettings(page);

    // 3. Test sensitive flag with external image URL survives reload without being reset
    await page.route('https://example.com/demo.png', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: Buffer.from(TINY_PNG_BASE64, 'base64'),
      }),
    );
    await inlineTextarea.fill('外链图片测试 https://example.com/demo.png');
    const sensitiveCheckbox = page.getByTestId('composer-sensitive-checkbox');
    await expect(sensitiveCheckbox).toBeVisible();
    await sensitiveCheckbox.check();
    await expect(sensitiveCheckbox).toBeChecked();
    await inlineTextarea.blur();
    await expect(page.getByTestId('composer-drafts-toggle-btn')).toBeVisible();

    await page.reload();
    await expect(page.getByTestId('composer-sensitive-checkbox')).toBeChecked();
  });

  test('Multi-draft workflow: save multiple drafts, switch, delete, and publish only active draft', async ({
    page,
  }) => {
    await loginUser(page.request, makeEmail('draft-multi'), '多草稿创作者');
    await page.goto('/');

    const inlineTextarea = await openInlineComposer(page);

    // Draft 1 with poll & replyPolicy
    const draft1Text = `第一份架构提案草稿 ${Date.now()}`;
    await inlineTextarea.fill(draft1Text);
    await page.getByTestId('composer-poll-toggle-button').click();
    await page.getByTestId('composer-poll-option-0').fill('Rust');
    await page.getByTestId('composer-poll-option-1').fill('Go');
    await openPublishSettings(page);
    await page
      .getByTestId('composer-reply-policy-select')
      .selectOption('mentioned');
    await closePublishSettings(page);
    await inlineTextarea.blur();

    const draftsToggleBtn = page.getByTestId('composer-drafts-toggle-btn');
    await expect(draftsToggleBtn).toContainText('草稿箱 (1)');

    // Open drafts panel and create a blank draft
    await draftsToggleBtn.click();
    await expect(page.getByTestId('composer-drafts-panel')).toBeVisible();
    await page.getByTestId('composer-new-draft-btn').click();

    await expect(inlineTextarea).toHaveValue('');
    await expect(page.getByTestId('composer-poll-panel')).toBeHidden();

    // Draft 2 with CW
    const draft2Text = `第二份发布日志草稿 ${Date.now()}`;
    await inlineTextarea.fill(draft2Text);
    await page.getByTestId('composer-cw-toggle-button').click();
    await page.getByTestId('composer-cw-input').fill('含性能压测截图');
    await inlineTextarea.blur();

    await expect(draftsToggleBtn).toContainText('草稿箱 (2)');

    // Open drafts panel and verify both drafts + badges are displayed
    await draftsToggleBtn.click();
    const panel = page.getByTestId('composer-drafts-panel');
    await expect(panel).toBeVisible();
    await expect(panel.getByTestId('composer-draft-item')).toHaveCount(2);
    await expect(panel).toContainText('投票 · 2项');
    await expect(panel).toContainText('内容警告');

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/multi-drafts-panel.png',
        fullPage: false,
      });
    }

    // Switch back to Draft 1 and verify full state restored
    await panel
      .getByTestId('composer-draft-select-btn')
      .filter({ hasText: draft1Text })
      .click();
    await expect(inlineTextarea).toHaveValue(draft1Text);
    await expect(page.getByTestId('composer-poll-option-0')).toHaveValue(
      'Rust',
    );
    await openPublishSettings(page);
    await expect(page.getByTestId('composer-reply-policy-select')).toHaveValue(
      'mentioned',
    );
    await closePublishSettings(page);

    // Switch to Draft 2 and publish it -> only Draft 2 is removed, Draft 1 remains!
    await draftsToggleBtn.click();
    await page
      .getByTestId('composer-draft-select-btn')
      .filter({ hasText: draft2Text })
      .click();
    await expect(inlineTextarea).toHaveValue(draft2Text);

    const inlineForm = page.locator('form[data-testid="post-composer-form"]');
    await inlineForm.getByRole('button', { name: '发布', exact: true }).click();

    await expect(inlineTextarea).toHaveValue('');
    await expect(draftsToggleBtn).toContainText('草稿箱 (1)');

    // Delete remaining Draft 1 from panel
    await draftsToggleBtn.click();
    await page
      .getByTestId('composer-drafts-panel')
      .getByTestId('composer-draft-delete-btn')
      .first()
      .click();
    await expect(draftsToggleBtn).toBeHidden();
  });

  test('ComposeDialog close guard: warns when storage is blocked and user configures poll/CW/replyPolicy', async ({
    page,
  }) => {
    await loginUser(
      page.request,
      makeEmail('draft-guard-blocked'),
      '受限存储创作者',
    );

    // Block localStorage writes to simulate private mode / quota failure
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('Storage disabled', 'SecurityError');
        },
      });
    });

    await page.goto('/');
    await openInlineComposer(page);
    await page.getByRole('button', { name: '发布动态' }).first().click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Configure poll, CW, and replyPolicy inside ComposeDialog (no local image)
    await dialog.getByTestId('composer-cw-toggle-button').click();
    await dialog.getByTestId('composer-cw-input').fill('受限存储测试警告');
    await dialog.getByTestId('composer-poll-toggle-button').click();
    await dialog.getByTestId('composer-poll-option-0').fill('选项一');
    await dialog.getByTestId('composer-poll-option-1').fill('选项二');
    await openPublishSettings(dialog);
    await dialog
      .getByTestId('composer-reply-policy-select')
      .selectOption('none');
    await closePublishSettings(dialog);

    // Press Escape -> should trigger ConfirmDialog instead of silently losing settings
    await page.keyboard.press('Escape');
    const confirmDialog = page.getByTestId('compose-discard-media-dialog');
    await expect(confirmDialog).toBeVisible();
    await expect(confirmDialog).toContainText('投票配置');
    await expect(confirmDialog).toContainText('内容警告');
    await expect(confirmDialog).toContainText('评论权限设置');

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/close-guard-draft-failure.png',
        fullPage: false,
      });
    }

    // Click "继续编辑" -> dialog stays open with all configs intact
    await confirmDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(dialog.getByTestId('composer-poll-option-0')).toHaveValue(
      '选项一',
    );
    await expect(dialog.getByTestId('composer-cw-input')).toHaveValue(
      '受限存储测试警告',
    );

    // Trigger close via 取消 and confirm discard
    await dialog.getByRole('button', { name: '取消' }).click();
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: '放弃内容并关闭' }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(dialog).toBeHidden();
  });

  test('Thread draft preserves visibility and per-post poll/CW/sensitive across draft switch, reload, and two-tab sync', async ({
    context,
    page,
  }) => {
    await loginUser(
      page.request,
      makeEmail('draft-thread-vis'),
      '串联草稿作者',
    );
    await page.route('https://example.com/thread-3.png', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: Buffer.from(TINY_PNG_BASE64, 'base64'),
      }),
    );

    await page.goto('/');
    const inlineTextarea = await openInlineComposer(page);

    // Open a second tab to verify cross-tab sync
    const page2 = await context.newPage();
    await page2.route('https://example.com/thread-3.png', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: Buffer.from(TINY_PNG_BASE64, 'base64'),
      }),
    );
    await page2.goto('/');
    await openInlineComposer(page2);

    // Post #1: followers visibility + text
    await openPublishSettings(page);
    await page
      .getByTestId('composer-visibility-select')
      .selectOption('followers');
    await closePublishSettings(page);
    await inlineTextarea.fill('串联主帖仅关注者可见');

    // Post #2: poll config
    await page.getByTestId('composer-add-thread-post-button').click();
    await inlineTextarea.fill('串联第二条投票内容');
    await page.getByTestId('composer-poll-toggle-button').click();
    await page.getByTestId('composer-poll-option-0').fill('次帖选项甲');
    await page.getByTestId('composer-poll-option-1').fill('次帖选项乙');
    await page.getByTestId('composer-poll-multiple-toggle').click();

    // Post #3: CW + external image + sensitive flag
    await page.getByTestId('composer-add-thread-post-button').click();
    await inlineTextarea.fill(
      '串联第三条含敏感图 https://example.com/thread-3.png',
    );
    await page.getByTestId('composer-cw-toggle-button').click();
    await page.getByTestId('composer-cw-input').fill('第三条内容警告');
    const sensitiveCheckbox = page.getByTestId('composer-sensitive-checkbox');
    await expect(sensitiveCheckbox).toBeVisible();
    await sensitiveCheckbox.check();
    await expect(sensitiveCheckbox).toBeChecked();

    // Wait for autosave
    const draftsToggleBtn = page.getByTestId('composer-drafts-toggle-btn');
    await expect(draftsToggleBtn).toContainText('草稿箱 (1)');

    // 1. Verify two-tab sync on page2
    await openPublishSettings(page2);
    await expect(page2.getByTestId('composer-visibility-select')).toHaveValue(
      'followers',
    );
    await closePublishSettings(page2);
    await expect(page2.locator('#inline-post-content')).toHaveValue(
      '串联第三条含敏感图 https://example.com/thread-3.png',
    );
    await expect(page2.getByTestId('composer-cw-input')).toHaveValue(
      '第三条内容警告',
    );
    await expect(
      page2.getByTestId('composer-sensitive-checkbox'),
    ).toBeChecked();
    await page2.getByRole('button', { name: '切换到第 2 条串联' }).click();
    await expect(page2.getByTestId('composer-poll-option-0')).toHaveValue(
      '次帖选项甲',
    );
    await expect(page2.getByTestId('composer-poll-option-1')).toHaveValue(
      '次帖选项乙',
    );
    await expect(
      page2.getByTestId('composer-poll-multiple-toggle'),
    ).toHaveAttribute('aria-checked', 'true');
    await page2.close();

    // 2. Switch to a blank draft and back via Drafts panel
    await draftsToggleBtn.click();
    await page.getByTestId('composer-new-draft-btn').click();
    await expect(inlineTextarea).toHaveValue('');
    await openPublishSettings(page);
    await expect(page.getByTestId('composer-visibility-select')).toHaveValue(
      'public',
    );
    await closePublishSettings(page);

    await draftsToggleBtn.click();
    await page
      .getByTestId('composer-draft-select-btn')
      .filter({ hasText: '串联主帖仅关注者可见' })
      .click();

    await openPublishSettings(page);
    await expect(page.getByTestId('composer-visibility-select')).toHaveValue(
      'followers',
    );
    await closePublishSettings(page);
    await expect(inlineTextarea).toHaveValue('串联第二条投票内容');
    await expect(page.getByTestId('composer-poll-option-0')).toHaveValue(
      '次帖选项甲',
    );
    await expect(page.getByTestId('composer-poll-option-1')).toHaveValue(
      '次帖选项乙',
    );
    await expect(
      page.getByTestId('composer-poll-multiple-toggle'),
    ).toHaveAttribute('aria-checked', 'true');

    await page.getByRole('button', { name: '切换到第 3 条串联' }).click();
    await expect(page.getByTestId('composer-cw-input')).toHaveValue(
      '第三条内容警告',
    );
    await expect(page.getByTestId('composer-sensitive-checkbox')).toBeChecked();

    // 3. Reload page and verify all 3 posts and visibility are restored intact
    await page.reload();
    await openPublishSettings(page);
    await expect(page.getByTestId('composer-visibility-select')).toHaveValue(
      'followers',
    );
    await closePublishSettings(page);
    await expect(page.getByTestId('composer-cw-input')).toHaveValue(
      '第三条内容警告',
    );
    await expect(page.getByTestId('composer-sensitive-checkbox')).toBeChecked();

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/draft-thread-visibility-restored.png',
        fullPage: false,
      });
    }

    await page.getByRole('button', { name: '切换到第 2 条串联' }).click();
    await expect(inlineTextarea).toHaveValue('串联第二条投票内容');
    await expect(page.getByTestId('composer-poll-option-0')).toHaveValue(
      '次帖选项甲',
    );
    await expect(page.getByTestId('composer-poll-option-1')).toHaveValue(
      '次帖选项乙',
    );
    await expect(
      page.getByTestId('composer-poll-multiple-toggle'),
    ).toHaveAttribute('aria-checked', 'true');

    await page.getByRole('button', { name: '切换到第 1 条串联' }).click();
    await expect(inlineTextarea).toHaveValue('串联主帖仅关注者可见');
  });

  test('Default visibility preference is preserved after publish and manual clear', async ({
    page,
  }) => {
    const user = await loginUser(
      page.request,
      makeEmail('draft-default-vis'),
      '默认仅关注者作者',
    );
    await page.goto('/');

    // Configure user default post visibility to 'followers'
    await page.evaluate((uid) => {
      window.localStorage.setItem(
        `atd_default_post_visibility:${uid}`,
        'followers',
      );
    }, user.id);
    await page.reload();

    const inlineTextarea = await openInlineComposer(page);
    await openPublishSettings(page);
    const visibilitySelect = page.getByTestId('composer-visibility-select');
    await expect(visibilitySelect).toHaveValue('followers');
    await closePublishSettings(page);

    // Publish a post -> form resets but visibility remains 'followers'
    const postText = `默认仅关注者发帖后重置验证 ${Date.now()}`;
    await inlineTextarea.fill(postText);
    const inlineForm = page.locator('form[data-testid="post-composer-form"]');
    await inlineForm.getByRole('button', { name: '发布', exact: true }).click();
    await expect(inlineTextarea).toHaveValue('');
    await openPublishSettings(page);
    await expect(visibilitySelect).toHaveValue('followers');

    // Type draft, switch to unlisted, reload to restore, then clear draft -> visibility returns to user default 'followers'
    await visibilitySelect.selectOption('unlisted');
    await closePublishSettings(page);
    await inlineTextarea.fill('准备清空的草稿');
    await expect(page.getByTestId('composer-drafts-toggle-btn')).toBeVisible();
    await page.reload();
    await openPublishSettings(page);
    await expect(visibilitySelect).toHaveValue('unlisted');
    await closePublishSettings(page);
    await expect(page.getByTestId('composer-clear-draft-btn')).toBeVisible();
    await page.getByTestId('composer-clear-draft-btn').click();
    await expect(inlineTextarea).toHaveValue('');
    await openPublishSettings(page);
    await expect(visibilitySelect).toHaveValue('followers');
    await closePublishSettings(page);
  });

  test('ComposeDialog close guard reports quotePolicy and visibility when storage is blocked', async ({
    page,
  }) => {
    await loginUser(
      page.request,
      makeEmail('draft-guard-quote-vis'),
      '引用与可见范围拦截用户',
    );

    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('Storage disabled', 'SecurityError');
        },
      });
    });

    await page.goto('/');
    await openInlineComposer(page);
    await page.getByRole('button', { name: '发布动态' }).first().click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await openPublishSettings(dialog);
    await dialog
      .getByTestId('composer-visibility-select')
      .selectOption('followers');
    await dialog
      .getByTestId('composer-quote-policy-select')
      .selectOption('nobody');
    await closePublishSettings(dialog);

    await page.keyboard.press('Escape');
    const confirmDialog = page.getByTestId('compose-discard-media-dialog');
    await expect(confirmDialog).toBeVisible();
    await expect(confirmDialog).toContainText('可见范围设置');
    await expect(confirmDialog).toContainText('引用权限设置');

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/close-guard-quote-visibility.png',
        fullPage: false,
      });
    }

    await confirmDialog.getByRole('button', { name: '放弃内容并关闭' }).click();
    await expect(dialog).toBeHidden();
  });
});
