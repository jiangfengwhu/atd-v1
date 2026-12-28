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

function getTodayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

test.describe('Structured filter panel, error recovery, empty states, and sort href propagation', () => {
  test('AC-1 & AC-4: desktop structured filter panel validates dates, syncs URL/filter bar/posts/history, and preserves sort href params', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const suffix = Date.now().toString(36).slice(-5);
    const aliceNickname = `筛选作者A_${suffix}`;
    const bobNickname = `筛选作者B_${suffix}`;
    const tag = `筛选话题_${suffix}`;
    const today = getTodayUtcDate();

    await loginUser(page.request, makeEmail('filter-alice'), aliceNickname);
    const alicePostContent = `Alice结构化筛选命中_${suffix} #${tag}`;
    const res1 = await page.request.post('/api/posts', {
      data: { content: alicePostContent },
    });
    expect(res1.status()).toBe(201);

    await loginUser(page.request, makeEmail('filter-bob'), bobNickname);
    const bobPostContent = `Bob结构化筛选对照_${suffix} #${tag}`;
    const res2 = await page.request.post('/api/posts', {
      data: { content: bobPostContent },
    });
    expect(res2.status()).toBe(201);

    await page.goto('/');

    // Panel is collapsed by default
    const desktopToggle = page.getByTestId('desktop-filter-toggle');
    await expect(desktopToggle).toBeVisible();
    await expect(page.getByTestId('desktop-filter-panel')).toBeHidden();

    // Expand panel and check collapsible syntax hint
    await desktopToggle.click();
    const panel = page.getByTestId('desktop-filter-panel');
    await expect(panel).toBeVisible();
    await expect(
      page.getByTestId('desktop-search-syntax-hint'),
    ).not.toContainText('from:作者');
    await page.getByTestId('desktop-search-syntax-toggle').click();
    await expect(page.getByTestId('desktop-search-syntax-hint')).toContainText(
      'from:作者',
    );
    await expect(page.getByTestId('desktop-search-syntax-hint')).toContainText(
      'since:',
    );

    // Client-side validation: since > until blocked before request
    await page.getByTestId('desktop-filter-author').fill(aliceNickname);
    await page.getByTestId('desktop-filter-since').fill('2026-06-10');
    await page.getByTestId('desktop-filter-until').fill('2026-06-01');
    await page.getByTestId('desktop-filter-apply').click();
    await expect(page.getByTestId('desktop-filter-error')).toContainText(
      '起始日期不能晚于截止日期',
    );

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/desktop-filter-panel-open.png',
        fullPage: false,
      });
    }

    // Apply valid author + today date range
    await page.getByTestId('desktop-filter-since').fill(today);
    await page.getByTestId('desktop-filter-until').fill(today);
    await page.getByTestId('desktop-filter-apply').click();

    // URL, badge, active filter bar, and list all synchronize
    await expect(page).toHaveURL(
      new RegExp(
        `author=${encodeURIComponent(aliceNickname)}.*since=${today}.*until=${today}`,
      ),
    );
    await expect(page.getByTestId('desktop-filter-badge')).toHaveText('3');
    const filterBar = page.getByTestId('active-filter-bar');
    await expect(filterBar).toContainText(`作者:${aliceNickname}`);
    await expect(filterBar).toContainText(`起始:${today}`);
    await expect(filterBar).toContainText(`截止:${today}`);
    await expect(page.getByText(alicePostContent)).toBeVisible();
    await expect(page.getByText(bobPostContent)).toHaveCount(0);

    // Combine with keyword and topic tag, then verify sort links preserve all params
    const searchInput = page
      .locator('aside[aria-label="发现导航"]')
      .getByLabel('全局搜索动态、用户、话题与列表');
    await searchInput.fill(`结构化筛选命中_${suffix}`);
    await searchInput.press('Enter');
    await expect(page).toHaveURL(
      new RegExp(`q=${encodeURIComponent(`结构化筛选命中_${suffix}`)}`),
    );

    const sortNav = page.locator('nav[aria-label="动态流排序"]');
    const latestHref = await sortNav
      .getByRole('link', { name: '最新' })
      .getAttribute('href');
    const hotHref = await sortNav
      .getByRole('link', { name: '最热' })
      .getAttribute('href');
    expect(latestHref).toBeTruthy();
    expect(hotHref).toBeTruthy();

    const latestUrl = new URL(latestHref ?? '/', 'http://127.0.0.1:8787');
    expect(latestUrl.searchParams.get('q')).toBe(`结构化筛选命中_${suffix}`);
    expect(latestUrl.searchParams.get('author')).toBe(aliceNickname);
    expect(latestUrl.searchParams.get('since')).toBe(today);
    expect(latestUrl.searchParams.get('until')).toBe(today);

    const hotUrl = new URL(hotHref ?? '/', 'http://127.0.0.1:8787');
    expect(hotUrl.searchParams.get('sort')).toBe('hot');
    expect(hotUrl.searchParams.get('q')).toBe(`结构化筛选命中_${suffix}`);
    expect(hotUrl.searchParams.get('author')).toBe(aliceNickname);
    expect(hotUrl.searchParams.get('since')).toBe(today);
    expect(hotUrl.searchParams.get('until')).toBe(today);

    // Browser back/forward restores previous filter state
    await page.goBack();
    await expect(page).not.toHaveURL(/q=/);
    await expect(page).toHaveURL(
      new RegExp(`author=${encodeURIComponent(aliceNickname)}`),
    );
    await page.goForward();
    await expect(page).toHaveURL(
      new RegExp(`q=${encodeURIComponent(`结构化筛选命中_${suffix}`)}`),
    );
  });

  test('AC-1 (mobile): mobile structured filter panel expands, applies filters, and updates badge', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const suffix = Date.now().toString(36).slice(-5);
    const mobileAuthor = `移动端作者_${suffix}`;
    const today = getTodayUtcDate();

    await loginUser(page.request, makeEmail('filter-mobile'), mobileAuthor);
    const mobilePost = `移动端筛选动态_${suffix}`;
    const postRes = await page.request.post('/api/posts', {
      data: { content: mobilePost },
    });
    expect(postRes.status()).toBe(201);

    await page.goto('/');
    const mobileToggle = page.getByTestId('mobile-filter-toggle');
    await expect(mobileToggle).toBeVisible();
    await expect(page.getByTestId('mobile-filter-panel')).toBeHidden();

    await mobileToggle.click();
    await expect(page.getByTestId('mobile-filter-panel')).toBeVisible();

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/mobile-filter-panel-open.png',
        fullPage: false,
      });
    }

    await page.getByTestId('mobile-filter-only-me').click();
    await page.getByTestId('mobile-filter-since').fill(today);
    await page.getByTestId('mobile-filter-apply').click();

    await expect(page).toHaveURL(new RegExp(`author=me&since=${today}`));
    await expect(page.getByTestId('mobile-filter-badge')).toHaveText('2');
    await expect(page.getByTestId('active-filter-bar')).toContainText(
      '作者:我自己',
    );
    await expect(page.getByText(mobilePost)).toBeVisible();
  });

  test('AC-5 (mobile /search): filter footer stays inside 375x667 & 390x844 viewports, has=media untoggles in one click, and collapsible syntax chips insert without submitting', async ({
    page,
  }) => {
    const suffix = Date.now().toString(36).slice(-5);
    await loginUser(
      page.request,
      makeEmail('mobile-search-ux'),
      `移动搜索_${suffix}`,
    );

    // 1. Verify on 375x667 (iPhone SE) viewport on /search?q=测试&has=media
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/search?q=%E6%B5%8B%E8%AF%95&has=media');

    const mobileToggle = page.getByTestId('mobile-filter-toggle');
    await expect(mobileToggle).toBeVisible();
    await mobileToggle.click();

    const panel = page.getByTestId('mobile-filter-panel');
    await expect(panel).toBeVisible();

    const applyBtn = page.getByTestId('mobile-filter-apply');
    const resetBtn = panel.getByRole('button', { name: '重置' });
    await expect(applyBtn).toBeVisible();
    await expect(resetBtn).toBeVisible();

    const panelBox = await panel.boundingBox();
    const applyBox = await applyBtn.boundingBox();
    const resetBox = await resetBtn.boundingBox();
    const bottomNav = page.locator('nav[aria-label="移动端主导航"]');
    const bottomNavBox = (await bottomNav.count())
      ? await bottomNav.boundingBox()
      : null;
    const usableBottom = bottomNavBox ? bottomNavBox.y : 667;
    expect(panelBox).not.toBeNull();
    expect(applyBox).not.toBeNull();
    expect(resetBox).not.toBeNull();
    expect((panelBox?.height ?? 9999) <= usableBottom).toBe(true);
    expect(
      (applyBox?.y ?? 9999) + (applyBox?.height ?? 0) <= usableBottom,
    ).toBe(true);
    expect(
      (resetBox?.y ?? 9999) + (resetBox?.height ?? 0) <= usableBottom,
    ).toBe(true);

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/mobile-search-filter-375x667.png',
        fullPage: false,
      });
    }

    // has=media activates 含图 and single click untoggles it
    const imageBtn = page.getByTestId('mobile-filter-has-image');
    await expect(imageBtn).toHaveAttribute('aria-pressed', 'true');
    await imageBtn.click();
    await expect(imageBtn).toHaveAttribute('aria-pressed', 'false');

    // Mentions-me toggle shows Chinese state without raw "me" in input value
    const mentionsMeBtn = page.getByTestId('mobile-filter-mentions-me');
    await mentionsMeBtn.click();
    await expect(mentionsMeBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('mobile-filter-mentions')).toHaveValue('');

    // Submit clears has=media and applies mentions=me
    await applyBtn.click();
    await expect(panel).toBeHidden();
    await expect(page).not.toHaveURL(/has=(media|image)/);
    await expect(page).toHaveURL(/mentions=me/);

    // 2. Verify on 390x844 viewport with collapsible syntax expanded
    await page.setViewportSize({ width: 390, height: 844 });
    await mobileToggle.click();
    await expect(panel).toBeVisible();

    const syntaxToggle = page.getByTestId('mobile-search-syntax-toggle');
    await expect(syntaxToggle).toHaveAttribute('aria-expanded', 'false');
    await syntaxToggle.scrollIntoViewIfNeeded();
    await syntaxToggle.click();
    await expect(syntaxToggle).toHaveAttribute('aria-expanded', 'true');

    // Clicking syntax chip fills field or inserts into search box without submitting
    await page.getByTestId('mobile-syntax-chip-domain').click();
    await expect(panel).toBeVisible();
    await expect(page.getByTestId('mobile-filter-domain')).toHaveValue(
      'github.com',
    );
    await page.getByTestId('mobile-syntax-chip-from').click();
    await expect(panel).toBeVisible();

    const applyBox390 = await applyBtn.boundingBox();
    expect(applyBox390).not.toBeNull();
    expect((applyBox390?.y ?? 9999) + (applyBox390?.height ?? 0) <= 844).toBe(
      true,
    );

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/mobile-search-filter-390x844-syntax-open.png',
        fullPage: false,
      });
    }
  });

  test('AC-2: invalid date error shows natural Chinese without ISO-8601, hides stale total, and recovers via clear; guest from:me 401 offers login and auto-reloads', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const suffix = Date.now().toString(36).slice(-5);
    const email = makeEmail('from-me-user');
    const nickname = `本人检索_${suffix}`;

    // Create user & post via API first, then clear cookies to test guest 401 recovery
    await loginUser(page.request, email, nickname);
    const myPost = `我的专属动态_${suffix}`;
    const createRes = await page.request.post('/api/posts', {
      data: { content: myPost },
    });
    expect(createRes.status()).toBe(201);
    await page.context().clearCookies();

    // 1. Invalid date URL -> natural Chinese error, no ISO-8601, no stale total, clear filter recovers
    await page.goto('/?since=2026-02-30');
    const errorState = page.getByTestId('feed-error-state');
    await expect(errorState).toBeVisible();
    await expect(errorState).toContainText('起始日期格式不正确');
    await expect(errorState).not.toContainText('ISO-8601');
    await expect(page.getByTestId('active-filter-bar')).not.toContainText(
      /共 \d+ 条动态/,
    );
    await expect(
      errorState.getByRole('button', { name: '清除筛选' }),
    ).toBeVisible();
    await expect(
      errorState.getByRole('button', { name: '重新加载' }),
    ).toBeVisible();

    await errorState.getByRole('button', { name: '清除筛选' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(errorState).toBeHidden();
    await expect(page.getByText(myPost)).toBeVisible();

    // 2. Guest from:me -> 401 error with "立即登录" + "清除筛选", login reloads results
    await page.goto(`/?q=${encodeURIComponent(`from:me ${suffix}`)}`);
    await expect(errorState).toBeVisible();
    await expect(errorState).toContainText('请先登录后再使用 from:me 筛选动态');
    await expect(page.getByTestId('active-filter-bar')).not.toContainText(
      /共 \d+ 条动态/,
    );
    const loginBtn = errorState.getByRole('button', { name: '立即登录' });
    await expect(loginBtn).toBeVisible();
    await expect(
      errorState.getByRole('button', { name: '清除筛选' }),
    ).toBeVisible();

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/error-recovery-from-me-401.png',
        fullPage: false,
      });
    }

    await loginBtn.click();
    const authDialog = page.getByRole('dialog');
    await expect(authDialog).toBeVisible();
    const freshEmail = makeEmail('from-me-login');
    await authDialog.getByPlaceholder(/邮箱/).fill(freshEmail);
    await authDialog.getByRole('button', { name: '获取验证码' }).click();
    await authDialog.getByRole('button', { name: '一键填入' }).click();
    await authDialog.locator('button[type="submit"]').click();

    // After login completes, 401 error clears and feed automatically reloads (200 OK)
    await expect(errorState).toBeHidden({ timeout: 10_000 });
    await expect(page.getByTestId('active-filter-bar')).toContainText(
      '共 0 条动态',
      { timeout: 10_000 },
    );
    await expect(page.getByTestId('empty-feed-filtered')).toBeVisible({
      timeout: 10_000,
    });
  });

  test('AC-3: 0-result filtered empty states show contextual copy and actions for both following and latest/hot', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await loginUser(page.request, makeEmail('empty-filter'), '空态测试用户');

    const impossibleQuery = `完全不存在的筛选关键词_${Date.now()}`;

    // Latest filtered 0-result empty state
    await page.goto(`/?q=${encodeURIComponent(impossibleQuery)}`);
    const latestEmpty = page.getByTestId('empty-feed-filtered');
    await expect(latestEmpty).toBeVisible();
    await expect(latestEmpty).toContainText('没有找到匹配的动态');
    await expect(
      latestEmpty.getByRole('button', { name: '清除筛选' }),
    ).toBeVisible();
    await expect(
      latestEmpty.getByRole('button', { name: '发布相关动态' }),
    ).toBeVisible();
    await expect(
      latestEmpty.getByRole('button', { name: '发布第一条动态' }),
    ).toHaveCount(0);

    // Following filtered 0-result empty state: no StarterPackSelector, contextual message & actions
    await page.getByRole('button', { name: '我的关注' }).click();
    const followingEmpty = page.getByTestId('empty-following-filtered');
    await expect(followingEmpty).toBeVisible();
    await expect(followingEmpty).toContainText(
      '当前关注流中没有符合筛选条件的动态',
    );
    await expect(page.getByTestId('empty-following-starter-packs')).toHaveCount(
      0,
    );
    await expect(
      followingEmpty.getByRole('button', { name: '清除筛选' }),
    ).toBeVisible();
    await expect(
      followingEmpty.getByRole('button', { name: '在全部动态中搜索' }),
    ).toBeVisible();

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/empty-following-filtered.png',
        fullPage: false,
      });
    }

    // Clicking "在全部动态中搜索" switches back to latest while keeping the query
    await followingEmpty
      .getByRole('button', { name: '在全部动态中搜索' })
      .click();
    await expect(page.getByTestId('empty-feed-filtered')).toBeVisible();
  });
});
