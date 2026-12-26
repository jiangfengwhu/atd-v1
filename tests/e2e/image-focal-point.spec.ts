import zlib from 'node:zlib';
import { expect, type Page, test } from '@playwright/test';
import { openInlineComposer } from './helpers/composer';

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/**
 * Generates a tall 240x480 PNG with 3 distinct horizontal bands (top coral,
 * middle slate, bottom teal) plus a bright top-left marker square so focal
 * point cropping is visually unambiguous in screenshots and assertions.
 */
function makeTallBandedPng(width = 240, height = 480): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < width; x += 1) {
      const idx = rowStart + 1 + x * 3;
      let r = 51;
      let g = 65;
      let b = 85;
      if (y < height / 3) {
        r = 244;
        g = 114;
        b = 82; // top coral band
        if (x >= 28 && x <= 108 && y >= 28 && y <= 108) {
          r = 255;
          g = 247;
          b = 214; // bright top-left focal target square
        }
      } else if (y >= (height * 2) / 3) {
        r = 20;
        g = 184;
        b = 166; // bottom teal band
      }
      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
    }
  }

  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

async function loginAs(page: Page, email: string, nickname: string) {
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
  const verifyJson = (await verifyRes.json()) as {
    ok: true;
    user: { id: string; nickname: string };
  };
  return verifyJson.user;
}

test.describe('Non-destructive image focal point E2E', () => {
  test('validates API bounds, sets focal point in composer, renders feed/quote/lightbox, edits without re-upload, and preserves scheduled post focus', async ({
    page,
  }) => {
    const suffix = Date.now().toString(36);
    await loginAs(page, `focal_${suffix}@example.com`, `焦点测试_${suffix}`);

    const pngBuffer = makeTallBandedPng();

    // 1. Verify API strictly rejects out-of-bounds / invalid focus coordinates
    const uploadRes = await page.request.post('/api/uploads', {
      multipart: {
        file: {
          name: 'tall-banner.png',
          mimeType: 'image/png',
          buffer: pngBuffer,
        },
      },
    });
    expect(uploadRes.status()).toBe(201);
    const { url: uploadedUrl } = (await uploadRes.json()) as { url: string };

    const invalidBoundsRes = await page.request.post('/api/posts', {
      data: {
        content: `无效焦点测试 ${suffix}`,
        images: [{ url: uploadedUrl, alt: '越界测试', focus: { x: 2, y: 0 } }],
      },
    });
    expect(invalidBoundsRes.status()).toBe(400);

    const invalidTypeRes = await page.request.post('/api/posts', {
      data: {
        content: `非法类型焦点测试 ${suffix}`,
        images: [{ url: uploadedUrl, alt: '类型测试', focus: 'center' }],
      },
    });
    expect(invalidTypeRes.status()).toBe(400);

    // 2. Verify scheduled post preserves focus through create -> list -> publish-now
    const futureIso = new Date(Date.now() + 20 * 60 * 1000).toISOString();
    const schedContent = `定时动态焦点保留测试 ${suffix}`;
    const createSchedRes = await page.request.post('/api/scheduled-posts', {
      data: {
        scheduledAt: futureIso,
        content: schedContent,
        images: [
          {
            url: uploadedUrl,
            alt: '定时配图',
            focus: { x: -0.6, y: 0.8 },
          },
        ],
      },
    });
    expect(createSchedRes.status()).toBe(201);
    const createdSched = (await createSchedRes.json()) as {
      scheduledPost: {
        id: string;
        images: Array<{
          url: string;
          alt: string;
          focus?: { x: number; y: number };
        }>;
      };
    };
    expect(createdSched.scheduledPost.images[0]?.focus).toEqual({
      x: -0.6,
      y: 0.8,
    });

    const pubNowRes = await page.request.post(
      `/api/scheduled-posts/${createdSched.scheduledPost.id}/publish-now`,
    );
    expect(pubNowRes.ok()).toBeTruthy();
    const pubNowJson = (await pubNowRes.json()) as { postId: string };
    const pubDetailRes = await page.request.get(
      `/api/posts/${pubNowJson.postId}`,
    );
    expect(pubDetailRes.ok()).toBeTruthy();
    const pubDetail = (await pubDetailRes.json()) as {
      post: { images: Array<{ focus?: { x: number; y: number } }> };
    };
    expect(pubDetail.post.images[0]?.focus).toEqual({ x: -0.6, y: 0.8 });

    // 3. Composer UI flow: upload image, set focal point via click + keyboard, publish
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const textarea = await openInlineComposer(page);

    const postContent = `焦点选择器发帖测试 ${suffix}`;
    await textarea.fill(postContent);

    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles({
      name: 'tall-portrait.png',
      mimeType: 'image/png',
      buffer: pngBuffer,
    });

    const focusBtn = page.getByTestId('composer-image-focus-btn-0');
    await expect(focusBtn).toBeVisible({ timeout: 15000 });
    await expect(focusBtn).not.toHaveAttribute('data-has-focus', 'true');
    await focusBtn.click();

    const focalDialog = page.getByTestId('image-focal-point-dialog');
    await expect(focalDialog).toBeVisible();

    const stage = focalDialog.getByTestId('focal-point-stage');
    await expect(stage).toBeVisible();
    const box = await stage.boundingBox();
    expect(box).not.toBeNull();
    if (!box) throw new Error('Expected focal-point-stage bounding box');

    // Click near top-left quarter (25% x, 15% y -> x ≈ -0.5, y ≈ 0.7)
    await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.15);

    // Keyboard micro-adjustment: focus stage and nudge with ArrowRight + ArrowUp
    await stage.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowUp');

    const previewBanner = focalDialog.getByTestId('focal-preview-banner');
    const previewObjPos = await previewBanner.evaluate(
      (el) => (el as HTMLImageElement).style.objectPosition,
    );
    expect(previewObjPos).not.toBe('50% 50%');

    // Capture screenshot of the focal point dialog with live multi-aspect previews
    await page.screenshot({ path: '/tmp/focal-point-dialog.png' });

    await focalDialog.getByTestId('focal-point-confirm-btn').click();
    await expect(focalDialog).toBeHidden();
    await expect(focusBtn).toHaveAttribute('data-has-focus', 'true');

    // Submit post and verify in feed
    const [createPostRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().endsWith('/api/posts') && res.request().method() === 'POST',
      ),
      page.locator('form button[type="submit"]').first().click(),
    ]);
    expect(createPostRes.status()).toBe(201);
    const createdPostJson = (await createPostRes.json()) as {
      post: {
        id: string;
        images: Array<{
          url: string;
          alt: string;
          focus?: { x: number; y: number };
        }>;
      };
    };
    const savedFocus = createdPostJson.post.images[0]?.focus;
    expect(savedFocus).toBeTruthy();
    expect(savedFocus?.y).toBeGreaterThan(0.5);

    // Create a quote post referencing the focal-point post to verify QuotedPostCard
    const quoteContent = `引用焦点配图动态 ${suffix}`;
    const quoteRes = await page.request.post('/api/posts', {
      data: {
        content: quoteContent,
        quotedPostId: createdPostJson.post.id,
      },
    });
    expect(quoteRes.status()).toBe(201);

    // Reload feed to verify persistence and CSS object-position on both feed card & quote card
    await page.reload({ waitUntil: 'domcontentloaded' });

    const feedCard = page
      .locator('article')
      .filter({ hasText: postContent, hasNotText: quoteContent })
      .first();
    await expect(feedCard).toBeVisible({ timeout: 15000 });
    const feedImg = feedCard
      .getByTestId('post-image-lightbox-trigger')
      .locator('img');
    await expect(feedImg).toBeVisible();
    const feedObjPos = await feedImg.evaluate(
      (el) => (el as HTMLImageElement).style.objectPosition,
    );
    expect(feedObjPos).toBe(previewObjPos);

    const quoteCard = page
      .locator('article')
      .filter({ hasText: quoteContent })
      .first();
    await expect(quoteCard).toBeVisible({ timeout: 15000 });
    const quotedImg = quoteCard.locator('img[alt]').last();
    const quotedObjPos = await quotedImg.evaluate(
      (el) => (el as HTMLImageElement).style.objectPosition,
    );
    expect(quotedObjPos).toBe(previewObjPos);

    // Capture feed + quote card screenshot
    await page.screenshot({ path: '/tmp/focal-point-feed.png' });

    // Open lightbox and verify full original uncropped image
    await feedCard.getByTestId('post-image-lightbox-trigger').click();
    const lightbox = page.getByTestId('image-lightbox-dialog');
    await expect(lightbox).toBeVisible();
    const lightboxImg = lightbox.locator('img').first();
    await expect(lightboxImg).toBeVisible();
    const lightboxClass = (await lightboxImg.getAttribute('class')) ?? '';
    expect(lightboxClass).not.toContain('object-cover');
    await page.keyboard.press('Escape');
    await expect(lightbox).toBeHidden();

    // 4. Edit published post: reset focal point to center without triggering /api/uploads
    let uploadRequestsDuringEdit = 0;
    page.on('request', (req) => {
      if (req.url().includes('/api/uploads') && req.method() === 'POST') {
        uploadRequestsDuringEdit += 1;
      }
    });

    await feedCard.getByTestId('post-card-more-menu').click();
    await feedCard.getByTestId('post-card-edit-action').click();

    const editDialog = page.getByTestId('edit-post-dialog');
    await expect(editDialog).toBeVisible();
    const editFocusBtn = editDialog.getByTestId('edit-image-focus-btn-0');
    await expect(editFocusBtn).toHaveAttribute('data-has-focus', 'true');
    await editFocusBtn.click();

    const editFocalDialog = page.getByTestId('image-focal-point-dialog');
    await expect(editFocalDialog).toBeVisible();
    await editFocalDialog.getByTestId('focal-point-reset-btn').click();
    await editFocalDialog.getByTestId('focal-point-confirm-btn').click();
    await expect(editFocalDialog).toBeHidden();
    await expect(editFocusBtn).not.toHaveAttribute('data-has-focus', 'true');

    await editDialog.getByTestId('edit-post-submit').click();
    await expect(editDialog).toBeHidden({ timeout: 15000 });
    expect(uploadRequestsDuringEdit).toBe(0);

    // Feed thumbnail is now centered at 50% 50%
    const resetObjPos = await feedImg.evaluate(
      (el) => (el as HTMLImageElement).style.objectPosition,
    );
    expect(resetObjPos).toBe('50% 50%');
  });
});
