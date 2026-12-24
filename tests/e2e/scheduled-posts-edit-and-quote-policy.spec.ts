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

async function uploadTinyPng(
  request: APIRequestContext,
  filename: string,
): Promise<string> {
  const res = await request.post('/api/uploads', {
    multipart: {
      file: {
        name: filename,
        mimeType: 'image/png',
        buffer: Buffer.from(TINY_PNG_BASE64, 'base64'),
      },
    },
  });
  expect(res.status()).toBe(201);
  const json = (await res.json()) as { url: string };
  expect(json.url).toMatch(/^\/api\/uploads\//);
  return json.url;
}

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

test.describe('Scheduled posts edit restoration & quotePolicy E2E', () => {
  test('edits pending scheduled post preserving images, quoted post, and quotePolicy through publish', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });

    const tag = `SchedEdit${Date.now().toString().slice(-5)}`;
    await loginUser(page.request, makeEmail('sched-edit'), `${tag}_Author`);

    // Create a quotable target post
    const targetContent = `被定时引用的原动态 ${tag}`;
    const targetRes = await page.request.post('/api/posts', {
      data: { content: targetContent, quotePolicy: 'everyone' },
    });
    expect(targetRes.status()).toBe(201);
    const targetJson = (await targetRes.json()) as { post: { id: string } };
    const targetPostId = targetJson.post.id;

    // Upload two images
    const imgUrl1 = await uploadTinyPng(page.request, 'sched-img-1.png');
    const imgUrl2 = await uploadTinyPng(page.request, 'sched-img-2.png');

    // Create a pending scheduled post with images, quotedPostId, and quotePolicy = 'followers'
    const futureIso = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const initialContent = `待编辑的定时动态 ${tag}`;
    const createSchedRes = await page.request.post('/api/scheduled-posts', {
      data: {
        content: initialContent,
        images: [
          { url: imgUrl1, alt: '配图一' },
          { url: imgUrl2, alt: '配图二' },
        ],
        quotedPostId: targetPostId,
        quotePolicy: 'followers',
        scheduledAt: futureIso,
      },
    });
    expect(createSchedRes.status()).toBe(201);
    const createSchedJson = (await createSchedRes.json()) as {
      scheduledPost: { id: string; quotePolicy: string };
    };
    expect(createSchedJson.scheduledPost.quotePolicy).toBe('followers');
    const scheduledId = createSchedJson.scheduledPost.id;

    // Track any unexpected /api/uploads calls during edit/save
    let uploadCallsDuringEdit = 0;
    page.on('request', (req) => {
      if (req.url().includes('/api/uploads') && req.method() === 'POST') {
        uploadCallsDuringEdit += 1;
      }
    });

    await page.goto('/');
    await openInlineComposer(page);
    const queueBtn = page.getByTestId('composer-scheduled-queue-button');
    await expect(queueBtn).toBeVisible();
    await queueBtn.click();

    const dialog = page.getByTestId('scheduled-posts-dialog');
    await expect(dialog).toBeVisible();

    const card = dialog.locator(
      `[data-testid="scheduled-post-card"][data-scheduled-id="${scheduledId}"]`,
    );
    await expect(card).toBeVisible();

    // Pending card exposes all 4 actions: 编辑、改期、立即发布、取消预约
    await expect(card.getByTestId('scheduled-edit-btn')).toBeVisible();
    await expect(card.getByTestId('scheduled-reschedule-btn')).toBeVisible();
    await expect(card.getByTestId('scheduled-publish-now-btn')).toBeVisible();
    await expect(card.getByTestId('scheduled-cancel-btn')).toBeVisible();

    if (shouldCapture) {
      await dialog.screenshot({
        path: '/tmp/scheduled-posts-dialog-pending-edit.png',
      });
    }

    // Click 编辑 on pending card
    await card.getByTestId('scheduled-edit-btn').click();
    await expect(dialog).toBeHidden();

    // Verify PostComposer restored content, 2 images, quoted post preview, and quotePolicy
    const composerForm = page
      .locator('form')
      .filter({ has: page.getByTestId('composer-quote-policy-select') })
      .first();
    const composerTextarea = composerForm.locator('textarea').first();
    await expect(composerTextarea).toHaveValue(initialContent);

    const quotePolicySelect = composerForm.getByTestId(
      'composer-quote-policy-select',
    );
    await expect(quotePolicySelect).toHaveValue('followers');

    const quotedPreview = composerForm.getByTestId(
      'composer-quoted-post-preview',
    );
    await expect(quotedPreview).toBeVisible();
    await expect(quotedPreview).toContainText(targetContent);

    // Both restored images are rendered in the composer preview queue
    const restoredImgs = composerForm.locator(
      `img[src="${imgUrl1}"], img[src="${imgUrl2}"]`,
    );
    await expect(restoredImgs).toHaveCount(2);

    if (shouldCapture) {
      await composerForm.screenshot({
        path: '/tmp/scheduled-post-composer-restored.png',
      });
    }

    // Update text and quotePolicy to 'nobody', then save
    const updatedContent = `已更新的定时动态 ${tag}`;
    await composerTextarea.fill(updatedContent);
    await quotePolicySelect.selectOption('nobody');
    await expect(quotePolicySelect).toHaveValue('nobody');

    const [patchRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes(`/api/scheduled-posts/${scheduledId}`) &&
          res.request().method() === 'PATCH',
      ),
      composerForm.locator('button[type="submit"]').first().click(),
    ]);
    expect(patchRes.status()).toBe(200);
    const patchJson = (await patchRes.json()) as {
      scheduledPost: {
        content: string;
        quotePolicy: string;
        quotedPostId: string | null;
        images: Array<{ url: string; alt: string }>;
      };
    };
    expect(patchJson.scheduledPost.content).toBe(updatedContent);
    expect(patchJson.scheduledPost.quotePolicy).toBe('nobody');
    expect(patchJson.scheduledPost.quotedPostId).toBe(targetPostId);
    expect(patchJson.scheduledPost.images.map((i) => i.url)).toEqual([
      imgUrl1,
      imgUrl2,
    ]);
    expect(uploadCallsDuringEdit).toBe(0);

    // Open queue dialog again and click 立即发布
    await queueBtn.click();
    await expect(dialog).toBeVisible();
    const updatedCard = dialog.locator(
      `[data-testid="scheduled-post-card"][data-scheduled-id="${scheduledId}"]`,
    );
    await expect(updatedCard).toContainText(updatedContent);

    const [pubNowRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res
            .url()
            .includes(`/api/scheduled-posts/${scheduledId}/publish-now`) &&
          res.request().method() === 'POST',
      ),
      updatedCard.getByTestId('scheduled-publish-now-btn').click(),
    ]);
    expect(pubNowRes.status()).toBe(200);
    const pubNowJson = (await pubNowRes.json()) as {
      ok: boolean;
      postId: string;
    };
    expect(pubNowJson.ok).toBe(true);
    expect(pubNowJson.postId).toBeTruthy();

    // Verify published post retains quotePolicy = 'nobody', both images, and quotedPost
    const postRes = await page.request.get(`/api/posts/${pubNowJson.postId}`);
    expect(postRes.status()).toBe(200);
    const postJson = (await postRes.json()) as {
      post: {
        content: string;
        quotePolicy: string;
        images: Array<{ url: string }>;
        quotedPost: { id: string } | null;
      };
    };
    expect(postJson.post.content).toBe(updatedContent);
    expect(postJson.post.quotePolicy).toBe('nobody');
    expect(postJson.post.images.map((i) => i.url)).toEqual([imgUrl1, imgUrl2]);
    expect(postJson.post.quotedPost?.id).toBe(targetPostId);

    expect(pageErrors).toEqual([]);
  });
});
