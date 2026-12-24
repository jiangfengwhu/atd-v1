import { type APIRequestContext, expect, test } from '@playwright/test';
import { openInlineComposer } from './helpers/composer';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const TINY_GIF = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64',
);

/**
 * Generates a valid PNG buffer > 2MB by appending an ancillary tEXt/zTXt-safe
 * padding chunk or creating a large uncompressed BMP/PNG? Better: we generate
 * a real >2MB PNG in browser via canvas or pad a valid PNG's trailing data
 * before IEND? Actually, PNG parsers ignore unknown ancillary chunks like `tEXt`
 * placed before `IEND`! Even better, let's build a real valid PNG with a `tEXt`
 * chunk of 2.6MB so Chrome's image decoder loads it cleanly AND `file.size > 2MB`!
 */
function createOversizedValidPng(targetBytes: number): Buffer {
  // Valid 1x1 PNG ends with the 12-byte IEND chunk: 00 00 00 00 49 45 4E 44 AE 42 60 82
  const iend = TINY_PNG.subarray(TINY_PNG.length - 12);
  const head = TINY_PNG.subarray(0, TINY_PNG.length - 12);
  const padLen = Math.max(1024, targetBytes - TINY_PNG.length - 12);

  // Build an ancillary tEXt chunk: [length (4B)] ["tEXt" (4B)] [data (padLen B)] [crc32 (4B)]
  const chunkType = Buffer.from('tEXt', 'ascii');
  const data = Buffer.alloc(padLen, 0x41); // 'A'
  data[0] = 0x6b; // 'k'
  data[1] = 0x00; // null separator for tEXt keyword

  const crcInput = Buffer.concat([chunkType, data]);
  const crc = crc32(crcInput);

  const lengthBuf = Buffer.alloc(4);
  lengthBuf.writeUInt32BE(padLen, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc >>> 0, 0);

  return Buffer.concat([head, lengthBuf, chunkType, data, crcBuf, iend]);
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function createOversizedValidGif(targetBytes: number): Buffer {
  // GIF89a allows comment extension blocks (0x21 0xFE <sub-blocks> 0x00) before trailer (0x3B)
  const head = TINY_GIF.subarray(0, TINY_GIF.length - 1);
  const trailer = Buffer.from([0x3b]);
  const parts: Buffer[] = [head, Buffer.from([0x21, 0xfe])];
  let remaining = Math.max(255, targetBytes - TINY_GIF.length - 4);
  const block255 = Buffer.alloc(256, 0x47);
  block255[0] = 255;
  while (remaining >= 255) {
    parts.push(block255);
    remaining -= 255;
  }
  if (remaining > 0) {
    const tail = Buffer.alloc(remaining + 1, 0x47);
    tail[0] = remaining;
    parts.push(tail);
  }
  parts.push(Buffer.from([0x00]), trailer);
  return Buffer.concat(parts);
}

function makeEmail(tag: string) {
  return `img-picker-${tag}-${Date.now()}-${Math.floor(Math.random() * 10000)}@example.com`;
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

test.describe
  .serial('可点击选图与客户端自动压缩 E2E 验收', () => {
    test('1. 移动端 (390x844) 与桌面端 (1280x800) 内联及弹窗均可见「添加图片」按钮且无横向溢出', async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await loginUser(page.request, makeEmail('viewport'), '选图体验官');

      // Desktop 1280x800
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('/');
      await openInlineComposer(page);

      const inlineForm = page
        .locator('main form[data-testid="post-composer-form"]')
        .first();
      await expect(inlineForm).toBeVisible({ timeout: 10000 });
      await expect(
        inlineForm.getByTestId('composer-image-picker-button'),
      ).toBeVisible();
      await expect(
        inlineForm.getByTestId('composer-image-picker-button'),
      ).toContainText('添加图片');

      // Open ComposeDialog on desktop
      await page
        .locator('aside')
        .first()
        .getByRole('button', { name: /发布动态/ })
        .first()
        .click();
      const desktopDialog = page.getByRole('dialog').first();
      await expect(desktopDialog).toBeVisible({ timeout: 10000 });
      await expect(
        desktopDialog.getByTestId('composer-image-picker-button'),
      ).toBeVisible();
      await expect(desktopDialog).toContainText('支持点击选择、拖拽或粘贴图片');
      await desktopDialog.getByRole('button', { name: '取消' }).click();
      await expect(desktopDialog).toBeHidden();

      // Mobile 390x844
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/');
      await openInlineComposer(page);
      await expect(
        inlineForm.getByTestId('composer-image-picker-button'),
      ).toBeVisible({ timeout: 10000 });

      const mobileInlineOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      expect(mobileInlineOverflow).toBeLessThanOrEqual(2);

      // Open ComposeDialog on mobile
      await page
        .getByRole('button', { name: /发布动态/ })
        .first()
        .click();
      const mobileDialog = page.getByRole('dialog').first();
      await expect(mobileDialog).toBeVisible({ timeout: 10000 });
      await expect(
        mobileDialog.getByTestId('composer-image-picker-button'),
      ).toBeVisible();

      const dialogOverflow = await mobileDialog.evaluate(
        (el) => el.scrollWidth - el.clientWidth,
      );
      expect(dialogOverflow).toBeLessThanOrEqual(2);

      expect(pageErrors).toEqual([]);
    });

    test('2. 选择 2MB-10MB 图片自动压缩至 2MB 以内、显示状态徽章并一次发布成功', async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));
      await page.setViewportSize({ width: 1280, height: 800 });

      await loginUser(page.request, makeEmail('auto-compress'), '自动压缩测试');
      await page.goto('/');

      await page
        .locator('aside')
        .first()
        .getByRole('button', { name: /发布动态/ })
        .first()
        .click();
      const dialog = page.getByRole('dialog').first();
      await expect(dialog).toBeVisible({ timeout: 10000 });

      const oversizedPng = createOversizedValidPng(2.6 * 1024 * 1024);
      expect(oversizedPng.length).toBeGreaterThan(2 * 1024 * 1024);

      const uploadPromise = page.waitForResponse(
        (res) =>
          res.url().includes('/api/uploads') &&
          res.request().method() === 'POST',
      );

      const fileInput = dialog.locator('input[type="file"]');
      await fileInput.setInputFiles({
        name: 'smartphone-photo.png',
        mimeType: 'image/png',
        buffer: oversizedPng,
      });

      const uploadRes = await uploadPromise;
      expect(uploadRes.status()).toBe(201);

      // Wait for compression + upload to complete and preview + badge to appear
      await expect(dialog.locator('img[alt="配图预览"]')).toBeVisible({
        timeout: 15000,
      });
      await expect(dialog.getByTestId('image-compression-badge')).toBeVisible();
      await expect(dialog.getByTestId('image-compression-badge')).toContainText(
        /已自动压缩至/,
      );
      await expect(
        dialog.getByRole('button', { name: /裁剪编辑/ }),
      ).toBeVisible();
      await expect(
        dialog.getByRole('button', { name: '移除配图' }),
      ).toBeVisible();
      await expect(dialog.getByRole('alert')).toHaveCount(0);

      const postText = `自动压缩图片发布测试-${Date.now()} #开发日常`;
      await dialog.locator('textarea').fill(postText);

      const postPromise = page.waitForResponse(
        (res) =>
          res.url().endsWith('/api/posts') && res.request().method() === 'POST',
      );

      await dialog.locator('button[type="submit"]').click();

      const postRes = await postPromise;
      expect(postRes.status()).toBe(201);

      const created = (await postRes.json()).post;
      expect(created.imageUrl).toMatch(/^\/api\/uploads\//);

      await expect(dialog).toBeHidden({ timeout: 10000 });
      await expect(
        page.locator('article').filter({ hasText: postText }).first(),
      ).toBeVisible({
        timeout: 10000,
      });
      expect(pageErrors).toEqual([]);
    });

    test('3. 拦截 >10MB 与非法格式，处理 >2MB GIF 动图提示，并支持清除后重复选择同一文件', async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));
      await page.setViewportSize({ width: 1280, height: 800 });

      await loginUser(page.request, makeEmail('edge-cases'), '边界测试员');
      await page.goto('/');
      await openInlineComposer(page);

      const inlineForm = page
        .locator('main form[data-testid="post-composer-form"]')
        .first();
      await expect(inlineForm).toBeVisible({ timeout: 10000 });
      const fileInput = inlineForm.locator('input[type="file"]');

      // A. Unsupported format -> immediate inline error
      await fileInput.setInputFiles({
        name: 'readme.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('not an image'),
      });
      await expect(inlineForm.getByRole('alert')).toContainText(
        /仅支持 PNG、JPEG、WEBP 或 GIF/,
      );
      await expect(inlineForm.locator('img[alt="配图预览"]')).toHaveCount(0);

      // B. >10MB file -> immediate inline error
      const tooLargeBuffer = Buffer.alloc(10 * 1024 * 1024 + 1024, 0x00);
      await fileInput.setInputFiles({
        name: 'huge.png',
        mimeType: 'image/png',
        buffer: tooLargeBuffer,
      });
      await expect(inlineForm.getByRole('alert')).toContainText(/10MB/);
      await expect(inlineForm.locator('img[alt="配图预览"]')).toHaveCount(0);

      // C. >2MB GIF -> immediate inline guidance without flattening animation + crop option works
      const oversizedGif = createOversizedValidGif(2.4 * 1024 * 1024);
      await fileInput.setInputFiles({
        name: 'demo-anim.gif',
        mimeType: 'image/gif',
        buffer: oversizedGif,
      });
      await expect(inlineForm.getByRole('alert')).toContainText(
        /GIF 动图超过 2MB/,
      );
      await expect(
        inlineForm.getByTestId('image-compression-badge'),
      ).toHaveCount(0);
      await expect(inlineForm.locator('img[alt="配图预览"]')).toBeVisible();
      await expect(
        inlineForm.getByRole('button', { name: '裁剪为静态图' }),
      ).toBeVisible();

      // Clear the oversized GIF -> alert and preview disappear
      await inlineForm.getByRole('button', { name: '移除配图' }).click();
      await expect(inlineForm.locator('img[alt="配图预览"]')).toHaveCount(0);
      await expect(inlineForm.getByRole('alert')).toHaveCount(0);

      // D. Pick a small PNG, clear it, and re-pick the EXACT same file without reload
      const sameFile = {
        name: 'same-photo.png',
        mimeType: 'image/png',
        buffer: TINY_PNG,
      };
      await fileInput.setInputFiles(sameFile);
      await expect(inlineForm.locator('img[alt="配图预览"]')).toBeVisible();
      await inlineForm.getByRole('button', { name: '移除配图' }).click();
      await expect(inlineForm.locator('img[alt="配图预览"]')).toHaveCount(0);

      // Re-pick identical file
      await fileInput.setInputFiles(sameFile);
      await expect(inlineForm.locator('img[alt="配图预览"]')).toBeVisible();

      expect(pageErrors).toEqual([]);
    });
  });
