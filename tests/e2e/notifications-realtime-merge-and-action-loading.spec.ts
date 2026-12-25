import { expect, type Page, test, type WebSocketRoute } from '@playwright/test';

const MOCK_USER = {
  id: 'u-notif-tester',
  email: 'notif-tester@example.com',
  nickname: '通知测试用户',
  avatarSeed: 'notif-tester',
  avatarUrl: null,
  bio: '测试账号',
  isPrivate: true,
  postSubscriptionPolicy: 'followers',
  createdAt: '2026-01-01T00:00:00.000Z',
};

const EMPTY_UNREAD_BY_TYPE = {
  comment: 0,
  like: 0,
  follow: 0,
  follow_request: 0,
  mention: 0,
  repost: 0,
  quote: 0,
  new_post: 0,
};

function createReleaseGate() {
  let resolver: (() => void) | null = null;
  return {
    wait() {
      return new Promise<void>((resolve) => {
        resolver = resolve;
      });
    },
    isWaiting() {
      return resolver !== null;
    },
    release() {
      const fn = resolver;
      resolver = null;
      fn?.();
    },
  };
}

async function setupBaseAuthAndCommonRoutes(
  page: Page,
  options?: { onWsConnect?: (ws: WebSocketRoute) => void },
) {
  await page.routeWebSocket('**/api/ws**', (ws) => {
    options?.onWsConnect?.(ws);
    ws.send(
      JSON.stringify({
        type: 'connected',
        userId: MOCK_USER.id,
        timestamp: new Date().toISOString(),
      }),
    );
  });

  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ authenticated: true, user: MOCK_USER }),
    }),
  );

  await page.route('**/api/auth/accounts', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        activeUserId: MOCK_USER.id,
        accounts: [
          {
            id: MOCK_USER.id,
            email: MOCK_USER.email,
            nickname: MOCK_USER.nickname,
            avatarSeed: MOCK_USER.avatarSeed,
            avatarUrl: null,
            isActive: true,
          },
        ],
      }),
    }),
  );

  await page.route('**/api/lists', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ lists: [] }),
    }),
  );

  await page.route('**/api/notifications/unread-count', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        notificationsUnread: 2,
        messagesUnread: 0,
      }),
    }),
  );

  await page.route('**/api/topics/following*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ topics: [], tags: [] }),
    }),
  );

  await page.route('**/api/safety/muted-threads*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ threads: [], total: 0, hasMore: false }),
    }),
  );

  await page.route('**/api/saved-searches', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ savedSearches: [], total: 0, maxLimit: 20 }),
    }),
  );

  await page.route('**/api/scheduled-posts*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ posts: [], total: 0 }),
    }),
  );

  await page.route('**/api/discover/topics*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ topics: [] }),
    }),
  );

  await page.route('**/api/users/me/blocks*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ users: [], total: 0 }),
    }),
  );

  await page.route('**/api/users/me/mutes*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ users: [], total: 0 }),
    }),
  );

  await page.route('**/api/users/me/muted-words*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ rules: [] }),
    }),
  );

  await page.route('**/api/users/me/muted-threads*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ threads: [], total: 0, hasMore: false }),
    }),
  );
}

test.describe('通知实时聚合状态派生与按操作类型拆分加载态', () => {
  test('1. 同分组实时 notification:new 到达时 total 不递增且已展开分组实时追加新参与者，连续同组新事件仅递增一次 total', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    const captureScreenshots = process.env.CAPTURE_SCREENSHOTS === '1';

    const wsRef: { current: WebSocketRoute | null } = { current: null };
    await setupBaseAuthAndCommonRoutes(page, {
      onWsConnect: (ws) => {
        wsRef.current = ws;
      },
    });

    const now = new Date().toISOString();
    const initialNotifications = [
      {
        id: 'notif-like-2',
        groupKey: 'like:post-hot',
        type: 'like',
        isRead: false,
        contentPreview: '热门测试动态正文',
        createdAt: now,
        latestCreatedAt: now,
        actor: {
          id: 'actor-b',
          nickname: '点赞用户B',
          avatarSeed: 'actor-b',
          avatarUrl: '',
          bio: '用户B简介',
        },
        actors: [
          {
            id: 'actor-b',
            nickname: '点赞用户B',
            avatarSeed: 'actor-b',
            avatarUrl: '',
            bio: '用户B简介',
          },
          {
            id: 'actor-a',
            nickname: '点赞用户A',
            avatarSeed: 'actor-a',
            avatarUrl: '',
            bio: '用户A简介',
          },
        ],
        actorCount: 2,
        notificationCount: 2,
        notificationIds: ['notif-like-2', 'notif-like-1'],
        hasMoreActors: false,
        post: {
          id: 'post-hot',
          contentPreview: '热门测试动态正文',
          imageUrl: '',
        },
      },
      {
        id: 'notif-comment-1',
        groupKey: 'single:notif-comment-1',
        type: 'comment',
        isRead: true,
        contentPreview: '一条普通评论通知',
        createdAt: now,
        latestCreatedAt: now,
        actor: {
          id: 'actor-comment',
          nickname: '评论用户',
          avatarSeed: 'actor-comment',
          avatarUrl: '',
        },
        post: {
          id: 'post-comment',
          contentPreview: '被评论的动态',
          imageUrl: '',
        },
      },
    ];

    await page.route('**/api/notifications?*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          notifications: initialNotifications,
          total: 10,
          unreadCount: 2,
          unreadByType: { ...EMPTY_UNREAD_BY_TYPE, like: 2 },
          filteredCount: 0,
        }),
      }),
    );

    await page.goto('/notifications', { waitUntil: 'domcontentloaded' });

    // Confirm initial LoadMoreFooter displays 2 / 10
    await expect(page.getByText('已加载 2 / 10')).toBeVisible({
      timeout: 10_000,
    });

    // Expand the grouped like notification
    const expandBtn = page.getByTestId('notification-group-expand-btn');
    await expect(expandBtn).toBeVisible();
    await expandBtn.click();

    const actorsPanel = page.getByTestId('notification-group-actors-panel');
    await expect(actorsPanel).toBeVisible();
    await expect(
      actorsPanel.getByTestId('notification-group-actor-actor-a'),
    ).toBeVisible();
    await expect(
      actorsPanel.getByTestId('notification-group-actor-actor-b'),
    ).toBeVisible();

    // Ensure WebSocket is connected
    await expect.poll(() => wsRef.current !== null).toBe(true);

    // Push a realtime notification:new belonging to the same existing group like:post-hot
    const mergedAt = new Date().toISOString();
    wsRef.current?.send(
      JSON.stringify({
        type: 'notification:new',
        unreadCount: 3,
        unreadByType: { ...EMPTY_UNREAD_BY_TYPE, like: 3 },
        syncUnread: false,
        notification: {
          id: 'notif-like-3',
          groupKey: 'like:post-hot',
          type: 'like',
          isRead: false,
          contentPreview: '热门测试动态正文',
          createdAt: mergedAt,
          latestCreatedAt: mergedAt,
          actor: {
            id: 'actor-c',
            nickname: '实时新点赞C',
            avatarSeed: 'actor-c',
            avatarUrl: '',
            bio: '实时追加参与者',
          },
          post: {
            id: 'post-hot',
            contentPreview: '热门测试动态正文',
            imageUrl: '',
          },
        },
      }),
    );

    // 1) Expanded actors panel must immediately show actor-c
    await expect(
      actorsPanel.getByTestId('notification-group-actor-actor-c'),
    ).toBeVisible({ timeout: 5_000 });
    // 2) Total must NOT increment when merging into an existing group
    await expect(page.getByText('已加载 2 / 10')).toBeVisible();

    if (captureScreenshots) {
      await page.screenshot({
        path: '/tmp/notif-realtime-expanded-group.png',
        fullPage: false,
      });
    }

    // Push two back-to-back notification:new events for a brand new group in the same burst
    const burstAt = new Date().toISOString();
    wsRef.current?.send(
      JSON.stringify({
        type: 'notification:new',
        unreadCount: 4,
        unreadByType: { ...EMPTY_UNREAD_BY_TYPE, like: 3, repost: 1 },
        syncUnread: false,
        notification: {
          id: 'notif-repost-1',
          groupKey: 'repost:post-burst',
          type: 'repost',
          isRead: false,
          contentPreview: '突发转发测试动态',
          createdAt: burstAt,
          latestCreatedAt: burstAt,
          actor: {
            id: 'actor-d',
            nickname: '转发用户D',
            avatarSeed: 'actor-d',
            avatarUrl: '',
          },
          post: {
            id: 'post-burst',
            contentPreview: '突发转发测试动态',
            imageUrl: '',
          },
        },
      }),
    );
    wsRef.current?.send(
      JSON.stringify({
        type: 'notification:new',
        unreadCount: 5,
        unreadByType: { ...EMPTY_UNREAD_BY_TYPE, like: 3, repost: 2 },
        syncUnread: false,
        notification: {
          id: 'notif-repost-2',
          groupKey: 'repost:post-burst',
          type: 'repost',
          isRead: false,
          contentPreview: '突发转发测试动态',
          createdAt: burstAt,
          latestCreatedAt: burstAt,
          actor: {
            id: 'actor-e',
            nickname: '转发用户E',
            avatarSeed: 'actor-e',
            avatarUrl: '',
          },
          post: {
            id: 'post-burst',
            contentPreview: '突发转发测试动态',
            imageUrl: '',
          },
        },
      }),
    );

    // First event creates the new group (+1), second merges into it (+0) -> 3 / 11
    await expect(page.getByText('已加载 3 / 11')).toBeVisible({
      timeout: 5_000,
    });
    await expect(page.getByText('转发用户E、转发用户D')).toBeVisible();
  });

  test('2. 通知中心点击「忽略」与「拒绝」时加载图标仅出现在被点击按钮，且失败后正确恢复', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    const captureScreenshots = process.env.CAPTURE_SCREENSHOTS === '1';

    await setupBaseAuthAndCommonRoutes(page);

    const now = new Date().toISOString();
    const filteredItem = {
      id: 'notif-filtered-1',
      type: 'comment',
      isRead: false,
      filteredReason: 'not_following',
      contentPreview: '一条被过滤的评论通知',
      createdAt: now,
      actor: {
        id: 'actor-filtered-1',
        nickname: '陌生评论者',
        avatarSeed: 'actor-filtered-1',
        avatarUrl: '',
      },
      post: {
        id: 'post-filtered-1',
        contentPreview: '测试动态',
        imageUrl: '',
      },
    };
    const followRequestItem = {
      id: 'notif-req-1',
      type: 'follow_request',
      isRead: false,
      followRequestStatus: 'pending',
      contentPreview: '请求关注你',
      createdAt: now,
      actor: {
        id: 'req-user-1',
        nickname: '关注申请人甲',
        avatarSeed: 'req-user-1',
        avatarUrl: '',
        bio: '希望关注你',
      },
      post: null,
    };

    await page.route('**/api/notifications?*', (route) => {
      const url = new URL(route.request().url());
      const type = url.searchParams.get('type');
      if (type === 'filtered') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            notifications: [filteredItem],
            total: 1,
            unreadCount: 1,
            unreadByType: { ...EMPTY_UNREAD_BY_TYPE, follow_request: 1 },
            filteredCount: 1,
          }),
        });
      }
      if (type === 'follow_request') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            notifications: [followRequestItem],
            total: 1,
            unreadCount: 1,
            unreadByType: { ...EMPTY_UNREAD_BY_TYPE, follow_request: 1 },
            filteredCount: 1,
          }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          notifications: [followRequestItem],
          total: 1,
          unreadCount: 1,
          unreadByType: { ...EMPTY_UNREAD_BY_TYPE, follow_request: 1 },
          filteredCount: 1,
        }),
      });
    });

    // Gate for filtered dismiss request
    let dismissCallCount = 0;
    const dismissGate = createReleaseGate();
    await page.route(
      '**/api/notifications/filtered/notif-filtered-1',
      async (route) => {
        dismissCallCount += 1;
        await dismissGate.wait();
        if (dismissCallCount === 1) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '临时忽略失败' }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            id: 'notif-filtered-1',
            filteredCount: 0,
          }),
        });
      },
    );

    // Gate for follow request reject in NotificationsView
    let rejectCallCount = 0;
    const rejectGate = createReleaseGate();
    await page.route(
      '**/api/users/me/follow-requests/req-user-1/reject',
      async (route) => {
        rejectCallCount += 1;
        await rejectGate.wait();
        if (rejectCallCount === 1) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '临时拒绝失败' }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            rejected: true,
            alreadyHandled: false,
            pendingFollowRequestsCount: 0,
            unreadCount: 0,
            unreadByType: EMPTY_UNREAD_BY_TYPE,
          }),
        });
      },
    );

    await page.goto('/notifications', { waitUntil: 'domcontentloaded' });

    // --- Part A: Filtered notification "忽略" ---
    await page.getByTestId('notifications-tab-filtered').click();
    const approveFilteredBtn = page.getByTestId(
      'notification-approve-filtered-notif-filtered-1',
    );
    const dismissFilteredBtn = page.getByTestId(
      'notification-dismiss-filtered-notif-filtered-1',
    );
    await expect(dismissFilteredBtn).toBeVisible({ timeout: 10_000 });

    await dismissFilteredBtn.click();
    await expect.poll(() => dismissGate.isWaiting()).toBe(true);

    // Both buttons disabled, spinner ONLY inside dismiss button
    await expect(approveFilteredBtn).toBeDisabled();
    await expect(dismissFilteredBtn).toBeDisabled();
    await expect(dismissFilteredBtn.locator('.animate-spin')).toHaveCount(1);
    await expect(approveFilteredBtn.locator('.animate-spin')).toHaveCount(0);

    if (captureScreenshots) {
      await page.screenshot({
        path: '/tmp/notif-dismiss-loading.png',
        fullPage: false,
      });
    }

    // Release first (error) response -> buttons re-enable and spinners disappear
    dismissGate.release();
    await expect(approveFilteredBtn).toBeEnabled({ timeout: 5_000 });
    await expect(dismissFilteredBtn).toBeEnabled();
    await expect(dismissFilteredBtn.locator('.animate-spin')).toHaveCount(0);

    // Click dismiss again and succeed
    await dismissFilteredBtn.click();
    await expect.poll(() => dismissGate.isWaiting()).toBe(true);
    dismissGate.release();
    await expect(dismissFilteredBtn).toBeHidden({ timeout: 5_000 });

    // --- Part B: Follow request "拒绝" in NotificationsView ---
    await page.getByTestId('notifications-tab-follow_request').click();
    const approveReqBtn = page.getByTestId(
      'notification-approve-request-req-user-1',
    );
    const rejectReqBtn = page.getByTestId(
      'notification-reject-request-req-user-1',
    );
    await expect(rejectReqBtn).toBeVisible({ timeout: 10_000 });

    await rejectReqBtn.click();
    await expect.poll(() => rejectGate.isWaiting()).toBe(true);

    // Both buttons disabled, spinner ONLY inside reject button
    await expect(approveReqBtn).toBeDisabled();
    await expect(rejectReqBtn).toBeDisabled();
    await expect(rejectReqBtn.locator('.animate-spin')).toHaveCount(1);
    await expect(approveReqBtn.locator('.animate-spin')).toHaveCount(0);

    // Release first (error) response -> buttons re-enable
    rejectGate.release();
    await expect(approveReqBtn).toBeEnabled({ timeout: 5_000 });
    await expect(rejectReqBtn).toBeEnabled();
    await expect(rejectReqBtn.locator('.animate-spin')).toHaveCount(0);

    // Click reject again and succeed
    await rejectReqBtn.click();
    await expect.poll(() => rejectGate.isWaiting()).toBe(true);
    rejectGate.release();
    await expect(
      page.getByTestId('notification-request-rejected-req-user-1'),
    ).toBeVisible({ timeout: 5_000 });
  });

  test('3. 隐私设置页点击关注申请「拒绝」时加载图标仅出现在「拒绝」按钮，且失败后正确恢复', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    const captureScreenshots = process.env.CAPTURE_SCREENSHOTS === '1';

    await setupBaseAuthAndCommonRoutes(page);

    const now = new Date().toISOString();
    await page.route('**/api/users/me/follow-requests?*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          requests: [
            {
              requesterId: 'req-user-2',
              createdAt: now,
              user: {
                id: 'req-user-2',
                nickname: '隐私页申请人乙',
                avatarSeed: 'req-user-2',
                avatarUrl: '',
                bio: '请求关注你的私密账号',
              },
            },
          ],
          total: 1,
        }),
      }),
    );

    let rejectCallCount = 0;
    const rejectGate = createReleaseGate();
    await page.route(
      '**/api/users/me/follow-requests/req-user-2/reject',
      async (route) => {
        rejectCallCount += 1;
        await rejectGate.wait();
        if (rejectCallCount === 1) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '隐私页临时拒绝失败' }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            rejected: true,
            alreadyHandled: false,
            pendingFollowRequestsCount: 0,
            unreadCount: 0,
            unreadByType: EMPTY_UNREAD_BY_TYPE,
          }),
        });
      },
    );

    await page.goto('/settings/privacy', { waitUntil: 'domcontentloaded' });
    const privacyTab = page.getByTestId('safety-tab-privacy');
    await expect(privacyTab).toBeVisible({ timeout: 10_000 });
    await privacyTab.click();

    const approveBtn = page.getByTestId('security-approve-request-req-user-2');
    const rejectBtn = page.getByTestId('security-reject-request-req-user-2');
    await expect(rejectBtn).toBeVisible({ timeout: 10_000 });

    await rejectBtn.click();
    await expect.poll(() => rejectGate.isWaiting()).toBe(true);

    // Both buttons disabled, spinner ONLY inside reject button
    await expect(approveBtn).toBeDisabled();
    await expect(rejectBtn).toBeDisabled();
    await expect(rejectBtn.locator('.animate-spin')).toHaveCount(1);
    await expect(approveBtn.locator('.animate-spin')).toHaveCount(0);

    if (captureScreenshots) {
      await page.screenshot({
        path: '/tmp/privacy-reject-loading.png',
        fullPage: false,
      });
    }

    // Release first (error) response -> buttons re-enable
    rejectGate.release();
    await expect(approveBtn).toBeEnabled({ timeout: 5_000 });
    await expect(rejectBtn).toBeEnabled();
    await expect(rejectBtn.locator('.animate-spin')).toHaveCount(0);

    // Click reject again and succeed
    await rejectBtn.click();
    await expect.poll(() => rejectGate.isWaiting()).toBe(true);
    rejectGate.release();
    await expect(
      page.getByTestId('security-follow-request-req-user-2'),
    ).toBeHidden({ timeout: 5_000 });
  });
});
