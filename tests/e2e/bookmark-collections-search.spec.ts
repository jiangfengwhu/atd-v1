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

async function toggleBookmark(
  request: APIRequestContext,
  postId: string,
): Promise<void> {
  const res = await request.post(
    `/api/posts/${encodeURIComponent(postId)}/bookmark`,
  );
  expect(res.status()).toBe(200);
}

async function loginPageUser(
  page: Page,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const user = await loginApiUser(page.request, email, nickname);
  await page.goto('/bookmarks', { waitUntil: 'networkidle' });
  return user;
}

test.describe('Bookmark collections, bookmark search, and in:bookmarks operator', () => {
  test('E2E: CRUD collections, assign posts, filter/search bookmarks, reload persistence, delete collection & unbookmark consistency, and global in:bookmarks', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const anonCtx = await playwright.request.newContext({ baseURL: origin });
    const authorCtx = await playwright.request.newContext({ baseURL: origin });

    try {
      const token = `bm${Date.now().toString(36)}`;
      const authorNick = `架构作者_${token.slice(-4)}`;
      await loginApiUser(authorCtx, makeEmail('author'), authorNick);

      const postAiId = await createPost(
        authorCtx,
        `向量检索与 RAG 工程实践 ${token} #AI`,
        ['AI'],
      );
      const postFeId = await createPost(
        authorCtx,
        `React 渲染性能优化清单 ${token} #前端`,
        ['前端'],
      );
      const postUncatId = await createPost(
        authorCtx,
        `Edge Worker 缓存架构笔记 ${token} #架构`,
        ['架构'],
      );
      const postNotBookmarkedId = await createPost(
        authorCtx,
        `未收藏的公开 AI 动态 ${token} #AI`,
        ['AI'],
      );

      // Login main viewer and bookmark 3 posts
      await loginPageUser(
        page,
        makeEmail('viewer'),
        `收藏用户_${token.slice(-4)}`,
      );
      await toggleBookmark(page.request, postAiId);
      await toggleBookmark(page.request, postFeId);
      await toggleBookmark(page.request, postUncatId);

      await page.reload({ waitUntil: 'networkidle' });

      // Verify initial counts on /bookmarks
      await expect(page.getByTestId('bookmarks-total-summary')).toContainText(
        '共 3 条',
      );
      await expect(
        page.getByTestId('bookmarks-collection-tab-all'),
      ).toContainText('3');
      await expect(
        page.getByTestId('bookmarks-collection-tab-uncategorized'),
      ).toContainText('3');

      // 1. Open collection manager, create two collections, and rename one
      await page.getByTestId('bookmarks-manage-collections-btn').click();
      const managerDialog = page.getByTestId(
        'bookmark-collections-manager-dialog',
      );
      await expect(managerDialog).toBeVisible();

      await page.getByTestId('manager-create-name-input').fill('AI 专题');
      await page
        .getByTestId('manager-create-desc-input')
        .fill('大模型与检索实践');
      await page.getByTestId('manager-create-submit-btn').click();
      await expect(managerDialog).toContainText('AI 专题');

      await page.getByTestId('manager-create-name-input').fill('前端性能');
      await page.getByTestId('manager-create-submit-btn').click();
      await expect(managerDialog).toContainText('前端性能');

      // Rename "AI 专题" -> "AI 与 RAG"
      await managerDialog
        .getByRole('button', { name: '编辑收藏夹 AI 专题' })
        .click();
      await page.getByTestId('manager-edit-name-input').fill('AI 与 RAG');
      await page.getByTestId('manager-edit-save-btn').click();
      await expect(managerDialog).toContainText('AI 与 RAG');

      // Close manager dialog
      await page.keyboard.press('Escape');
      await expect(managerDialog).toBeHidden();

      // 2. Assign postAiId to "AI 与 RAG" and "前端性能" via card action button
      await page.getByTestId(`post-bookmark-collections-${postAiId}`).click();
      const pickerDialog = page.getByTestId(
        'bookmark-collection-picker-dialog',
      );
      await expect(pickerDialog).toBeVisible();

      await pickerDialog.getByRole('button', { name: /AI 与 RAG/ }).click();
      await pickerDialog.getByRole('button', { name: /前端性能/ }).click();

      if (process.env.CAPTURE_SCREENSHOTS === '1') {
        await page.screenshot({
          path: '/tmp/bookmarks-collection-picker.png',
        });
      }

      await page.keyboard.press('Escape');
      await expect(pickerDialog).toBeHidden();

      // Assign postFeId to "前端性能"
      await page.getByTestId(`post-bookmark-collections-${postFeId}`).click();
      await expect(pickerDialog).toBeVisible();
      await pickerDialog.getByRole('button', { name: /前端性能/ }).click();
      await page.keyboard.press('Escape');
      await expect(pickerDialog).toBeHidden();

      // Verify updated counts in collection switcher bar
      await expect(
        page.getByTestId('bookmarks-collection-tab-uncategorized'),
      ).toContainText('1');

      if (process.env.CAPTURE_SCREENSHOTS === '1') {
        await page.screenshot({
          path: '/tmp/bookmarks-collections-view.png',
          fullPage: false,
        });
      }

      // 3. Switch to "未分类" -> only postUncatId visible
      await page.getByTestId('bookmarks-collection-tab-uncategorized').click();
      await expect(page.getByTestId('bookmarks-total-summary')).toContainText(
        '共命中 1 条',
      );
      await expect(page.locator('main article:visible')).toHaveCount(1);
      await expect(page.locator('main article:visible').first()).toContainText(
        'Edge Worker 缓存架构笔记',
      );

      // 4. Switch to "前端性能" and search with combined operators (#前端 + from:<author> + keyword)
      await page
        .getByTestId('bookmarks-collection-bar')
        .getByRole('button', { name: /前端性能/ })
        .click();
      await expect(page.getByTestId('bookmarks-total-summary')).toContainText(
        '共命中 2 条',
      );

      await page
        .getByTestId('bookmarks-search-input')
        .fill(`#前端 from:${authorNick} 性能优化`);
      await expect(page.getByTestId('bookmarks-total-summary')).toContainText(
        '共命中 1 条',
      );
      await expect(page.locator('main article:visible')).toHaveCount(1);
      await expect(page.locator('main article:visible').first()).toContainText(
        'React 渲染性能优化清单',
      );

      // Clear filters -> back to all 3 bookmarks
      await page.getByTestId('bookmarks-clear-filters-btn').click();
      await expect(page.getByTestId('bookmarks-total-summary')).toContainText(
        '共 3 条',
      );

      // 5. Reload page and verify persistence
      await page.reload({ waitUntil: 'networkidle' });
      await expect(page.getByTestId('bookmarks-collection-bar')).toContainText(
        'AI 与 RAG',
      );
      await expect(
        page.getByTestId('bookmarks-collection-tab-uncategorized'),
      ).toContainText('1');

      // 6. Delete collection "AI 与 RAG" -> all 3 bookmarks remain in "全部收藏"
      await page.getByTestId('bookmarks-manage-collections-btn').click();
      await expect(managerDialog).toBeVisible();
      await managerDialog
        .getByRole('button', { name: '删除收藏夹 AI 与 RAG' })
        .click();
      const confirmDialog = page.getByTestId(
        'confirm-delete-bookmark-collection-dialog',
      );
      await expect(confirmDialog).toBeVisible();
      await confirmDialog.getByRole('button', { name: '确认删除' }).click();
      await expect(confirmDialog).toBeHidden();
      await page.keyboard.press('Escape');
      await expect(managerDialog).toBeHidden();

      await expect(
        page.getByTestId('bookmarks-collection-tab-all'),
      ).toContainText('3');
      await expect(
        page.getByTestId('bookmarks-collection-bar'),
      ).not.toContainText('AI 与 RAG');

      // 7. Unbookmark postFeId -> collection "前端性能" count decrements from 2 to 1
      await page
        .getByTestId('bookmarks-collection-bar')
        .getByRole('button', { name: /前端性能/ })
        .click();
      await expect(page.locator('main article:visible')).toHaveCount(2);
      const feCard = page
        .locator('main article:visible')
        .filter({ hasText: 'React 渲染性能优化清单' })
        .first();
      await feCard.getByRole('button', { name: '取消收藏' }).click();
      await expect(page.locator('main article:visible')).toHaveCount(1);
      await expect(
        page.getByTestId('bookmarks-collection-tab-all'),
      ).toContainText('2');

      // 8. Verify global search in:bookmarks / in:library
      const anonSearchRes = await anonCtx.get(
        `/api/posts?q=${encodeURIComponent(`in:bookmarks ${token}`)}`,
      );
      expect(anonSearchRes.status()).toBe(401);

      const authSearchRes = await page.request.get(
        `/api/posts?q=${encodeURIComponent(`in:library #AI ${token}`)}`,
      );
      expect(authSearchRes.status()).toBe(200);
      const authSearchJson = (await authSearchRes.json()) as {
        posts: Array<{ id: string }>;
        total: number;
      };
      expect(authSearchJson.total).toBe(1);
      expect(authSearchJson.posts.map((p) => p.id)).toEqual([postAiId]);
      expect(authSearchJson.posts.map((p) => p.id)).not.toContain(
        postNotBookmarkedId,
      );
    } finally {
      await anonCtx.dispose();
      await authorCtx.dispose();
    }
  });

  test('E2E: BookmarksView PostCards skip re-renders on search typing and dialog toggles, and only re-render affected cards on collection updates', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const renderedPostIds: string[] = [];
      (
        window as unknown as {
          __ATD_BM_RENDERS__?: string[];
          __ATD_BM_RESET__?: () => void;
          __ATD_PERF_HOOK__?: { onPostCardRender?: (postId: string) => void };
        }
      ).__ATD_BM_RENDERS__ = renderedPostIds;
      (
        window as unknown as { __ATD_BM_RESET__?: () => void }
      ).__ATD_BM_RESET__ = () => {
        renderedPostIds.length = 0;
      };
      (
        window as unknown as {
          __ATD_PERF_HOOK__?: { onPostCardRender?: (postId: string) => void };
        }
      ).__ATD_PERF_HOOK__ = {
        onPostCardRender: (postId: string) => {
          renderedPostIds.push(postId);
        },
      };
    });

    const token = `bmmemo${Date.now().toString(36)}`;
    await loginPageUser(
      page,
      makeEmail('bmmemo'),
      `记忆化用户_${token.slice(-4)}`,
    );

    const post1Id = await createPost(
      page.request,
      `记忆化测试动态一 ${token}`,
      ['AI'],
    );
    const post2Id = await createPost(
      page.request,
      `记忆化测试动态二 ${token}`,
      ['前端'],
    );
    const post3Id = await createPost(
      page.request,
      `记忆化测试动态三 ${token}`,
      ['架构'],
    );

    await toggleBookmark(page.request, post1Id);
    await toggleBookmark(page.request, post2Id);
    await toggleBookmark(page.request, post3Id);

    const createCol = async (name: string) => {
      const res = await page.request.post('/api/bookmark-collections', {
        data: { name },
      });
      expect(res.status()).toBe(201);
      const json = (await res.json()) as { collection: { id: string } };
      return json.collection.id;
    };

    const colAiId = await createCol('AI 专题');
    const colFeId = await createCol('前端性能');

    // Assign post1 -> colAi, post2 -> colFe, post3 -> uncategorized
    expect(
      (
        await page.request.post(`/api/bookmark-collections/${colAiId}/items`, {
          data: { postId: post1Id },
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await page.request.post(`/api/bookmark-collections/${colFeId}/items`, {
          data: { postId: post2Id },
        })
      ).status(),
    ).toBe(200);

    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('main article:visible')).toHaveCount(3);
    await expect(
      page.getByTestId(`post-bookmark-collections-${post1Id}`),
    ).toContainText('AI 专题');
    await expect(
      page.getByTestId(`post-bookmark-collections-${post2Id}`),
    ).toContainText('前端性能');

    const resetRenders = () =>
      page.evaluate(() => {
        (
          window as unknown as { __ATD_BM_RESET__?: () => void }
        ).__ATD_BM_RESET__?.();
      });
    const getRenders = () =>
      page.evaluate(() => [
        ...((window as unknown as { __ATD_BM_RENDERS__?: string[] })
          .__ATD_BM_RENDERS__ ?? []),
      ]);

    await resetRenders();

    // 1. Typing in search input (before debounce triggers refetch) causes 0 PostCard re-renders
    const searchInput = page.getByTestId('bookmarks-search-input');
    await searchInput.fill('AI');
    expect(await getRenders()).toEqual([]);
    await searchInput.fill('');
    expect(await getRenders()).toEqual([]);

    // 2. Opening & closing BookmarkCollectionsManagerDialog causes 0 PostCard re-renders
    await page.getByTestId('bookmarks-manage-collections-btn').click();
    const managerDialog = page.getByTestId(
      'bookmark-collections-manager-dialog',
    );
    await expect(managerDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(managerDialog).toBeHidden();
    expect(await getRenders()).toEqual([]);

    // 3. Opening & closing BookmarkCollectionPickerDialog causes 0 PostCard re-renders
    await page.getByTestId(`post-bookmark-collections-${post1Id}`).click();
    const pickerDialog = page.getByTestId('bookmark-collection-picker-dialog');
    await expect(pickerDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(pickerDialog).toBeHidden();
    expect(await getRenders()).toEqual([]);

    // 4. Renaming colAi -> "AI 与 RAG" only re-renders post1Id (post2Id & post3Id stay untouched)
    await page.getByTestId('bookmarks-manage-collections-btn').click();
    await expect(managerDialog).toBeVisible();
    await managerDialog
      .getByRole('button', { name: '编辑收藏夹 AI 专题' })
      .click();
    await page.getByTestId('manager-edit-name-input').fill('AI 与 RAG');
    await page.getByTestId('manager-edit-save-btn').click();
    await expect(managerDialog).toContainText('AI 与 RAG');
    await page.keyboard.press('Escape');
    await expect(managerDialog).toBeHidden();

    await expect(
      page.getByTestId(`post-bookmark-collections-${post1Id}`),
    ).toContainText('AI 与 RAG');
    const renameRenders = await getRenders();
    expect(renameRenders.length).toBeGreaterThan(0);
    expect(renameRenders.every((id) => id === post1Id)).toBe(true);

    // 5. Assigning post1Id to colFe as well only re-renders post1Id and updates badge to "2 个收藏夹"
    await resetRenders();
    await page.getByTestId(`post-bookmark-collections-${post1Id}`).click();
    await expect(pickerDialog).toBeVisible();
    await pickerDialog.getByRole('button', { name: /前端性能/ }).click();
    await page.keyboard.press('Escape');
    await expect(pickerDialog).toBeHidden();

    await expect(
      page.getByTestId(`post-bookmark-collections-${post1Id}`),
    ).toContainText('2 个收藏夹');
    const membershipRenders = await getRenders();
    expect(membershipRenders.length).toBeGreaterThan(0);
    expect(membershipRenders.every((id) => id === post1Id)).toBe(true);
  });
});
