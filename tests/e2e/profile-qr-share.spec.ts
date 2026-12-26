import { type APIRequestContext, expect, test } from '@playwright/test';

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
  .serial('个人主页懒加载二维码分享名片弹窗', () => {
    test('本人主页入口、配色切换、复制链接、PNG 导出，以及他人主页入口与拉黑态隐藏', async ({
      browser,
      baseURL,
    }) => {
      const origin = baseURL || 'http://127.0.0.1:8787';
      const suffix = makeSuffix();

      const ctxOwner = await browser.newContext({
        baseURL: origin,
        userAgent: DESKTOP_CHROME_UA,
        viewport: { width: 1280, height: 860 },
        permissions: ['clipboard-read', 'clipboard-write'],
      });
      const ctxVisitor = await browser.newContext({
        baseURL: origin,
        userAgent: DESKTOP_CHROME_UA,
        viewport: { width: 1280, height: 860 },
        permissions: ['clipboard-read', 'clipboard-write'],
      });

      try {
        const owner = await loginApiUser(
          ctxOwner.request,
          makeEmail('qr-owner'),
          `名片作者_${suffix}`,
        );
        await loginApiUser(
          ctxVisitor.request,
          makeEmail('qr-visitor'),
          `名片访客_${suffix}`,
        );

        // 更新作者资料简介
        const patchRes = await ctxOwner.request.patch('/api/auth/profile', {
          data: {
            nickname: `名片作者_${suffix}`,
            bio: '前端架构与性能优化实践者，欢迎扫码关注交流。',
          },
        });
        expect(patchRes.status()).toBe(200);

        // 1. 本人主页操作栏按钮打开弹窗
        const ownerPage = await ctxOwner.newPage();
        await ownerPage.goto('/profile', { waitUntil: 'domcontentloaded' });
        const qrBtn = ownerPage.getByTestId('profile-qr-share-btn');
        await expect(qrBtn).toBeVisible({ timeout: 15000 });

        await qrBtn.click();
        const dialog = ownerPage.getByTestId('profile-qr-share-dialog');
        await expect(dialog).toBeVisible({ timeout: 15000 });
        await expect(ownerPage.getByTestId('profile-qr-svg')).toBeVisible();
        await expect(
          ownerPage.getByTestId('profile-qr-share-url'),
        ).toContainText(`/users/${encodeURIComponent(owner.id)}`);

        // 截图：浅色默认主题
        await ownerPage.screenshot({
          path: '/tmp/profile-qr-share-light.png',
        });

        // 切换主题渐变并截图
        await ownerPage.getByTestId('profile-qr-theme-gradient').click();
        await expect(
          ownerPage.getByTestId('profile-qr-card-preview'),
        ).toHaveAttribute('data-theme', 'gradient');
        await ownerPage.screenshot({
          path: '/tmp/profile-qr-share-gradient.png',
        });

        // 复制链接反馈
        await ownerPage.getByTestId('profile-qr-copy-link-btn').click();
        await expect(
          ownerPage.getByTestId('profile-qr-copy-link-btn'),
        ).toContainText('已复制');

        // 触发 PNG 名片下载
        const downloadPromise = ownerPage.waitForEvent('download');
        await ownerPage.getByTestId('profile-qr-download-btn').click();
        const download = await downloadPromise;
        expect(download.suggestedFilename()).toMatch(/^profile-qr-.*\.png$/);

        // 关闭弹窗并验证「更多设置」菜单内入口
        await ownerPage.keyboard.press('Escape');
        await expect(dialog).toBeHidden();

        await ownerPage.getByTestId('profile-more-actions-btn').click();
        const moreQrItem = ownerPage.getByTestId('profile-more-share-qr-btn');
        await expect(moreQrItem).toBeVisible();
        await moreQrItem.click();
        await expect(dialog).toBeVisible();
        await ownerPage.keyboard.press('Escape');
        await expect(dialog).toBeHidden();

        // 2. 访客视角打开他人主页更多菜单 -> 分享主页二维码
        const visitorPage = await ctxVisitor.newPage();
        await visitorPage.goto(`/users/${encodeURIComponent(owner.id)}`, {
          waitUntil: 'domcontentloaded',
        });
        const safetyMenuTrigger = visitorPage.getByTestId(
          'profile-safety-menu',
        );
        await expect(safetyMenuTrigger).toBeVisible({ timeout: 15000 });
        await safetyMenuTrigger.click();

        const visitorShareQrBtn = visitorPage.getByTestId(
          'profile-share-qr-btn',
        );
        await expect(visitorShareQrBtn).toBeVisible();
        await visitorShareQrBtn.click();

        const visitorDialog = visitorPage.getByTestId(
          'profile-qr-share-dialog',
        );
        await expect(visitorDialog).toBeVisible({ timeout: 15000 });
        await expect(visitorPage.getByTestId('profile-qr-svg')).toBeVisible();
        await expect(
          visitorPage.getByTestId('profile-qr-share-url'),
        ).toContainText(`/users/${encodeURIComponent(owner.id)}`);
        await visitorPage.keyboard.press('Escape');
        await expect(visitorDialog).toBeHidden();

        // 3. 拉黑该用户后，更多菜单中应隐藏「分享主页二维码」
        const blockRes = await ctxVisitor.request.post(
          `/api/users/${encodeURIComponent(owner.id)}/block`,
        );
        expect(blockRes.status()).toBe(200);

        await visitorPage.reload({ waitUntil: 'domcontentloaded' });
        await expect(safetyMenuTrigger).toBeVisible({ timeout: 15000 });
        await safetyMenuTrigger.click();
        await expect(
          visitorPage.getByTestId('safety-menu-unblock'),
        ).toBeVisible();
        await expect(
          visitorPage.getByTestId('profile-share-qr-btn'),
        ).toHaveCount(0);
      } finally {
        await ctxOwner.close();
        await ctxVisitor.close();
      }
    });
  });
