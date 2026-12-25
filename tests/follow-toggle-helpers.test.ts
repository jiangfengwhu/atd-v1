import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeFollowCountDeltaCorrection,
  computeOptimisticFollowState,
  executeFollowToggle,
  getFollowRequestToastMessage,
  resolveFollowToggleResponse,
} from '../client/src/hooks/useFollowToggle';
import type { UserProfile } from '../client/src/lib/api';

const MOCK_USER: UserProfile = {
  id: 'viewer-1',
  email: 'viewer1@example.com',
  nickname: '测试用户',
  avatarSeed: 'seed-1',
  avatarUrl: '',
  bio: '',
  isOfficial: false,
  isPrivate: false,
  createdAt: '2026-06-15T12:00:00.000Z',
};

describe('useFollowToggle pure helpers', () => {
  it('computeOptimisticFollowState handles public account follow and unfollow', () => {
    assert.deepEqual(
      computeOptimisticFollowState({
        isFollowing: false,
        hasRequestedFollow: false,
        isPrivate: false,
      }),
      {
        prevFollowing: false,
        prevRequested: false,
        isPrivateTarget: false,
        nextFollowing: true,
        nextRequested: false,
        optimisticDelta: 1,
      },
    );

    assert.deepEqual(
      computeOptimisticFollowState({
        isFollowing: true,
        hasRequestedFollow: false,
        isPrivate: false,
      }),
      {
        prevFollowing: true,
        prevRequested: false,
        isPrivateTarget: false,
        nextFollowing: false,
        nextRequested: false,
        optimisticDelta: -1,
      },
    );
  });

  it('computeOptimisticFollowState handles private account request, withdraw, and unfollow', () => {
    // Request follow on private account -> requested becomes true, delta stays 0
    assert.deepEqual(
      computeOptimisticFollowState({
        isFollowing: false,
        hasRequestedFollow: false,
        isPrivate: true,
      }),
      {
        prevFollowing: false,
        prevRequested: false,
        isPrivateTarget: true,
        nextFollowing: false,
        nextRequested: true,
        optimisticDelta: 0,
      },
    );

    // Withdraw pending request via hasRequestedFollow -> requested becomes false, delta stays 0
    assert.deepEqual(
      computeOptimisticFollowState({
        isFollowing: false,
        hasRequestedFollow: true,
        isPrivate: true,
      }),
      {
        prevFollowing: false,
        prevRequested: true,
        isPrivateTarget: true,
        nextFollowing: false,
        nextRequested: false,
        optimisticDelta: 0,
      },
    );

    // Withdraw pending request via followRequestStatus === 'pending'
    assert.deepEqual(
      computeOptimisticFollowState({
        isFollowing: false,
        followRequestStatus: 'pending',
        isPrivate: true,
      }),
      {
        prevFollowing: false,
        prevRequested: true,
        isPrivateTarget: true,
        nextFollowing: false,
        nextRequested: false,
        optimisticDelta: 0,
      },
    );

    // Already following a private account -> unfollow sets both to false and delta -1
    assert.deepEqual(
      computeOptimisticFollowState({
        isFollowing: true,
        hasRequestedFollow: true,
        followRequestStatus: 'pending',
        isPrivate: true,
      }),
      {
        prevFollowing: true,
        prevRequested: false,
        isPrivateTarget: true,
        nextFollowing: false,
        nextRequested: false,
        optimisticDelta: -1,
      },
    );
  });

  it('resolveFollowToggleResponse normalizes following, requested, and followRequestStatus', () => {
    assert.deepEqual(
      resolveFollowToggleResponse({
        following: true,
        requested: true,
        followRequestStatus: 'pending',
      }),
      {
        following: true,
        requested: false,
        followRequestStatus: 'none',
      },
    );

    assert.deepEqual(
      resolveFollowToggleResponse({
        following: false,
        requested: true,
      }),
      {
        following: false,
        requested: true,
        followRequestStatus: 'pending',
      },
    );

    assert.deepEqual(
      resolveFollowToggleResponse({
        following: false,
        followRequestStatus: 'pending',
      }),
      {
        following: false,
        requested: true,
        followRequestStatus: 'pending',
      },
    );

    assert.deepEqual(
      resolveFollowToggleResponse({
        following: false,
        requested: false,
        followRequestStatus: 'none',
      }),
      {
        following: false,
        requested: false,
        followRequestStatus: 'none',
      },
    );
  });

  it('computeFollowCountDeltaCorrection reconciles optimistic delta with server following state', () => {
    // Public follow matched optimistic +1 -> no correction
    assert.equal(computeFollowCountDeltaCorrection(false, 1, true), 0);
    // Public account switched to private before request -> optimistic +1, actual 0 -> correction -1
    assert.equal(computeFollowCountDeltaCorrection(false, 1, false), -1);
    // Private account switched to public before request -> optimistic 0, actual +1 -> correction +1
    assert.equal(computeFollowCountDeltaCorrection(false, 0, true), 1);
    // Unfollow matched optimistic -1 -> no correction
    assert.equal(computeFollowCountDeltaCorrection(true, -1, false), 0);
    // Unfollow returned still following -> optimistic -1, actual 0 -> correction +1
    assert.equal(computeFollowCountDeltaCorrection(true, -1, true), 1);
  });

  it('getFollowRequestToastMessage returns expected messages for send/withdraw and null otherwise', () => {
    assert.equal(
      getFollowRequestToastMessage(
        { prevFollowing: false, prevRequested: false },
        { following: false, requested: true, followRequestStatus: 'pending' },
      ),
      '已发送关注申请，等待对方审批',
    );

    assert.equal(
      getFollowRequestToastMessage(
        { prevFollowing: false, prevRequested: true },
        { following: false, requested: false, followRequestStatus: 'none' },
      ),
      '已撤回关注申请',
    );

    // Public follow or unfollow should not emit request/withdraw toast
    assert.equal(
      getFollowRequestToastMessage(
        { prevFollowing: false, prevRequested: false },
        { following: true, requested: false, followRequestStatus: 'none' },
      ),
      null,
    );
    assert.equal(
      getFollowRequestToastMessage(
        { prevFollowing: true, prevRequested: false },
        { following: false, requested: false, followRequestStatus: 'none' },
      ),
      null,
    );

    // Already requested staying requested should not duplicate toast
    assert.equal(
      getFollowRequestToastMessage(
        { prevFollowing: false, prevRequested: true },
        { following: false, requested: true, followRequestStatus: 'pending' },
      ),
      null,
    );
  });

  it('executeFollowToggle supports optional hover card invalidation and request toasts', async () => {
    const invalidated: string[] = [];
    const toasts: Array<{ message: string; variant?: unknown }> = [];
    const inFlight = new Set<string>();
    const options = {
      currentUser: MOCK_USER,
      onToast: (message: string, variant?: unknown) => {
        toasts.push({ message, variant });
      },
    };
    const deps = {
      invalidateHoverCardCache: (id?: string) => {
        if (id) invalidated.push(id);
      },
    };

    // Default invalidates hover card and emits request toast when prev state is provided
    await executeFollowToggle(
      {
        targetId: 'target-priv',
        prevFollowing: false,
        prevRequested: false,
      },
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
          followersCount: 1,
          followingCount: 0,
        }),
      },
    );

    assert.deepEqual(invalidated, ['target-priv']);
    assert.deepEqual(toasts, [
      { message: '已发送关注申请，等待对方审批', variant: undefined },
    ]);

    // Explicit invalidateHoverCard: false skips cache invalidation while preserving withdraw toast
    await executeFollowToggle(
      {
        targetId: 'target-priv',
        prevFollowing: false,
        prevRequested: true,
        invalidateHoverCard: false,
      },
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
          followersCount: 1,
          followingCount: 0,
        }),
      },
    );

    assert.deepEqual(invalidated, ['target-priv']);
    assert.deepEqual(toasts, [
      { message: '已发送关注申请，等待对方审批', variant: undefined },
      { message: '已撤回关注申请', variant: undefined },
    ]);
  });
});
