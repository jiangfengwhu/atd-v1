import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  getCachedUserHoverCard,
  getUserHoverCardViewer,
  invalidateUserHoverCardCache,
  loadUserHoverCard,
  setUserHoverCardViewer,
} from '../client/src/components/UserHoverCard';
import { executeFollowToggle } from '../client/src/hooks/useFollowToggle';
import type { UserHoverCardProfile, UserProfile } from '../client/src/lib/api';
import { isLoggedOutRestrictedError } from '../client/src/lib/restrictedAuth';
import {
  getUserHoverCard,
  updateUserPrivateNote,
} from '../client/src/lib/userApi';

function makeCard(
  overrides: Partial<UserHoverCardProfile> = {},
): UserHoverCardProfile {
  return {
    id: 'u-1',
    nickname: '测试用户',
    avatarSeed: 'seed-1',
    avatarUrl: '',
    bio: '你好世界',
    isOfficial: false,
    isPrivate: false,
    postsCount: 5,
    followingCount: 12,
    followersCount: 34,
    isFollowing: false,
    hasRequestedFollow: false,
    followRequestStatus: 'none',
    followsYou: true,
    isMutualFollow: false,
    knownFollowersCount: 2,
    knownFollowers: [
      {
        id: 'kf-1',
        nickname: '共同好友',
        avatarSeed: 'kf-1',
        avatarUrl: '',
        isOfficial: false,
      },
    ],
    isBlockedByMe: false,
    hasBlockedMe: false,
    isSelf: false,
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

describe('UserHoverCard client API, cache, and concurrency deduplication', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setUserHoverCardViewer(null);
    invalidateUserHoverCardCache();
  });

  it('api.getUserHoverCard requests GET /api/users/:id/card instead of /api/users/:id', async () => {
    const requestedUrls: string[] = [];
    const expected = makeCard({ id: 'user/with space' });

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      requestedUrls.push(String(input));
      return new Response(JSON.stringify({ user: expected }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const res = await getUserHoverCard('user/with space');
    assert.deepEqual(requestedUrls, ['/api/users/user%2Fwith%20space/card']);
    assert.deepEqual(res.user, expected);
  });

  it('caches loaded hover card profiles and serves subsequent loads from profileCache', async () => {
    let calls = 0;
    const expected = makeCard({ id: 'u-cache' });
    const fetcher = async (id: string) => {
      calls += 1;
      assert.equal(id, 'u-cache');
      return { user: expected };
    };

    const first = await loadUserHoverCard('u-cache', fetcher);
    const second = await loadUserHoverCard('u-cache', fetcher);

    assert.equal(calls, 1);
    assert.deepEqual(first, expected);
    assert.deepEqual(second, expected);
    assert.deepEqual(getCachedUserHoverCard('u-cache'), expected);
  });

  it('deduplicates concurrent inflight requests for the same userId', async () => {
    let calls = 0;
    const deferred = createDeferred<{ user: UserHoverCardProfile }>();
    const fetcher = () => {
      calls += 1;
      return deferred.promise;
    };

    const p1 = loadUserHoverCard('u-dedupe', fetcher);
    const p2 = loadUserHoverCard('u-dedupe', fetcher);
    assert.equal(calls, 1);

    const card = makeCard({ id: 'u-dedupe', followersCount: 99 });
    deferred.resolve({ user: card });

    const [r1, r2] = await Promise.all([p1, p2]);
    assert.deepEqual(r1, card);
    assert.deepEqual(r2, card);
    assert.equal(calls, 1);
  });

  it('prevents stale inflight response from repopulating cache after invalidation', async () => {
    const deferred1 = createDeferred<{ user: UserHoverCardProfile }>();
    const staleCard = makeCard({ id: 'u-inv', hasRequestedFollow: false });
    const freshCard = makeCard({
      id: 'u-inv',
      hasRequestedFollow: true,
      followRequestStatus: 'pending',
    });

    const p1 = loadUserHoverCard('u-inv', () => deferred1.promise);
    // Invalidate while p1 is still inflight (e.g. user clicked follow/block)
    invalidateUserHoverCardCache('u-inv');

    deferred1.resolve({ user: staleCard });
    await p1;

    // Cache must remain empty so next hover fetches fresh data
    assert.equal(getCachedUserHoverCard('u-inv'), undefined);

    const loaded = await loadUserHoverCard('u-inv', async () => ({
      user: freshCard,
    }));
    assert.equal(loaded.hasRequestedFollow, true);
    assert.equal(loaded.followRequestStatus, 'pending');
    assert.deepEqual(getCachedUserHoverCard('u-inv'), freshCard);
  });

  it('clears inflight state on error so subsequent hovers can retry', async () => {
    let calls = 0;
    await assert.rejects(
      loadUserHoverCard('u-err', async () => {
        calls += 1;
        throw new Error('network error');
      }),
      /network error/,
    );
    assert.equal(getCachedUserHoverCard('u-err'), undefined);

    const recovered = makeCard({ id: 'u-err' });
    const res = await loadUserHoverCard('u-err', async () => {
      calls += 1;
      return { user: recovered };
    });
    assert.equal(calls, 2);
    assert.deepEqual(res, recovered);
  });

  it('api.updateUserPrivateNote sends PUT /api/users/:id/note and invalidating hover card cache refreshes privateNote', async () => {
    const requests: Array<{ url: string; method: string; body: string }> = [];
    let currentPrivateNote = '旧备注';

    globalThis.fetch = (async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? init.body : '';
      requests.push({ url, method, body });

      if (method === 'PUT' && url === '/api/users/u%2Fnote/note') {
        const parsed = JSON.parse(body) as { note: string };
        currentPrivateNote = parsed.note.trim();
        return new Response(
          JSON.stringify({ ok: true, privateNote: currentPrivateNote }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }

      return new Response(
        JSON.stringify({
          user: makeCard({ id: 'u/note', privateNote: currentPrivateNote }),
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    }) as typeof fetch;

    const initialCard = await loadUserHoverCard('u/note');
    assert.equal(initialCard.privateNote, '旧备注');

    const updateRes = await updateUserPrivateNote('u/note', '  新私密备注  ');
    assert.equal(updateRes.ok, true);
    assert.equal(updateRes.privateNote, '新私密备注');
    assert.deepEqual(requests[1], {
      url: '/api/users/u%2Fnote/note',
      method: 'PUT',
      body: JSON.stringify({ note: '  新私密备注  ' }),
    });

    // Without invalidation, cached value is still returned; after invalidation, fresh note is loaded
    assert.equal(getCachedUserHoverCard('u/note')?.privateNote, '旧备注');
    invalidateUserHoverCardCache('u/note');
    assert.equal(getCachedUserHoverCard('u/note'), undefined);

    const refreshedCard = await loadUserHoverCard('u/note');
    assert.equal(refreshedCard.privateNote, '新私密备注');
    assert.equal(getCachedUserHoverCard('u/note')?.privateNote, '新私密备注');
  });

  it('isolates hover card cache across viewer account switches and logout', async () => {
    setUserHoverCardViewer('viewer-a');
    assert.equal(getUserHoverCardViewer(), 'viewer-a');

    let fetchCalls = 0;
    const cardForA = makeCard({
      id: 'u-target',
      privateNote: 'A 的私密备注',
      isFollowing: true,
      followsYou: true,
      isMutualFollow: true,
    });
    const cardForB = makeCard({
      id: 'u-target',
      privateNote: '',
      isFollowing: false,
      followsYou: false,
      isMutualFollow: false,
      knownFollowers: [],
      knownFollowersCount: 0,
    });
    const cardForAnon = makeCard({
      id: 'u-target',
      privateNote: '',
      isFollowing: false,
      followsYou: false,
      isMutualFollow: false,
      knownFollowers: [],
      knownFollowersCount: 0,
    });

    const loadedA = await loadUserHoverCard('u-target', async () => {
      fetchCalls += 1;
      return { user: cardForA };
    });
    assert.equal(loadedA.privateNote, 'A 的私密备注');
    assert.equal(
      getCachedUserHoverCard('u-target')?.privateNote,
      'A 的私密备注',
    );

    // Setting the same viewer again should be a no-op and preserve cache
    setUserHoverCardViewer('viewer-a');
    assert.equal(
      getCachedUserHoverCard('u-target')?.privateNote,
      'A 的私密备注',
    );

    // Switching to viewer B must immediately clear A's cache and trigger a fresh load
    setUserHoverCardViewer('viewer-b');
    assert.equal(getUserHoverCardViewer(), 'viewer-b');
    assert.equal(getCachedUserHoverCard('u-target'), undefined);

    const loadedB = await loadUserHoverCard('u-target', async () => {
      fetchCalls += 1;
      return { user: cardForB };
    });
    assert.equal(fetchCalls, 2);
    assert.equal(loadedB.privateNote, '');
    assert.equal(loadedB.isFollowing, false);
    assert.equal(loadedB.isMutualFollow, false);
    assert.deepEqual(getCachedUserHoverCard('u-target'), cardForB);

    // Logging out to anonymous viewer must immediately clear B's cache
    setUserHoverCardViewer(null);
    assert.equal(getUserHoverCardViewer(), null);
    assert.equal(getCachedUserHoverCard('u-target'), undefined);

    const loadedAnon = await loadUserHoverCard('u-target', async () => {
      fetchCalls += 1;
      return { user: cardForAnon };
    });
    assert.equal(fetchCalls, 3);
    assert.equal(loadedAnon.privateNote, '');
    assert.equal(loadedAnon.isFollowing, false);
  });

  it('prevents stale inflight response from previous viewer from polluting new viewer cache', async () => {
    setUserHoverCardViewer('viewer-a');
    const deferredA = createDeferred<{ user: UserHoverCardProfile }>();
    const cardA = makeCard({
      id: 'u-race',
      privateNote: '机密备注仅 A 可见',
      isFollowing: true,
    });
    const cardB = makeCard({
      id: 'u-race',
      privateNote: '',
      isFollowing: false,
    });

    const pendingA = loadUserHoverCard('u-race', () => deferredA.promise);

    // Switch viewer before viewer A's request resolves
    setUserHoverCardViewer('viewer-b');
    assert.equal(getCachedUserHoverCard('u-race'), undefined);

    // Resolve viewer A's stale request
    deferredA.resolve({ user: cardA });
    await pendingA;

    // Viewer B's cache must remain empty (no leakage from viewer A)
    assert.equal(getCachedUserHoverCard('u-race'), undefined);

    // Viewer B's own load should fetch fresh data and cache it under viewer B
    const loadedB = await loadUserHoverCard('u-race', async () => ({
      user: cardB,
    }));
    assert.equal(loadedB.privateNote, '');
    assert.equal(loadedB.isFollowing, false);
    assert.deepEqual(getCachedUserHoverCard('u-race'), cardB);
  });

  it('executeFollowToggle invalidates hover card cache on success and preserves cache on failure', async () => {
    const currentUser: UserProfile = {
      id: 'viewer-a',
      email: 'a@example.com',
      nickname: '用户A',
      avatarSeed: 'seed-a',
      avatarUrl: '',
      bio: '',
      isOfficial: false,
      isPrivate: false,
      createdAt: '2026-06-15T12:00:00.000Z',
    };
    setUserHoverCardViewer(currentUser.id);
    await loadUserHoverCard('u-follow-target', async () => ({
      user: makeCard({ id: 'u-follow-target', isFollowing: false }),
    }));
    assert.equal(getCachedUserHoverCard('u-follow-target')?.isFollowing, false);

    const inFlight = new Set<string>();
    let rolledBack = false;
    await executeFollowToggle(
      {
        targetId: 'u-follow-target',
        onRollback: () => {
          rolledBack = true;
        },
      },
      { currentUser },
      inFlight,
      undefined,
      {
        toggleFollowApi: async () => {
          throw new Error('temporary failure');
        },
      },
    );
    assert.equal(rolledBack, true);
    assert.equal(getCachedUserHoverCard('u-follow-target')?.isFollowing, false);

    let succeeded = false;
    await executeFollowToggle(
      {
        targetId: 'u-follow-target',
        onSuccess: () => {
          succeeded = true;
        },
      },
      { currentUser },
      inFlight,
      undefined,
      {
        toggleFollowApi: async () => ({
          ok: true,
          following: true,
          followersCount: 35,
          followingCount: 13,
        }),
      },
    );
    assert.equal(succeeded, true);
    assert.equal(getCachedUserHoverCard('u-follow-target'), undefined);
  });

  it('executeFollowToggle emits private follow request/withdraw toasts only when prev state is provided', async () => {
    const currentUser: UserProfile = {
      id: 'viewer-toast',
      email: 'viewer-toast@example.com',
      nickname: '提示测试用户',
      avatarSeed: 'seed-toast',
      avatarUrl: '',
      bio: '',
      isOfficial: false,
      isPrivate: false,
      createdAt: '2026-06-15T12:00:00.000Z',
    };
    const toasts: Array<{ message: string; variant?: unknown }> = [];
    const invalidatedIds: string[] = [];
    const inFlight = new Set<string>();
    const options = {
      currentUser,
      onToast: (message: string, variant?: unknown) => {
        toasts.push({ message, variant });
      },
    };
    const deps = {
      invalidateHoverCardCache: (userId?: string) => {
        if (userId) invalidatedIds.push(userId);
      },
    };

    // 1. Backward compatible: omitting prevFollowing/prevRequested emits no toast (avoids duplicates in ProfileView)
    await executeFollowToggle(
      { targetId: 'u-priv-1' },
      options,
      inFlight,
      undefined,
      {
        ...deps,
        toggleFollowApi: async () => ({
          ok: true,
          following: false,
          requested: true,
          followRequestStatus: 'pending',
          followersCount: 10,
          followingCount: 1,
        }),
      },
    );
    assert.deepEqual(toasts, []);
    assert.deepEqual(invalidatedIds, ['u-priv-1']);

    // 2. Sending follow request to private account emits request toast
    await executeFollowToggle(
      { targetId: 'u-priv-2', prevFollowing: false, prevRequested: false },
      options,
      inFlight,
      undefined,
      {
        ...deps,
        toggleFollowApi: async () => ({
          ok: true,
          following: false,
          requested: true,
          followRequestStatus: 'pending',
          followersCount: 10,
          followingCount: 1,
        }),
      },
    );
    assert.deepEqual(toasts, [
      { message: '已发送关注申请，等待对方审批', variant: undefined },
    ]);
    assert.deepEqual(invalidatedIds, ['u-priv-1', 'u-priv-2']);

    // 3. Withdrawing pending follow request emits withdraw toast
    await executeFollowToggle(
      { targetId: 'u-priv-2', prevFollowing: false, prevRequested: true },
      options,
      inFlight,
      undefined,
      {
        ...deps,
        toggleFollowApi: async () => ({
          ok: true,
          following: false,
          requested: false,
          followRequestStatus: 'none',
          followersCount: 10,
          followingCount: 1,
        }),
      },
    );
    assert.deepEqual(toasts, [
      { message: '已发送关注申请，等待对方审批', variant: undefined },
      { message: '已撤回关注申请', variant: undefined },
    ]);

    // 4. Public account follow does not emit private request toast
    await executeFollowToggle(
      { targetId: 'u-pub-1', prevFollowing: false, prevRequested: false },
      options,
      inFlight,
      undefined,
      {
        ...deps,
        toggleFollowApi: async () => ({
          ok: true,
          following: true,
          requested: false,
          followRequestStatus: 'none',
          followersCount: 11,
          followingCount: 2,
        }),
      },
    );
    assert.equal(toasts.length, 2);
  });

  it('preserves 403 requiresAuth metadata for logged-out hidden users and loads cleanly after login viewer switch', async () => {
    let calls = 0;
    const expected = makeCard({ id: 'u-hidden', nickname: '隐藏创作者' });

    globalThis.fetch = (async () => {
      calls += 1;
      if (calls === 1) {
        return new Response(
          JSON.stringify({
            error: '该用户已设置对未登录访客隐藏主页与动态，请登录后查看',
            requiresAuth: true,
            restrictedForLoggedOut: true,
          }),
          {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }
      return new Response(JSON.stringify({ user: expected }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    setUserHoverCardViewer(null);
    await assert.rejects(
      () => loadUserHoverCard('u-hidden'),
      (err: unknown) => {
        assert.equal(isLoggedOutRestrictedError(err), true);
        return true;
      },
    );
    assert.equal(getCachedUserHoverCard('u-hidden'), undefined);

    // After login, viewer switch invalidates cache and next hover loads profile cleanly
    setUserHoverCardViewer('viewer-logged-in');
    const loaded = await loadUserHoverCard('u-hidden');
    assert.deepEqual(loaded, expected);
    assert.equal(calls, 2);
  });
});
