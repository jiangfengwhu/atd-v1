import assert from 'node:assert/strict';
import test from 'node:test';
import {
  executeThreadMuteToggle,
  getThreadMuteLockKey,
  type ThreadMuteApiDeps,
  type ThreadMuteTargetPost,
  type UseThreadMuteToggleOptions,
} from '@/hooks/useThreadMuteToggle';
import type { MuteThreadResponse, UserProfile } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { type SafetySyncEvent, subscribeSafetySync } from '@/lib/safetySync';

const MOCK_USER: UserProfile = {
  id: 'user-1',
  email: 'user1@example.com',
  nickname: '测试用户',
  avatarSeed: 'seed-1',
  avatarUrl: '',
  bio: '',
  isOfficial: false,
  isPrivate: false,
  createdAt: '2026-06-15T12:00:00.000Z',
};

function makeMuteResponse(
  overrides: Partial<MuteThreadResponse> = {},
): MuteThreadResponse {
  return {
    ok: true,
    rootPostId: 'root-1',
    isThreadMuted: true,
    unreadCount: 3,
    unreadByType: {
      comment: 1,
      like: 1,
      follow: 1,
      repost: 0,
      quote: 0,
      mention: 0,
      follow_request: 0,
      new_post: 0,
      poll: 0,
      post_edit: 0,
      report_resolved: 0,
      security_new_device_login: 0,
    },
    ...overrides,
  };
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('getThreadMuteLockKey: normalizes child posts to threadRootId and falls back to post.id', () => {
  assert.equal(
    getThreadMuteLockKey({ id: 'child-1', threadRootId: 'root-1' }),
    'root-1',
  );
  assert.equal(
    getThreadMuteLockKey({ id: 'root-1', threadRootId: 'root-1' }),
    'root-1',
  );
  assert.equal(
    getThreadMuteLockKey({ id: 'single-1', threadRootId: null }),
    'single-1',
  );
  assert.equal(
    getThreadMuteLockKey({ id: 'single-2', threadRootId: undefined }),
    'single-2',
  );
});

test('executeThreadMuteToggle: deduplicates concurrent requests for same thread and releases lock after completion', async () => {
  const deferred = createDeferred<MuteThreadResponse>();
  let muteCalls = 0;
  const lockTransitions: Array<{ key: string; locked: boolean }> = [];
  const successCalls: Array<{
    rootPostId: string;
    nextMuted: boolean;
    postId: string;
  }> = [];
  const toasts: Array<{ message: string; variant?: unknown }> = [];
  const safetyEvents: SafetySyncEvent[] = [];

  const unsub = subscribeSafetySync((event) => {
    safetyEvents.push(event);
  });

  try {
    const inFlight = new Set<string>();
    const options: UseThreadMuteToggleOptions<ThreadMuteTargetPost> = {
      currentUser: MOCK_USER,
      onToast: (message, variant) => {
        toasts.push({ message, variant });
      },
      onSuccess: (res, nextMuted, post) => {
        successCalls.push({
          rootPostId: res.rootPostId,
          nextMuted,
          postId: post.id,
        });
      },
    };
    const apiDeps: ThreadMuteApiDeps = {
      muteThread: async () => {
        muteCalls += 1;
        return deferred.promise;
      },
      unmuteThread: async () => {
        throw new Error('unmuteThread should not be called');
      },
    };

    const rootPost: ThreadMuteTargetPost = {
      id: 'root-1',
      threadRootId: 'root-1',
      isThreadMuted: false,
    };
    const childPost: ThreadMuteTargetPost = {
      id: 'child-1',
      threadRootId: 'root-1',
      isThreadMuted: false,
    };

    const ctx = {
      getOptions: () => options,
      inFlight,
      onLockChange: (key: string, locked: boolean) => {
        lockTransitions.push({ key, locked });
      },
      apiDeps,
    };

    // Fire two concurrent toggles: once on rootPost, once on childPost in same thread
    const p1 = executeThreadMuteToggle(rootPost, ctx);
    const p2 = executeThreadMuteToggle(childPost, ctx);

    assert.equal(muteCalls, 1);
    assert.equal(inFlight.has('root-1'), true);
    assert.deepEqual(lockTransitions, [{ key: 'root-1', locked: true }]);

    const response = makeMuteResponse({
      rootPostId: 'root-1',
      isThreadMuted: true,
      unreadCount: 2,
    });
    deferred.resolve(response);
    await Promise.all([p1, p2]);

    assert.equal(inFlight.size, 0);
    assert.deepEqual(lockTransitions, [
      { key: 'root-1', locked: true },
      { key: 'root-1', locked: false },
    ]);
    assert.deepEqual(successCalls, [
      { rootPostId: 'root-1', nextMuted: true, postId: 'root-1' },
    ]);
    assert.equal(safetyEvents.length, 1);
    assert.deepEqual(
      {
        userId: safetyEvents[0].userId,
        action: safetyEvents[0].action,
        rootPostId: safetyEvents[0].rootPostId,
        postId: safetyEvents[0].postId,
        unreadCount: safetyEvents[0].unreadCount,
        unreadByType: safetyEvents[0].unreadByType,
      },
      {
        userId: '',
        action: 'thread_mute',
        rootPostId: 'root-1',
        postId: 'root-1',
        unreadCount: 2,
        unreadByType: response.unreadByType,
      },
    );
    assert.deepEqual(toasts, [
      { message: '已静音此对话通知', variant: undefined },
    ]);
  } finally {
    unsub();
  }
});

test('executeThreadMuteToggle: allows independent threads to toggle concurrently', async () => {
  const deferredA = createDeferred<MuteThreadResponse>();
  const deferredB = createDeferred<MuteThreadResponse>();
  const calledIds: string[] = [];

  const inFlight = new Set<string>();
  const options: UseThreadMuteToggleOptions<ThreadMuteTargetPost> = {
    currentUser: MOCK_USER,
  };
  const apiDeps: ThreadMuteApiDeps = {
    muteThread: async (postId) => {
      calledIds.push(postId);
      return postId === 'post-a' ? deferredA.promise : deferredB.promise;
    },
    unmuteThread: async () => {
      throw new Error('unmuteThread should not be called');
    },
  };

  const ctx = { getOptions: () => options, inFlight, apiDeps };

  const pA = executeThreadMuteToggle(
    { id: 'post-a', threadRootId: null, isThreadMuted: false },
    ctx,
  );
  const pB = executeThreadMuteToggle(
    { id: 'post-b', threadRootId: null, isThreadMuted: false },
    ctx,
  );

  assert.deepEqual(calledIds, ['post-a', 'post-b']);
  assert.equal(inFlight.has('post-a'), true);
  assert.equal(inFlight.has('post-b'), true);

  deferredA.resolve(makeMuteResponse({ rootPostId: 'post-a' }));
  deferredB.resolve(makeMuteResponse({ rootPostId: 'post-b' }));
  await Promise.all([pA, pB]);

  assert.equal(inFlight.size, 0);
});

test('executeThreadMuteToggle: blocks unauthenticated requests with onRequireAuth without calling API', async () => {
  let requireAuthCalls = 0;
  let apiCalls = 0;
  let successCalls = 0;
  const safetyEvents: SafetySyncEvent[] = [];
  const unsub = subscribeSafetySync((event) => {
    safetyEvents.push(event);
  });

  try {
    const inFlight = new Set<string>();
    const options: UseThreadMuteToggleOptions<ThreadMuteTargetPost> = {
      currentUser: null,
      onRequireAuth: () => {
        requireAuthCalls += 1;
      },
      onSuccess: () => {
        successCalls += 1;
      },
    };
    const apiDeps: ThreadMuteApiDeps = {
      muteThread: async () => {
        apiCalls += 1;
        return makeMuteResponse();
      },
      unmuteThread: async () => {
        apiCalls += 1;
        return makeMuteResponse({ isThreadMuted: false });
      },
    };

    await executeThreadMuteToggle(
      { id: 'post-1', threadRootId: null, isThreadMuted: false },
      { getOptions: () => options, inFlight, apiDeps },
    );

    assert.equal(requireAuthCalls, 1);
    assert.equal(apiCalls, 0);
    assert.equal(successCalls, 0);
    assert.equal(safetyEvents.length, 0);
    assert.equal(inFlight.size, 0);
  } finally {
    unsub();
  }
});

test('executeThreadMuteToggle: defers unauthenticated toggle via requireAuthThen and resumes after login', async () => {
  let pendingAction: (() => void) | null = null;
  let apiCalls = 0;
  let successCalls = 0;
  const toasts: string[] = [];

  const inFlight = new Set<string>();
  const options: UseThreadMuteToggleOptions<ThreadMuteTargetPost> = {
    currentUser: null,
    requireAuthThen: (action) => {
      pendingAction = action;
    },
    onSuccess: () => {
      successCalls += 1;
    },
    onToast: (message) => {
      toasts.push(message);
    },
  };
  const apiDeps: ThreadMuteApiDeps = {
    muteThread: async () => {
      apiCalls += 1;
      return makeMuteResponse({ rootPostId: 'post-1', isThreadMuted: true });
    },
    unmuteThread: async () => {
      throw new Error('unmuteThread should not be called');
    },
  };

  await executeThreadMuteToggle(
    { id: 'post-1', threadRootId: null, isThreadMuted: false },
    { getOptions: () => options, inFlight, apiDeps },
  );

  // Before auth completes, no API call is made
  assert.equal(apiCalls, 0);
  assert.equal(successCalls, 0);
  assert.ok(pendingAction);

  // Simulate auth completion invoking pendingAction
  (pendingAction as () => void)();
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(apiCalls, 1);
  assert.equal(successCalls, 1);
  assert.deepEqual(toasts, ['已静音此对话通知']);
  assert.equal(inFlight.size, 0);
});

test('executeThreadMuteToggle: unmutes muted thread and emits thread_unmute sync event', async () => {
  let unmuteCalls = 0;
  const toasts: string[] = [];
  const safetyEvents: SafetySyncEvent[] = [];
  const unsub = subscribeSafetySync((event) => {
    safetyEvents.push(event);
  });

  try {
    const inFlight = new Set<string>();
    const options: UseThreadMuteToggleOptions<ThreadMuteTargetPost> = {
      currentUser: MOCK_USER,
      onToast: (message) => {
        toasts.push(message);
      },
    };
    const apiDeps: ThreadMuteApiDeps = {
      muteThread: async () => {
        throw new Error('muteThread should not be called');
      },
      unmuteThread: async () => {
        unmuteCalls += 1;
        return makeMuteResponse({ rootPostId: 'root-2', isThreadMuted: false });
      },
    };

    await executeThreadMuteToggle(
      { id: 'child-2', threadRootId: 'root-2', isThreadMuted: true },
      { getOptions: () => options, inFlight, apiDeps },
    );

    assert.equal(unmuteCalls, 1);
    assert.equal(safetyEvents.length, 1);
    assert.equal(safetyEvents[0].action, 'thread_unmute');
    assert.equal(safetyEvents[0].rootPostId, 'root-2');
    assert.equal(safetyEvents[0].postId, 'child-2');
    assert.deepEqual(toasts, ['已取消静音此对话通知']);
  } finally {
    unsub();
  }
});

test('executeThreadMuteToggle: handles ApiError and generic errors with proper fallback messages and releases lock', async () => {
  const toasts: Array<{ message: string; variant?: unknown }> = [];
  let successCalls = 0;
  const inFlight = new Set<string>();
  const options: UseThreadMuteToggleOptions<ThreadMuteTargetPost> = {
    currentUser: MOCK_USER,
    onSuccess: () => {
      successCalls += 1;
    },
    onToast: (message, variant) => {
      toasts.push({ message, variant });
    },
  };

  // 1. ApiError uses server message
  await executeThreadMuteToggle(
    { id: 'p-1', threadRootId: null, isThreadMuted: false },
    {
      getOptions: () => options,
      inFlight,
      apiDeps: {
        muteThread: async () => {
          throw new ApiError(404, '该动态不存在', 'server');
        },
        unmuteThread: async () => makeMuteResponse({ isThreadMuted: false }),
      },
    },
  );
  assert.equal(inFlight.size, 0);

  // 2. Non-ApiError during mute uses mute fallback message
  await executeThreadMuteToggle(
    { id: 'p-1', threadRootId: null, isThreadMuted: false },
    {
      getOptions: () => options,
      inFlight,
      apiDeps: {
        muteThread: async () => {
          throw new Error('network boom');
        },
        unmuteThread: async () => makeMuteResponse({ isThreadMuted: false }),
      },
    },
  );
  assert.equal(inFlight.size, 0);

  // 3. Non-ApiError during unmute uses unmute fallback message
  await executeThreadMuteToggle(
    { id: 'p-1', threadRootId: null, isThreadMuted: true },
    {
      getOptions: () => options,
      inFlight,
      apiDeps: {
        muteThread: async () => makeMuteResponse(),
        unmuteThread: async () => {
          throw new Error('network boom');
        },
      },
    },
  );
  assert.equal(inFlight.size, 0);

  assert.equal(successCalls, 0);
  assert.deepEqual(toasts, [
    { message: '该动态不存在', variant: 'error' },
    { message: '静音对话失败，请稍后重试', variant: 'error' },
    { message: '取消静音失败，请稍后重试', variant: 'error' },
  ]);
});
