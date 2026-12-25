import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  arrayBufferToBase64Url,
  getBrowserNotificationPermission,
  isWebPushBrowserSupported,
  serializePushSubscription,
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
});
