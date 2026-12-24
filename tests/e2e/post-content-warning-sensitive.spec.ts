import { type APIRequestContext, expect, test } from '@playwright/test';
import { openInlineComposer } from './helpers/composer';

function createSolidPng(r: number, g: number, b: number): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  function crc32(buf: Buffer): number {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) {
      c ^= buf[i];
      for (let k = 0; k < 8; k += 1) {
        c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
      }
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function chunk(type: string, data: Buffer): Buffer {
    const typeBuf = Buffer.from(type, 'ascii');
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.from([0x00, r, g, b]);
  let s1 = 1;
  let s2 = 0;
  for (const byte of raw) {
    s1 = (s1 + byte) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  const adler = Buffer.alloc(4);
  adler.writeUInt32BE(((s2 << 16) | s1) >>> 0, 0);

  const zlibStream = Buffer.concat([
    Buffer.from([0x78, 0x01]),
    Buffer.from([0x01, 0x04, 0x00, 0xfb, 0xff]),
    raw,
    adler,
  ]);

  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlibStream),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const PNG_SAMPLE = createSolidPng(245, 158, 11);

function makeEmail(tag: string) {
  return `cw-e2e-${tag}-${Date.now()}-${Math.floor(Math.random() * 10000)}@example.com`;
}

async function loginUser(
  request: APIRequestContext,
  email: string,
  nickname: string,
) {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendBody = await sendRes.json();
  expect(sendBody.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendBody.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  return verifyRes.json();
}

async function uploadPng(
  request: APIRequestContext,
  name: string,
  buffer: Buffer,
): Promise<string> {
  const res = await request.post('/api/uploads', {
    multipart: {
      file: {
        name,
        mimeType: 'image/png',
        buffer,
      },
    },
  });
  expect(res.status()).toBe(201);
  const body = await res.json();
  return body.url as string;
}

test.describe
  .serial('帖子内容警告折叠与敏感图模糊遮罩 E2E 验收', () => {
    test('1. POST / PATCH / GET 接口校验与持久化 contentWarning 与 isSensitive', async ({
      request,
    }) => {
      await loginUser(request, makeEmail('api'), '内容警告接口测试');
      const imageUrl = await uploadPng(request, 'cw-api.png', PNG_SAMPLE);

      // 400 when contentWarning > 100 chars
      const tooLongRes = await request.post('/api/posts', {
        data: {
          content: '超长警告测试正文',
          contentWarning: '剧'.repeat(101),
        },
      });
      expect(tooLongRes.status()).toBe(400);
      const tooLongBody = await tooLongRes.json();
      expect(tooLongBody.error).toContain('100');

      // 201 when valid contentWarning (trimmed) and isSensitive: true
      const createRes = await request.post('/api/posts', {
        data: {
          content: '这是剧透正文内容',
          images: [{ url: imageUrl, alt: '剧透截图' }],
          imageUrl,
          contentWarning: '  电影大结局剧透  ',
          isSensitive: true,
        },
      });
      expect(createRes.status()).toBe(201);
      const created = await createRes.json();
      expect(created.post.contentWarning).toBe('电影大结局剧透');
      expect(created.post.isSensitive).toBe(true);

      const postId = created.post.id as string;

      // GET /api/posts/:id returns persisted fields
      const detailRes = await request.get(`/api/posts/${postId}`);
      expect(detailRes.status()).toBe(200);
      const detailBody = await detailRes.json();
      expect(detailBody.post.contentWarning).toBe('电影大结局剧透');
      expect(detailBody.post.isSensitive).toBe(true);

      // Quote the CW post and verify quotedPost carries contentWarning & isSensitive
      const quoteRes = await request.post('/api/posts', {
        data: {
          content: '引用一条带内容警告的动态',
          quotedPostId: postId,
        },
      });
      expect(quoteRes.status()).toBe(201);
      const quoteBody = await quoteRes.json();
      expect(quoteBody.post.quotedPost.contentWarning).toBe('电影大结局剧透');
      expect(quoteBody.post.quotedPost.isSensitive).toBe(true);

      // PATCH rejects > 100 chars
      const badPatchRes = await request.patch(`/api/posts/${postId}`, {
        data: {
          content: '这是剧透正文内容',
          contentWarning: '警'.repeat(101),
        },
      });
      expect(badPatchRes.status()).toBe(400);

      // PATCH updates and then clears contentWarning & isSensitive
      const updatePatchRes = await request.patch(`/api/posts/${postId}`, {
        data: {
          content: '这是剧透正文内容',
          contentWarning: '更新后的剧透提示',
          isSensitive: false,
        },
      });
      expect(updatePatchRes.status()).toBe(200);
      const updatedBody = await updatePatchRes.json();
      expect(updatedBody.post.contentWarning).toBe('更新后的剧透提示');
      expect(updatedBody.post.isSensitive).toBe(false);

      const clearPatchRes = await request.patch(`/api/posts/${postId}`, {
        data: {
          content: '这是剧透正文内容',
          contentWarning: '',
          isSensitive: false,
        },
      });
      expect(clearPatchRes.status()).toBe(200);
      const clearedBody = await clearPatchRes.json();
      expect(clearedBody.post.contentWarning).toBe('');
      expect(clearedBody.post.isSensitive).toBe(false);
    });

    test('2. 发帖器自动勾选敏感图、信息流折叠展开、敏感图遮罩与详情页编辑', async ({
      page,
    }) => {
      const email = makeEmail('ui');
      await loginUser(page.request, email, '前端交互测试员');

      const uniqueSuffix = Date.now().toString(36);
      const cwText = `电影剧透提示-${uniqueSuffix}`;
      const cwBodyText = `隐藏的剧透正文内容-${uniqueSuffix}`;

      // Pre-create a sensitive-only post (no CW) and a quote of a CW post via API
      const uploadedUrl = await uploadPng(page.request, 'sens.png', PNG_SAMPLE);
      const sensitiveOnlyBody = `仅敏感图无警告正文-${uniqueSuffix}`;
      const sensPostRes = await page.request.post('/api/posts', {
        data: {
          content: sensitiveOnlyBody,
          images: [{ url: uploadedUrl, alt: '敏感图说明' }],
          imageUrl: uploadedUrl,
          isSensitive: true,
        },
      });
      expect(sensPostRes.status()).toBe(201);

      await page.goto('/');
      await openInlineComposer(page);
      await expect(page.getByTestId('post-composer-form')).toBeVisible();

      // Toggle CW in composer
      const cwToggle = page.getByTestId('composer-cw-toggle-button');
      await expect(cwToggle).toHaveAttribute('aria-pressed', 'false');
      await cwToggle.click();
      await expect(cwToggle).toHaveAttribute('aria-pressed', 'true');

      const cwInput = page.getByTestId('composer-cw-input');
      await expect(cwInput).toBeVisible();
      await cwInput.fill(cwText);

      // Upload image in composer -> sensitive checkbox should appear & auto-check
      const fileInput = page
        .getByTestId('post-composer-form')
        .locator('input[type="file"]');
      await fileInput.setInputFiles({
        name: 'spoiler.png',
        mimeType: 'image/png',
        buffer: PNG_SAMPLE,
      });

      const sensitiveCheckbox = page.getByTestId('composer-sensitive-checkbox');
      await expect(sensitiveCheckbox).toBeVisible();
      await expect(sensitiveCheckbox).toBeChecked();

      // User can manually uncheck and typing more CW text won't override manual choice
      await sensitiveCheckbox.uncheck();
      await expect(sensitiveCheckbox).not.toBeChecked();
      await cwInput.fill(`${cwText}!`);
      await expect(sensitiveCheckbox).not.toBeChecked();
      // Re-check for submission
      await sensitiveCheckbox.check();
      await expect(sensitiveCheckbox).toBeChecked();
      await cwInput.fill(cwText);

      // Fill main body and submit
      await page
        .getByTestId('post-composer-form')
        .locator('textarea')
        .fill(cwBodyText);
      await page
        .getByTestId('post-composer-form')
        .locator('button[type="submit"]')
        .click();

      // New post appears at top of feed in collapsed state
      const cwCard = page
        .locator('article')
        .filter({ hasText: cwText })
        .first();
      await expect(cwCard).toBeVisible();
      await expect(cwCard.getByTestId('content-warning-banner')).toBeVisible();
      await expect(cwCard.getByText(cwBodyText)).toHaveCount(0);
      await expect(cwCard.getByTestId('post-images-grid')).toHaveCount(0);

      // Clicking "显示内容" expands in-place WITHOUT navigating away from /
      const toggleBtn = cwCard.getByTestId('content-warning-toggle');
      await expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      await toggleBtn.click();
      expect(new URL(page.url()).pathname).toBe('/');
      await expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
      await expect(cwCard.getByText(cwBodyText)).toBeVisible();

      // Image is still blurred behind sensitive overlay
      await expect(cwCard.getByTestId('sensitive-media-overlay')).toBeVisible();
      const revealBtn = cwCard.getByTestId('sensitive-media-reveal-btn');
      await expect(revealBtn).toHaveAttribute('aria-expanded', 'false');

      // Click reveal button -> unblurs without navigating, shows re-hide button
      await revealBtn.click();
      expect(new URL(page.url()).pathname).toBe('/');
      await expect(cwCard.getByTestId('sensitive-media-overlay')).toHaveCount(
        0,
      );
      const hideBtn = cwCard.getByTestId('sensitive-media-hide-btn');
      await expect(hideBtn).toBeVisible();
      await expect(hideBtn).toHaveAttribute('aria-expanded', 'true');

      // Click image to verify lightbox opens cleanly after reveal
      await cwCard.getByTestId('post-image-lightbox-trigger').click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);

      // Click "重新隐藏" -> overlay returns
      await hideBtn.click();
      await expect(cwCard.getByTestId('sensitive-media-overlay')).toBeVisible();

      // Click "隐藏内容" -> body and image collapse again
      await toggleBtn.click();
      await expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      await expect(cwCard.getByText(cwBodyText)).toHaveCount(0);

      // Verify sensitive-only post (no CW): body visible immediately, image blurred
      const sensCard = page
        .locator('article')
        .filter({ hasText: sensitiveOnlyBody })
        .first();
      await expect(sensCard).toBeVisible();
      await expect(sensCard.getByTestId('content-warning-banner')).toHaveCount(
        0,
      );
      await expect(sensCard.getByText(sensitiveOnlyBody)).toBeVisible();
      await expect(
        sensCard.getByTestId('sensitive-media-overlay'),
      ).toBeVisible();

      // Open CW post detail page by clicking on card body area
      await cwCard.click();
      await page.waitForURL(/\/posts\//);
      const detailView = page.getByTestId('post-detail-view');
      await expect(detailView).toBeVisible();
      await expect(
        detailView.getByTestId('content-warning-banner'),
      ).toBeVisible();
      await expect(detailView.getByText(cwBodyText)).toHaveCount(0);

      // Expand CW on detail page
      await detailView.getByTestId('content-warning-toggle').click();
      await expect(
        detailView.locator('p').filter({ hasText: cwBodyText }),
      ).toBeVisible();
      await expect(
        detailView.getByTestId('sensitive-media-overlay'),
      ).toBeVisible();

      // Edit post to clear CW and uncheck sensitive
      await detailView.getByTestId('edit-post-button').click();
      const editCwInput = detailView.getByTestId('edit-post-cw-input');
      const editSensCheckbox = detailView.getByTestId(
        'edit-post-sensitive-checkbox',
      );
      await expect(editCwInput).toHaveValue(cwText);
      await expect(editSensCheckbox).toBeChecked();

      await editCwInput.fill('');
      await editSensCheckbox.uncheck();
      await detailView.getByTestId('save-post-edit-btn').click();

      // After saving, CW banner and sensitive blur overlay are both gone
      await expect(
        detailView.getByTestId('content-warning-banner'),
      ).toHaveCount(0);
      await expect(
        detailView.locator('p').filter({ hasText: cwBodyText }),
      ).toBeVisible();
      await expect(
        detailView.getByTestId('sensitive-media-overlay'),
      ).toHaveCount(0);
    });

    test('3. 引用含内容警告的帖子时以提示语替代正文并隐藏缩略图', async ({
      page,
    }) => {
      const email = makeEmail('quote');
      await loginUser(page.request, email, '引用卡片测试员');
      const uploadedUrl = await uploadPng(page.request, 'q-cw.png', PNG_SAMPLE);

      const uniqueSuffix = Date.now().toString(36);
      const origCw = `引用剧透提示-${uniqueSuffix}`;
      const origBody = `绝对不能在引用卡片明文展示的正文-${uniqueSuffix}`;
      const quoteBody = `转发评论这条剧透-${uniqueSuffix}`;

      const origRes = await page.request.post('/api/posts', {
        data: {
          content: origBody,
          images: [{ url: uploadedUrl, alt: '剧透图' }],
          imageUrl: uploadedUrl,
          contentWarning: origCw,
          isSensitive: true,
        },
      });
      expect(origRes.status()).toBe(201);
      const origPost = (await origRes.json()).post;

      const quoteRes = await page.request.post('/api/posts', {
        data: {
          content: quoteBody,
          quotedPostId: origPost.id,
        },
      });
      expect(quoteRes.status()).toBe(201);

      await page.goto('/');
      const quoteCard = page
        .locator('article')
        .filter({ hasText: quoteBody })
        .first();
      await expect(quoteCard).toBeVisible();

      const quotedBox = quoteCard.getByTestId('quoted-post-card');
      await expect(quotedBox).toBeVisible();
      await expect(quotedBox.getByTestId('quoted-post-cw')).toContainText(
        origCw,
      );
      await expect(quotedBox.getByText(origBody)).toHaveCount(0);
      await expect(quotedBox.locator('img')).toHaveCount(0);
    });
  });
