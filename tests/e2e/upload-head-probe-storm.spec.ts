import { type APIRequestContext, expect, test } from '@playwright/test';

// Minimal valid 2-frame animated 2x2 GIF89a
const SAMPLE_GIF_BYTES = Buffer.from(
  'R0lGODlhAgACAIAAAP8AAAAAACH5BAEAAAEALAAAAAACAAIAAAICjF8AOw==',
  'base64',
);

// Minimal valid 1x1 PNG
const SAMPLE_PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

function makeEmail(tag: string) {
  return `head-probe-${tag}-${Date.now()}-${Math.floor(Math.random() * 10000)}@example.com`;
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
  const sendBody = (await sendRes.json()) as { devCode: string };
  expect(sendBody.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendBody.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  return (await verifyRes.json()) as {
    ok: boolean;
    user: { id: string; nickname: string };
  };
}

async function uploadSample(
  request: APIRequestContext,
  kind: 'png' | 'gif',
  name: string,
): Promise<{ id: string; url: string }> {
  const res = await request.post('/api/uploads', {
    multipart: {
      file: {
        name,
        mimeType: kind === 'gif' ? 'image/gif' : 'image/png',
        buffer: kind === 'gif' ? SAMPLE_GIF_BYTES : SAMPLE_PNG_BYTES,
      },
    },
  });
  expect(res.status()).toBe(201);
  const body = (await res.json()) as { id: string; url: string };
  expect(body.url).toBe(`/api/uploads/${body.id}.${kind}`);
  return body;
}

test.describe('上传图片扩展名与 HEAD 探测风暴治理', () => {
  test('20 张新上传站内图片在信息流挂载期触发 0 次 HEAD 请求，且 GIF 控制正常', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const suffix = Date.now().toString().slice(-5);
    const auth = await loginUser(
      page.request,
      makeEmail('new-ext'),
      `新图用户${suffix}`,
    );

    // Pause GIFs by default to also verify GIF pause controls + canvas work without HEAD
    const a11yRes = await page.request.put('/api/users/me/accessibility', {
      data: { autoplayGifs: false, reduceMotion: 'off' },
    });
    expect(a11yRes.status()).toBe(200);

    // Upload 20 images (18 PNG + 2 GIF) across 5 posts (4 images each)
    const uploaded: Array<{ id: string; url: string }> = [];
    for (let i = 0; i < 20; i += 1) {
      const kind = i === 18 || i === 19 ? 'gif' : 'png';
      uploaded.push(await uploadSample(page.request, kind, `img-${i}.${kind}`));
    }

    for (let p = 0; p < 5; p += 1) {
      const chunk = uploaded.slice(p * 4, p * 4 + 4);
      const postRes = await page.request.post('/api/posts', {
        data: {
          content: `新上传多图测试-${suffix}-#${p + 1}`,
          images: chunk.map((item, idx) => ({
            url: item.url,
            alt: `新图-${p}-${idx}`,
          })),
        },
      });
      expect(postRes.status()).toBe(201);
    }

    const headRequests: string[] = [];
    page.on('request', (req) => {
      if (req.method() === 'HEAD' && req.url().includes('/api/uploads/')) {
        headRequests.push(req.url());
      }
    });

    await page.goto(`/users/${auth.user.id}`);
    await expect(page.getByText(`新上传多图测试-${suffix}-#5`)).toBeVisible();
    // Wait for visible images and any potential mount-time HEAD probes to settle
    await page.waitForTimeout(800);

    expect(headRequests).toEqual([]);

    // The newest post (#5) has 2 GIFs (indices 18 & 19) -> must render GIF play toggles & static canvases
    const newestCard = page
      .locator('article')
      .filter({ hasText: `新上传多图测试-${suffix}-#5` })
      .first();
    await expect(newestCard.getByTestId('gif-play-toggle')).toHaveCount(2);
    await expect(
      newestCard.getByTestId('gif-static-canvas').first(),
    ).toBeVisible();
  });

  test('20 张历史无扩展名图片首屏加载时，视口外懒加载图片不触发 HEAD，首屏历史 GIF 加载后仍可暂停', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 640 });
    const suffix = Date.now().toString().slice(-5);
    const auth = await loginUser(
      page.request,
      makeEmail('legacy-lazy'),
      `历史图用户${suffix}`,
    );

    const a11yRes = await page.request.put('/api/users/me/accessibility', {
      data: { autoplayGifs: false, reduceMotion: 'off' },
    });
    expect(a11yRes.status()).toBe(200);

    // Upload 20 assets, but store them as legacy extensionless `/api/uploads/<id>` URLs
    // Older posts (created first, far below the fold) have PNGs; newest post (top of profile) has a legacy GIF
    const legacyUrls: string[] = [];
    for (let i = 0; i < 20; i += 1) {
      const kind = i === 19 ? 'gif' : 'png';
      const item = await uploadSample(
        page.request,
        kind,
        `legacy-${i}.${kind}`,
      );
      legacyUrls.push(`/api/uploads/${item.id}`);
    }

    // Create 10 posts with 2 images each so bottom posts are far below the 640px viewport
    for (let p = 0; p < 10; p += 1) {
      const chunk = legacyUrls.slice(p * 2, p * 2 + 2);
      const postRes = await page.request.post('/api/posts', {
        data: {
          content: `历史无扩展名测试-${suffix}-#${p + 1}\n\n占位正文用于拉大帖子高度，确保下方图片位于首屏视口外。`,
          images: chunk.map((url, idx) => ({
            url,
            alt: `历史图-${p}-${idx}`,
          })),
        },
      });
      expect(postRes.status()).toBe(201);
    }

    const headUrls: string[] = [];
    page.on('request', (req) => {
      if (req.method() === 'HEAD' && req.url().includes('/api/uploads/')) {
        headUrls.push(new URL(req.url()).pathname);
      }
    });

    await page.goto(`/users/${auth.user.id}`);
    const topCard = page
      .locator('article')
      .filter({ hasText: `历史无扩展名测试-${suffix}-#10` })
      .first();
    await expect(topCard).toBeVisible();

    // Top visible legacy GIF must still be detected after loading and show pause toggle + static canvas
    await expect(topCard.getByTestId('gif-play-toggle')).toHaveCount(1);
    await expect(topCard.getByTestId('gif-static-canvas')).toBeVisible();

    await page.waitForTimeout(800);

    // Far off-screen bottom-most post (#1, legacyUrls[0] and legacyUrls[1]) must NOT have triggered HEAD
    expect(headUrls).not.toContain(legacyUrls[0]);
    expect(headUrls).not.toContain(legacyUrls[1]);
    expect(headUrls.length).toBeLessThan(20);
  });
});
