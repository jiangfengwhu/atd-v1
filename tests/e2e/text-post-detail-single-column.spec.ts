import { type APIRequestContext, expect, test } from '@playwright/test';

const RUN_ID = `single-col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

function makeEmail(label: string) {
  return `${label}-${RUN_ID}@example.com`;
}

async function loginUser(
  request: APIRequestContext,
  email: string,
  nickname: string,
) {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const { devCode } = await sendRes.json();
  expect(devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  return verifyJson.user as { id: string; nickname: string };
}

test.describe('纯文本动态详情弹窗单栏布局验证', () => {
  test('桌面端仅渲染一次正文、支持链接预览，移动端评论输入框保持首屏可见', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await loginUser(page.request, makeEmail('text-detail'), '单栏布局测试用户');

    const uniqueMarker = `纯文本单栏验证-${RUN_ID}`;
    const plainContent = `${uniqueMarker} 这是一条纯文本社区动态，用于验证详情弹窗不再重复渲染正文内容。`;
    const targetUrl = `https://developers.cloudflare.com/d1/?ref=${RUN_ID}`;
    const linkMarker = `含链接单栏验证-${RUN_ID}`;
    const linkContent = `${linkMarker} 推荐查看 ${targetUrl} 文档以了解详情。`;
    const longMarker = `长文本移动端验证-${RUN_ID}`;
    const longContent = [
      longMarker,
      ...Array.from(
        { length: 18 },
        (_, idx) =>
          `第 ${idx + 1} 段：长篇纯文本内容应当在弹窗中部区域独立滚动，而不把顶部作者栏和底部评论输入框挤出移动端视口。`,
      ),
    ].join('\n');

    const [r1, r2, r3] = await Promise.all([
      page.request.post('/api/posts', { data: { content: plainContent } }),
      page.request.post('/api/posts', { data: { content: linkContent } }),
      page.request.post('/api/posts', { data: { content: longContent } }),
    ]);
    expect(r1.status()).toBe(201);
    expect(r2.status()).toBe(201);
    expect(r3.status()).toBe(201);

    await page.goto('/');

    // 1. 桌面端：纯文本动态仅渲染一次 post.content，且弹窗采用单栏宽度 (max-w-2xl <= 672px)
    const plainCard = page
      .locator('article')
      .filter({ hasText: uniqueMarker })
      .first();
    await expect(plainCard).toBeVisible({ timeout: 10000 });
    await plainCard.getByText(uniqueMarker).click();

    const dialog = page.getByRole('dialog').first();
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await expect(dialog.getByText(uniqueMarker)).toHaveCount(1);
    await expect(dialog.getByText('dev社区 · 动态详情')).toHaveCount(0);

    const desktopBox = await dialog.boundingBox();
    expect(desktopBox).not.toBeNull();
    if (desktopBox) {
      expect(
        desktopBox.width,
        '桌面端纯文本详情弹窗应采用 max-w-2xl 单栏宽度',
      ).toBeLessThanOrEqual(700);
      expect(desktopBox.width).toBeGreaterThanOrEqual(500);
    }

    const desktopCommentInput = dialog
      .getByPlaceholder(/写下你的评论|登录后即可发表评论/)
      .first();
    await expect(desktopCommentInput).toBeVisible();
    await dialog.getByRole('button', { name: '关闭弹窗' }).click();
    await expect(dialog).toHaveCount(0);

    // 2. 桌面端：含 URL 的纯文本动态仍展示 LinkPreview，且正文仅渲染一次
    const linkCard = page
      .locator('article')
      .filter({ hasText: linkMarker })
      .first();
    await expect(linkCard).toBeVisible({ timeout: 10000 });
    await linkCard.getByText(linkMarker).click();

    const linkDialog = page.getByRole('dialog').first();
    await expect(linkDialog).toBeVisible({ timeout: 10000 });
    await expect(linkDialog.getByText(linkMarker)).toHaveCount(1);
    const previewCard = linkDialog.getByTestId('link-preview-card');
    await expect(previewCard).toBeVisible();
    await expect(previewCard).toHaveAttribute('href', targetUrl);
    await linkDialog.getByRole('button', { name: '关闭弹窗' }).click();
    await expect(linkDialog).toHaveCount(0);

    // 3. 移动端 (390x844)：长纯文本动态弹窗内正文仅渲染一次，且底部评论输入框保持在首屏视口内可见
    await page.setViewportSize({ width: 390, height: 844 });
    const longCard = page
      .locator('article')
      .filter({ hasText: longMarker })
      .first();
    await expect(longCard).toBeVisible({ timeout: 10000 });
    await longCard.getByText(longMarker).click();

    const mobileDialog = page.getByRole('dialog').first();
    await expect(mobileDialog).toBeVisible({ timeout: 10000 });
    await expect(mobileDialog.getByText(longMarker)).toHaveCount(1);

    const mobileDialogBox = await mobileDialog.boundingBox();
    expect(mobileDialogBox).not.toBeNull();
    if (mobileDialogBox) {
      expect(
        mobileDialogBox.width,
        '移动端详情弹窗不得超出 390px 视口宽度',
      ).toBeLessThanOrEqual(390);
      expect(
        mobileDialogBox.height,
        '移动端详情弹窗高度应受限于 90vh 以固定头部与底部栏',
      ).toBeLessThanOrEqual(844 * 0.91);
    }

    const mobileCommentInput = mobileDialog
      .getByPlaceholder(/写下你的评论|登录后即可发表评论/)
      .first();
    await expect(mobileCommentInput).toBeVisible();
    const inputBox = await mobileCommentInput.boundingBox();
    expect(inputBox).not.toBeNull();
    if (inputBox) {
      expect(
        inputBox.y,
        '移动端评论输入框顶部应在视口内',
      ).toBeGreaterThanOrEqual(0);
      expect(
        inputBox.y + inputBox.height,
        '移动端评论输入框底部应在 844px 视口折叠线以上可见',
      ).toBeLessThanOrEqual(844);
    }

    const closeBtn = mobileDialog.getByRole('button', { name: '关闭弹窗' });
    await expect(closeBtn).toBeVisible();
    await closeBtn.click();
    await expect(mobileDialog).toHaveCount(0);

    expect(pageErrors, '不应产生前端未捕获异常').toEqual([]);
  });
});
