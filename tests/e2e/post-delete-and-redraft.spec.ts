import { type APIRequestContext, expect, test } from '@playwright/test';

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+8V0AAAAASUVORK5CYII=';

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

async function uploadTestImage(request: APIRequestContext): Promise<string> {
  const uploadRes = await request.post('/api/uploads', {
    multipart: {
      file: {
        name: 'redraft-test.png',
        mimeType: 'image/png',
        buffer: Buffer.from(TINY_PNG_BASE64, 'base64'),
      },
    },
  });
  expect(uploadRes.status()).toBe(201);
  const json = await uploadRes.json();
  return json.url as string;
}

test.describe
  .serial('作者菜单与详情页删除并重新编辑快捷流', () => {
    test('1. 信息流卡片菜单入口：取消不删帖、确认删帖回填完整字段并修改可见范围重新发布，且不覆盖原有草稿', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const user = await loginUser(
        page.request,
        makeEmail('redraft-feed-author'),
        '重编作者A',
      );

      const uploadedImageUrl = await uploadTestImage(page.request);
      const uniqueToken = `redraft-feed-${Date.now()}`;
      const originalContent = `需要修改可见范围的原动态 ${uniqueToken} #TypeScript`;
      const originalAlt = '架构设计示意配图';
      const originalCw = '含发布前注意事项';

      const createRes = await page.request.post('/api/posts', {
        data: {
          content: originalContent,
          images: [
            {
              url: uploadedImageUrl,
              alt: originalAlt,
              focus: { x: 0.25, y: -0.5 },
            },
          ],
          contentWarning: originalCw,
          isSensitive: true,
          visibility: 'public',
          replyPolicy: 'mentioned',
          quotePolicy: 'nobody',
          language: 'en',
        },
      });
      expect(createRes.status()).toBe(201);
      const originalPostId = (await createRes.json()).post.id as string;

      // 预置一条原有未发布草稿，验证删除并重新编辑不会覆盖用户原有草稿
      const existingDraftText = `原有未发布草稿-${Date.now()}`;
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await page.evaluate(
        ({ userId, draftText }) => {
          const store = {
            version: 2,
            activeDraftId: 'existing-draft-1',
            drafts: [
              {
                id: 'existing-draft-1',
                content: draftText,
                dismissedImageUrls: [],
                posts: [{ content: draftText, dismissedImageUrls: [] }],
                activeIndex: 0,
                updatedAt: Date.now() - 10_000,
              },
            ],
          };
          window.localStorage.setItem(
            `dev-community:post-drafts:v2:${userId}`,
            JSON.stringify(store),
          );
        },
        { userId: user.id, draftText: existingDraftText },
      );

      await page.reload({ waitUntil: 'domcontentloaded' });

      const targetCard = page
        .locator('article')
        .filter({ hasText: originalCw })
        .first();
      await expect(targetCard).toBeVisible({ timeout: 15000 });

      // 打开作者更多菜单，点击「删除并重新编辑」
      await targetCard.getByTestId('post-card-more-menu').click();
      const redraftMenuItem = page.getByTestId('post-card-redraft-action');
      await expect(redraftMenuItem).toBeVisible();
      await redraftMenuItem.click();

      // 确认弹窗展示互动损失警示
      const confirmDialog = page.getByTestId(
        'delete-and-redraft-confirm-dialog',
      );
      await expect(confirmDialog).toBeVisible();
      await expect(confirmDialog).toContainText('确认删除并重新编辑？');
      await expect(confirmDialog).toContainText('点赞、转发、评论与投票记录');

      await page.screenshot({
        path: '/tmp/redraft-confirm-dialog.png',
      });

      // 点击取消：不删除原动态
      await confirmDialog.getByRole('button', { name: '取消' }).click();
      await expect(confirmDialog).toBeHidden();
      expect(
        (await page.request.get(`/api/posts/${originalPostId}`)).status(),
      ).toBe(200);

      // 再次点击「删除并重新编辑」并确认
      await targetCard.getByTestId('post-card-more-menu').click();
      await page.getByTestId('post-card-redraft-action').click();
      await expect(confirmDialog).toBeVisible();

      const deleteRespPromise = page.waitForResponse(
        (res) =>
          res.url().includes(`/api/posts/${originalPostId}`) &&
          res.request().method() === 'DELETE',
      );
      await confirmDialog
        .getByRole('button', { name: '删除并重新编辑' })
        .click();
      expect((await deleteRespPromise).status()).toBe(200);
      await expect(confirmDialog).toBeHidden();

      // 确认原动态已删除，发布弹窗打开并完整回填字段
      expect(
        (await page.request.get(`/api/posts/${originalPostId}`)).status(),
      ).toBe(404);

      const composeDialog = page.getByRole('dialog');
      await expect(composeDialog).toBeVisible({ timeout: 10000 });
      await expect(composeDialog).toContainText('重新编辑动态');

      const textarea = composeDialog.locator('textarea').first();
      await expect(textarea).toHaveValue(originalContent);

      // 验证内容警告已回填
      const cwInput = composeDialog.getByTestId('composer-cw-input');
      await expect(cwInput).toBeVisible();
      await expect(cwInput).toHaveValue(originalCw);

      // 验证配图已回填并保留 Alt 文本
      await expect(
        composeDialog.locator(`img[src="${uploadedImageUrl}"]`),
      ).toBeVisible({ timeout: 10000 });

      // 验证非默认设置摘要（仅提及可评论、禁止引用）
      await expect(
        composeDialog.getByTestId('composer-summary-reply-policy'),
      ).toBeVisible();
      await expect(
        composeDialog.getByTestId('composer-summary-quote-policy'),
      ).toBeVisible();

      await page.screenshot({
        path: '/tmp/redraft-composer-prefilled.png',
      });

      // 打开可见范围设置，将「所有人可见」改为「仅粉丝可见」并修改正文后重新发布
      await composeDialog.getByTestId('composer-summary-reply-policy').click();
      const visibilitySelect = composeDialog.getByTestId(
        'composer-visibility-select',
      );
      await expect(visibilitySelect).toHaveValue('public');
      await visibilitySelect.selectOption('followers');
      await composeDialog
        .getByTestId('composer-publish-settings-close')
        .click();

      const republishedContent = `修改为仅粉丝可见并重新发布 ${uniqueToken} #TypeScript`;
      await textarea.fill(republishedContent);

      const createRespPromise = page.waitForResponse(
        (res) =>
          res.url().endsWith('/api/posts') && res.request().method() === 'POST',
      );
      await composeDialog.getByRole('button', { name: '立即发布' }).click();
      const createResp = await createRespPromise;
      expect(createResp.status()).toBe(201);
      const createdJson = await createResp.json();
      expect(createdJson.post.visibility).toBe('followers');
      expect(createdJson.post.content).toBe(republishedContent);
      expect(createdJson.post.images?.[0]?.url).toBe(uploadedImageUrl);
      expect(createdJson.post.images?.[0]?.alt).toBe(originalAlt);
      expect(createdJson.post.contentWarning).toBe(originalCw);
      expect(createdJson.post.language).toBe('en');

      await expect(composeDialog).toBeHidden();

      // 验证原有未发布草稿未被覆盖，仍保留在 localStorage 草稿列表中
      const savedDraftContents = await page.evaluate((userId) => {
        const raw = window.localStorage.getItem(
          `dev-community:post-drafts:v2:${userId}`,
        );
        if (!raw) return [] as string[];
        const parsed = JSON.parse(raw) as {
          drafts?: Array<{ content?: string }>;
        };
        return (parsed.drafts ?? []).map((d) => d.content ?? '');
      }, user.id);
      expect(savedDraftContents).toContain(existingDraftText);
    });

    test('2. 动态详情页工具栏入口：投票帖删除并重新编辑回填投票选项，修改选项后重新发布成功，且非作者不可见入口', async ({
      page,
      browser,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await loginUser(
        page.request,
        makeEmail('redraft-detail-author'),
        '重编作者B',
      );

      const uniqueToken = `redraft-poll-${Date.now()}`;
      const createRes = await page.request.post('/api/posts', {
        data: {
          content: `详情页投票重编测试 ${uniqueToken}`,
          poll: {
            options: ['方案一', '方案二', '方案三'],
            multiple: true,
            durationSeconds: 259200,
          },
          visibility: 'unlisted',
        },
      });
      expect(createRes.status()).toBe(201);
      const pollPostId = (await createRes.json()).post.id as string;

      // 验证非作者访问详情页不可见「删除并重新编辑」按钮
      const otherContext = await browser.newContext();
      const otherPage = await otherContext.newPage();
      await loginUser(
        otherPage.request,
        makeEmail('redraft-viewer'),
        '围观用户',
      );
      await otherPage.goto(`/posts/${pollPostId}`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(otherPage.getByText(uniqueToken).first()).toBeVisible({
        timeout: 15000,
      });
      await expect(otherPage.getByTestId('redraft-post-button')).toHaveCount(0);
      await otherContext.close();

      // 作者本人进入详情页
      await page.goto(`/posts/${pollPostId}`, {
        waitUntil: 'domcontentloaded',
      });
      const redraftBtn = page.getByTestId('redraft-post-button');
      await expect(redraftBtn).toBeVisible({ timeout: 15000 });
      await page.screenshot({
        path: '/tmp/redraft-detail-toolbar.png',
      });
      await redraftBtn.click();

      const confirmDialog = page.getByTestId(
        'delete-and-redraft-confirm-dialog',
      );
      await expect(confirmDialog).toBeVisible();

      const deleteRespPromise = page.waitForResponse(
        (res) =>
          res.url().includes(`/api/posts/${pollPostId}`) &&
          res.request().method() === 'DELETE',
      );
      await confirmDialog
        .getByRole('button', { name: '删除并重新编辑' })
        .click();
      expect((await deleteRespPromise).status()).toBe(200);
      await expect(confirmDialog).toBeHidden();

      // 详情页应自动关闭，发布器回填完整投票选项、多选与 3 天时长
      const composeDialog = page.getByRole('dialog');
      await expect(composeDialog).toBeVisible({ timeout: 10000 });
      await expect(
        composeDialog.getByTestId('composer-poll-panel'),
      ).toBeVisible({ timeout: 10000 });
      await expect(
        composeDialog.getByTestId('composer-poll-option-0'),
      ).toHaveValue('方案一');
      await expect(
        composeDialog.getByTestId('composer-poll-option-1'),
      ).toHaveValue('方案二');
      await expect(
        composeDialog.getByTestId('composer-poll-option-2'),
      ).toHaveValue('方案三');
      await expect(
        composeDialog.getByTestId('composer-poll-multiple-toggle'),
      ).toBeChecked();
      await expect(
        composeDialog.getByTestId('composer-poll-duration-select'),
      ).toHaveValue('259200');

      // 修改投票选项并重新发布
      await composeDialog
        .getByTestId('composer-poll-option-1')
        .fill('方案二（修订版）');

      const createRespPromise = page.waitForResponse(
        (res) =>
          res.url().endsWith('/api/posts') && res.request().method() === 'POST',
      );
      await composeDialog.getByRole('button', { name: '立即发布' }).click();
      const createResp = await createRespPromise;
      expect(createResp.status()).toBe(201);
      const createdJson = await createResp.json();
      expect(
        createdJson.post.poll?.options.map((o: { label: string }) => o.label),
      ).toEqual(['方案一', '方案二（修订版）', '方案三']);
      expect(createdJson.post.poll?.multiple).toBe(true);
      expect(createdJson.post.visibility).toBe('unlisted');
    });
  });
