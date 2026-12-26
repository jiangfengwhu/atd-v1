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

const PNG_BLUE = createSolidPng(200, 150, 37, 99, 235);
const PNG_EMERALD = createSolidPng(160, 120, 16, 185, 129);
const PNG_AMBER = createSolidPng(160, 120, 245, 158, 11);

function makeEmail(tag: string): string {
  return `dm-img-fallback-${tag}-${Date.now()}-${Math.floor(Math.random() * 10000)}@example.com`;
}

async function loginUser(
  request: APIRequestContext,
  email: string,
  nickname: string,
): Promise<{ id: string; nickname: string }> {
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
  .serial('私信单图占位、破图重试与 ProtectedThumbnail 降级 E2E 验收', () => {
    test('私信单图/多图破图展示降级卡片、阻止打开灯箱并支持原地重试恢复，且分享卡片与通知缩略图破图无嵌套按钮', async ({
      browser,
    }) => {
      const suffix = Date.now().toString(36);
      const ctxAlice = await browser.newContext({
        viewport: { width: 1280, height: 860 },
      });
      const ctxBob = await browser.newContext({
        viewport: { width: 1280, height: 860 },
      });

      try {
        const pageAlice = await ctxAlice.newPage();
        const pageErrors: string[] = [];
        pageAlice.on('pageerror', (err) => pageErrors.push(err.message));

        const alice = await loginUser(
          ctxAlice.request,
          makeEmail('alice'),
          `私信容错艾丽${suffix.slice(-4)}`,
        );
        const bob = await loginUser(
          ctxBob.request,
          makeEmail('bob'),
          `私信容错鲍勃${suffix.slice(-4)}`,
        );

        // Mutual follow so messages land directly in primary inbox
        expect(
          (await ctxAlice.request.post(`/api/users/${bob.id}/follow`)).status(),
        ).toBe(200);
        expect(
          (await ctxBob.request.post(`/api/users/${alice.id}/follow`)).status(),
        ).toBe(200);

        const singleImgUrl = await uploadPng(
          ctxBob.request,
          `dm-single-${suffix}.png`,
          PNG_BLUE,
        );
        const multiBrokenUrl = await uploadPng(
          ctxBob.request,
          `dm-multi-broken-${suffix}.png`,
          PNG_EMERALD,
        );
        const multiHealthyUrl = await uploadPng(
          ctxBob.request,
          `dm-multi-healthy-${suffix}.png`,
          PNG_AMBER,
        );
        const sharedNormalThumbUrl = await uploadPng(
          ctxBob.request,
          `shared-normal-thumb-${suffix}.png`,
          PNG_BLUE,
        );
        const sharedCwThumbUrl = await uploadPng(
          ctxBob.request,
          `shared-cw-thumb-${suffix}.png`,
          PNG_AMBER,
        );
        const notifThumbUrl = await uploadPng(
          ctxAlice.request,
          `notif-thumb-${suffix}.png`,
          PNG_EMERALD,
        );

        // Create two posts by Bob to share into DM (1 normal, 1 CW + sensitive)
        const normalPostRes = await ctxBob.request.post('/api/posts', {
          data: {
            content: `私信分享普通动态-${suffix}`,
            images: [{ url: sharedNormalThumbUrl, alt: '普通分享缩略图' }],
            imageUrl: sharedNormalThumbUrl,
          },
        });
        expect(normalPostRes.status()).toBe(201);
        const normalPostId = (await normalPostRes.json()).post.id as string;

        const cwPostRes = await ctxBob.request.post('/api/posts', {
          data: {
            content: `绝密剧透正文-${suffix}`,
            contentWarning: `剧透预警-${suffix}`,
            isSensitive: true,
            images: [{ url: sharedCwThumbUrl, alt: '剧透原图描述' }],
            imageUrl: sharedCwThumbUrl,
          },
        });
        expect(cwPostRes.status()).toBe(201);
        const cwPostId = (await cwPostRes.json()).post.id as string;

        // Create a post by Alice and have Bob like it so Alice gets a notification with thumbnail
        const alicePostRes = await ctxAlice.request.post('/api/posts', {
          data: {
            content: `通知缩略图破图验收帖-${suffix}`,
            images: [{ url: notifThumbUrl, alt: '通知配图' }],
            imageUrl: notifThumbUrl,
          },
        });
        expect(alicePostRes.status()).toBe(201);
        const alicePostId = (await alicePostRes.json()).post.id as string;
        expect(
          (
            await ctxBob.request.post(`/api/posts/${alicePostId}/like`)
          ).status(),
        ).toBe(200);

        // Bob sends: (1) single-image DM, (2) 2-image DM, (3) shared normal post, (4) shared CW post
        const singleMsgRes = await ctxBob.request.post(
          `/api/messages/with/${alice.id}`,
          {
            data: {
              content: `单图破图重试消息-${suffix}`,
              images: [singleImgUrl],
            },
          },
        );
        expect(singleMsgRes.status()).toBe(201);
        const singleMsgId = (await singleMsgRes.json()).message.id as string;

        const multiMsgRes = await ctxBob.request.post(
          `/api/messages/with/${alice.id}`,
          {
            data: {
              content: `多图局部破图消息-${suffix}`,
              images: [multiBrokenUrl, multiHealthyUrl],
            },
          },
        );
        expect(multiMsgRes.status()).toBe(201);
        const multiMsgId = (await multiMsgRes.json()).message.id as string;

        const shareNormalRes = await ctxBob.request.post(
          `/api/posts/${normalPostId}/share-dm`,
          { data: { recipientIds: [alice.id] } },
        );
        expect(shareNormalRes.status()).toBe(201);
        const shareNormalMsgId = (await shareNormalRes.json()).messages[0]
          .id as string;

        const shareCwRes = await ctxBob.request.post(
          `/api/posts/${cwPostId}/share-dm`,
          { data: { recipientIds: [alice.id] } },
        );
        expect(shareCwRes.status()).toBe(201);
        const shareCwMsgId = (await shareCwRes.json()).messages[0].id as string;

        // Intercept image requests: fail first attempt for singleImgUrl & multiBrokenUrl, recover on _retry=1
        const singleRequestedUrls: string[] = [];
        await pageAlice.route(`**${singleImgUrl}*`, async (route) => {
          const reqUrl = route.request().url();
          singleRequestedUrls.push(reqUrl);
          if (!reqUrl.includes('_retry=')) {
            await route.fulfill({ status: 404, body: 'Not Found' });
            return;
          }
          await route.fulfill({
            status: 200,
            contentType: 'image/png',
            body: PNG_BLUE,
          });
        });

        await pageAlice.route(`**${multiBrokenUrl}*`, async (route) => {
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

        // Always fail shared-post & notification thumbnails to test ProtectedThumbnail fallback
        await pageAlice.route(`**${sharedNormalThumbUrl}*`, async (route) => {
          await route.fulfill({ status: 404, body: 'Not Found' });
        });
        await pageAlice.route(`**${sharedCwThumbUrl}*`, async (route) => {
          await route.fulfill({ status: 404, body: 'Not Found' });
        });
        await pageAlice.route(`**${notifThumbUrl}*`, async (route) => {
          await route.fulfill({ status: 404, body: 'Not Found' });
        });

        await pageAlice.goto('/messages', { waitUntil: 'domcontentloaded' });
        await pageAlice
          .getByTestId('messages-conversation-list')
          .getByRole('button', { name: new RegExp(bob.nickname) })
          .click();

        const chatPane = pageAlice.getByTestId('messages-chat-pane');
        await expect(chatPane).toBeVisible({ timeout: 10_000 });

        // 1. Single DM image shows error card with reserved height and blocks lightbox
        const singleErrorCard = chatPane.getByTestId(
          `dm-msg-image-error-${singleMsgId}-0`,
        );
        await expect(singleErrorCard).toBeVisible({ timeout: 10_000 });
        await expect(singleErrorCard).toContainText('图片加载失败');
        const singleErrorRect = await singleErrorCard.boundingBox();
        expect(singleErrorRect?.width ?? 0).toBeGreaterThan(200);
        expect(singleErrorRect?.height ?? 0).toBeGreaterThan(150);

        // Clicking non-retry area of error card must NOT open lightbox
        await singleErrorCard.getByText('图片加载失败').click();
        await expect(pageAlice.getByTestId('lightbox-image')).toHaveCount(0);

        // 2. Multi-image DM: tile 0 shows error card, tile 1 remains healthy
        const multiErrorCard = chatPane.getByTestId(
          `dm-msg-image-error-${multiMsgId}-0`,
        );
        await expect(multiErrorCard).toBeVisible({ timeout: 10_000 });
        const multiHealthyBtn = chatPane.getByTestId(
          `dm-msg-image-${multiMsgId}-1`,
        );
        await expect(multiHealthyBtn).toBeVisible();

        // 3. Shared post cards: ProtectedThumbnail degrades cleanly without <img> or nested <button>
        const normalShareCard = chatPane.getByTestId(
          `dm-shared-post-card-${shareNormalMsgId}`,
        );
        await expect(normalShareCard).toBeVisible();
        await expect(
          normalShareCard.getByTestId('protected-thumbnail-fallback'),
        ).toBeVisible();
        await expect(normalShareCard.locator('img')).toHaveCount(0);
        await expect(normalShareCard.locator('button')).toHaveCount(0);

        const cwShareCard = chatPane.getByTestId(
          `dm-shared-post-card-${shareCwMsgId}`,
        );
        await expect(cwShareCard).toBeVisible();
        const cwThumb = cwShareCard.getByTestId('protected-thumbnail-blur');
        await expect(cwThumb).toHaveAttribute('data-sensitive-blurred', 'true');
        await expect(cwThumb).toHaveAttribute('data-image-error', 'true');
        await expect(
          cwThumb.getByTestId('protected-thumbnail-fallback'),
        ).toBeVisible();
        await expect(cwThumb.locator('img')).toHaveCount(0);
        await expect(cwShareCard.locator('button')).toHaveCount(0);

        await pageAlice.screenshot({
          path: '/tmp/pr-dm-image-error-fallback.png',
          fullPage: false,
        });

        // 4. Retry single DM image -> _retry=1 requested, image recovers, clicking opens lightbox
        await chatPane
          .getByTestId(`dm-msg-image-retry-${singleMsgId}-0`)
          .click();
        const recoveredSingleBtn = chatPane.getByTestId(
          `dm-msg-image-${singleMsgId}-0`,
        );
        await expect(recoveredSingleBtn).toBeVisible({ timeout: 10_000 });
        await expect
          .poll(() => singleRequestedUrls.some((u) => u.includes('_retry=1')))
          .toBe(true);
        await expect
          .poll(() =>
            recoveredSingleBtn
              .locator('img')
              .evaluate(
                (el) =>
                  (el as HTMLImageElement).complete &&
                  (el as HTMLImageElement).naturalWidth > 0,
              ),
          )
          .toBe(true);

        // Retry broken tile in multi-image DM as well
        await chatPane
          .getByTestId(`dm-msg-image-retry-${multiMsgId}-0`)
          .click();
        const recoveredMultiBtn = chatPane.getByTestId(
          `dm-msg-image-${multiMsgId}-0`,
        );
        await expect(recoveredMultiBtn).toBeVisible({ timeout: 10_000 });
        await expect
          .poll(() =>
            recoveredMultiBtn
              .locator('img')
              .evaluate(
                (el) =>
                  (el as HTMLImageElement).complete &&
                  (el as HTMLImageElement).naturalWidth > 0,
              ),
          )
          .toBe(true);

        await pageAlice.screenshot({
          path: '/tmp/pr-dm-image-recovered.png',
          fullPage: false,
        });

        await cwShareCard.scrollIntoViewIfNeeded();
        await pageAlice.screenshot({
          path: '/tmp/pr-dm-shared-thumbnail-fallback.png',
          fullPage: false,
        });

        await recoveredSingleBtn.scrollIntoViewIfNeeded();

        // Clicking recovered single image now opens lightbox
        await recoveredSingleBtn.click();
        await expect(pageAlice.getByTestId('lightbox-image')).toBeVisible({
          timeout: 10_000,
        });
        await pageAlice.keyboard.press('Escape');

        // 5. NotificationsView: ProtectedThumbnail degrades cleanly on broken image
        await pageAlice.goto('/notifications', {
          waitUntil: 'domcontentloaded',
        });
        const notifFallback = pageAlice
          .getByTestId('protected-thumbnail-fallback')
          .first();
        await expect(notifFallback).toBeVisible({ timeout: 10_000 });
        const notifThumb = pageAlice.getByTestId('protected-thumbnail').first();
        await expect(notifThumb).toHaveAttribute('data-image-error', 'true');
        await expect(notifThumb.locator('img')).toHaveCount(0);
        await expect(notifThumb.locator('button')).toHaveCount(0);

        expect(pageErrors).toEqual([]);
      } finally {
        await ctxAlice.close();
        await ctxBob.close();
      }
    });
  });
