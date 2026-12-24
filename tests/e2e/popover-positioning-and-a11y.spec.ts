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

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  return verifyJson.user;
}

test.describe
  .serial('浮层定位、指针门控与组件无障碍验证', () => {
    test('1. UserHoverCard 桌面滚动重定位/离屏关闭、快速 Tab 不发请求与触屏屏蔽', async ({
      page,
      browser,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      const suffix = Date.now().toString().slice(-4);
      const userA = await loginUser(
        page.request,
        makeEmail('popover-a'),
        `浮层甲${suffix}`,
      );

      const ctxB = await browser.newContext();
      let userB: { id: string; email: string; nickname: string };
      try {
        userB = await loginUser(
          ctxB.request,
          makeEmail('popover-b'),
          `浮层乙${suffix}`,
        );
      } finally {
        await ctxB.close();
      }

      const ctxC = await browser.newContext();
      let userC: { id: string; email: string; nickname: string };
      try {
        userC = await loginUser(
          ctxC.request,
          makeEmail('popover-c'),
          `浮层丙${suffix}`,
        );
      } finally {
        await ctxC.close();
      }

      const marker = `浮层定位验证-${Date.now()}`;
      const createRes = await page.request.post('/api/posts', {
        data: {
          content: `${marker} @${userB.nickname} @${userC.nickname} @官方反馈`,
        },
      });
      expect(createRes.status()).toBe(201);

      await page.goto('/');
      const card = page
        .locator('article[role="button"]')
        .filter({ hasText: marker })
        .first();
      await expect(card).toBeVisible({ timeout: 15000 });

      // 1a. 快速 Tab 连续经过多个 @提及 链接不应触发 /api/users/:id 请求或弹出名片
      const userProfileRequests: string[] = [];
      page.on('request', (req) => {
        if (
          req.method() === 'GET' &&
          /\/api\/users\/[^/?#]+$/.test(new URL(req.url()).pathname)
        ) {
          userProfileRequests.push(req.url());
        }
      });

      const mentionB = card
        .getByTestId('mention-tag')
        .filter({ hasText: `@${userB.nickname}` })
        .first();
      await expect(mentionB).toBeVisible();
      await mentionB.focus();
      await page.waitForTimeout(50);
      await page.keyboard.press('Tab');
      await page.waitForTimeout(50);
      await page.keyboard.press('Tab');
      await page.waitForTimeout(50);
      await page.keyboard.press('Tab');
      await page.waitForTimeout(450);

      expect(userProfileRequests).toEqual([]);
      await expect(page.getByTestId('user-hover-card')).toHaveCount(0);

      // 1b. 桌面端悬停打开 UserHoverCard，滚动时同步重定位，离屏时自动关闭
      await mentionB.hover();
      const hoverCard = page.getByTestId('user-hover-card');
      await expect(hoverCard).toBeVisible({ timeout: 5000 });
      await expect(hoverCard).toContainText(userB.nickname);

      const initialCardBox = await hoverCard.boundingBox();
      const initialTriggerBox = await mentionB.boundingBox();
      expect(initialCardBox).not.toBeNull();
      expect(initialTriggerBox).not.toBeNull();

      await page.screenshot({ path: '/tmp/verify-user-hover-card.png' });

      // 在滚动容器或窗口内小幅滚动，验证名片跟随重定位
      const scrollMoved = await page.evaluate(() => {
        const scroller =
          document.querySelector('main')?.parentElement ??
          document.scrollingElement;
        const targets = [
          document.querySelector<HTMLElement>('[data-testid="feed-scroll"]'),
          scroller as HTMLElement | null,
          document.scrollingElement as HTMLElement | null,
        ].filter((el): el is HTMLElement => Boolean(el));

        for (const el of targets) {
          if (el.scrollHeight > el.clientHeight + 80) {
            const before = el.scrollTop;
            el.scrollTop = before + 60;
            if (el.scrollTop !== before) {
              el.dispatchEvent(new Event('scroll', { bubbles: false }));
              return true;
            }
          }
        }
        window.scrollBy(0, 60);
        return window.scrollY > 0;
      });

      if (scrollMoved) {
        await page.waitForTimeout(150);
        const stillVisible = await hoverCard.isVisible();
        if (stillVisible && initialCardBox) {
          const movedCardBox = await hoverCard.boundingBox();
          expect(movedCardBox).not.toBeNull();
          if (movedCardBox) {
            expect(movedCardBox.y).not.toBe(initialCardBox.y);
          }
        }
      }

      // 缩放窗口后名片仍保持在视口范围内
      await page.setViewportSize({ width: 1024, height: 720 });
      await page.waitForTimeout(150);
      if (await hoverCard.isVisible()) {
        const resizedBox = await hoverCard.boundingBox();
        if (resizedBox) {
          expect(resizedBox.x).toBeGreaterThanOrEqual(0);
          expect(resizedBox.x + resizedBox.width).toBeLessThanOrEqual(1024);
        }
      }

      // 大幅滚动将触发元素移出视口，名片应自动关闭
      await page.evaluate(() => {
        for (const el of Array.from(
          document.querySelectorAll<HTMLElement>('*'),
        )) {
          if (el.scrollHeight > el.clientHeight + 500) {
            el.scrollTop = el.scrollHeight;
            el.dispatchEvent(new Event('scroll', { bubbles: false }));
          }
        }
        window.scrollTo(0, document.documentElement.scrollHeight);
        window.dispatchEvent(new Event('scroll'));
      });
      await expect(hoverCard).toBeHidden({ timeout: 3000 });

      // 1c. 触屏模拟环境下点击/聚焦作者名不应弹出名片
      const touchCtx = await browser.newContext({
        hasTouch: true,
        isMobile: true,
        viewport: { width: 390, height: 844 },
      });
      try {
        const touchPage = await touchCtx.newPage();
        await touchPage.addInitScript(() => {
          const origMatchMedia = window.matchMedia.bind(window);
          window.matchMedia = (query: string) => {
            if (query.includes('pointer: fine')) {
              return {
                matches: false,
                media: query,
                onchange: null,
                addListener: () => {},
                removeListener: () => {},
                addEventListener: () => {},
                removeEventListener: () => {},
                dispatchEvent: () => false,
              } as MediaQueryList;
            }
            return origMatchMedia(query);
          };
        });
        await touchPage.goto('/');
        const touchCard = touchPage
          .locator('article[role="button"]')
          .filter({ hasText: marker })
          .first();
        await expect(touchCard).toBeVisible({ timeout: 15000 });
        const touchMention = touchCard
          .getByTestId('mention-tag')
          .filter({ hasText: `@${userB.nickname}` })
          .first();
        await touchMention.tap();
        await touchPage.waitForTimeout(450);
        await expect(touchPage.getByTestId('user-hover-card')).toHaveCount(0);
      } finally {
        await touchCtx.close();
      }

      expect(userA.id).toBeTruthy();
    });

    test('2. MentionTextarea 视口底部自动向上翻转与组合框 ARIA 语义', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 600 });
      const suffix = Date.now().toString().slice(-4);
      await loginUser(
        page.request,
        makeEmail('mention-a11y'),
        `提及测试${suffix}`,
      );

      const marker = `提及翻转测试帖-${Date.now()}`;
      const createRes = await page.request.post('/api/posts', {
        data: {
          content: `${marker}\n\n${'内容占位行\n'.repeat(18)}`,
        },
      });
      expect(createRes.status()).toBe(201);
      const postId = (await createRes.json()).post.id as string;

      await page.goto(`/posts/${postId}`);
      const detailView = page.getByTestId('post-detail-view');
      await expect(detailView).toBeVisible({ timeout: 15000 });

      const commentInput = detailView
        .locator('textarea[role="combobox"]')
        .first();
      await expect(commentInput).toBeVisible();
      await expect(commentInput).toHaveAttribute('aria-expanded', 'false');
      await expect(commentInput).toHaveAttribute('aria-autocomplete', 'list');

      // 将评论输入框滚动至视口底部附近（下方空间 < 180px，上方空间宽裕）
      await commentInput.evaluate((el) => {
        el.scrollIntoView({ block: 'end' });
        const rect = el.getBoundingClientRect();
        const delta = rect.bottom - (window.innerHeight - 60);
        if (Math.abs(delta) > 5) {
          window.scrollBy(0, delta);
        }
      });
      await page.waitForTimeout(100);

      await commentInput.click();
      await commentInput.fill('@');

      const popover = detailView.getByTestId('mention-popover');
      await expect(popover).toBeVisible({ timeout: 8000 });
      await expect(popover).toHaveAttribute('data-placement', 'top');
      await expect(popover).toHaveClass(/bottom-full/);

      // 验证候选选项加载及 combobox ARIA 关联
      const options = popover.getByRole('option');
      await expect(options.first()).toBeVisible({ timeout: 8000 });
      const optionCount = await options.count();
      expect(optionCount).toBeGreaterThanOrEqual(1);

      const listboxId = await popover.getAttribute('id');
      expect(listboxId).toBeTruthy();
      await expect(commentInput).toHaveAttribute('aria-expanded', 'true');
      await expect(commentInput).toHaveAttribute(
        'aria-controls',
        listboxId ?? '',
      );

      const firstOptionId = await options.nth(0).getAttribute('id');
      expect(firstOptionId).toBeTruthy();
      await expect(commentInput).toHaveAttribute(
        'aria-activedescendant',
        firstOptionId ?? '',
      );
      await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');

      // 验证弹窗位于输入框上方且在视口内完整可见
      const inputBox = await commentInput.boundingBox();
      const popoverBox = await popover.boundingBox();
      expect(inputBox).not.toBeNull();
      expect(popoverBox).not.toBeNull();
      if (inputBox && popoverBox) {
        expect(popoverBox.y + popoverBox.height).toBeLessThanOrEqual(
          inputBox.y + 2,
        );
        expect(popoverBox.y).toBeGreaterThanOrEqual(0);
      }

      await page.screenshot({ path: '/tmp/verify-mention-popover-top.png' });

      // 按 ArrowDown 验证 aria-activedescendant 动态切换
      if (optionCount >= 2) {
        await commentInput.press('ArrowDown');
        const secondOptionId = await options.nth(1).getAttribute('id');
        expect(secondOptionId).toBeTruthy();
        await expect(commentInput).toHaveAttribute(
          'aria-activedescendant',
          secondOptionId ?? '',
        );
        await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
      }

      // 按 Escape 关闭弹窗
      await commentInput.press('Escape');
      await expect(popover).toBeHidden();
      await expect(commentInput).toHaveAttribute('aria-expanded', 'false');
    });

    test('3. ThemeSwitcher 菜单模式键盘导航与移动端底栏未读计数无障碍播报', async ({
      page,
      browser,
    }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      const suffix = Date.now().toString().slice(-4);
      const userA = await loginUser(
        page.request,
        makeEmail('mobile-a11y-a'),
        `底栏甲${suffix}`,
      );

      // userA 发一篇帖子
      const createRes = await page.request.post('/api/posts', {
        data: { content: `底栏未读验证帖-${Date.now()}` },
      });
      expect(createRes.status()).toBe(201);
      const postId = (await createRes.json()).post.id as string;

      // userB 点赞 userA 的帖子（产生 1 条未读通知）并发送 1 条私信（产生 1 条未读私信）
      const ctxB = await browser.newContext();
      try {
        await loginUser(
          ctxB.request,
          makeEmail('mobile-a11y-b'),
          `底栏乙${suffix}`,
        );
        const likeRes = await ctxB.request.post(`/api/posts/${postId}/like`);
        expect(likeRes.status()).toBe(200);
        const dmRes = await ctxB.request.post(
          `/api/messages/with/${userA.id}`,
          {
            data: {
              content: `你好，未读私信测试-${suffix}`,
            },
          },
        );
        expect(dmRes.status()).toBe(201);
      } finally {
        await ctxB.close();
      }

      await page.goto('/');

      // 3a. 验证 ThemeSwitcher menu 模式键盘导航：初始聚焦当前 aria-checked 项，支持方向键/Home/End/Escape
      const themeTrigger = page.getByTestId('mobile-theme-toggle');
      await expect(themeTrigger).toBeVisible({ timeout: 15000 });
      await themeTrigger.click();

      const themeMenu = page.getByTestId('mobile-theme-toggle-menu');
      await expect(themeMenu).toBeVisible();

      const lightOpt = page.getByTestId('mobile-theme-toggle-light');
      const darkOpt = page.getByTestId('mobile-theme-toggle-dark');
      const systemOpt = page.getByTestId('mobile-theme-toggle-system');

      // 初始焦点应落在当前 aria-checked="true" 的选项上
      const checkedOpt = themeMenu.locator(
        '[role="menuitemradio"][aria-checked="true"]',
      );
      await expect(checkedOpt).toBeFocused();

      await page.screenshot({ path: '/tmp/verify-theme-switcher-menu.png' });

      await page.keyboard.press('Home');
      await expect(lightOpt).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(darkOpt).toBeFocused();
      await page.keyboard.press('End');
      await expect(systemOpt).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(lightOpt).toBeFocused();
      await page.keyboard.press('ArrowUp');
      await expect(systemOpt).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(themeMenu).toBeHidden();
      await expect(themeTrigger).toBeFocused();

      // 3b. 验证移动端底栏未读通知与未读私信红点 aria-hidden 与 sr-only 未读计数文案
      const mobileBottomNav = page.locator('nav.fixed.bottom-0');
      await expect(mobileBottomNav).toBeVisible();

      const notifLink = mobileBottomNav.locator('a[href="/notifications"]');
      const msgLink = mobileBottomNav.locator('a[href="/messages"]');

      await expect(notifLink.locator('span.sr-only')).toContainText(
        '1 条未读通知',
        { timeout: 10000 },
      );
      await expect(
        notifLink.locator('span.bg-danger[aria-hidden="true"]'),
      ).toHaveCount(1);

      await expect(msgLink.locator('span.sr-only')).toContainText(
        '1 条未读私信',
        { timeout: 10000 },
      );
      await expect(
        msgLink.locator('span.bg-danger[aria-hidden="true"]'),
      ).toHaveCount(1);
    });

    test('4. PostComposer 提及弹层共享组件 ARIA 语义、键盘/点击选中与视口翻转定位', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      const suffix = Date.now().toString().slice(-4);
      await loginUser(
        page.request,
        makeEmail('composer-mention-a11y'),
        `发帖提及${suffix}`,
      );

      await page.goto('/');

      const expandComposerBtn = page.getByRole('button', {
        name: '展开动态输入框',
      });
      await expect(expandComposerBtn).toBeVisible({ timeout: 15000 });
      await expandComposerBtn.click();

      const inlineForm = page
        .locator('main form[data-testid="post-composer-form"]')
        .first();
      const composerInput = inlineForm
        .locator('textarea[role="combobox"]')
        .first();
      await expect(composerInput).toBeVisible({ timeout: 15000 });
      await expect(composerInput).toHaveAttribute('aria-expanded', 'false');
      await expect(composerInput).toHaveAttribute('aria-autocomplete', 'list');

      // 1) 正常位置触发 @，验证 combobox ARIA 关联、键盘导航与点击插入
      await composerInput.click();
      await composerInput.fill('测试提及 @');

      const popover = inlineForm.getByTestId('mention-popover');
      await expect(popover).toBeVisible({ timeout: 8000 });
      await expect(popover).toHaveAttribute('data-placement', 'bottom');
      await expect(popover).toContainText('ESC 关闭');

      const options = popover.getByRole('option');
      await expect(options.first()).toBeVisible({ timeout: 8000 });
      const optionCount = await options.count();
      expect(optionCount).toBeGreaterThanOrEqual(1);

      const listboxId = await popover.getAttribute('id');
      expect(listboxId).toBeTruthy();
      await expect(composerInput).toHaveAttribute('aria-expanded', 'true');
      await expect(composerInput).toHaveAttribute(
        'aria-controls',
        listboxId ?? '',
      );

      const firstOptionId = await options.nth(0).getAttribute('id');
      expect(firstOptionId).toBeTruthy();
      await expect(composerInput).toHaveAttribute(
        'aria-activedescendant',
        firstOptionId ?? '',
      );
      await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');

      if (optionCount >= 2) {
        await composerInput.press('ArrowDown');
        const secondOptionId = await options.nth(1).getAttribute('id');
        expect(secondOptionId).toBeTruthy();
        await expect(composerInput).toHaveAttribute(
          'aria-activedescendant',
          secondOptionId ?? '',
        );
        await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
      }

      // 点击候选人插入，确认 onMouseDown preventDefault 避免提前 blur 关闭弹层
      await popover.getByTestId('mention-option-official_feedback').click();
      await expect(popover).toBeHidden();
      await expect(composerInput).toHaveAttribute('aria-expanded', 'false');
      await expect(composerInput).toHaveValue('测试提及 @官方反馈 ');

      // 2) 将发帖输入框置于视口底部附近，验证自动向上翻转（data-placement="top"）
      await page.setViewportSize({ width: 1280, height: 600 });
      await inlineForm.evaluate((el) => {
        (el as HTMLElement).style.marginTop = '340px';
      });
      await composerInput.evaluate((el) => {
        el.scrollIntoView({ block: 'end' });
        const rect = el.getBoundingClientRect();
        const delta = rect.bottom - (window.innerHeight - 60);
        if (Math.abs(delta) > 5) {
          window.scrollBy(0, delta);
        }
      });
      await page.waitForTimeout(100);

      await composerInput.click();
      await composerInput.fill('@');

      await expect(popover).toBeVisible({ timeout: 8000 });
      await expect(popover).toHaveAttribute('data-placement', 'top');
      await expect(popover).toHaveClass(/bottom-full/);

      const inputBox = await composerInput.boundingBox();
      const popoverBox = await popover.boundingBox();
      expect(inputBox).not.toBeNull();
      expect(popoverBox).not.toBeNull();
      if (inputBox && popoverBox) {
        expect(popoverBox.y + popoverBox.height).toBeLessThanOrEqual(
          inputBox.y + 2,
        );
        expect(popoverBox.y).toBeGreaterThanOrEqual(0);
      }

      await page.screenshot({
        path: '/tmp/verify-post-composer-mention-popover-top.png',
      });

      await composerInput.press('Escape');
      await expect(popover).toBeHidden();
      await expect(composerInput).toHaveAttribute('aria-expanded', 'false');
    });
  });
