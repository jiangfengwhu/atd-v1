import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  getCachedUserHoverCard,
  invalidateUserHoverCardCache,
  loadUserHoverCard,
} from '../client/src/components/UserHoverCard';
import { api, type UserHoverCardProfile } from '../client/src/lib/api';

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

    const res = await api.getUserHoverCard('user/with space');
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

    const updateRes = await api.updateUserPrivateNote(
      'u/note',
      '  新私密备注  ',
    );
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
});
