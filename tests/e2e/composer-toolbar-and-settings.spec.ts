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
  const sendJson = (await sendRes.json()) as { devCode?: string };
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = (await verifyRes.json()) as {
    ok: boolean;
    user: { id: string; email: string; nickname: string };
  };
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

test.describe('PostComposer toolbar refactor, publish settings popover, and thread/schedule mutual exclusion', () => {
  test('375px mobile toolbar stays single-row without wrapping and static hint is removed', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await loginUser(page.request, makeEmail('toolbar-mobile'), '移动端创作者');
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await openInlineComposer(page);

    const form = page.getByTestId('post-composer-form').first();
    await expect(form).toBeVisible();

    // Static plain-text hint above toolbar is removed
    await expect(form).not.toContainText('粘贴外链自动识别 · #话题');

    const toolbar = form.getByTestId('composer-primary-toolbar');
    await expect(toolbar).toBeVisible();

    // Verify all primary toolbar buttons sit on the same single horizontal row
    const metrics = await toolbar.evaluate((el) => {
      const buttons = Array.from(el.querySelectorAll('button'));
      const rects = buttons.map((b) => {
        const r = b.getBoundingClientRect();
        return {
          testId: b.getAttribute('data-testid') || b.type,
          top: Math.round(r.top),
          bottom: Math.round(r.bottom),
          left: Math.round(r.left),
          right: Math.round(r.right),
        };
      });
      const overflow =
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth;
      return { rects, overflow };
    });

    expect(metrics.rects.length).toBeGreaterThanOrEqual(6);
    const minTop = Math.min(...metrics.rects.map((r) => r.top));
    const maxTop = Math.max(...metrics.rects.map((r) => r.top));
    expect(maxTop - minTop).toBeLessThanOrEqual(4);
    expect(metrics.overflow).toBeLessThanOrEqual(2);

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/composer-mobile-375.png',
        fullPage: false,
      });
    }

    // Open publish settings bottom sheet on mobile and verify no horizontal overflow
    await form.getByTestId('composer-publish-settings-button').click();
    const popover = form.getByTestId('composer-publish-settings-popover');
    await expect(popover).toBeVisible();

    const sheetBox = await popover.boundingBox();
    expect(sheetBox).not.toBeNull();
    if (sheetBox) {
      expect(sheetBox.x).toBeGreaterThanOrEqual(0);
      expect(sheetBox.x + sheetBox.width).toBeLessThanOrEqual(376);
    }

    // Escape closes the popover and returns focus to trigger
    await page.keyboard.press('Escape');
    await expect(popover).toBeHidden();
    await expect(
      form.getByTestId('composer-publish-settings-button'),
    ).toBeFocused();

    expect(pageErrors).toEqual([]);
  });

  test('publish settings popover aggregates visibility, replyPolicy, quotePolicy, schedule and echoes non-default summary', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await loginUser(page.request, makeEmail('settings-pop'), '设置体验官');
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/');
    await openInlineComposer(page);

    const form = page.getByTestId('post-composer-form').first();
    await expect(form).toBeVisible();

    // Initially no active settings summary
    await expect(
      form.getByTestId('composer-active-settings-summary'),
    ).toHaveCount(0);

    // Open publish settings popover
    const settingsBtn = form.getByTestId('composer-publish-settings-button');
    await settingsBtn.click();
    const popover = form.getByTestId('composer-publish-settings-popover');
    await expect(popover).toBeVisible();

    // Configure non-default visibility, replyPolicy, quotePolicy, and schedule
    await popover
      .getByTestId('composer-visibility-select')
      .selectOption('followers');
    await popover
      .getByTestId('composer-reply-policy-select')
      .selectOption('following');
    await popover
      .getByTestId('composer-quote-policy-select')
      .selectOption('followers');
    await popover.getByTestId('composer-schedule-toggle-button').click();
    await expect(popover.getByTestId('composer-schedule-panel')).toBeVisible();

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/composer-settings-popover-desktop.png',
        fullPage: false,
      });
    }

    // Close via Escape -> focus returns to trigger, summary chips echo all 4 settings
    await page.keyboard.press('Escape');
    await expect(popover).toBeHidden();
    await expect(settingsBtn).toBeFocused();

    await expect(
      form.getByTestId('composer-publish-settings-count'),
    ).toHaveText('4');

    const summary = form.getByTestId('composer-active-settings-summary');
    await expect(summary).toBeVisible();
    await expect(
      summary.getByTestId('composer-summary-visibility'),
    ).toContainText('仅关注者');
    await expect(
      summary.getByTestId('composer-summary-reply-policy'),
    ).toContainText('仅作者关注的人可评论');
    await expect(
      summary.getByTestId('composer-summary-quote-policy'),
    ).toContainText('仅关注者可引用');
    await expect(
      summary.getByTestId('composer-summary-schedule'),
    ).toContainText('定时：');

    // Verify Escape inside ComposeDialog closes settings popover first without closing ComposeDialog
    await page
      .getByRole('button', { name: /发布动态/ })
      .first()
      .click();
    const dialog = page.getByRole('dialog').first();
    await expect(dialog).toBeVisible();
    await dialog.getByTestId('composer-publish-settings-button').click();
    const dialogPopover = dialog.getByTestId(
      'composer-publish-settings-popover',
    );
    await expect(dialogPopover).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialogPopover).toBeHidden();
    await expect(dialog).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('switching to thread mode while scheduled shows explicit cancellation notice with one-click recovery, and reverse action shows error', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await loginUser(page.request, makeEmail('thread-sched'), '串联定时用户');
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/');
    await openInlineComposer(page);

    const form = page.getByTestId('post-composer-form').first();
    await expect(form).toBeVisible();

    await form.locator('textarea').first().fill('准备预约发布的动态内容');

    // Enable schedule via publish settings popover
    await form.getByTestId('composer-publish-settings-button').click();
    await form.getByTestId('composer-schedule-toggle-button').click();
    await expect(form.getByTestId('composer-schedule-panel')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(form.getByTestId('composer-summary-schedule')).toBeVisible();

    // Click "添加下一条串联" -> explicit notice appears instead of silent clearing
    await form.getByTestId('composer-add-thread-post-button').click();
    const notice = form.getByTestId('composer-thread-schedule-notice');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(
      '串联动态暂不支持定时发布，已自动取消定时',
    );
    await expect(form.getByTestId('composer-summary-schedule')).toHaveCount(0);

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/composer-thread-schedule-notice.png',
        fullPage: false,
      });
    }

    // Reverse direction: trying to enable schedule in thread mode displays explicit error
    await form.getByTestId('composer-publish-settings-button').click();
    await form.getByTestId('composer-schedule-toggle-button').click();
    await expect(form).toContainText(
      '串联动态暂不支持定时发布，请切回单条动态后再预约',
    );
    await page.keyboard.press('Escape');

    // One-click recovery restores single-post mode and schedule
    await form.getByTestId('composer-restore-schedule-button').click();
    await expect(notice).toBeHidden();
    await expect(form.getByTestId('composer-summary-schedule')).toBeVisible();
    await expect(form.locator('textarea').first()).toHaveValue(
      '准备预约发布的动态内容',
    );

    expect(pageErrors).toEqual([]);
  });

  test('PostComposer supports #hashtag keyboard autocomplete and mid-text Emoji insertion with focus restoration', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await loginUser(page.request, makeEmail('hashtag-emoji'), '话题表情创作者');

    // Verify real discover topics endpoint responds 200 with limit=12
    const realTopicsRes = await page.request.get(
      '/api/discover/topics?limit=12',
    );
    expect(realTopicsRes.status()).toBe(200);

    // Provide deterministic topics for autocomplete assertions independent of Worker edge cache TTL
    await page.route('**/api/discover/topics*', async (route) => {
      const url = route.request().url();
      if (url.includes('/directory')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            topics: [
              {
                tag: '前端工程化',
                postsCount: 42,
                heatScore: 320,
                isFollowing: true,
              },
              {
                tag: '前端架构',
                postsCount: 18,
                heatScore: 140,
                isFollowing: false,
              },
              {
                tag: '开源社区',
                postsCount: 35,
                heatScore: 260,
                isFollowing: false,
              },
            ],
            pagination: {
              page: 1,
              limit: 50,
              total: 3,
              totalPages: 1,
              hasPrev: false,
              hasNext: false,
            },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          topics: [
            {
              tag: '前端工程化',
              postsCount: 42,
              heatScore: 320,
              isFollowing: true,
            },
            {
              tag: '开源社区',
              postsCount: 35,
              heatScore: 260,
              isFollowing: false,
            },
          ],
        }),
      });
    });

    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/');
    await openInlineComposer(page);

    const form = page.getByTestId('post-composer-form').first();
    await expect(form).toBeVisible();
    const textarea = form.locator('textarea').first();

    // 1. Typing # opens hashtag autocomplete popover
    await textarea.click();
    await textarea.pressSequentially('聊聊 #前端');
    const hashtagPopover = form.getByTestId('hashtag-popover');
    await expect(hashtagPopover).toBeVisible();
    await expect(
      hashtagPopover.getByTestId('hashtag-option-前端工程化'),
    ).toBeVisible();

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/composer-hashtag-autocomplete.png',
        fullPage: false,
      });
    }

    // Keyboard Enter inserts #前端工程化 + trailing space and keeps focus
    await page.keyboard.press('Enter');
    await expect(hashtagPopover).toBeHidden();
    await expect(textarea).toHaveValue('聊聊 #前端工程化 ');
    await expect(textarea).toBeFocused();

    // 2. Typing @ opens mention popover and keeps hashtag popover closed (mutual exclusion)
    await textarea.pressSequentially('@');
    await expect(form.getByTestId('mention-popover')).toBeVisible();
    await expect(hashtagPopover).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(form.getByTestId('mention-popover')).toBeHidden();

    // 3. Mid-text Emoji insertion preserves caret and focus
    await textarea.fill('你好世界');
    await textarea.evaluate((el: HTMLTextAreaElement) => {
      el.focus();
      el.setSelectionRange(2, 2);
    });

    await form.getByTestId('composer-emoji-button').click();
    const emojiPopover = form.getByTestId('composer-emoji-popover');
    await expect(emojiPopover).toBeVisible();

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/composer-emoji-picker.png',
        fullPage: false,
      });
    }

    await emojiPopover.getByTestId('composer-emoji-item-😀').click();
    await expect(emojiPopover).toBeHidden();
    await expect(textarea).toHaveValue('你好😀世界');
    await expect(textarea).toBeFocused();

    // Typing immediately after Emoji insertion continues right after the emoji
    await page.keyboard.type('!');
    await expect(textarea).toHaveValue('你好😀!世界');

    expect(pageErrors).toEqual([]);
  });

  test('CommentComposer and InlineReplyComposer support #hashtag autocomplete and Emoji picker insertion', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await loginUser(
      page.request,
      makeEmail('reply-hashtag-emoji'),
      '回复体验官',
    );

    const createPostRes = await page.request.post('/api/posts', {
      data: {
        content: '测试评论区话题补全与表情插入 #社区共建',
      },
    });
    expect(createPostRes.status()).toBe(201);
    const createdPost = (await createPostRes.json()) as {
      post: { id: string };
    };

    await page.route('**/api/discover/topics*', async (route) => {
      const url = route.request().url();
      if (url.includes('/directory')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            topics: [
              {
                tag: '社区共建',
                postsCount: 28,
                heatScore: 210,
                isFollowing: true,
              },
            ],
            pagination: {
              page: 1,
              limit: 50,
              total: 1,
              totalPages: 1,
              hasPrev: false,
              hasNext: false,
            },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          topics: [
            {
              tag: '社区共建',
              postsCount: 28,
              heatScore: 210,
              isFollowing: true,
            },
          ],
        }),
      });
    });

    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto(`/posts/${createdPost.post.id}`);

    const commentTextarea = page.getByTestId('comment-mention-textarea');
    await expect(commentTextarea).toBeVisible();

    // Hashtag autocomplete in CommentComposer
    await commentTextarea.click();
    await commentTextarea.pressSequentially('支持 #社区');
    const commentHashtagPopover = page.getByTestId('hashtag-popover').first();
    await expect(commentHashtagPopover).toBeVisible();
    await expect(
      commentHashtagPopover.getByTestId('hashtag-option-社区共建'),
    ).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(commentHashtagPopover).toBeHidden();
    await expect(commentTextarea).toHaveValue('支持 #社区共建 ');

    // Mid-text Emoji insertion in CommentComposer
    await commentTextarea.evaluate((el: HTMLTextAreaElement) => {
      el.focus();
      el.setSelectionRange(2, 2);
    });
    await page.getByTestId('comment-emoji-button').click();
    const commentEmojiPopover = page.getByTestId('comment-emoji-popover');
    await expect(commentEmojiPopover).toBeVisible();
    await commentEmojiPopover.getByTestId('comment-emoji-item-👍').click();
    await expect(commentEmojiPopover).toBeHidden();
    await expect(commentTextarea).toHaveValue('支持👍 #社区共建 ');
    await expect(commentTextarea).toBeFocused();

    // Submit comment so we can test InlineReplyComposer
    await page
      .locator('form')
      .filter({ has: commentTextarea })
      .getByRole('button', { name: '发送' })
      .click();
    await expect(commentTextarea).toHaveValue('');

    // Open InlineReplyComposer on the newly created comment
    await page.getByRole('button', { name: /^回复/ }).first().click();
    const replyTextarea = page.getByTestId('reply-mention-textarea');
    await expect(replyTextarea).toBeVisible();

    await replyTextarea.fill('收到啦');
    await replyTextarea.evaluate((el: HTMLTextAreaElement) => {
      el.focus();
      el.setSelectionRange(2, 2);
    });
    await page.getByTestId('reply-emoji-button').click();
    const replyEmojiPopover = page.getByTestId('reply-emoji-popover');
    await expect(replyEmojiPopover).toBeVisible();
    await replyEmojiPopover.getByTestId('reply-emoji-item-🎉').click();
    await expect(replyEmojiPopover).toBeHidden();
    await expect(replyTextarea).toHaveValue('收到🎉啦');
    await expect(replyTextarea).toBeFocused();

    expect(pageErrors).toEqual([]);
  });
});
