import { type APIRequestContext, expect, test } from '@playwright/test';

const ADMIN_TEST_PASSWORD =
  process.env.ADMIN_INITIAL_PASSWORD || 'e2e-test-admin-password-2026';

function makeEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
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
  const { devCode } = (await sendRes.json()) as { devCode?: string };
  expect(devCode).toBeTruthy();

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const data = (await verifyRes.json()) as {
    user: { id: string; email: string; nickname: string };
  };
  return data.user;
}

test.describe('Admin Moderation List Reports, Local Trends Refresh & Active Ticket Badge', () => {
  test.describe.configure({ mode: 'serial' });

  test('1. 治理名单举报筛选、可读快照渲染、详情外链与删除名单并结案闭环', async ({
    page,
    browser,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const ownerCtx = await browser.newContext();
    const reporterCtx = await browser.newContext();
    const tag = `ml_rep_${Date.now()}`;

    try {
      await loginUser(
        ownerCtx.request,
        makeEmail('ml-owner'),
        `名单创建者_${tag.slice(-4)}`,
      );
      await loginUser(
        reporterCtx.request,
        makeEmail('ml-reporter'),
        `名单举报人_${tag.slice(-4)}`,
      );

      // 1) 创建仍在存续中的违规治理名单并举报
      const activeListRes = await ownerCtx.request.post(
        '/api/moderation-lists',
        {
          data: {
            name: `违规营销名单_${tag}`,
            description: '批量拉黑正常社区讨论用户的恶意共享名单',
            recommendedMode: 'block',
          },
        },
      );
      expect(activeListRes.status()).toBe(201);
      const activeListId = (await activeListRes.json()).list.id as string;

      const activeReportRes = await reporterCtx.request.post('/api/reports', {
        data: {
          targetType: 'moderation_list',
          targetId: activeListId,
          reasonCategory: 'harassment',
          details: '恶意挂人治理名单',
        },
      });
      expect(activeReportRes.status()).toBe(201);
      const activeReportId = (await activeReportRes.json()).report.id as string;

      // 2) 创建另一个治理名单、举报后先由创建者删除，以验证 targetExists === false 展示
      const deletedListRes = await ownerCtx.request.post(
        '/api/moderation-lists',
        {
          data: {
            name: `已删除测试名单_${tag}`,
            description: '创建后将被删除以验证快照保留与按钮隐藏',
            recommendedMode: 'mute',
          },
        },
      );
      expect(deletedListRes.status()).toBe(201);
      const deletedListId = (await deletedListRes.json()).list.id as string;

      const deletedReportRes = await reporterCtx.request.post('/api/reports', {
        data: {
          targetType: 'moderation_list',
          targetId: deletedListId,
          reasonCategory: 'spam',
          details: '已删除名单举报',
        },
      });
      expect(deletedReportRes.status()).toBe(201);
      const deletedReportId = (await deletedReportRes.json()).report
        .id as string;

      const delOwnerListRes = await ownerCtx.request.delete(
        `/api/moderation-lists/${encodeURIComponent(deletedListId)}`,
      );
      expect(delOwnerListRes.status()).toBe(200);

      // 3) 管理员登录后台
      const loginRes = await page.request.post('/api/admin/login', {
        data: { password: ADMIN_TEST_PASSWORD },
      });
      expect(loginRes.status()).toBe(200);

      const reportQueryUrls: string[] = [];
      page.on('request', (req) => {
        if (
          req.method() === 'GET' &&
          req.url().includes('/api/admin/reports')
        ) {
          reportQueryUrls.push(req.url());
        }
      });

      await page.goto('/admin');
      await expect(page.getByTestId('admin-reports-section')).toBeVisible({
        timeout: 10000,
      });

      // 点击「治理名单」筛选按钮，验证发送 targetType=moderation_list
      const filterBtn = page.getByTestId('report-type-filter-moderation_list');
      await expect(filterBtn).toBeVisible();
      await expect(filterBtn).toHaveText('治理名单');

      const [filterResp] = await Promise.all([
        page.waitForResponse(
          (res) =>
            res.request().method() === 'GET' &&
            res.url().includes('/api/admin/reports') &&
            res.url().includes('targetType=moderation_list'),
        ),
        filterBtn.click(),
      ]);
      expect(filterResp.status()).toBe(200);
      expect(
        reportQueryUrls.some((url) =>
          url.includes('targetType=moderation_list'),
        ),
      ).toBe(true);

      // 4) 验证存续治理名单举报卡片
      const activeCard = page.getByTestId(
        `admin-report-card-${activeReportId}`,
      );
      await expect(activeCard).toBeVisible();
      await expect(activeCard).toContainText('治理名单');
      await expect(activeCard).not.toContainText('私信');

      const activeSnapshot = page.getByTestId(
        `report-snapshot-content-${activeReportId}`,
      );
      await expect(activeSnapshot).toContainText(
        `治理名单：违规营销名单_${tag}`,
      );
      await expect(activeSnapshot).toContainText('推荐模式：拉黑');
      await expect(activeSnapshot).toContainText(
        '简介：批量拉黑正常社区讨论用户的恶意共享名单',
      );
      await expect(activeSnapshot).not.toContainText('"listId"');

      const listLink = page.getByTestId(
        `report-moderation-list-link-${activeReportId}`,
      );
      await expect(listLink).toBeVisible();
      await expect(listLink).toHaveText('查看治理名单');
      await expect(listLink).toHaveAttribute(
        'href',
        `/moderation-lists/${encodeURIComponent(activeListId)}`,
      );

      const deleteResolveBtn = page.getByTestId(
        `report-delete-resolve-btn-${activeReportId}`,
      );
      await expect(deleteResolveBtn).toBeVisible();
      await expect(deleteResolveBtn).toHaveText('删除名单并结案');

      // 5) 验证已删除治理名单举报卡片（targetExists === false）
      const deletedCard = page.getByTestId(
        `admin-report-card-${deletedReportId}`,
      );
      await expect(deletedCard).toBeVisible();
      await expect(deletedCard).toContainText('治理名单');
      await expect(deletedCard).toContainText('原内容已删除');
      await expect(
        page.getByTestId(`report-snapshot-content-${deletedReportId}`),
      ).toContainText('推荐模式：屏蔽');
      await expect(
        page.getByTestId(`report-moderation-list-link-${deletedReportId}`),
      ).toHaveCount(0);
      await expect(
        page.getByTestId(`report-delete-resolve-btn-${deletedReportId}`),
      ).toHaveCount(0);

      await page.screenshot({
        path: '/tmp/admin-moderation-list-reports.png',
        animations: 'disabled',
      });

      // 6) 点击「删除名单并结案」，验证弹窗文案与后端级联删除结案
      await deleteResolveBtn.click();
      const confirmDialog = page.getByTestId(
        'admin-delete-report-target-confirm-dialog',
      );
      await expect(confirmDialog).toBeVisible();
      await expect(confirmDialog).toContainText(
        '确认删除被举报治理名单并结案？',
      );

      await page.screenshot({
        path: '/tmp/admin-moderation-list-delete-dialog.png',
        animations: 'disabled',
      });

      let patchBody: Record<string, unknown> | null = null;
      const [patchResp] = await Promise.all([
        page.waitForResponse((res) => {
          if (
            res.request().method() === 'PATCH' &&
            res.url().includes(`/api/admin/reports/${activeReportId}`)
          ) {
            patchBody = res.request().postDataJSON() as Record<string, unknown>;
            return true;
          }
          return false;
        }),
        confirmDialog.getByRole('button', { name: '确认删除并结案' }).click(),
      ]);
      expect(patchResp.status()).toBe(200);
      expect(patchBody).toMatchObject({
        status: 'resolved',
        deleteTarget: true,
      });

      // 待处理队列中该举报已移出
      await expect(activeCard).toHaveCount(0);

      // 切换到已处理，确认状态已更新且目标已标记为原内容已删除
      await page.getByTestId('report-status-filter-resolved').click();
      const resolvedCard = page.getByTestId(
        `admin-report-card-${activeReportId}`,
      );
      await expect(resolvedCard).toBeVisible();
      await expect(resolvedCard).toContainText('原内容已删除');
      await expect(
        page.getByTestId(`report-moderation-list-link-${activeReportId}`),
      ).toHaveCount(0);
      await expect(
        page.getByTestId(`report-delete-resolve-btn-${activeReportId}`),
      ).toHaveCount(0);

      // 后端治理名单确实已级联删除
      const checkListRes = await reporterCtx.request.get(
        `/api/moderation-lists/${encodeURIComponent(activeListId)}`,
      );
      expect(checkListRes.status()).toBe(404);
    } finally {
      await ownerCtx.close();
      await reporterCtx.close();
    }
  });

  test('2. 手动热搜同步仅执行局部无损刷新，保留未保存设置草稿、举报筛选与帖子搜索上下文', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const loginRes = await page.request.post('/api/admin/login', {
      data: { password: ADMIN_TEST_PASSWORD },
    });
    expect(loginRes.status()).toBe(200);

    let syncCallCount = 0;
    await page.route('**/api/admin/trends/sync', async (route) => {
      syncCallCount += 1;
      const body = route.request().postDataJSON() as {
        publishTemplates?: boolean;
        geo?: string;
      };
      const publishedCount = body?.publishTemplates ? 2 : 0;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          run: {
            id: `mock-run-${syncCallCount}`,
            triggerSource: 'manual',
            geo: body?.geo ?? 'US',
            status: 'success',
            fetchedCount: 12,
            matchedCount: 4,
            publishedCount,
            updatedCount: 4,
            errorMessage: '',
            startedAt: new Date().toISOString(),
            finishedAt: new Date().toISOString(),
          },
          publishedPostIds: publishedCount > 0 ? ['post-a', 'post-b'] : [],
        }),
      });
    });

    await page.goto('/admin');
    await expect(page.getByTestId('admin-reports-section')).toBeVisible({
      timeout: 10000,
    });

    // 1) 在举报队列切换到非默认筛选（resolved + moderation_list）
    await page.getByTestId('report-status-filter-resolved').click();
    await page.getByTestId('report-type-filter-moderation_list').click();

    // 2) 在内容管理设置搜索词
    await page.getByTestId('admin-tab-posts').click();
    await expect(page.getByTestId('admin-posts-section')).toBeVisible();
    await page
      .getByTestId('admin-posts-search-input')
      .fill('preserve-query-keyword');
    await page.getByTestId('admin-posts-search-submit').click();

    // 3) 在系统设置编辑草稿但不保存
    await page.getByTestId('admin-tab-settings').click();
    await expect(page.getByTestId('admin-settings-section')).toBeVisible();
    const fromEmailInput = page.locator('#resend-from-email');
    const siteNameInput = page.locator('#site-name');
    await fromEmailInput.fill('unsaved-draft@example.com');
    await siteNameInput.fill('未保存草稿社区名称');

    // 4) 切换到热点采集并修改未保存的地区草稿
    await page.getByTestId('admin-tab-trends').click();
    await expect(page.getByTestId('admin-trends-section')).toBeVisible();
    const geoSelect = page.getByTestId('trends-geo-select');
    await geoSelect.selectOption('JP');

    // 监控同步后的请求
    const observedRequests: string[] = [];
    page.on('request', (req) => {
      if (req.method() === 'GET' && req.url().includes('/api/admin/')) {
        observedRequests.push(req.url());
      }
    });

    // Case A: 仅观测同步（publishTemplates=false）
    observedRequests.length = 0;
    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === 'GET' &&
          res.url().includes('/api/admin/trends/status'),
      ),
      page.getByTestId('trends-manual-sync-btn').click(),
    ]);

    expect(
      observedRequests.some((u) => u.includes('/api/admin/trends/status')),
    ).toBe(true);
    expect(
      observedRequests.some((u) => u.includes('/api/admin/settings')),
    ).toBe(false);
    expect(observedRequests.some((u) => u.includes('/api/admin/posts'))).toBe(
      false,
    );
    expect(observedRequests.some((u) => u.includes('/api/admin/reports'))).toBe(
      false,
    );
    expect(
      observedRequests.some((u) => u.includes('/api/admin/feedback-tickets')),
    ).toBe(false);
    await expect(geoSelect).toHaveValue('JP');

    // Case B: 手动模板发帖同步（publishTemplates=true 且 publishedCount > 0）
    observedRequests.length = 0;
    await page.getByTestId('trends-manual-publish-templates-btn').click();
    const publishDialog = page.getByTestId(
      'admin-trends-publish-templates-confirm-dialog',
    );
    await expect(publishDialog).toBeVisible();
    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === 'GET' &&
          res.url().includes('/api/admin/trends/status'),
      ),
      page.waitForResponse(
        (res) =>
          res.request().method() === 'GET' &&
          res.url().includes('/api/admin/posts'),
      ),
      page.waitForResponse(
        (res) =>
          res.request().method() === 'GET' &&
          res.url().includes('/api/admin/settings'),
      ),
      publishDialog.getByRole('button', { name: '确认发布模板贴' }).click(),
    ]);

    expect(
      observedRequests.some((u) => u.includes('/api/admin/trends/status')),
    ).toBe(true);
    expect(
      observedRequests.some(
        (u) =>
          u.includes('/api/admin/posts') &&
          u.includes('q=preserve-query-keyword') &&
          u.includes('offset=0'),
      ),
    ).toBe(true);
    expect(
      observedRequests.some((u) => u.includes('/api/admin/settings')),
    ).toBe(true);
    expect(observedRequests.some((u) => u.includes('/api/admin/reports'))).toBe(
      false,
    );
    expect(
      observedRequests.some((u) => u.includes('/api/admin/feedback-tickets')),
    ).toBe(false);
    await expect(geoSelect).toHaveValue('JP');

    // 5) 切回系统设置，验证未保存草稿未被覆写
    await page.getByTestId('admin-tab-settings').click();
    await expect(fromEmailInput).toHaveValue('unsaved-draft@example.com');
    await expect(siteNameInput).toHaveValue('未保存草稿社区名称');

    // 6) 切回举报队列，验证筛选状态未被重置
    await page.getByTestId('admin-tab-reports').click();
    await expect(page.getByTestId('report-status-filter-resolved')).toHaveClass(
      /bg-accent/,
    );
    await expect(
      page.getByTestId('report-type-filter-moderation_list'),
    ).toHaveClass(/border-accent/);

    // 7) 切回内容管理，验证搜索词保留
    await page.getByTestId('admin-tab-posts').click();
    await expect(page.getByTestId('admin-posts-search-input')).toHaveValue(
      'preserve-query-keyword',
    );
  });

  test('3. 顶部工单导航徽标仅统计活跃待办工单（pending/confirmed/in_progress），排除 launched 与 closed', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const loginRes = await page.request.post('/api/admin/login', {
      data: { password: ADMIN_TEST_PASSWORD },
    });
    expect(loginRes.status()).toBe(200);

    const now = new Date().toISOString();
    const statuses = [
      'pending',
      'confirmed',
      'in_progress',
      'launched',
      'closed',
    ] as const;

    await page.route('**/api/admin/feedback-tickets*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tickets: statuses.map((status, index) => ({
            id: `ticket-${status}-${index}`,
            postId: `post-${index}`,
            status,
            statusNote: status === 'launched' ? '已上线' : '',
            handledAt:
              status === 'launched' || status === 'closed' ? now : null,
            createdAt: now,
            updatedAt: now,
            content: `工单内容 ${status}`,
            post: {
              id: `post-${index}`,
              content: `@官方反馈 测试工单状态：${status}`,
              contentPreview: `@官方反馈 测试工单状态：${status}`,
              commentsCount: 1,
              createdAt: now,
            },
            author: {
              id: `user-${index}`,
              nickname: `反馈用户_${index}`,
              email: `user${index}@example.com`,
            },
          })),
        }),
      });
    });

    await page.goto('/admin');
    await expect(page.getByTestId('admin-tabs-nav')).toBeVisible({
      timeout: 10000,
    });

    // 5 条工单中仅有 pending/confirmed/in_progress 3 条活跃待办
    const ticketBadge = page.getByTestId('admin-tab-badge-tickets');
    await expect(ticketBadge).toHaveText('3');

    await page.getByTestId('admin-tab-tickets').click();
    await expect(
      page.getByTestId('admin-feedback-tickets-section'),
    ).toBeVisible();
    await expect(page.getByTestId('admin-tickets-summary-badge')).toHaveText(
      '待处理 3 / 共 5',
    );

    await page.screenshot({
      path: '/tmp/admin-tickets-active-badge.png',
      animations: 'disabled',
    });
  });
});
