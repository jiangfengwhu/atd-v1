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
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

test.describe('Profile & activity query plan and UNION replies regression suite', () => {
  test('GET /api/users/:id and /activity return exact counts, order, and self-reply deduplication', async ({
    browser,
  }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    try {
      const userA = await loginUser(
        ctxA.request,
        makeEmail('idx-a'),
        'IndexUserA',
      );
      const userB = await loginUser(
        ctxB.request,
        makeEmail('idx-b'),
        'IndexUserB',
      );

      // User A creates a post
      const postRes = await ctxA.request.post('/api/posts', {
        data: { content: 'Indexed profile activity test post' },
      });
      expect(postRes.status()).toBe(201);
      const { post } = await postRes.json();

      // User B likes User A's post
      const likeRes = await ctxB.request.post(`/api/posts/${post.id}/like`);
      expect(likeRes.status()).toBe(200);

      // User A comments on their own post
      const commentRes = await ctxA.request.post(
        `/api/posts/${post.id}/comments`,
        {
          data: { content: 'Top-level comment by A' },
        },
      );
      expect(commentRes.status()).toBe(201);
      const { comment } = await commentRes.json();

      // User A replies to their own comment (self-reply matching multiple UNION branches)
      const selfReplyRes = await ctxA.request.post(
        `/api/posts/${post.id}/comments/${comment.id}/replies`,
        { data: { content: 'Self reply by A', replyToUserId: userA.id } },
      );
      expect(selfReplyRes.status()).toBe(201);

      // User B replies to User A's comment
      const bReplyRes = await ctxB.request.post(
        `/api/posts/${post.id}/comments/${comment.id}/replies`,
        { data: { content: 'Reply from B to A', replyToUserId: userA.id } },
      );
      expect(bReplyRes.status()).toBe(201);

      // Verify GET /api/users/:id counts for User A
      const profileRes = await ctxA.request.get(`/api/users/${userA.id}`);
      expect(profileRes.status()).toBe(200);
      const profileJson = await profileRes.json();
      expect(profileJson.user.postsCount).toBe(1);
      expect(profileJson.user.commentsCount).toBe(1);
      expect(profileJson.user.repliesCount).toBe(2);

      // Verify GET /api/users/:id/activity?tab=replies deduplication & direction
      const repliesRes = await ctxA.request.get(
        `/api/users/${userA.id}/activity?tab=replies`,
      );
      expect(repliesRes.status()).toBe(200);
      const repliesJson = await repliesRes.json();
      expect(repliesJson.total).toBe(2);
      expect(repliesJson.items).toHaveLength(2);
      expect(repliesJson.items[0].content).toBe('Reply from B to A');
      expect(repliesJson.items[0].direction).toBe('received');
      expect(repliesJson.items[1].content).toBe('Self reply by A');
      expect(repliesJson.items[1].direction).toBe('sent');

      // Verify User B likes tab
      const likesRes = await ctxB.request.get(
        `/api/users/${userB.id}/activity?tab=likes`,
      );
      expect(likesRes.status()).toBe(200);
      const likesJson = await likesRes.json();
      expect(likesJson.total).toBe(1);
      expect(likesJson.items[0].id).toBe(post.id);
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });

  test('switching to another user profile from likes tab sends only 1 activity request with tab=posts', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const suffix = Math.random().toString(36).slice(2, 6);
    const userANick = `切人源用户${suffix}`;
    const userBNick = `切人目标用户${suffix}`;
    const postMarker = `切人标签竞态验证帖-${Date.now()}-${suffix}`;

    let userBId = '';
    const ctxB = await browser.newContext();
    try {
      const userB = await loginUser(
        ctxB.request,
        makeEmail('tab-race-b'),
        userBNick,
      );
      userBId = userB.id;
      const createRes = await ctxB.request.post('/api/posts', {
        data: {
          content: `${postMarker} 验证从 likes 标签跳转作者主页无竞态请求`,
        },
      });
      expect(createRes.status()).toBe(201);
      const { post } = await createRes.json();

      await loginUser(page.request, makeEmail('tab-race-a'), userANick);
      const likeRes = await page.request.post(`/api/posts/${post.id}/like`);
      expect(likeRes.status()).toBe(200);
    } finally {
      await ctxB.close();
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/profile');
    await expect(page.getByRole('heading', { name: userANick })).toBeVisible({
      timeout: 10000,
    });

    // Switch to likes tab and wait for User B's liked post card
    await page.getByRole('tab', { name: /点赞/ }).click();
    const likedCard = page
      .locator('main article:visible')
      .filter({ hasText: postMarker })
      .first();
    await expect(likedCard).toBeVisible({ timeout: 10000 });

    // Record all activity requests for User B after clicking their author link
    const userBActivityTabs: string[] = [];
    const encodedUserBId = encodeURIComponent(userBId);
    page.on('request', (req) => {
      if (req.method() !== 'GET') return;
      const url = new URL(req.url());
      if (url.pathname === `/api/users/${encodedUserBId}/activity`) {
        userBActivityTabs.push(url.searchParams.get('tab') ?? '');
      }
    });

    // Click User B's author button/link inside the liked post card
    await likedCard.getByText(userBNick, { exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`/users/${encodedUserBId}$`));
    await expect(page.getByRole('heading', { name: userBNick })).toBeVisible({
      timeout: 10000,
    });
    await expect(
      page
        .locator('main article:visible')
        .filter({ hasText: postMarker })
        .first(),
    ).toBeVisible({ timeout: 10000 });

    // Give any stray effect a moment to fire if there were a race
    await page.waitForTimeout(300);

    // Must have sent exactly 1 activity request with tab=posts and 0 with tab=likes
    expect(userBActivityTabs).toEqual(['posts']);
    expect(pageErrors).toEqual([]);
  });
});
