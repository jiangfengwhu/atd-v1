import { type APIRequestContext, expect, test } from '@playwright/test';

function createSolidPng(
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
): Buffer {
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
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y += 1) {
    const offset = y * rowSize;
    raw[offset] = 0;
    for (let x = 0; x < width; x += 1) {
      raw[offset + 1 + x * 3] = r;
      raw[offset + 1 + x * 3 + 1] = g;
      raw[offset + 1 + x * 3 + 2] = b;
    }
  }

  let s1 = 1;
  let s2 = 0;
  for (const byte of raw) {
    s1 = (s1 + byte) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  const adler = Buffer.alloc(4);
  adler.writeUInt32BE(((s2 << 16) | s1) >>> 0, 0);

  const blocks: Buffer[] = [Buffer.from([0x78, 0x01])];
  let pos = 0;
  while (pos < raw.length) {
    const chunkLen = Math.min(65535, raw.length - pos);
    const isFinal = pos + chunkLen >= raw.length ? 1 : 0;
    const header = Buffer.alloc(5);
    header[0] = isFinal;
    header.writeUInt16LE(chunkLen, 1);
    header.writeUInt16LE(chunkLen ^ 0xffff, 3);
    blocks.push(header, raw.subarray(pos, pos + chunkLen));
    pos += chunkLen;
  }
  blocks.push(adler);

  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', Buffer.concat(blocks)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const PNG_BLUE = createSolidPng(120, 80, 59, 130, 246);
const PNG_EMERALD = createSolidPng(120, 80, 16, 185, 129);
const PNG_AMBER = createSolidPng(120, 80, 245, 158, 11);
const PNG_ROSE = createSolidPng(120, 80, 244, 63, 94);
const PNG_TALL = createSolidPng(120, 240, 99, 102, 241);

function createDeferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function makeEmail(tag: string): string {
  return `resilient-${tag}-${Date.now()}-${Math.floor(Math.random() * 10000)}@example.com`;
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
  .serial('韧性媒体容错组件与固定几何占位防布局偏移 E2E 验收', () => {
    test('AC-1 & AC-2: 4 图宫格局部 404 保持布局并支持原地重试，筛选切换后错误态与 Alt 浮层完全重置', async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1280, height: 900 });
      await loginUser(page.request, makeEmail('ac12'), '韧性媒体验收员');

      const u1 = await uploadPng(page.request, 'g1.png', PNG_BLUE);
      const u2 = await uploadPng(page.request, 'g2.png', PNG_EMERALD);
      const u3 = await uploadPng(page.request, 'g3.png', PNG_AMBER);
      const u4 = await uploadPng(page.request, 'g4.png', PNG_ROSE);
      const runTagA = `容错测试A${Date.now().toString(36)}`;
      const runTagB = `容错测试B${Date.now().toString(36)}`;

      const postARes = await page.request.post('/api/posts', {
        data: {
          content: `四图宫格局部容错测试 #${runTagA}`,
          images: [
            { url: u1, alt: '第一张正常配图说明' },
            { url: u2, alt: '第二张配图：弱网容错占位测试' },
            { url: u3, alt: '' },
            { url: u4, alt: '' },
          ],
        },
      });
      expect(postARes.status()).toBe(201);

      const postBRes = await page.request.post('/api/posts', {
        data: {
          content: `切换筛选重置状态测试 #${runTagB}`,
          images: [
            { url: u1, alt: '新帖第一张配图' },
            { url: u3, alt: '新帖第二张配图' },
          ],
        },
      });
      expect(postBRes.status()).toBe(201);

      let u2Requests = 0;
      await page.route(`**${u2}*`, async (route) => {
        u2Requests += 1;
        if (u2Requests === 1) {
          await route.fulfill({ status: 404, body: 'Not Found' });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'image/png',
          body: PNG_EMERALD,
        });
      });

      await page.goto(`/topics/${encodeURIComponent(runTagA)}`);
      const cardA = page
        .locator('article')
        .filter({ hasText: `四图宫格局部容错测试 #${runTagA}` })
        .first();
      await expect(cardA).toBeVisible({ timeout: 10_000 });

      const gridA = cardA.getByTestId('post-images-grid');
      await expect(gridA).toHaveAttribute('data-image-count', '4');

      const errorTile = gridA.getByTestId('post-image-error-tile');
      await expect(errorTile).toHaveCount(1);
      await expect(errorTile).toHaveAttribute('data-image-index', '1');
      await expect(errorTile).toContainText('图片加载失败');
      await expect(errorTile.getByTestId('post-image-error-alt')).toContainText(
        '第二张配图：弱网容错占位测试',
      );
      await expect(gridA.locator('img')).toHaveCount(3);

      // Open ALT popover on image 0 to verify it stays on feed and resets on navigation
      await gridA.getByTestId('image-alt-badge').first().click();
      await expect(gridA.getByTestId('image-alt-popover')).toBeVisible();

      await cardA.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: '/tmp/pr-screenshot-grid-broken-tile.png',
        fullPage: false,
      });

      // Click retry button: must not trigger card navigation and must recover image 2
      const retryBtn = errorTile.getByTestId('post-image-retry-button');
      await retryBtn.click();
      expect(new URL(page.url()).pathname).toContain('/topics/');

      await expect(errorTile).toHaveCount(0, { timeout: 10_000 });
      await expect(gridA.locator('img')).toHaveCount(4);
      expect(u2Requests).toBeGreaterThanOrEqual(2);

      // Switch topic filter -> Post B must not inherit error tile or open ALT popover
      await page.goto(`/topics/${encodeURIComponent(runTagB)}`);
      const cardB = page
        .locator('article')
        .filter({ hasText: `切换筛选重置状态测试 #${runTagB}` })
        .first();
      await expect(cardB).toBeVisible({ timeout: 10_000 });
      await expect(cardB.getByTestId('post-image-error-tile')).toHaveCount(0);
      await expect(cardB.getByTestId('image-alt-popover')).toHaveCount(0);
      await expect(cardB.locator('img')).toHaveCount(2);

      expect(pageErrors).toEqual([]);
    });

    test('AC-3: PostDetailView 全图失败时，含外链回退 LinkPreview，无外链保留破图占位与重试入口', async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1280, height: 900 });
      await loginUser(page.request, makeEmail('ac3'), '详情回退验收员');

      const brokenUrl1 = await uploadPng(page.request, 'd1.png', PNG_BLUE);
      const brokenUrl2 = await uploadPng(page.request, 'd2.png', PNG_ROSE);
      const externalUrl = `https://detail-fallback.example.com/guide-${Date.now()}`;

      const postWithLinkRes = await page.request.post('/api/posts', {
        data: {
          content: `详情页全图失败回退外链测试 ${externalUrl}`,
          images: [
            { url: brokenUrl1, alt: '失效图1' },
            { url: brokenUrl2, alt: '失效图2' },
          ],
        },
      });
      expect(postWithLinkRes.status()).toBe(201);
      const postWithLink = (await postWithLinkRes.json()).post;

      const postNoLinkRes = await page.request.post('/api/posts', {
        data: {
          content: '详情页全图失败无外链保留占位测试',
          images: [{ url: brokenUrl1, alt: '无外链详情配图描述' }],
        },
      });
      expect(postNoLinkRes.status()).toBe(201);
      const postNoLink = (await postNoLinkRes.json()).post;

      await page.route(`**${brokenUrl1}*`, async (route) => {
        await route.fulfill({ status: 404, body: 'Not Found' });
      });
      await page.route(`**${brokenUrl2}*`, async (route) => {
        await route.fulfill({ status: 404, body: 'Not Found' });
      });
      await page.route('**/api/link-preview*', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            resolved: true,
            title: '详情页自动回退外链标题',
            description: '当所有配图失效时自动回退展示外链预览卡片',
            imageUrl: '',
            siteName: 'DetailFallback',
            host: 'detail-fallback.example.com',
          }),
        });
      });

      // 1) Post with external link falls back to LinkPreview
      await page.goto(`/posts/${postWithLink.id}`);
      const detailView1 = page.getByTestId('post-detail-view');
      await expect(detailView1).toBeVisible({ timeout: 10_000 });
      const fallbackCard = detailView1.getByTestId('link-preview-card');
      await expect(fallbackCard).toBeVisible({ timeout: 10_000 });
      await expect(fallbackCard).toContainText('详情页自动回退外链标题');
      await expect(detailView1.getByTestId('post-images-grid')).toHaveCount(0);

      // 2) Post without external link keeps broken-image placeholder and retry button
      await page.goto(`/posts/${postNoLink.id}`);
      const detailView2 = page.getByTestId('post-detail-view');
      await expect(detailView2).toBeVisible({ timeout: 10_000 });
      const detailErrorTile = detailView2.getByTestId('post-image-error-tile');
      await expect(detailErrorTile).toBeVisible({ timeout: 10_000 });
      await expect(detailErrorTile).toContainText('图片加载失败');
      await expect(
        detailErrorTile.getByTestId('post-image-error-alt'),
      ).toContainText('无外链详情配图描述');
      await expect(
        detailErrorTile.getByTestId('post-image-retry-button'),
      ).toBeVisible();

      await page.screenshot({
        path: '/tmp/pr-screenshot-detail-fallback.png',
        fullPage: false,
      });

      expect(pageErrors).toEqual([]);
    });

    test('AC-4: ImageLightboxDialog 切图呈现加载指示器、破图提示与 Alt 兜底，点击重试恢复显示', async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1280, height: 900 });
      await loginUser(page.request, makeEmail('ac4'), '灯箱容错验收员');

      const fastUrl = await uploadPng(page.request, 'lb1.png', PNG_BLUE);
      const slowUrl = await uploadPng(page.request, 'lb2.png', PNG_AMBER);
      const flakyUrl = await uploadPng(page.request, 'lb3.png', PNG_EMERALD);

      const postRes = await page.request.post('/api/posts', {
        data: {
          content: `灯箱慢加载与破图重试测试-${Date.now()}`,
          images: [
            { url: fastUrl, alt: '第一张快速图' },
            { url: slowUrl, alt: '第二张慢响应大图' },
            { url: flakyUrl, alt: '第三张大图：灯箱容错重试测试' },
          ],
        },
      });
      expect(postRes.status()).toBe(201);
      const post = (await postRes.json()).post;

      const slowImageGate = createDeferred();
      let flakyCount = 0;

      await page.route(`**${slowUrl}*`, async (route) => {
        await slowImageGate.promise;
        await route.fulfill({
          status: 200,
          contentType: 'image/png',
          body: PNG_AMBER,
        });
      });

      await page.route(`**${flakyUrl}*`, async (route) => {
        flakyCount += 1;
        const reqUrl = route.request().url();
        if (!reqUrl.includes('_retry=')) {
          await route.fulfill({ status: 404, body: 'Not Found' });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'image/png',
          body: PNG_EMERALD,
        });
      });

      await page.goto(`/posts/${post.id}`);
      const detailView = page.getByTestId('post-detail-view');
      await expect(detailView).toBeVisible({ timeout: 10_000 });

      // Open image 0 in lightbox
      await detailView.getByTestId('post-image-lightbox-trigger').click();
      const lightbox = page.getByTestId('image-lightbox-dialog');
      await expect(lightbox).toBeVisible();
      await expect(lightbox.getByTestId('lightbox-counter')).toHaveText(
        '1 / 3',
      );

      // Navigate to slow image 2 -> loading spinner must appear
      await page.keyboard.press('ArrowRight');
      await expect(lightbox.getByTestId('lightbox-counter')).toHaveText(
        '2 / 3',
      );
      await expect(lightbox.getByTestId('lightbox-loading')).toBeVisible();

      // Release slow image -> loading spinner disappears and image becomes visible
      slowImageGate.resolve();
      await expect(lightbox.getByTestId('lightbox-loading')).toHaveCount(0, {
        timeout: 10_000,
      });
      await expect(lightbox.getByTestId('lightbox-image')).toHaveClass(
        /opacity-100/,
      );

      // Navigate to flaky image 3 -> 404 triggers error panel with Alt, retry, and open-in-new-tab
      await page.keyboard.press('ArrowRight');
      await expect(lightbox.getByTestId('lightbox-counter')).toHaveText(
        '3 / 3',
      );
      const lbError = lightbox.getByTestId('lightbox-error');
      await expect(lbError).toBeVisible({ timeout: 10_000 });
      await expect(lbError).toContainText('原图加载失败');
      await expect(lbError.getByTestId('lightbox-error-alt')).toContainText(
        '第三张大图：灯箱容错重试测试',
      );
      await expect(lightbox.getByTestId('lightbox-open-new-tab')).toBeVisible();

      await page.screenshot({
        path: '/tmp/pr-screenshot-lightbox-error.png',
        fullPage: false,
      });

      // Retry in lightbox -> succeeds and displays image
      await lbError.getByTestId('lightbox-retry-button').click();
      await expect(lbError).toHaveCount(0, { timeout: 10_000 });
      await expect(lightbox.getByTestId('lightbox-image')).toHaveClass(
        /opacity-100/,
        { timeout: 10_000 },
      );
      expect(flakyCount).toBeGreaterThanOrEqual(2);

      expect(pageErrors).toEqual([]);
    });

    test('AC-5: 单图懒加载与 LinkPreview 异步加载封面图前后，容器高度变化为 0px 且下方帖子无垂直跳动', async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1280, height: 900 });
      await loginUser(page.request, makeEmail('ac5'), '零偏移验收员');

      const runId = Date.now().toString(36);
      const singleImgUrl = await uploadPng(
        page.request,
        `single-${runId}.png`,
        PNG_TALL,
      );
      const coverImgUrl = `https://cls-bench.example.com/covers/${runId}.png`;
      const linkUrl = `https://cls-bench.example.com/articles/${runId}`;

      // Create anchor post first (will appear below), then link post, then single-image post (at top)
      const anchorPostRes = await page.request.post('/api/posts', {
        data: { content: `CLS 锚点基准帖-${runId}` },
      });
      expect(anchorPostRes.status()).toBe(201);

      const linkPostRes = await page.request.post('/api/posts', {
        data: { content: `CLS 外链卡片测试帖-${runId} ${linkUrl}` },
      });
      expect(linkPostRes.status()).toBe(201);

      const singleImgPostRes = await page.request.post('/api/posts', {
        data: {
          content: `CLS 单图占位测试帖-${runId}`,
          images: [{ url: singleImgUrl, alt: '单图固定占位验收' }],
        },
      });
      expect(singleImgPostRes.status()).toBe(201);

      const singleImgGate = createDeferred();
      const linkMetaGate = createDeferred();

      await page.route(`**${singleImgUrl}*`, async (route) => {
        await singleImgGate.promise;
        await route.fulfill({
          status: 200,
          contentType: 'image/png',
          body: PNG_TALL,
        });
      });

      await page.route('**/api/link-preview*', async (route) => {
        const reqUrl = new URL(route.request().url());
        const target = reqUrl.searchParams.get('url') ?? '';
        if (target === linkUrl) {
          await linkMetaGate.promise;
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              ok: true,
              resolved: true,
              title: `固定高度外链标题 ${runId}`,
              description: '封面图加载完成后外框高度保持严格一致',
              imageUrl: coverImgUrl,
              siteName: 'CLSBench',
              host: 'cls-bench.example.com',
            }),
          });
          return;
        }
        await route.continue();
      });

      await page.route(coverImgUrl, async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'image/png',
          body: PNG_TALL,
        });
      });

      await page.goto('/');

      const singleImgCard = page
        .locator('article')
        .filter({ hasText: `CLS 单图占位测试帖-${runId}` })
        .first();
      const linkCardArticle = page
        .locator('article')
        .filter({ hasText: `CLS 外链卡片测试帖-${runId}` })
        .first();
      const anchorCard = page
        .locator('article')
        .filter({ hasText: `CLS 锚点基准帖-${runId}` })
        .first();

      await expect(singleImgCard).toBeVisible({ timeout: 10_000 });
      await expect(linkCardArticle).toBeVisible({ timeout: 10_000 });
      await expect(anchorCard).toBeVisible({ timeout: 10_000 });

      const singleGrid = singleImgCard.getByTestId('post-images-grid');
      const linkPreview = linkCardArticle.getByTestId('link-preview-card');

      // Confirm skeleton is shown before single image finishes loading
      await expect(singleGrid.getByTestId('post-image-skeleton')).toBeVisible();

      const singleGridBoxBefore = await singleGrid.boundingBox();
      const linkPreviewBoxBefore = await linkPreview.boundingBox();
      const anchorBoxBefore = await anchorCard.boundingBox();

      expect(singleGridBoxBefore).not.toBeNull();
      expect(linkPreviewBoxBefore).not.toBeNull();
      expect(anchorBoxBefore).not.toBeNull();
      expect(singleGridBoxBefore?.height ?? 0).toBeGreaterThan(200);
      expect(Math.round(linkPreviewBoxBefore?.height ?? 0)).toBe(96);

      // Release both single image and link preview metadata (with coverImageUrl)
      singleImgGate.resolve();
      linkMetaGate.resolve();

      // Wait for single image to load and skeleton to disappear
      await expect(singleGrid.getByTestId('post-image-skeleton')).toHaveCount(
        0,
        { timeout: 10_000 },
      );
      await expect(singleGrid.locator('img')).toHaveClass(/opacity-100/);

      // Wait for LinkPreview remote title and cover image to load
      await expect(linkPreview).toContainText(`固定高度外链标题 ${runId}`, {
        timeout: 10_000,
      });
      await expect(linkPreview.locator('img')).toHaveClass(/opacity-100/, {
        timeout: 10_000,
      });

      const singleGridBoxAfter = await singleGrid.boundingBox();
      const linkPreviewBoxAfter = await linkPreview.boundingBox();
      const anchorBoxAfter = await anchorCard.boundingBox();

      expect(singleGridBoxAfter).not.toBeNull();
      expect(linkPreviewBoxAfter).not.toBeNull();
      expect(anchorBoxAfter).not.toBeNull();

      const singleGridHeightDelta = Math.abs(
        (singleGridBoxAfter?.height ?? 0) - (singleGridBoxBefore?.height ?? 0),
      );
      const linkPreviewHeightDelta = Math.abs(
        (linkPreviewBoxAfter?.height ?? 0) -
          (linkPreviewBoxBefore?.height ?? 0),
      );
      const anchorYDelta = Math.abs(
        (anchorBoxAfter?.y ?? 0) - (anchorBoxBefore?.y ?? 0),
      );

      expect(singleGridHeightDelta).toBe(0);
      expect(linkPreviewHeightDelta).toBe(0);
      expect(anchorYDelta).toBe(0);

      await linkCardArticle.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: '/tmp/pr-screenshot-fixed-cls-feed.png',
        fullPage: false,
      });

      expect(pageErrors).toEqual([]);
    });
  });
