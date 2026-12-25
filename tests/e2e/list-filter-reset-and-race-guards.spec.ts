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

async function createUserList(
  request: APIRequestContext,
  name: string,
  description = '',
): Promise<{ id: string; name: string }> {
  const res = await request.post('/api/lists', {
    data: { name, description },
  });
  expect(res.status()).toBe(201);
  const json = await res.json();
  return json.list;
}

async function addUserListMember(
  request: APIRequestContext,
  listId: string,
  memberUserId: string,
): Promise<void> {
  const res = await request.post(
    `/api/lists/${encodeURIComponent(listId)}/members`,
    { data: { userId: memberUserId } },
  );
  expect(res.status()).toBe(200);
}

async function createPost(
  request: APIRequestContext,
  content: string,
  tags: string[] = [],
): Promise<string> {
  const res = await request.post('/api/posts', {
    data: { content, tags },
  });
  expect(res.status()).toBe(201);
  const json = await res.json();
  return json.post.id as string;
}

async function loginPageUser(
  page: Page,
  email: string,
  nickname: string,
  targetPath = '/',
): Promise<{ id: string; email: string; nickname: string }> {
  const user = await loginApiUser(page.request, email, nickname);
  await page.goto(targetPath, { waitUntil: 'domcontentloaded' });
  return user;
}

test.describe('Private list filter reset & async dialog race guards', () => {
  test('ActiveFeedFilterBar and error-state filter reset preserve private list context, while 返回全部动态 exits list', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const creatorACtx = await playwright.request.newContext({
      baseURL: origin,
    });
    const creatorBCtx = await playwright.request.newContext({
      baseURL: origin,
    });

    try {
      const token = `lfr-${Date.now().toString(36)}`;
      const creatorA = await loginApiUser(
        creatorACtx,
        makeEmail('list-author-a'),
        `列表作者甲_${token.slice(-4)}`,
      );
      const creatorB = await loginApiUser(
        creatorBCtx,
        makeEmail('list-author-b'),
        `列表作者乙_${token.slice(-4)}`,
      );

      const postAContent = `甲的列表动态 ${token}`;
      const postBContent = `乙的列表动态 ${token}`;
      await createPost(creatorACtx, postAContent);
      await createPost(creatorBCtx, postBContent);

      await page.setViewportSize({ width: 1280, height: 800 });
      await loginPageUser(page, makeEmail('list-viewer'), '筛选测试用户');

      const list = await createUserList(
        page.request,
        '核心研发清单',
        '测试列表',
      );
      await addUserListMember(page.request, list.id, creatorA.id);
      await addUserListMember(page.request, list.id, creatorB.id);

      // Navigate directly into the private list
      await page.goto(`/?listId=${encodeURIComponent(list.id)}`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(page.getByTestId('active-list-banner')).toContainText(
        '核心研发清单',
      );
      await expect(page.getByText(postAContent)).toBeVisible();
      await expect(page.getByText(postBContent)).toBeVisible();

      // Apply structured author filter inside the private list
      await page.getByTestId('desktop-filter-toggle').click();
      await expect(page.getByTestId('desktop-filter-panel')).toBeVisible();
      await page.getByTestId('desktop-filter-author').fill(creatorA.nickname);
      await page.getByTestId('desktop-filter-apply').click();

      const filterBar = page.getByTestId('active-filter-bar');
      await expect(filterBar).toBeVisible();
      await expect(page.getByText(postAContent)).toBeVisible();
      await expect(page.getByText(postBContent)).toHaveCount(0);

      // 1. Click "清除全部" in ActiveFeedFilterBar -> stays in private list & preserves ?listId=<id>
      await filterBar.getByRole('button', { name: '清除全部' }).click();
      await expect(page.getByTestId('active-filter-bar')).toHaveCount(0);
      await expect(page.getByTestId('active-list-banner')).toContainText(
        '核心研发清单',
      );
      await expect(page.getByText(postAContent)).toBeVisible();
      await expect(page.getByText(postBContent)).toBeVisible();
      expect(new URL(page.url()).searchParams.get('listId')).toBe(list.id);

      await page.screenshot({
        path: '/tmp/list-filter-reset-preserved.png',
      });

      // 2. Simulate filtered feed error inside the private list
      let failFilteredListRequest = true;
      await page.route('**/api/posts*', async (route) => {
        const url = new URL(route.request().url());
        if (
          failFilteredListRequest &&
          url.searchParams.get('listId') === list.id &&
          url.searchParams.get('author')
        ) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '模拟列表筛选请求失败' }),
          });
          return;
        }
        await route.continue();
      });

      await page.getByTestId('desktop-filter-toggle').click();
      await page.getByTestId('desktop-filter-author').fill(creatorA.nickname);
      await page.getByTestId('desktop-filter-apply').click();

      const errorBanner = page.getByTestId('feed-error-state');
      await expect(errorBanner).toBeVisible();
      await expect(errorBanner).toContainText('模拟列表筛选请求失败');

      // Click "清除筛选" in error state -> stays in private list & recovers list timeline
      await errorBanner.getByRole('button', { name: '清除筛选' }).click();
      await expect(page.getByTestId('feed-error-state')).toHaveCount(0);
      await expect(page.getByTestId('active-list-banner')).toContainText(
        '核心研发清单',
      );
      expect(new URL(page.url()).searchParams.get('listId')).toBe(list.id);
      await expect(page.getByText(postBContent)).toBeVisible();

      // 3. Trigger error again and click "返回全部动态" -> exits private list
      await page.getByTestId('desktop-filter-toggle').click();
      await page.getByTestId('desktop-filter-author').fill(creatorA.nickname);
      await page.getByTestId('desktop-filter-apply').click();
      await expect(errorBanner).toBeVisible();

      failFilteredListRequest = false;
      await errorBanner.getByRole('button', { name: '返回全部动态' }).click();
      await expect(page.getByTestId('active-list-banner')).toHaveCount(0);
      expect(new URL(page.url()).searchParams.get('listId')).toBeNull();
    } finally {
      await creatorACtx.dispose();
      await creatorBCtx.dispose();
    }
  });

  test('UserListsManagerDialog drops stale slow member responses when rapidly switching lists', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const memberACtx = await playwright.request.newContext({ baseURL: origin });
    const memberBCtx = await playwright.request.newContext({ baseURL: origin });

    try {
      const token = `race-${Date.now().toString(36)}`;
      const memberA = await loginApiUser(
        memberACtx,
        makeEmail('race-member-a'),
        `慢列表成员_${token.slice(-4)}`,
      );
      const memberB = await loginApiUser(
        memberBCtx,
        makeEmail('race-member-b'),
        `快列表成员_${token.slice(-4)}`,
      );

      await page.setViewportSize({ width: 1280, height: 800 });
      await loginPageUser(page, makeEmail('race-owner'), '列表切换测试者');

      const listA = await createUserList(page.request, '列表A-慢响应');
      const listB = await createUserList(page.request, '列表B-快响应');
      await addUserListMember(page.request, listA.id, memberA.id);
      await addUserListMember(page.request, listB.id, memberB.id);

      // Hold listA's /members request until we explicitly release it after listB loads
      const listAGate: { release: (() => void) | null } = { release: null };
      const listARequestStarted = new Promise<void>((resolve) => {
        void page.route(
          `**/api/lists/${encodeURIComponent(listA.id)}/members`,
          async (route) => {
            resolve();
            await new Promise<void>((unblock) => {
              listAGate.release = unblock;
            });
            await route.continue();
          },
        );
      });

      await page.goto(`/?listId=${encodeURIComponent(listA.id)}`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(page.getByTestId('active-list-banner')).toContainText(
        '列表A-慢响应',
      );

      // Open manager dialog -> starts slow loadMembers(listA.id)
      await page.getByTestId('active-list-edit-btn').click();
      const dialog = page.getByTestId('user-lists-manager-dialog');
      await expect(dialog).toBeVisible();
      await listARequestStarted;

      // Immediately switch to listB while listA is still in-flight
      await page.getByTestId(`lists-manager-item-${listB.id}`).click();
      await expect(
        page.getByTestId(`lists-manager-member-${memberB.id}`),
      ).toBeVisible();
      await expect(
        page.getByTestId(`lists-manager-member-${memberA.id}`),
      ).toHaveCount(0);

      // Release stale listA response -> must NOT overwrite listB's member list
      expect(listAGate.release).not.toBeNull();
      listAGate.release?.();
      await page.waitForTimeout(300);

      await expect(
        page.getByTestId(`lists-manager-member-${memberB.id}`),
      ).toBeVisible();
      await expect(
        page.getByTestId(`lists-manager-member-${memberA.id}`),
      ).toHaveCount(0);

      await page.screenshot({
        path: '/tmp/lists-manager-race-guard.png',
      });
    } finally {
      await memberACtx.dispose();
      await memberBCtx.dispose();
    }
  });

  test('BookmarkCollectionPickerDialog drops stale slow membership responses when switching posts', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const authorCtx = await playwright.request.newContext({ baseURL: origin });

    try {
      const token = `bmrace-${Date.now().toString(36)}`;
      await loginApiUser(
        authorCtx,
        makeEmail('bm-author'),
        `收藏作者_${token.slice(-4)}`,
      );

      const postAId = await createPost(authorCtx, `慢收藏帖子A ${token}`);
      const postBId = await createPost(authorCtx, `快收藏帖子B ${token}`);

      await page.setViewportSize({ width: 1280, height: 800 });
      await loginPageUser(
        page,
        makeEmail('bm-viewer'),
        '收藏切换测试者',
        '/bookmarks',
      );

      // Bookmark both posts
      await expect(
        (
          await page.request.post(
            `/api/posts/${encodeURIComponent(postAId)}/bookmark`,
          )
        ).status(),
      ).toBe(200);
      await expect(
        (
          await page.request.post(
            `/api/posts/${encodeURIComponent(postBId)}/bookmark`,
          )
        ).status(),
      ).toBe(200);

      // Create two collections: colA contains postA, colB contains postB
      const colARes = await page.request.post('/api/bookmark-collections', {
        data: { name: '收藏夹A' },
      });
      expect(colARes.status()).toBe(201);
      const colAId = (await colARes.json()).collection.id as string;

      const colBRes = await page.request.post('/api/bookmark-collections', {
        data: { name: '收藏夹B' },
      });
      expect(colBRes.status()).toBe(201);
      const colBId = (await colBRes.json()).collection.id as string;

      expect(
        (
          await page.request.post(
            `/api/bookmark-collections/${encodeURIComponent(colAId)}/items`,
            { data: { postId: postAId } },
          )
        ).status(),
      ).toBe(200);
      expect(
        (
          await page.request.post(
            `/api/bookmark-collections/${encodeURIComponent(colBId)}/items`,
            { data: { postId: postBId } },
          )
        ).status(),
      ).toBe(200);

      // Intercept postA's memberships request and hold it until postB finishes
      const postAGate: { release: (() => void) | null } = { release: null };
      const postARequestStarted = new Promise<void>((resolve) => {
        void page.route(
          `**/api/bookmark-collections/memberships/${encodeURIComponent(postAId)}`,
          async (route) => {
            resolve();
            await new Promise<void>((unblock) => {
              postAGate.release = unblock;
            });
            await route.continue();
          },
        );
      });

      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(
        page.getByTestId(`post-bookmark-collections-${postAId}`),
      ).toBeVisible();
      await expect(
        page.getByTestId(`post-bookmark-collections-${postBId}`),
      ).toBeVisible();

      // Open picker for postA (slow), wait for request to start, then close it
      await page.getByTestId(`post-bookmark-collections-${postAId}`).click();
      await expect(
        page.getByTestId('bookmark-collection-picker-dialog'),
      ).toBeVisible();
      await postARequestStarted;

      await page.keyboard.press('Escape');
      await expect(
        page.getByTestId('bookmark-collection-picker-dialog'),
      ).toHaveCount(0);

      // Immediately open picker for postB (fast)
      await page.getByTestId(`post-bookmark-collections-${postBId}`).click();
      const pickerDialog = page.getByTestId(
        'bookmark-collection-picker-dialog',
      );
      await expect(pickerDialog).toBeVisible();

      const rowColA = page.getByTestId(`picker-collection-row-${colAId}`);
      const rowColB = page.getByTestId(`picker-collection-row-${colBId}`);
      await expect(rowColB).toHaveClass(/border-accent\/40/);
      await expect(rowColA).not.toHaveClass(/border-accent\/40/);

      // Release stale postA response -> must NOT overwrite postB's checkmarks
      expect(postAGate.release).not.toBeNull();
      postAGate.release?.();
      await page.waitForTimeout(300);

      await expect(rowColB).toHaveClass(/border-accent\/40/);
      await expect(rowColA).not.toHaveClass(/border-accent\/40/);

      await page.screenshot({
        path: '/tmp/bookmark-picker-race-guard.png',
      });
    } finally {
      await authorCtx.dispose();
    }
  });
});
