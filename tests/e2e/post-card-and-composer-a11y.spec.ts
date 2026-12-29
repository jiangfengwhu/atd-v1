import { type APIRequestContext, expect, test } from '@playwright/test';
import { openInlineComposer } from './helpers/composer';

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
  const sendJson = (await sendRes.json()) as { devCode?: string };
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = (await verifyRes.json()) as {
    ok: boolean;
    user: { id: string; email: string; nickname: string };
  };
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

test.describe('Core components a11y semantics & mobile 44px touch targets', () => {
  test('PostCard stretched link, views count without role=status, author link, and bookmark aria-pressed on feed & detail', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    const author = await loginUser(
      page.request,
      makeEmail('a11y-card'),
      '语义验证作者',
    );

    const marker = `延展链接与收藏态验证-${Date.now()}`;
    const createRes = await page.request.post('/api/posts', {
      data: {
        content: `${marker} 这是一段用于验证延展主链接与无障碍语义的正文内容`,
      },
    });
    expect(createRes.status()).toBe(201);
    const { post } = (await createRes.json()) as { post: { id: string } };

    await page.goto('/');
    const card = page.locator(`article[data-post-id="${post.id}"]`).first();
    await expect(card).toBeVisible({ timeout: 15000 });

    // 1. <article> has no role="button" or tabindex="0"
    await expect(card).not.toHaveAttribute('role', 'button');
    await expect(card).not.toHaveAttribute('tabindex', '0');

    // 2. Views count has no role="status" or aria-live
    const viewsEl = card.locator('span[title="浏览数"]');
    await expect(viewsEl).toBeVisible();
    await expect(viewsEl).not.toHaveAttribute('role', 'status');
    await expect(viewsEl).not.toHaveAttribute('aria-live', /.+/);

    // 3. Bookmark toggle exposes aria-pressed="false" -> "true" on feed card
    const feedBookmarkBtn = card.getByRole('button', {
      name: '收藏',
      exact: true,
    });
    await expect(feedBookmarkBtn).toHaveAttribute('aria-pressed', 'false');
    await feedBookmarkBtn.click();
    const feedUnbookmarkBtn = card.getByRole('button', {
      name: '取消收藏',
      exact: true,
    });
    await expect(feedUnbookmarkBtn).toHaveAttribute('aria-pressed', 'true');

    if (process.env.CAPTURE_SCREENSHOTS === '1') {
      await page.screenshot({
        path: '/tmp/postcard-a11y-desktop.png',
        fullPage: false,
      });
    }

    // 4. Clicking author link navigates to author profile (above stretched link)
    await card.locator(`a[href="/users/${author.id}"]`).first().click();
    await expect(page).toHaveURL(
      new RegExp(`(\\/profile|\\/users\\/${author.id})$`),
    );

    // Return to feed and verify blank-area click on PostCard opens post detail
    await page.goto('/');
    const cardAgain = page
      .locator(`article[data-post-id="${post.id}"]`)
      .first();
    await expect(cardAgain).toBeVisible({ timeout: 15000 });

    // Click card empty background area via stretched primary link
    const cardBox = await cardAgain.boundingBox();
    expect(cardBox).not.toBeNull();
    if (cardBox) {
      await page.mouse.click(
        cardBox.x + cardBox.width - 20,
        cardBox.y + cardBox.height / 2,
      );
    }
    await expect(page).toHaveURL(new RegExp(`/posts/${post.id}$`));

    // 5. Detail page bookmark button exposes aria-pressed="true" and toggles to "false"
    const detailUnbookmarkBtn = page
      .getByRole('button', { name: '取消收藏', exact: true })
      .first();
    await expect(detailUnbookmarkBtn).toBeVisible({ timeout: 10000 });
    await expect(detailUnbookmarkBtn).toHaveAttribute('aria-pressed', 'true');
    await detailUnbookmarkBtn.click();
    const detailBookmarkBtn = page
      .getByRole('button', { name: '收藏', exact: true })
      .first();
    await expect(detailBookmarkBtn).toHaveAttribute('aria-pressed', 'false');
  });

  test('PostComposer mobile primary toolbar meets >=44x44px touch targets with zero clipping or overlap at 360px and 375px', async ({
    page,
  }) => {
    await loginUser(page.request, makeEmail('a11y-composer'), '移动端触控验证');

    const targetTestIds = [
      'composer-image-picker-button',
      'composer-poll-toggle-button',
      'composer-cw-toggle-button',
      'composer-add-thread-post-button',
      'composer-language-select',
      'composer-publish-settings-button',
    ];

    for (const width of [360, 375]) {
      await page.setViewportSize({ width, height: 812 });
      await page.goto('/');
      await openInlineComposer(page);

      const form = page.getByTestId('post-composer-form').first();
      await expect(form).toBeVisible();
      const toolbar = form.getByTestId('composer-primary-toolbar');
      await expect(toolbar).toBeVisible();

      const metrics = await toolbar.evaluate((el, ids) => {
        const rects = ids.map((id) => {
          const node = el.querySelector(`[data-testid="${id}"]`);
          if (!node) throw new Error(`Missing ${id}`);
          const r = node.getBoundingClientRect();
          return {
            testId: id,
            width: Math.round(r.width),
            height: Math.round(r.height),
            top: Math.round(r.top),
            bottom: Math.round(r.bottom),
            left: Math.round(r.left),
            right: Math.round(r.right),
          };
        });
        const submitBtn = el.querySelector('button[type="submit"]');
        const submitRect = submitBtn?.getBoundingClientRect();
        const overflow =
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth;
        return {
          rects,
          submitRect: submitRect
            ? {
                width: Math.round(submitRect.width),
                height: Math.round(submitRect.height),
                left: Math.round(submitRect.left),
                right: Math.round(submitRect.right),
              }
            : null,
          overflow,
        };
      }, targetTestIds);

      for (const r of metrics.rects) {
        expect(
          r.width,
          `${width}px ${r.testId} width >= 44`,
        ).toBeGreaterThanOrEqual(44);
        expect(
          r.height,
          `${width}px ${r.testId} height >= 44`,
        ).toBeGreaterThanOrEqual(44);
        expect(
          r.left,
          `${width}px ${r.testId} left >= 0`,
        ).toBeGreaterThanOrEqual(0);
        expect(
          r.right,
          `${width}px ${r.testId} right <= ${width}`,
        ).toBeLessThanOrEqual(width);
      }

      for (let i = 0; i < metrics.rects.length; i += 1) {
        for (let j = i + 1; j < metrics.rects.length; j += 1) {
          const a = metrics.rects[i];
          const b = metrics.rects[j];
          const overlaps =
            a.left < b.right &&
            a.right > b.left &&
            a.top < b.bottom &&
            a.bottom > b.top;
          expect(overlaps, `${width}px ${a.testId} overlaps ${b.testId}`).toBe(
            false,
          );
        }
      }

      expect(metrics.submitRect).not.toBeNull();
      if (metrics.submitRect) {
        expect(metrics.submitRect.width).toBeGreaterThanOrEqual(44);
        expect(metrics.submitRect.right).toBeLessThanOrEqual(width);
      }
      expect(metrics.overflow).toBeLessThanOrEqual(2);

      if (process.env.CAPTURE_SCREENSHOTS === '1') {
        await page.screenshot({
          path: `/tmp/composer-mobile-${width}.png`,
          fullPage: false,
        });
      }
    }
  });
});
