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

async function loginViaApi(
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

async function openAccountMenu(page: Page, currentNickname: string) {
  const trigger = page.getByRole('button', {
    name: `个人资料 ${currentNickname}`,
  });
  await expect(trigger).toBeVisible({ timeout: 10000 });
  await trigger.click();
  await expect(page.getByRole('menu', { name: '个人资料选项' })).toBeVisible();
}

test.describe
  .serial('悬浮名片按登录态隔离缓存与个人主页私人备注交互防护', () => {
    test('多账号热切换与退出登录后，悬浮名片立即失效旧缓存且不泄露私人备注与社交关系', async ({
      page,
      browser,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });

      const targetCtx = await browser.newContext();
      try {
        const target = await loginViaApi(
          targetCtx.request,
          makeEmail('hc-target'),
          `名片目标${Date.now().toString(36).slice(-4)}`,
        );
        const postContent = `悬浮名片隔离测试帖子 @${target.nickname} ${Date.now()}`;
        const createPostRes = await targetCtx.request.post('/api/posts', {
          data: { content: postContent },
        });
        expect(createPostRes.status()).toBe(201);

        const userA = await loginViaApi(
          page.request,
          makeEmail('hc-user-a'),
          '名片账号甲',
        );
        await loginViaApi(page.request, makeEmail('hc-user-b'), '名片账号乙');

        // 切回账号甲，为目标用户添加私密备注并关注对方
        const switchToA = await page.request.post('/api/auth/switch', {
          data: { userId: userA.id },
        });
        expect(switchToA.status()).toBe(200);

        const secretNote = `仅甲可见机密备注-${Date.now()}`;
        const noteRes = await page.request.put(`/api/users/${target.id}/note`, {
          data: { note: secretNote },
        });
        expect(noteRes.status()).toBe(200);

        const followRes = await page.request.post(
          `/api/users/${target.id}/follow`,
        );
        expect(followRes.status()).toBe(200);

        const reverseFollowRes = await targetCtx.request.post(
          `/api/users/${userA.id}/follow`,
        );
        expect(reverseFollowRes.status()).toBe(200);

        let cardRequests = 0;
        page.on('request', (req) => {
          if (req.url().includes(`/api/users/${target.id}/card`)) {
            cardRequests += 1;
          }
        });

        await page.goto('/');
        await expect(
          page.getByRole('button', { name: '个人资料 名片账号甲' }),
        ).toBeVisible({
          timeout: 15000,
        });

        const targetArticle = page
          .locator('main article')
          .filter({ hasText: postContent })
          .first();
        await expect(targetArticle).toBeVisible({ timeout: 15000 });

        const authorTrigger = targetArticle
          .getByText(`@${target.nickname}`)
          .first();
        await authorTrigger.hover();

        const hoverCard = page.locator('[data-testid="user-hover-card"]');
        await expect(hoverCard).toBeVisible({ timeout: 10000 });
        await expect(
          hoverCard.getByTestId('hover-card-private-note'),
        ).toContainText(secretNote);
        await expect(
          hoverCard.getByTestId('hover-card-relation-badge'),
        ).toContainText('互相关注');
        expect(cardRequests).toBe(1);

        // 移开鼠标并原地切换至账号乙（不刷新页面）
        await page.mouse.move(10, 10);
        await expect(hoverCard).toBeHidden({ timeout: 5000 });

        await openAccountMenu(page, '名片账号甲');
        await page
          .getByRole('menu', { name: '个人资料选项' })
          .getByRole('menuitem', { name: /名片账号乙/ })
          .click();
        await expect(
          page.getByRole('button', { name: '个人资料 名片账号乙' }),
        ).toBeVisible({ timeout: 10000 });

        // 账号乙悬停同一目标用户：必须发起新请求，且不得显示账号甲的私密备注或关注状态
        await authorTrigger.hover();
        await expect(hoverCard).toBeVisible({ timeout: 10000 });
        await expect(hoverCard).toContainText(target.nickname);
        await expect(hoverCard).not.toContainText(secretNote);
        await expect(
          hoverCard.getByTestId('hover-card-private-note'),
        ).toBeHidden();
        await expect(
          hoverCard.getByTestId('hover-card-relation-badge'),
        ).toBeHidden();
        expect(cardRequests).toBeGreaterThanOrEqual(2);

        // 退出所有账号后，访客悬停也不得看到任何登录态私密备注或关注状态
        await page.mouse.move(10, 10);
        await expect(hoverCard).toBeHidden({ timeout: 5000 });
        await openAccountMenu(page, '名片账号乙');
        const logoutAllBtn = page
          .getByRole('menu', { name: '个人资料选项' })
          .getByRole('menuitem', { name: /退出全部账号/ });
        await logoutAllBtn.click();
        await expect(
          page.getByRole('button', { name: '登录' }).first(),
        ).toBeVisible({ timeout: 10000 });

        const beforeGuestCardRequests = cardRequests;
        await authorTrigger.hover();
        await expect(hoverCard).toBeVisible({ timeout: 10000 });
        await expect(hoverCard).not.toContainText(secretNote);
        await expect(
          hoverCard.getByTestId('hover-card-private-note'),
        ).toBeHidden();
        await expect(
          hoverCard.getByTestId('hover-card-relation-badge'),
        ).toBeHidden();
        expect(cardRequests).toBeGreaterThan(beforeGuestCardRequests);
      } finally {
        await targetCtx.close();
      }
    });

    test('个人主页私人备注：超限危险色渲染、清空二次确认弹窗与跨主页保存竞态防护', async ({
      page,
      browser,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });

      const userXCtx = await browser.newContext();
      const userYCtx = await browser.newContext();
      try {
        const userX = await loginViaApi(
          userXCtx.request,
          makeEmail('note-x'),
          `备注用户X${Date.now().toString(36).slice(-4)}`,
        );
        const userY = await loginViaApi(
          userYCtx.request,
          makeEmail('note-y'),
          `备注用户Y${Date.now().toString(36).slice(-4)}`,
        );

        await loginViaApi(page.request, makeEmail('note-viewer'), '备注查看者');

        // 先通过 API 给用户 X 写入初始备注
        const initialNote = '用户X的初始私密备注';
        const seedNoteRes = await page.request.put(
          `/api/users/${userX.id}/note`,
          {
            data: { note: initialNote },
          },
        );
        expect(seedNoteRes.status()).toBe(200);

        await page.goto(`/users/${userX.id}`);
        const noteSection = page.getByTestId('profile-private-note-section');
        await expect(noteSection).toBeVisible({ timeout: 15000 });
        await expect(page.getByTestId('profile-private-note-text')).toHaveText(
          initialNote,
        );

        // 1. 点击查看态「清空」按钮 -> 必须弹出确认弹窗，点取消不删除
        await page.getByTestId('profile-private-note-clear-btn').click();
        const clearDialog = page.getByTestId(
          'profile-private-note-clear-confirm-dialog',
        );
        await expect(clearDialog).toBeVisible({ timeout: 5000 });

        await clearDialog.getByRole('button', { name: '取消' }).click();
        await expect(clearDialog).toBeHidden({ timeout: 5000 });
        await expect(page.getByTestId('profile-private-note-text')).toHaveText(
          initialNote,
        );

        // 2. 进入编辑态并输入超过 500 字 -> 计数器渲染 text-danger-fg 危险色且保存按钮禁用
        await page.getByTestId('profile-private-note-edit-btn').click();
        const noteInput = page.getByTestId('profile-private-note-input');
        await expect(noteInput).toBeVisible();
        await noteInput.fill('测'.repeat(505));

        const counter = page.getByTestId('profile-private-note-counter');
        await expect(counter).toHaveText('505/500');
        await expect(counter).toHaveClass(/text-danger-fg/);
        const counterColor = await counter.evaluate(
          (el) => getComputedStyle(el).color,
        );
        const normalTextColor = await noteSection.evaluate(
          (el) => getComputedStyle(el).color,
        );
        expect(counterColor).not.toBe(normalTextColor);
        await expect(
          page.getByTestId('profile-private-note-save-btn'),
        ).toBeDisabled();

        // 3. 在编辑态点击「清空」-> 同样弹出确认弹窗，确认后清空备注
        await page.getByTestId('profile-private-note-edit-clear-btn').click();
        await expect(clearDialog).toBeVisible({ timeout: 5000 });
        await clearDialog.getByRole('button', { name: '确认清空' }).click();
        await expect(clearDialog).toBeHidden({ timeout: 5000 });
        await expect(
          page.getByTestId('profile-private-note-text'),
        ).toBeHidden();
        await expect(
          page.getByTestId('profile-private-note-add-btn'),
        ).toBeVisible();

        // 4. 跨主页保存竞态防护：拦截用户 X 的备注保存请求，在返回前切换至用户 Y 主页并编辑草稿
        let releaseSaveX!: () => void;
        const saveXBlocked = new Promise<void>((resolve) => {
          releaseSaveX = resolve;
        });
        let saveXHit = false;
        await page.route(`**/api/users/${userX.id}/note`, async (route) => {
          if (route.request().method() === 'PUT') {
            saveXHit = true;
            await saveXBlocked;
            await route.continue();
            return;
          }
          await route.continue();
        });

        await page.getByTestId('profile-private-note-add-btn').click();
        await noteInput.fill('延迟返回的用户X备注');
        await page.getByTestId('profile-private-note-save-btn').click();
        await expect.poll(() => saveXHit).toBe(true);

        // 通过 SPA 历史导航切换到用户 Y 主页（不卸载 ProfileView）
        await page.evaluate((targetPath) => {
          window.history.pushState({}, '', targetPath);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }, `/users/${userY.id}`);

        await expect(page.getByText(userY.nickname).first()).toBeVisible({
          timeout: 15000,
        });
        await page.getByTestId('profile-private-note-add-btn').click();
        const userYDraft = '用户Y正在输入的草稿不能被覆盖';
        await page.getByTestId('profile-private-note-input').fill(userYDraft);

        // 放行用户 X 的延迟保存响应
        releaseSaveX();
        await page.waitForTimeout(400);

        // 用户 Y 的编辑态和草稿文本必须保持原样
        await expect(
          page.getByTestId('profile-private-note-input'),
        ).toBeVisible();
        await expect(
          page.getByTestId('profile-private-note-input'),
        ).toHaveValue(userYDraft);
      } finally {
        await userXCtx.close();
        await userYCtx.close();
      }
    });
  });
