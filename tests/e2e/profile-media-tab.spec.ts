import { type APIRequestContext, expect, test } from '@playwright/test';

function makeEmail(tag: string) {
  return `profile-media-${tag}-${Date.now()}-${Math.floor(Math.random() * 10000)}@example.com`;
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

async function uploadColorPng(
  page: import('@playwright/test').Page,
  name: string,
  colorA: string,
  colorB: string,
): Promise<string> {
  const base64 = await page.evaluate(
    ([c1, c2]) => {
      const canvas = document.createElement('canvas');
      canvas.width = 400;
      canvas.height = 400;
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';
      const grad = ctx.createLinearGradient(0, 0, 400, 400);
      grad.addColorStop(0, c1);
      grad.addColorStop(1, c2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 400, 400);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.arc(280, 120, 90, 0, Math.PI * 2);
      ctx.fill();
      return canvas.toDataURL('image/png').split(',')[1] ?? '';
    },
    [colorA, colorB],
  );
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

test.describe('个人主页媒体标签页与三列网格 E2E 验收', () => {
  test('支持媒体计数、三列/两列网格、多图角标、敏感遮罩展开、灯箱切换、查看原帖与空态', async ({
    page,
  }) => {
    const auth = await loginUser(
      page.request,
      makeEmail('author'),
      '林深时见鹿',
    );
    const authorId = auth.user.id;

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/users/${authorId}`);
    await expect(
      page.getByRole('heading', { name: '林深时见鹿' }),
    ).toBeVisible();

    // Empty state first: media tab shows (0) and empty message
    const mediaTab = page.getByRole('tab', { name: /媒体/ });
    await expect(mediaTab).toBeVisible();
    await expect(mediaTab).toContainText('(0)');
    await mediaTab.click();
    await expect(page.getByTestId('profile-media-empty')).toContainText(
      '还没有发布过含图动态',
    );

    // Upload sample images and create posts:
    // 1. Text-only post (should NOT appear in media tab)
    // 2. Single-image post
    // 3. Sensitive media post
    // 4. Multi-image post (2 images)
    const [img1, img2, img3, img4] = await Promise.all([
      uploadColorPng(page, 'arch.png', '#1d4ed8', '#93c5fd'),
      uploadColorPng(page, 'sunset.png', '#ea580c', '#fde68a'),
      uploadColorPng(page, 'sensitive.png', '#334155', '#0f172a'),
      uploadColorPng(page, 'coast.png', '#0284c7', '#bae6fd'),
    ]);

    const textPostRes = await page.request.post('/api/posts', {
      data: { content: '这是一条纯文字动态，不应出现在媒体网格中' },
    });
    expect(textPostRes.status()).toBe(201);

    const singlePostRes = await page.request.post('/api/posts', {
      data: {
        content: '日落街道摄影记录',
        images: [{ url: img2, alt: '日落街道' }],
      },
    });
    expect(singlePostRes.status()).toBe(201);
    const singlePost = (await singlePostRes.json()) as {
      post: { id: string };
    };

    const sensitivePostRes = await page.request.post('/api/posts', {
      data: {
        content: '暗调光影实验',
        images: [{ url: img3, alt: '暗调光影' }],
        isSensitive: true,
        contentWarning: '剧透预警',
      },
    });
    expect(sensitivePostRes.status()).toBe(201);
    const sensitivePost = (await sensitivePostRes.json()) as {
      post: { id: string };
    };

    const multiPostRes = await page.request.post('/api/posts', {
      data: {
        content: '城市建筑多图合集',
        images: [
          { url: img1, alt: '城市建筑第一张' },
          { url: img4, alt: '海岸线第二张' },
        ],
      },
    });
    expect(multiPostRes.status()).toBe(201);

    // Reload profile and verify media tab count is 3 (excluding text-only post)
    await page.goto(`/users/${authorId}`);
    await expect(mediaTab).toContainText('(3)');
    await mediaTab.click();

    const grid = page.getByTestId('profile-media-grid');
    await expect(grid).toBeVisible();
    const tiles = page.getByTestId('profile-media-tile');
    await expect(tiles).toHaveCount(3);

    // Verify 3-column layout on desktop
    const desktopCols = await grid.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return style.gridTemplateColumns.split(' ').length;
    });
    expect(desktopCols).toBe(3);

    // Verify multi-image badge 1/2 on first tile (newest post)
    const firstTile = tiles.nth(0);
    await expect(firstTile.getByTestId('profile-media-count-badge')).toHaveText(
      '1/2',
    );

    // Verify sensitive overlay on sensitive post tile
    const sensitiveTile = page.locator(
      `[data-testid="profile-media-tile"][data-post-id="${sensitivePost.post.id}"]`,
    );
    await expect(sensitiveTile).toHaveAttribute(
      'data-sensitive-blurred',
      'true',
    );
    await expect(
      sensitiveTile.getByTestId('profile-media-sensitive-overlay'),
    ).toContainText('剧透预警');

    // Capture desktop screenshot before revealing sensitive tile
    await page.screenshot({
      path: '/tmp/profile-media-desktop.png',
      fullPage: false,
    });

    // Reveal sensitive tile
    await sensitiveTile.getByTestId('profile-media-reveal-btn').click();
    await expect(sensitiveTile).toHaveAttribute(
      'data-sensitive-blurred',
      'false',
    );
    await expect(
      sensitiveTile.getByTestId('profile-media-sensitive-overlay'),
    ).toHaveCount(0);

    // Click multi-image tile to open ImageLightboxDialog and switch images
    await firstTile.getByTestId('profile-media-thumb-btn').click();
    const lightbox = page.getByTestId('image-lightbox-dialog');
    await expect(lightbox).toBeVisible();
    await expect(page.getByTestId('lightbox-counter')).toHaveText('1 / 2');
    await page.screenshot({
      path: '/tmp/profile-media-lightbox.png',
      fullPage: false,
    });

    await page.getByTestId('lightbox-next-button').click();
    await expect(page.getByTestId('lightbox-counter')).toHaveText('2 / 2');
    await page.getByTestId('lightbox-close-button').click();
    await expect(lightbox).toHaveCount(0);

    // Verify mobile 2-column layout
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileCols = await grid.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return style.gridTemplateColumns.split(' ').length;
    });
    expect(mobileCols).toBe(2);
    await page.screenshot({
      path: '/tmp/profile-media-mobile.png',
      fullPage: false,
    });

    // Click "查看原帖" on single-image post tile -> opens post detail view
    const singleTile = page.locator(
      `[data-testid="profile-media-tile"][data-post-id="${singlePost.post.id}"]`,
    );
    await singleTile.getByTestId('profile-media-open-post-btn').click();
    await expect(page.getByTestId('post-detail-view')).toBeVisible();
    await expect(page.getByTestId('post-detail-view')).toContainText(
      '日落街道摄影记录',
    );
  });
});
