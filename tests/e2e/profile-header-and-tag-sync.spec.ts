import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test';

const DESKTOP_CHROME_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

function makeSuffix(): string {
  return Math.random().toString(36).slice(2, 6);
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

test.describe
  .serial('个人主页头部收拢、辅助卡片精简与精选话题筛选同步', () => {
    test('本人/他人主页头部收拢、空态折叠、精选话题合并与删除选中话题同步清理', async ({
      browser,
      baseURL,
    }) => {
      const origin = baseURL || 'http://127.0.0.1:8787';
      const suffix = makeSuffix();

      const ctxOwner = await browser.newContext({
        baseURL: origin,
        userAgent: DESKTOP_CHROME_UA,
        viewport: { width: 1280, height: 860 },
      });
      const ctxVisitor = await browser.newContext({
        baseURL: origin,
        userAgent: DESKTOP_CHROME_UA,
        viewport: { width: 1280, height: 860 },
      });

      try {
        const owner = await loginApiUser(
          ctxOwner.request,
          makeEmail('ph-owner'),
          `精简主页作者_${suffix}`,
        );
        await loginApiUser(
          ctxVisitor.request,
          makeEmail('ph-visitor'),
          `精简主页访客_${suffix}`,
        );

        const designPostText = `界面设计系统笔记_${suffix} #设计`;
        const photoPostText = `周末胶片扫街记录_${suffix} #摄影`;

        const p1 = await ctxOwner.request.post('/api/posts', {
          data: { content: designPostText, tags: ['设计'] },
        });
        expect(p1.status()).toBe(201);

        const p2 = await ctxOwner.request.post('/api/posts', {
          data: { content: photoPostText, tags: ['摄影'] },
        });
        expect(p2.status()).toBe(201);

        // 1. 本人视角（公开账号、无待处理关注申请、无精选话题）
        const ownerPage = await ctxOwner.newPage();
        await ownerPage.goto('/profile', { waitUntil: 'domcontentloaded' });
        await expect(ownerPage.getByText(designPostText)).toBeVisible({
          timeout: 15000,
        });

        // 头部仅保留「编辑资料」与「更多设置」按钮，不再平铺 4 个描边按钮
        await expect(
          ownerPage.getByRole('button', { name: '编辑资料' }),
        ).toBeVisible();
        await expect(
          ownerPage.getByTestId('profile-more-actions-btn'),
        ).toBeVisible();
        await expect(
          ownerPage.getByTestId('profile-follow-requests-btn'),
        ).toHaveCount(0);
        await expect(
          ownerPage.getByTestId('profile-safety-lists-btn'),
        ).toHaveCount(0);
        await expect(
          ownerPage.getByTestId('profile-data-export-btn'),
        ).toHaveCount(0);

        // 无精选话题时不再渲染空态 profile-featured-tags-bar 大卡片
        await expect(
          ownerPage.getByTestId('profile-featured-tags-bar'),
        ).toHaveCount(0);
        await expect(ownerPage.getByTestId('profile-search-bar')).toBeVisible();
        await expect(
          ownerPage.getByTestId('profile-featured-tags-manage-btn'),
        ).toBeVisible();

        await ownerPage.screenshot({
          path: '/tmp/profile-self-compact-desktop.png',
          fullPage: false,
        });

        // 打开「更多设置」下拉菜单，确认所有低频入口均在 2 次点击内可达
        await ownerPage.getByTestId('profile-more-actions-btn').click();
        const moreMenu = ownerPage.getByTestId('profile-more-actions-menu');
        await expect(moreMenu).toBeVisible();
        await expect(
          moreMenu.getByTestId('profile-more-featured-tags-btn'),
        ).toBeVisible();
        await expect(
          moreMenu.getByTestId('profile-follow-requests-btn'),
        ).toBeVisible();
        await expect(
          moreMenu.getByTestId('profile-safety-lists-btn'),
        ).toBeVisible();
        await expect(
          moreMenu.getByTestId('profile-data-export-btn'),
        ).toBeVisible();

        await ownerPage.screenshot({
          path: '/tmp/profile-self-more-menu-desktop.png',
          fullPage: false,
        });

        // 通过菜单打开精选话题管理弹窗并添加 #设计 与 #摄影
        await moreMenu.getByTestId('profile-more-featured-tags-btn').click();
        const tagsDialog = ownerPage.getByTestId(
          'profile-featured-tags-dialog',
        );
        await expect(tagsDialog).toBeVisible({ timeout: 10000 });

        const tagInput = tagsDialog.getByTestId('featured-tags-input');
        const addTagBtn = tagsDialog.getByTestId('featured-tags-add-btn');
        await expect(tagInput).toBeVisible({ timeout: 10000 });

        await tagInput.fill('设计');
        await addTagBtn.click();
        await expect(
          tagsDialog.getByTestId('featured-tag-manage-item-设计'),
        ).toBeVisible({ timeout: 5000 });

        await tagInput.fill('摄影');
        await addTagBtn.click();
        await expect(
          tagsDialog.getByTestId('featured-tag-manage-item-摄影'),
        ).toBeVisible({ timeout: 5000 });

        await ownerPage.keyboard.press('Escape');
        await expect(tagsDialog).toBeHidden();

        // 有精选话题时，profile-featured-tags-bar 合并在 profile-search-bar 内
        const searchBar = ownerPage.getByTestId('profile-search-bar');
        const featuredBarInsideSearch = searchBar.getByTestId(
          'profile-featured-tags-bar',
        );
        await expect(featuredBarInsideSearch).toBeVisible();

        // 2. 选中 #设计 -> 搜索栏显示 #设计 筛选芯片，仅展示 #设计 动态
        const designChip = ownerPage.getByTestId('profile-featured-tag-设计');
        await designChip.click();
        await expect(designChip).toHaveAttribute('aria-pressed', 'true');

        const activeSummary = ownerPage.getByTestId(
          'profile-search-active-summary',
        );
        await expect(activeSummary).toBeVisible();
        await expect(activeSummary).toContainText('#设计');
        await expect(ownerPage.getByText(designPostText)).toBeVisible();
        await expect(ownerPage.getByText(photoPostText)).toHaveCount(0);

        await ownerPage.screenshot({
          path: '/tmp/profile-self-merged-tags-search.png',
          fullPage: false,
        });

        // 3. 修改其他精选话题（删除 #摄影）时，#设计 选中状态与筛选结果保持不变
        await ownerPage.getByTestId('profile-featured-tags-manage-btn').click();
        await expect(tagsDialog).toBeVisible();
        await tagsDialog.getByTestId('featured-tag-remove-摄影').click();
        await expect(
          tagsDialog.getByTestId('featured-tag-manage-item-摄影'),
        ).toHaveCount(0);
        await ownerPage.keyboard.press('Escape');

        await expect(designChip).toHaveAttribute('aria-pressed', 'true');
        await expect(activeSummary).toContainText('#设计');
        await expect(ownerPage.getByText(designPostText)).toBeVisible();
        await expect(ownerPage.getByText(photoPostText)).toHaveCount(0);

        // 4. 在弹窗中删除当前已选中的 #设计 -> 搜索栏激活筛选立即消失，动态列表恢复显示全部帖子
        await ownerPage.getByTestId('profile-featured-tags-manage-btn').click();
        await expect(tagsDialog).toBeVisible();
        await tagsDialog.getByTestId('featured-tag-remove-设计').click();
        await expect(
          tagsDialog.getByTestId('featured-tag-manage-item-设计'),
        ).toHaveCount(0);
        await ownerPage.keyboard.press('Escape');

        await expect(activeSummary).toHaveCount(0);
        await expect(
          ownerPage.getByTestId('profile-featured-tags-bar'),
        ).toHaveCount(0);
        await expect(ownerPage.getByText(designPostText)).toBeVisible({
          timeout: 10000,
        });
        await expect(ownerPage.getByText(photoPostText)).toBeVisible({
          timeout: 10000,
        });

        // 5. 跨页事件 FEATURED_TAGS_UPDATED_EVENT 删除当前选中话题时同样立即清理
        await ownerPage.getByTestId('profile-featured-tags-manage-btn').click();
        await expect(tagsDialog).toBeVisible();
        await tagsDialog.getByTestId('featured-tags-input').fill('设计');
        await tagsDialog.getByTestId('featured-tags-add-btn').click();
        await expect(
          tagsDialog.getByTestId('featured-tag-manage-item-设计'),
        ).toBeVisible();
        await tagsDialog.getByTestId('featured-tags-input').fill('摄影');
        await tagsDialog.getByTestId('featured-tags-add-btn').click();
        await expect(
          tagsDialog.getByTestId('featured-tag-manage-item-摄影'),
        ).toBeVisible();
        await ownerPage.keyboard.press('Escape');

        await ownerPage.getByTestId('profile-featured-tag-设计').click();
        await expect(activeSummary).toContainText('#设计');
        await expect(ownerPage.getByText(photoPostText)).toHaveCount(0);

        await ownerPage.evaluate((uid) => {
          window.dispatchEvent(
            new CustomEvent('atd:featured-tags-updated', {
              detail: {
                userId: uid,
                featuredTags: [{ tag: '摄影', postsCount: 1 }],
              },
            }),
          );
        }, owner.id);

        await expect(activeSummary).toHaveCount(0);
        await expect(ownerPage.getByText(designPostText)).toBeVisible({
          timeout: 10000,
        });
        await expect(ownerPage.getByText(photoPostText)).toBeVisible({
          timeout: 10000,
        });

        // 6. 开启私密账号并收到待处理关注申请 -> 头部直接展示带计数徽标的「关注审批」按钮
        const privRes = await ctxOwner.request.put('/api/users/me/privacy', {
          data: { isPrivate: true },
        });
        expect(privRes.status()).toBe(200);

        const reqFollowRes = await ctxVisitor.request.post(
          `/api/users/${encodeURIComponent(owner.id)}/follow`,
        );
        expect(reqFollowRes.status()).toBe(200);

        await ownerPage.reload({ waitUntil: 'domcontentloaded' });
        await expect(
          ownerPage.getByTestId('profile-follow-requests-btn'),
        ).toBeVisible({ timeout: 15000 });
        await expect(
          ownerPage.getByTestId('profile-follow-requests-badge'),
        ).toHaveText('1');

        // 7. 他人视角：无顶层「加入列表」按钮、收拢进用户操作菜单、无私密备注时收起为单行按钮
        const visitorPage = await ctxVisitor.newPage();
        await visitorPage.goto(`/users/${encodeURIComponent(owner.id)}`, {
          waitUntil: 'domcontentloaded',
        });
        await expect(
          visitorPage.getByTestId('profile-safety-menu'),
        ).toBeVisible({ timeout: 15000 });
        await expect(
          visitorPage.getByTestId('profile-add-to-list-btn'),
        ).toHaveCount(0);

        // 未填写私密备注时收起为紧凑单行按钮
        const addNoteBtn = visitorPage.getByTestId(
          'profile-private-note-add-btn',
        );
        await expect(addNoteBtn).toBeVisible();
        const noteSectionHeight = await visitorPage
          .getByTestId('profile-private-note-section')
          .evaluate((el) => el.getBoundingClientRect().height);
        expect(noteSectionHeight).toBeLessThan(44);

        await visitorPage.screenshot({
          path: '/tmp/profile-other-compact-desktop.png',
          fullPage: false,
        });

        // 打开用户操作菜单，「加入列表」可达
        await visitorPage.getByTestId('profile-safety-menu').click();
        await expect(
          visitorPage.getByTestId('profile-add-to-list-btn'),
        ).toBeVisible({ timeout: 5000 });

        // 窄屏（390px）检查他人主页与本人主页不出现水平溢出
        await visitorPage.setViewportSize({ width: 390, height: 844 });
        await visitorPage.keyboard.press('Escape');
        await visitorPage.screenshot({
          path: '/tmp/profile-other-compact-mobile.png',
          fullPage: false,
        });
        const visitorOverflow = await visitorPage.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(visitorOverflow).toBeLessThanOrEqual(1);

        await ownerPage.setViewportSize({ width: 390, height: 844 });
        await ownerPage.screenshot({
          path: '/tmp/profile-self-compact-mobile.png',
          fullPage: false,
        });
        const ownerOverflow = await ownerPage.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(ownerOverflow).toBeLessThanOrEqual(1);
      } finally {
        await ctxOwner.close();
        await ctxVisitor.close();
      }
    });

    test('公开主页 RSS 入口收纳至更多菜单并支持一键复制，私密与拉黑状态隐藏', async ({
      browser,
      baseURL,
    }) => {
      const origin = baseURL || 'http://127.0.0.1:8787';
      const suffix = makeSuffix();

      const ctxOwner = await browser.newContext({
        baseURL: origin,
        userAgent: DESKTOP_CHROME_UA,
        viewport: { width: 1280, height: 860 },
      });
      const ctxVisitor = await browser.newContext({
        baseURL: origin,
        userAgent: DESKTOP_CHROME_UA,
        viewport: { width: 1280, height: 860 },
      });
      const ctxAnon = await browser.newContext({
        baseURL: origin,
        userAgent: DESKTOP_CHROME_UA,
        viewport: { width: 1280, height: 860 },
      });

      const installClipboardSpy = async (page: Page) => {
        await page.addInitScript(() => {
          const w = window as unknown as { __copiedTexts?: string[] };
          w.__copiedTexts = [];
          Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: {
              writeText: async (text: string) => {
                w.__copiedTexts?.push(text);
              },
            },
          });
        });
      };

      try {
        const owner = await loginApiUser(
          ctxOwner.request,
          makeEmail('rss-owner'),
          `RSS作者_${suffix}`,
        );
        const visitor = await loginApiUser(
          ctxVisitor.request,
          makeEmail('rss-visitor'),
          `RSS访客_${suffix}`,
        );

        const postRes = await ctxOwner.request.post('/api/posts', {
          data: { content: `RSS 菜单测试动态_${suffix}` },
        });
        expect(postRes.status()).toBe(201);

        // 访客先关注作者，构造已关注他人公开主页场景
        const followRes = await ctxVisitor.request.post(
          `/api/users/${encodeURIComponent(owner.id)}/follow`,
        );
        expect(followRes.status()).toBe(200);

        const expectedRssPath = `/users/${encodeURIComponent(owner.id)}/rss.xml`;
        const expectedRssUrl = `${origin}${expectedRssPath}`;

        // 1. 本人公开主页：主操作栏不渲染 profile-rss-control，更多菜单中可一键复制且不弹出新标签页
        const ownerPage = await ctxOwner.newPage();
        await installClipboardSpy(ownerPage);
        let ownerPopups = 0;
        ctxOwner.on('page', () => {
          ownerPopups += 1;
        });

        await ownerPage.goto('/profile', { waitUntil: 'domcontentloaded' });
        await expect(
          ownerPage.getByTestId('profile-more-actions-btn'),
        ).toBeVisible({ timeout: 15000 });
        await expect(ownerPage.getByTestId('profile-rss-control')).toHaveCount(
          0,
        );

        await ownerPage.getByTestId('profile-more-actions-btn').click();
        const ownerMenu = ownerPage.getByTestId('profile-more-actions-menu');
        await expect(ownerMenu).toBeVisible();
        await expect(
          ownerMenu.getByTestId('profile-rss-copy-btn'),
        ).toBeVisible();
        await expect(ownerMenu.getByTestId('profile-rss-link')).toHaveAttribute(
          'href',
          expectedRssPath,
        );

        await ownerPage.screenshot({
          path: '/tmp/profile-rss-self-menu-desktop.png',
          fullPage: false,
        });

        await ownerMenu.getByTestId('profile-rss-copy-btn').click();
        await expect(ownerMenu).toBeHidden();
        await expect(
          ownerPage.getByText('已复制个人 RSS 订阅链接'),
        ).toBeVisible({ timeout: 5000 });
        const ownerCopied = await ownerPage.evaluate(
          () =>
            (window as unknown as { __copiedTexts?: string[] }).__copiedTexts ??
            [],
        );
        expect(ownerCopied).toEqual([expectedRssUrl]);
        expect(ownerPopups).toBe(0);

        // 2. 未登录访客访问他人公开主页：主操作栏无 profile-rss-control，点击菜单复制不触发登录弹窗且不弹出新标签页
        const anonPage = await ctxAnon.newPage();
        await installClipboardSpy(anonPage);
        let anonPopups = 0;
        ctxAnon.on('page', () => {
          anonPopups += 1;
        });

        await anonPage.goto(`/users/${encodeURIComponent(owner.id)}`, {
          waitUntil: 'domcontentloaded',
        });
        await expect(anonPage.getByTestId('profile-safety-menu')).toBeVisible({
          timeout: 15000,
        });
        await expect(anonPage.getByTestId('profile-rss-control')).toHaveCount(
          0,
        );

        await anonPage.getByTestId('profile-safety-menu').click();
        const anonCopyBtn = anonPage.getByTestId('profile-rss-copy-btn');
        await expect(anonCopyBtn).toBeVisible({ timeout: 5000 });
        await expect(anonPage.getByTestId('profile-rss-link')).toHaveAttribute(
          'href',
          expectedRssPath,
        );

        await anonCopyBtn.click();
        await expect(anonPage.getByText('已复制个人 RSS 订阅链接')).toBeVisible(
          { timeout: 5000 },
        );
        // 确认未触发登录弹窗
        await expect(anonPage.getByRole('dialog')).toHaveCount(0);
        const anonCopied = await anonPage.evaluate(
          () =>
            (window as unknown as { __copiedTexts?: string[] }).__copiedTexts ??
            [],
        );
        expect(anonCopied).toEqual([expectedRssUrl]);
        expect(anonPopups).toBe(0);

        // 3. 已登录关注者访问他人公开主页：主操作栏无 profile-rss-control，菜单可复制并验证移动端无溢出
        const visitorPage = await ctxVisitor.newPage();
        await installClipboardSpy(visitorPage);
        let visitorPopups = 0;
        ctxVisitor.on('page', () => {
          visitorPopups += 1;
        });

        await visitorPage.goto(`/users/${encodeURIComponent(owner.id)}`, {
          waitUntil: 'domcontentloaded',
        });
        await expect(
          visitorPage.getByTestId('profile-safety-menu'),
        ).toBeVisible({ timeout: 15000 });
        await expect(
          visitorPage.getByTestId('profile-rss-control'),
        ).toHaveCount(0);

        await visitorPage.getByTestId('profile-safety-menu').click();
        await expect(
          visitorPage.getByTestId('profile-rss-copy-btn'),
        ).toBeVisible({ timeout: 5000 });

        await visitorPage.screenshot({
          path: '/tmp/profile-rss-other-menu-desktop.png',
          fullPage: false,
        });

        await visitorPage.getByTestId('profile-rss-copy-btn').click();
        await expect(
          visitorPage.getByText('已复制个人 RSS 订阅链接'),
        ).toBeVisible({ timeout: 5000 });
        const visitorCopied = await visitorPage.evaluate(
          () =>
            (window as unknown as { __copiedTexts?: string[] }).__copiedTexts ??
            [],
        );
        expect(visitorCopied).toEqual([expectedRssUrl]);
        expect(visitorPopups).toBe(0);

        // 移动端（390px）检查他人公开主页头部与菜单展开无水平溢出
        await visitorPage.setViewportSize({ width: 390, height: 844 });
        await visitorPage.getByTestId('profile-safety-menu').click();
        await expect(
          visitorPage.getByTestId('profile-rss-copy-btn'),
        ).toBeVisible({ timeout: 5000 });
        await visitorPage.screenshot({
          path: '/tmp/profile-rss-other-menu-mobile.png',
          fullPage: false,
        });
        const mobileOverflow = await visitorPage.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(mobileOverflow).toBeLessThanOrEqual(1);
        await visitorPage.keyboard.press('Escape');
        await visitorPage.setViewportSize({ width: 1280, height: 860 });

        // 4. 私密账号状态：本人菜单与访客菜单均不展示 RSS 项
        const privOnRes = await ctxOwner.request.put('/api/users/me/privacy', {
          data: { isPrivate: true },
        });
        expect(privOnRes.status()).toBe(200);

        await ownerPage.reload({ waitUntil: 'domcontentloaded' });
        await expect(
          ownerPage.getByTestId('profile-more-actions-btn'),
        ).toBeVisible({ timeout: 15000 });
        await ownerPage.getByTestId('profile-more-actions-btn').click();
        await expect(
          ownerPage.getByTestId('profile-more-actions-menu'),
        ).toBeVisible();
        await expect(ownerPage.getByTestId('profile-rss-copy-btn')).toHaveCount(
          0,
        );
        await expect(ownerPage.getByTestId('profile-rss-link')).toHaveCount(0);

        await visitorPage.reload({ waitUntil: 'domcontentloaded' });
        await expect(
          visitorPage.getByTestId('profile-safety-menu'),
        ).toBeVisible({ timeout: 15000 });
        await visitorPage.getByTestId('profile-safety-menu').click();
        await expect(
          visitorPage.getByTestId('profile-add-to-list-btn'),
        ).toBeVisible({ timeout: 5000 });
        await expect(
          visitorPage.getByTestId('profile-rss-copy-btn'),
        ).toHaveCount(0);
        await expect(visitorPage.getByTestId('profile-rss-link')).toHaveCount(
          0,
        );

        // 5. 拉黑状态（isBlockedByMe 与 hasBlockedMe）：双方访问对方主页均不展示 RSS 项
        const privOffRes = await ctxOwner.request.put('/api/users/me/privacy', {
          data: { isPrivate: false },
        });
        expect(privOffRes.status()).toBe(200);

        const blockRes = await ctxVisitor.request.post(
          `/api/users/${encodeURIComponent(owner.id)}/block`,
        );
        expect(blockRes.status()).toBe(200);

        // 访客看作者（isBlockedByMe: true）
        await visitorPage.reload({ waitUntil: 'domcontentloaded' });
        await expect(
          visitorPage.getByTestId('profile-safety-menu'),
        ).toBeVisible({ timeout: 15000 });
        await visitorPage.getByTestId('profile-safety-menu').click();
        await expect(
          visitorPage.getByTestId('safety-menu-unblock'),
        ).toBeVisible({ timeout: 5000 });
        await expect(
          visitorPage.getByTestId('profile-rss-copy-btn'),
        ).toHaveCount(0);
        await expect(visitorPage.getByTestId('profile-rss-link')).toHaveCount(
          0,
        );

        // 作者看访客（hasBlockedMe: true）
        await ownerPage.goto(`/users/${encodeURIComponent(visitor.id)}`, {
          waitUntil: 'domcontentloaded',
        });
        await expect(ownerPage.getByTestId('profile-safety-menu')).toBeVisible({
          timeout: 15000,
        });
        await ownerPage.getByTestId('profile-safety-menu').click();
        await expect(ownerPage.getByTestId('safety-menu-report')).toBeVisible({
          timeout: 5000,
        });
        await expect(ownerPage.getByTestId('profile-rss-copy-btn')).toHaveCount(
          0,
        );
        await expect(ownerPage.getByTestId('profile-rss-link')).toHaveCount(0);
      } finally {
        await ctxOwner.close();
        await ctxVisitor.close();
        await ctxAnon.close();
      }
    });
  });
