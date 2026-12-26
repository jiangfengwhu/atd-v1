import { type APIRequestContext, expect, test } from '@playwright/test';

const RUN_ID = `sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

function makeEmail(label: string): string {
  return `${label}-${RUN_ID}@example.com`;
}

async function loginUserViaApi(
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

async function uploadTinyPng(request: APIRequestContext): Promise<string> {
  const res = await request.post('/api/uploads', {
    multipart: {
      file: {
        name: 'sync-cw.png',
        mimeType: 'image/png',
        buffer: TINY_PNG,
      },
    },
  });
  expect(res.status()).toBe(201);
  const body = await res.json();
  return body.url as string;
}

test.describe('Cross-view PostSyncPatch: poll, pin exclusivity & content warning', () => {
  test('AC-1: poll vote in BookmarksView and Feed syncs across cached Feed, Profile, and Bookmarks', async ({
    page,
  }) => {
    await loginUserViaApi(
      page.request,
      makeEmail('poll-sync'),
      `投票同步${RUN_ID.slice(-4)}`,
    );

    const pollBookmarkMarker = `收藏投票同步-${RUN_ID}`;
    const pollFeedMarker = `信息流投票同步-${RUN_ID}`;

    const createRes1 = await page.request.post('/api/posts', {
      data: {
        content: pollBookmarkMarker,
        poll: {
          options: ['选项甲', '选项乙'],
          multiple: false,
          durationSeconds: 86400,
        },
      },
    });
    expect(createRes1.status()).toBe(201);
    const pollPost1Id = (await createRes1.json()).post.id as string;

    const createRes2 = await page.request.post('/api/posts', {
      data: {
        content: pollFeedMarker,
        poll: {
          options: ['方案一', '方案二'],
          multiple: false,
          durationSeconds: 86400,
        },
      },
    });
    expect(createRes2.status()).toBe(201);
    const pollPost2Id = (await createRes2.json()).post.id as string;

    // Bookmark both poll posts so they appear in BookmarksView
    expect(
      (await page.request.post(`/api/posts/${pollPost1Id}/bookmark`)).status(),
    ).toBe(200);
    expect(
      (await page.request.post(`/api/posts/${pollPost2Id}/bookmark`)).status(),
    ).toBe(200);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const mainNav = page.locator('nav[aria-label="主导航"]');
    const feedLink = mainNav.locator('a[href="/"]');
    const bookmarksLink = mainNav.locator('a[href="/bookmarks"]');
    const profileLink = mainNav.locator('a[href="/profile"]');

    // Ensure Feed loaded both poll posts
    await expect(
      page.locator(`[data-testid="post-poll-options-${pollPost1Id}"]:visible`),
    ).toBeVisible();
    await expect(
      page.locator(`[data-testid="post-poll-options-${pollPost2Id}"]:visible`),
    ).toBeVisible();

    // Mount & cache ProfileView
    await profileLink.click();
    await expect(
      page.locator(`[data-testid="post-poll-options-${pollPost1Id}"]:visible`),
    ).toBeVisible();

    // Mount & cache BookmarksView, then vote on pollPost1 inside BookmarksView
    await bookmarksLink.click();
    const bmPollOptions = page.locator(
      `[data-testid="post-poll-options-${pollPost1Id}"]:visible`,
    );
    await expect(bmPollOptions).toBeVisible();
    await bmPollOptions.locator('[data-testid="poll-option-0"]').click();

    await expect(
      page.locator(`[data-testid="post-poll-results-${pollPost1Id}"]:visible`),
    ).toBeVisible();

    // Switch back to cached Feed -> pollPost1 must immediately show voted results without reload
    await feedLink.click();
    const feedPollResults1 = page.locator(
      `[data-testid="post-poll-results-${pollPost1Id}"]:visible`,
    );
    await expect(feedPollResults1).toBeVisible();
    await expect(
      page
        .locator(`[data-testid="post-poll-card-${pollPost1Id}"]:visible`)
        .first(),
    ).toContainText('1 票');

    // Vote on pollPost2 directly in Feed -> verify cached Profile & Bookmarks sync
    const feedPollOptions2 = page.locator(
      `[data-testid="post-poll-options-${pollPost2Id}"]:visible`,
    );
    await feedPollOptions2.locator('[data-testid="poll-option-1"]').click();
    await expect(
      page.locator(`[data-testid="post-poll-results-${pollPost2Id}"]:visible`),
    ).toBeVisible();

    // Switch to cached Profile -> both polls must show voted results immediately
    await profileLink.click();
    await expect(
      page.locator(`[data-testid="post-poll-results-${pollPost1Id}"]:visible`),
    ).toBeVisible();
    await expect(
      page.locator(`[data-testid="post-poll-results-${pollPost2Id}"]:visible`),
    ).toBeVisible();

    // Switch to cached Bookmarks -> pollPost2 must also show voted results immediately
    await bookmarksLink.click();
    await expect(
      page.locator(`[data-testid="post-poll-results-${pollPost2Id}"]:visible`),
    ).toBeVisible();

    await page.screenshot({
      path: '/tmp/post-sync-poll-verified.png',
      fullPage: false,
    });
  });

  test('AC-2: multi-pin toggle and reorder sync bidirectionally between PostDetailView, ProfileView, and Feed', async ({
    page,
  }) => {
    await loginUserViaApi(
      page.request,
      makeEmail('pin-sync'),
      `置顶同步${RUN_ID.slice(-4)}`,
    );

    const oldMarker = `旧置顶动态-${RUN_ID}`;
    const newMarker = `新置顶动态-${RUN_ID}`;

    const resOld = await page.request.post('/api/posts', {
      data: { content: oldMarker },
    });
    expect(resOld.status()).toBe(201);
    const oldPostId = (await resOld.json()).post.id as string;

    const resNew = await page.request.post('/api/posts', {
      data: { content: newMarker },
    });
    expect(resNew.status()).toBe(201);
    const newPostId = (await resNew.json()).post.id as string;

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const mainNav = page.locator('nav[aria-label="主导航"]');
    const feedLink = mainNav.locator('a[href="/"]');
    const profileLink = mainNav.locator('a[href="/profile"]');

    const feedOldCard = page
      .locator('main article:visible')
      .filter({ hasText: oldMarker })
      .first();
    const feedNewCard = page
      .locator('main article:visible')
      .filter({ hasText: newMarker })
      .first();
    await expect(feedOldCard).toBeVisible();
    await expect(feedNewCard).toBeVisible();

    // Mount & cache ProfileView -> pin oldMarker from ProfileView
    await profileLink.click();
    const profileArticles = page.locator('main article:visible');
    const profileOldCard = profileArticles
      .filter({ hasText: oldMarker })
      .first();
    await expect(profileOldCard).toBeVisible();
    await profileOldCard.locator('[data-testid="post-card-more-menu"]').click();
    await page.locator('[data-testid="post-card-pin-action"]').click();

    await expect(profileArticles.first()).toContainText(oldMarker);
    await expect(
      profileArticles.first().locator('[data-testid="pinned-post-badge"]'),
    ).toBeVisible();

    // Switch to cached Feed -> oldMarker immediately shows pinned badge (ProfileView -> Feed sync)
    await feedLink.click();
    await expect(
      feedOldCard.locator('[data-testid="pinned-post-badge"]'),
    ).toBeVisible();
    await expect(
      feedNewCard.locator('[data-testid="pinned-post-badge"]'),
    ).toHaveCount(0);

    // Open newMarker PostDetailView from Feed and pin it (coexists with oldMarker as 2nd pinned post)
    await feedNewCard.click();
    const pinDetailBtn = page.locator('[data-testid="pin-post-button"]');
    await expect(pinDetailBtn).toBeVisible();
    await expect(pinDetailBtn).toContainText('置顶到主页');
    await pinDetailBtn.click();
    await expect(pinDetailBtn).toContainText('取消置顶');

    // Switch back to cached ProfileView -> both oldMarker (#1) and newMarker (#2) are pinned
    // Multi-pinned section defaults to showing #1 with an expand toggle for remaining pinned posts
    await profileLink.click();
    await expect(profileArticles.nth(0)).toContainText(oldMarker);
    await expect(
      profileArticles.nth(0).locator('[data-testid="pinned-post-badge"]'),
    ).toContainText('已置顶 1/2');
    const pinnedToggle = page.locator('[data-testid="profile-pinned-toggle"]');
    await expect(pinnedToggle).toBeVisible();
    await expect(pinnedToggle).toContainText('展开其余 1 条置顶动态');
    await pinnedToggle.click();
    await expect(profileArticles.nth(1)).toContainText(newMarker);
    await expect(
      profileArticles.nth(1).locator('[data-testid="pinned-post-badge"]'),
    ).toContainText('已置顶 2/2');

    // Reorder: move newMarker up to slot 0
    await page.locator(`[data-testid="pin-move-up-${newPostId}"]`).click();
    await expect(profileArticles.nth(0)).toContainText(newMarker);
    await expect(profileArticles.nth(1)).toContainText(oldMarker);

    await page.screenshot({
      path: '/tmp/post-sync-pin-profile-verified.png',
      fullPage: false,
    });

    // Switch to cached Feed -> both newMarker and oldMarker show pinned badges
    await feedLink.click();
    await expect(
      feedNewCard.locator('[data-testid="pinned-post-badge"]'),
    ).toBeVisible();
    await expect(
      feedOldCard.locator('[data-testid="pinned-post-badge"]'),
    ).toBeVisible();

    // Now unpin newMarker directly from ProfileView -> newMarker cleared, oldMarker remains pinned
    await profileLink.click();
    const profileNewCard = profileArticles
      .filter({ hasText: newMarker })
      .first();
    await profileNewCard.locator('[data-testid="post-card-more-menu"]').click();
    await page.locator('[data-testid="post-card-pin-action"]').click();
    await expect(
      profileNewCard.locator('[data-testid="pinned-post-badge"]'),
    ).toHaveCount(0);
    await expect(profileArticles.first()).toContainText(oldMarker);
    await expect(
      profileArticles.first().locator('[data-testid="pinned-post-badge"]'),
    ).toBeVisible();
    await expect(
      page.locator(`[data-testid="pin-move-up-${oldPostId}"]`),
    ).toHaveCount(0);

    await feedLink.click();
    await expect(
      feedNewCard.locator('[data-testid="pinned-post-badge"]'),
    ).toHaveCount(0);
    await expect(
      feedOldCard.locator('[data-testid="pinned-post-badge"]'),
    ).toBeVisible();

    await feedNewCard.click();
    await expect(page.locator('[data-testid="pin-post-button"]')).toContainText(
      '置顶到主页',
    );
  });

  test('AC-3: adding content warning and sensitive flag in EditPostDialog syncs to cached Profile and Bookmarks', async ({
    page,
  }) => {
    await loginUserViaApi(
      page.request,
      makeEmail('cw-sync'),
      `警告同步${RUN_ID.slice(-4)}`,
    );

    const imageUrl = await uploadTinyPng(page.request);
    const bodyMarker = `敏感正文待折叠-${RUN_ID}`;
    const warningText = `剧透警告-${RUN_ID.slice(-4)}`;

    const createRes = await page.request.post('/api/posts', {
      data: {
        content: bodyMarker,
        images: [{ url: imageUrl, alt: '测试图片' }],
      },
    });
    expect(createRes.status()).toBe(201);
    const cwPostId = (await createRes.json()).post.id as string;

    expect(
      (await page.request.post(`/api/posts/${cwPostId}/bookmark`)).status(),
    ).toBe(200);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const mainNav = page.locator('nav[aria-label="主导航"]');
    const feedLink = mainNav.locator('a[href="/"]');
    const bookmarksLink = mainNav.locator('a[href="/bookmarks"]');
    const profileLink = mainNav.locator('a[href="/profile"]');

    // Verify visible in Feed, then mount & cache ProfileView and BookmarksView
    await expect(
      page.locator('main article:visible').filter({ hasText: bodyMarker }),
    ).toBeVisible();

    await profileLink.click();
    await expect(
      page.locator('main article:visible').filter({ hasText: bodyMarker }),
    ).toBeVisible();

    await bookmarksLink.click();
    await expect(
      page.locator('main article:visible').filter({ hasText: bodyMarker }),
    ).toBeVisible();

    // Return to Feed and edit post via EditPostDialog to add CW + sensitive flag
    await feedLink.click();
    const feedCard = page
      .locator('main article:visible')
      .filter({ hasText: bodyMarker })
      .first();
    await feedCard.locator('[data-testid="post-card-more-menu"]').click();
    await page.locator('[data-testid="post-card-edit-action"]').click();

    await page.locator('[data-testid="edit-post-cw-input"]').fill(warningText);
    await page.locator('[data-testid="edit-post-sensitive-checkbox"]').check();
    await page.locator('[data-testid="edit-post-submit"]').click();

    // Feed immediately shows CW banner and hides old body
    const feedCwCard = page
      .locator('main article:visible')
      .filter({ hasText: warningText })
      .first();
    await expect(
      feedCwCard.locator('[data-testid="content-warning-banner"]'),
    ).toBeVisible();
    await expect(feedCwCard).not.toContainText(bodyMarker);

    // Switch to cached ProfileView -> immediately masked with CW banner
    await profileLink.click();
    const profileCwCard = page
      .locator('main article:visible')
      .filter({ hasText: warningText })
      .first();
    await expect(
      profileCwCard.locator('[data-testid="content-warning-banner"]'),
    ).toBeVisible();
    await expect(profileCwCard).not.toContainText(bodyMarker);

    // Switch to cached BookmarksView -> immediately masked with CW banner
    await bookmarksLink.click();
    const bmCwCard = page
      .locator('main article:visible')
      .filter({ hasText: warningText })
      .first();
    await expect(
      bmCwCard.locator('[data-testid="content-warning-banner"]'),
    ).toBeVisible();
    await expect(bmCwCard).not.toContainText(bodyMarker);

    await page.screenshot({
      path: '/tmp/post-sync-cw-bookmarks-verified.png',
      fullPage: false,
    });
  });
});
