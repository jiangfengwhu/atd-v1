import { expect, type Page, test } from '@playwright/test';

async function loginAs(page: Page, email: string, nickname: string) {
  const sendRes = await page.request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.ok()).toBeTruthy();
  const sendJson = (await sendRes.json()) as { devCode?: string };
  expect(sendJson.devCode).toBeTruthy();

  const verifyRes = await page.request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.ok()).toBeTruthy();
  const verifyJson = (await verifyRes.json()) as {
    ok: true;
    user: { id: string; nickname: string };
  };
  return verifyJson.user;
}

async function createSampleBannerPng(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 200;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    const grad = ctx.createLinearGradient(0, 0, 600, 200);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#2563eb');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 600, 200);
    return canvas.toDataURL('image/png').split(',')[1] ?? '';
  });
  return Buffer.from(base64, 'base64');
}

async function isBeforeUnloadPrevented(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
}

test.describe('个人资料编辑未保存保护与跨入口离开确认', () => {
  test('ProfileDialog 干净状态零干扰、脏状态拦截全部退出与账号安全跳转并支持放弃更改', async ({
    page,
  }) => {
    const suffix = Date.now().toString(36);
    const initialNick = `资料保护_${suffix}`;
    const user = await loginAs(
      page,
      `profile_guard_dialog_${suffix}@example.com`,
      initialNick,
    );

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/users/${user.id}`, { waitUntil: 'domcontentloaded' });

    const openProfileDialog = async () => {
      await page.getByRole('button', { name: '编辑资料' }).click();
      await expect(page.getByTestId('profile-dialog')).toBeVisible();
    };

    // 1. 干净状态：保存按钮禁用，无未保存提示，点击取消直接关闭且无确认框
    await openProfileDialog();
    await expect(page.getByTestId('profile-dialog-save')).toBeDisabled();
    await expect(page.getByTestId('profile-unsaved-notice')).toHaveCount(0);
    await expect(
      page.getByTestId('profile-dialog-discard-changes'),
    ).toHaveCount(0);
    expect(await isBeforeUnloadPrevented(page)).toBe(false);

    await page.getByTestId('profile-dialog-cancel').click();
    await expect(page.getByTestId('profile-dialog')).toBeHidden();
    await expect(
      page.getByTestId('profile-dialog-discard-confirm'),
    ).toHaveCount(0);

    // 2. 干净状态点击「账号与安全」直接切换，无确认框
    await openProfileDialog();
    await page.getByTestId('profile-dialog-account-security-btn').click();
    await expect(page.getByTestId('profile-dialog')).toBeHidden();
    await expect(
      page.getByTestId('profile-dialog-discard-confirm'),
    ).toHaveCount(0);
    await expect(page.getByTestId('account-security-dialog')).toBeVisible();
    await page
      .getByTestId('account-security-dialog')
      .getByRole('button', { name: '关闭弹窗' })
      .click();
    await expect(page.getByTestId('account-security-dialog')).toBeHidden();

    // 3. 修改简介并上传裁剪封面后：显示未保存提示（含图片提示）、启用保存与放弃更改按钮、触发 beforeunload
    await openProfileDialog();
    const bannerBuffer = await createSampleBannerPng(page);
    await page
      .getByTestId('profile-dialog-banner-upload')
      .locator('input[type="file"]')
      .setInputFiles({
        name: 'guard-banner.png',
        mimeType: 'image/png',
        buffer: bannerBuffer,
      });
    await expect(page.getByText('裁剪主页封面')).toBeVisible();
    await page.getByRole('button', { name: '确认裁剪' }).click();
    await expect(
      page.getByTestId('profile-dialog-banner-remove'),
    ).toBeVisible();

    const draftBio = '这是一段尚未保存的个人简介草稿';
    await page.locator('#profile-bio').fill(draftBio);

    const unsavedNotice = page.getByTestId('profile-unsaved-notice');
    await expect(unsavedNotice).toBeVisible();
    await expect(unsavedNotice).toContainText('头像或封面');
    await expect(page.getByTestId('profile-dialog-save')).toBeEnabled();
    await expect(
      page.getByTestId('profile-dialog-discard-changes'),
    ).toBeVisible();
    expect(await isBeforeUnloadPrevented(page)).toBe(true);

    // 4. 拦截全部退出路径：取消、Escape、右上角关闭按钮、遮罩点击、「账号与安全」
    const confirmDialog = page.getByTestId('profile-dialog-discard-confirm');

    // 4a. 取消按钮 -> 继续编辑保留输入
    await page.getByTestId('profile-dialog-cancel').click();
    await expect(confirmDialog).toBeVisible();
    if (process.env.CAPTURE_SCREENSHOTS === '1') {
      await page.screenshot({
        path: '/tmp/profile-dialog-unsaved-confirm.png',
      });
    }
    await confirmDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(page.locator('#profile-bio')).toHaveValue(draftBio);

    // 4b. Escape -> 继续编辑保留输入
    await page.waitForTimeout(60);
    await page.keyboard.press('Escape');
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(page.locator('#profile-bio')).toHaveValue(draftBio);

    // 4c. 右上角关闭按钮 -> 继续编辑保留输入
    await page.waitForTimeout(60);
    await page
      .getByTestId('profile-dialog')
      .getByRole('button', { name: '关闭弹窗' })
      .click();
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(page.locator('#profile-bio')).toHaveValue(draftBio);

    // 4d. 遮罩点击 -> 继续编辑保留输入
    await page.waitForTimeout(60);
    await page.mouse.click(12, 12);
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(page.locator('#profile-bio')).toHaveValue(draftBio);

    // 4e. 一键「放弃更改」恢复至基线（清空草稿简介与待保存封面，禁用保存）
    await page.getByTestId('profile-dialog-discard-changes').click();
    await expect(page.locator('#profile-bio')).toHaveValue('');
    await expect(page.getByTestId('profile-dialog-banner-remove')).toHaveCount(
      0,
    );
    await expect(page.getByTestId('profile-unsaved-notice')).toHaveCount(0);
    await expect(page.getByTestId('profile-dialog-save')).toBeDisabled();
    expect(await isBeforeUnloadPrevented(page)).toBe(false);

    // 4f. 再次修改昵称后点击「账号与安全」-> 确认放弃后打开账号与安全弹窗
    await page.locator('#profile-nickname').fill('待放弃昵称');
    await page.getByTestId('profile-dialog-account-security-btn').click();
    await expect(confirmDialog).toBeVisible();
    await expect(confirmDialog).toContainText('账号与安全');
    await confirmDialog.getByRole('button', { name: '放弃更改' }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(page.getByTestId('profile-dialog')).toBeHidden();
    await expect(page.getByTestId('account-security-dialog')).toBeVisible();
  });

  test('SettingsPage 个人资料分区在脏状态拦截切换分区与返回社区，保存成功后脏状态清零', async ({
    page,
  }) => {
    const suffix = Date.now().toString(36);
    const initialNick = `设置页保护_${suffix}`;
    await loginAs(
      page,
      `profile_guard_settings_${suffix}@example.com`,
      initialNick,
    );

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/settings/profile', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('settings-section-profile')).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.locator('#profile-nickname')).toHaveValue(initialNick);

    // 1. 干净状态可直接切换分区并切回，无确认框
    await expect(page.getByTestId('profile-dialog-save')).toBeDisabled();
    expect(await isBeforeUnloadPrevented(page)).toBe(false);
    await page.getByTestId('settings-nav-notifications').click();
    await expect(page).toHaveURL(/\/settings\/notifications$/);
    await expect(
      page.getByTestId('settings-profile-discard-dialog'),
    ).toHaveCount(0);

    await page.getByTestId('settings-nav-profile').click();
    await expect(page).toHaveURL(/\/settings\/profile$/);
    await expect(page.locator('#profile-nickname')).toHaveValue(initialNick);

    // 2. 添加空外链行不误报脏状态，输入内容后触发脏状态与 beforeunload
    await page.getByTestId('profile-dialog-add-link').click();
    await expect(page.getByTestId('profile-unsaved-notice')).toHaveCount(0);
    await expect(page.getByTestId('profile-dialog-save')).toBeDisabled();

    const draftBio = '设置页未保存的个人简介修改';
    await page.locator('#profile-bio').fill(draftBio);
    await expect(page.getByTestId('profile-unsaved-notice')).toBeVisible();
    await expect(page.getByTestId('profile-dialog-save')).toBeEnabled();
    expect(await isBeforeUnloadPrevented(page)).toBe(true);

    // 3. 点击左侧其他分区 -> 弹出确认框 -> 选择「继续编辑」保留内容
    const discardDialog = page.getByTestId('settings-profile-discard-dialog');
    await page.getByTestId('settings-nav-notifications').click();
    await expect(discardDialog).toBeVisible();
    if (process.env.CAPTURE_SCREENSHOTS === '1') {
      await page.screenshot({
        path: '/tmp/settings-profile-unsaved-confirm.png',
      });
    }
    await discardDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(discardDialog).toBeHidden();
    await expect(page).toHaveURL(/\/settings\/profile$/);
    await expect(page.locator('#profile-bio')).toHaveValue(draftBio);

    // 4. 点击「返回社区」-> 弹出确认框 -> 选择「继续编辑」保留内容
    await page.getByTestId('settings-back-home-btn').click();
    await expect(discardDialog).toBeVisible();
    await discardDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(discardDialog).toBeHidden();
    await expect(page).toHaveURL(/\/settings\/profile$/);
    await expect(page.locator('#profile-bio')).toHaveValue(draftBio);

    // 5. 保存资料成功后脏状态清零，不再拦截 beforeunload 与分区切换
    await page.getByTestId('profile-dialog-save').click();
    await expect(page.getByText('个人资料已保存')).toBeVisible();
    await expect(page.getByTestId('profile-unsaved-notice')).toHaveCount(0);
    await expect(page.getByTestId('profile-dialog-save')).toBeDisabled();
    expect(await isBeforeUnloadPrevented(page)).toBe(false);

    // 保存后再次修改并确认「放弃更改」跳转至「返回社区」
    await page.locator('#profile-bio').fill('准备放弃的二次修改');
    await expect(page.getByTestId('profile-unsaved-notice')).toBeVisible();
    await page.getByTestId('settings-back-home-btn').click();
    await expect(discardDialog).toBeVisible();
    await discardDialog.getByRole('button', { name: '放弃更改' }).click();
    await expect(discardDialog).toBeHidden();
    await expect(page).toHaveURL(/\/$/);
  });
});
