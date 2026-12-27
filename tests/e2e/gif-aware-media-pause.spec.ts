import { type APIRequestContext, expect, test } from '@playwright/test';

// Minimal valid 2-frame animated 2x2 GIF89a (red frame -> blue frame, infinite loop)
const SAMPLE_ANIMATED_GIF_BASE64 =
  'R0lGODlhAgACAIAAAP8AAAAAACH5BAEAAAEALAAAAAACAAIAAAICjF8AOw==';

function makeEmail(tag: string) {
  return `gif-pause-${tag}-${Date.now()}-${Math.floor(Math.random() * 10000)}@example.com`;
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
  return verifyRes.json() as Promise<{
    ok: boolean;
    user: { id: string; nickname: string };
  }>;
}

async function uploadGif(
  request: APIRequestContext,
  name: string,
): Promise<string> {
  const uploadRes = await request.post('/api/uploads', {
    multipart: {
      file: {
        name,
        mimeType: 'image/gif',
        buffer: Buffer.from(SAMPLE_ANIMATED_GIF_BASE64, 'base64'),
      },
    },
  });
  expect(uploadRes.status()).toBe(201);
  const body = (await uploadRes.json()) as { url: string };
  expect(body.url).toMatch(/^\/api\/uploads\//);
  return body.url;
}

async function uploadPng(
  page: import('@playwright/test').Page,
  name: string,
): Promise<string> {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(0, 0, 160, 160);
    return canvas.toDataURL('image/png').split(',')[1] ?? '';
  });
  const uploadRes = await page.request.post('/api/uploads', {
    multipart: {
      file: {
        name,
        mimeType: 'image/png',
        buffer: Buffer.from(base64, 'base64'),
      },
    },
  });
  expect(uploadRes.status()).toBe(201);
  const body = (await uploadRes.json()) as { url: string };
  expect(body.url).toMatch(/^\/api\/uploads\//);
  return body.url;
}

test.describe('全站 GIF 静态首帧暂停（信息流模糊态、引用缩略图、个人主页媒体墙）', () => {
  test('关闭自动播放或开启减弱动画后，全站媒体墙、引用卡片与模糊遮罩均冻结首帧并支持实时切换', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const suffix = Date.now().toString().slice(-4);
    const auth = await loginUser(
      page.request,
      makeEmail('author'),
      `动图测试${suffix}`,
    );
    const userId = auth.user.id;

    // 1. Set autoplayGifs=false, reduceMotion='off', mediaDisplayMode='hide_sensitive'
    const a11yOffRes = await page.request.put('/api/users/me/accessibility', {
      data: { autoplayGifs: false, reduceMotion: 'off' },
    });
    expect(a11yOffRes.status()).toBe(200);

    const displayRes = await page.request.put(
      '/api/users/me/display-preferences',
      {
        data: { mediaDisplayMode: 'hide_sensitive' },
      },
    );
    expect(displayRes.status()).toBe(200);

    await page.goto('/');
    const [normalGifUrl, sensitiveGifUrl, staticPngUrl] = await Promise.all([
      uploadGif(page.request, 'normal.gif'),
      uploadGif(page.request, 'sensitive.gif'),
      uploadPng(page, 'static.png'),
    ]);

    // 2. Create normal GIF post, sensitive GIF post, static PNG post, and two quoting posts
    const normalGifMarker = `正常GIF动态-${suffix}`;
    const normalGifPostRes = await page.request.post('/api/posts', {
      data: {
        content: normalGifMarker,
        images: [{ url: normalGifUrl, alt: '正常动图' }],
      },
    });
    expect(normalGifPostRes.status()).toBe(201);
    const normalGifPostId = (await normalGifPostRes.json()).post.id as string;

    const sensitiveGifMarker = `敏感GIF动态-${suffix}`;
    const sensitiveGifPostRes = await page.request.post('/api/posts', {
      data: {
        content: sensitiveGifMarker,
        images: [{ url: sensitiveGifUrl, alt: '敏感动图' }],
        isSensitive: true,
      },
    });
    expect(sensitiveGifPostRes.status()).toBe(201);
    const sensitiveGifPostId = (await sensitiveGifPostRes.json()).post
      .id as string;

    const staticPngMarker = `静态PNG动态-${suffix}`;
    const staticPngPostRes = await page.request.post('/api/posts', {
      data: {
        content: staticPngMarker,
        images: [{ url: staticPngUrl, alt: '静态图片' }],
      },
    });
    expect(staticPngPostRes.status()).toBe(201);
    const staticPngPostId = (await staticPngPostRes.json()).post.id as string;

    const quoteNormalMarker = `引用正常GIF-${suffix}`;
    const quoteNormalRes = await page.request.post('/api/posts', {
      data: {
        content: quoteNormalMarker,
        quotedPostId: normalGifPostId,
      },
    });
    expect(quoteNormalRes.status()).toBe(201);

    const quoteSensitiveMarker = `引用敏感GIF-${suffix}`;
    const quoteSensitiveRes = await page.request.post('/api/posts', {
      data: {
        content: quoteSensitiveMarker,
        quotedPostId: sensitiveGifPostId,
      },
    });
    expect(quoteSensitiveRes.status()).toBe(201);

    // 3. Verify feed: PostImagesGrid blurred state + QuotedPostCard normal & blurred states
    await page.goto('/');

    const sensitiveCard = page
      .locator('article')
      .filter({ hasText: sensitiveGifMarker, hasNotText: quoteSensitiveMarker })
      .first();
    await expect(sensitiveCard).toBeVisible({ timeout: 15000 });
    await expect(
      sensitiveCard.getByTestId('sensitive-media-overlay'),
    ).toBeVisible();
    const blurredGridCanvas = sensitiveCard.getByTestId('gif-static-canvas');
    await expect(blurredGridCanvas).toBeVisible({ timeout: 10000 });
    await expect(blurredGridCanvas).toHaveClass(/blur-2xl/);
    await expect(blurredGridCanvas).toHaveClass(/scale-105/);
    await expect(sensitiveCard.locator('img[alt="敏感动图"]')).toBeHidden();
    await expect(sensitiveCard.getByTestId('gif-play-toggle')).toHaveCount(0);

    const quoteNormalCard = page
      .locator('article')
      .filter({ hasText: quoteNormalMarker })
      .first()
      .getByTestId('quoted-post-card');
    await expect(quoteNormalCard).toBeVisible({ timeout: 15000 });
    await expect(quoteNormalCard.getByTestId('gif-static-canvas')).toBeVisible({
      timeout: 10000,
    });
    await expect(quoteNormalCard.locator('img[alt="正常动图"]')).toBeHidden();
    await expect(
      quoteNormalCard.getByTestId('quoted-post-gif-badge'),
    ).toBeVisible();

    const quoteSensitiveCard = page
      .locator('article')
      .filter({ hasText: quoteSensitiveMarker })
      .first()
      .getByTestId('quoted-post-card');
    await expect(quoteSensitiveCard).toBeVisible({ timeout: 15000 });
    const quoteSensitiveCanvas =
      quoteSensitiveCard.getByTestId('gif-static-canvas');
    await expect(quoteSensitiveCanvas).toBeVisible({ timeout: 10000 });
    await expect(quoteSensitiveCanvas).toHaveClass(/blur-md/);
    await expect(
      quoteSensitiveCard.locator('img[alt="敏感动图"]'),
    ).toBeHidden();
    await expect(
      quoteSensitiveCard.getByTestId('quoted-post-gif-badge'),
    ).toHaveCount(0);

    await page.screenshot({
      path: '/tmp/gif-pause-feed-and-quote.png',
      fullPage: false,
    });

    // 4. Verify ProfileView media wall: normal GIF, blurred sensitive GIF, and static PNG
    await page.goto(`/users/${userId}`);
    const mediaTab = page.getByRole('tab', { name: /媒体/ });
    await expect(mediaTab).toBeVisible({ timeout: 15000 });
    await mediaTab.click();

    const mediaGrid = page.getByTestId('profile-media-grid');
    await expect(mediaGrid).toBeVisible({ timeout: 15000 });

    const normalGifTile = mediaGrid.locator(
      `[data-testid="profile-media-tile"][data-post-id="${normalGifPostId}"]`,
    );
    await expect(normalGifTile).toBeVisible();
    await expect(normalGifTile.getByTestId('gif-static-canvas')).toBeVisible({
      timeout: 10000,
    });
    await expect(normalGifTile.locator('img')).toBeHidden();
    await expect(
      normalGifTile.getByTestId('profile-media-gif-badge'),
    ).toBeVisible();

    const sensitiveGifTile = mediaGrid.locator(
      `[data-testid="profile-media-tile"][data-post-id="${sensitiveGifPostId}"]`,
    );
    await expect(sensitiveGifTile).toBeVisible();
    await expect(
      sensitiveGifTile.getByTestId('profile-media-sensitive-overlay'),
    ).toBeVisible();
    const sensitiveTileCanvas =
      sensitiveGifTile.getByTestId('gif-static-canvas');
    await expect(sensitiveTileCanvas).toBeVisible({ timeout: 10000 });
    await expect(sensitiveTileCanvas).toHaveClass(/blur-xl/);
    await expect(sensitiveGifTile.locator('img')).toBeHidden();
    await expect(
      sensitiveGifTile.getByTestId('profile-media-gif-badge'),
    ).toHaveCount(0);

    const staticPngTile = mediaGrid.locator(
      `[data-testid="profile-media-tile"][data-post-id="${staticPngPostId}"]`,
    );
    await expect(staticPngTile).toBeVisible();
    await expect(staticPngTile.locator('img')).toBeVisible();
    await expect(staticPngTile.getByTestId('gif-static-canvas')).toHaveCount(0);
    await expect(
      staticPngTile.getByTestId('profile-media-gif-badge'),
    ).toHaveCount(0);

    await page.screenshot({
      path: '/tmp/gif-pause-profile-media.png',
      fullPage: false,
    });

    // 5. Live preference switch WITHOUT page reload: autoplayGifs=true + reduceMotion='off' -> resumes GIF playback immediately
    await page.evaluate((uid) => {
      window.dispatchEvent(
        new CustomEvent('atd:accessibility-preferences-sync', {
          detail: {
            userId: uid,
            requireAltText: false,
            autoplayGifs: true,
            reduceMotion: 'off',
            activeUserChanged: false,
          },
        }),
      );
    }, userId);

    await expect(normalGifTile.getByTestId('gif-static-canvas')).toHaveCount(0);
    await expect(normalGifTile.locator('img')).toBeVisible();
    await expect(
      normalGifTile.getByTestId('profile-media-gif-badge'),
    ).toHaveCount(0);
    await expect(sensitiveGifTile.getByTestId('gif-static-canvas')).toHaveCount(
      0,
    );
    await expect(sensitiveGifTile.locator('img')).toBeVisible();

    // 6. Live switch to reduceMotion='on' (even with autoplayGifs=true) -> pauses GIFs immediately without reload
    await page.evaluate((uid) => {
      window.dispatchEvent(
        new CustomEvent('atd:accessibility-preferences-sync', {
          detail: {
            userId: uid,
            requireAltText: false,
            autoplayGifs: true,
            reduceMotion: 'on',
            activeUserChanged: false,
          },
        }),
      );
    }, userId);

    await expect(normalGifTile.getByTestId('gif-static-canvas')).toBeVisible({
      timeout: 10000,
    });
    await expect(normalGifTile.locator('img')).toBeHidden();
    await expect(
      normalGifTile.getByTestId('profile-media-gif-badge'),
    ).toBeVisible();
    await expect(sensitiveGifTile.getByTestId('gif-static-canvas')).toBeVisible(
      { timeout: 10000 },
    );
    await expect(sensitiveGifTile.locator('img')).toBeHidden();
  });
});
