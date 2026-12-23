import { type APIRequestContext, expect, test } from '@playwright/test';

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

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  return verifyJson.user;
}

test.describe('菜单键盘导航迁移与浮层轻量关闭 Hook 验收', () => {
  test('RepostMenu、SafetyActionMenu、PostCard 作者菜单与双浮层键盘及外部点击关闭', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    const suffix = Date.now().toString().slice(-4);
    await loginUser(
      page.request,
      makeEmail('menu-user-a'),
      `菜单测试甲${suffix}`,
    );

    // Upload image for own post to test PostImagesGrid Alt popover + Lightbox
    const uploadRes = await page.request.post('/api/uploads', {
      multipart: {
        file: {
          name: 'alt-test.png',
          mimeType: 'image/png',
          buffer: createSolidPng(59, 130, 246),
        },
      },
    });
    expect(uploadRes.status()).toBe(201);
    const uploadedUrl = (await uploadRes.json()).url as string;

    const ownMarker = `本人动态键盘菜单测试-${Date.now()}`;
    const ownPostRes = await page.request.post('/api/posts', {
      data: {
        content: ownMarker,
        images: [
          { url: uploadedUrl, alt: '测试图片替代文本用于验证捕获阶段关闭' },
        ],
      },
    });
    expect(ownPostRes.status()).toBe(201);
    const ownPostId = (await ownPostRes.json()).post.id as string;

    // Create another user's post to test SafetyActionMenu
    const otherCtx = await browser.newContext();
    let otherPostId: string;
    const otherMarker = `他人动态安全菜单测试-${Date.now()}`;
    try {
      await loginUser(
        otherCtx.request,
        makeEmail('menu-user-b'),
        `菜单测试乙${suffix}`,
      );
      const otherPostRes = await otherCtx.request.post('/api/posts', {
        data: { content: otherMarker },
      });
      expect(otherPostRes.status()).toBe(201);
      otherPostId = (await otherPostRes.json()).post.id as string;
    } finally {
      await otherCtx.close();
    }

    await page.goto('/');

    const ownCard = page
      .locator('article[role="button"]')
      .filter({ hasText: ownMarker })
      .first();
    await expect(ownCard).toBeVisible({ timeout: 15000 });

    const otherCard = page
      .locator('article[role="button"]')
      .filter({ hasText: otherMarker })
      .first();
    await expect(otherCard).toBeVisible({ timeout: 15000 });

    // Install bubble-phase Escape spy to verify capture-phase stopPropagation
    await page.evaluate(() => {
      const win = window as unknown as { __bubbleEscapeCount: number };
      win.__bubbleEscapeCount = 0;
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          win.__bubbleEscapeCount += 1;
        }
      });
    });

    const getBubbleEscapeCount = () =>
      page.evaluate(
        () =>
          (window as unknown as { __bubbleEscapeCount: number })
            .__bubbleEscapeCount,
      );

    // 1. RepostMenu keyboard navigation, capture Escape, Tab, and outside click
    const repostTrigger = ownCard.getByTestId(`repost-trigger-${ownPostId}`);
    await repostTrigger.click();
    const repostMenu = ownCard.getByRole('menu', { name: '转发选项' });
    await expect(repostMenu).toBeVisible();
    const repostItems = repostMenu.getByRole('menuitem');
    await expect(repostItems).toHaveCount(2);
    await expect(repostItems.nth(0)).toBeFocused();

    await page.keyboard.press('ArrowDown');
    await expect(repostItems.nth(1)).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(repostItems.nth(0)).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(repostItems.nth(1)).toBeFocused();
    await page.keyboard.press('Home');
    await expect(repostItems.nth(0)).toBeFocused();
    await page.keyboard.press('End');
    await expect(repostItems.nth(1)).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(repostMenu).toBeHidden();
    await expect(repostTrigger).toBeFocused();
    expect(await getBubbleEscapeCount()).toBe(0);

    await repostTrigger.click();
    await expect(repostMenu).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(repostMenu).toBeHidden();

    // 2. PostCard author menu keyboard navigation, capture Escape, Tab, and outside click
    const authorMenuTrigger = ownCard.getByTestId('post-card-more-menu');
    await authorMenuTrigger.click();
    const authorMenu = ownCard.getByTestId('post-card-more-dropdown');
    await expect(authorMenu).toBeVisible();
    const authorItems = authorMenu.getByRole('menuitem');
    const authorItemCount = await authorItems.count();
    expect(authorItemCount).toBeGreaterThanOrEqual(2);
    await expect(authorItems.nth(0)).toBeFocused();

    await page.keyboard.press('ArrowDown');
    await expect(authorItems.nth(1)).toBeFocused();
    await page.keyboard.press('End');
    await expect(authorItems.nth(authorItemCount - 1)).toBeFocused();
    await page.keyboard.press('Home');
    await expect(authorItems.nth(0)).toBeFocused();

    await page.screenshot({
      path: '/tmp/pr-screenshot-author-menu-keyboard.png',
      fullPage: false,
    });

    await page.keyboard.press('Escape');
    await expect(authorMenu).toBeHidden();
    await expect(authorMenuTrigger).toBeFocused();
    expect(await getBubbleEscapeCount()).toBe(0);

    await authorMenuTrigger.click();
    await expect(authorMenu).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(authorMenu).toBeHidden();

    // 3. SafetyActionMenu keyboard navigation, capture Escape, and Tab
    const safetyTrigger = otherCard.getByTestId(
      `post-more-menu-${otherPostId}`,
    );
    await safetyTrigger.click();
    const safetyMenu = otherCard.getByRole('menu', { name: '更多动态操作' });
    await expect(safetyMenu).toBeVisible();
    const safetyItems = safetyMenu.getByRole('menuitem');
    const safetyItemCount = await safetyItems.count();
    expect(safetyItemCount).toBeGreaterThanOrEqual(2);
    await expect(safetyItems.nth(0)).toBeFocused();

    await page.keyboard.press('ArrowDown');
    await expect(safetyItems.nth(1)).toBeFocused();
    await page.keyboard.press('End');
    await expect(safetyItems.nth(safetyItemCount - 1)).toBeFocused();
    await page.keyboard.press('Home');
    await expect(safetyItems.nth(0)).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(safetyMenu).toBeHidden();
    await expect(safetyTrigger).toBeFocused();
    expect(await getBubbleEscapeCount()).toBe(0);

    await safetyTrigger.click();
    await expect(safetyMenu).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(safetyMenu).toBeHidden();

    // 4. PostImagesGrid Alt popover: capture Escape + outside click + Lightbox untouched
    const altBadge = ownCard.getByTestId('image-alt-badge').first();
    await altBadge.click();
    const altPopover = ownCard.getByTestId('image-alt-popover');
    await expect(altPopover).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(altPopover).toBeHidden();
    await expect(altBadge).toBeFocused();
    expect(await getBubbleEscapeCount()).toBe(0);

    // Outside click dismisses Alt popover
    await altBadge.click();
    await expect(altPopover).toBeVisible();
    await page.mouse.click(10, 10);
    await expect(altPopover).toBeHidden();

    // Lightbox still opens, closes on Escape, and restores focus to trigger
    const lightboxTrigger = ownCard.getByTestId('post-image-lightbox-trigger');
    await lightboxTrigger.click();
    const lightbox = page.getByTestId('image-lightbox-dialog');
    await expect(lightbox).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(lightbox).toBeHidden();
    await expect(lightboxTrigger).toBeFocused();

    // 5. MessagesView privacy popover: capture Escape + outside click
    await page.goto('/messages');
    const privacyBtn = page.getByTestId('messages-privacy-button');
    await expect(privacyBtn).toBeVisible({ timeout: 15000 });

    await page.evaluate(() => {
      const win = window as unknown as { __bubbleEscapeCount: number };
      win.__bubbleEscapeCount = 0;
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          win.__bubbleEscapeCount += 1;
        }
      });
    });

    await privacyBtn.click();
    const privacyPopover = page.getByTestId('dm-privacy-popover');
    await expect(privacyPopover).toBeVisible();

    await page.screenshot({
      path: '/tmp/pr-screenshot-dm-privacy-popover.png',
      fullPage: false,
    });

    await page.keyboard.press('Escape');
    await expect(privacyPopover).toBeHidden();
    await expect(privacyBtn).toBeFocused();
    expect(await getBubbleEscapeCount()).toBe(0);

    await privacyBtn.click();
    await expect(privacyPopover).toBeVisible();
    await page.mouse.click(10, 10);
    await expect(privacyPopover).toBeHidden();

    expect(pageErrors).toEqual([]);
  });
});
