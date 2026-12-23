import { type APIRequestContext, expect, test } from '@playwright/test';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

function makeSuffix(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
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
  const { devCode } = await sendRes.json();
  expect(devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

async function uploadTinyImage(request: APIRequestContext): Promise<string> {
  const res = await request.post('/api/uploads', {
    multipart: {
      file: {
        name: 'sample.png',
        mimeType: 'image/png',
        buffer: TINY_PNG,
      },
    },
  });
  expect(res.status()).toBe(201);
  const json = await res.json();
  expect(typeof json.url).toBe('string');
  return json.url as string;
}

test.describe
  .serial('转发交互加固、非信息流引用同步与多图引用卡片', () => {
    test('1. 转发防重入并发锁、乐观更新回滚与非 401 错误提示', async ({
      browser,
    }) => {
      const suffix = makeSuffix();
      const ctxAuthor = await browser.newContext();
      const ctxReader = await browser.newContext({
        viewport: { width: 1280, height: 800 },
      });

      try {
        await loginUser(
          ctxAuthor.request,
          `repost-hard-author-${suffix}@example.com`,
          `RepostAuthor_${suffix.slice(-4)}`,
        );
        await loginUser(
          ctxReader.request,
          `repost-hard-reader-${suffix}@example.com`,
          `RepostReader_${suffix.slice(-4)}`,
        );

        const postMarker = `转发回滚测试-${suffix}`;
        const createRes = await ctxAuthor.request.post('/api/posts', {
          data: { content: `${postMarker} 验证防重入与回滚` },
        });
        expect(createRes.status()).toBe(201);
        const postId = (await createRes.json()).post.id as string;

        const page = await ctxReader.newPage();
        await page.goto('/');

        const trigger = page.getByTestId(`repost-trigger-${postId}`);
        await expect(trigger).toBeVisible();
        await expect(trigger).toContainText('0');

        // 1) Delayed 500 error: verify immediate optimistic UI, in-flight dedupe, rollback, and Toast
        let repostCalls = 0;
        await page.route(`**/api/posts/${postId}/repost`, async (route) => {
          repostCalls += 1;
          await new Promise((r) => setTimeout(r, 350));
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '转发服务暂时不可用' }),
          });
        });

        await trigger.click();
        await page.getByRole('menuitem', { name: '一键转发' }).click();

        // Optimistic state updates immediately while request is in flight
        await expect(trigger).toContainText('1');
        await expect(trigger).toHaveAttribute(
          'aria-label',
          '已转发，打开转发菜单',
        );

        // Re-open menu and attempt a second toggle while first request is still in-flight
        await trigger.click();
        await page.getByRole('menuitem', { name: '取消转发' }).click();

        const toast = page.locator('div[role="status"][aria-live="polite"]');
        await expect(toast).toContainText('转发服务暂时不可用', {
          timeout: 5000,
        });

        // Only 1 network request was sent and UI rolled back accurately
        expect(repostCalls).toBe(1);
        await expect(trigger).toContainText('0');
        await expect(trigger).toHaveAttribute('aria-label', '转发');
        await page.unroute(`**/api/posts/${postId}/repost`);

        // 2) Network abort failure: verify network error message & rollback
        await page.route(`**/api/posts/${postId}/repost`, async (route) => {
          await new Promise((r) => setTimeout(r, 120));
          await route.abort('failed');
        });

        await trigger.click();
        await page.getByRole('menuitem', { name: '一键转发' }).click();
        await expect(trigger).toContainText('1');
        await expect(toast).toContainText('网络连接异常，请稍后重试', {
          timeout: 5000,
        });
        await expect(trigger).toContainText('0');
        await page.unroute(`**/api/posts/${postId}/repost`);

        await page.close();
      } finally {
        await Promise.all([ctxAuthor.close(), ctxReader.close()]);
      }
    });

    test('2. 非信息流视图（详情页、收藏夹、个人主页）引用不在主信息流中的动态后 quotesCount 即时同步', async ({
      browser,
    }) => {
      const suffix = makeSuffix();
      const ctxAuthor = await browser.newContext();
      const ctxReader = await browser.newContext({
        viewport: { width: 1280, height: 800 },
      });

      try {
        const author = await loginUser(
          ctxAuthor.request,
          `quote-sync-author-${suffix}@example.com`,
          `SyncAuthor_${suffix.slice(-4)}`,
        );
        await loginUser(
          ctxReader.request,
          `quote-sync-reader-${suffix}@example.com`,
          `SyncReader_${suffix.slice(-4)}`,
        );

        // Create the target post first
        const targetMarker = `跨视图引用原帖-${suffix}`;
        const targetRes = await ctxAuthor.request.post('/api/posts', {
          data: { content: `${targetMarker} 用于验证非信息流引用计数同步` },
        });
        expect(targetRes.status()).toBe(201);
        const targetId = (await targetRes.json()).post.id as string;

        // Bookmark target post for reader so it appears in BookmarksView
        const bmRes = await ctxReader.request.post(
          `/api/posts/${targetId}/bookmark`,
        );
        expect(bmRes.status()).toBe(200);

        // Push target post off the first page of main feed (25 newer filler posts by reader, keeping author profile page 1 clean)
        for (let i = 0; i < 25; i += 1) {
          const fillerRes = await ctxReader.request.post('/api/posts', {
            data: { content: `占位动态 ${i + 1} - ${suffix}` },
          });
          expect(fillerRes.status()).toBe(201);
        }

        const page = await ctxReader.newPage();

        // A) Direct visit to PostDetailView (targetId is NOT in feed posts state)
        await page.goto(`/posts/${targetId}`);
        const detailTrigger = page.getByTestId(`repost-trigger-${targetId}`);
        await expect(detailTrigger).toBeVisible();
        await expect(detailTrigger).toContainText('0');

        await detailTrigger.click();
        await page.getByRole('menuitem', { name: '引用转发' }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        await dialog.locator('textarea').fill(`详情页引用同步测试-${suffix}`);
        await dialog.getByRole('button', { name: '发布引用' }).click();
        await expect(dialog).toBeHidden();

        // Count immediately increments to 1 without page reload
        await expect(detailTrigger).toContainText('1');

        // B) Navigate to BookmarksView (targetId still not in page 1 of main feed)
        await page.goto('/bookmarks');
        const bmTrigger = page.getByTestId(`repost-trigger-${targetId}`);
        await expect(bmTrigger).toBeVisible();
        await expect(bmTrigger).toContainText('1');

        await bmTrigger.click();
        await page.getByRole('menuitem', { name: '引用转发' }).click();
        await expect(dialog).toBeVisible();
        await dialog.locator('textarea').fill(`收藏夹引用同步测试-${suffix}`);
        await dialog.getByRole('button', { name: '发布引用' }).click();
        await expect(dialog).toBeHidden();

        // Count immediately increments to 2
        await expect(bmTrigger).toContainText('2');

        // C) Navigate to Author's ProfileView
        await page.goto(`/users/${author.id}`);
        const profileTrigger = page.getByTestId(`repost-trigger-${targetId}`);
        await expect(profileTrigger).toBeVisible();
        await expect(profileTrigger).toContainText('2');

        await profileTrigger.click();
        await page.getByRole('menuitem', { name: '引用转发' }).click();
        await expect(dialog).toBeVisible();
        await dialog.locator('textarea').fill(`个人主页引用同步测试-${suffix}`);
        await dialog.getByRole('button', { name: '发布引用' }).click();
        await expect(dialog).toBeHidden();

        // Count immediately increments to 3
        await expect(profileTrigger).toContainText('3');

        await page.close();
      } finally {
        await Promise.all([ctxAuthor.close(), ctxReader.close()]);
      }
    });

    test('3. 后端多图引用投影与 QuotedPostCard 多图角标、真实 Alt 及破图占位', async ({
      browser,
    }) => {
      const suffix = makeSuffix();
      const ctxAuthor = await browser.newContext();
      const ctxReader = await browser.newContext({
        viewport: { width: 1280, height: 800 },
      });

      try {
        await loginUser(
          ctxAuthor.request,
          `multi-img-author-${suffix}@example.com`,
          `MultiAuthor_${suffix.slice(-4)}`,
        );
        await loginUser(
          ctxReader.request,
          `multi-img-reader-${suffix}@example.com`,
          `MultiReader_${suffix.slice(-4)}`,
        );

        // Upload 3 images
        const [img1, img2, img3] = await Promise.all([
          uploadTinyImage(ctxAuthor.request),
          uploadTinyImage(ctxAuthor.request),
          uploadTinyImage(ctxAuthor.request),
        ]);

        const firstAlt = '核心系统架构拓扑图';
        const origContent = `多图原帖展示-${suffix}：附带三张设计图`;
        const origRes = await ctxAuthor.request.post('/api/posts', {
          data: {
            content: origContent,
            images: [
              { url: img1, alt: firstAlt },
              { url: img2, alt: '第二张指标图' },
              { url: img3, alt: '' },
            ],
          },
        });
        expect(origRes.status()).toBe(201);
        const origId = (await origRes.json()).post.id as string;

        // Edit original post so editedAt is populated
        const editRes = await ctxAuthor.request.patch(`/api/posts/${origId}`, {
          data: {
            content: `${origContent}（已补充说明）`,
          },
        });
        expect(editRes.status()).toBe(200);
        const editedAt = (await editRes.json()).post.editedAt as string;
        expect(typeof editedAt).toBe('string');

        // Quote the multi-image post via API and verify create response contract
        const quoteContent = `引用多图动态验证-${suffix}`;
        const quoteCreateRes = await ctxReader.request.post('/api/posts', {
          data: {
            content: quoteContent,
            quotedPostId: origId,
          },
        });
        expect(quoteCreateRes.status()).toBe(201);
        const quoteCreateJson = await quoteCreateRes.json();
        const quoteId = quoteCreateJson.post.id as string;
        expect(quoteCreateJson.post.quotedPost).toMatchObject({
          id: origId,
          imageUrl: img1,
          editedAt,
        });
        expect(quoteCreateJson.post.quotedPost.images).toEqual([
          { url: img1, alt: firstAlt },
          { url: img2, alt: '第二张指标图' },
          { url: img3, alt: '' },
        ]);

        // Verify list endpoint returns same quotedPost.images and editedAt
        const listRes = await ctxReader.request.get('/api/posts?limit=10');
        expect(listRes.status()).toBe(200);
        const listJson = await listRes.json();
        const quoteInList = (
          listJson.posts as Array<{
            id: string;
            quotedPost?: {
              images?: Array<{ url: string; alt: string }>;
              editedAt?: string | null;
            };
          }>
        ).find((p) => p.id === quoteId);
        expect(quoteInList?.quotedPost?.images).toHaveLength(3);
        expect(quoteInList?.quotedPost?.images?.[0]?.alt).toBe(firstAlt);
        expect(quoteInList?.quotedPost?.editedAt).toBe(editedAt);

        // Verify detail endpoint returns same quotedPost.images and editedAt
        const detailRes = await ctxReader.request.get(`/api/posts/${quoteId}`);
        expect(detailRes.status()).toBe(200);
        const detailJson = await detailRes.json();
        expect(detailJson.post.quotedPost.images).toHaveLength(3);
        expect(detailJson.post.quotedPost.images[0].alt).toBe(firstAlt);
        expect(detailJson.post.quotedPost.editedAt).toBe(editedAt);

        // Verify UI rendering in timeline
        const page = await ctxReader.newPage();
        await page.goto('/');

        const quoteArticle = page
          .locator('article')
          .filter({ hasText: quoteContent })
          .first();
        await expect(quoteArticle).toBeVisible();

        const quotedCard = quoteArticle.getByTestId('quoted-post-card');
        await expect(quotedCard).toBeVisible();
        const thumbImg = quotedCard.locator('img').first();
        await expect(thumbImg).toHaveAttribute('alt', firstAlt);

        const badge = quotedCard.getByTestId('quoted-post-image-count');
        await expect(badge).toBeVisible();
        await expect(badge).toContainText('+2');
        await expect(badge).toContainText('共 3 张图片');

        await quoteArticle.screenshot({
          path: '/tmp/quoted-post-multi-image.png',
        });

        // Verify composer preview also shows +2 badge and real alt
        await page.getByTestId(`repost-trigger-${origId}`).click();
        await page.getByRole('menuitem', { name: '引用转发' }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        const preview = dialog.getByTestId('quoted-post-preview');
        await expect(preview.locator('img').first()).toHaveAttribute(
          'alt',
          firstAlt,
        );
        await expect(
          preview.getByTestId('quoted-post-image-count'),
        ).toContainText('+2');
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();

        // Verify broken-image fallback renders 56x56 placeholder instead of disappearing
        await page.route(`**${img1}`, async (route) => {
          await route.fulfill({ status: 404, body: 'Not Found' });
        });
        await page.reload();

        const brokenArticle = page
          .locator('article')
          .filter({ hasText: quoteContent })
          .first();
        const brokenQuotedCard = brokenArticle.getByTestId('quoted-post-card');
        const fallback = brokenQuotedCard.getByTestId(
          'quoted-post-image-fallback',
        );
        await expect(fallback).toBeVisible();
        await expect(fallback).toContainText('图片失效');
        const box = await fallback.boundingBox();
        expect(box).not.toBeNull();
        expect(Math.round(box?.width ?? 0)).toBeGreaterThanOrEqual(50);
        expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(50);
        await expect(
          brokenQuotedCard.getByTestId('quoted-post-image-count'),
        ).toContainText('+2');

        await brokenArticle.screenshot({
          path: '/tmp/quoted-post-broken-image.png',
        });

        await page.close();
      } finally {
        await Promise.all([ctxAuthor.close(), ctxReader.close()]);
      }
    });
  });
