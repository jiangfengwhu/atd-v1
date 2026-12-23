import { type APIRequestContext, expect, test } from '@playwright/test';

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
    const inlineTextarea = page.locator('#inline-post-content');
    await expect(inlineTextarea).toBeVisible();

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
    await inlineForm.getByRole('button', { name: '发布' }).click();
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

    // Clicking empty-state "发布第一条动态" opens ComposeDialog prefilled with `#<uniqueTag> `
    await page.getByRole('button', { name: '发布第一条动态' }).click();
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
    const inlineTextarea = page.locator('#inline-post-content');
    await expect(inlineTextarea).toBeVisible();

    const postText = `无痕禁用存储环境发帖验证 ${Date.now()}`;
    await inlineTextarea.fill(postText);
    const inlineForm = page.locator('form[data-testid="post-composer-form"]');
    await inlineForm.getByRole('button', { name: '发布' }).click();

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
    const inlineTextarea = page.locator('#inline-post-content');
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
    await expect(inlineTextarea).toHaveValue('');
    await expect(page.getByTestId('composer-draft-banner')).toBeHidden();
  });
});
