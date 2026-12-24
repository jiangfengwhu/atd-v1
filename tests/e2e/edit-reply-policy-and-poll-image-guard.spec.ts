import { type APIRequestContext, expect, test } from '@playwright/test';
import { openInlineComposer } from './helpers/composer';

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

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
  const sendJson = (await sendRes.json()) as { devCode?: string };
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = (await verifyRes.json()) as {
    ok: boolean;
    user: { id: string; email: string; nickname: string };
  };
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

test.describe('Edit reply policy & poll/image mutual exclusion guards', () => {
  test('author edits reply policy without creating edit history and blocks visitor comments', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 860 });
    const visitorCtx = await browser.newContext({
      viewport: { width: 1280, height: 860 },
    });

    try {
      const tag = `Erp${Date.now().toString().slice(-5)}`;
      await loginUser(page.request, makeEmail('erp-author'), `${tag}_Author`);
      await loginUser(
        visitorCtx.request,
        makeEmail('erp-visitor'),
        `${tag}_Visitor`,
      );

      // Create post with default everyone policy
      const content = `编辑评论权限 E2E 测试 ${tag}`;
      const createRes = await page.request.post('/api/posts', {
        data: { content, replyPolicy: 'everyone' },
      });
      expect(createRes.status()).toBe(201);
      const createJson = (await createRes.json()) as {
        post: { id: string };
      };
      const postId = createJson.post.id;

      // Author opens post detail and starts inline edit
      await page.goto(`/posts/${postId}`);
      await expect(page.getByTestId('post-detail-view')).toBeVisible();

      await page
        .getByTestId('post-detail-view')
        .getByTestId('edit-post-button')
        .click();

      const editForm = page.getByTestId('inline-post-edit-form');
      await expect(editForm).toBeVisible();

      const policySelect = editForm.getByTestId('edit-reply-policy-select');
      await expect(policySelect).toBeVisible();
      await expect(policySelect).toHaveValue('everyone');

      await policySelect.selectOption('none');
      await expect(policySelect).toHaveValue('none');

      if (shouldCapture) {
        await editForm.screenshot({
          path: '/tmp/edit-reply-policy-form.png',
        });
      }

      const [patchRes] = await Promise.all([
        page.waitForResponse(
          (res) =>
            res.url().includes(`/api/posts/${postId}`) &&
            res.request().method() === 'PATCH',
        ),
        editForm.getByTestId('save-post-edit-btn').click(),
      ]);
      expect(patchRes.status()).toBe(200);
      const patchJson = (await patchRes.json()) as {
        post: { replyPolicy: string; editedAt: string | null };
      };
      expect(patchJson.post.replyPolicy).toBe('none');
      expect(patchJson.post.editedAt).toBeNull();

      // Badge updates immediately without reload
      await expect(
        page
          .getByTestId('post-detail-view')
          .getByTestId('detail-reply-policy-badge'),
      ).toContainText('已关闭评论');

      // Confirm zero edit history records were generated
      const historyRes = await page.request.get(`/api/posts/${postId}/history`);
      expect(historyRes.status()).toBe(200);
      const historyJson = (await historyRes.json()) as {
        editedAt: string | null;
        history: unknown[];
      };
      expect(historyJson.editedAt).toBeNull();
      expect(historyJson.history).toHaveLength(0);

      // Visitor opens post detail and cannot comment
      const visitorPage = await visitorCtx.newPage();
      visitorPage.on('pageerror', (err) => pageErrors.push(err.message));
      await visitorPage.goto(`/posts/${postId}`);
      await expect(
        visitorPage.getByTestId('reply-disabled-notice'),
      ).toContainText('作者已关闭评论');

      const visitorApiComment = await visitorCtx.request.post(
        `/api/posts/${postId}/comments`,
        {
          data: { content: '关闭评论后尝试强行提交' },
        },
      );
      expect(visitorApiComment.status()).toBe(403);
      expect(pageErrors).toEqual([]);
    } finally {
      await visitorCtx.close();
    }
  });

  test('editing a poll post hides image upload controls with guard notice and saves text cleanly', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    const uploadRequests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/uploads')) {
        uploadRequests.push(req.url());
      }
    });

    await page.setViewportSize({ width: 1280, height: 860 });
    const tag = `Pgd${Date.now().toString().slice(-5)}`;
    await loginUser(page.request, makeEmail('pgd-author'), `${tag}_Author`);

    // Create a poll post
    const pollRes = await page.request.post('/api/posts', {
      data: {
        content: `投票动态编辑护栏测试 ${tag}`,
        poll: {
          options: ['方案一', '方案二'],
          multiple: false,
          durationSeconds: 86400,
        },
      },
    });
    expect(pollRes.status()).toBe(201);
    const pollPostId = ((await pollRes.json()) as { post: { id: string } }).post
      .id;

    await page.goto(`/posts/${pollPostId}`);
    await expect(page.getByTestId('post-detail-view')).toBeVisible();

    await page
      .getByTestId('post-detail-view')
      .getByTestId('edit-post-button')
      .click();

    const editForm = page.getByTestId('inline-post-edit-form');
    await expect(editForm).toBeVisible();

    // Image upload and URL inputs must not be rendered
    await expect(editForm.getByTestId('edit-image-upload-btn')).toHaveCount(0);
    await expect(editForm.getByTestId('edit-post-image-input')).toHaveCount(0);
    await expect(editForm.getByTestId('edit-post-image-add-btn')).toHaveCount(
      0,
    );
    await expect(editForm.locator('input[type="file"]')).toHaveCount(0);

    // Clear mutual-exclusion notice is shown
    const guardNotice = editForm.getByTestId('edit-poll-image-guard');
    await expect(guardNotice).toBeVisible();
    await expect(guardNotice).toContainText('投票');
    await expect(guardNotice).toContainText('配图');

    if (shouldCapture) {
      await editForm.screenshot({
        path: '/tmp/edit-poll-image-guard.png',
      });
    }

    // Editing text succeeds cleanly
    const updatedContent = `投票动态编辑护栏测试 ${tag}（已修正文案）`;
    await editForm.getByTestId('edit-post-content-input').fill(updatedContent);

    const [patchRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes(`/api/posts/${pollPostId}`) &&
          res.request().method() === 'PATCH',
      ),
      editForm.getByTestId('save-post-edit-btn').click(),
    ]);
    expect(patchRes.status()).toBe(200);
    await expect(page.getByTestId('post-detail-view')).toContainText(
      updatedContent,
    );
    expect(uploadRequests).toHaveLength(0);
    expect(pageErrors).toEqual([]);
  });

  test('composer shows explicit mutual-exclusion notice and hides autoImageUrl preview when poll is toggled', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 860 });
    await page.route('https://example.com/auto-cover.png', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: Buffer.from(TINY_PNG_BASE64, 'base64'),
      });
    });

    const tag = `Cpg${Date.now().toString().slice(-5)}`;
    await loginUser(page.request, makeEmail('cpg-author'), `${tag}_Author`);
    await page.goto('/');

    const skipOnboarding = page.getByRole('button', { name: /跳过|稍后/ });
    if (await skipOnboarding.isVisible({ timeout: 2500 }).catch(() => false)) {
      await skipOnboarding.click();
    }

    await openInlineComposer(page);
    const composerForm = page.getByTestId('post-composer-form').first();
    await expect(composerForm).toBeVisible();

    // Enter text with an image URL -> autoImageUrl preview appears
    const postText = `带图片外链的投票测试 ${tag} https://example.com/auto-cover.png`;
    await composerForm.locator('textarea').fill(postText);
    await expect(composerForm.getByText('已识别图片外链')).toBeVisible();

    // Poll toggle button is enabled with explanatory title
    const pollToggleBtn = composerForm.getByTestId(
      'composer-poll-toggle-button',
    );
    await expect(pollToggleBtn).toBeEnabled();
    await expect(pollToggleBtn).toHaveAttribute('title', /互斥/);

    // Click add poll -> preview hides immediately and explicit notice appears
    await pollToggleBtn.click();
    await expect(composerForm.getByTestId('composer-poll-panel')).toBeVisible();
    await expect(composerForm.getByText('已识别图片外链')).toHaveCount(0);

    const notice = composerForm.getByTestId('composer-poll-auto-image-notice');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('互斥');

    if (shouldCapture) {
      await composerForm.screenshot({
        path: '/tmp/composer-poll-auto-image-guard.png',
      });
    }

    // Clicking restore button closes poll and restores auto-image preview
    await composerForm
      .getByTestId('composer-poll-restore-auto-image-btn')
      .click();
    await expect(composerForm.getByTestId('composer-poll-panel')).toHaveCount(
      0,
    );
    await expect(composerForm.getByText('已识别图片外链')).toBeVisible();

    // Re-enable poll, fill options, and submit -> post has poll and no images
    await pollToggleBtn.click();
    await expect(composerForm.getByTestId('composer-poll-panel')).toBeVisible();
    await composerForm.getByTestId('composer-poll-option-0').fill('保留投票');
    await composerForm.getByTestId('composer-poll-option-1').fill('保留图片');

    const [createRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().endsWith('/api/posts') && res.request().method() === 'POST',
      ),
      composerForm.locator('button[type="submit"]').click(),
    ]);
    expect(createRes.status()).toBe(201);
    const createdJson = (await createRes.json()) as {
      post: {
        id: string;
        imageUrl?: string;
        images?: unknown[];
        poll?: { id: string } | null;
      };
    };
    expect(createdJson.post.poll).toBeTruthy();
    expect(createdJson.post.imageUrl || '').toBe('');
    expect(createdJson.post.images ?? []).toHaveLength(0);
    expect(pageErrors).toEqual([]);
  });
});
