import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { createFrameCoalescedScheduler } from '../client/src/hooks/useMediaUploadQueue';
import type {
  UnauthorizedEvent,
  UploadedImageResponse,
  UploadImageOptions,
} from '../client/src/lib/api';
import {
  ApiError,
  resetUnauthorizedThrottle,
  subscribeUnauthorized,
  UPLOAD_PROGRESS_THROTTLE_MS,
  uploadImage,
} from '../client/src/lib/apiClient';
import { MAX_IMAGE_EXPORT_BYTES } from '../client/src/lib/image-crop';
import { MediaUploadQueueController } from '../client/src/lib/mediaUploadQueue';

interface MockXhrInstance {
  method: string;
  url: string;
  withCredentials: boolean;
  status: number;
  responseText: string;
  aborted: boolean;
  sentBody: unknown;
  upload: {
    onprogress:
      | ((event: {
          lengthComputable: boolean;
          loaded: number;
          total: number;
        }) => void)
      | null;
  };
  onload: (() => void) | null;
  onerror: (() => void) | null;
  onabort: (() => void) | null;
  ontimeout: (() => void) | null;
  open: (method: string, url: string) => void;
  send: (body: unknown) => void;
  abort: () => void;
}

function makeFile(name: string, type = 'image/png', sizeBytes = 1024): File {
  const buf = new Uint8Array(sizeBytes);
  return new File([buf], name, { type });
}

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('api.uploadImage (XMLHttpRequest progress, abort, timeout, error handling)', () => {
  const originalXhr = globalThis.XMLHttpRequest;
  const originalNavigator = globalThis.navigator;
  let navigatorOnline = true;
  let xhrInstances: MockXhrInstance[] = [];

  class FakeXMLHttpRequest implements MockXhrInstance {
    method = '';
    url = '';
    withCredentials = false;
    status = 0;
    responseText = '';
    aborted = false;
    sentBody: unknown = null;
    upload: MockXhrInstance['upload'] = { onprogress: null };
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onabort: (() => void) | null = null;
    ontimeout: (() => void) | null = null;

    constructor() {
      xhrInstances.push(this);
    }

    open(method: string, url: string) {
      this.method = method;
      this.url = url;
    }

    send(body: unknown) {
      this.sentBody = body;
    }

    abort() {
      this.aborted = true;
      this.onabort?.();
    }
  }

  beforeEach(() => {
    navigatorOnline = true;
    xhrInstances = [];
    resetUnauthorizedThrottle();
    Object.defineProperty(globalThis, 'XMLHttpRequest', {
      value: FakeXMLHttpRequest,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        get onLine() {
          return navigatorOnline;
        },
      },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'XMLHttpRequest', {
      value: originalXhr,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
      writable: true,
    });
    resetUnauthorizedThrottle();
  });

  it('reports upload progress, sets withCredentials, and resolves uploaded JSON', async () => {
    const file = makeFile('photo.png', 'image/png', 2048);
    const progressEvents: number[] = [];
    const originalNow = Date.now;
    let fakeNow = 10_000;
    Date.now = () => fakeNow;

    try {
      const promise = uploadImage(file, {
        onProgress: (pct) => progressEvents.push(pct),
      });

      assert.equal(xhrInstances.length, 1);
      const xhr = xhrInstances[0];
      assert.equal(xhr.method, 'POST');
      assert.equal(xhr.url, '/api/uploads');
      assert.equal(xhr.withCredentials, true);
      assert.ok(xhr.sentBody instanceof FormData);

      xhr.upload.onprogress?.({
        lengthComputable: true,
        loaded: 512,
        total: 2048,
      });
      fakeNow += UPLOAD_PROGRESS_THROTTLE_MS;
      xhr.upload.onprogress?.({
        lengthComputable: true,
        loaded: 1536,
        total: 2048,
      });
      xhr.upload.onprogress?.({
        lengthComputable: true,
        loaded: 2048,
        total: 2048,
      });

      xhr.status = 201;
      xhr.responseText = JSON.stringify({
        ok: true,
        id: 'asset_123',
        url: '/api/uploads/asset_123',
        mimeType: 'image/png',
        sizeBytes: 2048,
      });
      xhr.onload?.();

      const res = await promise;
      assert.deepEqual(progressEvents, [25, 75, 100]);
      assert.deepEqual(res, {
        ok: true,
        id: 'asset_123',
        url: '/api/uploads/asset_123',
        mimeType: 'image/png',
        sizeBytes: 2048,
      });
    } finally {
      Date.now = originalNow;
    }
  });

  it('deduplicates repeated percentages and throttles high-frequency progress events over a 2s window', async () => {
    const file = makeFile('large.png', 'image/png', 2000);
    const progressEvents: number[] = [];
    const originalNow = Date.now;
    let fakeNow = 50_000;
    Date.now = () => fakeNow;

    try {
      const promise = uploadImage(file, {
        onProgress: (pct) => progressEvents.push(pct),
      });
      const xhr = xhrInstances[0];

      // Simulate 100 progress events at 20ms intervals (2s total), including repeated rounded percentages
      for (let i = 0; i < 100; i += 1) {
        const loaded = i === 99 ? 2000 : Math.floor(Math.floor(i / 2) * 2 * 20);
        xhr.upload.onprogress?.({
          lengthComputable: true,
          loaded,
          total: 2000,
        });
        fakeNow += 20;
      }

      // Duplicate 100% should also be ignored
      xhr.upload.onprogress?.({
        lengthComputable: true,
        loaded: 2000,
        total: 2000,
      });

      xhr.status = 201;
      xhr.responseText = JSON.stringify({
        ok: true,
        id: 'asset_large',
        url: '/api/uploads/asset_large',
        mimeType: 'image/png',
        sizeBytes: 2000,
      });
      xhr.onload?.();

      await promise;

      assert.equal(progressEvents[0], 0);
      assert.equal(progressEvents[progressEvents.length - 1], 100);
      assert.ok(
        progressEvents.length <= 21,
        `expected <= 21 throttled progress events over 2s window, got ${progressEvents.length}`,
      );
      for (let i = 1; i < progressEvents.length; i += 1) {
        assert.notEqual(
          progressEvents[i],
          progressEvents[i - 1],
          'progress events must not contain consecutive duplicates',
        );
      }
    } finally {
      Date.now = originalNow;
    }
  });

  it('always delivers terminal 0% and 100% on fast uploads and isolates throttle state across uploads', async () => {
    const originalNow = Date.now;
    let fakeNow = 80_000;
    Date.now = () => fakeNow;

    try {
      const fastEvents: number[] = [];
      const p1 = uploadImage(makeFile('fast.png', 'image/png', 1000), {
        onProgress: (pct) => fastEvents.push(pct),
      });
      const xhr1 = xhrInstances[0];
      xhr1.upload.onprogress?.({
        lengthComputable: true,
        loaded: 0,
        total: 1000,
      });
      fakeNow += 5;
      xhr1.upload.onprogress?.({
        lengthComputable: true,
        loaded: 400,
        total: 1000,
      });
      fakeNow += 5;
      xhr1.upload.onprogress?.({
        lengthComputable: true,
        loaded: 1000,
        total: 1000,
      });
      xhr1.status = 201;
      xhr1.responseText = JSON.stringify({
        ok: true,
        id: 'fast_1',
        url: '/api/uploads/fast_1',
        mimeType: 'image/png',
        sizeBytes: 1000,
      });
      xhr1.onload?.();
      await p1;
      assert.deepEqual(fastEvents, [0, 100]);

      // Second upload immediately at the same timestamp must not be throttled by first upload
      const secondEvents: number[] = [];
      const p2 = uploadImage(makeFile('second.png', 'image/png', 1000), {
        onProgress: (pct) => secondEvents.push(pct),
      });
      const xhr2 = xhrInstances[1];
      xhr2.upload.onprogress?.({
        lengthComputable: true,
        loaded: 150,
        total: 1000,
      });
      xhr2.status = 201;
      xhr2.responseText = JSON.stringify({
        ok: true,
        id: 'fast_2',
        url: '/api/uploads/fast_2',
        mimeType: 'image/png',
        sizeBytes: 1000,
      });
      xhr2.onload?.();
      await p2;
      assert.deepEqual(secondEvents, [15]);
    } finally {
      Date.now = originalNow;
    }
  });

  it('rejects malformed 200 upload responses with ApiError(kind=server)', async () => {
    const cases: Array<{ label: string; responseText: string }> = [
      { label: 'empty body', responseText: '' },
      { label: 'invalid JSON / HTML', responseText: '<html>ok</html>' },
      {
        label: 'missing url field',
        responseText: JSON.stringify({
          ok: true,
          id: 'asset_missing_url',
          mimeType: 'image/png',
          sizeBytes: 1024,
        }),
      },
      {
        label: 'invalid field type',
        responseText: JSON.stringify({
          ok: true,
          id: 'asset_bad_size',
          url: '/api/uploads/asset_bad_size',
          mimeType: 'image/png',
          sizeBytes: '1024',
        }),
      },
    ];

    for (const [index, testCase] of cases.entries()) {
      const promise = uploadImage(makeFile(`malformed-${index}.png`));
      const xhr = xhrInstances[xhrInstances.length - 1];
      xhr.status = 200;
      xhr.responseText = testCase.responseText;
      xhr.onload?.();

      await assert.rejects(
        () => promise,
        (err: unknown) => {
          assert.ok(
            err instanceof ApiError,
            `expected ApiError for ${testCase.label}`,
          );
          assert.equal(err.kind, 'server');
          assert.equal(err.status, 200);
          assert.equal(err.message, '上传响应格式无效');
          return true;
        },
      );
    }
  });

  it('aborts in-flight XHR immediately when AbortSignal fires and rejects with kind=aborted', async () => {
    const file = makeFile('cancel-me.png');
    const controller = new AbortController();

    const promise = uploadImage(file, { signal: controller.signal });
    assert.equal(xhrInstances.length, 1);
    const xhr = xhrInstances[0];

    controller.abort();
    assert.equal(xhr.aborted, true);

    await assert.rejects(
      () => promise,
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.kind, 'aborted');
        assert.equal(err.status, 0);
        return true;
      },
    );
  });

  it('rejects immediately on offline state without creating XHR', async () => {
    navigatorOnline = false;
    const file = makeFile('offline.png');

    await assert.rejects(
      () => uploadImage(file),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.kind, 'offline');
        return true;
      },
    );
    assert.equal(xhrInstances.length, 0);
  });

  it('rejects with timeout and aborts XHR when exceeding timeoutMs', async () => {
    const file = makeFile('slow.png');
    const promise = uploadImage(file, { timeoutMs: 20 });
    assert.equal(xhrInstances.length, 1);
    const xhr = xhrInstances[0];

    await assert.rejects(
      () => promise,
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.kind, 'timeout');
        return true;
      },
    );
    assert.equal(xhr.aborted, true);
  });

  it('dispatches unauthorized event on 401 and normalizes server errors', async () => {
    const events: UnauthorizedEvent[] = [];
    const unsub = subscribeUnauthorized('community', (ev) => events.push(ev));

    try {
      const p401 = uploadImage(makeFile('unauth.png'));
      const xhr1 = xhrInstances[0];
      xhr1.status = 401;
      xhr1.responseText = JSON.stringify({ error: '请先登录后再上传图片' });
      xhr1.onload?.();

      await assert.rejects(
        () => p401,
        (err: unknown) => {
          assert.ok(err instanceof ApiError);
          assert.equal(err.kind, 'unauthorized');
          assert.equal(err.status, 401);
          assert.equal(err.message, '请先登录后再上传图片');
          return true;
        },
      );
      assert.equal(events.length, 1);

      const p500 = uploadImage(makeFile('boom.png'));
      const xhr2 = xhrInstances[1];
      xhr2.status = 500;
      xhr2.responseText = JSON.stringify({ error: '存储写入失败' });
      xhr2.onload?.();

      await assert.rejects(
        () => p500,
        (err: unknown) => {
          assert.ok(err instanceof ApiError);
          assert.equal(err.kind, 'server');
          assert.equal(err.status, 500);
          assert.equal(err.message, '存储写入失败');
          return true;
        },
      );
    } finally {
      unsub();
    }
  });
});

interface DeferredUpload {
  file: File;
  options?: UploadImageOptions;
  resolve: (res: UploadedImageResponse) => void;
  reject: (err: unknown) => void;
}

describe('MediaUploadQueueController state machine', () => {
  it('enforces max concurrency of 2, updates progress, and finishes all queued items', async () => {
    const deferreds: DeferredUpload[] = [];
    let maxObservedConcurrency = 0;
    let activeCount = 0;

    const controller = new MediaUploadQueueController({
      maxConcurrency: 2,
      createObjectUrl: (f) => `blob:${f.name}`,
      revokeObjectUrl: () => {},
      uploadFn: (file, options) =>
        new Promise<UploadedImageResponse>((resolve, reject) => {
          activeCount += 1;
          maxObservedConcurrency = Math.max(
            maxObservedConcurrency,
            activeCount,
          );
          deferreds.push({
            file,
            options,
            resolve: (res) => {
              activeCount -= 1;
              resolve(res);
            },
            reject: (err) => {
              activeCount -= 1;
              reject(err);
            },
          });
        }),
    });

    controller.enqueueFiles([
      makeFile('a.png'),
      makeFile('b.png'),
      makeFile('c.png'),
      makeFile('d.png'),
    ]);

    assert.equal(deferreds.length, 2);
    assert.equal(maxObservedConcurrency, 2);
    assert.deepEqual(
      controller.getSnapshot().map((i) => i.status),
      ['uploading', 'uploading', 'queued', 'queued'],
    );

    // Emit progress on first two items
    deferreds[0].options?.onProgress?.(42);
    deferreds[1].options?.onProgress?.(70);
    assert.equal(controller.getSnapshot()[0].progress, 42);
    assert.equal(controller.getSnapshot()[1].progress, 70);

    // Complete first item -> third item starts immediately
    deferreds[0].resolve({
      ok: true,
      id: 'id_a',
      url: '/api/uploads/id_a',
      mimeType: 'image/png',
      sizeBytes: 1024,
    });
    await flushMicrotasks();

    assert.equal(deferreds.length, 3);
    assert.equal(maxObservedConcurrency, 2);
    assert.equal(controller.getSnapshot()[0].status, 'uploaded');
    assert.equal(controller.getSnapshot()[0].uploadedUrl, '/api/uploads/id_a');
    assert.equal(controller.getSnapshot()[2].status, 'uploading');

    // Complete remaining items
    deferreds[1].resolve({
      ok: true,
      id: 'id_b',
      url: '/api/uploads/id_b',
      mimeType: 'image/png',
      sizeBytes: 1024,
    });
    await flushMicrotasks();
    assert.equal(deferreds.length, 4);

    deferreds[2].resolve({
      ok: true,
      id: 'id_c',
      url: '/api/uploads/id_c',
      mimeType: 'image/png',
      sizeBytes: 1024,
    });
    deferreds[3].resolve({
      ok: true,
      id: 'id_d',
      url: '/api/uploads/id_d',
      mimeType: 'image/png',
      sizeBytes: 1024,
    });
    await flushMicrotasks();

    assert.deepEqual(
      controller.getSnapshot().map((i) => i.status),
      ['uploaded', 'uploaded', 'uploaded', 'uploaded'],
    );
    assert.equal(maxObservedConcurrency, 2);
    controller.dispose();
  });

  it('isolates single-item failure and oversized GIF without losing succeeded items, and supports single-item retry', async () => {
    const uploadCalls: string[] = [];
    let failSecondOnce = true;

    const controller = new MediaUploadQueueController({
      maxConcurrency: 2,
      createObjectUrl: (f) => `blob:${f.name}`,
      revokeObjectUrl: () => {},
      uploadFn: async (file) => {
        uploadCalls.push(file.name);
        if (file.name === 'fail-once.png' && failSecondOnce) {
          failSecondOnce = false;
          throw new ApiError(500, '模拟单图上传失败', 'server');
        }
        return {
          ok: true,
          id: file.name,
          url: `/api/uploads/${file.name}`,
          mimeType: file.type,
          sizeBytes: file.size,
        };
      },
    });

    const oversizedGif = makeFile(
      'huge.gif',
      'image/gif',
      MAX_IMAGE_EXPORT_BYTES + 1024,
    );
    const result = controller.enqueueFiles([
      makeFile('ok1.png'),
      makeFile('fail-once.png'),
      oversizedGif,
    ]);

    assert.equal(result.oversizedGifMessages.length, 1);
    await flushMicrotasks();
    await flushMicrotasks();

    const snap = controller.getSnapshot();
    assert.equal(snap.length, 3);
    assert.equal(snap[0].status, 'uploaded');
    assert.equal(snap[0].uploadedUrl, '/api/uploads/ok1.png');
    assert.equal(snap[1].status, 'error');
    assert.equal(snap[1].errorMessage, '模拟单图上传失败');
    assert.equal(snap[2].status, 'error');
    assert.equal(snap[2].oversizedGif, true);
    assert.match(snap[2].errorMessage ?? '', /GIF 动图超过 2MB/);

    // Retry ONLY the failed PNG -> succeeds without re-uploading ok1.png
    controller.retryItem(snap[1].id);
    await flushMicrotasks();
    await flushMicrotasks();

    const afterRetry = controller.getSnapshot();
    assert.equal(afterRetry[0].status, 'uploaded');
    assert.equal(afterRetry[1].status, 'uploaded');
    assert.equal(afterRetry[1].uploadedUrl, '/api/uploads/fail-once.png');
    assert.deepEqual(uploadCalls, [
      'ok1.png',
      'fail-once.png',
      'fail-once.png',
    ]);

    controller.dispose();
  });

  it('aborts in-flight upload on cancelItem, removeItem, replaceItemFile, and dispose with object URL cleanup', async () => {
    const abortedNames: string[] = [];
    const revokedUrls: string[] = [];
    let urlCounter = 0;

    const controller = new MediaUploadQueueController({
      maxConcurrency: 2,
      createObjectUrl: (f) => `blob:${++urlCounter}:${f.name}`,
      revokeObjectUrl: (url) => revokedUrls.push(url),
      uploadFn: (file, options) =>
        new Promise<UploadedImageResponse>((_resolve, reject) => {
          options?.signal?.addEventListener('abort', () => {
            abortedNames.push(file.name);
            reject(new ApiError(0, '请求已取消', 'aborted'));
          });
        }),
    });

    controller.enqueueFiles([makeFile('first.png'), makeFile('second.png')]);
    const [item1, item2] = controller.getSnapshot();

    // Cancel item1 -> transitions to aborted, keeps previewUrl until removed
    controller.cancelItem(item1.id);
    await flushMicrotasks();
    assert.deepEqual(abortedNames, ['first.png']);
    assert.equal(controller.getSnapshot()[0].status, 'aborted');

    // Replace item2 with cropped file -> aborts old upload, revokes old URL, starts new upload
    const oldItem2Url = item2.previewUrl;
    controller.replaceItemFile(item2.id, makeFile('second-cropped.png'));
    await flushMicrotasks();
    assert.deepEqual(abortedNames, ['first.png', 'second.png']);
    assert.ok(revokedUrls.includes(oldItem2Url));
    assert.equal(controller.getSnapshot()[1].status, 'uploading');

    // Remove item1 -> revokes its object URL
    const oldItem1Url = item1.previewUrl;
    controller.removeItem(item1.id);
    assert.ok(revokedUrls.includes(oldItem1Url));
    assert.equal(controller.getSnapshot().length, 1);

    // Dispose -> aborts remaining cropped upload and revokes remaining object URL
    const croppedUrl = controller.getSnapshot()[0].previewUrl;
    controller.dispose();
    assert.deepEqual(abortedNames, [
      'first.png',
      'second.png',
      'second-cropped.png',
    ]);
    assert.ok(revokedUrls.includes(croppedUrl));
  });

  it('preserves initial focus, updates focus non-destructively, and clears focus on center reset or file replacement', async () => {
    let urlCounter = 0;
    const controller = new MediaUploadQueueController({
      initialImages: [
        {
          url: '/api/uploads/existing_1',
          alt: '初始图',
          focus: { x: -0.4, y: 0.6 },
        },
      ],
      createObjectUrl: (f) => `blob:${++urlCounter}:${f.name}`,
      revokeObjectUrl: () => {},
      uploadFn: async () => ({
        ok: true,
        id: 'replaced_1',
        url: '/api/uploads/replaced_1',
        mimeType: 'image/png',
        sizeBytes: 1024,
      }),
    });

    const initial = controller.getSnapshot()[0];
    assert.deepEqual(initial.focus, { x: -0.4, y: 0.6 });

    // Non-destructive focus update does not alter upload status or URL
    controller.updateItemFocus(initial.id, { x: 0.35, y: 0.85 });
    assert.deepEqual(controller.getSnapshot()[0].focus, { x: 0.35, y: 0.85 });
    assert.equal(controller.getSnapshot()[0].status, 'uploaded');
    assert.equal(
      controller.getSnapshot()[0].uploadedUrl,
      '/api/uploads/existing_1',
    );

    // Resetting to center normalizes focus to undefined
    controller.updateItemFocus(initial.id, { x: 0, y: 0 });
    assert.equal(controller.getSnapshot()[0].focus, undefined);

    // Setting focus again then replacing file clears focus
    controller.updateItemFocus(initial.id, { x: -0.5, y: 0.5 });
    assert.deepEqual(controller.getSnapshot()[0].focus, { x: -0.5, y: 0.5 });
    controller.replaceItemFile(initial.id, makeFile('cropped.png'));
    await flushMicrotasks();
    assert.equal(controller.getSnapshot()[0].focus, undefined);

    controller.dispose();
  });

  it('skips subscribe broadcasts and keeps snapshot references when progress is unchanged, while delivering state transitions and ignoring stale tasks', async () => {
    const deferreds: DeferredUpload[] = [];
    let emitCount = 0;

    const controller = new MediaUploadQueueController({
      maxConcurrency: 2,
      createObjectUrl: (f) => `blob:${f.name}`,
      revokeObjectUrl: () => {},
      uploadFn: (file, options) =>
        new Promise<UploadedImageResponse>((resolve, reject) => {
          deferreds.push({ file, options, resolve, reject });
        }),
    });

    controller.enqueueFiles([makeFile('dedup.png')]);
    const unsub = controller.subscribe(() => {
      emitCount += 1;
    });

    const initialSnapshot = controller.getSnapshot();
    const initialItem = initialSnapshot[0];
    assert.equal(initialItem.status, 'uploading');
    assert.equal(initialItem.progress, 0);

    // Repeated 0% progress must trigger 0 broadcasts and keep identical references
    for (let i = 0; i < 10; i += 1) {
      deferreds[0].options?.onProgress?.(0);
    }
    assert.equal(emitCount, 0);
    assert.equal(controller.getSnapshot(), initialSnapshot);
    assert.equal(controller.getSnapshot()[0], initialItem);

    // Distinct percentage triggers exactly 1 broadcast
    deferreds[0].options?.onProgress?.(45);
    assert.equal(emitCount, 1);
    const midSnapshot = controller.getSnapshot();
    const midItem = midSnapshot[0];
    assert.equal(midItem.progress, 45);

    // Repeated 45% triggers 0 additional broadcasts
    for (let i = 0; i < 25; i += 1) {
      deferreds[0].options?.onProgress?.(45);
    }
    assert.equal(emitCount, 1);
    assert.equal(controller.getSnapshot(), midSnapshot);
    assert.equal(controller.getSnapshot()[0], midItem);

    // Cancel and retry -> stale progress from first task must be ignored
    controller.cancelItem(midItem.id);
    assert.equal(controller.getSnapshot()[0].status, 'aborted');
    const countAfterCancel = emitCount;
    deferreds[0].options?.onProgress?.(88);
    assert.equal(emitCount, countAfterCancel);
    assert.equal(controller.getSnapshot()[0].status, 'aborted');

    controller.retryItem(midItem.id);
    assert.equal(deferreds.length, 2);
    assert.equal(controller.getSnapshot()[0].status, 'uploading');
    assert.equal(controller.getSnapshot()[0].progress, 0);

    // Late progress from old task must not pollute retried task
    const countAfterRetry = emitCount;
    deferreds[0].options?.onProgress?.(99);
    assert.equal(emitCount, countAfterRetry);
    assert.equal(controller.getSnapshot()[0].progress, 0);

    // Terminal 100% and uploaded transition on current task fire immediately
    deferreds[1].options?.onProgress?.(100);
    assert.equal(controller.getSnapshot()[0].progress, 100);
    deferreds[1].resolve({
      ok: true,
      id: 'dedup_ok',
      url: '/api/uploads/dedup_ok',
      mimeType: 'image/png',
      sizeBytes: 1024,
    });
    await flushMicrotasks();
    assert.equal(controller.getSnapshot()[0].status, 'uploaded');

    unsub();
    controller.dispose();
  });
});

describe('createFrameCoalescedScheduler', () => {
  it('coalesces multiple schedules within one animation frame and cancels pending frames cleanly', () => {
    const originalRaf = globalThis.requestAnimationFrame;
    const originalCancelRaf = globalThis.cancelAnimationFrame;
    const scheduled = new Map<number, FrameRequestCallback>();
    let nextRafId = 1;
    const canceledIds: number[] = [];

    Object.defineProperty(globalThis, 'requestAnimationFrame', {
      value: (cb: FrameRequestCallback) => {
        const id = nextRafId++;
        scheduled.set(id, cb);
        return id;
      },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'cancelAnimationFrame', {
      value: (id: number) => {
        canceledIds.push(id);
        scheduled.delete(id);
      },
      configurable: true,
      writable: true,
    });

    try {
      let runs = 0;
      const scheduler = createFrameCoalescedScheduler(() => {
        runs += 1;
      });

      // Simulate concurrent notifications from 2 active uploads in the same frame
      scheduler.schedule();
      scheduler.schedule();
      scheduler.schedule();
      assert.equal(scheduled.size, 1);
      assert.equal(runs, 0);

      // Flush frame -> runs exactly once
      const [[frameId, frameCb]] = [...scheduled.entries()];
      scheduled.delete(frameId);
      frameCb(16);
      assert.equal(runs, 1);

      // Schedule then cancel before frame executes -> never runs
      scheduler.schedule();
      assert.equal(scheduled.size, 1);
      scheduler.cancel();
      assert.equal(canceledIds.length, 1);
      assert.equal(scheduled.size, 0);
      assert.equal(runs, 1);

      // Scheduling again after cancel (e.g. StrictMode remount) still works
      scheduler.schedule();
      assert.equal(scheduled.size, 1);
      const [[frameId2, frameCb2]] = [...scheduled.entries()];
      scheduled.delete(frameId2);
      frameCb2(32);
      assert.equal(runs, 2);
    } finally {
      Object.defineProperty(globalThis, 'requestAnimationFrame', {
        value: originalRaf,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(globalThis, 'cancelAnimationFrame', {
        value: originalCancelRaf,
        configurable: true,
        writable: true,
      });
    }
  });

  it('falls back to microtask coalescing when requestAnimationFrame is unavailable', async () => {
    const originalRaf = globalThis.requestAnimationFrame;
    Object.defineProperty(globalThis, 'requestAnimationFrame', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    try {
      let runs = 0;
      const scheduler = createFrameCoalescedScheduler(() => {
        runs += 1;
      });

      scheduler.schedule();
      scheduler.schedule();
      scheduler.schedule();
      assert.equal(runs, 0);

      await Promise.resolve();
      assert.equal(runs, 1);

      // Cancel before microtask runs suppresses callback
      scheduler.schedule();
      scheduler.cancel();
      await Promise.resolve();
      assert.equal(runs, 1);
    } finally {
      Object.defineProperty(globalThis, 'requestAnimationFrame', {
        value: originalRaf,
        configurable: true,
        writable: true,
      });
    }
  });
});
