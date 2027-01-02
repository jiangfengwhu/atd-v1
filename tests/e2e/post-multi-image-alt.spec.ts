import { type APIRequestContext, expect, test } from '@playwright/test';
import { openInlineComposer } from './helpers/composer';

// Helper to generate valid solid-color 16x16 PNG buffers for visual verification
function createSolidPng(r: number, g: number, b: number): Buffer {
  // Minimal valid 1x1 RGB PNG with custom pixel color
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

  // IHDR: 1x1, 8-bit RGB (color type 2)
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  // Uncompressed zlib stream for 1 scanline: [0x00 filter, r, g, b]
  const raw = Buffer.from([0x00, r, g, b]);
  // Adler-32 checksum
  let s1 = 1;
  let s2 = 0;
  for (const byte of raw) {
    s1 = (s1 + byte) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  const adler = Buffer.alloc(4);
  adler.writeUInt32BE(((s2 << 16) | s1) >>> 0, 0);

  const zlibStream = Buffer.concat([
    Buffer.from([0x78, 0x01]), // zlib header (no compression)
    Buffer.from([0x01, 0x04, 0x00, 0xfb, 0xff]), // final uncompressed block len=4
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

const PNG_BLUE = createSolidPng(59, 130, 246);
const PNG_EMERALD = createSolidPng(16, 185, 129);
const PNG_AMBER = createSolidPng(245, 158, 11);
const PNG_ROSE = createSolidPng(244, 63, 94);
const PNG_VIOLET = createSolidPng(139, 92, 246);

function makeEmail(tag: string) {
  return `multi-img-${tag}-${Date.now()}-${Math.floor(Math.random() * 10000)}@example.com`;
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
  expect(body.url).toMatch(/^\/api\/uploads\//);
  return body.url as string;
}

test.describe
  .serial('多图发布（最多4张）与逐图 Alt 文本 E2E 验收', () => {
    test('1. POST /api/posts 校验多图数量、URL、Alt 长度并兼容旧版 imageUrl', async ({
      request,
    }) => {
      await loginUser(request, makeEmail('api'), '接口验收官');

      const u1 = await uploadPng(request, 'u1.png', PNG_BLUE);
      const u2 = await uploadPng(request, 'u2.png', PNG_EMERALD);

      // 400 when > 4 images
      const tooManyRes = await request.post('/api/posts', {
        data: {
          content: '超过4张图校验',
          images: [
            { url: u1, alt: '1' },
            { url: u2, alt: '2' },
            { url: u1, alt: '3' },
            { url: u2, alt: '4' },
            { url: u1, alt: '5' },
          ],
        },
      });
      expect(tooManyRes.status()).toBe(400);

      // 400 when URL is invalid
      const badUrlRes = await request.post('/api/posts', {
        data: {
          content: '非法链接校验',
          images: [{ url: 'javascript:alert(1)', alt: 'bad' }],
        },
      });
      expect(badUrlRes.status()).toBe(400);

      // 400 when Alt > 1000 chars
      const longAltRes = await request.post('/api/posts', {
        data: {
          content: '超长 Alt 校验',
          images: [{ url: u1, alt: 'A'.repeat(1001) }],
        },
      });
      expect(longAltRes.status()).toBe(400);

      // 201 for valid multi-image payload
      const multiRes = await request.post('/api/posts', {
        data: {
          content: `多图接口测试-${Date.now()}`,
          images: [
            { url: u1, alt: '  第一张：重构前对比  ' },
            { url: u2, alt: '   ' },
          ],
        },
      });
      expect(multiRes.status()).toBe(201);
      const multiPost = (await multiRes.json()).post;
      expect(multiPost.imageUrl).toBe(u1);
      expect(multiPost.images).toEqual([
        { url: u1, alt: '第一张：重构前对比' },
        { url: u2, alt: '' },
      ]);

      // Verify persistence via GET /api/posts/:id
      const detailRes = await request.get(`/api/posts/${multiPost.id}`);
      expect(detailRes.status()).toBe(200);
      const detailPost = (await detailRes.json()).post;
      expect(detailPost.imageUrl).toBe(u1);
      expect(detailPost.images).toEqual([
        { url: u1, alt: '第一张：重构前对比' },
        { url: u2, alt: '' },
      ]);

      // 201 for legacy imageUrl-only payload
      const legacyRes = await request.post('/api/posts', {
        data: {
          content: `兼容旧版单图-${Date.now()}`,
          imageUrl: u2,
        },
      });
      expect(legacyRes.status()).toBe(201);
      const legacyPost = (await legacyRes.json()).post;
      expect(legacyPost.imageUrl).toBe(u2);
      expect(legacyPost.images).toEqual([{ url: u2, alt: '' }]);
    });

    test('2. 发布器多选超限截断、逐图 Alt 编辑与删除隔离、信息流与详情页多图网格及灯箱轮播', async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1280, height: 900 });
      await loginUser(page.request, makeEmail('ui'), '无障碍体验官');
      await page.goto('/');
      await openInlineComposer(page);

      const inlineForm = page
        .locator('main form[data-testid="post-composer-form"]')
        .first();
      await expect(inlineForm).toBeVisible({ timeout: 10000 });

      const fileInput = inlineForm.locator('input[type="file"]');
      await expect(fileInput).toHaveAttribute('multiple', '');

      // Select 5 images at once -> keeps first 4, shows notice, disables picker
      await fileInput.setInputFiles([
        { name: 'img1.png', mimeType: 'image/png', buffer: PNG_BLUE },
        { name: 'img2.png', mimeType: 'image/png', buffer: PNG_EMERALD },
        { name: 'img3.png', mimeType: 'image/png', buffer: PNG_AMBER },
        { name: 'img4.png', mimeType: 'image/png', buffer: PNG_ROSE },
        { name: 'img5.png', mimeType: 'image/png', buffer: PNG_VIOLET },
      ]);

      await expect(
        inlineForm.getByTestId('composer-image-limit-notice'),
      ).toContainText(/最多支持 4 张图片/);
      await expect(
        inlineForm.locator('[data-testid^="composer-image-item-"]'),
      ).toHaveCount(4);
      await expect(
        inlineForm.getByTestId('composer-image-picker-button'),
      ).toBeDisabled();

      // Edit Alt text for image 0 and image 1
      await inlineForm.getByTestId('composer-image-alt-btn-0').click();
      await expect(inlineForm.getByTestId('composer-alt-editor')).toBeVisible();
      await inlineForm
        .getByTestId('composer-alt-textarea')
        .fill('第一张截图：重构前耗时 420ms');
      await expect(
        inlineForm.getByTestId('composer-alt-char-count'),
      ).toContainText('/1000');

      await inlineForm.getByTestId('composer-image-alt-btn-1').click();
      await inlineForm
        .getByTestId('composer-alt-textarea')
        .fill('第二张截图：重构后耗时 85ms');

      // Capture screenshot of composer with 4 images & Alt editor open
      await page.screenshot({
        path: '/tmp/pr-screenshot-composer-multi-alt.png',
        fullPage: false,
      });

      await inlineForm.getByTestId('composer-alt-done-btn').click();
      await expect(inlineForm.getByTestId('composer-alt-editor')).toHaveCount(
        0,
      );

      // Remove image 3 (index 3) -> picker re-enables, image 0 & 1 Alt texts remain intact
      await inlineForm.getByTestId('composer-image-remove-btn-3').click();
      await expect(
        inlineForm.locator('[data-testid^="composer-image-item-"]'),
      ).toHaveCount(3);
      await expect(
        inlineForm.getByTestId('composer-image-picker-button'),
      ).toBeEnabled();

      // Verify image 0 Alt text was unaffected
      await inlineForm.getByTestId('composer-image-alt-btn-0').click();
      await expect(inlineForm.getByTestId('composer-alt-textarea')).toHaveValue(
        '第一张截图：重构前耗时 420ms',
      );
      await inlineForm.getByTestId('composer-alt-done-btn').click();

      const postText = `多图性能优化对比-${Date.now()} #性能优化`;
      await inlineForm.locator('textarea').fill(postText);

      const postResPromise = page.waitForResponse(
        (res) =>
          res.url().endsWith('/api/posts') && res.request().method() === 'POST',
      );
      await inlineForm.locator('button[type="submit"]').click();

      const postRes = await postResPromise;
      expect(postRes.status()).toBe(201);
      const createdPost = (await postRes.json()).post;
      expect(createdPost.images).toHaveLength(3);
      expect(createdPost.images[0].alt).toBe('第一张截图：重构前耗时 420ms');
      expect(createdPost.images[1].alt).toBe('第二张截图：重构后耗时 85ms');
      expect(createdPost.images[2].alt).toBe('');

      // Verify PostCard 3-image grid in feed
      const card = page
        .locator('article')
        .filter({ hasText: postText })
        .first();
      await expect(card).toBeVisible({ timeout: 10000 });

      const grid = card.getByTestId('post-images-grid');
      await expect(grid).toHaveAttribute('data-image-count', '3');
      await expect(grid.locator('img').nth(0)).toHaveAttribute(
        'alt',
        '第一张截图：重构前耗时 420ms',
      );
      await expect(grid.locator('img').nth(1)).toHaveAttribute(
        'alt',
        '第二张截图：重构后耗时 85ms',
      );
      // Third image has empty alt -> falls back to default
      await expect(grid.locator('img').nth(2)).toHaveAttribute(
        'alt',
        /多图性能优化对比/,
      );

      // Only 2 images have ALT badges
      const altBadges = grid.getByTestId('image-alt-badge');
      await expect(altBadges).toHaveCount(2);

      // Clicking ALT badge opens popover without navigating away from feed
      await altBadges.nth(0).click();
      const altPopover = grid.getByTestId('image-alt-popover');
      await expect(altPopover).toBeVisible();
      await expect(altPopover).toContainText('第一张截图：重构前耗时 420ms');
      expect(new URL(page.url()).pathname).toBe('/');

      // Capture screenshot of feed card with 3-image grid & ALT popover
      await card.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: '/tmp/pr-screenshot-feed-grid-alt.png',
        fullPage: false,
      });

      // Clicking first image opens lightbox carousel without navigating away
      await grid.getByTestId('post-image-lightbox-trigger').click();
      const lightbox = page.getByTestId('image-lightbox-dialog');
      await expect(lightbox).toBeVisible();
      await expect(lightbox.getByTestId('lightbox-counter')).toHaveText(
        '1 / 3',
      );
      await expect(lightbox.getByTestId('lightbox-alt-text')).toContainText(
        '第一张截图：重构前耗时 420ms',
      );

      // Navigate with ArrowRight -> 2 / 3
      await page.keyboard.press('ArrowRight');
      await expect(lightbox.getByTestId('lightbox-counter')).toHaveText(
        '2 / 3',
      );
      await expect(lightbox.getByTestId('lightbox-alt-text')).toContainText(
        '第二张截图：重构后耗时 85ms',
      );

      // Capture screenshot of lightbox carousel with Alt caption
      await page.screenshot({
        path: '/tmp/pr-screenshot-lightbox-carousel.png',
        fullPage: false,
      });

      // Navigate with next button -> 3 / 3 (no Alt caption)
      await lightbox.getByTestId('lightbox-next-button').click();
      await expect(lightbox.getByTestId('lightbox-counter')).toHaveText(
        '3 / 3',
      );
      await expect(lightbox.getByTestId('lightbox-alt-text')).toHaveCount(0);

      // Escape closes lightbox and stays on feed
      await page.keyboard.press('Escape');
      await expect(lightbox).toHaveCount(0);
      expect(new URL(page.url()).pathname).toBe('/');

      // Navigate to PostDetailView and verify 3-image grid & lightbox
      await page.goto(`/posts/${createdPost.id}`);
      const detailView = page.getByTestId('post-detail-view');
      await expect(detailView).toBeVisible({ timeout: 10000 });
      const detailGrid = detailView.getByTestId('post-images-grid');
      await expect(detailGrid).toHaveAttribute('data-image-count', '3');
      await expect(detailGrid.getByTestId('image-alt-badge')).toHaveCount(2);

      // Open second image directly in detail view
      await detailGrid.getByTestId('post-image-lightbox-trigger-1').click();
      await expect(page.getByTestId('lightbox-counter')).toHaveText('2 / 3');
      await expect(page.getByTestId('lightbox-alt-text')).toContainText(
        '第二张截图：重构后耗时 85ms',
      );
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('image-lightbox-dialog')).toHaveCount(0);

      expect(pageErrors).toEqual([]);
    });

    test('3. 无障碍强制 Alt 开关持久化及发帖/外链/串联/定时/编辑全链路拦截引导', async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1280, height: 900 });
      await loginUser(page.request, makeEmail('a11y'), '无障碍守护者');

      // Seed a historical post with an image lacking Alt text (while switch is still off)
      const histImgUrl = await uploadPng(page.request, 'hist.png', PNG_ROSE);
      const histPostContent = `历史无Alt配图动态-${Date.now()}`;
      const histCreateRes = await page.request.post('/api/posts', {
        data: {
          content: histPostContent,
          images: [{ url: histImgUrl, alt: '' }],
        },
      });
      expect(histCreateRes.status()).toBe(201);

      // 1. Navigate to /settings/appearance, verify default off, toggle ON, and persist across reload
      await page.goto('/settings/appearance');
      const altSwitch = page.getByTestId('require-alt-text-switch');
      await expect(altSwitch).toBeVisible({ timeout: 10000 });
      await expect(altSwitch).toHaveAttribute('aria-checked', 'false');

      const toggleResPromise = page.waitForResponse(
        (res) =>
          res.url().endsWith('/api/users/me/accessibility') &&
          res.request().method() === 'PUT',
      );
      await altSwitch.click();
      const toggleRes = await toggleResPromise;
      expect(toggleRes.status()).toBe(200);
      await expect(altSwitch).toHaveAttribute('aria-checked', 'true');

      await page.screenshot({
        path: '/tmp/pr-screenshot-accessibility-settings.png',
        fullPage: false,
      });

      // Reload & verify persistence on /settings/feed, and absence on /settings/security and /settings/privacy
      await page.reload();
      await expect(page.getByTestId('require-alt-text-switch')).toHaveAttribute(
        'aria-checked',
        'true',
      );
      await page.goto('/settings/security');
      await expect(page.getByTestId('security-tab-sessions')).toBeVisible({
        timeout: 10000,
      });
      await expect(page.getByTestId('require-alt-text-switch')).toHaveCount(0);
      await page.goto('/settings/privacy');
      await expect(page.getByTestId('safety-tab-privacy')).toBeVisible({
        timeout: 10000,
      });
      await expect(page.getByTestId('require-alt-text-switch')).toHaveCount(0);

      // 2. Multi-image interception in PostComposer (missing Alt on 2nd image + whitespace rejection)
      await page.goto('/');
      await openInlineComposer(page);
      const inlineForm = page
        .locator('main form[data-testid="post-composer-form"]')
        .first();
      await expect(inlineForm).toBeVisible({ timeout: 10000 });

      const fileInput = inlineForm.locator('input[type="file"]');
      await fileInput.setInputFiles([
        { name: 'a11y-1.png', mimeType: 'image/png', buffer: PNG_BLUE },
        { name: 'a11y-2.png', mimeType: 'image/png', buffer: PNG_EMERALD },
      ]);
      await expect(
        inlineForm.locator('[data-testid^="composer-image-item-"]'),
      ).toHaveCount(2);

      // Both images should display "缺少 ALT" warning badge
      await expect(
        inlineForm.getByTestId('composer-image-alt-btn-0'),
      ).toContainText('缺少 ALT');
      await expect(
        inlineForm.getByTestId('composer-image-alt-btn-1'),
      ).toContainText('缺少 ALT');

      // Fill Alt for image 0 only, leave image 1 empty
      await inlineForm.getByTestId('composer-image-alt-btn-0').click();
      await inlineForm.getByTestId('composer-alt-textarea').fill('蓝天背景图');
      await inlineForm.getByTestId('composer-alt-done-btn').click();

      const multiContent = `强制Alt多图校验-${Date.now()}`;
      await inlineForm.locator('textarea').first().fill(multiContent);
      await inlineForm.locator('button[type="submit"]').click();

      // Should block submit, highlight image 1, and auto-open PostImageAltEditor with error
      await expect(inlineForm.getByTestId('composer-alt-editor')).toBeVisible();
      await expect(
        inlineForm.getByTestId('composer-alt-editor-error'),
      ).toContainText('第 2 张图片');
      await expect(
        inlineForm.getByTestId('composer-image-item-1'),
      ).toHaveAttribute('data-alt-missing', 'true');

      await page.screenshot({
        path: '/tmp/pr-screenshot-composer-missing-alt.png',
        fullPage: false,
      });

      // Whitespace-only Alt must still be rejected
      await inlineForm.getByTestId('composer-alt-textarea').fill('   \n  ');
      await inlineForm.locator('button[type="submit"]').click();
      await expect(
        inlineForm.getByTestId('composer-alt-editor-error'),
      ).toContainText('第 2 张图片');

      // Fill valid Alt for image 1 -> publishes successfully
      await inlineForm.getByTestId('composer-alt-textarea').fill('绿色草坪图');
      const publishMultiPromise = page.waitForResponse(
        (res) =>
          res.url().endsWith('/api/posts') && res.request().method() === 'POST',
      );
      await inlineForm.locator('button[type="submit"]').click();
      const publishMultiRes = await publishMultiPromise;
      expect(publishMultiRes.status()).toBe(201);

      // 3. Auto-detected external image URL interception
      const autoImgUrl = `${new URL(page.url()).origin}${histImgUrl}?format=png`;
      await inlineForm
        .locator('textarea')
        .first()
        .fill(`自动外链图片拦截测试-${Date.now()} ${autoImgUrl}`);
      await expect(
        inlineForm.getByTestId('composer-auto-image-alt-btn'),
      ).toContainText('缺少 ALT');
      await inlineForm.locator('button[type="submit"]').click();
      await expect(inlineForm.getByTestId('composer-alt-editor')).toBeVisible();
      await expect(
        inlineForm.getByTestId('composer-alt-editor-error'),
      ).toContainText('外链图片');
      await inlineForm
        .getByTestId('composer-alt-textarea')
        .fill('外链玫瑰色配图');
      const publishAutoPromise = page.waitForResponse(
        (res) =>
          res.url().endsWith('/api/posts') && res.request().method() === 'POST',
      );
      await inlineForm.locator('button[type="submit"]').click();
      expect((await publishAutoPromise).status()).toBe(201);

      // 4. Multi-post thread: secondary post missing Alt auto-switches to post 2 and opens editor
      await inlineForm
        .locator('textarea')
        .first()
        .fill(`串联首帖纯文本-${Date.now()}`);
      await inlineForm.getByTestId('composer-add-thread-post-button').click();
      await inlineForm
        .locator('textarea')
        .first()
        .fill(`串联次帖带图无Alt-${Date.now()}`);
      await inlineForm
        .locator('input[type="file"]')
        .setInputFiles([
          { name: 'thread-2.png', mimeType: 'image/png', buffer: PNG_AMBER },
        ]);
      await expect(
        inlineForm.getByTestId('composer-image-item-0'),
      ).toBeVisible();

      // Switch back to post 1 (index 0) and submit
      await inlineForm.getByTestId('composer-thread-item-0').click();
      await inlineForm.locator('button[type="submit"]').click();

      // Automatically switches to post 2 (index 1) and expands Alt editor with thread prefix
      await expect(inlineForm.getByTestId('composer-alt-editor')).toBeVisible();
      await expect(
        inlineForm.getByTestId('composer-alt-editor-error'),
      ).toContainText('第 2 条动态');
      await inlineForm
        .getByTestId('composer-alt-textarea')
        .fill('串联次帖琥珀色配图');
      const publishThreadPromise = page.waitForResponse(
        (res) =>
          res.url().endsWith('/api/posts/threads') &&
          res.request().method() === 'POST',
      );
      await inlineForm.locator('button[type="submit"]').click();
      expect((await publishThreadPromise).status()).toBe(201);

      // 5. Scheduled post interception
      await inlineForm
        .locator('textarea')
        .first()
        .fill(`定时发布强制Alt拦截-${Date.now()}`);
      await inlineForm
        .locator('input[type="file"]')
        .setInputFiles([
          { name: 'sched.png', mimeType: 'image/png', buffer: PNG_VIOLET },
        ]);
      await expect(
        inlineForm.getByTestId('composer-image-item-0'),
      ).toBeVisible();
      await inlineForm.getByTestId('composer-publish-settings-button').click();
      await page.getByTestId('composer-schedule-toggle-button').click();
      await page.getByTestId('composer-publish-settings-close').click();
      await expect(
        inlineForm.getByTestId('composer-summary-schedule'),
      ).toBeVisible();

      await inlineForm.locator('button[type="submit"]').click();
      await expect(inlineForm.getByTestId('composer-alt-editor')).toBeVisible();
      await expect(
        inlineForm.getByTestId('composer-alt-editor-error'),
      ).toContainText('请先为配图填写 Alt 描述');

      // 6. EditPostDialog interception for historical post missing Alt
      await page.goto('/');
      const histCard = page
        .locator('article')
        .filter({ hasText: histPostContent })
        .first();
      await expect(histCard).toBeVisible({ timeout: 10000 });
      await histCard.getByTestId('post-card-more-menu').click();
      await histCard.getByTestId('post-card-edit-action').click();

      const editDialog = page.getByTestId('edit-post-dialog');
      await expect(editDialog).toBeVisible();
      await expect(
        editDialog.getByTestId('edit-image-alt-btn-0'),
      ).toContainText('缺少 ALT');

      // Attempting to save without Alt blocks and auto-opens edit-image-alt-editor
      await editDialog.getByTestId('edit-post-submit').click();
      await expect(
        editDialog.getByTestId('edit-image-alt-editor'),
      ).toBeVisible();
      await expect(
        editDialog.getByTestId('edit-image-alt-editor-error'),
      ).toContainText('请先为配图填写 Alt 描述后再保存');

      // Fill Alt and save -> succeeds
      await editDialog
        .getByTestId('edit-image-alt-textarea')
        .fill('补全历史配图描述');
      const saveEditPromise = page.waitForResponse(
        (res) =>
          /\/api\/posts\/[^/]+$/.test(res.url()) &&
          res.request().method() === 'PATCH',
      );
      await editDialog.getByTestId('edit-post-submit').click();
      expect((await saveEditPromise).status()).toBe(200);
      await expect(editDialog).toHaveCount(0);

      expect(pageErrors).toEqual([]);
    });
  });
