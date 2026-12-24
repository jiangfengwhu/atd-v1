import { type APIRequestContext, expect, test } from '@playwright/test';
import { openInlineComposer } from './helpers/composer';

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

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

test.describe('Post 4-tier reply policy UI & enforcement', () => {
  test('creator selects reply policy in composer, feed card shows badge, and restricted viewer sees disabled comment/reply state in detail view', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 860 });

    const visitorCtx = await browser.newContext({
      viewport: { width: 1280, height: 860 },
    });

    try {
      const tag = `Rp${Date.now().toString().slice(-5)}`;
      await loginUser(page.request, makeEmail('rp-author'), `${tag}_Author`);
      await loginUser(
        visitorCtx.request,
        makeEmail('rp-visitor'),
        `${tag}_Visitor`,
      );

      // 1. Author visits feed, selects "仅我关注的人" in PostComposer, and publishes
      await page.goto('/');
      await openInlineComposer(page);
      await expect(page.getByTestId('post-composer-form')).toBeVisible();

      await page.getByTestId('composer-publish-settings-button').click();
      const policySelect = page.getByTestId('composer-reply-policy-select');
      await expect(policySelect).toBeVisible();
      await expect(policySelect).toHaveValue('everyone');

      const postContent = `动态评论权限测试 ${tag}：仅我关注的人可评论`;
      await policySelect.selectOption('following');
      await expect(policySelect).toHaveValue('following');
      await page.keyboard.press('Escape');
      await expect(
        page.getByTestId('composer-summary-reply-policy'),
      ).toContainText('仅作者关注的人可评论');
      await page
        .getByTestId('post-composer-form')
        .locator('textarea')
        .fill(postContent);

      const [createRes] = await Promise.all([
        page.waitForResponse(
          (res) =>
            res.url().includes('/api/posts') &&
            res.request().method() === 'POST',
        ),
        page
          .getByTestId('post-composer-form')
          .getByRole('button', { name: '发布', exact: true })
          .click(),
      ]);
      expect(createRes.status()).toBe(201);
      const createJson = (await createRes.json()) as {
        post: { id: string; replyPolicy: string };
      };
      expect(createJson.post.replyPolicy).toBe('following');
      const postId = createJson.post.id;

      // Reload feed to verify persistence and PostCard badge
      await page.reload();
      const postCard = page.locator('article').filter({ hasText: postContent });
      await expect(postCard).toBeVisible();
      await expect(
        postCard.getByTestId('post-reply-policy-badge'),
      ).toContainText('仅作者关注的人可评论');

      if (shouldCapture) {
        await page.screenshot({
          path: '/tmp/reply-policy-composer-feed.png',
          fullPage: false,
        });
      }

      // 2. Author adds a comment on their own restricted post (author exemption)
      const authorCommentRes = await page.request.post(
        `/api/posts/${postId}/comments`,
        {
          data: { content: '作者补充置顶说明' },
        },
      );
      expect(authorCommentRes.status()).toBe(201);

      // 3. Unfollowed visitor opens post detail page
      const visitorPage = await visitorCtx.newPage();
      visitorPage.on('pageerror', (err) => pageErrors.push(err.message));

      await visitorPage.goto(`/posts/${postId}`);
      await expect(
        visitorPage
          .locator('article p')
          .filter({ hasText: postContent })
          .first(),
      ).toBeVisible();
      await expect(
        visitorPage.getByTestId('detail-reply-policy-badge'),
      ).toContainText('仅作者关注的人可评论');

      // Comment form is replaced by disabled notice
      const disabledNotice = visitorPage.getByTestId('reply-disabled-notice');
      await expect(disabledNotice).toBeVisible();
      await expect(disabledNotice).toContainText('作者仅允许所关注的用户评论');
      await expect(
        visitorPage.getByTestId('comment-mention-textarea'),
      ).toHaveCount(0);

      // Existing comment's reply button is disabled
      const replyBtn = visitorPage
        .getByRole('button', { name: '回复' })
        .first();
      await expect(replyBtn).toBeVisible();
      await expect(replyBtn).toBeDisabled();

      if (shouldCapture) {
        await visitorPage.screenshot({
          path: '/tmp/reply-policy-detail-restricted.png',
          fullPage: false,
        });
      }

      // Direct API call by unfollowed visitor returns 403
      const blockedCommentRes = await visitorCtx.request.post(
        `/api/posts/${postId}/comments`,
        {
          data: { content: '未关注用户直接调用接口尝试评论' },
        },
      );
      expect(blockedCommentRes.status()).toBe(403);
      const blockedJson = (await blockedCommentRes.json()) as { error: string };
      expect(blockedJson.error).toBe('作者仅允许所关注的用户评论');

      expect(pageErrors).toEqual([]);
    } finally {
      await visitorCtx.close();
    }
  });
});
