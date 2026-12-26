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

const PNG_BANNER = createSolidPng(600, 200, 37, 99, 235);
const PNG_AVATAR = createSolidPng(120, 120, 16, 185, 129);
const PNG_TALL = createSolidPng(120, 240, 99, 102, 241);
const PNG_SQUARE = createSolidPng(160, 160, 245, 158, 11);

function createDeferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function makeEmail(tag: string): string {
  return `img-lcp-cls-${tag}-${Date.now()}-${Math.floor(Math.random() * 10000)}@example.com`;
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
  const sendBody = await sendRes.json();
  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendBody.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyBody = await verifyRes.json();
  return verifyBody.user;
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
  .serial('个人主页横幅、全局头像与私信单图 LCP/CLS 图片属性回归测试', () => {
    test('个人主页横幅与首屏头像具备 LCP 优先属性，信息流头像、引用卡片与链接预览具备懒加载/尺寸/异步解码属性', async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1280, height: 900 });
      const runTag = `lcpcls${Date.now().toString(36)}`;
      const user = await loginUser(
        page.request,
        makeEmail('profile'),
        `图像性能验收员${runTag.slice(-4)}`,
      );

      const bannerUrl = await uploadPng(
        page.request,
        'profile-banner.png',
        PNG_BANNER,
      );
      const avatarUrl = await uploadPng(
        page.request,
        'profile-avatar.png',
        PNG_AVATAR,
      );
      const postImgUrl = await uploadPng(
        page.request,
        'quoted-thumb.png',
        PNG_SQUARE,
      );

      const patchRes = await page.request.patch('/api/auth/profile', {
        data: {
          bannerUrl,
          avatarUrl,
          bio: '验证首屏横幅 LCP、全局头像懒加载与异步解码属性。',
        },
      });
      expect(patchRes.status()).toBe(200);

      // Seed a post with an image, then a quoting post + link preview post in the same topic
      const basePostRes = await page.request.post('/api/posts', {
        data: {
          content: `被引用的原帖 #${runTag}`,
          images: [{ url: postImgUrl, alt: '引用缩略图' }],
        },
      });
      expect(basePostRes.status()).toBe(201);
      const basePostBody = await basePostRes.json();
      const basePostId = basePostBody.post?.id ?? basePostBody.id;
      expect(basePostId).toBeTruthy();

      const linkUrl = `https://img-attr-check.example.com/article/${runTag}`;
      const coverImgUrl = `https://img-attr-check.example.com/cover/${runTag}.png`;

      const quotePostRes = await page.request.post('/api/posts', {
        data: {
          content: `引用与外链验证帖 #${runTag} ${linkUrl}`,
          quotedPostId: basePostId,
        },
      });
      expect(quotePostRes.status()).toBe(201);

      await page.route('**/api/link-preview*', async (route) => {
        const reqUrl = new URL(route.request().url());
        if (reqUrl.searchParams.get('url') === linkUrl) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              ok: true,
              resolved: true,
              title: `异步解码外链标题 ${runTag}`,
              description: '验证 LinkPreview 封面图具备 decoding="async"',
              imageUrl: coverImgUrl,
              siteName: 'PerfCheck',
              host: 'img-attr-check.example.com',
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
          body: PNG_SQUARE,
        });
      });

      // 1. Check profile page banner & xl avatar
      await page.goto(`/users/${user.id}`, { waitUntil: 'domcontentloaded' });

      const bannerImg = page.getByTestId('profile-banner').locator('img');
      await expect(bannerImg).toBeVisible({ timeout: 10_000 });
      await expect(bannerImg).toHaveAttribute('loading', 'eager');
      await expect(bannerImg).toHaveAttribute('fetchpriority', 'high');
      await expect(bannerImg).toHaveAttribute('decoding', 'async');

      const xlAvatarImg = page
        .locator('section')
        .first()
        .locator('span.h-20.w-20 img')
        .first();
      await expect(xlAvatarImg).toBeVisible({ timeout: 10_000 });
      await expect(xlAvatarImg).toHaveAttribute('loading', 'eager');
      await expect(xlAvatarImg).toHaveAttribute('decoding', 'async');
      await expect(xlAvatarImg).toHaveAttribute('width', '80');
      await expect(xlAvatarImg).toHaveAttribute('height', '80');

      await expect
        .poll(
          () =>
            bannerImg.evaluate(
              (el) =>
                (el as HTMLImageElement).complete &&
                (el as HTMLImageElement).naturalWidth > 0,
            ),
          { timeout: 10_000 },
        )
        .toBe(true);
      await expect
        .poll(
          () =>
            xlAvatarImg.evaluate(
              (el) =>
                (el as HTMLImageElement).complete &&
                (el as HTMLImageElement).naturalWidth > 0,
            ),
          { timeout: 10_000 },
        )
        .toBe(true);

      await page.screenshot({
        path: '/tmp/pr-screenshot-profile-banner-lcp.png',
        fullPage: false,
      });

      // 2. Check feed AvatarBadge, QuotedPostCard, and LinkPreview attributes
      await page.goto(`/topics/${encodeURIComponent(runTag)}`, {
        waitUntil: 'domcontentloaded',
      });

      const quoteCard = page
        .locator('article')
        .filter({ hasText: `引用与外链验证帖 #${runTag}` })
        .first();
      await expect(quoteCard).toBeVisible({ timeout: 10_000 });

      const avatarChecks = await quoteCard.evaluate((card) => {
        const imgs = Array.from(card.querySelectorAll('span.rounded-full img'));
        return imgs.map((img) => {
          const span = img.closest('span');
          const cls = span?.className ?? '';
          const expectedSize = cls.includes('h-20')
            ? '80'
            : cls.includes('h-10')
              ? '40'
              : cls.includes('h-8')
                ? '32'
                : '24';
          return {
            loading: img.getAttribute('loading'),
            decoding: img.getAttribute('decoding'),
            width: img.getAttribute('width'),
            height: img.getAttribute('height'),
            expectedSize,
          };
        });
      });

      expect(avatarChecks.length).toBeGreaterThan(0);
      for (const item of avatarChecks) {
        expect(item.loading).toBe('lazy');
        expect(item.decoding).toBe('async');
        expect(item.width).toBe(item.expectedSize);
        expect(item.height).toBe(item.expectedSize);
      }

      // Verify QuotedPostCard thumbnail has decoding="async"
      const quotedImg = quoteCard.locator('img[alt="引用缩略图"]');
      await expect(quotedImg).toBeVisible({ timeout: 10_000 });
      await expect(quotedImg).toHaveAttribute('loading', 'lazy');
      await expect(quotedImg).toHaveAttribute('decoding', 'async');

      // Verify LinkPreview cover image has decoding="async"
      const linkPreviewCard = quoteCard.getByTestId('link-preview-card');
      await expect(linkPreviewCard).toContainText(
        `异步解码外链标题 ${runTag}`,
        {
          timeout: 10_000,
        },
      );
      const linkCoverImg = linkPreviewCard.locator('img');
      await expect(linkCoverImg).toHaveAttribute('loading', 'lazy');
      await expect(linkCoverImg).toHaveAttribute('decoding', 'async');

      expect(pageErrors).toEqual([]);
    });

    test('私信单图容器在图片加载前后高度差为 0px、无正向 CLS 增量，且保留灯箱交互', async ({
      browser,
    }) => {
      const suffix = Date.now().toString().slice(-5);
      const ctxAlice = await browser.newContext({
        viewport: { width: 1280, height: 820 },
      });
      const ctxBob = await browser.newContext({
        viewport: { width: 1280, height: 820 },
      });

      try {
        const pageAlice = await ctxAlice.newPage();
        const pageErrors: string[] = [];
        pageAlice.on('pageerror', (err) => pageErrors.push(err.message));

        const alice = await loginUser(
          ctxAlice.request,
          makeEmail('dm-alice'),
          `私信占位艾丽${suffix}`,
        );
        const bob = await loginUser(
          ctxBob.request,
          makeEmail('dm-bob'),
          `私信占位鲍勃${suffix}`,
        );

        // Mutual follow so messages land in primary inbox
        expect(
          (await ctxAlice.request.post(`/api/users/${bob.id}/follow`)).status(),
        ).toBe(200);
        expect(
          (await ctxBob.request.post(`/api/users/${alice.id}/follow`)).status(),
        ).toBe(200);

        const dmImgUrl = await uploadPng(
          ctxBob.request,
          `dm-tall-${suffix}.png`,
          PNG_TALL,
        );

        const imgMsgRes = await ctxBob.request.post(
          `/api/messages/with/${alice.id}`,
          {
            data: {
              content: `单图防偏移验收消息-${suffix}`,
              images: [dmImgUrl],
            },
          },
        );
        expect(imgMsgRes.status()).toBe(201);
        const imgMsgBody = await imgMsgRes.json();
        const imgMsgId = imgMsgBody.message?.id ?? imgMsgBody.id;
        expect(imgMsgId).toBeTruthy();

        const anchorMsgRes = await ctxBob.request.post(
          `/api/messages/with/${alice.id}`,
          {
            data: {
              content: `单图下方锚点消息-${suffix}`,
            },
          },
        );
        expect(anchorMsgRes.status()).toBe(201);

        const dmImgGate = createDeferred();
        await pageAlice.route(`**${dmImgUrl}*`, async (route) => {
          await dmImgGate.promise;
          await route.fulfill({
            status: 200,
            contentType: 'image/png',
            body: PNG_TALL,
          });
        });

        await pageAlice.goto('/messages', { waitUntil: 'domcontentloaded' });
        await pageAlice
          .getByTestId('messages-conversation-list')
          .getByRole('button', { name: new RegExp(bob.nickname) })
          .click();

        const chatPane = pageAlice.getByTestId('messages-chat-pane');
        await expect(chatPane).toBeVisible({ timeout: 10_000 });

        const imgButton = chatPane.getByTestId(`dm-msg-image-${imgMsgId}-0`);
        await expect(imgButton).toBeVisible({ timeout: 10_000 });

        const dmImg = imgButton.locator('img');
        await expect(dmImg).toHaveAttribute('loading', 'lazy');
        await expect(dmImg).toHaveAttribute('decoding', 'async');

        // Confirm image has not finished loading yet and container already has deterministic height
        const beforeState = await imgButton.evaluate((btn) => {
          const img = btn.querySelector('img');
          const rect = btn.getBoundingClientRect();
          const win = window as unknown as {
            __dmClsTotal?: number;
            __dmClsObserver?: PerformanceObserver;
          };
          win.__dmClsTotal = 0;
          const observer = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              const ls = entry as PerformanceEntry & {
                value?: number;
                hadRecentInput?: boolean;
              };
              if (!ls.hadRecentInput && typeof ls.value === 'number') {
                win.__dmClsTotal = (win.__dmClsTotal ?? 0) + ls.value;
              }
            }
          });
          observer.observe({ type: 'layout-shift', buffered: false });
          win.__dmClsObserver = observer;
          return {
            height: rect.height,
            width: rect.width,
            complete: img ? img.complete && img.naturalWidth > 0 : false,
          };
        });

        expect(beforeState.complete).toBe(false);
        expect(beforeState.width).toBeGreaterThan(200);
        expect(beforeState.height).toBeGreaterThan(150);

        // Release DM image and wait for decode + paint
        dmImgGate.resolve();

        await expect
          .poll(
            () =>
              dmImg.evaluate(
                (el) =>
                  (el as HTMLImageElement).complete &&
                  (el as HTMLImageElement).naturalWidth > 0,
              ),
            { timeout: 10_000 },
          )
          .toBe(true);

        const afterState = await imgButton.evaluate(async (btn) => {
          await new Promise<void>((r) =>
            requestAnimationFrame(() => requestAnimationFrame(() => r())),
          );
          const rect = btn.getBoundingClientRect();
          const win = window as unknown as {
            __dmClsTotal?: number;
            __dmClsObserver?: PerformanceObserver;
          };
          win.__dmClsObserver?.disconnect();
          return {
            height: rect.height,
            width: rect.width,
            clsTotal: win.__dmClsTotal ?? 0,
          };
        });

        expect(Math.abs(afterState.height - beforeState.height)).toBe(0);
        expect(Math.abs(afterState.width - beforeState.width)).toBe(0);
        expect(afterState.clsTotal).toBe(0);

        await pageAlice.screenshot({
          path: '/tmp/pr-screenshot-dm-single-image-cls.png',
          fullPage: false,
        });

        // Verify clicking the single DM image still opens the lightbox
        await imgButton.click();
        await expect(pageAlice.getByTestId('lightbox-image')).toBeVisible({
          timeout: 10_000,
        });

        expect(pageErrors).toEqual([]);
      } finally {
        await ctxAlice.close();
        await ctxBob.close();
      }
    });
  });
