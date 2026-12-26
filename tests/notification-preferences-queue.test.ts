import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { NotificationPreferences } from '@/lib/api';
import {
  createNotificationPreferencesController,
  type NotificationPreferenceKey,
  type NotificationPreferencesControllerState,
} from '@/lib/notificationPreferencesQueue';

const BASE_PREFS: NotificationPreferences = {
  like: true,
  comment: true,
  mention: true,
  repost: true,
  quote: true,
  follow: true,
  newPost: true,
  poll: true,
  postEdit: true,
  onlyFromFollowing: false,
  forNotFollowing: 'accept',
  forNotFollowers: 'accept',
  forNewAccounts: 'accept',
  forNoAvatar: 'accept',
};

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flushMicrotasks() {
  for (let i = 0; i < 6; i += 1) {
    await Promise.resolve();
  }
}

describe('createNotificationPreferencesController', () => {
  it('serializes rapid toggles across different keys and prevents stale responses from overwriting newer toggles', async () => {
    const requests: Array<{
      payload: NotificationPreferences;
      deferred: ReturnType<typeof createDeferred<NotificationPreferences>>;
    }> = [];
    let latestState: NotificationPreferencesControllerState = {
      preferences: { ...BASE_PREFS },
      savingKeys: {},
    };

    const controller = createNotificationPreferencesController({
      initialPreferences: BASE_PREFS,
      savePreferences: (next) => {
        const deferred = createDeferred<NotificationPreferences>();
        requests.push({ payload: { ...next }, deferred });
        return deferred.promise;
      },
      onStateChange: (state) => {
        latestState = state;
      },
    });

    assert.equal(controller.toggle('like'), true);
    // Same key while saving is rejected
    assert.equal(controller.toggle('like'), false);
    // Different key can be toggled immediately without being locked
    assert.equal(controller.toggle('onlyFromFollowing'), true);

    assert.equal(requests.length, 1);
    assert.deepEqual(requests[0].payload, {
      ...BASE_PREFS,
      like: false,
    });
    assert.deepEqual(latestState?.preferences, {
      ...BASE_PREFS,
      like: false,
      onlyFromFollowing: true,
      forNotFollowing: 'drop',
    });
    assert.deepEqual(latestState?.savingKeys, {
      like: true,
      onlyFromFollowing: true,
    });

    // Resolve first request; second optimistic toggle must remain intact
    requests[0].deferred.resolve({ ...BASE_PREFS, like: false });
    await flushMicrotasks();

    assert.equal(requests.length, 2);
    // Second request must build on server-confirmed snapshot from first request
    assert.deepEqual(requests[1].payload, {
      ...BASE_PREFS,
      like: false,
      onlyFromFollowing: true,
      forNotFollowing: 'drop',
    });
    assert.equal(latestState?.preferences.like, false);
    assert.equal(latestState?.preferences.onlyFromFollowing, true);
    assert.equal(latestState?.preferences.forNotFollowing, 'drop');
    assert.deepEqual(latestState?.savingKeys, {
      onlyFromFollowing: true,
    });

    requests[1].deferred.resolve({
      ...BASE_PREFS,
      like: false,
      onlyFromFollowing: true,
      forNotFollowing: 'drop',
    });
    await flushMicrotasks();

    assert.deepEqual(latestState?.preferences, {
      ...BASE_PREFS,
      like: false,
      onlyFromFollowing: true,
      forNotFollowing: 'drop',
    });
    assert.deepEqual(latestState?.savingKeys, {});
  });

  it('rolls back only the failed key while preserving subsequent queued toggles that succeed', async () => {
    const requests: Array<{
      payload: NotificationPreferences;
      deferred: ReturnType<typeof createDeferred<NotificationPreferences>>;
    }> = [];
    const errors: Array<{ error: unknown; key: NotificationPreferenceKey }> =
      [];
    let latestState: NotificationPreferencesControllerState = {
      preferences: { ...BASE_PREFS },
      savingKeys: {},
    };

    const controller = createNotificationPreferencesController({
      initialPreferences: BASE_PREFS,
      savePreferences: (next) => {
        const deferred = createDeferred<NotificationPreferences>();
        requests.push({ payload: { ...next }, deferred });
        return deferred.promise;
      },
      onStateChange: (state) => {
        latestState = state;
      },
      onError: (error, key) => {
        errors.push({ error, key });
      },
    });

    controller.toggle('like');
    controller.toggle('comment');

    // First request fails -> only 'like' reverts, 'comment' still runs
    const boom = new Error('保存点赞偏好失败');
    requests[0].deferred.reject(boom);
    await flushMicrotasks();

    assert.equal(errors.length, 1);
    assert.equal(errors[0].key, 'like');
    assert.equal(errors[0].error, boom);
    assert.equal(latestState?.preferences.like, true);
    assert.equal(latestState?.preferences.comment, false);
    assert.deepEqual(latestState?.savingKeys, { comment: true });

    // Second request builds on committed state (like=true) + comment=false
    assert.equal(requests.length, 2);
    assert.deepEqual(requests[1].payload, {
      ...BASE_PREFS,
      like: true,
      comment: false,
    });

    requests[1].deferred.resolve({
      ...BASE_PREFS,
      like: true,
      comment: false,
    });
    await flushMicrotasks();

    assert.deepEqual(latestState?.preferences, {
      ...BASE_PREFS,
      like: true,
      comment: false,
    });
    assert.deepEqual(latestState?.savingKeys, {});
  });

  it('rolls back only the second key when the first succeeds and the second fails', async () => {
    const requests: Array<{
      payload: NotificationPreferences;
      deferred: ReturnType<typeof createDeferred<NotificationPreferences>>;
    }> = [];
    const errors: Array<{ error: unknown; key: NotificationPreferenceKey }> =
      [];
    let latestState: NotificationPreferencesControllerState = {
      preferences: { ...BASE_PREFS },
      savingKeys: {},
    };

    const controller = createNotificationPreferencesController({
      initialPreferences: BASE_PREFS,
      savePreferences: (next) => {
        const deferred = createDeferred<NotificationPreferences>();
        requests.push({ payload: { ...next }, deferred });
        return deferred.promise;
      },
      onStateChange: (state) => {
        latestState = state;
      },
      onError: (error, key) => {
        errors.push({ error, key });
      },
    });

    controller.toggle('like');
    controller.toggle('repost');

    requests[0].deferred.resolve({ ...BASE_PREFS, like: false });
    await flushMicrotasks();

    requests[1].deferred.reject(new Error('转发保存失败'));
    await flushMicrotasks();

    assert.equal(errors.length, 1);
    assert.equal(errors[0].key, 'repost');
    // 'like' remains false (saved), 'repost' rolled back to true
    assert.deepEqual(latestState?.preferences, {
      ...BASE_PREFS,
      like: false,
      repost: true,
    });
    assert.deepEqual(latestState?.savingKeys, {});
  });

  it('ignores stale in-flight responses after reset()', async () => {
    const requests: Array<{
      deferred: ReturnType<typeof createDeferred<NotificationPreferences>>;
    }> = [];
    let latestState: NotificationPreferencesControllerState = {
      preferences: { ...BASE_PREFS },
      savingKeys: {},
    };

    const controller = createNotificationPreferencesController({
      initialPreferences: BASE_PREFS,
      savePreferences: () => {
        const deferred = createDeferred<NotificationPreferences>();
        requests.push({ deferred });
        return deferred.promise;
      },
      onStateChange: (state) => {
        latestState = state;
      },
    });

    controller.toggle('like');
    assert.equal(requests.length, 1);

    const reloadedPrefs: NotificationPreferences = {
      ...BASE_PREFS,
      follow: false,
      onlyFromFollowing: true,
    };
    controller.reset(reloadedPrefs);

    // Late resolution from previous session must be ignored
    requests[0].deferred.resolve({ ...BASE_PREFS, like: false });
    await flushMicrotasks();

    assert.deepEqual(latestState?.preferences, reloadedPrefs);
    assert.deepEqual(latestState?.savingKeys, {});
  });

  it('serializes multi-value policy setValue calls, syncs onlyFromFollowing, and rolls back only failed policy keys', async () => {
    const requests: Array<{
      payload: NotificationPreferences;
      deferred: ReturnType<typeof createDeferred<NotificationPreferences>>;
    }> = [];
    const errors: Array<{ error: unknown; key: NotificationPreferenceKey }> =
      [];
    let latestState: NotificationPreferencesControllerState = {
      preferences: { ...BASE_PREFS },
      savingKeys: {},
    };

    const controller = createNotificationPreferencesController({
      initialPreferences: BASE_PREFS,
      savePreferences: (next) => {
        const deferred = createDeferred<NotificationPreferences>();
        requests.push({ payload: { ...next }, deferred });
        return deferred.promise;
      },
      onStateChange: (state) => {
        latestState = state;
      },
      onError: (error, key) => {
        errors.push({ error, key });
      },
    });

    // Setting same value is a no-op
    assert.equal(controller.setValue('forNotFollowing', 'accept'), false);
    assert.equal(requests.length, 0);

    // Rapidly set multiple source policy dimensions
    assert.equal(controller.setValue('forNotFollowing', 'filter'), true);
    // Same key while saving is locked
    assert.equal(controller.setValue('forNotFollowing', 'drop'), false);
    // Different policy keys can be queued immediately
    assert.equal(controller.setValue('forNoAvatar', 'drop'), true);
    assert.equal(controller.setValue('forNewAccounts', 'filter'), true);

    assert.equal(requests.length, 1);
    assert.equal(requests[0].payload.forNotFollowing, 'filter');
    assert.equal(requests[0].payload.onlyFromFollowing, false);
    assert.equal(latestState.preferences.forNotFollowing, 'filter');
    assert.equal(latestState.preferences.forNoAvatar, 'drop');
    assert.equal(latestState.preferences.forNewAccounts, 'filter');
    assert.deepEqual(latestState.savingKeys, {
      forNotFollowing: true,
      forNoAvatar: true,
      forNewAccounts: true,
    });

    // First succeeds
    requests[0].deferred.resolve({
      ...BASE_PREFS,
      forNotFollowing: 'filter',
      onlyFromFollowing: false,
    });
    await flushMicrotasks();

    assert.equal(requests.length, 2);
    assert.equal(requests[1].payload.forNotFollowing, 'filter');
    assert.equal(requests[1].payload.forNoAvatar, 'drop');

    // Second fails -> only forNoAvatar rolls back to 'accept', third proceeds
    const failErr = new Error('保存无头像策略失败');
    requests[1].deferred.reject(failErr);
    await flushMicrotasks();

    assert.equal(errors.length, 1);
    assert.equal(errors[0].key, 'forNoAvatar');
    assert.equal(latestState.preferences.forNoAvatar, 'accept');
    assert.equal(latestState.preferences.forNotFollowing, 'filter');
    assert.equal(latestState.preferences.forNewAccounts, 'filter');

    // Third builds on committed state (forNotFollowing='filter', forNoAvatar='accept')
    assert.equal(requests.length, 3);
    assert.equal(requests[2].payload.forNotFollowing, 'filter');
    assert.equal(requests[2].payload.forNoAvatar, 'accept');
    assert.equal(requests[2].payload.forNewAccounts, 'filter');

    requests[2].deferred.resolve({
      ...BASE_PREFS,
      forNotFollowing: 'filter',
      forNoAvatar: 'accept',
      forNewAccounts: 'filter',
    });
    await flushMicrotasks();

    assert.equal(latestState.preferences.forNotFollowing, 'filter');
    assert.equal(latestState.preferences.forNoAvatar, 'accept');
    assert.equal(latestState.preferences.forNewAccounts, 'filter');
    assert.deepEqual(latestState.savingKeys, {});
  });
});
