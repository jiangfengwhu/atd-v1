import { type APIRequestContext, expect, test } from '@playwright/test';

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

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

test.describe('InlinePostComposerFacade lazy loading & interaction handoff', () => {
  test('1. 登录态访问默认信息流且无草稿时，不请求 PostComposer 与 useMentionAutocomplete 分包，悬停预加载且点击后自动聚焦发帖', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await loginUser(page.request, makeEmail('facade-lazy'), '占位壳测试用户');

    const requestedJsUrls: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('/assets/') && url.endsWith('.js')) {
        requestedJsUrls.push(url);
      }
    });

    await page.goto('/');

    const facade = page.getByTestId('inline-post-composer-facade');
    await expect(facade).toBeVisible({ timeout: 10000 });
    await expect(page.locator('#inline-post-content')).toHaveCount(0);

    // Give network a brief moment to ensure no background fetch of PostComposer happened
    await page.waitForTimeout(400);
    expect(
      requestedJsUrls.some((url) => /\/PostComposer-[^/]+\.js/.test(url)),
    ).toBe(false);
    expect(
      requestedJsUrls.some((url) =>
        /\/useMentionAutocomplete-[^/]+\.js/.test(url),
      ),
    ).toBe(false);

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/facade-before-click.png',
        fullPage: false,
      });
    }

    // Hover facade -> preloads PostComposer chunk while keeping facade rendered
    await facade.hover();
    await expect
      .poll(() =>
        requestedJsUrls.some((url) => /\/PostComposer-[^/]+\.js/.test(url)),
      )
      .toBe(true);
    await expect(facade).toBeVisible();

    // Click facade trigger -> mounts real PostComposer and auto-focuses #inline-post-content
    await page.getByTestId('inline-post-composer-trigger').click();
    const textarea = page.locator('#inline-post-content');
    await expect(textarea).toBeVisible({ timeout: 10000 });
    await expect(textarea).toBeFocused();

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/composer-after-click.png',
        fullPage: false,
      });
    }

    // User can immediately type and publish
    const postText = `占位壳激活后发布测试 ${Date.now()}`;
    await page.keyboard.type(postText);
    await expect(textarea).toHaveValue(postText);
    const form = page.locator('form[data-testid="post-composer-form"]');
    await form.getByRole('button', { name: '发布', exact: true }).click();
    await expect(textarea).toHaveValue('');
    await expect(page.getByText(postText).first()).toBeVisible({
      timeout: 10000,
    });
  });

  test('2. 键盘 Tab 聚焦占位壳触发预加载，按 Enter 激活真实发帖器并聚焦输入框', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await loginUser(page.request, makeEmail('facade-kbd'), '键盘测试用户');

    const requestedJsUrls: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('/assets/') && url.endsWith('.js')) {
        requestedJsUrls.push(url);
      }
    });

    await page.goto('/');
    const trigger = page.getByTestId('inline-post-composer-trigger');
    await expect(trigger).toBeVisible({ timeout: 10000 });

    // Focus via keyboard / programmatic focus triggers preload without swapping DOM yet
    await trigger.focus();
    await expect(trigger).toBeFocused();
    await expect
      .poll(() =>
        requestedJsUrls.some((url) => /\/PostComposer-[^/]+\.js/.test(url)),
      )
      .toBe(true);
    await expect(trigger).toBeVisible();

    // Press Enter to activate real PostComposer
    await page.keyboard.press('Enter');
    const textarea = page.locator('#inline-post-content');
    await expect(textarea).toBeVisible({ timeout: 10000 });
    await expect(textarea).toBeFocused();
  });

  test('3. 存在本地草稿时直接自动激活真实 PostComposer 并展示草稿恢复横幅', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const user = await loginUser(
      page.request,
      makeEmail('facade-draft'),
      '草稿自动恢复用户',
    );

    const draftText = `本地预存草稿自动激活 ${Date.now()}`;
    await page.addInitScript(
      ({ userId, text }) => {
        const key = `dev-community:post-drafts:v2:${userId}`;
        window.localStorage.setItem(
          key,
          JSON.stringify({
            version: 2,
            activeDraftId: 'seed-draft-1',
            drafts: [
              {
                id: 'seed-draft-1',
                content: text,
                dismissedImageUrls: [],
                updatedAt: Date.now(),
              },
            ],
          }),
        );
      },
      { userId: user.id, text: draftText },
    );

    await page.goto('/');
    const textarea = page.locator('#inline-post-content');
    await expect(textarea).toBeVisible({ timeout: 10000 });
    await expect(textarea).toHaveValue(draftText);
    await expect(page.getByTestId('composer-draft-banner')).toBeVisible();
    await expect(page.getByTestId('inline-post-composer-facade')).toHaveCount(
      0,
    );
  });

  test('4. 向占位壳拖拽图片后自动激活真实发帖器并接管上传该图片', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await loginUser(page.request, makeEmail('facade-drop'), '拖拽发图用户');

    await page.goto('/');
    const facade = page.getByTestId('inline-post-composer-facade');
    await expect(facade).toBeVisible({ timeout: 10000 });

    const dataTransfer = await page.evaluateHandle((b64) => {
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const file = new File([bytes], 'drop-test.png', { type: 'image/png' });
      const dt = new DataTransfer();
      dt.items.add(file);
      return dt;
    }, TINY_PNG_BASE64);

    await facade.dispatchEvent('dragenter', { dataTransfer });
    await facade.dispatchEvent('drop', { dataTransfer });

    const textarea = page.locator('#inline-post-content');
    await expect(textarea).toBeVisible({ timeout: 10000 });
    // Image should be handed off to PostComposer and show up in image picker count (1/4)
    await expect(
      page.getByTestId('composer-image-picker-button'),
    ).toContainText('(1/4)', { timeout: 10000 });
  });
});
