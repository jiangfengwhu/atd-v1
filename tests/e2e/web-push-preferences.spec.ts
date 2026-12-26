import { expect, type Page, test } from '@playwright/test';

const DEFAULT_ALERTS = {
  dm: true,
  mention: true,
  comment: true,
  new_post: true,
  poll: true,
  post_edit: true,
  follow: true,
  like: false,
  repost: false,
  quote: true,
};

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginAndOpenNotificationsDialog(
  page: Page,
  prefix: string,
  nickname: string,
) {
  const email = makeEmail(prefix);
  const sendRes = await page.request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendJson = await sendRes.json();

  const verifyRes = await page.request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);

  await page.goto('/', { waitUntil: 'networkidle' });
  await page.locator('aside nav a[href="/notifications"]').click();
  await page.getByRole('button', { name: '通知设置' }).click();
  const dialog = page.getByTestId('notification-preferences-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

async function installWebPushMock(
  page: Page,
  initialPermission: 'default' | 'denied' | 'granted',
) {
  await page.addInitScript((initPerm) => {
    const permissionListeners = new Set<() => void>();
    let currentPerm: NotificationPermission = initPerm;

    const toPermState = (perm: NotificationPermission): PermissionState =>
      perm === 'default' ? 'prompt' : perm;

    const mockStatus = {
      get state(): PermissionState {
        return toPermState(currentPerm);
      },
      onchange: null as (() => void) | null,
      addEventListener(event: string, listener: () => void) {
        if (event === 'change') {
          permissionListeners.add(listener);
        }
      },
      removeEventListener(event: string, listener: () => void) {
        if (event === 'change') {
          permissionListeners.delete(listener);
        }
      },
    };

    Object.defineProperty(window, 'PushManager', {
      configurable: true,
      writable: true,
      value: function PushManager() {},
    });

    Object.defineProperty(window, 'Notification', {
      configurable: true,
      writable: true,
      value: {
        get permission() {
          return currentPerm;
        },
        requestPermission: async () => currentPerm,
      },
    });

    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: async () => null,
        register: async () => ({
          pushManager: {
            getSubscription: async () => null,
          },
        }),
        ready: Promise.resolve({
          pushManager: {
            getSubscription: async () => null,
          },
        }),
      },
    });

    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: {
        query: async ({ name }: { name: string }) => {
          if (name === 'notifications') {
            return mockStatus;
          }
          return {
            state: 'granted',
            addEventListener: () => {},
            removeEventListener: () => {},
          };
        },
      },
    });

    (
      window as unknown as {
        __setMockNotificationPermission?: (
          next: NotificationPermission,
          emitChange?: boolean,
        ) => void;
      }
    ).__setMockNotificationPermission = (
      next: NotificationPermission,
      emitChange = false,
    ) => {
      currentPerm = next;
      if (emitChange) {
        for (const listener of permissionListeners) {
          listener();
        }
        mockStatus.onchange?.();
      }
    };
  }, initialPermission);
}

test.describe
  .serial('Web Push 状态机、权限实时同步与告警队列化保存', () => {
    test('1. 接口 500 加载失败时仅展示错误横幅与重试按钮，不误判为服务端未配置，重试恢复可用', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 860 });
      await installWebPushMock(page, 'default');

      let getCount = 0;
      await page.route(
        '**/api/notifications/push-subscription*',
        async (route) => {
          if (route.request().method() !== 'GET') {
            await route.continue();
            return;
          }
          getCount += 1;
          if (getCount === 1) {
            await route.fulfill({
              status: 500,
              contentType: 'application/json',
              body: JSON.stringify({ error: '推送状态服务临时异常' }),
            });
            return;
          }
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              supported: true,
              vapidPublicKey:
                'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U',
              subscription: null,
              subscriptionCount: 0,
              defaultAlerts: DEFAULT_ALERTS,
            }),
          });
        },
      );

      const dialog = await loginAndOpenNotificationsDialog(
        page,
        'webpush-load-err',
        '推送加载失败测试',
      );
      const pushSection = dialog.getByTestId('web-push-settings-section');
      await expect(pushSection).toBeVisible();

      const errorBanner = pushSection.getByTestId('web-push-error-banner');
      const retryBtn = pushSection.getByTestId('web-push-retry-btn');
      await expect(errorBanner).toBeVisible();
      await expect(errorBanner).toContainText('推送状态服务临时异常');
      await expect(retryBtn).toBeVisible();
      await expect(
        pushSection.getByTestId('web-push-server-unavailable'),
      ).toHaveCount(0);
      await expect(pushSection).not.toContainText(
        '服务端暂未配置浏览器推送服务',
      );

      await page.screenshot({
        path: '/tmp/web-push-load-error.png',
        animations: 'disabled',
      });

      // 点击重新加载，接口恢复后总开关可用
      await retryBtn.click();
      const masterSwitch = pushSection.getByTestId('web-push-master-switch');
      await expect(masterSwitch).toBeVisible();
      await expect(masterSwitch).toBeEnabled();
      await expect(errorBanner).toHaveCount(0);
    });

    test('2. 服务端明确返回 supported: false 时正确显示服务端未配置并禁用总开关', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 860 });
      await installWebPushMock(page, 'default');

      await page.route(
        '**/api/notifications/push-subscription*',
        async (route) => {
          if (route.request().method() !== 'GET') {
            await route.continue();
            return;
          }
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              supported: false,
              vapidPublicKey: null,
              subscription: null,
              subscriptionCount: 0,
              defaultAlerts: DEFAULT_ALERTS,
            }),
          });
        },
      );

      const dialog = await loginAndOpenNotificationsDialog(
        page,
        'webpush-unavail',
        '服务端未配置测试',
      );
      const pushSection = dialog.getByTestId('web-push-settings-section');
      await expect(
        pushSection.getByTestId('web-push-server-unavailable'),
      ).toBeVisible();
      await expect(pushSection).toContainText('服务端暂未配置浏览器推送服务');
      await expect(
        pushSection.getByTestId('web-push-master-switch'),
      ).toBeDisabled();
    });

    test('3. 权限为 denied 时可通过权限事件、focus 或重新检测按钮在当前弹窗内立即解锁总开关', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 860 });
      await installWebPushMock(page, 'denied');

      let getCount = 0;
      await page.route(
        '**/api/notifications/push-subscription*',
        async (route) => {
          if (route.request().method() !== 'GET') {
            await route.continue();
            return;
          }
          getCount += 1;
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              supported: true,
              vapidPublicKey:
                'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U',
              subscription: null,
              subscriptionCount: 0,
              defaultAlerts: DEFAULT_ALERTS,
            }),
          });
        },
      );

      const dialog = await loginAndOpenNotificationsDialog(
        page,
        'webpush-perm-sync',
        '权限恢复测试',
      );
      const pushSection = dialog.getByTestId('web-push-settings-section');
      const deniedBox = pushSection.getByTestId('web-push-permission-denied');
      const recheckBtn = pushSection.getByTestId(
        'web-push-recheck-permission-btn',
      );
      const masterSwitch = pushSection.getByTestId('web-push-master-switch');

      await expect(deniedBox).toBeVisible();
      await expect(recheckBtn).toBeVisible();
      await expect(masterSwitch).toBeDisabled();

      await page.screenshot({
        path: '/tmp/web-push-permission-denied.png',
        animations: 'disabled',
      });

      // 通道一：PermissionStatus change 事件将权限从 denied 恢复为 default
      await page.evaluate(() => {
        (
          window as unknown as {
            __setMockNotificationPermission?: (
              next: NotificationPermission,
              emitChange?: boolean,
            ) => void;
          }
        ).__setMockNotificationPermission?.('default', true);
      });
      await expect(deniedBox).toHaveCount(0);
      await expect(masterSwitch).toBeEnabled();

      // 切回 denied 并通过 window focus 同步，再通过「重新检测权限」恢复为 granted 并触发重新拉取状态
      await page.evaluate(() => {
        (
          window as unknown as {
            __setMockNotificationPermission?: (
              next: NotificationPermission,
              emitChange?: boolean,
            ) => void;
          }
        ).__setMockNotificationPermission?.('denied', false);
        window.dispatchEvent(new Event('focus'));
      });
      await expect(deniedBox).toBeVisible();
      await expect(masterSwitch).toBeDisabled();

      const beforeRecheckCount = getCount;
      await page.evaluate(() => {
        (
          window as unknown as {
            __setMockNotificationPermission?: (
              next: NotificationPermission,
              emitChange?: boolean,
            ) => void;
          }
        ).__setMockNotificationPermission?.('granted', false);
      });
      await recheckBtn.click();

      await expect(deniedBox).toHaveCount(0);
      await expect(masterSwitch).toBeEnabled();
      expect(getCount).toBeGreaterThan(beforeRecheckCount);
    });

    test('4. 连续切换两个推送告警开关时按序提交，首个失败仅回滚首个而不覆盖第二个成功结果', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 860 });
      await installWebPushMock(page, 'granted');

      const endpoint = 'https://fcm.googleapis.com/fcm/send/e2e-queue-device';
      const currentAlerts = { ...DEFAULT_ALERTS };
      const putPatches: Array<Record<string, boolean>> = [];
      const firstPutGate = { release: () => {} };
      let putCount = 0;

      await page.route(
        '**/api/notifications/push-subscription*',
        async (route) => {
          const method = route.request().method();
          if (method === 'GET') {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                supported: true,
                vapidPublicKey:
                  'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U',
                subscription: {
                  id: 'sub-e2e-1',
                  endpoint,
                  alerts: { ...currentAlerts },
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                },
                subscriptionCount: 1,
                defaultAlerts: DEFAULT_ALERTS,
              }),
            });
            return;
          }

          if (method === 'PUT') {
            putCount += 1;
            const body = route.request().postDataJSON() as {
              endpoint: string;
              alerts: Record<string, boolean>;
            };
            putPatches.push(body.alerts);

            if (putCount === 1) {
              await new Promise<void>((resolve) => {
                firstPutGate.release = resolve;
              });
              await route.fulfill({
                status: 500,
                contentType: 'application/json',
                body: JSON.stringify({ error: '保存私信离线推送失败' }),
              });
              return;
            }

            Object.assign(currentAlerts, body.alerts);
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                ok: true,
                subscription: {
                  id: 'sub-e2e-1',
                  endpoint,
                  alerts: { ...currentAlerts },
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                },
              }),
            });
            return;
          }

          await route.continue();
        },
      );

      const dialog = await loginAndOpenNotificationsDialog(
        page,
        'webpush-alerts-q',
        '告警队列隔离测试',
      );
      const pushSection = dialog.getByTestId('web-push-settings-section');
      const dmSwitch = pushSection.getByTestId('web-push-alert-switch-dm');
      const likeSwitch = pushSection.getByTestId('web-push-alert-switch-like');

      await expect(dmSwitch).toHaveAttribute('aria-checked', 'true');
      await expect(likeSwitch).toHaveAttribute('aria-checked', 'false');

      // 连续点击关闭「私信消息」与开启「点赞」
      await dmSwitch.click();
      await expect(dmSwitch).toBeDisabled();
      await expect(likeSwitch).toBeEnabled();

      await likeSwitch.click();
      await expect(likeSwitch).toBeDisabled();
      await expect(dmSwitch).toHaveAttribute('aria-checked', 'false');
      await expect(likeSwitch).toHaveAttribute('aria-checked', 'true');

      // 放行第一个请求（失败），等待第二个请求完成（成功）
      const secondPutDone = page.waitForResponse(
        (res) =>
          res.url().includes('/api/notifications/push-subscription') &&
          res.request().method() === 'PUT' &&
          res.status() === 200,
      );
      firstPutGate.release();
      await secondPutDone;

      // 验证仅 dm 回滚为 true，like 保持已保存的 true，且展示错误横幅
      const errorBanner = pushSection.getByTestId('web-push-error-banner');
      await expect(errorBanner).toBeVisible();
      await expect(errorBanner).toContainText('保存私信离线推送失败');
      await expect(dmSwitch).toBeEnabled();
      await expect(likeSwitch).toBeEnabled();
      await expect(dmSwitch).toHaveAttribute('aria-checked', 'true');
      await expect(likeSwitch).toHaveAttribute('aria-checked', 'true');

      expect(putPatches).toEqual([{ dm: false }, { like: true }]);

      await page.screenshot({
        path: '/tmp/web-push-alerts-rollback-isolation.png',
        animations: 'disabled',
      });
    });
  });
