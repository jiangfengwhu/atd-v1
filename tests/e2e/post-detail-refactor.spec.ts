import { type APIRequestContext, expect, test } from '@playwright/test';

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
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

// 1x1 blue PNG for upload testing
const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAACXBIWXMAAAsTAAALEwEAmpwYAAAAHklEQVQYlWNgYGD4z8DAwMRAImBiIBH8J1UPAwMDAO0/Awj0l5bKAAAAAElFTkSuQmCC';

test.describe('Post Detail Refactor & Cursor Comment Pagination', () => {
  test('AC-1/2/3/4: non-duplicate body with sr-only h1, image lightbox, multi-line @mention comments/replies, and cursor pagination', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const suffix = Date.now().toString(36);
    const authorNick = `架构作者${suffix}`;
    const mentionTargetNick = `协作伙伴${suffix}`;

    // Create mention target user in a separate context
    const targetCtx = await browser.newContext();
    let mentionTargetId = '';
    try {
      const targetUser = await loginUser(
        targetCtx.request,
        makeEmail('mention-target'),
        mentionTargetNick,
      );
      mentionTargetId = targetUser.id;
    } finally {
      await targetCtx.close();
    }

    // Login main user in page context
    await loginUser(page.request, makeEmail('detail-refactor'), authorNick);

    // Upload a real image so we can test the lightbox
    const uploadRes = await page.request.post('/api/uploads', {
      multipart: {
        file: {
          name: 'architecture.png',
          mimeType: 'image/png',
          buffer: Buffer.from(SAMPLE_PNG_BASE64, 'base64'),
        },
      },
    });
    expect(uploadRes.status()).toBe(201);
    const { url: imageUrl } = (await uploadRes.json()) as { url: string };

    const firstLine = `详情页重构验证首行-${suffix}`;
    const postContent = `${firstLine}\n这是第二段正文，用于确认首行不再被重复渲染为可见大标题 #前端架构`;
    const postRes = await page.request.post('/api/posts', {
      data: {
        content: postContent,
        imageUrl,
      },
    });
    expect(postRes.status()).toBe(201);
    const postId = ((await postRes.json()) as { post: { id: string } }).post.id;

    // Seed 35 top-level comments to exceed default page size (30)
    for (let i = 1; i <= 35; i += 1) {
      const cmRes = await page.request.post(`/api/posts/${postId}/comments`, {
        data: {
          content: `分页压测评论 #${String(i).padStart(2, '0')} (${suffix})`,
        },
      });
      expect(cmRes.status()).toBe(201);
    }

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/posts/${postId}`);

    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible({ timeout: 10000 });

    // AC-1: sr-only <h1> exists with summary text, while body text is visually rendered once
    const h1 = detailView.locator('article h1');
    await expect(h1).toHaveCount(1);
    await expect(h1).toContainText(firstLine);
    await expect(h1).toHaveClass(/sr-only/);
    await expect(
      detailView.locator('article p').filter({ hasText: firstLine }),
    ).toHaveCount(1);

    // AC-2: Clickable post image opens ImageLightboxDialog, toggles zoom mode, Escape closes & restores focus
    const imageTrigger = detailView.getByTestId('post-image-lightbox-trigger');
    await expect(imageTrigger).toBeVisible();
    await expect(imageTrigger).toContainText('点击放大查看');
    await imageTrigger.click();

    const lightbox = page.getByTestId('image-lightbox-dialog');
    await expect(lightbox).toBeVisible();
    const lightboxImg = lightbox.getByTestId('lightbox-image');
    await expect(lightboxImg).toHaveAttribute('data-zoom-mode', 'fit');

    await lightbox.getByTestId('lightbox-zoom-toggle').click();
    await expect(lightboxImg).toHaveAttribute('data-zoom-mode', 'actual');

    await page.keyboard.press('Escape');
    await expect(lightbox).toHaveCount(0);
    await expect(imageTrigger).toBeFocused();

    // AC-4 (Part 1): First page shows 30 / 35 comments and "加载更多评论" button
    const paginationFooter = detailView.getByTestId(
      'comments-pagination-footer',
    );
    await expect(paginationFooter).toContainText('已加载 30 / 35 条评论');
    const loadMoreBtn = detailView.getByTestId('load-more-comments-button');
    await expect(loadMoreBtn).toBeVisible();

    // AC-3 (Main comment): Multi-line auto-grow + @mention autocomplete + Cmd/Ctrl+Enter submit
    const commentBox = detailView.getByTestId('comment-mention-textarea');
    await commentBox.click();
    const initialHeight = await commentBox.evaluate(
      (el) => el.getBoundingClientRect().height,
    );
    await commentBox.type(
      `第一行说明\n第二行说明\n第三行说明\n第四行说明 @${mentionTargetNick.slice(0, 6)}`,
    );

    const grownHeight = await commentBox.evaluate(
      (el) => el.getBoundingClientRect().height,
    );
    expect(grownHeight).toBeGreaterThan(initialHeight);

    const mentionPopover = detailView.getByTestId('mention-popover');
    await expect(mentionPopover).toBeVisible({ timeout: 5000 });
    const targetOption = mentionPopover.getByTestId(
      `mention-option-${mentionTargetId}`,
    );
    await expect(targetOption).toBeVisible({ timeout: 5000 });
    await page.keyboard.press('Enter');
    await expect(mentionPopover).toHaveCount(0);
    await expect(commentBox).toHaveValue(new RegExp(`@${mentionTargetNick} $`));

    // Submit via Ctrl+Enter
    const addCommentResPromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/api/posts/${postId}/comments`) &&
        res.request().method() === 'POST',
    );
    await commentBox.press('Control+Enter');
    expect((await addCommentResPromise).status()).toBe(201);

    // Newly posted comment renders clickable @mention link
    await expect(
      detailView
        .locator('section[aria-label="评论区"]')
        .getByText('第一行说明'),
    ).toBeVisible({ timeout: 5000 });
    await expect(
      detailView
        .locator('section[aria-label="评论区"]')
        .locator(`a[href="/users/${encodeURIComponent(mentionTargetId)}"]`)
        .filter({ hasText: `@${mentionTargetNick}` }),
    ).toBeVisible();

    // AC-4 (Part 2): Click "加载更多评论" after posting mid-pagination -> loads remaining 5 via GET /api/posts/:id/comments with zero duplicates
    const loadMoreResPromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/api/posts/${postId}/comments`) &&
        res.url().includes('cursor=') &&
        res.request().method() === 'GET',
    );
    await loadMoreBtn.click();
    expect((await loadMoreResPromise).status()).toBe(200);

    await expect(paginationFooter).toContainText('已加载 36 / 36 条评论', {
      timeout: 5000,
    });
    await expect(loadMoreBtn).toHaveCount(0);
    // Verify the newly created comment is NOT duplicated after loading final page
    await expect(
      detailView
        .locator('section[aria-label="评论区"]')
        .getByText('第一行说明'),
    ).toHaveCount(1);
    await expect(
      detailView.getByText(`分页压测评论 #35 (${suffix})`),
    ).toBeVisible();

    // AC-3 (Secondary reply): Open reply box, type multi-line + @mention, insert & submit
    const firstCommentItem = detailView
      .locator('section[aria-label="评论区"] > ul > li')
      .first();
    await firstCommentItem
      .getByRole('button', { name: '回复' })
      .first()
      .click();

    const replyBox = detailView.getByTestId('reply-mention-textarea');
    await expect(replyBox).toBeVisible();
    await replyBox.type(
      `二级多行回复第一行\n第二行 @${mentionTargetNick.slice(0, 6)}`,
    );

    const replyMentionPopover = detailView.getByTestId('mention-popover');
    await expect(replyMentionPopover).toBeVisible({ timeout: 5000 });
    await replyMentionPopover
      .getByTestId(`mention-option-${mentionTargetId}`)
      .click();
    await expect(replyBox).toHaveValue(new RegExp(`@${mentionTargetNick} $`));

    const replyResPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/replies') && res.request().method() === 'POST',
    );
    await replyBox.press('Control+Enter');
    expect((await replyResPromise).status()).toBe(201);

    await expect(
      firstCommentItem.getByText('二级多行回复第一行'),
    ).toBeVisible();
    await expect(
      firstCommentItem
        .locator(`a[href="/users/${encodeURIComponent(mentionTargetId)}"]`)
        .filter({ hasText: `@${mentionTargetNick}` }),
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
