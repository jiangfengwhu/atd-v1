import { type APIRequestContext, expect, test } from '@playwright/test';

// Minimal valid 1x1 PNG (blue pixel) and 1x1 PNG (green pixel)
const SAMPLE_PNG_BLUE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==',
  'base64',
);
const SAMPLE_PNG_GREEN = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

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

test.describe('Comment and reply multi-image attachments and require_alt_text', () => {
  test('supports multi-image comments with alt text, image-only replies, and require_alt_text blocking', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await loginUser(page.request, makeEmail('comment-img'), '图文评论测试员');

    const createPostRes = await page.request.post('/api/posts', {
      data: {
        content:
          '这是一条用于测试评论与二级回复多图及无障碍替代文本的帖子 #测试',
      },
    });
    expect(createPostRes.status()).toBe(201);
    const { post } = (await createPostRes.json()) as { post: { id: string } };

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/posts/${post.id}`);

    const commentTextarea = page.getByTestId('comment-mention-textarea');
    await expect(commentTextarea).toBeVisible();

    // 1. Upload 2 images in CommentComposer and set alt text on first image
    const commentFileInput = page.getByTestId('comment-image-file-input');
    await commentFileInput.setInputFiles([
      {
        name: 'screenshot-1.png',
        mimeType: 'image/png',
        buffer: SAMPLE_PNG_BLUE,
      },
      {
        name: 'screenshot-2.png',
        mimeType: 'image/png',
        buffer: SAMPLE_PNG_GREEN,
      },
    ]);

    // Wait for both images to finish uploading
    await expect(page.getByTestId('comment-image-alt-btn-0')).toBeVisible();
    await expect(page.getByTestId('comment-image-alt-btn-1')).toBeVisible();
    await expect(page.getByTestId('comment-image-upload-btn')).toContainText(
      '图片 (2/4)',
    );

    // Edit alt text for image 1
    await page.getByTestId('comment-image-alt-btn-0').click();
    const altTextarea = page.getByTestId('comment-alt-textarea');
    await expect(altTextarea).toBeVisible();
    await altTextarea.fill('对比截图一：浅色模式');
    await page.getByTestId('comment-alt-done-btn').click();

    await commentTextarea.fill('附上两张对比截图供参考');
    await commentTextarea
      .locator('xpath=ancestor::form[1]')
      .getByRole('button', { name: '发送' })
      .click();

    // Verify rendered comment with PostImagesGrid and ALT badge
    const commentGrid = page
      .locator('[data-testid^="comment-images-"]')
      .first();
    await expect(commentGrid).toBeVisible();
    await expect(
      commentGrid.locator('[data-testid="post-images-grid"]'),
    ).toHaveAttribute('data-image-count', '2');
    await expect(commentGrid.locator('img').first()).toHaveAttribute(
      'alt',
      '对比截图一：浅色模式',
    );

    // 2. Open InlineReplyComposer and submit an image-only reply (empty text)
    await page
      .locator('li')
      .filter({ hasText: '附上两张对比截图供参考' })
      .getByRole('button', { name: '回复' })
      .first()
      .click();

    const replyFileInput = page.getByTestId('reply-image-file-input');
    await expect(replyFileInput).toBeAttached();
    await replyFileInput.setInputFiles({
      name: 'reply-diagram.png',
      mimeType: 'image/png',
      buffer: SAMPLE_PNG_BLUE,
    });
    await expect(page.getByTestId('reply-image-alt-btn-0')).toBeVisible();

    // Submit reply with empty text (image-only)
    const replySendBtn = page
      .getByTestId('reply-mention-textarea')
      .locator('xpath=ancestor::form[1]')
      .getByRole('button', { name: '发送' });
    await expect(replySendBtn).toBeEnabled();
    await replySendBtn.click();

    const replyGrid = page.locator('[data-testid^="reply-images-"]').first();
    await expect(replyGrid).toBeVisible();
    await expect(
      replyGrid.locator('[data-testid="post-images-grid"]'),
    ).toHaveAttribute('data-image-count', '1');
    await expect
      .poll(async () =>
        replyGrid
          .locator('img')
          .first()
          .evaluate(
            (el: HTMLImageElement) => el.complete && el.naturalWidth > 0,
          ),
      )
      .toBe(true);

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/comment-reply-images-rendered.png',
        fullPage: false,
      });
    }

    // 3. Enable require_alt_text and verify frontend blocks submission without alt
    const prefRes = await page.request.put('/api/users/me/accessibility', {
      data: { requireAltText: true },
    });
    expect(prefRes.status()).toBe(200);

    await page.reload();
    await expect(page.getByTestId('comment-mention-textarea')).toBeVisible();

    // Verify persistence after reload
    await expect(
      page.locator('[data-testid^="comment-images-"]').first(),
    ).toBeVisible();
    await expect(
      page.locator('[data-testid^="reply-images-"]').first(),
    ).toBeVisible();

    await page.getByTestId('comment-image-file-input').setInputFiles([
      {
        name: 'needs-alt-1.png',
        mimeType: 'image/png',
        buffer: SAMPLE_PNG_GREEN,
      },
      {
        name: 'needs-alt-2.png',
        mimeType: 'image/png',
        buffer: SAMPLE_PNG_BLUE,
      },
    ]);
    await expect(page.getByTestId('comment-image-alt-btn-0')).toBeVisible();
    await expect(page.getByTestId('comment-image-alt-btn-1')).toBeVisible();

    const commentForm = page
      .getByTestId('comment-mention-textarea')
      .locator('xpath=ancestor::form[1]');

    // Try sending without alt text -> should be blocked, auto-open & auto-focus alt editor with a SINGLE role="alert"
    await commentForm.getByRole('button', { name: '发送' }).click();

    await expect(page.getByTestId('comment-alt-textarea')).toBeVisible();
    await expect(page.getByTestId('comment-alt-textarea')).toBeFocused();
    await expect(page.getByTestId('comment-alt-editor-error')).toBeVisible();
    await expect(page.getByTestId('comment-image-error')).toHaveCount(0);
    await expect(commentForm.getByRole('alert')).toHaveCount(1);

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/comment-require-alt-blocked.png',
        fullPage: false,
      });
    }

    // Closing Alt editor without filling alt should keep a single outer role="alert"
    await page.getByTestId('comment-alt-done-btn').click();
    await expect(page.getByTestId('comment-alt-textarea')).toHaveCount(0);
    await expect(page.getByTestId('comment-image-error')).toBeVisible();
    await expect(commentForm.getByRole('alert')).toHaveCount(1);

    // Removing the first image should NOT clear the missing-alt error because the second image still lacks alt
    await page.getByTestId('comment-image-remove-btn-0').click();
    await expect(page.getByTestId('comment-image-alt-btn-0')).toBeVisible();
    await expect(page.getByTestId('comment-image-alt-btn-1')).toHaveCount(0);
    await expect(page.getByTestId('comment-image-error')).toBeVisible();
    await expect(commentForm.getByRole('alert')).toHaveCount(1);

    expect(pageErrors).toEqual([]);
  });
});
