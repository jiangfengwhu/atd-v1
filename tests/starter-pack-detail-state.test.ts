import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ApiError } from '@/lib/api';
import {
  buildStarterPacksIndexHref,
  parseRouteLocation,
  resolveCanonicalPath,
  resolveCommunityPageTitle,
} from '@/lib/routes';
import {
  classifyStarterPackLoadError,
  computeStarterPackFollowState,
  createStarterPackSeqCoordinator,
  DEFAULT_LOAD_ERROR_MESSAGE,
  shouldSkipViewerReload,
} from '@/lib/starterPackDetailState';

describe('StarterPackDetailView state machine helpers', () => {
  it('classifies only 404 ApiError as not_found and keeps 5xx/network errors as retryable error', () => {
    const notFound = classifyStarterPackLoadError(
      new ApiError(404, '关注包不存在'),
    );
    assert.deepEqual(notFound, {
      status: 'not_found',
      errorMessage: null,
    });

    const serverErr = classifyStarterPackLoadError(
      new ApiError(503, '服务器暂时繁忙'),
    );
    assert.deepEqual(serverErr, {
      status: 'error',
      errorMessage: '服务器暂时繁忙',
    });

    const emptyMsgApiErr = classifyStarterPackLoadError(
      new ApiError(500, '   '),
    );
    assert.deepEqual(emptyMsgApiErr, {
      status: 'error',
      errorMessage: DEFAULT_LOAD_ERROR_MESSAGE,
    });

    const networkErr = classifyStarterPackLoadError(
      new TypeError('Failed to fetch'),
    );
    assert.deepEqual(networkErr, {
      status: 'error',
      errorMessage: DEFAULT_LOAD_ERROR_MESSAGE,
    });
  });

  it('computes isAllFollowed accurately across guest, empty, partial, private-requested, and self-only packs', () => {
    const loggedInUser = { id: 'viewer-1' };

    assert.deepEqual(
      computeStarterPackFollowState(null, [
        { isSelf: false, isFollowing: true, hasRequestedFollow: false },
      ]),
      { eligibleUnfollowedCount: 0, isAllFollowed: false },
    );

    assert.deepEqual(computeStarterPackFollowState(loggedInUser, []), {
      eligibleUnfollowedCount: 0,
      isAllFollowed: false,
    });

    assert.deepEqual(
      computeStarterPackFollowState(loggedInUser, [
        { isSelf: false, isFollowing: true, hasRequestedFollow: false },
        { isSelf: false, isFollowing: false, hasRequestedFollow: true },
        { isSelf: true, isFollowing: false, hasRequestedFollow: false },
      ]),
      { eligibleUnfollowedCount: 0, isAllFollowed: true },
    );

    assert.deepEqual(
      computeStarterPackFollowState(loggedInUser, [
        { isSelf: false, isFollowing: true, hasRequestedFollow: false },
        { isSelf: false, isFollowing: false, hasRequestedFollow: false },
      ]),
      { eligibleUnfollowedCount: 1, isAllFollowed: false },
    );
  });

  it('skips viewerId reload only when staying on the same pack with a pending post-auth action', () => {
    assert.equal(
      shouldSkipViewerReload({ isSamePack: true, hasPendingPostAuth: true }),
      true,
    );
    assert.equal(
      shouldSkipViewerReload({ isSamePack: true, hasPendingPostAuth: false }),
      false,
    );
    assert.equal(
      shouldSkipViewerReload({ isSamePack: false, hasPendingPostAuth: true }),
      false,
    );
    assert.equal(
      shouldSkipViewerReload({ isSamePack: false, hasPendingPostAuth: false }),
      false,
    );
  });

  it('serializes post-auth follow action before silent refresh and discards stale responses', async () => {
    const coordinator = createStarterPackSeqCoordinator();
    const events: string[] = [];

    const staleSeq = coordinator.nextSeq();
    assert.equal(coordinator.isCurrent(staleSeq), true);

    await coordinator.runPostAuth(
      async () => {
        assert.equal(coordinator.hasPendingPostAuth, true);
        assert.equal(coordinator.isCurrent(staleSeq), false);
        events.push('follow-start');
        await Promise.resolve();
        events.push('follow-end');
      },
      async () => {
        events.push('silent-refresh');
        const refreshSeq = coordinator.nextSeq();
        assert.equal(coordinator.isCurrent(refreshSeq), true);
      },
    );

    assert.equal(coordinator.hasPendingPostAuth, false);
    assert.deepEqual(events, ['follow-start', 'follow-end', 'silent-refresh']);
  });

  it('skips silent refresh if pack navigation invalidates sequence while post-auth action is in flight', async () => {
    const coordinator = createStarterPackSeqCoordinator();
    const events: string[] = [];

    await coordinator.runPostAuth(
      async () => {
        events.push('follow-start');
        coordinator.invalidate();
        events.push('follow-end');
      },
      async () => {
        events.push('silent-refresh');
      },
    );

    assert.equal(coordinator.hasPendingPostAuth, false);
    assert.deepEqual(events, ['follow-start', 'follow-end']);
  });
});

describe('Starter Packs route parsing, canonical path, and title resolution', () => {
  it('parses /starter-packs and /starter-packs?page=2 routes and builds hrefs', () => {
    const p1 = parseRouteLocation('/starter-packs', '');
    assert.equal(p1.view, 'starter_packs');
    assert.equal(p1.page, 1);
    assert.equal(p1.starterPackId, null);

    const p2 = parseRouteLocation('/starter-packs', '?page=2');
    assert.equal(p2.view, 'starter_packs');
    assert.equal(p2.page, 2);

    assert.equal(buildStarterPacksIndexHref(1), '/starter-packs');
    assert.equal(buildStarterPacksIndexHref(3), '/starter-packs?page=3');
  });

  it('resolves canonical path for directory pagination and returns null for 404 starter pack', () => {
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'starter_packs',
        detailPostId: null,
        viewingUserId: null,
        page: 1,
      }),
      '/starter-packs',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'starter_packs',
        detailPostId: null,
        viewingUserId: null,
        page: 2,
      }),
      '/starter-packs?page=2',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'starter_pack',
        detailPostId: null,
        viewingUserId: null,
        starterPackId: 'pack-1',
        starterPackNotFound: false,
      }),
      '/starter-packs/pack-1',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'starter_pack',
        detailPostId: null,
        viewingUserId: null,
        starterPackId: 'missing-pack',
        starterPackNotFound: true,
      }),
      null,
    );
  });

  it('resolves dynamic titles for starter_packs directory and starter_pack detail/loading/404', () => {
    assert.equal(
      resolveCommunityPageTitle({
        activeNav: 'starter_packs',
        siteName: 'dev社区',
        activeTag: '',
        sort: 'latest',
        page: 1,
        topicsPage: 1,
        starterPacksPage: 1,
      }),
      '推荐关注包目录 - dev社区',
    );
    assert.equal(
      resolveCommunityPageTitle({
        activeNav: 'starter_packs',
        siteName: 'dev社区',
        activeTag: '',
        sort: 'latest',
        page: 1,
        topicsPage: 1,
        starterPacksPage: 2,
      }),
      '推荐关注包目录 - 第 2 页 - dev社区',
    );
    assert.equal(
      resolveCommunityPageTitle({
        activeNav: 'starter_pack',
        siteName: 'dev社区',
        activeTag: '',
        sort: 'latest',
        page: 1,
        topicsPage: 1,
        starterPackMeta: {
          title: '独立开发者精选',
          creatorNickname: 'Alice',
          notFound: false,
        },
      }),
      '独立开发者精选 - Alice的关注包 - dev社区',
    );
    assert.equal(
      resolveCommunityPageTitle({
        activeNav: 'starter_pack',
        siteName: 'dev社区',
        activeTag: '',
        sort: 'latest',
        page: 1,
        topicsPage: 1,
        starterPackMeta: {
          notFound: true,
        },
      }),
      '关注包不存在 - dev社区',
    );
    assert.equal(
      resolveCommunityPageTitle({
        activeNav: 'starter_pack',
        siteName: 'dev社区',
        activeTag: '',
        sort: 'latest',
        page: 1,
        topicsPage: 1,
        starterPackMeta: null,
      }),
      null,
    );
  });
});
