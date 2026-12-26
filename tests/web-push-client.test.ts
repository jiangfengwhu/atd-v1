import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  arrayBufferToBase64Url,
  type BrowserPushPermission,
  getBrowserNotificationPermission,
  isWebPushBrowserSupported,
  serializePushSubscription,
  subscribeBrowserNotificationPermissionChange,
  unsubscribeBrowserPushAndSync,
  urlBase64ToUint8Array,
} from '@/lib/webPush';
import {
  DEFAULT_PUSH_ALERTS,
  normalizePushAlerts,
  notificationTypeToPushAlertKey,
  validatePushAlertsPatch,
} from '../shared/web-push';

describe('Web Push client helpers and shared alert normalization', () => {
  it('round-trips base64url <-> Uint8Array conversion accurately', () => {
    const raw = new Uint8Array(65);
    raw[0] = 0x04;
    for (let i = 1; i < 65; i += 1) {
      raw[i] = (i * 17) & 0xff;
    }
    const encoded = arrayBufferToBase64Url(raw.buffer);
    assert.equal(encoded.includes('+'), false);
    assert.equal(encoded.includes('/'), false);
    assert.equal(encoded.includes('='), false);

    const decoded = urlBase64ToUint8Array(encoded);
    assert.deepEqual(Array.from(decoded), Array.from(raw));
  });

  it('detects browser Web Push support and notification permission states', () => {
    assert.equal(
      isWebPushBrowserSupported({ window: undefined, navigator: undefined }),
      false,
    );
    assert.equal(
      getBrowserNotificationPermission({
        window: undefined,
        navigator: undefined,
      }),
      'unsupported',
    );

    const mockEnv = {
      window: {
        PushManager: {},
        Notification: { permission: 'denied' },
      } as unknown as Partial<Window>,
      navigator: {
        serviceWorker: {},
      } as unknown as Partial<Navigator>,
    };
    assert.equal(isWebPushBrowserSupported(mockEnv), true);
    assert.equal(getBrowserNotificationPermission(mockEnv), 'denied');
  });

  it('serializes PushSubscription from toJSON() and falls back to getKey()', () => {
    const fromJson = serializePushSubscription({
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
      toJSON: () => ({
        endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
        keys: { p256dh: 'pub_key', auth: 'auth_key' },
      }),
    } as unknown as PushSubscription);
    assert.deepEqual(fromJson, {
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
      keys: { p256dh: 'pub_key', auth: 'auth_key' },
    });

    const pubBuf = new Uint8Array([4, 1, 2, 3]).buffer;
    const authBuf = new Uint8Array([9, 8, 7, 6]).buffer;
    const fromGetKey = serializePushSubscription({
      endpoint: 'https://fcm.googleapis.com/fcm/send/fallback',
      toJSON: () => ({}),
      getKey: (name: PushEncryptionKeyName) =>
        name === 'p256dh' ? pubBuf : authBuf,
    } as unknown as PushSubscription);
    assert.deepEqual(fromGetKey, {
      endpoint: 'https://fcm.googleapis.com/fcm/send/fallback',
      keys: {
        p256dh: arrayBufferToBase64Url(pubBuf),
        auth: arrayBufferToBase64Url(authBuf),
      },
    });
  });

  it('unsubscribes browser push subscription and syncs deletion to server', async () => {
    const deletedEndpoints: string[] = [];
    let unsubscribedCalled = false;

    const fakeSub = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/logout-device',
      unsubscribe: async () => {
        unsubscribedCalled = true;
        return true;
      },
    } as unknown as PushSubscription;

    const res = await unsubscribeBrowserPushAndSync(
      async (endpoint) => {
        deletedEndpoints.push(endpoint);
      },
      async () => fakeSub,
    );
    assert.equal(res.unsubscribed, true);
    assert.equal(
      res.endpoint,
      'https://fcm.googleapis.com/fcm/send/logout-device',
    );
    assert.equal(unsubscribedCalled, true);
    assert.deepEqual(deletedEndpoints, [
      'https://fcm.googleapis.com/fcm/send/logout-device',
    ]);
  });

  it('normalizes and validates PushAlerts patches and maps notification types', () => {
    assert.equal(notificationTypeToPushAlertKey('follow_request'), 'follow');
    assert.equal(notificationTypeToPushAlertKey('new_post'), 'new_post');
    assert.equal(notificationTypeToPushAlertKey('mention'), 'mention');

    const normalized = normalizePushAlerts({ like: true, comment: false });
    assert.equal(normalized.like, true);
    assert.equal(normalized.comment, false);
    assert.equal(normalized.dm, DEFAULT_PUSH_ALERTS.dm);

    assert.equal(validatePushAlertsPatch({ dm: false }).ok, true);
    assert.equal(validatePushAlertsPatch({}).ok, false);
    assert.equal(validatePushAlertsPatch({ unknown: true }).ok, false);
    assert.equal(validatePushAlertsPatch({ dm: 'yes' }).ok, false);
  });

  it('subscribes to navigator.permissions change events and cleans up listeners on unsubscribe', async () => {
    const windowListeners = new Map<string, Set<() => void>>();
    const docListeners = new Map<string, Set<() => void>>();
    const statusListeners = new Map<string, Set<() => void>>();

    const notificationObj = { permission: 'denied' as NotificationPermission };
    const statusObj = {
      state: 'denied' as PermissionState,
      onchange: null as (() => void) | null,
      addEventListener: (event: string, listener: () => void) => {
        if (!statusListeners.has(event)) statusListeners.set(event, new Set());
        statusListeners.get(event)?.add(listener);
      },
      removeEventListener: (event: string, listener: () => void) => {
        statusListeners.get(event)?.delete(listener);
      },
    };

    const changes: BrowserPushPermission[] = [];
    const unsubscribe = subscribeBrowserNotificationPermissionChange(
      (permission) => {
        changes.push(permission);
      },
      {
        window: {
          PushManager: {},
          Notification: notificationObj,
          addEventListener: (event: string, listener: () => void) => {
            if (!windowListeners.has(event)) {
              windowListeners.set(event, new Set());
            }
            windowListeners.get(event)?.add(listener);
          },
          removeEventListener: (event: string, listener: () => void) => {
            windowListeners.get(event)?.delete(listener);
          },
        } as unknown as Partial<Window>,
        navigator: {
          serviceWorker: {},
          permissions: {
            query: async () => statusObj as unknown as PermissionStatus,
          },
        } as unknown as Partial<Navigator>,
        document: {
          visibilityState: 'visible',
          addEventListener: (event: string, listener: () => void) => {
            if (!docListeners.has(event)) docListeners.set(event, new Set());
            docListeners.get(event)?.add(listener);
          },
          removeEventListener: (event: string, listener: () => void) => {
            docListeners.get(event)?.delete(listener);
          },
        } as unknown as Partial<Document>,
      },
    );

    // Wait for permissions.query promise to resolve
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(statusListeners.get('change')?.size, 1);

    // Trigger PermissionStatus change to prompt -> 'default'
    notificationObj.permission = 'default';
    statusObj.state = 'prompt';
    for (const listener of statusListeners.get('change') ?? []) {
      listener();
    }
    assert.deepEqual(changes, ['default']);

    // Duplicate event without actual change does not re-emit
    for (const listener of statusListeners.get('change') ?? []) {
      listener();
    }
    assert.deepEqual(changes, ['default']);

    // Trigger change to granted
    notificationObj.permission = 'granted';
    statusObj.state = 'granted';
    for (const listener of statusListeners.get('change') ?? []) {
      listener();
    }
    assert.deepEqual(changes, ['default', 'granted']);

    // Unsubscribe removes all listeners
    unsubscribe();
    assert.equal(windowListeners.get('focus')?.size ?? 0, 0);
    assert.equal(docListeners.get('visibilitychange')?.size ?? 0, 0);
    assert.equal(statusListeners.get('change')?.size ?? 0, 0);

    // Further mutations do not trigger callback
    notificationObj.permission = 'denied';
    statusObj.state = 'denied';
    unsubscribe(); // idempotent
    assert.deepEqual(changes, ['default', 'granted']);
  });

  it('falls back to window focus and document visibilitychange when permissions.query is absent or throws', async () => {
    const windowListeners = new Map<string, Set<() => void>>();
    const docListeners = new Map<string, Set<() => void>>();
    const notificationObj = { permission: 'denied' as NotificationPermission };
    const docObj = {
      visibilityState: 'hidden' as DocumentVisibilityState,
      addEventListener: (event: string, listener: () => void) => {
        if (!docListeners.has(event)) docListeners.set(event, new Set());
        docListeners.get(event)?.add(listener);
      },
      removeEventListener: (event: string, listener: () => void) => {
        docListeners.get(event)?.delete(listener);
      },
    };

    const changes: BrowserPushPermission[] = [];
    const unsubscribe = subscribeBrowserNotificationPermissionChange(
      (permission) => {
        changes.push(permission);
      },
      {
        window: {
          PushManager: {},
          Notification: notificationObj,
          addEventListener: (event: string, listener: () => void) => {
            if (!windowListeners.has(event)) {
              windowListeners.set(event, new Set());
            }
            windowListeners.get(event)?.add(listener);
          },
          removeEventListener: (event: string, listener: () => void) => {
            windowListeners.get(event)?.delete(listener);
          },
        } as unknown as Partial<Window>,
        navigator: {
          serviceWorker: {},
          permissions: {
            query: () => {
              throw new TypeError('notifications permission query unsupported');
            },
          },
        } as unknown as Partial<Navigator>,
        document: docObj as unknown as Partial<Document>,
      },
    );

    // Hidden visibilitychange should not trigger check
    notificationObj.permission = 'granted';
    for (const listener of docListeners.get('visibilitychange') ?? []) {
      listener();
    }
    assert.deepEqual(changes, []);

    // Visible visibilitychange detects granted permission
    docObj.visibilityState = 'visible';
    for (const listener of docListeners.get('visibilitychange') ?? []) {
      listener();
    }
    assert.deepEqual(changes, ['granted']);

    // Window focus detects subsequent change back to default
    notificationObj.permission = 'default';
    for (const listener of windowListeners.get('focus') ?? []) {
      listener();
    }
    assert.deepEqual(changes, ['granted', 'default']);

    unsubscribe();
    assert.equal(windowListeners.get('focus')?.size ?? 0, 0);
    assert.equal(docListeners.get('visibilitychange')?.size ?? 0, 0);
  });

  it('does not attach PermissionStatus listener if unsubscribed before permissions.query resolves', async () => {
    let resolveQuery!: (status: PermissionStatus) => void;
    let addedListener = false;

    const statusObj = {
      state: 'granted' as PermissionState,
      onchange: null as (() => void) | null,
      addEventListener: () => {
        addedListener = true;
      },
      removeEventListener: () => {},
    };

    const changes: BrowserPushPermission[] = [];
    const unsubscribe = subscribeBrowserNotificationPermissionChange(
      (permission) => {
        changes.push(permission);
      },
      {
        window: {
          PushManager: {},
          Notification: { permission: 'denied' },
        } as unknown as Partial<Window>,
        navigator: {
          serviceWorker: {},
          permissions: {
            query: () =>
              new Promise<PermissionStatus>((resolve) => {
                resolveQuery = resolve;
              }),
          },
        } as unknown as Partial<Navigator>,
        document: undefined,
      },
    );

    unsubscribe();
    resolveQuery(statusObj as unknown as PermissionStatus);
    await Promise.resolve();
    await Promise.resolve();

    assert.equal(addedListener, false);
    assert.equal(statusObj.onchange, null);
    assert.deepEqual(changes, []);
  });
});
