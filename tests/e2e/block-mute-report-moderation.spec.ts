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

async function loginPageUser(
  page: Page,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const user = await loginApiUser(page.request, email, nickname);
  await page.goto('/', { waitUntil: 'networkidle' });
  return user;
}

test.describe('User safety (block/mute/report) & admin moderation queue', () => {
  test('API lifecycle: auth guards, official protection, block/mute enforcement, multi-surface reports & admin moderation', async ({
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const anon = await playwright.request.newContext({ baseURL: origin });
    const ctxA = await playwright.request.newContext({ baseURL: origin });
    const ctxB = await playwright.request.newContext({ baseURL: origin });
    const ctxC = await playwright.request.newContext({ baseURL: origin });
    const ctxAdmin = await playwright.request.newContext({ baseURL: origin });

    try {
      const userA = await loginApiUser(
        ctxA,
        makeEmail('safety-a'),
        'SafetyUserA',
      );
      const userB = await loginApiUser(
        ctxB,
        makeEmail('safety-b'),
        'SafetyUserB',
      );
      await loginApiUser(ctxC, makeEmail('safety-c'), 'SafetyUserC');

      // 1. Auth guards
      expect((await anon.post(`/api/users/${userB.id}/block`)).status()).toBe(
        401,
      );
      expect((await anon.post(`/api/users/${userB.id}/mute`)).status()).toBe(
        401,
      );
      expect(
        (
          await anon.post('/api/reports', {
            data: {
              targetType: 'user',
              targetId: userB.id,
              reasonCategory: 'spam',
            },
          })
        ).status(),
      ).toBe(401);
      expect((await ctxA.get('/api/admin/reports')).status()).toBe(401);

      // 2. Self-action guards
      expect((await ctxA.post(`/api/users/${userA.id}/block`)).status()).toBe(
        400,
      );
      expect((await ctxA.post(`/api/users/${userA.id}/mute`)).status()).toBe(
        400,
      );
      expect(
        (
          await ctxA.post('/api/reports', {
            data: {
              targetType: 'user',
              targetId: userA.id,
              reasonCategory: 'spam',
            },
          })
        ).status(),
      ).toBe(400);

      // 3. Official account protection: block -> 403, mute -> 200
      const officialBlockRes = await ctxA.post(
        '/api/users/official_feedback/block',
      );
      expect(officialBlockRes.status()).toBe(403);

      const officialMuteRes = await ctxA.post(
        '/api/users/official_feedback/mute',
        { data: { muteNotifications: false } },
      );
      expect(officialMuteRes.status()).toBe(200);
      expect(
        (await ctxA.delete('/api/users/official_feedback/mute')).status(),
      ).toBe(200);

      // 4. Seed mutual follow, posts, comments, and DM between A & B
      expect((await ctxA.post(`/api/users/${userB.id}/follow`)).status()).toBe(
        200,
      );
      expect((await ctxB.post(`/api/users/${userA.id}/follow`)).status()).toBe(
        200,
      );

      const postARes = await ctxA.post('/api/posts', {
        data: { content: `UserA post ${Date.now()}` },
      });
      expect(postARes.status()).toBe(201);
      const postA = (await postARes.json()).post;

      const postBRes = await ctxB.post('/api/posts', {
        data: { content: `UserB spam post ${Date.now()}` },
      });
      expect(postBRes.status()).toBe(201);
      const postB = (await postBRes.json()).post;

      const postCRes = await ctxC.post('/api/posts', {
        data: { content: `UserC shared post ${Date.now()}` },
      });
      expect(postCRes.status()).toBe(201);
      const postC = (await postCRes.json()).post;

      const commentBRes = await ctxB.post(`/api/posts/${postC.id}/comments`, {
        data: { content: 'UserB comment on C post' },
      });
      expect(commentBRes.status()).toBe(201);
      const commentB = (await commentBRes.json()).comment;

      const dmBRes = await ctxB.post(`/api/messages/with/${userA.id}`, {
        data: { content: 'Hello A from B before block' },
      });
      expect(dmBRes.status()).toBe(201);
      const dmB = (await dmBRes.json()).message;

      // Verify followersCount before block
      const profileBBefore = await (
        await ctxA.get(`/api/users/${userB.id}`)
      ).json();
      expect(profileBBefore.user.followersCount).toBe(1);
      expect(profileBBefore.user.isFollowing).toBe(true);

      // Record B's notification count before A blocks B (block must be silent)
      const bNotifBefore = await (await ctxB.get('/api/notifications')).json();
      const bNotifCountBefore = bNotifBefore.notifications.length;

      // 5. User A blocks User B
      const blockRes = await ctxA.post(`/api/users/${userB.id}/block`);
      expect(blockRes.status()).toBe(200);

      // Verify silent block (no new notification to B)
      const bNotifAfter = await (await ctxB.get('/api/notifications')).json();
      expect(bNotifAfter.notifications.length).toBeLessThanOrEqual(
        bNotifCountBefore,
      );

      // Verify mutual follow removed & followersCount decremented accurately
      const profileBAfter = await (
        await ctxA.get(`/api/users/${userB.id}`)
      ).json();
      expect(profileBAfter.user.isBlockedByMe).toBe(true);
      expect(profileBAfter.user.isFollowing).toBe(false);
      expect(profileBAfter.user.followersCount).toBe(0);

      const profileAFromB = await (
        await ctxB.get(`/api/users/${userA.id}`)
      ).json();
      expect(profileAFromB.user.hasBlockedMe).toBe(true);
      expect(profileAFromB.user.isFollowing).toBe(false);
      expect(profileAFromB.user.followersCount).toBe(0);

      // Verify blocked interactions return 403
      expect((await ctxB.post(`/api/users/${userA.id}/follow`)).status()).toBe(
        403,
      );
      expect(
        (
          await ctxB.post(`/api/messages/with/${userA.id}`, {
            data: { content: 'Blocked DM' },
          })
        ).status(),
      ).toBe(403);
      expect(
        (
          await ctxA.post(`/api/messages/with/${userB.id}`, {
            data: { content: 'Cannot DM blocked user' },
          })
        ).status(),
      ).toBe(403);
      expect(
        (
          await ctxB.post(`/api/posts/${postA.id}/comments`, {
            data: { content: 'Blocked comment' },
          })
        ).status(),
      ).toBe(403);
      expect(
        (
          await ctxB.post(`/api/posts/${postC.id}/share-dm`, {
            data: { recipientIds: [userA.id] },
          })
        ).status(),
      ).toBe(403);

      // Verify feed & comments & DM conversations hide blocked user
      const feedA = await (await ctxA.get('/api/posts?limit=50')).json();
      expect(feedA.posts.some((p: { id: string }) => p.id === postB.id)).toBe(
        false,
      );

      const feedB = await (await ctxB.get('/api/posts?limit=50')).json();
      expect(feedB.posts.some((p: { id: string }) => p.id === postA.id)).toBe(
        false,
      );

      const detailCForA = await (
        await ctxA.get(`/api/posts/${postC.id}`)
      ).json();
      expect(
        detailCForA.comments.some((c: { id: string }) => c.id === commentB.id),
      ).toBe(false);

      const convsA = await (
        await ctxA.get('/api/messages/conversations')
      ).json();
      expect(
        convsA.conversations.some(
          (c: { peer: { id: string } }) => c.peer.id === userB.id,
        ),
      ).toBe(false);

      // Verify /api/users/me/blocks lists B
      const myBlocks = await (await ctxA.get('/api/users/me/blocks')).json();
      expect(
        myBlocks.users.some((b: { id: string }) => b.id === userB.id),
      ).toBe(true);

      // 6. Unblock restores visibility & interaction
      expect((await ctxA.delete(`/api/users/${userB.id}/block`)).status()).toBe(
        200,
      );
      const feedAAfterUnblock = await (
        await ctxA.get('/api/posts?limit=50')
      ).json();
      expect(
        feedAAfterUnblock.posts.some((p: { id: string }) => p.id === postB.id),
      ).toBe(true);

      // 7. Mute + muteNotifications lifecycle
      const muteRes = await ctxA.post(`/api/users/${userB.id}/mute`, {
        data: { muteNotifications: true, durationHours: 24 },
      });
      expect(muteRes.status()).toBe(200);

      // Feed hides muted user's post
      const feedAMuted = await (await ctxA.get('/api/posts?limit=50')).json();
      expect(
        feedAMuted.posts.some((p: { id: string }) => p.id === postB.id),
      ).toBe(false);

      // Muted user CAN still follow & DM (soft mute)
      expect((await ctxB.post(`/api/users/${userA.id}/follow`)).status()).toBe(
        200,
      );
      expect(
        (
          await ctxB.post(`/api/messages/with/${userA.id}`, {
            data: { content: 'DM while muted is allowed' },
          })
        ).status(),
      ).toBe(201);

      // Muted user liking A's post should NOT produce a notification for A
      const aNotifBeforeLike = await (
        await ctxA.get('/api/notifications')
      ).json();
      expect((await ctxB.post(`/api/posts/${postA.id}/like`)).status()).toBe(
        200,
      );
      const aNotifAfterLike = await (
        await ctxA.get('/api/notifications')
      ).json();
      expect(aNotifAfterLike.notifications.length).toBe(
        aNotifBeforeLike.notifications.length,
      );

      // Unmute restores feed visibility
      expect((await ctxA.delete(`/api/users/${userB.id}/mute`)).status()).toBe(
        200,
      );
      const feedAUnmuted = await (await ctxA.get('/api/posts?limit=50')).json();
      expect(
        feedAUnmuted.posts.some((p: { id: string }) => p.id === postB.id),
      ).toBe(true);

      // 8. Multi-surface reports (post, comment, user, message) + duplicate idempotency
      const reportPostRes = await ctxA.post('/api/reports', {
        data: {
          targetType: 'post',
          targetId: postB.id,
          reasonCategory: 'spam',
          details: 'Spam link in post',
        },
      });
      expect(reportPostRes.status()).toBe(201);
      const reportPost = (await reportPostRes.json()).report;

      // Duplicate pending report returns 200 with duplicate: true
      const dupReportRes = await ctxA.post('/api/reports', {
        data: {
          targetType: 'post',
          targetId: postB.id,
          reasonCategory: 'spam',
        },
      });
      expect(dupReportRes.status()).toBe(200);
      expect((await dupReportRes.json()).duplicate).toBe(true);

      const reportCommentRes = await ctxA.post('/api/reports', {
        data: {
          targetType: 'comment',
          targetId: commentB.id,
          reasonCategory: 'harassment',
        },
      });
      expect(reportCommentRes.status()).toBe(201);
      const reportComment = (await reportCommentRes.json()).report;

      const reportUserRes = await ctxA.post('/api/reports', {
        data: {
          targetType: 'user',
          targetId: userB.id,
          reasonCategory: 'impersonation',
        },
      });
      expect(reportUserRes.status()).toBe(201);
      const reportUser = (await reportUserRes.json()).report;

      const reportMsgRes = await ctxA.post('/api/reports', {
        data: {
          targetType: 'message',
          targetId: dmB.id,
          reasonCategory: 'harassment',
        },
      });
      expect(reportMsgRes.status()).toBe(201);

      // 9. Admin login & moderation queue actions
      const adminLoginRes = await ctxAdmin.post('/api/admin/login', {
        data: {
          password:
            process.env.ADMIN_INITIAL_PASSWORD ||
            'e2e-test-admin-password-2026',
        },
      });
      expect(adminLoginRes.status()).toBe(200);

      const adminListRes = await ctxAdmin.get(
        '/api/admin/reports?status=pending',
      );
      expect(adminListRes.status()).toBe(200);
      const adminListJson = await adminListRes.json();
      expect(adminListJson.counts.pending).toBeGreaterThanOrEqual(4);

      // Dismiss user report
      const dismissRes = await ctxAdmin.patch(
        `/api/admin/reports/${reportUser.id}`,
        {
          data: { status: 'dismissed', resolutionNote: 'No violation found' },
        },
      );
      expect(dismissRes.status()).toBe(200);
      expect((await dismissRes.json()).report.status).toBe('dismissed');

      // Delete reported post & resolve report -> snapshot must survive
      const deleteResolveRes = await ctxAdmin.patch(
        `/api/admin/reports/${reportPost.id}`,
        {
          data: {
            status: 'resolved',
            resolutionNote: 'Removed spam post',
            deleteTarget: true,
          },
        },
      );
      expect(deleteResolveRes.status()).toBe(200);
      const deleteResolveJson = await deleteResolveRes.json();
      expect(deleteResolveJson.deletedTarget).toBe(true);
      expect(deleteResolveJson.report.status).toBe('resolved');

      // Verify post is actually deleted
      expect((await ctxA.get(`/api/posts/${postB.id}`)).status()).toBe(404);

      // Verify report snapshot survived deletion
      const resolvedReports = await (
        await ctxAdmin.get('/api/admin/reports?status=resolved&targetType=post')
      ).json();
      const preserved = resolvedReports.reports.find(
        (r: { id: string }) => r.id === reportPost.id,
      );
      expect(preserved).toBeTruthy();
      expect(preserved.targetExists).toBe(false);
      expect(preserved.snapshot?.content).toContain('UserB spam post');

      // Delete reported comment & resolve
      const deleteCommentRes = await ctxAdmin.patch(
        `/api/admin/reports/${reportComment.id}`,
        {
          data: {
            status: 'resolved',
            resolutionNote: 'Removed comment',
            deleteTarget: true,
          },
        },
      );
      expect(deleteCommentRes.status()).toBe(200);
      expect((await deleteCommentRes.json()).deletedTarget).toBe(true);
    } finally {
      await anon.dispose();
      await ctxA.dispose();
      await ctxB.dispose();
      await ctxC.dispose();
      await ctxAdmin.dispose();
    }
  });

  test('UI flow & screenshots: post safety menu, report dialog, blocked profile, safety lists, and admin moderation queue', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const ctxB = await playwright.request.newContext({ baseURL: origin });

    try {
      const userB = await loginApiUser(
        ctxB,
        makeEmail('ui-safety-b'),
        'TestAuthorB',
      );
      const uniqueText = `这是一条用于测试安全举报与拉黑流程的动态 ${Date.now()}`;
      const postRes = await ctxB.post('/api/posts', {
        data: { content: uniqueText },
      });
      expect(postRes.status()).toBe(201);
      const postB = (await postRes.json()).post;

      await page.setViewportSize({ width: 1280, height: 860 });
      await loginPageUser(page, makeEmail('ui-safety-a'), 'TestViewerA');

      // Wait for User B's post to appear in feed
      const postCard = page.locator('article', { hasText: uniqueText }).first();
      await expect(postCard).toBeVisible();

      // Open safety menu on post card
      const safetyMenuTrigger = postCard.locator(
        `[data-testid="post-more-menu-${postB.id}"]`,
      );
      await safetyMenuTrigger.click();
      await expect(
        page.locator('[data-testid="safety-menu-report"]'),
      ).toBeVisible();
      await page.screenshot({ path: '/tmp/safety-post-menu.png' });

      // Click Report inside menu
      await page.locator('[data-testid="safety-menu-report"]').click();
      const reportDialog = page.locator('[data-testid="report-dialog"]');
      await expect(reportDialog).toBeVisible();

      await reportDialog.locator('textarea').fill('疑似刷屏广告，请管理员审核');
      await page.screenshot({ path: '/tmp/safety-report-dialog.png' });

      await page.locator('[data-testid="report-submit-btn"]').click();
      await expect(
        page.locator('[data-testid="report-quick-block-btn"]'),
      ).toBeVisible();

      // Quick block directly from ReportDialog
      await page.locator('[data-testid="report-quick-block-btn"]').click();
      await expect(postCard).toBeHidden();

      // Close ReportDialog
      await reportDialog.getByRole('button', { name: '完成' }).click();

      // Visit User B's profile to verify blocked state UI
      await page.goto(`/users/${userB.id}`, { waitUntil: 'networkidle' });
      await expect(page.getByText('你已拉黑该用户')).toBeVisible();
      await page.screenshot({ path: '/tmp/safety-profile-blocked.png' });

      // Visit own profile -> open SafetyListsDialog -> verify blocked user is listed
      await page.goto('/profile', { waitUntil: 'networkidle' });
      await page.locator('[data-testid="profile-more-actions-btn"]').click();
      await page.locator('[data-testid="profile-safety-lists-btn"]').click();
      const safetyDialog = page.locator('[data-testid="safety-lists-dialog"]');
      await expect(safetyDialog).toBeVisible();
      await expect(safetyDialog).toContainText('TestAuthorB');

      // Unblock from SafetyListsDialog (with ConfirmDialog)
      await safetyDialog.getByRole('button', { name: '解除拉黑' }).click();
      const confirmDialog = page.locator(
        '[data-testid="safety-confirm-dialog"]',
      );
      await expect(confirmDialog).toBeVisible();
      await confirmDialog.getByRole('button', { name: '确认解除拉黑' }).click();
      await expect(confirmDialog).toBeHidden();
      await expect(safetyDialog).not.toContainText('TestAuthorB');

      // Visit /admin -> login -> verify reports moderation queue
      await page.goto('/admin', { waitUntil: 'networkidle' });
      await page
        .locator('#admin-password')
        .fill(
          process.env.ADMIN_INITIAL_PASSWORD || 'e2e-test-admin-password-2026',
        );
      await page.getByRole('button', { name: '进入后台' }).click();

      const reportsSection = page.locator(
        '[data-testid="admin-reports-section"]',
      );
      await expect(reportsSection).toBeVisible();
      await expect(reportsSection).toContainText(uniqueText);
      await reportsSection.scrollIntoViewIfNeeded();
      await page.screenshot({ path: '/tmp/safety-admin-reports.png' });
    } finally {
      await ctxB.dispose();
    }
  });
});
