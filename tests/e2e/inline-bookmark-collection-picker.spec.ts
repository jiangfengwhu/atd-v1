import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginApiUser(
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

async function createPost(
  request: APIRequestContext,
  content: string,
  tags: string[],
): Promise<string> {
  const res = await request.post('/api/posts', {
    data: { content, tags },
  });
  expect(res.status()).toBe(201);
  const json = await res.json();
  return json.post.id as string;
}

async function createThreadPosts(
  request: APIRequestContext,
  firstContent: string,
  secondContent: string,
): Promise<{ rootId: string; childId: string }> {
  const res = await request.post('/api/posts/threads', {
    data: {
      posts: [
        { content: firstContent, tags: ['串联'] },
        { content: secondContent },
      ],
    },
  });
  expect(res.status()).toBe(201);
  const json = await res.json();
  const rootId = json.post.id as string;
  const threadPosts = (json.posts ?? []) as Array<{ id: string }>;
  const child = threadPosts.find((p) => p.id !== rootId);
  if (!child?.id) {
    throw new Error('Expected thread child post ID');
  }
  return { rootId, childId: child.id };
}

async function loginPageUser(
  page: Page,
  email: string,
  nickname: string,
  path = '/',
): Promise<{ id: string; email: string; nickname: string }> {
  const user = await loginApiUser(page.request, email, nickname);
  await page.goto(path, { waitUntil: 'networkidle' });
  return user;
}

test.describe('Inline bookmark collection picker across feed, profile, and post detail', () => {
  test('E2E: logged-out hides entries; logged-in can organize from feed, profile (posts & bookmarks tabs), and post detail (main & thread posts) with auto-bookmark sync', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const authorCtx = await playwright.request.newContext({ baseURL: origin });

    try {
      const token = `ibc${Date.now().toString(36)}`;
      const author = await loginApiUser(
        authorCtx,
        makeEmail('ibc-author'),
        `归类作者_${token.slice(-4)}`,
      );

      const feedPostId = await createPost(
        authorCtx,
        `首页内联收藏夹归类测试 ${token} #归类测试`,
        ['归类测试'],
      );
      const { rootId: threadRootId, childId: threadChildId } =
        await createThreadPosts(
          authorCtx,
          `详情页主贴内联归类测试 ${token} #串联`,
          `详情页串联子贴内联归类测试 ${token}`,
        );

      // 1. Logged-out visitor sees no collection entry on feed or post detail
      await page.goto(`/?q=${encodeURIComponent(token)}`, {
        waitUntil: 'networkidle',
      });
      await expect(
        page.getByTestId(`post-bookmark-collections-${feedPostId}`),
      ).toHaveCount(0);

      await page.goto(`/posts/${encodeURIComponent(threadRootId)}`, {
        waitUntil: 'networkidle',
      });
      await expect(
        page.getByTestId(`post-detail-bookmark-collections-${threadRootId}`),
      ).toHaveCount(0);
      await expect(
        page.getByTestId(`thread-post-bookmark-collections-${threadChildId}`),
      ).toHaveCount(0);

      // 2. Log in and test FeedPostList inline pill
      const viewer = await loginPageUser(
        page,
        makeEmail('ibc-viewer'),
        `归类用户_${token.slice(-4)}`,
        `/?q=${encodeURIComponent(token)}`,
      );

      // Unbookmarked post in feed should NOT show the collection pill
      const feedCard = page
        .locator('article')
        .filter({ hasText: `首页内联收藏夹归类测试 ${token}` })
        .first();
      await expect(feedCard).toBeVisible();
      await expect(
        page.getByTestId(`post-bookmark-collections-${feedPostId}`),
      ).toHaveCount(0);

      // Click bookmark on the feed card -> pill appears immediately
      await feedCard.getByRole('button', { name: '收藏' }).click();
      const feedPill = page.getByTestId(
        `post-bookmark-collections-${feedPostId}`,
      );
      await expect(feedPill).toBeVisible();

      // Open picker from feed, quick-create a collection and assign
      await feedPill.click();
      const pickerDialog = page.getByTestId(
        'bookmark-collection-picker-dialog',
      );
      await expect(pickerDialog).toBeVisible();
      await page.getByTestId('picker-new-collection-input').fill('首页归类夹');
      await page.getByTestId('picker-create-collection-btn').click();
      await expect(pickerDialog).toContainText('首页归类夹');
      if (process.env.CAPTURE_SCREENSHOTS === '1') {
        await page.screenshot({
          path: '/tmp/feed-inline-bookmark-picker.png',
        });
      }
      await page.keyboard.press('Escape');
      await expect(pickerDialog).toBeHidden();

      // Still on feed with query intact
      expect(page.url()).toContain(`q=${encodeURIComponent(token)}`);

      // 3. Test ProfileView: author's posts tab (bookmarked post shows pill, unbookmarked does not)
      await page.goto(`/users/${encodeURIComponent(author.id)}`, {
        waitUntil: 'networkidle',
      });
      await expect(
        page.getByTestId(`post-bookmark-collections-${feedPostId}`),
      ).toBeVisible();
      await expect(
        page.getByTestId(`post-bookmark-collections-${threadRootId}`),
      ).toHaveCount(0);

      // Test self ProfileView bookmarks tab: shows pill and opens picker
      await page.goto(`/users/${encodeURIComponent(viewer.id)}`, {
        waitUntil: 'networkidle',
      });
      await page.getByRole('tab', { name: /收藏/ }).click();
      const profileBookmarkPill = page.getByTestId(
        `post-bookmark-collections-${feedPostId}`,
      );
      await expect(profileBookmarkPill).toBeVisible();
      if (process.env.CAPTURE_SCREENSHOTS === '1') {
        await page.screenshot({
          path: '/tmp/profile-bookmarks-inline-pill.png',
        });
      }
      await profileBookmarkPill.click();
      await expect(pickerDialog).toBeVisible();
      await expect(pickerDialog).toContainText('首页归类夹');
      await page.keyboard.press('Escape');
      await expect(pickerDialog).toBeHidden();

      // 4. Test PostDetailView: main post & thread child post (both unbookmarked!)
      await page.goto(`/posts/${encodeURIComponent(threadRootId)}`, {
        waitUntil: 'networkidle',
      });

      const mainDetailBtn = page.getByTestId(
        `post-detail-bookmark-collections-${threadRootId}`,
      );
      const childDetailBtn = page.getByTestId(
        `thread-post-bookmark-collections-${threadChildId}`,
      );
      await expect(mainDetailBtn).toBeVisible();
      await expect(childDetailBtn).toBeVisible();

      // Verify main post starts unbookmarked
      const mainArticle = page.locator('article').first();
      await expect(
        mainArticle.getByRole('button', { name: '收藏', exact: true }),
      ).toBeVisible();

      // Click main post inline collection button -> select "首页归类夹" -> auto-bookmarks!
      await mainDetailBtn.click();
      await expect(pickerDialog).toBeVisible();
      await pickerDialog
        .locator('button[data-testid^="picker-collection-row-"]')
        .filter({ hasText: '首页归类夹' })
        .click();
      await page.keyboard.press('Escape');
      await expect(pickerDialog).toBeHidden();

      // Main post bookmark button is now active ("取消收藏") with count 1
      await expect(
        mainArticle.getByRole('button', { name: '取消收藏', exact: true }),
      ).toContainText('1');

      // Click thread child inline collection button -> quick-create "串联子贴夹" -> auto-bookmarks!
      const childItem = page.locator(
        `[data-testid="thread-post-item"][data-thread-post-id="${threadChildId}"]`,
      );
      await expect(
        childItem.getByRole('button', { name: '收藏', exact: true }),
      ).toBeVisible();

      await childDetailBtn.click();
      await expect(pickerDialog).toBeVisible();
      await page.getByTestId('picker-new-collection-input').fill('串联子贴夹');
      await page.getByTestId('picker-create-collection-btn').click();
      await expect(pickerDialog).toContainText('串联子贴夹');
      await page.keyboard.press('Escape');
      await expect(pickerDialog).toBeHidden();

      // Thread child bookmark button is now active ("取消收藏") with count 1
      await expect(
        childItem.getByRole('button', { name: '取消收藏', exact: true }),
      ).toContainText('1');

      if (process.env.CAPTURE_SCREENSHOTS === '1') {
        await page.screenshot({
          path: '/tmp/post-detail-inline-bookmark-picker.png',
        });
      }

      // 5. Navigate to /bookmarks and verify all 3 posts and both collections are synced
      await page.goto('/bookmarks', { waitUntil: 'networkidle' });
      await expect(page.getByTestId('bookmarks-total-summary')).toContainText(
        '共 3 条',
      );
      await expect(page.getByText('首页归类夹').first()).toBeVisible();
      await expect(page.getByText('串联子贴夹').first()).toBeVisible();
    } finally {
      await authorCtx.dispose();
    }
  });
});
