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

async function loginPageUser(
  page: Page,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const user = await loginApiUser(page.request, email, nickname);
  await page.goto('/', { waitUntil: 'networkidle' });
  return user;
}

test.describe('Private personal user lists & list timeline', () => {
  test('E2E: profile quick add-to-list, home list switcher + URL persistence, empty states, and list management', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const creatorCtx = await playwright.request.newContext({ baseURL: origin });
    const outsiderCtx = await playwright.request.newContext({
      baseURL: origin,
    });

    try {
      const uniqueToken = `list-e2e-${Date.now().toString(36)}`;
      const creator = await loginApiUser(
        creatorCtx,
        makeEmail('creator'),
        `前端架构师_${uniqueToken.slice(-4)}`,
      );
      await loginApiUser(
        outsiderCtx,
        makeEmail('outsider'),
        `其他作者_${uniqueToken.slice(-4)}`,
      );

      // Seed one post from creator and one from outsider
      const creatorPostContent = `前端列表专属动态 ${uniqueToken} #前端架构`;
      const outsiderPostContent = `非列表成员动态 ${uniqueToken} #杂谈`;

      const cpRes = await creatorCtx.post('/api/posts', {
        data: { content: creatorPostContent },
      });
      expect(cpRes.status()).toBe(201);

      const opRes = await outsiderCtx.post('/api/posts', {
        data: { content: outsiderPostContent },
      });
      expect(opRes.status()).toBe(201);

      // Viewer logs in on browser page
      await page.setViewportSize({ width: 1280, height: 800 });
      await loginPageUser(page, makeEmail('viewer'), '列表体验者');

      // 1. Navigate to creator's profile and click "加入列表" from user action menu
      await page.goto(`/users/${encodeURIComponent(creator.id)}`, {
        waitUntil: 'networkidle',
      });
      await page.getByTestId('profile-safety-menu').click();
      const addToListBtn = page.getByTestId('profile-add-to-list-btn');
      await expect(addToListBtn).toBeVisible();
      await addToListBtn.click();

      const addDialog = page.getByTestId('add-to-list-dialog');
      await expect(addDialog).toBeVisible();

      // Inline create a private list and auto-add creator
      await page.getByTestId('add-to-list-new-name-input').fill('前端开发精选');
      await page.getByTestId('add-to-list-create-btn').click();

      // Wait for list item to appear as checked (aria-pressed="true")
      const createdListItem = addDialog.locator(
        'button[data-testid^="add-to-list-item-"]',
      );
      await expect(createdListItem).toHaveCount(1);
      await expect(createdListItem.first()).toHaveAttribute(
        'aria-pressed',
        'true',
      );

      // Capture screenshot of Profile "加入列表" dialog
      await page.screenshot({
        path: '/tmp/user-lists-profile-add-dialog.png',
      });

      // Reload profile page and verify membership persists
      await page.reload({ waitUntil: 'networkidle' });
      await page.getByTestId('profile-safety-menu').click();
      await page.getByTestId('profile-add-to-list-btn').click();
      await expect(
        page
          .getByTestId('add-to-list-dialog')
          .locator('button[data-testid^="add-to-list-item-"]')
          .first(),
      ).toHaveAttribute('aria-pressed', 'true');

      // 2. Return to home page and switch to the private list via list switcher
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.getByTestId('feed-list-switcher-btn').click();
      const switcherMenu = page.getByTestId('feed-list-switcher-menu');
      await expect(switcherMenu).toBeVisible();

      const listOption = switcherMenu
        .locator('button[data-testid^="feed-list-option-"]')
        .first();
      await expect(listOption).toContainText('前端开发精选');
      await listOption.click();

      // Verify URL contains listId and active list banner is visible
      await expect(page).toHaveURL(/\?listId=/);
      const banner = page.getByTestId('active-list-banner');
      await expect(banner).toBeVisible();
      await expect(banner).toContainText('前端开发精选');
      await expect(banner).toContainText('1 位成员');

      // Verify ONLY creator's post appears and outsider's post does NOT appear
      await expect(page.getByText(creatorPostContent)).toBeVisible();
      await expect(page.getByText(outsiderPostContent)).toHaveCount(0);

      // Capture screenshot of Home Private List Timeline
      await page.screenshot({
        path: '/tmp/user-lists-home-timeline.png',
      });

      // Refresh page and verify list timeline restores directly from URL
      await page.reload({ waitUntil: 'networkidle' });
      await expect(page.getByTestId('active-list-banner')).toContainText(
        '前端开发精选',
      );
      await expect(page.getByText(creatorPostContent)).toBeVisible();
      await expect(page.getByText(outsiderPostContent)).toHaveCount(0);

      // 3. Open List Manager from active list banner, rename list, inspect members
      await page.getByTestId('active-list-edit-btn').click();
      const managerDialog = page.getByTestId('user-lists-manager-dialog');
      await expect(managerDialog).toBeVisible();
      await expect(
        page.getByTestId(`lists-manager-member-${creator.id}`),
      ).toBeVisible();

      // Capture screenshot of List Management Dialog
      await page.screenshot({
        path: '/tmp/user-lists-manager-dialog.png',
      });

      // Rename list and add description
      await page.getByTestId('lists-manager-edit-btn').click();
      await page.getByTestId('lists-manager-edit-name').fill('核心前端圈');
      await page
        .getByTestId('lists-manager-edit-desc')
        .fill('聚焦架构与工程效率');
      await page.getByTestId('lists-manager-edit-save').click();
      await expect(managerDialog).toContainText('核心前端圈');

      // Remove member and verify empty list state on timeline
      await page
        .getByTestId(`lists-manager-remove-member-${creator.id}`)
        .click();
      await expect(
        page.getByTestId(`lists-manager-member-${creator.id}`),
      ).toHaveCount(0);

      // Close manager dialog (Escape) and verify empty list guidance
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('empty-list-no-members')).toBeVisible();
      await expect(page.getByTestId('empty-list-no-members')).toContainText(
        '暂无成员',
      );

      // 4. Delete list with confirmation and verify return to default feed
      await page.getByTestId('active-list-edit-btn').click();
      await page.getByTestId('lists-manager-delete-btn').click();
      const confirmDialog = page.getByTestId(
        'lists-manager-delete-confirm-dialog',
      );
      await expect(confirmDialog).toBeVisible();
      await confirmDialog.getByRole('button', { name: '确认删除' }).click();

      await expect(page.getByTestId('active-list-banner')).toHaveCount(0);
      await expect(page).not.toHaveURL(/listId=/);
    } finally {
      await creatorCtx.dispose();
      await outsiderCtx.dispose();
    }
  });

  test('E2E: structured filter & reload preserve listId, filtered empty state offers clear-filter, and account switch/logout clear listId without 403', async ({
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
      const token = `lstflt-${Date.now().toString(36)}`;
      const creatorA = await loginApiUser(
        creatorACtx,
        makeEmail('list-ca'),
        `列表作者A_${token.slice(-4)}`,
      );
      const creatorB = await loginApiUser(
        creatorBCtx,
        makeEmail('list-cb'),
        `列表作者B_${token.slice(-4)}`,
      );

      const postA = `列表作者A专属动态 ${token}`;
      const postB = `列表作者B专属动态 ${token}`;
      expect(
        (
          await creatorACtx.post('/api/posts', { data: { content: postA } })
        ).status(),
      ).toBe(201);
      expect(
        (
          await creatorBCtx.post('/api/posts', { data: { content: postB } })
        ).status(),
      ).toBe(201);

      // Login viewerA and viewerB into the same browser session (multi-account)
      await page.setViewportSize({ width: 1280, height: 800 });
      const viewerB = await loginApiUser(
        page.request,
        makeEmail('list-vb'),
        `列表切换B_${token.slice(-4)}`,
      );
      const viewerA = await loginApiUser(
        page.request,
        makeEmail('list-va'),
        `列表切换A_${token.slice(-4)}`,
      );

      // Create private list owned by viewerA with creatorA and creatorB
      const createListRes = await page.request.post('/api/lists', {
        data: { name: '核心关注圈' },
      });
      expect(createListRes.status()).toBe(201);
      const createdList = (await createListRes.json()).list as {
        id: string;
        name: string;
      };
      expect(
        (
          await page.request.post(`/api/lists/${createdList.id}/members`, {
            data: { userId: creatorA.id },
          })
        ).status(),
      ).toBe(200);
      expect(
        (
          await page.request.post(`/api/lists/${createdList.id}/members`, {
            data: { userId: creatorB.id },
          })
        ).status(),
      ).toBe(200);

      const forbiddenPostsResponses: number[] = [];
      page.on('response', (res) => {
        if (res.url().includes('/api/posts') && res.status() === 403) {
          forbiddenPostsResponses.push(res.status());
        }
      });

      // Open viewerA's list timeline directly
      await page.goto(`/?listId=${encodeURIComponent(createdList.id)}`, {
        waitUntil: 'networkidle',
      });
      await expect(page.getByTestId('active-list-banner')).toContainText(
        '核心关注圈',
      );
      await expect(page.getByText(postA)).toBeVisible();
      await expect(page.getByText(postB)).toBeVisible();

      // 1. Apply structured author filter -> URL keeps both listId and author, reload preserves both
      await page.getByTestId('desktop-filter-toggle').click();
      await expect(page.getByTestId('desktop-filter-panel')).toBeVisible();
      await page.getByTestId('desktop-filter-author').fill(creatorA.nickname);
      await page.getByTestId('desktop-filter-apply').click();

      await expect(page).toHaveURL(new RegExp(`listId=${createdList.id}`));
      await expect(page).toHaveURL(/author=/);
      await expect(page.getByText(postA)).toBeVisible();
      await expect(page.getByText(postB)).toHaveCount(0);

      await page.reload({ waitUntil: 'networkidle' });
      await expect(page).toHaveURL(new RegExp(`listId=${createdList.id}`));
      await expect(page.getByTestId('active-list-banner')).toContainText(
        '核心关注圈',
      );
      await expect(page.getByText(postA)).toBeVisible();
      await expect(page.getByText(postB)).toHaveCount(0);

      // 2. Apply non-matching structured filter -> shows empty-list-filtered with clear-filters button
      await page.getByTestId('desktop-filter-toggle').click();
      await page
        .getByTestId('desktop-filter-author')
        .fill(`不存在的作者_${token}`);
      await page.getByTestId('desktop-filter-apply').click();

      const filteredEmpty = page.getByTestId('empty-list-filtered');
      await expect(filteredEmpty).toBeVisible();
      await expect(page.getByTestId('empty-list-no-posts')).toHaveCount(0);
      await page.screenshot({
        path: '/tmp/list-filtered-empty-state.png',
      });

      // Click "清除筛选" -> stays in custom list, clears filter, restores list posts
      await page.getByTestId('empty-list-clear-filters-btn').click();
      await expect(page).toHaveURL(new RegExp(`listId=${createdList.id}`));
      await expect(page).not.toHaveURL(/author=/);
      await expect(page.getByText(postA)).toBeVisible();
      await expect(page.getByText(postB)).toBeVisible();

      // 3. Switch account from viewerA -> viewerB while on viewerA's private list
      await page
        .getByRole('button', { name: `个人资料 ${viewerA.nickname}` })
        .click();
      await page
        .getByRole('menuitem', { name: new RegExp(viewerB.nickname) })
        .click();

      await expect(page).not.toHaveURL(/listId=/);
      await expect(page.getByTestId('active-list-banner')).toHaveCount(0);
      await expect(page.getByTestId('feed-error-state')).toHaveCount(0);
      expect(forbiddenPostsResponses).toEqual([]);

      // 4. Switch back to viewerA, open list again, then logout -> clears listId cleanly with zero 403
      await page
        .getByRole('button', { name: `个人资料 ${viewerB.nickname}` })
        .click();
      await page
        .getByRole('menuitem', { name: new RegExp(viewerA.nickname) })
        .click();
      await page.goto(`/?listId=${encodeURIComponent(createdList.id)}`, {
        waitUntil: 'networkidle',
      });
      await expect(page.getByTestId('active-list-banner')).toContainText(
        '核心关注圈',
      );

      await page
        .getByRole('button', { name: `个人资料 ${viewerA.nickname}` })
        .click();
      await page.getByRole('menuitem', { name: '退出全部账号' }).click();

      await expect(page).not.toHaveURL(/listId=/);
      await expect(page.getByTestId('active-list-banner')).toHaveCount(0);
      await expect(page.getByTestId('feed-error-state')).toHaveCount(0);
      expect(forbiddenPostsResponses).toEqual([]);
    } finally {
      await creatorACtx.dispose();
      await creatorBCtx.dispose();
    }
  });

  test('E2E: inline creator search in list manager, quick-create partial failure recovery, PostCard add-to-list, and desktop/mobile account entries', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const creatorCtx = await playwright.request.newContext({
      baseURL: origin,
    });

    try {
      const token = `lstqk-${Date.now().toString(36)}`;
      const creatorNickname = `搜人目标_${token.slice(-5)}`;
      const creator = await loginApiUser(
        creatorCtx,
        makeEmail('list-target'),
        creatorNickname,
      );
      const creatorPostRes = await creatorCtx.post('/api/posts', {
        data: { content: `快捷加表动态 ${token}` },
      });
      expect(creatorPostRes.status()).toBe(201);
      const creatorPost = (await creatorPostRes.json()).post as { id: string };

      await page.setViewportSize({ width: 1280, height: 800 });
      const viewer = await loginPageUser(
        page,
        makeEmail('list-quick-viewer'),
        `快捷体验者_${token.slice(-4)}`,
      );

      // Own post should NOT expose "加入列表"
      const ownPostRes = await page.request.post('/api/posts', {
        data: { content: `本人动态不显示加表 ${token}` },
      });
      expect(ownPostRes.status()).toBe(201);
      const ownPost = (await ownPostRes.json()).post as { id: string };
      await page.reload({ waitUntil: 'networkidle' });
      await expect(
        page.getByTestId(`post-more-menu-${ownPost.id}`),
      ).toHaveCount(0);

      // 1. Desktop account menu -> "设置中心" -> "自定义列表" -> create list -> inline search & add creator
      await page
        .getByRole('button', { name: `个人资料 ${viewer.nickname}` })
        .click();
      const desktopSettingsBtn = page.getByTestId(
        'desktop-account-settings-center-btn',
      );
      await expect(desktopSettingsBtn).toBeVisible();
      await desktopSettingsBtn.click();
      await expect(page.getByTestId('settings-page')).toBeVisible();
      await page.getByTestId('settings-nav-lists').click();

      const managerDialog = page.getByTestId('settings-section-lists');
      await expect(managerDialog).toBeVisible();
      await page.getByTestId('lists-manager-new-btn').click();
      await page.getByTestId('lists-manager-create-name').fill('就地搜人列表');
      await page.getByTestId('lists-manager-create-submit').click();
      await expect(managerDialog).toContainText('就地搜人列表');

      // Search creator inline and add
      const searchInput = page.getByTestId('lists-manager-member-search-input');
      await expect(searchInput).toBeVisible();
      await searchInput.fill(creatorNickname);
      const addCandidateBtn = page.getByTestId(
        `lists-manager-add-candidate-${creator.id}`,
      );
      await expect(addCandidateBtn).toBeVisible();
      await page.screenshot({
        path: '/tmp/list-manager-inline-search.png',
      });
      await addCandidateBtn.click();

      // Verify member added, count updated, and candidate filtered out from search results
      await expect(
        page.getByTestId(`lists-manager-member-${creator.id}`),
      ).toBeVisible();
      await expect(managerDialog).toContainText('1 位成员');
      await expect(addCandidateBtn).toHaveCount(0);

      await page.getByTestId('settings-back-home-btn').click();
      await expect(page).toHaveURL(/\/$/);

      // 2. PostCard more-menu -> "加入列表" -> quick-create partial failure recovery
      const moreMenuBtn = page.getByTestId(`post-more-menu-${creatorPost.id}`);
      await expect(moreMenuBtn).toBeVisible();
      await moreMenuBtn.click();
      const addToListMenuItem = page.getByTestId('safety-menu-add-to-list');
      await expect(addToListMenuItem).toBeVisible();
      await page.screenshot({
        path: '/tmp/post-card-add-to-list-menu.png',
      });
      await addToListMenuItem.click();

      const addDialog = page.getByTestId('add-to-list-dialog');
      await expect(addDialog).toBeVisible();

      // Intercept POST /api/lists/*/members to fail once (partial failure after list creation)
      let failOnce = true;
      await page.route('**/api/lists/*/members', async (route) => {
        if (route.request().method() === 'POST' && failOnce) {
          failOnce = false;
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '模拟加人失败' }),
          });
          return;
        }
        await route.continue();
      });

      await page
        .getByTestId('add-to-list-new-name-input')
        .fill('部分失败恢复列表');
      await page.getByTestId('add-to-list-create-btn').click();

      // Newly created list appears immediately in checklist with aria-pressed="false" + error banner
      await expect(addDialog).toContainText('部分失败恢复列表');
      await expect(addDialog).toContainText('模拟加人失败');
      const partialListBtn = addDialog
        .locator('button[data-testid^="add-to-list-item-"]')
        .filter({ hasText: '部分失败恢复列表' });
      await expect(partialListBtn).toHaveCount(1);
      await expect(partialListBtn).toHaveAttribute('aria-pressed', 'false');

      // Retry by clicking the newly created list item -> succeeds and turns checked
      await partialListBtn.click();
      await expect(partialListBtn).toHaveAttribute('aria-pressed', 'true');
      await page.unroute('**/api/lists/*/members');
      await page.keyboard.press('Escape');

      // 3. Mobile account drawer -> "设置中心" -> "自定义列表"
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByTestId('mobile-account-trigger').click();
      const mobileDialog = page.getByTestId('mobile-account-dialog');
      await expect(mobileDialog).toBeVisible();
      const mobileSettingsBtn = page.getByTestId(
        'mobile-account-settings-center-btn',
      );
      await expect(mobileSettingsBtn).toBeVisible();
      await page.screenshot({
        path: '/tmp/mobile-account-lists-entry.png',
      });
      await mobileSettingsBtn.click();
      await expect(page.getByTestId('settings-mobile-nav')).toBeVisible();
      await page.getByTestId('settings-mobile-nav-lists').click();
      await expect(page.getByTestId('settings-section-lists')).toBeVisible();
    } finally {
      await creatorCtx.dispose();
    }
  });

  test('E2E: pin/unpin lists from dropdown and manager dialog, reorder pinned tabs, persist across reload, and mobile 375px horizontal scroll', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const creator1Ctx = await playwright.request.newContext({
      baseURL: origin,
    });
    const creator2Ctx = await playwright.request.newContext({
      baseURL: origin,
    });

    try {
      const token = `pinlst-${Date.now().toString(36)}`;
      const creator1 = await loginApiUser(
        creator1Ctx,
        makeEmail('pin-c1'),
        `AI研究员_${token.slice(-4)}`,
      );
      const creator2 = await loginApiUser(
        creator2Ctx,
        makeEmail('pin-c2'),
        `设计总监_${token.slice(-4)}`,
      );

      const post1 = `AI 圈专属动态 ${token}`;
      const post2 = `设计灵感专属动态 ${token}`;
      expect(
        (
          await creator1Ctx.post('/api/posts', { data: { content: post1 } })
        ).status(),
      ).toBe(201);
      expect(
        (
          await creator2Ctx.post('/api/posts', { data: { content: post2 } })
        ).status(),
      ).toBe(201);

      await page.setViewportSize({ width: 1280, height: 800 });
      await loginPageUser(
        page,
        makeEmail('pin-viewer'),
        `固定标签体验者_${token.slice(-4)}`,
      );

      // Seed 3 private lists for the viewer
      const createList = async (name: string) => {
        const res = await page.request.post('/api/lists', { data: { name } });
        expect(res.status()).toBe(201);
        return ((await res.json()) as { list: { id: string; name: string } })
          .list;
      };

      const aiList = await createList('AI 圈');
      const designList = await createList('设计灵感');
      const backendList = await createList('后端架构');

      expect(
        (
          await page.request.post(`/api/lists/${aiList.id}/members`, {
            data: { userId: creator1.id },
          })
        ).status(),
      ).toBe(200);
      expect(
        (
          await page.request.post(`/api/lists/${designList.id}/members`, {
            data: { userId: creator2.id },
          })
        ).status(),
      ).toBe(200);

      await page.goto('/', { waitUntil: 'networkidle' });

      // 1. Quick-pin "AI 圈" from the home dropdown switcher
      await page.getByTestId('feed-list-switcher-btn').click();
      await expect(page.getByTestId('feed-list-switcher-menu')).toBeVisible();
      await page.getByTestId(`feed-list-pin-toggle-${aiList.id}`).click();

      const aiTab = page.getByTestId(`feed-pinned-list-tab-${aiList.id}`);
      await expect(aiTab).toBeVisible();
      await expect(aiTab).toContainText('AI 圈');

      // 2. Open manager dialog, pin "设计灵感", and move it above "AI 圈"
      await page.getByTestId('feed-list-manage-btn').click();
      const managerDialog = page.getByTestId('user-lists-manager-dialog');
      await expect(managerDialog).toBeVisible();

      await page.getByTestId(`lists-manager-item-${designList.id}`).click();
      const pinBtn = page.getByTestId('lists-manager-pin-btn');
      await expect(pinBtn).toContainText('固定到首页');
      await pinBtn.click();
      await expect(pinBtn).toContainText('取消固定');

      // Reorder: move "设计灵感" up so it precedes "AI 圈"
      const moveUpBtn = page.getByTestId(
        `lists-manager-move-up-${designList.id}`,
      );
      await expect(moveUpBtn).toBeEnabled();
      await moveUpBtn.click();

      // Wait for reorder to reflect in top bar tabs
      const pinnedTabs = page
        .getByTestId('feed-nav-tabs')
        .locator('button[data-testid^="feed-pinned-list-tab-"]');
      await expect(pinnedTabs).toHaveCount(2);
      await expect(pinnedTabs.nth(0)).toContainText('设计灵感');
      await expect(pinnedTabs.nth(1)).toContainText('AI 圈');

      await page.screenshot({
        path: '/tmp/pinned-lists-manager-dialog.png',
      });

      await page.keyboard.press('Escape');
      await expect(managerDialog).toHaveCount(0);

      // 3. Click pinned tab "设计灵感" directly on top bar
      const designTab = page.getByTestId(
        `feed-pinned-list-tab-${designList.id}`,
      );
      await designTab.click();
      await expect(page).toHaveURL(new RegExp(`listId=${designList.id}`));
      await expect(designTab).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByText(post2)).toBeVisible();
      await expect(page.getByText(post1)).toHaveCount(0);

      await page.screenshot({
        path: '/tmp/pinned-lists-home-desktop.png',
      });

      // 4. Reload and verify pinned tabs order & active selection persist
      await page.reload({ waitUntil: 'networkidle' });
      await expect(pinnedTabs).toHaveCount(2);
      await expect(pinnedTabs.nth(0)).toContainText('设计灵感');
      await expect(pinnedTabs.nth(1)).toContainText('AI 圈');
      await expect(
        page.getByTestId(`feed-pinned-list-tab-${designList.id}`),
      ).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByText(post2)).toBeVisible();

      // 5. Unpin active list from dropdown: tab disappears, current timeline remains intact
      await page.getByTestId('feed-list-switcher-btn').click();
      await page.getByTestId(`feed-list-pin-toggle-${designList.id}`).click();
      await expect(
        page.getByTestId(`feed-pinned-list-tab-${designList.id}`),
      ).toHaveCount(0);
      await expect(page.getByTestId('active-list-banner')).toContainText(
        '设计灵感',
      );
      await expect(page.getByText(post2)).toBeVisible();
      await page.keyboard.press('Escape');

      // 6. Verify 375px narrow mobile layout: horizontal scroll works & switcher button is not squished
      for (const id of [designList.id, backendList.id]) {
        const res = await page.request.patch(`/api/lists/${id}`, {
          data: { isPinned: true },
        });
        expect(res.status()).toBe(200);
      }

      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto('/', { waitUntil: 'networkidle' });

      const navTabs = page.getByTestId('feed-nav-tabs');
      await expect(navTabs).toBeVisible();
      const scrollMetrics = await navTabs.evaluate((el) => ({
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      }));
      expect(scrollMetrics.scrollWidth).toBeGreaterThan(
        scrollMetrics.clientWidth,
      );

      const switcherBtn = page.getByTestId('feed-list-switcher-btn');
      const switcherBox = await switcherBtn.boundingBox();
      expect(switcherBox).not.toBeNull();
      if (switcherBox) {
        expect(switcherBox.width).toBeGreaterThanOrEqual(56);
        expect(switcherBox.x + switcherBox.width).toBeLessThanOrEqual(375);
      }

      await page.screenshot({
        path: '/tmp/pinned-lists-home-mobile-375.png',
      });
    } finally {
      await creator1Ctx.dispose();
      await creator2Ctx.dispose();
    }
  });

  test('E2E: curated list detail PostCard interactions, refresh sync after manager edits, unified owner/subscriber pin UX, and tab reset on list switch', async ({
    page,
    browser,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const member1Ctx = await playwright.request.newContext({ baseURL: origin });
    const member2Ctx = await playwright.request.newContext({ baseURL: origin });
    const subscriberCtx = await playwright.request.newContext({
      baseURL: origin,
    });

    try {
      const token = `curated-${Date.now().toString(36)}`;
      const member1 = await loginApiUser(
        member1Ctx,
        makeEmail('curated-m1'),
        `策展成员一_${token.slice(-4)}`,
      );
      const member2 = await loginApiUser(
        member2Ctx,
        makeEmail('curated-m2'),
        `策展成员二_${token.slice(-4)}`,
      );
      await loginApiUser(
        subscriberCtx,
        makeEmail('curated-sub'),
        `策展订阅者_${token.slice(-4)}`,
      );

      const m1PostContent = `策展列表互动测试动态 ${token} #策展测试`;
      const m2PostContent = `策展成员二新增动态 ${token}`;
      const m1PostRes = await member1Ctx.post('/api/posts', {
        data: { content: m1PostContent },
      });
      expect(m1PostRes.status()).toBe(201);
      const m1Post = (await m1PostRes.json()).post as { id: string };

      const m2PostRes = await member2Ctx.post('/api/posts', {
        data: { content: m2PostContent },
      });
      expect(m2PostRes.status()).toBe(201);

      // Owner logs in on browser page and creates two public lists (listA and listB)
      await page.setViewportSize({ width: 1280, height: 800 });
      const owner = await loginPageUser(
        page,
        makeEmail('curated-owner'),
        `策展创建者_${token.slice(-4)}`,
      );

      // Owner also publishes an own post and adds self + member1 to listA so we can verify author actions too
      const ownerPostContent = `策展创建者本人动态 ${token}`;
      const ownerPostRes = await page.request.post('/api/posts', {
        data: { content: ownerPostContent },
      });
      expect(ownerPostRes.status()).toBe(201);
      const ownerPost = (await ownerPostRes.json()).post as { id: string };

      const createListA = await page.request.post('/api/lists', {
        data: {
          name: '开源架构精选',
          description: '初始简介',
          visibility: 'public',
        },
      });
      expect(createListA.status()).toBe(201);
      const listA = (await createListA.json()).list as { id: string };

      const createListB = await page.request.post('/api/lists', {
        data: {
          name: '前端工程观察',
          description: '第二个公开列表',
          visibility: 'public',
        },
      });
      expect(createListB.status()).toBe(201);
      const listB = (await createListB.json()).list as { id: string };

      for (const uid of [member1.id, owner.id]) {
        const res = await page.request.post(`/api/lists/${listA.id}/members`, {
          data: { userId: uid },
        });
        expect(res.status()).toBe(200);
      }
      expect(
        (
          await page.request.post(`/api/lists/${listB.id}/members`, {
            data: { userId: member2.id },
          })
        ).status(),
      ).toBe(200);

      // 1. Open List A detail page and verify PostCard full interaction capabilities
      await page.goto(`/lists/${encodeURIComponent(listA.id)}`, {
        waitUntil: 'networkidle',
      });
      await expect(page.getByTestId('curated-list-detail-view')).toBeVisible();
      await expect(page.getByTestId('curated-list-title')).toHaveText(
        '开源架构精选',
      );
      await expect(page.getByText(m1PostContent)).toBeVisible();
      await expect(page.getByText(ownerPostContent)).toBeVisible();

      // Verify owner pin button uses unified label "置顶到首页" -> "已置顶首页"
      const ownerPinBtn = page.getByTestId('curated-list-owner-pin-btn');
      await expect(ownerPinBtn).toContainText('置顶到首页');
      await ownerPinBtn.click();
      await expect(ownerPinBtn).toContainText('已置顶首页');

      // Like, bookmark, and repost member1's post directly inside CuratedListDetailView
      const m1Card = page
        .locator('article')
        .filter({ hasText: m1PostContent })
        .first();
      await m1Card.getByRole('button', { name: '点赞', exact: true }).click();
      await expect(
        m1Card.getByRole('button', { name: '取消点赞', exact: true }),
      ).toBeVisible();

      await m1Card.getByRole('button', { name: '收藏', exact: true }).click();
      await expect(
        m1Card.getByRole('button', { name: '取消收藏', exact: true }),
      ).toBeVisible();

      await page.getByTestId(`repost-trigger-${m1Post.id}`).click();
      await expect(
        page.getByTestId(`repost-action-${m1Post.id}`),
      ).toBeVisible();
      await expect(page.getByTestId(`quote-action-${m1Post.id}`)).toBeVisible();
      await page.getByTestId(`repost-action-${m1Post.id}`).click();
      await expect(
        page.getByTestId(`repost-trigger-${m1Post.id}`),
      ).toContainText('1');

      // Verify safety & list menu items exist on member1's post
      await page.getByTestId(`post-more-menu-${m1Post.id}`).click();
      await expect(page.getByTestId('safety-menu-add-to-list')).toBeVisible();
      await expect(page.getByTestId('safety-menu-mute')).toBeVisible();
      await expect(page.getByTestId('safety-menu-report')).toBeVisible();
      await page.keyboard.press('Escape');

      // Verify author actions exist on owner's own post and edit/delete work
      const ownerCard = page
        .locator('article')
        .filter({ hasText: ownerPostContent })
        .first();
      await ownerCard.getByTestId('post-card-more-menu').click();
      await expect(page.getByTestId('post-card-edit-action')).toBeVisible();
      await expect(page.getByTestId('post-card-pin-action')).toBeVisible();
      await expect(page.getByTestId('post-card-delete-action')).toBeVisible();
      await page.screenshot({
        path: '/tmp/curated-list-detail-interactions.png',
      });
      await page.keyboard.press('Escape');

      // 2. Switch to "成员" tab, open "管理列表", edit title/desc and add member2 -> stays on members tab & refreshes immediately
      await page.getByTestId('curated-list-tab-members').click();
      await expect(
        page.getByTestId('curated-list-members-panel'),
      ).toBeVisible();
      await expect(
        page.getByTestId(`curated-list-member-${member1.id}`),
      ).toBeVisible();

      await page.getByTestId('curated-list-manage-btn').click();
      const managerDialog = page.getByTestId('user-lists-manager-dialog');
      await expect(managerDialog).toBeVisible();

      await page.getByTestId('lists-manager-edit-btn').click();
      await page.getByTestId('lists-manager-edit-name').fill('开源架构精选Pro');
      await page
        .getByTestId('lists-manager-edit-desc')
        .fill('已更新的公开策展简介');
      await page.getByTestId('lists-manager-edit-save').click();
      await expect(managerDialog).toContainText('开源架构精选Pro');

      // Add member2 inside manager dialog
      await page
        .getByTestId('lists-manager-member-search-input')
        .fill(member2.nickname);
      await page
        .getByTestId(`lists-manager-add-candidate-${member2.id}`)
        .click();
      await expect(
        page.getByTestId(`lists-manager-member-${member2.id}`),
      ).toBeVisible();

      // Close manager dialog -> CuratedListDetailView refreshes without reload and stays on members tab
      await page.keyboard.press('Escape');
      await expect(managerDialog).toHaveCount(0);
      await expect(page.getByTestId('curated-list-title')).toHaveText(
        '开源架构精选Pro',
      );
      await expect(page.getByText('已更新的公开策展简介')).toBeVisible();
      await expect(
        page.getByTestId('curated-list-tab-members'),
      ).toHaveAttribute('data-state', 'active');
      await expect(
        page.getByTestId(`curated-list-member-${member2.id}`),
      ).toBeVisible();

      await page.screenshot({
        path: '/tmp/curated-list-detail-refreshed.png',
      });

      // 3. Switch from List A (while on "成员" tab) to List B via manager dialog -> resets activeTab to "动态"
      await page.getByTestId('curated-list-manage-btn').click();
      await expect(managerDialog).toBeVisible();
      await page.getByTestId(`lists-manager-item-${listB.id}`).click();
      await managerDialog
        .getByRole('link', { name: /打开详情页|查看详情/ })
        .or(managerDialog.locator(`a[href="/lists/${listB.id}"]`))
        .first()
        .click();

      await expect(page).toHaveURL(new RegExp(`/lists/${listB.id}$`));
      await expect(page.getByTestId('curated-list-title')).toHaveText(
        '前端工程观察',
      );
      await expect(page.getByTestId('curated-list-tab-posts')).toHaveAttribute(
        'data-state',
        'active',
      );
      await expect(page.getByText(m2PostContent)).toBeVisible();

      // 4. Verify bookmark & like synced back to main feed
      await page.getByRole('button', { name: '返回' }).click();
      const homeM1Card = page
        .locator('article')
        .filter({ hasText: m1PostContent })
        .first();
      await expect(
        homeM1Card.getByRole('button', { name: '取消点赞', exact: true }),
      ).toBeVisible();
      await expect(
        homeM1Card.getByRole('button', { name: '取消收藏', exact: true }),
      ).toBeVisible();

      // Also verify ownerPost delete syncs if deleted from detail view
      await page.goto(`/lists/${encodeURIComponent(listA.id)}`, {
        waitUntil: 'networkidle',
      });
      const ownerCardAgain = page
        .locator('article')
        .filter({ hasText: ownerPostContent })
        .first();
      await ownerCardAgain.getByTestId('post-card-more-menu').click();
      await page.getByTestId('post-card-delete-action').click();
      await page.getByRole('button', { name: '确认删除' }).click();
      await expect(page.getByText(ownerPostContent)).toHaveCount(0);
      expect(ownerPost.id).toBeTruthy();

      // 5. Verify subscriber pin button uses the exact same labels ("置顶到首页" / "已置顶首页")
      const subPage = await browser.newPage();
      try {
        await subPage.setViewportSize({ width: 1280, height: 800 });
        await loginPageUser(
          subPage,
          makeEmail('curated-sub-ui'),
          `订阅者界面_${token.slice(-4)}`,
        );
        await subPage.goto(`/lists/${encodeURIComponent(listA.id)}`, {
          waitUntil: 'networkidle',
        });
        await subPage.getByTestId('curated-list-subscribe-btn').click();
        const subPinBtn = subPage.getByTestId('curated-list-sub-pin-btn');
        await expect(subPinBtn).toBeVisible();
        await expect(subPinBtn).toContainText('置顶到首页');
        await subPinBtn.click();
        await expect(subPinBtn).toContainText('已置顶首页');
      } finally {
        await subPage.close();
      }
    } finally {
      await member1Ctx.dispose();
      await member2Ctx.dispose();
      await subscriberCtx.dispose();
    }
  });
});
