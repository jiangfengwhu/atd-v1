import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_PUSH_ALERTS,
  type PushAlertKey,
  type PushAlerts,
} from '@shared/web-push';
import {
  createPushAlertsController,
  type PushAlertsControllerState,
} from '@/lib/pushAlertsQueue';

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

describe('createPushAlertsController', () => {
  it('serializes rapid toggles as single-key patches and preserves queued optimistic state', async () => {
    const requests: Array<{
      patch: Partial<PushAlerts>;
      key: PushAlertKey;
      targetValue: boolean;
      deferred: ReturnType<typeof createDeferred<PushAlerts>>;
    }> = [];
    const committedHistory: PushAlerts[] = [];
    let latestState: PushAlertsControllerState = {
      alerts: { ...DEFAULT_PUSH_ALERTS },
      savingKeys: {},
    };

    const controller = createPushAlertsController({
      initialAlerts: DEFAULT_PUSH_ALERTS,
      saveAlert: (patch, key, targetValue) => {
        const deferred = createDeferred<PushAlerts>();
        requests.push({ patch: { ...patch }, key, targetValue, deferred });
        return deferred.promise;
      },
      onCommitted: (alerts) => {
        committedHistory.push({ ...alerts });
      },
      onStateChange: (state) => {
        latestState = state;
      },
    });

    assert.equal(controller.toggle('dm'), true);
    // Same key while saving is rejected
    assert.equal(controller.toggle('dm'), false);
    // Different key can be queued immediately
    assert.equal(controller.toggle('like'), true);
    // Same queued key is also rejected
    assert.equal(controller.toggle('like'), false);

    assert.equal(requests.length, 1);
    assert.deepEqual(requests[0].patch, { dm: false });
    assert.equal(latestState.alerts.dm, false);
    assert.equal(latestState.alerts.like, true);
    assert.deepEqual(latestState.savingKeys, { dm: true, like: true });

    // Resolve first request (server still has like=false); queued optimistic like=true must stay intact
    requests[0].deferred.resolve({
      ...DEFAULT_PUSH_ALERTS,
      dm: false,
      like: false,
    });
    await flushMicrotasks();

    assert.equal(committedHistory.length, 1);
    assert.equal(requests.length, 2);
    assert.deepEqual(requests[1].patch, { like: true });
    assert.equal(latestState.alerts.dm, false);
    assert.equal(latestState.alerts.like, true);
    assert.deepEqual(latestState.savingKeys, { like: true });

    requests[1].deferred.resolve({
      ...DEFAULT_PUSH_ALERTS,
      dm: false,
      like: true,
    });
    await flushMicrotasks();

    assert.equal(committedHistory.length, 2);
    assert.equal(latestState.alerts.dm, false);
    assert.equal(latestState.alerts.like, true);
    assert.deepEqual(latestState.savingKeys, {});
  });

  it('rolls back only the failed first key while preserving the subsequent queued toggle', async () => {
    const requests: Array<{
      patch: Partial<PushAlerts>;
      deferred: ReturnType<typeof createDeferred<PushAlerts>>;
    }> = [];
    const errors: Array<{ error: unknown; key: PushAlertKey }> = [];
    let latestState: PushAlertsControllerState = {
      alerts: { ...DEFAULT_PUSH_ALERTS },
      savingKeys: {},
    };

    const controller = createPushAlertsController({
      initialAlerts: DEFAULT_PUSH_ALERTS,
      saveAlert: (patch) => {
        const deferred = createDeferred<PushAlerts>();
        requests.push({ patch: { ...patch }, deferred });
        return deferred.promise;
      },
      onStateChange: (state) => {
        latestState = state;
      },
      onError: (error, key) => {
        errors.push({ error, key });
      },
    });

    controller.toggle('dm'); // true -> false
    controller.toggle('like'); // false -> true

    const boom = new Error('保存私信推送开关失败');
    requests[0].deferred.reject(boom);
    await flushMicrotasks();

    assert.equal(errors.length, 1);
    assert.equal(errors[0].key, 'dm');
    assert.equal(errors[0].error, boom);
    // Only dm rolled back to true; like remains optimistically true and in flight
    assert.equal(latestState.alerts.dm, true);
    assert.equal(latestState.alerts.like, true);
    assert.deepEqual(latestState.savingKeys, { like: true });

    assert.equal(requests.length, 2);
    assert.deepEqual(requests[1].patch, { like: true });

    requests[1].deferred.resolve({
      ...DEFAULT_PUSH_ALERTS,
      dm: true,
      like: true,
    });
    await flushMicrotasks();

    assert.equal(latestState.alerts.dm, true);
    assert.equal(latestState.alerts.like, true);
    assert.deepEqual(latestState.savingKeys, {});
  });

  it('rolls back only the failed second key while keeping the saved first key', async () => {
    const requests: Array<{
      patch: Partial<PushAlerts>;
      deferred: ReturnType<typeof createDeferred<PushAlerts>>;
    }> = [];
    const errors: Array<{ error: unknown; key: PushAlertKey }> = [];
    let latestState: PushAlertsControllerState = {
      alerts: { ...DEFAULT_PUSH_ALERTS },
      savingKeys: {},
    };

    const controller = createPushAlertsController({
      initialAlerts: DEFAULT_PUSH_ALERTS,
      saveAlert: (patch) => {
        const deferred = createDeferred<PushAlerts>();
        requests.push({ patch: { ...patch }, deferred });
        return deferred.promise;
      },
      onStateChange: (state) => {
        latestState = state;
      },
      onError: (error, key) => {
        errors.push({ error, key });
      },
    });

    controller.toggle('dm'); // true -> false
    controller.toggle('new_post'); // true -> false

    requests[0].deferred.resolve({
      ...DEFAULT_PUSH_ALERTS,
      dm: false,
    });
    await flushMicrotasks();

    requests[1].deferred.reject(new Error('新帖提醒保存失败'));
    await flushMicrotasks();

    assert.equal(errors.length, 1);
    assert.equal(errors[0].key, 'new_post');
    assert.equal(latestState.alerts.dm, false);
    assert.equal(latestState.alerts.new_post, true);
    assert.deepEqual(latestState.savingKeys, {});
  });

  it('ignores stale in-flight resolve and reject callbacks after reset()', async () => {
    const requests: Array<{
      deferred: ReturnType<typeof createDeferred<PushAlerts>>;
    }> = [];
    const errors: Array<{ error: unknown; key: PushAlertKey }> = [];
    const committedHistory: PushAlerts[] = [];
    let latestState: PushAlertsControllerState = {
      alerts: { ...DEFAULT_PUSH_ALERTS },
      savingKeys: {},
    };

    const controller = createPushAlertsController({
      initialAlerts: DEFAULT_PUSH_ALERTS,
      saveAlert: () => {
        const deferred = createDeferred<PushAlerts>();
        requests.push({ deferred });
        return deferred.promise;
      },
      onCommitted: (alerts) => {
        committedHistory.push({ ...alerts });
      },
      onStateChange: (state) => {
        latestState = state;
      },
      onError: (error, key) => {
        errors.push({ error, key });
      },
    });

    controller.toggle('dm');
    controller.toggle('like');
    assert.equal(requests.length, 1);

    const nextServerAlerts: PushAlerts = {
      ...DEFAULT_PUSH_ALERTS,
      mention: false,
      repost: true,
    };
    controller.reset(nextServerAlerts);

    // Late resolution from previous session must be discarded
    requests[0].deferred.resolve({ ...DEFAULT_PUSH_ALERTS, dm: false });
    await flushMicrotasks();

    assert.deepEqual(latestState.alerts, nextServerAlerts);
    assert.deepEqual(latestState.savingKeys, {});
    assert.equal(committedHistory.length, 0);
    assert.equal(errors.length, 0);
    // Queued task from previous session must not run
    assert.equal(requests.length, 1);

    // Also verify late rejection is discarded after reset() without args
    controller.toggle('dm');
    assert.equal(requests.length, 2);
    controller.reset();
    requests[1].deferred.reject(new Error('stale error'));
    await flushMicrotasks();

    assert.deepEqual(latestState.alerts, nextServerAlerts);
    assert.deepEqual(latestState.savingKeys, {});
    assert.equal(errors.length, 0);
  });

  it('blocks enqueueing when canEnqueue returns false (e.g. master switch toggling)', () => {
    let allowEnqueue = false;
    let saveCalls = 0;

    const controller = createPushAlertsController({
      initialAlerts: DEFAULT_PUSH_ALERTS,
      canEnqueue: () => allowEnqueue,
      saveAlert: async () => {
        saveCalls += 1;
        return { ...DEFAULT_PUSH_ALERTS };
      },
      onStateChange: () => {},
    });

    assert.equal(controller.toggle('dm'), false);
    assert.equal(controller.setValue('like', true), false);
    assert.equal(saveCalls, 0);

    allowEnqueue = true;
    assert.equal(controller.setValue('dm', true), false); // no-op for same value
    assert.equal(controller.toggle('dm'), true);
    assert.equal(saveCalls, 1);
  });

  it('invokes onCommitted before onStateChange when a save succeeds', async () => {
    const events: string[] = [];
    const deferred = createDeferred<PushAlerts>();

    const controller = createPushAlertsController({
      initialAlerts: DEFAULT_PUSH_ALERTS,
      saveAlert: () => deferred.promise,
      onCommitted: (alerts) => {
        events.push(`committed:dm=${String(alerts.dm)}`);
      },
      onStateChange: (state) => {
        events.push(
          `state:dm=${String(state.alerts.dm)}:saving=${String(Boolean(state.savingKeys.dm))}`,
        );
      },
    });

    assert.equal(controller.toggle('dm'), true);
    assert.deepEqual(events, ['state:dm=false:saving=true']);

    deferred.resolve({
      ...DEFAULT_PUSH_ALERTS,
      dm: false,
    });
    await flushMicrotasks();

    assert.deepEqual(events, [
      'state:dm=false:saving=true',
      'committed:dm=false',
      'state:dm=false:saving=false',
    ]);
  });
});
