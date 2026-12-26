import { deletePushSubscription } from '@/lib/webPushApi';

export type BrowserPushPermission = NotificationPermission | 'unsupported';

export interface SerializedBrowserPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export const SERVICE_WORKER_URL = '/sw.js';

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const trimmed = base64String.trim();
  const padding = '='.repeat((4 - (trimmed.length % 4)) % 4);
  const base64 = (trimmed + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function arrayBufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export interface BrowserNotificationPermissionEnv {
  window?: Partial<Window> | undefined;
  navigator?: Partial<Navigator> | undefined;
  document?: Partial<Document> | undefined;
}

export function isWebPushBrowserSupported(
  env: BrowserNotificationPermissionEnv = {
    window: typeof window !== 'undefined' ? window : undefined,
    navigator: typeof navigator !== 'undefined' ? navigator : undefined,
  },
): boolean {
  const win = env.window;
  const nav = env.navigator;
  if (!win || !nav) return false;
  return Boolean(
    'serviceWorker' in nav &&
      nav.serviceWorker &&
      'PushManager' in win &&
      'Notification' in win,
  );
}

export function getBrowserNotificationPermission(
  env: BrowserNotificationPermissionEnv = {
    window: typeof window !== 'undefined' ? window : undefined,
    navigator: typeof navigator !== 'undefined' ? navigator : undefined,
  },
): BrowserPushPermission {
  if (!isWebPushBrowserSupported(env)) {
    return 'unsupported';
  }
  const notificationApi = (
    env.window as { Notification?: typeof Notification } | undefined
  )?.Notification;
  return notificationApi?.permission ?? 'unsupported';
}

function mapPermissionStateToBrowserPermission(
  state: PermissionState | undefined,
): BrowserPushPermission | null {
  if (state === 'granted' || state === 'denied') {
    return state;
  }
  if (state === 'prompt') {
    return 'default';
  }
  return null;
}

export function subscribeBrowserNotificationPermissionChange(
  onPermissionChange: (permission: BrowserPushPermission) => void,
  env: BrowserNotificationPermissionEnv = {
    window: typeof window !== 'undefined' ? window : undefined,
    navigator: typeof navigator !== 'undefined' ? navigator : undefined,
    document: typeof document !== 'undefined' ? document : undefined,
  },
): () => void {
  const win = env.window;
  const nav = env.navigator;
  const doc = env.document;

  let disposed = false;
  let lastPermission = getBrowserNotificationPermission(env);
  let permissionStatus: PermissionStatus | null = null;
  let boundViaEventListener = false;

  const emitIfChanged = (candidate?: BrowserPushPermission | null) => {
    if (disposed) return;
    const fromNotification = getBrowserNotificationPermission(env);
    const nextPermission =
      fromNotification !== lastPermission
        ? fromNotification
        : (candidate ?? fromNotification);
    if (nextPermission === lastPermission) {
      return;
    }
    lastPermission = nextPermission;
    onPermissionChange(nextPermission);
  };

  const handlePermissionStatusChange = () => {
    const mapped =
      isWebPushBrowserSupported(env) && permissionStatus
        ? mapPermissionStateToBrowserPermission(permissionStatus.state)
        : null;
    emitIfChanged(mapped);
  };

  const handleWindowFocus = () => {
    emitIfChanged();
  };

  const handleVisibilityChange = () => {
    if (doc?.visibilityState === 'hidden') {
      return;
    }
    emitIfChanged();
  };

  if (typeof win?.addEventListener === 'function') {
    win.addEventListener('focus', handleWindowFocus);
  }
  if (typeof doc?.addEventListener === 'function') {
    doc.addEventListener('visibilitychange', handleVisibilityChange);
  }

  const permissionsApi = nav?.permissions;
  if (typeof permissionsApi?.query === 'function') {
    try {
      const queryResult = permissionsApi.query({
        name: 'notifications' as PermissionName,
      });
      if (queryResult && typeof queryResult.then === 'function') {
        void queryResult
          .then((status) => {
            if (disposed || !status) {
              return;
            }
            permissionStatus = status;
            handlePermissionStatusChange();
            if (typeof status.addEventListener === 'function') {
              status.addEventListener('change', handlePermissionStatusChange);
              boundViaEventListener = true;
            } else {
              status.onchange = handlePermissionStatusChange;
              boundViaEventListener = false;
            }
          })
          .catch(() => undefined);
      }
    } catch {
      // Ignore browsers that throw on navigator.permissions.query({ name: 'notifications' })
    }
  }

  return () => {
    if (disposed) return;
    disposed = true;

    if (typeof win?.removeEventListener === 'function') {
      win.removeEventListener('focus', handleWindowFocus);
    }
    if (typeof doc?.removeEventListener === 'function') {
      doc.removeEventListener('visibilitychange', handleVisibilityChange);
    }
    if (permissionStatus) {
      if (
        boundViaEventListener &&
        typeof permissionStatus.removeEventListener === 'function'
      ) {
        permissionStatus.removeEventListener(
          'change',
          handlePermissionStatusChange,
        );
      } else if (permissionStatus.onchange === handlePermissionStatusChange) {
        permissionStatus.onchange = null;
      }
      permissionStatus = null;
    }
  };
}

export function serializePushSubscription(
  subscription: PushSubscription,
): SerializedBrowserPushSubscription | null {
  const endpoint = subscription.endpoint?.trim();
  if (!endpoint) return null;

  const json =
    typeof subscription.toJSON === 'function' ? subscription.toJSON() : null;
  const jsonP256dh = json?.keys?.p256dh?.trim();
  const jsonAuth = json?.keys?.auth?.trim();
  if (jsonP256dh && jsonAuth) {
    return {
      endpoint,
      keys: {
        p256dh: jsonP256dh,
        auth: jsonAuth,
      },
    };
  }

  const p256dhBuf =
    typeof subscription.getKey === 'function'
      ? subscription.getKey('p256dh')
      : null;
  const authBuf =
    typeof subscription.getKey === 'function'
      ? subscription.getKey('auth')
      : null;
  if (!p256dhBuf || !authBuf) {
    return null;
  }

  return {
    endpoint,
    keys: {
      p256dh: arrayBufferToBase64Url(p256dhBuf),
      auth: arrayBufferToBase64Url(authBuf),
    },
  };
}

export async function registerPushServiceWorker(): Promise<ServiceWorkerRegistration> {
  if (!isWebPushBrowserSupported()) {
    throw new Error('当前浏览器不支持 Service Worker 或 Web Push');
  }
  const registration = await navigator.serviceWorker.register(
    SERVICE_WORKER_URL,
    { scope: '/' },
  );
  await navigator.serviceWorker.ready;
  return registration;
}

export async function getExistingPushSubscription(): Promise<PushSubscription | null> {
  if (!isWebPushBrowserSupported()) {
    return null;
  }
  const registration =
    (await navigator.serviceWorker.getRegistration('/')) ??
    (await navigator.serviceWorker.getRegistration());
  if (!registration?.pushManager) {
    return null;
  }
  return registration.pushManager.getSubscription();
}

export async function subscribeBrowserPush(
  vapidPublicKey: string,
): Promise<SerializedBrowserPushSubscription> {
  if (!isWebPushBrowserSupported()) {
    throw new Error('当前浏览器不支持 Web Push 离线推送');
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? '浏览器通知权限已被拒绝，请在浏览器站点设置中重新允许通知'
        : '未授予浏览器通知权限',
    );
  }

  const registration = await registerPushServiceWorker();
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKey as BufferSource,
    });
  }

  const serialized = serializePushSubscription(subscription);
  if (!serialized) {
    throw new Error('无法读取浏览器推送加密密钥，请重试');
  }
  return serialized;
}

export async function unsubscribeBrowserPushAndSync(
  deleteOnServer: (endpoint: string) => Promise<unknown>,
  getSubscriptionFn: () => Promise<PushSubscription | null> = getExistingPushSubscription,
): Promise<{ unsubscribed: boolean; endpoint: string | null }> {
  const subscription = await getSubscriptionFn().catch(() => null);
  if (!subscription) {
    return { unsubscribed: false, endpoint: null };
  }
  const endpoint = subscription.endpoint;
  await Promise.allSettled([
    deleteOnServer(endpoint),
    subscription.unsubscribe(),
  ]);
  return { unsubscribed: true, endpoint };
}

export async function cleanupPushSubscriptionOnLogout(
  timeoutMs = 2000,
): Promise<void> {
  if (!isWebPushBrowserSupported()) {
    return;
  }
  const task = unsubscribeBrowserPushAndSync((endpoint) =>
    deletePushSubscription(endpoint),
  ).catch(() => undefined);

  await Promise.race([
    task,
    new Promise<void>((resolve) => {
      setTimeout(resolve, timeoutMs);
    }),
  ]);
}
